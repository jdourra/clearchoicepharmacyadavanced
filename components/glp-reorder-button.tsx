"use client"

import { useEffect, useState } from "react"
import { CreditCard, Loader2, RotateCcw } from "lucide-react"
import toast from "react-hot-toast"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { StripePaymentHold } from "@/components/stripe-payment-hold"
import { authFetch } from "@/lib/session"
import { WEIGHT_LOSS_INTAKE_HOLD_NOTE } from "@/lib/weight-loss-catalog"

type VisitSlot = {
  scheduleStart: string
  scheduleEnd: string
  providerGuid: string
}

function formatVisitSlot(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

export function GlpReorderButton({
  intakeId,
  summary,
  email,
  holdAmount,
  state,
  needsVideoVisit,
  payExisting = false,
  onReordered,
}: {
  intakeId: string
  summary?: string
  email: string
  holdAmount: number
  state?: string
  needsVideoVisit?: boolean
  payExisting?: boolean
  onReordered: () => void
}) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null)
  const [visitSlots, setVisitSlots] = useState<VisitSlot[]>([])
  const [visitSlotKey, setVisitSlotKey] = useState("")
  const [visitMessage, setVisitMessage] = useState("")
  const [visitLoading, setVisitLoading] = useState(false)

  useEffect(() => {
    if (!open || !needsVideoVisit || !state) return
    let active = true
    setVisitLoading(true)
    setVisitMessage("")
    fetch(`/api/weight-loss/visit-times?state=${encodeURIComponent(state)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!active) return
        const slots = Array.isArray(data.slots) ? (data.slots as VisitSlot[]) : []
        setVisitSlots(slots)
        setVisitMessage(typeof data.message === "string" ? data.message : "")
      })
      .catch(() => {
        if (active) setVisitMessage("Video visit times could not be loaded.")
      })
      .finally(() => {
        if (active) setVisitLoading(false)
      })
    return () => {
      active = false
    }
  }, [open, needsVideoVisit, state])

  const reset = () => {
    setNote("")
    setPaymentIntentId(null)
    setVisitSlotKey("")
  }

  const submit = async () => {
    if (!paymentIntentId) {
      toast.error("Authorize the card hold before submitting.")
      return
    }
    if (needsVideoVisit && !visitSlotKey) {
      toast.error("Choose a video visit time.")
      return
    }
    const [scheduleStart, scheduleEnd, providerGuid] = visitSlotKey.split("||")
    setSubmitting(true)
    try {
      const res = await authFetch(payExisting ? "/api/patient-portal/reorder/pay" : "/api/patient-portal/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intakeId,
          note,
          stripePaymentIntentId: paymentIntentId,
          visit: needsVideoVisit ? { scheduleStart, scheduleEnd, providerGuid } : null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not submit the reorder.")
      }
      toast.success("Reorder submitted. The card hold is charged only if a clinician approves.")
      setOpen(false)
      reset()
      onReordered()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit the reorder.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        {payExisting ? <CreditCard className="h-4 w-4 mr-2" /> : <RotateCcw className="h-4 w-4 mr-2" />}
        {payExisting ? "Pay for reorder" : "Reorder"}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) reset()
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{payExisting ? "Pay for this reorder" : "Reorder this medication"}</DialogTitle>
            <DialogDescription>
              {summary
                ? `This sends ${summary} back for clinician review. You do not need to fill out a new intake.`
                : "This sends the same medication and dose back for clinician review. You do not need to fill out a new intake."}{" "}
              {WEIGHT_LOSS_INTAKE_HOLD_NOTE}
            </DialogDescription>
          </DialogHeader>
          {!payExisting && (
            <div className="space-y-2">
              <Label htmlFor={`reorder-note-${intakeId}`}>Note or question for the physician (optional)</Label>
              <Textarea
                id={`reorder-note-${intakeId}`}
                rows={4}
                value={note}
                maxLength={2000}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Side effects, a dose question, or anything else you want the physician to know."
              />
            </div>
          )}
          {needsVideoVisit && (
            <div className="space-y-2">
              <Label htmlFor={`reorder-visit-${intakeId}`}>Video visit time</Label>
              <Select
                value={visitSlotKey || undefined}
                onValueChange={setVisitSlotKey}
                disabled={visitLoading || visitSlots.length === 0}
              >
                <SelectTrigger id={`reorder-visit-${intakeId}`}>
                  <SelectValue placeholder={visitLoading ? "Loading times…" : "Choose a time"} />
                </SelectTrigger>
                <SelectContent>
                  {visitSlots.map((slot) => {
                    const key = `${slot.scheduleStart}||${slot.scheduleEnd}||${slot.providerGuid}`
                    return (
                      <SelectItem key={key} value={key}>
                        {formatVisitSlot(slot.scheduleStart)}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {visitMessage || "This state requires a live video visit before a doctor can review the reorder."}
              </p>
            </div>
          )}
          <div className="space-y-3">
            <p className="text-sm font-medium">Authorization hold — ${holdAmount}</p>
            {paymentIntentId ? (
              <p className="text-sm text-green-700">Payment hold authorized. You can submit the reorder.</p>
            ) : open && holdAmount > 0 && email ? (
              <StripePaymentHold
                amount={holdAmount}
                email={email}
                serviceType="weight_loss_reorder"
                onAuthorized={setPaymentIntentId}
              />
            ) : (
              <p className="text-sm text-destructive">The reorder price could not be loaded.</p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void submit()}
              disabled={submitting || !paymentIntentId || (Boolean(needsVideoVisit) && !visitSlotKey)}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {payExisting ? "Submit payment" : "Submit reorder"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
