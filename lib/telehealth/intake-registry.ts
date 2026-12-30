import "server-only"
import { sql } from "@/lib/db"
import type { ClinicalServiceType } from "@/lib/telehealth/types"
import { SPECIALTY_INTAKE_STATUS } from "@/lib/specialty-pharmacy-catalog"

export type AdminIntakeServiceType = ClinicalServiceType | "specialty_pharmacy" | "prescription_telemedicine"

export type IntakeListItem = {
  serviceType: AdminIntakeServiceType
  serviceLabel: string
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  state: string | null
  status: string
  treatmentLabel: string
  stripePaymentIntentId: string | null
  paymentStatus: string | null
  patientId: string | null
  createdAt: string
  delayCourtesyPercent: 5 | 10 | null
  partnerStatus: string | null
  partnerCaseId: string | null
}

export const PENDING_INTAKE_STATUSES = [
  "pending_provider_review",
  "pending_review",
  "provider_follow_up",
] as const

export const APPROVED_INTAKE_STATUSES = [
  "rx_at_pharmacy",
  "preparing",
  "shipped",
  "completed",
  "ready_for_fulfillment",
  "ready_for_dispatch",
  "dispatched",
  "coordinating_transfer",
  "prior_auth_in_progress",
  "copay_assistance",
] as const

export const SERVICE_LABELS: Record<AdminIntakeServiceType, string> = {
  mens_health: "Men's Health (ED Troches)",
  trt: "TRT",
  weight_loss: "Weight Loss",
  iv_rejuvenation: "IV Rejuvenation",
  rejuvenation_vial: "Rejuvenation Vial",
  specialty_pharmacy: "Specialty Pharmacy",
  prescription_telemedicine: "Low-Cost Rx Telemedicine",
}

function rxTelemedicineTreatmentLabel(row: Record<string, unknown>): string {
  const meds = row.requested_medications
  if (Array.isArray(meds) && meds.length > 0) {
    return meds
      .map((m) => (m && typeof m === "object" ? String((m as Record<string, unknown>).name ?? "") : ""))
      .filter(Boolean)
      .join(", ")
  }
  const reason = row.visit_reason != null ? String(row.visit_reason) : ""
  return reason || "Telemedicine prescription"
}

export function isAdminIntakeServiceType(value: string): value is AdminIntakeServiceType {
  return value in SERVICE_LABELS
}

function rowToItem(
  serviceType: AdminIntakeServiceType,
  row: Record<string, unknown>,
  treatmentLabel: string
): IntakeListItem {
  return {
    serviceType,
    serviceLabel: SERVICE_LABELS[serviceType],
    id: String(row.id),
    firstName: String(row.first_name ?? ""),
    lastName: String(row.last_name ?? ""),
    email: String(row.email ?? ""),
    phone: row.phone != null ? String(row.phone) : null,
    state: row.state != null ? String(row.state) : null,
    status: String(row.status ?? ""),
    treatmentLabel,
    stripePaymentIntentId:
      row.stripe_payment_intent_id != null ? String(row.stripe_payment_intent_id) : null,
    paymentStatus: row.payment_status != null ? String(row.payment_status) : null,
    patientId: row.patient_id != null ? String(row.patient_id) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    delayCourtesyPercent:
      Number(row.delay_courtesy_percent) === 5
        ? 5
        : Number(row.delay_courtesy_percent) === 10
          ? 10
          : null,
    partnerStatus: row.partner_status != null ? String(row.partner_status) : null,
    partnerCaseId: row.partner_case_id != null ? String(row.partner_case_id) : null,
  }
}

export async function listClinicalIntakes(options?: {
  status?: string
  limit?: number
  /** Only intakes submitted at or before this time. */
  createdBefore?: Date
}): Promise<IntakeListItem[]> {
  const limit = Math.min(options?.limit ?? 100, options?.createdBefore ? 500 : 200)
  const statusFilter = options?.status

  let statusClause: string[] | null = null
  let paymentClause = ""

  if (!statusFilter || statusFilter === "pending") {
    statusClause = [...PENDING_INTAKE_STATUSES]
  } else if (statusFilter === "approved") {
    statusClause = [...APPROVED_INTAKE_STATUSES]
  } else if (statusFilter === "awaiting_payment") {
    statusClause = [...APPROVED_INTAKE_STATUSES]
    paymentClause = ` AND payment_status = 'awaiting_pharmacy'`
  } else if (statusFilter === "awaiting_shipment") {
    // Paid and approved, still waiting for the pharmacy to start processing.
    // "preparing" has left this queue.
    statusClause = ["rx_at_pharmacy", "ready_for_fulfillment", "ready_for_dispatch"]
    paymentClause = ` AND payment_status IN ('captured', 'paid_in_person', 'paid')`
  } else if (statusFilter === "all") {
    statusClause = null
  } else {
    statusClause = [statusFilter]
  }

  const statusParams: unknown[] = statusClause ?? []
  let ageClause = ""
  if (options?.createdBefore) {
    statusParams.push(options.createdBefore.toISOString())
    ageClause = ` AND created_at <= $${statusParams.length}`
  }

  const statusSql =
    statusClause == null
      ? paymentClause
        ? `WHERE ${paymentClause.replace(/^\s*AND\s+/i, "")}${ageClause}`
        : ageClause
          ? `WHERE ${ageClause.replace(/^\s*AND\s+/i, "")}`
          : ""
      : `WHERE status IN (${statusClause.map((_, i) => `$${i + 1}`).join(", ")})${paymentClause}${ageClause}`

  const queries = await Promise.all([
    sql(
      `SELECT id, first_name, last_name, email, phone, state, status, selected_product, stripe_payment_intent_id, payment_status, patient_id, created_at,
              partner_status, partner_case_id
       FROM patient_intake ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
      statusParams
    ).catch(() =>
      sql(
        `SELECT id, first_name, last_name, email, phone, state, status, selected_product, stripe_payment_intent_id, payment_status, patient_id, created_at
         FROM patient_intake ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
        statusParams
      ).catch(() => [])
    ),
    sql(
      `SELECT id, first_name, last_name, email, phone, state, status, selected_program, stripe_payment_intent_id, payment_status, patient_id, created_at,
              CASE
                WHEN COALESCE(additional_concerns, '') LIKE '%courtesy_5pct_delay_if_approved%' THEN 5
                WHEN COALESCE(additional_concerns, '') LIKE '%courtesy_10pct_if_approved%' THEN 10
                ELSE NULL
              END AS delay_courtesy_percent
       FROM trt_intake ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
      statusParams
    ).catch(() => []),
    sql(
      `SELECT id, first_name, last_name, email, phone, state, status, selected_program, stripe_payment_intent_id, payment_status, patient_id, created_at,
              partner_status, partner_case_id,
              CASE
                WHEN COALESCE(additional_concerns, '') LIKE '%courtesy_5pct_delay_if_approved%' THEN 5
                WHEN COALESCE(additional_concerns, '') LIKE '%courtesy_10pct_if_approved%' THEN 10
                ELSE NULL
              END AS delay_courtesy_percent
       FROM weight_loss_intake ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
      statusParams
    ).catch(() =>
      sql(
        `SELECT id, first_name, last_name, email, phone, state, status, selected_program, stripe_payment_intent_id, payment_status, patient_id, created_at,
                CASE
                  WHEN COALESCE(additional_concerns, '') LIKE '%courtesy_5pct_delay_if_approved%' THEN 5
                  WHEN COALESCE(additional_concerns, '') LIKE '%courtesy_10pct_if_approved%' THEN 10
                  ELSE NULL
                END AS delay_courtesy_percent
         FROM weight_loss_intake ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
        statusParams
      ).catch(() => [])
    ),
    sql(
      `SELECT id, first_name, last_name, email, phone, shipping_state AS state, status, selected_vial_title, stripe_payment_intent_id, payment_status, patient_id, created_at,
              CASE
                WHEN COALESCE(additional_notes, '') LIKE '%courtesy_5pct_delay_if_approved%' THEN 5
                WHEN COALESCE(additional_notes, '') LIKE '%courtesy_10pct_if_approved%' THEN 10
                ELSE NULL
              END AS delay_courtesy_percent
       FROM rejuvenation_vial_intakes ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
      statusParams
    ).catch(() => []),
    sql(
      `SELECT id, first_name, last_name, email, phone, service_state AS state, status, selected_package_title, stripe_payment_intent_id, payment_status, patient_id, created_at,
              CASE
                WHEN COALESCE(additional_notes, '') LIKE '%courtesy_5pct_delay_if_approved%' THEN 5
                WHEN COALESCE(additional_notes, '') LIKE '%courtesy_10pct_if_approved%' THEN 10
                ELSE NULL
              END AS delay_courtesy_percent
       FROM iv_booking_requests ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
      statusParams
    ).catch(() => []),
    sql(
      `SELECT id, first_name, last_name, email, phone, state, status, selected_medication, payment_status, patient_id, created_at,
              CASE
                WHEN COALESCE(additional_notes, '') LIKE '%courtesy_5pct_delay_if_approved%' THEN 5
                WHEN COALESCE(additional_notes, '') LIKE '%courtesy_10pct_if_approved%' THEN 10
                ELSE NULL
              END AS delay_courtesy_percent
       FROM specialty_intake ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
      statusParams
    ).catch(() => []),
    sql(
      `SELECT id, first_name, last_name, email, phone, state, status, requested_medications, visit_reason, stripe_payment_intent_id, payment_status, patient_id, created_at
       FROM prescription_telemedicine_intake ${statusSql} ORDER BY created_at DESC LIMIT ${limit}`,
      statusParams
    ).catch(() => []),
  ])

  const [mens, trt, weight, vial, iv, specialty, rxTelemedicine] = queries

  const items: IntakeListItem[] = [
    ...mens.map((r: Record<string, unknown>) =>
      rowToItem("mens_health", r, String(r.selected_product ?? "ED Troches"))
    ),
    ...trt.map((r: Record<string, unknown>) =>
      rowToItem("trt", r, String(r.selected_program ?? "TRT"))
    ),
    ...weight.map((r: Record<string, unknown>) =>
      rowToItem("weight_loss", r, String(r.selected_program ?? "Weight Loss"))
    ),
    ...vial.map((r: Record<string, unknown>) =>
      rowToItem("rejuvenation_vial", r, String(r.selected_vial_title ?? "Rejuvenation Vial"))
    ),
    ...iv.map((r: Record<string, unknown>) =>
      rowToItem("iv_rejuvenation", r, String(r.selected_package_title ?? "IV Package"))
    ),
    ...specialty.map((r: Record<string, unknown>) =>
      rowToItem("specialty_pharmacy", r, String(r.selected_medication ?? "Specialty Medication"))
    ),
    ...rxTelemedicine.map((r: Record<string, unknown>) =>
      rowToItem("prescription_telemedicine", r, rxTelemedicineTreatmentLabel(r))
    ),
  ]

  return items
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit)
}

export async function getClinicalIntakeDetail(
  serviceType: AdminIntakeServiceType,
  id: string
): Promise<Record<string, unknown> | null> {
  const table = tableForAdminService(serviceType)
  const rows = await sql(`SELECT * FROM ${table} WHERE id = $1`, [id]).catch(() => [])
  return rows[0] ?? null
}

export function tableForAdminService(serviceType: AdminIntakeServiceType): string {
  switch (serviceType) {
    case "mens_health":
      return "patient_intake"
    case "trt":
      return "trt_intake"
    case "weight_loss":
      return "weight_loss_intake"
    case "rejuvenation_vial":
      return "rejuvenation_vial_intakes"
    case "iv_rejuvenation":
      return "iv_booking_requests"
    case "specialty_pharmacy":
      return "specialty_intake"
    case "prescription_telemedicine":
      return "prescription_telemedicine_intake"
  }
}

export function treatmentLabelFromDetail(
  serviceType: AdminIntakeServiceType,
  detail: Record<string, unknown>
): string {
  switch (serviceType) {
    case "mens_health":
      return String(detail.selected_product ?? "ED Troches")
    case "trt":
      return String(detail.selected_program ?? "TRT")
    case "weight_loss":
      return String(detail.selected_program ?? "Weight Loss")
    case "rejuvenation_vial":
      return String(detail.selected_vial_title ?? detail.selected_vial ?? "Rejuvenation Vial")
    case "iv_rejuvenation":
      return String(detail.selected_package_title ?? detail.selected_package ?? "IV Package")
    case "specialty_pharmacy":
      return String(detail.selected_medication ?? "Specialty Medication")
    case "prescription_telemedicine":
      return rxTelemedicineTreatmentLabel(detail)
  }
}

export { SPECIALTY_INTAKE_STATUS }
