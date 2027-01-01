import "server-only"
import { sql } from "@/lib/db"
import { edComboStrengthLabel, ED_PRODUCT_LABELS } from "@/lib/ed-troche-catalog"
import { edOlaQuestionPairs, type EdOlaAnswers } from "@/lib/ed-ola-questionnaire"
import { parseGlp1Protocol, protocolQuestionPairs } from "@/lib/glp1-intake-protocol"
import { edIntakeUsesOla } from "@/lib/ola/config"
import { handoffEdToOla } from "@/lib/ola/ed-handoff"
import { edIntakeReachedOla, weightLossIntakeReachedOla } from "@/lib/ola/handoff-status"
import { notifyEdOlaNotSent, notifyWeightLossOlaNotSent } from "@/lib/ola/notify-not-sent"
import { handoffWeightLossToOla } from "@/lib/ola/weight-loss-handoff"
import { emailPaymentReceipt } from "@/lib/payment-receipt"
import { notifyClinicianQueue } from "@/lib/telehealth/manual-queue"
import {
  getClinicalIntakeDetail,
  isAdminIntakeServiceType,
  tableForAdminService,
  type AdminIntakeServiceType,
} from "@/lib/telehealth/intake-registry"
import { STANDARD_INTAKE_STATUS } from "@/lib/telehealth/intake-status"
import { getWeightLossDose } from "@/lib/weight-loss-catalog"
import { resolveWeightLossDoseIdFromDetail } from "@/lib/weight-loss-dose-review"
import { requiresSyncVisit } from "@/lib/us-states"

const PAID = new Set(["captured", "paid_in_person", "paid_zelle", "paid"])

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

function visitSchedule(value: unknown): {
  scheduleStart: string
  scheduleEnd: string
  providerGuid: string
} | null {
  const visit = asRecord(value)
  if (
    visit &&
    typeof visit.scheduleStart === "string" &&
    typeof visit.scheduleEnd === "string" &&
    typeof visit.providerGuid === "string"
  ) {
    return {
      scheduleStart: visit.scheduleStart,
      scheduleEnd: visit.scheduleEnd,
      providerGuid: visit.providerGuid,
    }
  }
  return null
}

async function resolveLinkedIntake(params: {
  intakeId?: string | null
  serviceType?: string | null
  description: string
}): Promise<{ serviceType: AdminIntakeServiceType; intakeId: string } | null> {
  const intakeId = String(params.intakeId || "").trim()
  const serviceType = String(params.serviceType || "").trim()
  if (intakeId && isAdminIntakeServiceType(serviceType)) {
    return { serviceType, intakeId }
  }

  const match = params.description.match(/\b(CCR-(?:WL|MH|TRT)?-?[A-Z0-9]+)\b/i)
  const guessedId = intakeId || match?.[1] || ""
  if (!guessedId) return null

  const tables: Array<{ serviceType: AdminIntakeServiceType; table: string }> = [
    { serviceType: "weight_loss", table: "weight_loss_intake" },
    { serviceType: "mens_health", table: "patient_intake" },
    { serviceType: "trt", table: "trt_intake" },
  ]
  for (const item of tables) {
    const rows = await sql(`SELECT id FROM ${item.table} WHERE id = $1 LIMIT 1`, [guessedId]).catch(() => [])
    if (rows[0]) return { serviceType: item.serviceType, intakeId: guessedId }
  }
  return null
}

async function copyReorderClinicalFields(reorderId: string, sourceId: string): Promise<void> {
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS protocol_answers JSONB`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS gender TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_patient_guid TEXT`, []).catch(() => [])
  await sql(
    `UPDATE weight_loss_intake AS reorder
     SET protocol_answers = COALESCE(reorder.protocol_answers, source.protocol_answers),
         gender = COALESCE(NULLIF(BTRIM(reorder.gender), ''), source.gender),
         ola_patient_guid = COALESCE(NULLIF(BTRIM(reorder.ola_patient_guid), ''), source.ola_patient_guid),
         id_front_key = COALESCE(NULLIF(BTRIM(reorder.id_front_key), ''), source.id_front_key),
         id_back_key = COALESCE(NULLIF(BTRIM(reorder.id_back_key), ''), source.id_back_key)
     FROM weight_loss_intake AS source
     WHERE reorder.id = $1 AND source.id = $2`,
    [reorderId, sourceId]
  )
}

async function markIntakePaid(
  serviceType: AdminIntakeServiceType,
  intakeId: string,
  stripePaymentIntentId: string | null
): Promise<void> {
  const table = tableForAdminService(serviceType)
  await sql(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT`, []).catch(() => [])
  await sql(
    `UPDATE ${table}
     SET payment_status = 'paid',
         stripe_payment_intent_id = COALESCE($2, stripe_payment_intent_id),
         updated_at = NOW()
     WHERE id = $1`,
    [intakeId, stripePaymentIntentId]
  )
}

async function sendWeightLossAfterPayment(intakeId: string): Promise<void> {
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS protocol_answers JSONB`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS gender TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS visit_schedule JSONB`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS partner_case_id TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_patient_guid TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_sent_at TIMESTAMPTZ`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS reorder_of_id TEXT`, []).catch(() => [])

  let rows = await sql(`SELECT * FROM weight_loss_intake WHERE id = $1 LIMIT 1`, [intakeId])
  let intake = rows[0] as Record<string, unknown> | undefined
  if (!intake) return

  const sourceId = String(intake.reorder_of_id || "").trim()
  if (sourceId) {
    await copyReorderClinicalFields(intakeId, sourceId).catch((error) => {
      console.error("Failed to copy reorder clinical answers after invoice payment:", error)
    })
    rows = await sql(`SELECT * FROM weight_loss_intake WHERE id = $1 LIMIT 1`, [intakeId])
    intake = rows[0] as Record<string, unknown> | undefined
    if (!intake) return
  }

  if (
    weightLossIntakeReachedOla(
      intake.partner_status != null ? String(intake.partner_status) : null,
      intake.partner_case_id != null ? String(intake.partner_case_id) : null
    )
  ) {
    return
  }

  const status = String(intake.status || "")
  if (status === STANDARD_INTAKE_STATUS.denied || status === STANDARD_INTAKE_STATUS.cancelled) return

  const gender = intake.gender
  if (gender !== "male" && gender !== "female" && gender !== "other") {
    await notifyWeightLossOlaNotSent({
      submissionId: intakeId,
      firstName: String(intake.first_name || ""),
      lastName: String(intake.last_name || ""),
      paymentStatus: "paid",
      partnerStatus: String(intake.partner_status || ""),
      reason: "Sex assigned at birth was not saved on this intake, so it cannot be sent.",
    }).catch((error) => {
      console.error("Ola not-sent alert failed:", error)
    })
    return
  }

  const schedule = visitSchedule(intake.visit_schedule)
  if (requiresSyncVisit(intake.state) && !schedule) {
    await notifyWeightLossOlaNotSent({
      submissionId: intakeId,
      firstName: String(intake.first_name || ""),
      lastName: String(intake.last_name || ""),
      paymentStatus: "paid",
      partnerStatus: String(intake.partner_status || ""),
      reason: "Payment was received, but this state needs a live video visit before the intake can be sent.",
    }).catch((error) => {
      console.error("Ola not-sent alert failed:", error)
    })
    return
  }

  const claimed = await sql(
    `UPDATE weight_loss_intake
     SET partner_status = 'sending_to_clinician_network', updated_at = NOW()
     WHERE id = $1
       AND COALESCE(partner_status, '') <> 'sending_to_clinician_network'
       AND COALESCE(partner_status, '') <> 'sent_to_clinician_network'
     RETURNING id`,
    [intakeId]
  ).catch(() => [])
  if (!claimed[0]) return

  const protocol = parseGlp1Protocol(intake.protocol_answers)
  const billingPlan = String(intake.selected_billing_plan || "") === "quarterly" ? "quarterly" : "monthly"
  const program = String(intake.selected_program || "")
  const dose = getWeightLossDose(program, resolveWeightLossDoseIdFromDetail(intake))
  const bmi = Number(intake.bmi)

  const handoff = await handoffWeightLossToOla(
    {
      submissionId: intakeId,
      firstName: String(intake.first_name || ""),
      lastName: String(intake.last_name || ""),
      email: String(intake.email || ""),
      phone: String(intake.phone || ""),
      dateOfBirth: isoDate(intake.date_of_birth),
      gender,
      address: String(intake.address || ""),
      city: String(intake.city || ""),
      state: String(intake.state || ""),
      zipCode: String(intake.zip_code || ""),
      program,
      billingPlan,
      doseLabel: dose?.label || String(intake.selected_dose_tier || ""),
      allergies: String(intake.allergies || ""),
      paymentOnFile: true,
      questions: [
        { question: "Program", answer: program },
        { question: "Billing plan", answer: billingPlan },
        { question: "Height inches", answer: String(intake.height_inches ?? "") },
        { question: "Weight lbs", answer: String(intake.weight_lbs ?? "") },
        ...(sourceId
          ? [
              { question: "Reorder", answer: `Yes. Previous order ${sourceId}` },
              {
                question: "Note for the physician",
                answer: String(intake.additional_concerns || "").trim() || "None",
              },
            ]
          : []),
        ...protocolQuestionPairs(protocol, {
          sex: gender,
          threeMonth: billingPlan === "quarterly",
          bmi: Number.isFinite(bmi) && bmi > 0 ? bmi : null,
        }),
      ],
      schedule,
      idFrontKey: typeof intake.id_front_key === "string" ? intake.id_front_key : null,
      idBackKey: typeof intake.id_back_key === "string" ? intake.id_back_key : null,
      medicationPhotoKeys: protocol.medicationPhotoKeys,
      existingPatientGuid: typeof intake.ola_patient_guid === "string" ? intake.ola_patient_guid : null,
    },
    { staffConfirmedPayment: true }
  ).catch(async (error) => {
    await sql(
      `UPDATE weight_loss_intake
       SET partner_status = 'clinician_network_error', updated_at = NOW()
       WHERE id = $1 AND partner_status = 'sending_to_clinician_network'`,
      [intakeId]
    ).catch(() => [])
    throw error
  })

  const sentToOla = weightLossIntakeReachedOla(handoff.partnerStatus, handoff.partnerCaseId)
  await sql(
    `UPDATE weight_loss_intake
     SET partner_name = $2, partner_status = $3, partner_case_id = $4,
         ola_patient_guid = COALESCE($5, ola_patient_guid),
         ola_sent_at = CASE WHEN $6 THEN NOW() ELSE ola_sent_at END,
         updated_at = NOW()
     WHERE id = $1`,
    [intakeId, handoff.partnerName, handoff.partnerStatus, handoff.partnerCaseId, handoff.patientGuid, sentToOla]
  ).catch((error) => {
    console.error("Failed to store invoice payment handoff result:", error)
  })

  if (!sentToOla) {
    await notifyWeightLossOlaNotSent({
      submissionId: intakeId,
      firstName: String(intake.first_name || ""),
      lastName: String(intake.last_name || ""),
      paymentStatus: "paid",
      partnerStatus: handoff.partnerStatus,
      reason: handoff.detail,
    }).catch((error) => {
      console.error("Ola not-sent alert failed:", error)
    })
  }
}

async function sendMensHealthAfterPayment(intakeId: string): Promise<void> {
  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS partner_case_id TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ola_patient_guid TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ola_sent_at TIMESTAMPTZ`, []).catch(() => [])
  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS selected_strength TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS visit_schedule JSONB`, []).catch(() => [])
  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ed_questionnaire JSONB`, []).catch(() => [])

  const rows = await sql(`SELECT * FROM patient_intake WHERE id = $1 LIMIT 1`, [intakeId])
  const intake = rows[0] as Record<string, unknown> | undefined
  if (!intake) return

  const product = String(intake.selected_product || "")
  if (!edIntakeUsesOla(product)) {
    await sql(
      `UPDATE patient_intake
       SET partner_status = 'queued_for_manual_review', updated_at = NOW()
       WHERE id = $1`,
      [intakeId]
    ).catch(() => [])
    return
  }

  if (
    edIntakeReachedOla(
      intake.partner_status != null ? String(intake.partner_status) : null,
      intake.partner_case_id != null ? String(intake.partner_case_id) : null
    )
  ) {
    return
  }

  const claimed = await sql(
    `UPDATE patient_intake
     SET partner_status = 'sending_to_clinician_network'
     WHERE id = $1
       AND COALESCE(partner_status, '') <> 'sending_to_clinician_network'
       AND COALESCE(partner_status, '') <> 'sent_to_clinician_network'
     RETURNING id`,
    [intakeId]
  ).catch(() => [])
  if (!claimed[0]) return

  const questionnaireRecord = asRecord(intake.ed_questionnaire)
  const questionnaire = questionnaireRecord as EdOlaAnswers | null
  const schedule = visitSchedule(intake.visit_schedule)
  const billingPlan = String(intake.selected_billing_plan || "monthly")
  const comboStrength = typeof intake.selected_strength === "string" ? intake.selected_strength : null
  const productLabel = ED_PRODUCT_LABELS[product] || product

  const handoff = await handoffEdToOla(
    {
      submissionId: intakeId,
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
  ).catch(async (error) => {
    await sql(
      `UPDATE patient_intake
       SET partner_status = 'clinician_network_error', updated_at = NOW()
       WHERE id = $1 AND partner_status = 'sending_to_clinician_network'`,
      [intakeId]
    ).catch(() => [])
    throw error
  })

  const sentToOla = edIntakeReachedOla(handoff.partnerStatus, handoff.partnerCaseId)
  await sql(
    `UPDATE patient_intake
     SET partner_name = $2, partner_status = $3, partner_case_id = $4,
         ola_patient_guid = COALESCE($5, ola_patient_guid),
         ola_sent_at = CASE WHEN $6 THEN NOW() ELSE ola_sent_at END,
         updated_at = NOW()
     WHERE id = $1`,
    [intakeId, handoff.partnerName, handoff.partnerStatus, handoff.partnerCaseId, handoff.patientGuid, sentToOla]
  ).catch((error) => {
    console.error("Failed to store ED invoice payment handoff result:", error)
  })

  if (!sentToOla) {
    await notifyEdOlaNotSent({
      submissionId: intakeId,
      firstName: String(intake.first_name || ""),
      lastName: String(intake.last_name || ""),
      paymentStatus: "paid",
      partnerStatus: handoff.partnerStatus,
      reason: handoff.detail,
    }).catch((error) => {
      console.error("ED Ola not-sent alert failed:", error)
    })
  }
}

export async function fulfillPaidIntakeInvoice(params: {
  requestId: string
  patientId: string
  description: string
  intakeId?: string | null
  serviceType?: string | null
  stripePaymentIntentId?: string | null
}): Promise<void> {
  const linked = await resolveLinkedIntake(params)
  if (!linked) return

  const detail = await getClinicalIntakeDetail(linked.serviceType, linked.intakeId)
  if (!detail) return

  const status = String(detail.status || "")
  if (status === STANDARD_INTAKE_STATUS.denied || status === STANDARD_INTAKE_STATUS.cancelled) return

  const alreadyPaid = PAID.has(String(detail.payment_status || ""))
  if (!alreadyPaid) {
    await markIntakePaid(linked.serviceType, linked.intakeId, params.stripePaymentIntentId || null)
  }

  try {
    if (linked.serviceType === "weight_loss") {
      await sendWeightLossAfterPayment(linked.intakeId)
    } else if (linked.serviceType === "mens_health") {
      await sendMensHealthAfterPayment(linked.intakeId)
    }
  } catch (error) {
    console.error("Invoice payment clinician send failed:", error)
  }

  await emailPaymentReceipt({
    serviceType: linked.serviceType,
    intakeId: linked.intakeId,
  }).catch((error) => {
    console.error("Invoice payment receipt failed:", error)
  })

  if (alreadyPaid) return

  const name = `${String(detail.first_name || "")} ${String(detail.last_name || "")}`.trim()
  await notifyClinicianQueue({
    submissionId: linked.intakeId,
    subject: `Payment received — ${name || linked.intakeId}`,
    body: [
      "Payment was received for this intake invoice.",
      "",
      `Patient: ${name || "Patient"}`,
      `Intake: ${linked.intakeId}`,
      `Payment request: ${params.requestId}`,
    ].join("\n"),
  }).catch((error) => {
    console.error("Invoice payment staff notice failed:", error)
  })
}
