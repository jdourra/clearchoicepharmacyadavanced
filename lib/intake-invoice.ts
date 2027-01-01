import "server-only"
import { sql } from "@/lib/db"
import { calculateEdTotalBilled, getEdTrocheProduct, type EdBillingPlan } from "@/lib/ed-troche-catalog"
import { createAndEmailBalanceRequest, listBalanceRequestsForPatient } from "@/lib/patient-balance"
import type { PatientBalanceRequest } from "@/lib/patient-balance-types"
import {
  getClinicalIntakeDetail,
  isAdminIntakeServiceType,
  type AdminIntakeServiceType,
} from "@/lib/telehealth/intake-registry"
import { getTrtPrice, getTrtProgram, type TrtBillingPlan } from "@/lib/trt-catalog"
import { getWeightLossChargeSummary } from "@/lib/weight-loss-dose-review"

const PAID_STATUSES = new Set(["captured", "paid_in_person", "paid_zelle", "paid", "authorized"])
const CLOSED_STATUSES = new Set(["cancelled", "provider_denied"])
const INVOICE_SERVICES = new Set(["weight_loss", "mens_health", "trt"])

export type IntakeInvoiceQuote = {
  amount: number
  description: string
}

export type IntakeInvoiceState = {
  unpaid: boolean
  canSend: boolean
  reason: string | null
  amount: number | null
  description: string | null
  patientId: string | null
  requests: PatientBalanceRequest[]
}

function paymentStatusOf(detail: Record<string, unknown>): string {
  return String(detail.payment_status ?? "").trim()
}

function intakeIsUnpaid(detail: Record<string, unknown>): boolean {
  return !PAID_STATUSES.has(paymentStatusOf(detail))
}

export function quoteIntakeInvoice(
  serviceType: string,
  detail: Record<string, unknown>
): IntakeInvoiceQuote | null {
  const intakeId = String(detail.id ?? "").trim()
  if (serviceType === "weight_loss") {
    const summary = getWeightLossChargeSummary(detail)
    if (!summary || summary.quote.totalBilled < 1) return null
    return {
      amount: summary.quote.totalBilled,
      description: `${summary.programName} ${summary.timeframeLabel} ${intakeId}`.trim(),
    }
  }

  if (serviceType === "mens_health") {
    const productId = String(detail.selected_product ?? "")
    const product = getEdTrocheProduct(productId)
    const plan = String(detail.selected_billing_plan ?? "monthly") as EdBillingPlan
    const amount = calculateEdTotalBilled(productId, plan)
    if (!product || amount < 1) return null
    return {
      amount,
      description: `${product.name} ${plan} ${intakeId}`.trim(),
    }
  }

  if (serviceType === "trt") {
    const programId = String(detail.selected_program ?? "")
    const program = getTrtProgram(programId)
    const plan = String(detail.selected_billing_plan ?? "monthly") as TrtBillingPlan
    const amount = getTrtPrice(programId, plan)?.totalBilled ?? 0
    if (!program || amount < 1) return null
    return {
      amount,
      description: `${program.name} ${plan} ${intakeId}`.trim(),
    }
  }

  return null
}

async function resolvePatient(detail: Record<string, unknown>): Promise<{
  id: string
  email: string
  name: string
} | null> {
  const patientId = String(detail.patient_id ?? "").trim()
  if (patientId) {
    const rows = await sql(
      `SELECT id, email, first_name, last_name FROM patients WHERE id = $1 LIMIT 1`,
      [patientId]
    )
    if (rows[0]) {
      return {
        id: String(rows[0].id),
        email: String(rows[0].email || detail.email || ""),
        name: `${rows[0].first_name || ""} ${rows[0].last_name || ""}`.trim(),
      }
    }
  }

  const email = String(detail.email ?? "").trim().toLowerCase()
  if (!email) return null
  const rows = await sql(
    `SELECT id, email, first_name, last_name FROM patients WHERE LOWER(email) = $1 LIMIT 1`,
    [email]
  )
  if (!rows[0]) return null
  return {
    id: String(rows[0].id),
    email: String(rows[0].email || email),
    name: `${rows[0].first_name || ""} ${rows[0].last_name || ""}`.trim(),
  }
}

function requestsForIntake(requests: PatientBalanceRequest[], intakeId: string): PatientBalanceRequest[] {
  return requests.filter((request) => request.description.includes(intakeId))
}

export async function getIntakeInvoiceState(
  serviceType: string,
  intakeId: string
): Promise<IntakeInvoiceState> {
  if (!isAdminIntakeServiceType(serviceType) || !INVOICE_SERVICES.has(serviceType)) {
    return {
      unpaid: false,
      canSend: false,
      reason: "Invoices are sent for weight loss, men's health, and hormone therapy intakes.",
      amount: null,
      description: null,
      patientId: null,
      requests: [],
    }
  }

  const detail = await getClinicalIntakeDetail(serviceType as AdminIntakeServiceType, intakeId)
  if (!detail) {
    return {
      unpaid: false,
      canSend: false,
      reason: "Intake not found.",
      amount: null,
      description: null,
      patientId: null,
      requests: [],
    }
  }

  const quote = quoteIntakeInvoice(serviceType, detail)
  const patient = await resolvePatient(detail)
  const requests = patient ? requestsForIntake(await listBalanceRequestsForPatient(patient.id), intakeId) : []
  const unpaid = intakeIsUnpaid(detail) && !CLOSED_STATUSES.has(String(detail.status ?? ""))

  if (CLOSED_STATUSES.has(String(detail.status ?? ""))) {
    return {
      unpaid: false,
      canSend: false,
      reason: "This intake is closed.",
      amount: quote?.amount ?? null,
      description: quote?.description ?? null,
      patientId: patient?.id ?? null,
      requests,
    }
  }

  if (!intakeIsUnpaid(detail)) {
    return {
      unpaid: false,
      canSend: false,
      reason: "This intake already has payment on file.",
      amount: quote?.amount ?? null,
      description: quote?.description ?? null,
      patientId: patient?.id ?? null,
      requests,
    }
  }

  if (!quote) {
    return {
      unpaid,
      canSend: false,
      reason: "The invoice amount could not be calculated for this order.",
      amount: null,
      description: null,
      patientId: patient?.id ?? null,
      requests,
    }
  }

  if (!patient) {
    return {
      unpaid,
      canSend: false,
      reason: "This intake is not linked to a customer account yet.",
      amount: quote.amount,
      description: quote.description,
      patientId: null,
      requests,
    }
  }

  return {
    unpaid,
    canSend: true,
    reason: null,
    amount: quote.amount,
    description: quote.description,
    patientId: patient.id,
    requests,
  }
}

export async function sendIntakeInvoice(params: {
  serviceType: string
  intakeId: string
  staffId?: string | null
}): Promise<{
  emailSent: boolean
  emailError?: string
  request: PatientBalanceRequest
  amount: number
  description: string
}> {
  const state = await getIntakeInvoiceState(params.serviceType, params.intakeId)
  if (!state.canSend || state.amount == null || !state.description || !state.patientId) {
    throw new Error(state.reason || "This intake cannot be invoiced.")
  }

  const detail = await getClinicalIntakeDetail(
    params.serviceType as AdminIntakeServiceType,
    params.intakeId
  )
  if (!detail) throw new Error("Intake not found.")

  const patient = await resolvePatient(detail)
  if (!patient?.email) throw new Error("Patient email is required")

  const result = await createAndEmailBalanceRequest({
    patientId: patient.id,
    patientEmail: patient.email,
    patientName: patient.name || `${detail.first_name || ""} ${detail.last_name || ""}`.trim(),
    amountDollars: state.amount,
    description: state.description,
    staffId: params.staffId,
    intakeId: params.intakeId,
    serviceType: params.serviceType,
  })

  return {
    emailSent: result.emailSent,
    emailError: result.emailError,
    request: result.request,
    amount: state.amount,
    description: state.description,
  }
}
