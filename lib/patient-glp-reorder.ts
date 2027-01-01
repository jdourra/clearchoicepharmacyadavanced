import "server-only"
import { sql } from "@/lib/db"
import { parseGlp1Protocol, protocolQuestionPairs } from "@/lib/glp1-intake-protocol"
import { paymentStatusFromHold } from "@/lib/intake-payment-status"
import { weightLossIntakeReachedOla } from "@/lib/ola/handoff-status"
import { notifyWeightLossOlaNotSent } from "@/lib/ola/notify-not-sent"
import { handoffWeightLossToOla } from "@/lib/ola/weight-loss-handoff"
import { getStripe, isStripeConfigured, verifyPaymentHoldReady } from "@/lib/stripe-server"
import { notifyClinicianQueue } from "@/lib/telehealth/manual-queue"
import {
  APPROVED_INTAKE_STATUSES,
  PENDING_INTAKE_STATUSES,
} from "@/lib/telehealth/intake-registry"
import { STANDARD_INTAKE_STATUS } from "@/lib/telehealth/intake-status"
import {
  getWeightLossDose,
  getWeightLossIntakeHoldQuote,
  getWeightLossProgram,
  resolveBillingKitCountForPlan,
} from "@/lib/weight-loss-catalog"
import {
  formatWeightLossDoseLabel,
  resolveWeightLossDoseIdFromDetail,
  weightLossDrugName,
} from "@/lib/weight-loss-dose-review"
import { SITE_URL } from "@/lib/site-config"
import { requiresSyncVisit } from "@/lib/us-states"

export type ReorderVisitSchedule = {
  scheduleStart: string
  scheduleEnd: string
  providerGuid: string
}

const PAID_PAYMENT_STATUSES = new Set(["captured", "paid_in_person", "paid"])
const BLOCKED_REORDER_STATUSES = new Set(["provider_denied", "cancelled"])

export function weightLossReorderSummary(row: {
  selected_program?: unknown
  selected_dose_tier?: unknown
  additional_concerns?: unknown
  selected_billing_plan?: unknown
}): string {
  const programId = String(row.selected_program ?? "")
  const program = getWeightLossProgram(programId)
  const dose = getWeightLossDose(programId, resolveWeightLossDoseIdFromDetail(row))
  const medication = program?.name || weightLossDrugName(programId)
  const doseLabel = dose ? formatWeightLossDoseLabel(dose) : ""
  const plan = String(row.selected_billing_plan ?? "")
  const planLabel = plan === "quarterly" ? "90-day supply" : plan === "monthly" ? "Monthly supply" : ""
  return [medication, doseLabel, planLabel].filter(Boolean).join(" · ")
}

export function weightLossReorderHoldAmount(row: {
  selected_program?: unknown
  selected_dose_tier?: unknown
  additional_concerns?: unknown
  selected_billing_plan?: unknown
  billing_kit_count?: unknown
}): number {
  const programId = String(row.selected_program ?? "")
  const billingPlan = String(row.selected_billing_plan ?? "") === "quarterly" ? "quarterly" : "monthly"
  const doseId = resolveWeightLossDoseIdFromDetail(row)
  const storedKits = Number(row.billing_kit_count)
  const kitsIncluded =
    billingPlan === "quarterly" && Number.isFinite(storedKits) && storedKits > 0
      ? storedKits
      : resolveBillingKitCountForPlan(billingPlan)
  return getWeightLossIntakeHoldQuote(programId, billingPlan, doseId, { kitsIncluded })?.totalBilled ?? 0
}

export function reorderNeedsPayment(row: {
  status?: unknown
  payment_status?: unknown
  reorder_of_id?: unknown
  stripe_payment_intent_id?: unknown
}): boolean {
  const status = String(row.status || "")
  if (!(PENDING_INTAKE_STATUSES as readonly string[]).includes(status)) return false
  if (!String(row.reorder_of_id || "").trim()) return false
  if (String(row.stripe_payment_intent_id || "").trim()) return false
  return String(row.payment_status || "") === "awaiting_pharmacy"
}

export function canPatientReorderWeightLoss(status: string, paymentStatus: string | null | undefined): boolean {
  if (BLOCKED_REORDER_STATUSES.has(status)) return false
  if ((PENDING_INTAKE_STATUSES as readonly string[]).includes(status)) return false
  if ((APPROVED_INTAKE_STATUSES as readonly string[]).includes(status)) return true
  return PAID_PAYMENT_STATUSES.has(String(paymentStatus || ""))
}

function reorderNote(sourceId: string, note: string, previousConcerns: string): string {
  const patientNote = note.trim() || "(No note — patient requested the same medication and dose.)"
  const parts = [
    "PATIENT REORDER",
    `Previous order: ${sourceId}`,
    "",
    "Note for the physician:",
    patientNote,
  ]
  if (previousConcerns.trim()) {
    parts.push("", "--- Previous intake notes ---", previousConcerns.trim())
  }
  return parts.join("\n")
}

function isoDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }
  const text = String(value ?? "")
  return text.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || text
}

function parseVisit(value: unknown): ReorderVisitSchedule | null {
  if (!value || typeof value !== "object") return null
  const visit = value as Record<string, unknown>
  const scheduleStart = String(visit.scheduleStart || "")
  const scheduleEnd = String(visit.scheduleEnd || "")
  const providerGuid = String(visit.providerGuid || "")
  if (!scheduleStart || !scheduleEnd || !providerGuid) return null
  return { scheduleStart, scheduleEnd, providerGuid }
}

async function assertReorderHold(params: {
  paymentIntentId: string
  email: string
  amount: number
}): Promise<void> {
  const paymentIntentId = params.paymentIntentId.trim()
  if (!paymentIntentId) {
    throw new Error("Authorize the card hold before submitting the reorder.")
  }
  if (params.amount < 1) {
    throw new Error("The reorder price could not be calculated. Call (248) 987-6182.")
  }

  const hold = await verifyPaymentHoldReady(paymentIntentId)
  if (!hold.ok) {
    throw new Error(hold.error || "Payment authorization is incomplete. Please confirm your card.")
  }

  if (isStripeConfigured()) {
    const intent = await getStripe().paymentIntents.retrieve(paymentIntentId)
    const expectedCents = Math.round(params.amount * 100)
    if (intent.amount !== expectedCents) {
      throw new Error("The card hold does not match the reorder price. Please authorize the payment again.")
    }
    const receiptEmail = String(intent.receipt_email || "").trim().toLowerCase()
    if (receiptEmail && receiptEmail !== params.email.trim().toLowerCase()) {
      throw new Error("The card hold does not match this account. Please authorize the payment again.")
    }
  } else if (!paymentIntentId.startsWith("dev_mock_")) {
    throw new Error("Payment processing is not configured")
  }

  const used = await sql(
    `SELECT id FROM weight_loss_intake WHERE stripe_payment_intent_id = $1 LIMIT 1`,
    [paymentIntentId]
  )
  if (used.length > 0) {
    throw new Error("This card hold was already used. Please authorize the payment again.")
  }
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

async function sendPaidReorder(intake: Record<string, unknown>, visit: ReorderVisitSchedule | null): Promise<void> {
  const id = String(intake.id)
  const genderRaw = String(intake.gender || "")
  const gender = genderRaw === "male" || genderRaw === "female" || genderRaw === "other" ? genderRaw : null
  if (!gender) {
    await notifyWeightLossOlaNotSent({
      submissionId: id,
      firstName: String(intake.first_name || ""),
      lastName: String(intake.last_name || ""),
      paymentStatus: "authorized",
      partnerStatus: String(intake.partner_status || ""),
      reason: "Sex assigned at birth was not saved on this reorder, so it cannot be sent.",
    }).catch((error) => {
      console.error("Ola not-sent alert failed:", error)
    })
    return
  }

  const protocol = parseGlp1Protocol(intake.protocol_answers)
  const billingPlan = String(intake.selected_billing_plan || "") === "quarterly" ? "quarterly" : "monthly"
  const program = String(intake.selected_program || "")
  const dose = getWeightLossDose(program, resolveWeightLossDoseIdFromDetail(intake))
  const bmi = Number(intake.bmi)
  const state = String(intake.state || "")

  const handoff = await handoffWeightLossToOla({
    submissionId: id,
    firstName: String(intake.first_name || ""),
    lastName: String(intake.last_name || ""),
    email: String(intake.email || ""),
    phone: String(intake.phone || ""),
    dateOfBirth: isoDate(intake.date_of_birth),
    gender,
    address: String(intake.address || ""),
    city: String(intake.city || ""),
    state,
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
      { question: "Reorder", answer: `Yes. Previous order ${String(intake.reorder_of_id || "")}` },
      {
        question: "Note for the physician",
        answer: String(intake.additional_concerns || "").trim() || "None",
      },
      ...protocolQuestionPairs(protocol, {
        sex: gender,
        threeMonth: billingPlan === "quarterly",
        bmi: Number.isFinite(bmi) && bmi > 0 ? bmi : null,
      }),
    ],
    schedule: requiresSyncVisit(state) ? visit : null,
    idFrontKey: typeof intake.id_front_key === "string" ? intake.id_front_key : null,
    idBackKey: typeof intake.id_back_key === "string" ? intake.id_back_key : null,
    medicationPhotoKeys: protocol.medicationPhotoKeys,
    existingPatientGuid: typeof intake.ola_patient_guid === "string" ? intake.ola_patient_guid : null,
  })

  const sentToOla = weightLossIntakeReachedOla(handoff.partnerStatus, handoff.partnerCaseId)
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS partner_case_id TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_patient_guid TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_sent_at TIMESTAMPTZ`, []).catch(() => [])
  await sql(
    `UPDATE weight_loss_intake
     SET partner_name = $2, partner_status = $3, partner_case_id = $4,
         ola_patient_guid = COALESCE($5, ola_patient_guid),
         ola_sent_at = CASE WHEN $6 THEN NOW() ELSE ola_sent_at END,
         updated_at = NOW()
     WHERE id = $1`,
    [id, handoff.partnerName, handoff.partnerStatus, handoff.partnerCaseId, handoff.patientGuid, sentToOla]
  ).catch((error) => {
    console.error("Failed to store reorder handoff result:", error)
  })

  if (!sentToOla) {
    await notifyWeightLossOlaNotSent({
      submissionId: id,
      firstName: String(intake.first_name || ""),
      lastName: String(intake.last_name || ""),
      paymentStatus: "authorized",
      partnerStatus: handoff.partnerStatus,
      reason: handoff.detail,
    }).catch((error) => {
      console.error("Ola not-sent alert failed:", error)
    })
  }
}

export async function createWeightLossReorder(params: {
  patientId: string
  email: string
  sourceIntakeId: string
  note: string
  stripePaymentIntentId: string
  visit?: unknown
}): Promise<{ id: string; summary: string }> {
  const email = params.email.trim().toLowerCase()
  const sourceId = params.sourceIntakeId.trim()
  if (!sourceId) {
    throw new Error("Choose the order you want to reorder.")
  }
  if (params.note.trim().length > 2000) {
    throw new Error("Please keep the note under 2000 characters.")
  }

  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS reorder_of_id TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS billing_kit_count INTEGER`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS billing_supply_label TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS selected_dose_tier TEXT`, []).catch(() => [])

  const sources = await sql(
    `SELECT *
     FROM weight_loss_intake
     WHERE id = $1
       AND (patient_id = $2 OR LOWER(email) = $3)`,
    [sourceId, params.patientId, email]
  )
  const source = sources[0] as Record<string, unknown> | undefined
  if (!source) {
    throw new Error("That order was not found on your account.")
  }

  const status = String(source.status || "")
  const paymentStatus = source.payment_status != null ? String(source.payment_status) : ""
  if (!canPatientReorderWeightLoss(status, paymentStatus)) {
    throw new Error("This order is not ready to reorder yet.")
  }

  const programId = String(source.selected_program || "")
  const pending = await sql(
    `SELECT id
     FROM weight_loss_intake
     WHERE (patient_id = $1 OR LOWER(email) = $2)
       AND selected_program = $3
       AND status = ANY($4::text[])
     LIMIT 1`,
    [params.patientId, email, programId, [...PENDING_INTAKE_STATUSES]]
  )
  if (pending.length > 0) {
    throw new Error("A reorder for this medication is already waiting for the clinician.")
  }

  const visit = parseVisit(params.visit)
  if (requiresSyncVisit(source.state) && !visit) {
    throw new Error("This state requires a live video visit. Choose an appointment time.")
  }

  const holdAmount = weightLossReorderHoldAmount(source)
  await assertReorderHold({
    paymentIntentId: params.stripePaymentIntentId,
    email,
    amount: holdAmount,
  })

  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS visit_schedule JSONB`, []).catch(() => [])

  const submissionId = `CCR-WL-${Date.now().toString(36).toUpperCase()}`
  const concerns = reorderNote(sourceId, params.note, String(source.additional_concerns ?? ""))
  const summary = weightLossReorderSummary(source)
  const paymentIntentId = params.stripePaymentIntentId.trim()

  const inserted = await sql(
    `INSERT INTO weight_loss_intake (
      id, first_name, last_name, email, phone, date_of_birth, state, address, city, zip_code,
      height_inches, weight_lbs, bmi, goal_weight_lbs, systolic_bp, diastolic_bp,
      pregnant_or_breastfeeding, mtc_or_men2_history, pancreatitis_history, type1_diabetes,
      eating_disorder, on_other_glp,
      type2_diabetes, hypertension, gallbladder_disease, diabetic_retinopathy, bariatric_surgery,
      sleep_apnea, cardiovascular_disease, current_medications, allergies,
      selected_program, selected_billing_plan, selected_dose_tier, prior_glp_experience,
      weight_loss_goals, comorbidities, additional_concerns,
      shipping_address, shipping_city, shipping_state, shipping_zip,
      status, stripe_payment_intent_id, id_front_key, id_back_key, partner_name, partner_status,
      patient_id, payment_status, billing_kit_count, billing_supply_label, reorder_of_id
    )
    SELECT
      $1, first_name, last_name, email, phone, date_of_birth, state, address, city, zip_code,
      height_inches, weight_lbs, bmi, goal_weight_lbs, systolic_bp, diastolic_bp,
      pregnant_or_breastfeeding, mtc_or_men2_history, pancreatitis_history, type1_diabetes,
      eating_disorder, on_other_glp,
      type2_diabetes, hypertension, gallbladder_disease, diabetic_retinopathy, bariatric_surgery,
      sleep_apnea, cardiovascular_disease, current_medications, allergies,
      selected_program, selected_billing_plan, selected_dose_tier, prior_glp_experience,
      weight_loss_goals, comorbidities, $2,
      shipping_address, shipping_city, shipping_state, shipping_zip,
      $3, $4, id_front_key, id_back_key, 'Clinician network', $5,
      COALESCE(patient_id, $6), $7, billing_kit_count, billing_supply_label, id
    FROM weight_loss_intake
    WHERE id = $8
    RETURNING id`,
    [
      submissionId,
      concerns,
      STANDARD_INTAKE_STATUS.pending,
      paymentIntentId,
      "ready_for_clinician_network",
      params.patientId,
      paymentStatusFromHold(paymentIntentId),
      sourceId,
    ]
  )

  if (inserted.length === 0) {
    throw new Error("Could not submit the reorder.")
  }

  await copyReorderClinicalFields(submissionId, sourceId).catch((error) => {
    console.error("Failed to copy reorder clinical answers:", error)
  })
  await sql(
    `UPDATE weight_loss_intake SET visit_schedule = $2::jsonb WHERE id = $1`,
    [submissionId, visit ? JSON.stringify(visit) : null]
  ).catch((error) => {
    console.error("Failed to store reorder visit time:", error)
  })

  const saved = await sql(`SELECT * FROM weight_loss_intake WHERE id = $1`, [submissionId])
  if (saved[0]) {
    await sendPaidReorder(saved[0] as Record<string, unknown>, visit)
  }

  const patientName = [source.first_name, source.last_name].filter(Boolean).join(" ") || email
  const noteLine = params.note.trim() || "(No note — same medication and dose.)"
  await notifyClinicianQueue({
    submissionId,
    subject: `GLP reorder — ${patientName}`,
    body: [
      "A patient reordered their GLP medication from the patient portal.",
      "They did not fill out a new intake. Clinical history was copied from the previous order.",
      "A card hold was authorized. The card is charged only if a clinician approves.",
      "",
      `Patient: ${patientName}`,
      `Email: ${email}`,
      `Medication: ${summary}`,
      `Hold amount: $${holdAmount}`,
      `Previous order: ${sourceId}`,
      `New order: ${submissionId}`,
      "",
      "Note for the physician:",
      noteLine,
      "",
      `Review: ${SITE_URL}/admin/intakes/weight_loss/${submissionId}`,
    ].join("\n"),
  }).catch((err) => console.error("[glp-reorder] notify failed:", err))

  return { id: submissionId, summary }
}

export async function payWeightLossReorder(params: {
  patientId: string
  email: string
  intakeId: string
  stripePaymentIntentId: string
  visit?: unknown
}): Promise<{ id: string; summary: string }> {
  const email = params.email.trim().toLowerCase()
  const intakeId = params.intakeId.trim()
  if (!intakeId) throw new Error("Choose the reorder to pay.")

  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS reorder_of_id TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS visit_schedule JSONB`, []).catch(() => [])

  const rows = await sql(
    `SELECT *
     FROM weight_loss_intake
     WHERE id = $1
       AND (patient_id = $2 OR LOWER(email) = $3)`,
    [intakeId, params.patientId, email]
  )
  const intake = rows[0] as Record<string, unknown> | undefined
  if (!intake) throw new Error("That reorder was not found on your account.")
  if (!reorderNeedsPayment(intake)) {
    throw new Error("This reorder does not need a card payment.")
  }

  const visit = parseVisit(params.visit)
  if (requiresSyncVisit(intake.state) && !visit) {
    throw new Error("This state requires a live video visit. Choose an appointment time.")
  }

  const holdAmount = weightLossReorderHoldAmount(intake)
  await assertReorderHold({
    paymentIntentId: params.stripePaymentIntentId,
    email,
    amount: holdAmount,
  })

  const paymentIntentId = params.stripePaymentIntentId.trim()
  await sql(
    `UPDATE weight_loss_intake
     SET stripe_payment_intent_id = $2,
         payment_status = $3,
         partner_status = 'ready_for_clinician_network',
         visit_schedule = $4::jsonb,
         updated_at = NOW()
     WHERE id = $1`,
    [intakeId, paymentIntentId, paymentStatusFromHold(paymentIntentId), visit ? JSON.stringify(visit) : null]
  )

  const sourceId = String(intake.reorder_of_id || "").trim()
  if (sourceId) {
    await copyReorderClinicalFields(intakeId, sourceId).catch((error) => {
      console.error("Failed to copy reorder clinical answers:", error)
    })
  }

  const saved = await sql(`SELECT * FROM weight_loss_intake WHERE id = $1`, [intakeId])
  if (saved[0]) {
    await sendPaidReorder(saved[0] as Record<string, unknown>, visit)
  }

  return { id: intakeId, summary: weightLossReorderSummary(intake) }
}
