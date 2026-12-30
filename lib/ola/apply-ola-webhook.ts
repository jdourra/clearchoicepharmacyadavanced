import "server-only"
import { sql } from "@/lib/db"
import { olaDecisionFromEvent, type OlaClinicianDecision } from "@/lib/ola/webhook-decision"
import { cancelPaymentHold, capturePaymentHold } from "@/lib/stripe-server"

export type OlaWebhookBody = {
  caseId: string
  eventType: string
  detail: string | null
}

function prescriptionSummary(value: unknown): string | null {
  if (!Array.isArray(value) || value.length === 0) return null
  const names = value
    .map((item) => {
      if (!item || typeof item !== "object") return ""
      const medication = (item as { medication?: { display_name?: unknown } }).medication
      return typeof medication?.display_name === "string" ? medication.display_name : ""
    })
    .filter(Boolean)
  return names.length > 0 ? names.join("; ") : null
}

export function readOlaWebhook(body: unknown): OlaWebhookBody | null {
  if (!body || typeof body !== "object") return null
  const record = body as Record<string, unknown>
  const caseId = record.case_id
  const eventType = record.event_type || record.type
  if (typeof caseId !== "string" || typeof eventType !== "string") return null
  if (!caseId.trim() || !eventType.trim()) return null
  return {
    caseId: caseId.trim(),
    eventType: eventType.trim(),
    detail: prescriptionSummary(record.prescription),
  }
}

const ALREADY_PAID = new Set(["captured", "paid", "paid_in_person", "paid_zelle"])

/** Doctor approval charges the card. A denial releases a hold that has not been captured. */
async function settleCardForClinicianDecision(
  decision: OlaClinicianDecision,
  intakeId: string,
  stripeId: string,
  paymentStatus: string
): Promise<void> {
  if (!stripeId) return

  if (decision === "prescription_submitted" || decision === "completed") {
    if (ALREADY_PAID.has(paymentStatus)) return
    const captured = await capturePaymentHold(stripeId)
    if (!captured.ok) {
      console.error("[ola/webhook] card capture failed", intakeId, captured.error)
      await sql(
        `UPDATE weight_loss_intake SET payment_status = $1, updated_at = NOW() WHERE id = $2 AND payment_status IS DISTINCT FROM 'captured'`,
        ["failed", intakeId]
      ).catch(() => [])
      return
    }
    await sql(
      `UPDATE weight_loss_intake SET payment_status = $1, updated_at = NOW() WHERE id = $2`,
      ["captured", intakeId]
    )
    return
  }

  if (decision === "denied") {
    if (ALREADY_PAID.has(paymentStatus)) return
    const released = await cancelPaymentHold(stripeId)
    if (!released) {
      console.error("[ola/webhook] card release failed", intakeId)
      return
    }
    await sql(
      `UPDATE weight_loss_intake SET payment_status = $1, updated_at = NOW() WHERE id = $2`,
      ["released", intakeId]
    )
  }
}

export async function applyOlaWebhook(event: OlaWebhookBody): Promise<boolean> {
  const mapped = olaDecisionFromEvent(event.eventType)
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_decision TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_decision_detail TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_decision_at TIMESTAMPTZ`, []).catch(() => [])
  await sql(`ALTER TABLE weight_loss_intake ADD COLUMN IF NOT EXISTS ola_resend_case_id TEXT`, []).catch(() => [])

  const rows = await sql(
    `UPDATE weight_loss_intake
     SET partner_status = $2,
         ola_decision = $3,
         ola_decision_detail = COALESCE($4, ola_decision_detail),
         ola_decision_at = NOW(),
         status = CASE
           WHEN $5::text IS NULL THEN status
           WHEN $5 = 'provider_denied' THEN $5
           WHEN status IN ('shipped', 'preparing', 'completed') THEN status
           ELSE $5
         END,
         updated_at = NOW()
     WHERE partner_case_id = $1 OR ola_resend_case_id = $1
     RETURNING id, stripe_payment_intent_id, payment_status`,
    [event.caseId, event.eventType, mapped.decision, event.detail, mapped.status]
  )
  for (const row of rows) {
    const record = row as {
      id?: unknown
      stripe_payment_intent_id?: unknown
      payment_status?: unknown
    }
    const intakeId = String(record.id ?? "")
    const stripeId = String(record.stripe_payment_intent_id ?? "").trim()
    const paymentStatus = String(record.payment_status ?? "")
    if (!intakeId || !stripeId) continue
    await settleCardForClinicianDecision(mapped.decision, intakeId, stripeId, paymentStatus)
  }
  if (rows.length > 0) return true

  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ola_decision TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ola_decision_detail TEXT`, []).catch(() => [])
  await sql(`ALTER TABLE patient_intake ADD COLUMN IF NOT EXISTS ola_decision_at TIMESTAMPTZ`, []).catch(() => [])

  const edRows = await sql(
    `UPDATE patient_intake
     SET partner_status = $2,
         ola_decision = $3,
         ola_decision_detail = COALESCE($4, ola_decision_detail),
         ola_decision_at = NOW(),
         status = CASE
           WHEN $5::text IS NULL THEN status
           WHEN $5 = 'provider_denied' THEN $5
           WHEN status IN ('shipped', 'preparing', 'completed') THEN status
           ELSE $5
         END
     WHERE partner_case_id = $1
     RETURNING id`,
    [event.caseId, event.eventType, mapped.decision, event.detail, mapped.status]
  ).catch(() => [])
  return edRows.length > 0
}
