import "server-only"
import { notifyAdminAlert } from "@/lib/staff-notify"
import { SITE_URL } from "@/lib/site-config"

export async function notifyWeightLossOlaNotSent(params: {
  submissionId: string
  firstName: string
  lastName: string
  paymentStatus?: string | null
  partnerStatus?: string | null
  reason: string
}): Promise<void> {
  const name = `${params.firstName} ${params.lastName}`.trim() || "Patient"
  const reason = params.reason.trim() || "The intake was saved, but Ola did not receive the consult."
  const body = [
    "A weight-loss intake was not sent to Ola.",
    "",
    `Patient: ${name}`,
    `Intake: ${params.submissionId}`,
    params.paymentStatus ? `Payment: ${params.paymentStatus}` : null,
    params.partnerStatus ? `Clinician network status: ${params.partnerStatus}` : null,
    `Reason: ${reason}`,
    "",
    `Open intake: ${SITE_URL}/admin/intakes/weight_loss/${params.submissionId}`,
  ]
    .filter(Boolean)
    .join("\n")

  await notifyAdminAlert({
    subject: `NOT SENT to Ola — ${name}`,
    body,
  })
}

export async function notifyEdOlaNotSent(params: {
  submissionId: string
  firstName: string
  lastName: string
  paymentStatus?: string | null
  partnerStatus?: string | null
  reason: string
}): Promise<void> {
  const name = `${params.firstName} ${params.lastName}`.trim() || "Patient"
  const reason = params.reason.trim() || "The intake was saved, but Ola did not receive the consult."
  const body = [
    "An ED intake was not sent to Ola.",
    "",
    `Patient: ${name}`,
    `Intake: ${params.submissionId}`,
    params.paymentStatus ? `Payment: ${params.paymentStatus}` : null,
    params.partnerStatus ? `Clinician network status: ${params.partnerStatus}` : null,
    `Reason: ${reason}`,
    "",
    `Open intake: ${SITE_URL}/admin/intakes/mens_health/${params.submissionId}`,
  ]
    .filter(Boolean)
    .join("\n")

  await notifyAdminAlert({
    subject: `NOT SENT to Ola — ${name}`,
    body,
  })
}
