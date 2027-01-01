"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AdminShell } from "@/components/admin-shell"
import { DoctorShell } from "@/components/doctor-shell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { formatPortalStatus } from "@/lib/patient-portal-types"
import { PRIMARY_PHYSICIAN } from "@/lib/clinical-provider"
import { buildIntakeReviewLayout } from "@/lib/intake-admin-display"
import { WEIGHT_LOSS_LIVE_VISIT_ADDON } from "@/lib/weight-loss-catalog"
import {
  formatWeightLossDoseLabel,
  formatWeightLossDoseStrength,
  getPatientRequestedWeightLossDose,
  getWeightLossChargeSummary,
  isLikelyGlpNaive,
  listWeightLossDosesForProgram,
  resolvePatientRequestedBillingKitCount,
  resolveWeightLossBillingKitCount,
  resolveWeightLossDoseIdFromDetail,
  suggestWeightLossRxQuantity,
  weightLossDrugName,
} from "@/lib/weight-loss-dose-review"
import { formatWeightLossSupplyFromKitCount } from "@/lib/weight-loss-catalog"
import { WeightLossChargeHighlight } from "@/components/weight-loss-charge-highlight"
import { formatPaymentStatus } from "@/lib/intake-payment-status"
import { olaDecisionNotice } from "@/lib/ola/webhook-decision"
import {
  edIntakeNeedsOlaSendAlert,
  edIntakeReachedOla,
  weightLossIntakeNeedsOlaSendAlert,
  weightLossIntakeReachedOla,
} from "@/lib/ola/handoff-status"
import { staffAuthFetch } from "@/lib/staff-session"
import {
  buildWeightLossApprovalNote,
  WEIGHT_LOSS_DIABETES_OPTIONS,
  type WeightLossDiabetesStatus,
} from "@/lib/weight-loss-approval-note"
import type { ClinicalRxPayload } from "@/lib/clinical-prescription-types"
import type { PatientBalanceRequest } from "@/lib/patient-balance-types"
import { ExternalLink, ChevronDown, Loader2, Printer, Mail } from "lucide-react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import type { AdminIntakeServiceType } from "@/lib/telehealth/intake-registry"
import { AdminIntakePharmacyFulfillmentPanel } from "@/components/admin-intake-pharmacy-fulfillment"
import { AdminIntakeCancelPanel } from "@/components/admin-intake-cancel-panel"

const RX_SERVICES = new Set([
  "weight_loss",
  "trt",
  "rejuvenation_vial",
  "mens_health",
  "prescription_telemedicine",
])

type AdminIntakeDetailViewProps = {
  serviceType: AdminIntakeServiceType | string
  id: string
  serviceLabel: string
  treatmentLabel: string
  detail: Record<string, unknown>
  suggestedPrescription?: ClinicalRxPayload
  existingPrescription?: {
    id: string
    status: string
    medicationName: string
  } | null
  dropboxSignConfigured?: boolean
  /** Which staff portal is hosting this review UI. */
  portal?: "admin" | "doctor"
  onReload?: () => void
}

function IdImagePanel({
  serviceType,
  intakeId,
  side,
  hasKey,
}: {
  serviceType: string
  intakeId: string
  side: "front" | "back"
  hasKey: boolean
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!hasKey) return

    let active = true
    let objectUrl: string | null = null

    const load = async () => {
      setLoading(true)
      setError("")
      setBlobUrl(null)
      try {
        const res = await staffAuthFetch(
          `/api/admin/intakes/${serviceType}/${intakeId}/id-file?side=${side}`
        )
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.error || `Could not load ID (${res.status})`)
        }
        const blob = await res.blob()
        objectUrl = URL.createObjectURL(blob)
        if (active) setBlobUrl(objectUrl)
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load ID image")
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [serviceType, intakeId, side, hasKey, reloadKey])

  const label = side === "front" ? "Photo ID — Front" : "Photo ID — Back"

  if (!hasKey) {
    return (
      <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground text-center">
        {label}: not uploaded
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{label}</p>
        <Button type="button" variant="ghost" size="sm" onClick={() => setReloadKey((k) => k + 1)} disabled={loading}>
          Reload
        </Button>
      </div>
      {loading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center border rounded-lg">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {blobUrl && !loading && (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={blobUrl}
            alt={label}
            className="w-full max-h-72 object-contain rounded-lg border bg-muted/30"
          />
          <Button type="button" variant="outline" size="sm" asChild>
            <a href={blobUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 mr-2" />
              Open full size
            </a>
          </Button>
        </div>
      )}
    </div>
  )
}

export function AdminIntakeDetailView({
  serviceType,
  id,
  serviceLabel,
  treatmentLabel,
  detail,
  suggestedPrescription,
  existingPrescription,
  dropboxSignConfigured = false,
  portal = "admin",
  onReload,
}: AdminIntakeDetailViewProps) {
  const router = useRouter()
  const queueHref = portal === "doctor" ? "/doctor/intakes" : "/admin/intakes"
  const Shell = portal === "doctor" ? DoctorShell : AdminShell
  const canDecide = portal === "doctor"
  const [submitting, setSubmitting] = useState<string | null>(null)
  const [note, setNote] = useState("")
  const [approvalNoteChecked, setApprovalNoteChecked] = useState(false)
  const [diabetesStatus, setDiabetesStatus] = useState<WeightLossDiabetesStatus | "">("")
  const [error, setError] = useState("")
  const [reviewMessage, setReviewMessage] = useState("")
  const [liveVisitRequired, setLiveVisitRequired] = useState(false)
  const [markingPaid, setMarkingPaid] = useState<string | null>(null)
  const [confirmingZelle, setConfirmingZelle] = useState(false)
  const [sendingOla, setSendingOla] = useState(false)
  const [sendingReceipt, setSendingReceipt] = useState(false)
  const [sendingInvoice, setSendingInvoice] = useState(false)
  const [invoiceAmount, setInvoiceAmount] = useState<number | null>(null)
  const [invoiceReason, setInvoiceReason] = useState<string | null>(null)
  const [invoiceCanSend, setInvoiceCanSend] = useState(false)
  const [invoiceUnpaid, setInvoiceUnpaid] = useState(false)
  const [invoiceRequests, setInvoiceRequests] = useState<PatientBalanceRequest[]>([])
  const [receiptSentAt, setReceiptSentAt] = useState<string | null>(
    detail.receipt_sent_at ? String(detail.receipt_sent_at) : null
  )
  const [zelleReceipt, setZelleReceipt] = useState<{
    transactionId: string
    orderId: string
    sentAt: string | null
  } | null>(null)
  const [sesSandbox, setSesSandbox] = useState<boolean | null>(null)
  const [sesHint, setSesHint] = useState<string | null>(null)
  const [sesReviewStatus, setSesReviewStatus] = useState<string | null>(null)
  const [rxMedication, setRxMedication] = useState(suggestedPrescription?.medicationName ?? "")
  const [rxStrength, setRxStrength] = useState(suggestedPrescription?.strength ?? "")
  const [rxDirections, setRxDirections] = useState(suggestedPrescription?.directions ?? "")
  const [rxQuantity, setRxQuantity] = useState(suggestedPrescription?.quantity ?? "")
  const [rxRefills, setRxRefills] = useState(String(suggestedPrescription?.refills ?? 0))
  const [clinicianEsignName, setClinicianEsignName] = useState("")
  const [messageSubject, setMessageSubject] = useState("")
  const [messageBody, setMessageBody] = useState("")
  const [sendingMessage, setSendingMessage] = useState(false)
  const [messageStatus, setMessageStatus] = useState("")

  const isWeightLoss = serviceType === "weight_loss"
  const isMensHealth = serviceType === "mens_health"
  const edProductId = String(detail.selected_product ?? "")
  const weightLossProgramId = String(detail.selected_program ?? "")
  const patientRequestedDose = isWeightLoss
    ? getPatientRequestedWeightLossDose(detail)
    : undefined
  const weightLossDoses = isWeightLoss ? listWeightLossDosesForProgram(weightLossProgramId) : []
  const currentPrescribedDoseId = isWeightLoss
    ? resolveWeightLossDoseIdFromDetail(detail)
    : ""
  const [prescribedDoseId, setPrescribedDoseId] = useState(
    currentPrescribedDoseId || patientRequestedDose?.id || weightLossDoses[0]?.id || ""
  )
  const patientRequestedKits = isWeightLoss
    ? resolvePatientRequestedBillingKitCount(detail)
    : 1
  const currentPrescribedKits = isWeightLoss
    ? resolveWeightLossBillingKitCount(detail)
    : 1
  const [prescribedKitCount, setPrescribedKitCount] = useState(
    String(Math.min(3, Math.max(1, currentPrescribedKits || patientRequestedKits)))
  )
  const glpNaive = isWeightLoss && isLikelyGlpNaive(detail)

  const applyPrescribedDose = (doseId: string, kits = Number(prescribedKitCount) || 1) => {
    setPrescribedDoseId(doseId)
    const dose = weightLossDoses.find((d) => d.id === doseId)
    if (!dose) return
    setRxMedication(weightLossDrugName(weightLossProgramId))
    setRxStrength(formatWeightLossDoseStrength(dose))
    setRxQuantity(suggestWeightLossRxQuantity(detail, kits))
  }

  const applyPrescribedKits = (kitsRaw: string) => {
    setPrescribedKitCount(kitsRaw)
    const kits = Number(kitsRaw) || 1
    if (prescribedDoseId) applyPrescribedDose(prescribedDoseId, kits)
    else setRxQuantity(suggestWeightLossRxQuantity(detail, kits))
  }

  useEffect(() => {
    staffAuthFetch("/api/admin/ses-health")
      .then(async (res) => {
        if (!res.ok) return
        const data = await res.json()
        setSesSandbox(data.canEmailPatients === false)
        setSesHint(data.productionAccessHint ?? null)
        setSesReviewStatus(data.reviewStatus ?? null)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (portal !== "admin") return
    let active = true
    staffAuthFetch(`/api/admin/intakes/${serviceType}/${id}/invoice`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!active) return
        if (!res.ok) {
          setInvoiceCanSend(false)
          setInvoiceReason(typeof data.error === "string" ? data.error : "Could not load the invoice.")
          return
        }
        setInvoiceCanSend(data.canSend === true)
        setInvoiceUnpaid(data.unpaid === true)
        setInvoiceAmount(typeof data.amount === "number" ? data.amount : null)
        setInvoiceReason(typeof data.reason === "string" ? data.reason : null)
        setInvoiceRequests(Array.isArray(data.requests) ? data.requests : [])
      })
      .catch(() => {
        if (active) setInvoiceReason("Could not load the invoice.")
      })
    return () => {
      active = false
    }
  }, [portal, serviceType, id])

  const patientName = `${detail.first_name ?? ""} ${detail.last_name ?? ""}`.trim()
  const layout = buildIntakeReviewLayout(
    serviceType as AdminIntakeServiceType,
    detail,
    id
  )
  const hasFrontId = Boolean(detail.id_front_key)
  const hasBackId = Boolean(detail.id_back_key)
  const hasStripeHold = Boolean(detail.stripe_payment_intent_id)
  const paymentStatus = String(detail.payment_status ?? (hasStripeHold ? "authorized" : "none"))
  const transferService = ["weight_loss", "mens_health", "trt", "prescription_telemedicine"].includes(
    String(serviceType)
  )
  const alreadyPaid = ["captured", "paid_in_person", "paid_zelle", "paid"].includes(paymentStatus)
  const payAtPharmacy =
    transferService &&
    (!hasStripeHold || paymentStatus === "awaiting_pharmacy" || paymentStatus === "failed")
  const clinicianDecision =
    isWeightLoss || isMensHealth ? olaDecisionNotice(String(detail.ola_decision ?? "")) : null
  const alreadySentToClinician =
    (isWeightLoss &&
      weightLossIntakeReachedOla(
        detail.partner_status != null ? String(detail.partner_status) : null,
        detail.partner_case_id != null ? String(detail.partner_case_id) : null
      )) ||
    (isMensHealth &&
      edIntakeReachedOla(
        detail.partner_status != null ? String(detail.partner_status) : null,
        detail.partner_case_id != null ? String(detail.partner_case_id) : null
      ))
  const canSendEdToOla =
    isMensHealth &&
    edIntakeNeedsOlaSendAlert(
      String(detail.status ?? ""),
      detail.partner_status != null ? String(detail.partner_status) : null,
      detail.partner_case_id != null ? String(detail.partner_case_id) : null,
      edProductId
    ) &&
    ["authorized", "captured", "paid", "paid_in_person", "paid_zelle"].includes(paymentStatus)
  const canConfirmZelle =
    transferService &&
    !hasStripeHold &&
    !alreadyPaid &&
    !alreadySentToClinician &&
    !zelleReceipt &&
    !["provider_denied", "cancelled"].includes(String(detail.status ?? ""))
  const canMarkPharmacyPaid =
    isWeightLoss &&
    payAtPharmacy &&
    !["captured", "paid_in_person", "paid_zelle"].includes(paymentStatus) &&
    ["rx_at_pharmacy", "preparing", "shipped", "completed"].includes(String(detail.status ?? ""))
  const canChargeLiveVisit =
    isWeightLoss && Number(prescribedKitCount) <= 1 && hasStripeHold
  const needsPrescription = RX_SERVICES.has(String(serviceType))

  const confirmZelleAndSend = async () => {
    setConfirmingZelle(true)
    setError("")
    setReviewMessage("")
    try {
      const confirmPath = isWeightLoss
        ? `/api/admin/intakes/weight_loss/${id}/zelle-received`
        : `/api/admin/intakes/${serviceType}/${id}/transfer-received`
      const res = await staffAuthFetch(confirmPath, {
        method: "POST",
      })
      const result = await res.json()
      if (!res.ok) {
        throw new Error(result.error || "Could not send this intake")
      }
      setZelleReceipt({
        transactionId: String(result.transactionId || id),
        orderId: String(result.orderId || ""),
        sentAt: typeof result.sentAt === "string" ? result.sentAt : null,
      })
      if (result.receipt?.sent && result.receipt.sentAt) {
        setReceiptSentAt(String(result.receipt.sentAt))
      }
      const receiptNote = result.receipt?.sent
        ? " A payment receipt was emailed to the patient."
        : result.receipt?.error
          ? ` The payment was confirmed, but the receipt was not emailed: ${result.receipt.error}`
          : ""
      setReviewMessage(
        (result.alreadySent
          ? "This intake was already sent."
          : String(result.detail || "Payment confirmed. The intake was sent for clinician review.")) + receiptNote
      )
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send this intake")
    } finally {
      setConfirmingZelle(false)
    }
  }

  const sendEdToOla = async () => {
    setSendingOla(true)
    setError("")
    setReviewMessage("")
    try {
      const res = await staffAuthFetch(`/api/admin/intakes/mens_health/${id}/send-ola`, {
        method: "POST",
      })
      const result = await res.json()
      if (!res.ok) {
        throw new Error(result.error || "Could not send this intake")
      }
      setZelleReceipt({
        transactionId: String(result.transactionId || id),
        orderId: String(result.orderId || ""),
        sentAt: typeof result.sentAt === "string" ? result.sentAt : null,
      })
      setReviewMessage(
        result.alreadySent
          ? "This intake was already sent."
          : String(result.detail || "The intake was sent for clinician review.")
      )
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send this intake")
    } finally {
      setSendingOla(false)
    }
  }

  const sendInvoice = async () => {
    setSendingInvoice(true)
    setError("")
    setReviewMessage("")
    try {
      const res = await staffAuthFetch(`/api/admin/intakes/${serviceType}/${id}/invoice`, {
        method: "POST",
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof result.error === "string" ? result.error : "Could not send the invoice.")
      }
      if (result.request) {
        setInvoiceRequests((current) => [result.request as PatientBalanceRequest, ...current])
      }
      setReviewMessage(
        result.emailSent
          ? `Invoice emailed for $${Number(result.amount).toFixed(2)}.`
          : `Invoice created for $${Number(result.amount).toFixed(2)}, but the email failed: ${result.emailError || "unknown error"}.`
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the invoice.")
    } finally {
      setSendingInvoice(false)
    }
  }

  const sendReceipt = async () => {
    setSendingReceipt(true)
    setError("")
    setReviewMessage("")
    try {
      const res = await staffAuthFetch(`/api/admin/intakes/${serviceType}/${id}/send-receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resend: Boolean(receiptSentAt) }),
      })
      const result = await res.json()
      if (!res.ok) {
        throw new Error(result.error || "Could not email the receipt")
      }
      setReceiptSentAt(result.receipt?.sentAt ? String(result.receipt.sentAt) : new Date().toISOString())
      setReviewMessage("Payment receipt emailed to the patient.")
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not email the receipt")
    } finally {
      setSendingReceipt(false)
    }
  }

  const markPaidAtPharmacy = async (method: "terminal" | "cash" | "phone") => {
    setMarkingPaid(method)
    setError("")
    setReviewMessage("")
    try {
      const res = await staffAuthFetch(`/api/admin/intakes/weight_loss/${id}/mark-paid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method }),
      })
      const result = await res.json()
      if (!res.ok) {
        throw new Error(result.error || "Could not mark paid")
      }
      setReviewMessage(`Marked paid (${method}) at pharmacy.`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark paid")
    } finally {
      setMarkingPaid(null)
    }
  }

  const handlePrint = () => {
    window.print()
  }

  const submitReview = async (action: "approve" | "deny" | "follow_up") => {
    if (!canDecide) {
      setError("Only the clinician can approve, deny, or request follow-up.")
      return
    }
    setSubmitting(action)
    setError("")
    setReviewMessage("")
    try {
      const prescription =
        action === "approve" && needsPrescription
          ? {
              medicationName: rxMedication.trim(),
              strength: rxStrength.trim(),
              directions: rxDirections.trim(),
              quantity: rxQuantity.trim(),
              refills: Number(rxRefills) || 0,
              clinicianEsignName: clinicianEsignName.trim() || undefined,
            }
          : undefined

      if (action === "approve" && needsPrescription) {
        if (!prescription?.medicationName || !prescription.directions) {
          throw new Error("Enter medication name and directions before approving.")
        }
        if (!dropboxSignConfigured && !prescription.clinicianEsignName) {
          throw new Error("Enter your typed e-signature name (or configure Dropbox Sign).")
        }
      }

      if (action === "approve" && isWeightLoss) {
        if (!approvalNoteChecked) {
          throw new Error("Check the therapy approval note before approving this patient.")
        }
        if (!diabetesStatus) {
          throw new Error("Select the patient's diabetes status on the approval note.")
        }
      }

      const res = await staffAuthFetch(`/api/admin/intakes/${serviceType}/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          note: note || undefined,
          liveVisitRequired: canChargeLiveVisit ? liveVisitRequired : false,
          prescription,
          prescribedDoseId:
            isWeightLoss && action === "approve" ? prescribedDoseId || undefined : undefined,
          prescribedKitCount:
            isWeightLoss && action === "approve"
              ? Number(prescribedKitCount) || undefined
              : undefined,
          approvalNoteConfirmed: isWeightLoss && action === "approve" ? approvalNoteChecked : undefined,
          diabetesStatus: isWeightLoss && action === "approve" ? diabetesStatus || undefined : undefined,
        }),
      })
      const result = await res.json()
      if (!res.ok) {
        throw new Error(result.error || "Review failed")
      }

      const parts: string[] = ["Decision saved."]
      if (result.emailSent) {
        parts.push(`Confirmation email sent to ${detail.email}.`)
      } else if (result.emailError) {
        parts.push(result.emailError)
      }
      if (result.prescriptionId) {
        if (result.dropboxSent) {
          parts.push("Prescription sent to Dropbox Sign for clinician signature.")
        } else if (result.prescriptionStatus === "signed_local") {
          parts.push("Prescription signed locally — admin notified to print.")
        } else {
          parts.push(`Prescription created (${result.prescriptionId}).`)
        }
      }
      if (result.paymentNote) {
        parts.push(result.paymentNote)
      }
      if (result.dropboxError) {
        parts.push(`Prescription issue: ${result.dropboxError}`)
      }
      setReviewMessage(parts.join(" "))
      setTimeout(() => router.push(queueHref), result.emailSent && !result.dropboxError ? 1800 : 4500)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review failed")
    } finally {
      setSubmitting(null)
    }
  }

  return (
    <>
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #intake-print-area,
          #intake-print-area * {
            visibility: visible;
          }
          #intake-print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 1rem;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <Shell
        title="Intake Review"
        description={`${serviceLabel} — ${patientName}`}
      >
        <div className="no-print mb-4 flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href={queueHref}>← Back to queue</Link>
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="h-4 w-4 mr-2" />
            Print intake
          </Button>
        </div>

        {portal === "admin" && (
          <div className="no-print mb-6">
            <AdminIntakePharmacyFulfillmentPanel
              serviceType={serviceType}
              intakeId={id}
              detail={detail}
              onUpdated={onReload}
            />
          </div>
        )}

        <div id="intake-print-area">
          <div className="hidden print:block mb-6 border-b pb-4">
            <h1 className="text-xl font-bold">Clear Choice Pharmacy — Clinical Intake</h1>
            <p className="text-sm text-muted-foreground">
              {serviceLabel} · {PRIMARY_PHYSICIAN.name} · Printed {new Date().toLocaleString()}
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{treatmentLabel}</CardTitle>
                    <Badge>{formatPortalStatus(String(detail.status ?? ""))}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-lg bg-muted/40 border px-4 py-3 space-y-2 text-sm">
                    <p className="font-medium text-foreground">{layout.patientLine}</p>
                    {layout.addressLine && (
                      <p className="text-muted-foreground">{layout.addressLine}</p>
                    )}
                    {layout.treatmentLine && (
                      <p className="text-foreground">{layout.treatmentLine}</p>
                    )}
                    {isWeightLoss ? (
                      <WeightLossChargeHighlight
                        detail={detail}
                        prescribedDoseId={prescribedDoseId || undefined}
                        prescribedKitCount={Number(prescribedKitCount) || undefined}
                        variant="full"
                      />
                    ) : null}
                    <p className="text-xs text-muted-foreground font-mono">{layout.metaLine}</p>
                  </div>

                  {layout.clinicalItems.length > 0 && (
                    <div className="space-y-3">
                      <p className="text-sm font-semibold text-foreground">Clinical screening</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {layout.clinicalItems.map((item) => (
                          <div
                            key={item.label}
                            className="rounded-md border bg-background px-3 py-2 text-sm"
                          >
                            <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                            <p className="mt-0.5 break-words whitespace-pre-wrap">{item.value}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {layout.adminItems.length > 0 && (
                    <Collapsible className="no-print">
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" size="sm" className="w-full justify-between px-2">
                          <span className="text-muted-foreground">Admin &amp; billing details</span>
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pt-2">
                        <div className="rounded-md border bg-muted/20 px-3 py-2 space-y-2 text-xs font-mono">
                          {layout.adminItems.map((item) => (
                            <div key={item.label} className="break-all">
                              <span className="text-muted-foreground">{item.label}: </span>
                              {item.value}
                            </div>
                          ))}
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  )}

                  {layout.adminItems.length > 0 && (
                    <div className="hidden print:block space-y-1 text-xs">
                      <p className="font-semibold">Admin &amp; billing</p>
                      {layout.adminItems.map((item) => (
                        <p key={item.label}>
                          {item.label}: {item.value}
                        </p>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {detail.clinician_chart_note ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Clinician approval note</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <pre className="whitespace-pre-wrap text-xs leading-relaxed font-sans">
                      {String(detail.clinician_chart_note)}
                    </pre>
                  </CardContent>
                </Card>
              ) : null}

              <Card className="no-print">
                <CardHeader>
                  <CardTitle className="text-base">Identity verification</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-6 sm:grid-cols-2">
                  <IdImagePanel
                    serviceType={serviceType}
                    intakeId={id}
                    side="front"
                    hasKey={hasFrontId}
                  />
                  <IdImagePanel
                    serviceType={serviceType}
                    intakeId={id}
                    side="back"
                    hasKey={hasBackId}
                  />
                </CardContent>
              </Card>

              {portal === "admin" && (
                <AdminIntakeCancelPanel
                  serviceType={serviceType}
                  intakeId={id}
                  detail={detail}
                  onUpdated={onReload}
                />
              )}

              <Card className="hidden print:block">
                <CardHeader>
                  <CardTitle className="text-base">Identity verification</CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-1">
                  <p>Photo ID front: {hasFrontId ? "On file (view in admin portal)" : "Not uploaded"}</p>
                  <p>Photo ID back: {hasBackId ? "On file (view in admin portal)" : "Not uploaded"}</p>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-4 no-print">
              {sesSandbox && (
                <Alert variant={sesReviewStatus === "DENIED" ? "destructive" : "default"}>
                  <AlertDescription>
                    {sesHint ||
                      "AWS SES is in sandbox mode. Patient emails to external addresses will fail until production access is granted."}
                  </AlertDescription>
                </Alert>
              )}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Mail className="h-4 w-4" />
                    Message patient
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Sends email to {String(detail.email ?? "the intake email")}
                    {detail.patient_id ? " and saves a copy in the patient portal." : "."}
                  </p>
                  <div className="space-y-1">
                    <Label htmlFor="intake-message-subject">Subject</Label>
                    <Input
                      id="intake-message-subject"
                      value={messageSubject}
                      onChange={(e) => setMessageSubject(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="intake-message-body">Message</Label>
                    <Textarea
                      id="intake-message-body"
                      rows={12}
                      value={messageBody}
                      onChange={(e) => setMessageBody(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      disabled={sendingMessage || !messageSubject.trim() || !messageBody.trim()}
                      onClick={async () => {
                        setSendingMessage(true)
                        setMessageStatus("")
                        setError("")
                        try {
                          const res = await staffAuthFetch(
                            `/api/admin/intakes/${serviceType}/${id}/message`,
                            {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                subject: messageSubject,
                                body: messageBody,
                              }),
                            }
                          )
                          const data = await res.json().catch(() => ({}))
                          if (!res.ok) {
                            throw new Error(data.error || "Failed to send message")
                          }
                          const bits = [
                            data.emailed ? "emailed" : null,
                            data.portalSaved ? "saved to portal" : "no patient portal account",
                          ].filter(Boolean)
                          setMessageStatus(`Sent (${bits.join(", ")}).`)
                          onReload?.()
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Failed to send message")
                        } finally {
                          setSendingMessage(false)
                        }
                      }}
                    >
                      {sendingMessage ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Sending…
                        </>
                      ) : (
                        "Send message"
                      )}
                    </Button>
                  </div>
                  {messageStatus ? <p className="text-sm text-emerald-700">{messageStatus}</p> : null}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {canDecide
                      ? `${PRIMARY_PHYSICIAN.name}'s Decision`
                      : "Clinical decision (clinician only)"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="text-sm text-muted-foreground">
                    <p>
                      <strong>Patient:</strong> {patientName}
                    </p>
                    <p>
                      <strong>Email:</strong> {String(detail.email ?? "")}
                    </p>
                    <p className="mt-1">
                      <Link
                        href={`/admin/patients?q=${encodeURIComponent(patientName || String(detail.email ?? ""))}`}
                        className="text-primary underline"
                      >
                        Order history and profit
                      </Link>
                    </p>
                    {Boolean(detail.stripe_payment_intent_id) && (
                      <p className="mt-2 font-mono text-xs break-all">
                        Stripe: {String(detail.stripe_payment_intent_id)}
                      </p>
                    )}
                    {detail.payment_status != null && String(detail.payment_status).trim() !== "" && (
                      <p className="mt-1 text-sm">
                        <strong>Payment:</strong> {formatPaymentStatus(String(detail.payment_status))}
                      </p>
                    )}
                    {payAtPharmacy && !alreadySentToClinician && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Waiting for the card authorization. The patient pays by card on the intake.
                        Send the intake only after that deposit arrives.
                      </p>
                    )}
                    {(isWeightLoss &&
                      weightLossIntakeNeedsOlaSendAlert(
                        String(detail.status ?? ""),
                        detail.partner_status != null ? String(detail.partner_status) : null,
                        detail.partner_case_id != null ? String(detail.partner_case_id) : null
                      )) ||
                    (isMensHealth &&
                      edIntakeNeedsOlaSendAlert(
                        String(detail.status ?? ""),
                        detail.partner_status != null ? String(detail.partner_status) : null,
                        detail.partner_case_id != null ? String(detail.partner_case_id) : null,
                        edProductId
                      )) ? (
                      <div className="mt-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm space-y-1">
                        <p className="font-medium text-destructive">Not sent to Ola</p>
                        <p>
                          This intake is saved, but Ola has not received the consult.
                          {detail.partner_status
                            ? ` Status: ${String(detail.partner_status)}.`
                            : ""}
                        </p>
                      </div>
                    ) : null}
                    {clinicianDecision ? (
                      <div className="mt-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm space-y-1">
                        <p className="font-medium">{clinicianDecision.title}</p>
                        <p>{clinicianDecision.body}</p>
                        {detail.ola_decision_detail ? <p>{String(detail.ola_decision_detail)}</p> : null}
                        {detail.ola_decision_at ? (
                          <p className="text-xs text-muted-foreground">
                            Received {new Date(String(detail.ola_decision_at)).toISOString()}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    {(isWeightLoss || isMensHealth) && (alreadySentToClinician || zelleReceipt) ? (
                      <div className="mt-3 rounded-md border bg-muted/40 p-3 text-sm space-y-1">
                        <p className="font-medium">Sent for clinician review</p>
                        <p>Transaction id: {zelleReceipt?.transactionId || id}</p>
                        <p className="break-all">
                          Order id: {zelleReceipt?.orderId || String(detail.partner_case_id ?? "")}
                        </p>
                        <p>
                          Sent at:{" "}
                          {zelleReceipt?.sentAt ||
                            (detail.ola_sent_at ? new Date(String(detail.ola_sent_at)).toISOString() : "recorded")}
                        </p>
                      </div>
                    ) : null}
                    {canSendEdToOla ? (
                      <div className="mt-3 space-y-2">
                        <Button type="button" disabled={sendingOla} onClick={sendEdToOla}>
                          {sendingOla ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                          Send to Ola
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          Sends this paid tadalafil or combination intake to the clinician network.
                        </p>
                      </div>
                    ) : null}
                    {portal === "admin" && (invoiceUnpaid || invoiceRequests.length > 0) ? (
                      <div className="mt-3 rounded-md border p-3 space-y-2">
                        <p className="text-sm font-medium">Unpaid invoice</p>
                        {invoiceAmount != null ? (
                          <p className="text-sm">
                            Amount due: <strong>${invoiceAmount.toFixed(2)}</strong>
                          </p>
                        ) : null}
                        {invoiceRequests.length > 0 ? (
                          <div className="space-y-1">
                            {invoiceRequests.map((request) => (
                              <p key={request.id} className="text-xs text-muted-foreground">
                                {request.status === "paid" ? "Paid" : "Sent"} ${request.amount.toFixed(2)} ·{" "}
                                {new Date(request.createdAt).toLocaleString()}
                                {request.paymentUrl ? (
                                  <>
                                    {" · "}
                                    <a
                                      href={request.paymentUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-primary underline-offset-2 hover:underline"
                                    >
                                      Open payment link
                                    </a>
                                  </>
                                ) : null}
                              </p>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">No invoice has been sent for this order yet.</p>
                        )}
                        {invoiceCanSend ? (
                          <Button type="button" disabled={sendingInvoice} onClick={() => void sendInvoice()}>
                            {sendingInvoice ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Mail className="h-4 w-4 mr-2" />}
                            {invoiceRequests.some((request) => request.status === "pending")
                              ? "Send invoice again"
                              : "Send invoice"}
                          </Button>
                        ) : invoiceReason ? (
                          <p className="text-xs text-muted-foreground">{invoiceReason}</p>
                        ) : null}
                      </div>
                    ) : null}
                    {canConfirmZelle ? (
                      <div className="mt-3 space-y-2">
                        <Button type="button" disabled={confirmingZelle} onClick={confirmZelleAndSend}>
                          {confirmingZelle ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                          Payment received — send for review
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          Marks this intake paid and sends it for review. This does not charge a card.
                        </p>
                      </div>
                    ) : null}
                    {(alreadyPaid || zelleReceipt) && transferService ? (
                      <div className="mt-3 space-y-2">
                        {receiptSentAt ? (
                          <p className="text-sm text-muted-foreground">
                            Receipt emailed {new Date(receiptSentAt).toLocaleString("en-US", { timeZone: "America/Detroit" })}.
                          </p>
                        ) : (
                          <p className="text-sm text-muted-foreground">No payment receipt has been emailed yet.</p>
                        )}
                        <Button type="button" variant="outline" disabled={sendingReceipt} onClick={sendReceipt}>
                          {sendingReceipt ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Mail className="h-4 w-4 mr-2" />}
                          {receiptSentAt ? "Send receipt again" : "Email payment receipt"}
                        </Button>
                      </div>
                    ) : null}
                    {detail.patient_id != null && String(detail.patient_id).trim() !== "" && (
                      <p className="mt-1 text-sm space-x-3">
                        {portal === "admin" ? (
                          <Link
                            href={`/admin/customers/${String(detail.patient_id)}`}
                            className="text-primary underline-offset-2 hover:underline"
                          >
                            Open customer profile
                          </Link>
                        ) : null}
                        <Link
                          href={`/doctor/patients/${encodeURIComponent(String(detail.patient_id))}/therapy`}
                          className="text-primary underline-offset-2 hover:underline"
                        >
                          Therapy chart
                        </Link>
                      </p>
                    )}
                    {(!detail.patient_id || String(detail.patient_id).trim() === "") &&
                      detail.email != null &&
                      String(detail.email).trim() !== "" && (
                        <p className="mt-1 text-sm">
                          <Link
                            href={`/doctor/patients/${encodeURIComponent(String(detail.email).toLowerCase())}/therapy`}
                            className="text-primary underline-offset-2 hover:underline"
                          >
                            Therapy chart
                          </Link>
                        </p>
                      )}
                  </div>

                  {!canDecide ? (
                    <Alert>
                      <AlertDescription className="text-sm space-y-2">
                        <p>
                          Pharmacy admin can view this intake, payment status, ID, and signed Rx PDFs.
                          Approve, deny, and follow-up are only available in the doctor portal.
                        </p>
                        {existingPrescription ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              try {
                                const res = await staffAuthFetch(
                                  `/api/admin/prescriptions/${existingPrescription.id}/pdf`
                                )
                                if (!res.ok) {
                                  const data = await res.json().catch(() => ({}))
                                  throw new Error(data.error || "Could not open PDF")
                                }
                                const blob = await res.blob()
                                const url = URL.createObjectURL(blob)
                                window.open(url, "_blank", "noopener,noreferrer")
                              } catch (err) {
                                setError(err instanceof Error ? err.message : "Could not open PDF")
                              }
                            }}
                          >
                            Open Rx PDF ({existingPrescription.medicationName})
                          </Button>
                        ) : null}
                        {canMarkPharmacyPaid && portal !== "admin" ? (
                          <div className="space-y-2 pt-2 border-t">
                            <p className="text-xs text-muted-foreground">
                              After collecting payment on the pharmacy terminal (or cash/phone), mark this intake paid.
                              Do not store card numbers in this system.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                disabled={!!markingPaid}
                                onClick={() => markPaidAtPharmacy("terminal")}
                              >
                                {markingPaid === "terminal" ? (
                                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                ) : null}
                                Mark paid (terminal)
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={!!markingPaid}
                                onClick={() => markPaidAtPharmacy("phone")}
                              >
                                {markingPaid === "phone" ? (
                                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                ) : null}
                                Mark paid (phone)
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={!!markingPaid}
                                onClick={() => markPaidAtPharmacy("cash")}
                              >
                                {markingPaid === "cash" ? (
                                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                ) : null}
                                Mark paid (cash)
                              </Button>
                            </div>
                          </div>
                        ) : null}
                        {error ? <p className="text-destructive">{error}</p> : null}
                        {reviewMessage ? <p className="text-sm text-foreground">{reviewMessage}</p> : null}
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <>
                  <div className="space-y-2">
                    <Label htmlFor="note">Note to patient (optional)</Label>
                    <Textarea
                      id="note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Follow-up questions or denial reason…"
                      rows={4}
                    />
                  </div>

                  {isWeightLoss && (
                    <div className="rounded-lg border p-3 space-y-2">
                      {payAtPharmacy ? (
                        <p className="text-xs text-muted-foreground">
                          No card payment on this intake. Use Payment received — send for review after the patient has paid. That sends the intake for review.
                        </p>
                      ) : canChargeLiveVisit ? (
                        <div className="flex items-start gap-2">
                          <Checkbox
                            id="liveVisitRequired"
                            checked={liveVisitRequired}
                            onCheckedChange={(checked) => setLiveVisitRequired(checked === true)}
                          />
                          <Label htmlFor="liveVisitRequired" className="font-normal cursor-pointer leading-snug">
                            Live visit required — capture +${WEIGHT_LOSS_LIVE_VISIT_ADDON} add-on with kit
                          </Label>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Legacy Stripe hold: 90-day (3-kit) supply waives live visit add-on (${WEIGHT_LOSS_LIVE_VISIT_ADDON}).
                          Capture kit total only.
                        </p>
                      )}
                    </div>
                  )}

                  {needsPrescription && (
                    <div className="rounded-lg border p-3 space-y-3">
                      <div>
                        <p className="text-sm font-medium">Prescription</p>
                        <p className="text-xs text-muted-foreground">
                          {dropboxSignConfigured
                            ? "On approve, generate Rx PDF and email Dropbox Sign to the clinician for e-signature. Admin is notified when signed and ready to print."
                            : "Dropbox Sign is not configured — type your e-signature name below. Admin is emailed a printable Rx on approve."}
                        </p>
                      </div>
                      {isWeightLoss && patientRequestedDose ? (
                        <Alert className="border-amber-500/60 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-50">
                          <AlertDescription className="space-y-1 text-sm">
                            <p className="font-semibold">
                              Patient requested: {formatWeightLossDoseLabel(patientRequestedDose)} ·{" "}
                              {formatWeightLossSupplyFromKitCount(patientRequestedKits)}
                            </p>
                            <p className="text-xs opacity-90">
                              {glpNaive
                                ? "Intake suggests little or no prior GLP-1 experience — consider starter dose and shorter supply unless clinically inappropriate."
                                : "You may prescribe a different weekly dose and supply length below; Rx, kit count, and pharmacy charge will follow your selection."}
                            </p>
                          </AlertDescription>
                        </Alert>
                      ) : null}
                      {isWeightLoss && weightLossDoses.length > 0 ? (
                        <div className="space-y-3">
                          <div className="space-y-2">
                            <Label htmlFor="prescribedDose">Prescribe weekly dose</Label>
                            <Select
                              value={prescribedDoseId}
                              onValueChange={(value) =>
                                applyPrescribedDose(value, Number(prescribedKitCount) || 1)
                              }
                            >
                              <SelectTrigger id="prescribedDose" className="w-full">
                                <SelectValue placeholder="Select dose" />
                              </SelectTrigger>
                              <SelectContent>
                                {weightLossDoses.map((dose) => {
                                  const doseCharge = getWeightLossChargeSummary(
                                    detail,
                                    dose.id,
                                    Number(prescribedKitCount) || patientRequestedKits
                                  )
                                  return (
                                    <SelectItem key={dose.id} value={dose.id}>
                                      {formatWeightLossDoseLabel(dose)}
                                      {doseCharge ? ` · ${doseCharge.chargeLabel}` : ""}
                                      {patientRequestedDose?.id === dose.id
                                        ? " (patient request)"
                                        : ""}
                                    </SelectItem>
                                  )
                                })}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="prescribedKits">Prescribe supply length</Label>
                            <Select
                              value={prescribedKitCount}
                              onValueChange={applyPrescribedKits}
                            >
                              <SelectTrigger id="prescribedKits" className="w-full">
                                <SelectValue placeholder="Select supply" />
                              </SelectTrigger>
                              <SelectContent>
                                {[1, 2, 3].map((kits) => {
                                  const charge = getWeightLossChargeSummary(
                                    detail,
                                    prescribedDoseId || patientRequestedDose?.id,
                                    kits
                                  )
                                  return (
                                    <SelectItem key={kits} value={String(kits)}>
                                      {formatWeightLossSupplyFromKitCount(kits)}
                                      {charge ? ` · ${charge.chargeLabel}` : ""}
                                      {kits === patientRequestedKits ? " (patient request)" : ""}
                                    </SelectItem>
                                  )
                                })}
                              </SelectContent>
                            </Select>
                          </div>
                          {(patientRequestedDose &&
                            prescribedDoseId &&
                            prescribedDoseId !== patientRequestedDose.id) ||
                          Number(prescribedKitCount) !== patientRequestedKits ? (
                            <p className="text-xs text-amber-800 dark:text-amber-200">
                              Differing from patient request — kit pricing and Rx will use your prescribed
                              dose and supply length.
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      {existingPrescription && (
                        <Alert>
                          <AlertDescription className="text-xs space-y-2">
                            <p>
                              Existing Rx: {existingPrescription.medicationName} ({existingPrescription.status})
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                try {
                                  const res = await staffAuthFetch(
                                    `/api/admin/prescriptions/${existingPrescription.id}/pdf`
                                  )
                                  if (!res.ok) {
                                    const data = await res.json().catch(() => ({}))
                                    throw new Error(data.error || "Could not open PDF")
                                  }
                                  const blob = await res.blob()
                                  const url = URL.createObjectURL(blob)
                                  window.open(url, "_blank", "noopener,noreferrer")
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : "Could not open PDF")
                                }
                              }}
                            >
                              Open PDF
                            </Button>
                          </AlertDescription>
                        </Alert>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor="rxMedication">Medication</Label>
                        <Input
                          id="rxMedication"
                          value={rxMedication}
                          onChange={(e) => setRxMedication(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="rxStrength">Strength</Label>
                        <Input
                          id="rxStrength"
                          value={rxStrength}
                          onChange={(e) => setRxStrength(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="rxDirections">Directions (SIG)</Label>
                        <Textarea
                          id="rxDirections"
                          value={rxDirections}
                          onChange={(e) => setRxDirections(e.target.value)}
                          rows={3}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-2">
                          <Label htmlFor="rxQuantity">Quantity</Label>
                          <Input
                            id="rxQuantity"
                            value={rxQuantity}
                            onChange={(e) => setRxQuantity(e.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="rxRefills">Refills</Label>
                          <Input
                            id="rxRefills"
                            type="number"
                            min={0}
                            value={rxRefills}
                            onChange={(e) => setRxRefills(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="clinicianEsignName">
                          Clinician e-sign name{dropboxSignConfigured ? " (optional fallback)" : ""}
                        </Label>
                        <Input
                          id="clinicianEsignName"
                          value={clinicianEsignName}
                          onChange={(e) => setClinicianEsignName(e.target.value)}
                          placeholder={PRIMARY_PHYSICIAN.name}
                        />
                      </div>
                    </div>
                  )}

                  {isWeightLoss ? (
                    <div className="rounded-lg border p-3 space-y-3">
                      <p className="text-sm font-semibold">Therapy approval note</p>
                      <p className="text-xs text-muted-foreground">
                        Choose the diabetes status, review the note, and check the box before approving.
                      </p>
                      <div className="space-y-2">
                        <p className="text-xs font-medium">Diabetes status</p>
                        {WEIGHT_LOSS_DIABETES_OPTIONS.map((option) => (
                          <label key={option.id} className="flex items-start gap-2 text-sm">
                            <input
                              type="radio"
                              name="weight-loss-diabetes-status"
                              className="mt-1"
                              checked={diabetesStatus === option.id}
                              onChange={() => setDiabetesStatus(option.id)}
                            />
                            <span>{option.label}</span>
                          </label>
                        ))}
                      </div>
                      <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded border bg-muted/40 p-3 text-xs leading-relaxed">
                        {diabetesStatus
                          ? buildWeightLossApprovalNote({
                              medicationName: rxMedication.trim() || "tirzepatide",
                              diabetesStatus,
                            })
                          : "Select a diabetes status to preview the note. The medication name comes from the prescription above."}
                      </pre>
                      <label className="flex items-start gap-2 text-sm font-medium">
                        <Checkbox
                          checked={approvalNoteChecked}
                          onCheckedChange={(value) => setApprovalNoteChecked(value === true)}
                        />
                        <span>I have reviewed this note and approve this therapy for the patient.</span>
                      </label>
                    </div>
                  ) : null}

                  {error && <p className="text-sm text-destructive">{error}</p>}
                  {reviewMessage && (
                    <Alert variant={reviewMessage.includes("could not") || reviewMessage.includes("failed") ? "destructive" : "default"}>
                      <AlertDescription>{reviewMessage}</AlertDescription>
                    </Alert>
                  )}

                  <div className="flex flex-col gap-2">
                    <Button
                      className="w-full bg-green-700 hover:bg-green-600"
                      disabled={
                        !!submitting ||
                        (isWeightLoss && (!approvalNoteChecked || !diabetesStatus))
                      }
                      onClick={() => submitReview("approve")}
                    >
                      {submitting === "approve" ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : null}
                      {needsPrescription
                        ? payAtPharmacy
                          ? dropboxSignConfigured
                            ? "Approve & send Rx for signature"
                            : "Approve & sign Rx"
                          : dropboxSignConfigured
                            ? "Approve, capture & send for signature"
                            : "Approve, capture & sign Rx"
                        : payAtPharmacy
                          ? "Approve (pay at pharmacy)"
                          : "Approve & capture payment"}
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={!!submitting}
                      onClick={() => submitReview("follow_up")}
                    >
                      {submitting === "follow_up" ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : null}
                      {isWeightLoss ? "Request live visit / follow-up" : "Request follow-up"}
                    </Button>
                    <Button
                      variant="destructive"
                      className="w-full"
                      disabled={!!submitting}
                      onClick={() => submitReview("deny")}
                    >
                      {submitting === "deny" ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : null}
                      {payAtPharmacy || !hasStripeHold ? "Deny" : "Deny & release hold"}
                    </Button>
                  </div>

                  {canMarkPharmacyPaid && (
                    <div className="rounded-lg border p-3 space-y-2">
                      <p className="text-xs text-muted-foreground">
                        After the pharmacy collects payment, mark this intake paid (terminal / phone / cash).
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={!!markingPaid}
                          onClick={() => markPaidAtPharmacy("terminal")}
                        >
                          Mark paid (terminal)
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!!markingPaid}
                          onClick={() => markPaidAtPharmacy("phone")}
                        >
                          Mark paid (phone)
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!!markingPaid}
                          onClick={() => markPaidAtPharmacy("cash")}
                        >
                          Mark paid (cash)
                        </Button>
                      </div>
                    </div>
                  )}

                  {serviceType === "specialty_pharmacy" && (
                    <p className="text-xs text-muted-foreground">
                      Specialty intakes have no payment hold. Approve starts pharmacy coordination.
                    </p>
                  )}
                  {payAtPharmacy && (
                    <p className="text-xs text-muted-foreground">
                      This intake has no card payment. Use Payment received — send for review after the patient has paid. That sends the intake for review.
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Patient receives an email on approve, deny, or follow-up when SES production access
                    is enabled. Signed Rxs email the admin inbox for print.
                  </p>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </Shell>
    </>
  )
}
