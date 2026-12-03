import "server-only"
import { sql } from "@/lib/db"
import { weightLossOrderProfit } from "@/lib/glp-order-profit"

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export type ProfitReportOrder = {
  id: string
  name: string
  email: string
  treatmentLabel: string
  earnedAt: string
  patientPaid: number
  medicationCost: number
  doctorFee: number
  shipping: number
  profit: number
}

export type ProfitReportPatient = {
  email: string
  name: string
  orderCount: number
  medicationCost: number
  doctorFee: number
  shipping: number
  profit: number
}

export type ProfitReport = {
  from: string
  to: string
  orderCount: number
  patientCount: number
  patientPaid: number
  medicationCost: number
  doctorFee: number
  shipping: number
  profit: number
  patients: ProfitReportPatient[]
  orders: ProfitReportOrder[]
}

function text(value: unknown): string {
  return value == null ? "" : String(value).trim()
}

function money(value: number): number {
  return Math.round(value * 100) / 100
}

export function isReportDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function isoDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString()
  const raw = text(value)
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toISOString()
}

async function loadEarnedOrders(from: string, to: string): Promise<Record<string, unknown>[]> {
  const paid = `lower(coalesce(payment_status, '')) IN ('captured', 'paid_in_person', 'paid_zelle', 'paid')`
  const open = `lower(coalesce(status, '')) NOT IN ('cancelled', 'canceled', 'provider_denied', 'denied')`
  const shared = `id, first_name, last_name, email, state, status, payment_status,
            selected_program, selected_billing_plan, selected_dose_tier, partner_case_id, partner_status,
            created_at, updated_at`
  const queries = [
    `SELECT ${shared}, billing_kit_count, ola_sent_at
     FROM weight_loss_intake
     WHERE lower(coalesce(partner_status, '')) = 'sent_to_clinician_network'
       AND ${paid}
       AND ${open}
       AND (COALESCE(ola_sent_at, updated_at, created_at) AT TIME ZONE 'America/Detroit')::date BETWEEN $1::date AND $2::date
     ORDER BY COALESCE(ola_sent_at, updated_at, created_at) DESC`,
    `SELECT ${shared}, billing_kit_count
     FROM weight_loss_intake
     WHERE lower(coalesce(partner_status, '')) = 'sent_to_clinician_network'
       AND ${paid}
       AND ${open}
       AND (COALESCE(updated_at, created_at) AT TIME ZONE 'America/Detroit')::date BETWEEN $1::date AND $2::date
     ORDER BY COALESCE(updated_at, created_at) DESC`,
    `SELECT ${shared}
     FROM weight_loss_intake
     WHERE lower(coalesce(partner_status, '')) = 'sent_to_clinician_network'
       AND ${paid}
       AND ${open}
       AND (COALESCE(updated_at, created_at) AT TIME ZONE 'America/Detroit')::date BETWEEN $1::date AND $2::date
     ORDER BY COALESCE(updated_at, created_at) DESC`,
  ]
  for (const query of queries) {
    try {
      return await sql(query, [from, to])
    } catch {
      continue
    }
  }
  return []
}

export async function profitReport(from: string, to: string): Promise<ProfitReport> {
  const found = await loadEarnedOrders(from, to)
  const orders: ProfitReportOrder[] = []
  for (const row of found) {
    const programId = text(row.selected_program)
    const partnerPricing = Boolean(text(row.partner_case_id)) || text(row.payment_status) === "paid_zelle"
    const profit = weightLossOrderProfit({
      programId,
      doseId: text(row.selected_dose_tier),
      billingPlan: text(row.selected_billing_plan),
      kitCount: row.billing_kit_count == null ? null : Number(row.billing_kit_count),
      state: text(row.state) || null,
      partnerPricing,
    })
    if (!profit) continue
    const medication = programId === "tirzepatide" ? "Tirzepatide" : programId === "semaglutide" ? "Semaglutide" : "Weight loss"
    orders.push({
      id: text(row.id),
      name: `${text(row.first_name)} ${text(row.last_name)}`.trim() || "Unknown patient",
      email: text(row.email),
      treatmentLabel: `${medication} · ${profit.doseLabel}`,
      earnedAt: isoDate(row.ola_sent_at || row.updated_at || row.created_at),
      patientPaid: profit.patientPaid,
      medicationCost: profit.medicationCost,
      doctorFee: profit.doctorFee,
      shipping: profit.shipping,
      profit: profit.profit,
    })
  }

  const byPatient = new Map<string, ProfitReportPatient>()
  for (const order of orders) {
    const key = order.email.toLowerCase() || order.name.toLowerCase()
    const existing = byPatient.get(key)
    if (!existing) {
      byPatient.set(key, {
        email: order.email,
        name: order.name,
        orderCount: 1,
        medicationCost: order.medicationCost,
        doctorFee: order.doctorFee,
        shipping: order.shipping,
        profit: order.profit,
      })
      continue
    }
    existing.orderCount += 1
    existing.medicationCost = money(existing.medicationCost + order.medicationCost)
    existing.doctorFee = money(existing.doctorFee + order.doctorFee)
    existing.shipping = money(existing.shipping + order.shipping)
    existing.profit = money(existing.profit + order.profit)
    if (existing.name === "Unknown patient" && order.name !== "Unknown patient") existing.name = order.name
  }

  const patients = [...byPatient.values()].sort((a, b) => b.profit - a.profit || a.name.localeCompare(b.name))
  const sum = (pick: (order: ProfitReportOrder) => number) => money(orders.reduce((total, order) => total + pick(order), 0))

  return {
    from,
    to,
    orderCount: orders.length,
    patientCount: patients.length,
    patientPaid: sum((order) => order.patientPaid),
    medicationCost: sum((order) => order.medicationCost),
    doctorFee: sum((order) => order.doctorFee),
    shipping: sum((order) => order.shipping),
    profit: sum((order) => order.profit),
    patients,
    orders,
  }
}
