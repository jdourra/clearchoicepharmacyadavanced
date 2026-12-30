const NOT_SENT_STATUSES = new Set([
  "",
  "ready_for_clinician_network",
  "waiting_for_payment",
  "waiting_for_service_key",
  "waiting_for_pharmacy",
  "needs_video_visit",
  "clinician_network_error",
  "queued_for_manual_review",
])

const PENDING_REVIEW_STATUSES = new Set([
  "pending_provider_review",
  "pending_review",
  "provider_follow_up",
])

/** True after Ola has accepted the consult, including later clinician updates. */
export function weightLossIntakeReachedOla(
  partnerStatus: string | null | undefined,
  partnerCaseId?: string | null
): boolean {
  const status = String(partnerStatus || "").trim().toLowerCase()
  if (status === "sent_to_clinician_network") return true
  if (status.startsWith("case_") || status === "prescription_submitted") return true
  if (NOT_SENT_STATUSES.has(status)) return false
  return Boolean(String(partnerCaseId || "").trim()) && status !== "waiting_for_service_key"
}

/** Pending weight-loss intakes that still need a staff send to Ola. */
export function weightLossIntakeNeedsOlaSendAlert(
  status: string | null | undefined,
  partnerStatus: string | null | undefined,
  partnerCaseId?: string | null
): boolean {
  if (!PENDING_REVIEW_STATUSES.has(String(status || "").trim())) return false
  return !weightLossIntakeReachedOla(partnerStatus, partnerCaseId)
}

export function edIntakeReachedOla(
  partnerStatus: string | null | undefined,
  partnerCaseId?: string | null
): boolean {
  return weightLossIntakeReachedOla(partnerStatus, partnerCaseId)
}

/** Pending tadalafil or combination intakes that still need a send to Ola. Sildenafil is excluded. */
export function edIntakeNeedsOlaSendAlert(
  status: string | null | undefined,
  partnerStatus: string | null | undefined,
  partnerCaseId: string | null | undefined,
  product: string | null | undefined
): boolean {
  const productId = String(product || "").trim()
  if (productId !== "tadalafil-daily" && productId !== "combination-troche") return false
  if (!PENDING_REVIEW_STATUSES.has(String(status || "").trim())) return false
  return !edIntakeReachedOla(partnerStatus, partnerCaseId)
}
