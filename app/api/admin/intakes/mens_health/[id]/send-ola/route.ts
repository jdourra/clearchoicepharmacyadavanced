import { NextResponse } from "next/server"
import { staffAuth } from "@/lib/auth"
import { sql } from "@/lib/db"
import { edComboStrengthLabel, ED_PRODUCT_LABELS } from "@/lib/ed-troche-catalog"
import { edOlaQuestionPairs, type EdOlaAnswers } from "@/lib/ed-ola-questionnaire"
import { edIntakeReachedOla } from "@/lib/ola/handoff-status"
import { handoffEdToOla } from "@/lib/ola/ed-handoff"
import { edIntakeUsesOla } from "@/lib/ola/config"
import { notifyEdOlaNotSent } from "@/lib/ola/notify-not-sent"
import { isAdminRole, isClinicianRole } from "@/lib/staff-roles"
import { STANDARD_INTAKE_STATUS } from "@/lib/telehealth/intake-status"

type RouteParams = { params: Promise<{ id: string }> }

function isoDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }
  const text = String(value ?? "")
  return text.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || text
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function asQuestionnaire(value: unknown): EdOlaAnswers | null {
  const record = asRecord(value)
  if (!record) return null
  return record as unknown as EdOlaAnswers
}

export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params
  try {
    const staff = await staffAuth.getCurrentStaff(request)
    if (!staff || (!isAdminRole(staff.role) && !isClinicianRole(staff.role))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS partner_case_id TEXT`, []).catch(() => [])
    await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ola_patient_guid TEXT`, []).catch(() => [])
    await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ola_sent_at TIMESTAMPTZ`, []).catch(() => [])
    await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS selected_strength TEXT`, []).catch(() => [])
    await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS visit_schedule JSONB`, []).catch(() => [])

    const rows = await sql(`SELECT * FROM patient_intake WHERE id = $1 LIMIT 1`, [id]).catch(() => [])
    const intake = rows[0] as Record<string, unknown> | undefined
    if (!intake) {
      return NextResponse.json({ error: "Intake not found" }, { status: 404 })
    }

    const status = String(intake.status || "")
    if (status === STANDARD_INTAKE_STATUS.denied || status === STANDARD_INTAKE_STATUS.cancelled) {
      return NextResponse.json({ error: "This intake is closed and was not sent." }, { status: 400 })
    }

    const product = String(intake.selected_product || "")
    if (!edIntakeUsesOla(product)) {
      return NextResponse.json(
        { error: "Sildenafil stays queued until its own clinician-network service key is added." },
        { status: 400 }
      )
    }

    if (
      edIntakeReachedOla(
        intake.partner_status != null ? String(intake.partner_status) : null,
        intake.partner_case_id != null ? String(intake.partner_case_id) : null
      )
    ) {
      return NextResponse.json({
        success: true,
        alreadySent: true,
        transactionId: id,
        orderId: String(intake.partner_case_id || ""),
        sentAt: intake.ola_sent_at ? new Date(String(intake.ola_sent_at)).toISOString() : null,
      })
    }

    const paymentStatus = String(intake.payment_status || "")
    const paymentOnFile = ["authorized", "captured", "paid", "paid_in_person", "paid_zelle"].includes(paymentStatus)
    if (!paymentOnFile) {
      return NextResponse.json({ error: "Payment is not on file, so this intake was not sent." }, { status: 400 })
    }

    const questionnaire = asQuestionnaire(intake.ed_questionnaire)
    const visitRaw = asRecord(intake.visit_schedule)
    const schedule =
      visitRaw &&
      typeof visitRaw.scheduleStart === "string" &&
      typeof visitRaw.scheduleEnd === "string" &&
      typeof visitRaw.providerGuid === "string"
        ? {
            scheduleStart: visitRaw.scheduleStart,
            scheduleEnd: visitRaw.scheduleEnd,
            providerGuid: visitRaw.providerGuid,
          }
        : null
    const billingPlan = String(intake.selected_billing_plan || "monthly")
    const comboStrength = typeof intake.selected_strength === "string" ? intake.selected_strength : null
    const productLabel = ED_PRODUCT_LABELS[product] || product

    const handoff = await handoffEdToOla(
      {
        submissionId: id,
        firstName: String(intake.first_name || ""),
        lastName: String(intake.last_name || ""),
        email: String(intake.email || ""),
        phone: String(intake.phone || ""),
        dateOfBirth: isoDate(intake.date_of_birth),
        gender: questionnaire?.sexAtBirth === "female" ? "female" : "male",
        address: String(intake.address || ""),
        city: String(intake.city || ""),
        state: String(intake.state || ""),
        zipCode: String(intake.zip_code || ""),
        product,
        billingPlan,
        comboStrength,
        allergies: String(intake.allergies || questionnaire?.otherAllergies || ""),
        paymentOnFile: true,
        questions: [
          { question: "Product", answer: productLabel },
          { question: "Billing plan", answer: billingPlan },
          {
            question: "Supply",
            answer:
              product === "tadalafil-daily"
                ? billingPlan === "quarterly"
                  ? "90 tadalafil troches"
                  : "30 tadalafil troches"
                : "8 combination troches",
          },
          {
            question: "Requested strength",
            answer:
              product === "tadalafil-daily"
                ? "Tadalafil 20 mg or 40 mg, clinician selects"
                : edComboStrengthLabel(comboStrength) || "Not selected",
          },
          ...(questionnaire ? edOlaQuestionPairs(questionnaire) : []),
        ],
        schedule,
        idFrontKey: typeof intake.id_front_key === "string" ? intake.id_front_key : null,
        idBackKey: typeof intake.id_back_key === "string" ? intake.id_back_key : null,
        existingPatientGuid: typeof intake.ola_patient_guid === "string" ? intake.ola_patient_guid : null,
      },
      { staffConfirmedPayment: true }
    )

    if (handoff.partnerStatus !== "sent_to_clinician_network" || !handoff.partnerCaseId) {
      if (handoff.patientGuid) {
        await sql(
          `UPDATE patient_intake
           SET ola_patient_guid = $2, partner_status = $3
           WHERE id = $1`,
          [id, handoff.patientGuid, handoff.partnerStatus]
        ).catch(() => [])
      }
      await notifyEdOlaNotSent({
        submissionId: id,
        firstName: String(intake.first_name || ""),
        lastName: String(intake.last_name || ""),
        paymentStatus,
        partnerStatus: handoff.partnerStatus,
        reason: handoff.detail,
      }).catch((error) => {
        console.error("ED Ola not-sent alert failed:", error)
      })
      return NextResponse.json({ error: handoff.detail }, { status: 502 })
    }

    const sentAt = new Date().toISOString()
    await sql(
      `UPDATE patient_intake
       SET partner_name = $2,
           partner_status = $3,
           partner_case_id = $4,
           ola_patient_guid = $5,
           ola_sent_at = $6::timestamptz
       WHERE id = $1`,
      [id, handoff.partnerName, handoff.partnerStatus, handoff.partnerCaseId, handoff.patientGuid, sentAt]
    )

    return NextResponse.json({
      success: true,
      alreadySent: false,
      transactionId: id,
      orderId: handoff.partnerCaseId,
      sentAt,
      detail: handoff.detail,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Could not send this intake"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
