"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js"
import { loadStripe, type Stripe } from "@stripe/stripe-js"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2 } from "lucide-react"

type StripePaymentHoldInnerProps = {
  paymentIntentId: string
  onAuthorized: (paymentIntentId: string) => void
  onError: (message: string) => void
}

function StripePaymentHoldInner({
  paymentIntentId,
  onAuthorized,
  onError,
}: StripePaymentHoldInnerProps) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)
  const [complete, setComplete] = useState(false)

  const authorize = async () => {
    if (!stripe || !elements) return
    setBusy(true)
    try {
      const { error: submitError } = await elements.submit()
      if (submitError) {
        onError(submitError.message || "Enter a card, or use Apple Pay or Google Pay.")
        return
      }

      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: window.location.href },
        redirect: "if_required",
      })

      if (error) {
        onError(error.message || "Payment authorization failed")
        return
      }

      const pi = paymentIntent
      if (pi && (pi.status === "requires_capture" || pi.status === "succeeded")) {
        onAuthorized(pi.id)
      } else {
        onAuthorized(paymentIntentId)
      }
    } catch {
      onError("Payment authorization failed. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">Apple Pay, Google Pay, or card</p>
        <div className="rounded-md border bg-background px-3 py-3">
          <PaymentElement
            options={{
              wallets: {
                applePay: "auto",
                googlePay: "auto",
                link: "never",
              },
            }}
            onChange={(event) => {
              setComplete(event.complete)
              onError(event.error?.message || "")
            }}
          />
        </div>
      </div>
      <Button type="button" className="w-full" disabled={!stripe || !complete || busy} onClick={authorize}>
        {busy ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Authorizing...
          </>
        ) : (
          "Authorize Payment Hold"
        )}
      </Button>
    </div>
  )
}

type StripePaymentHoldProps = {
  amount: number
  email: string
  serviceType: string
  onAuthorized: (paymentIntentId: string) => void
  invalid?: boolean
}

async function resolveStripePromise(): Promise<ReturnType<typeof loadStripe>> {
  const buildTimeKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim()
  if (buildTimeKey) return loadStripe(buildTimeKey, { locale: "en" })

  const res = await fetch("/api/payments/config")
  const data = await res.json().catch(() => ({}))
  if (data.publishableKey) return loadStripe(data.publishableKey, { locale: "en" })
  return null
}

export function StripePaymentHold({ amount, email, serviceType, onAuthorized, invalid }: StripePaymentHoldProps) {
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null)
  const [stripePromise, setStripePromise] = useState<Promise<Stripe | null> | null>(null)
  const [mode, setMode] = useState<"loading" | "stripe" | "mock" | "error">("loading")
  const [error, setError] = useState("")
  const onAuthorizedRef = useRef(onAuthorized)
  onAuthorizedRef.current = onAuthorized

  useEffect(() => {
    let active = true
    resolveStripePromise()
      .then((promise) => {
        if (active) setStripePromise(promise)
      })
      .catch(() => {
        if (active) setStripePromise(null)
      })
    return () => {
      active = false
    }
  }, [])

  const initHold = useCallback(async () => {
    if (!email || amount < 1) return
    setMode("loading")
    setError("")
    try {
      const res = await fetch("/api/payments/create-hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, email, serviceType }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Failed to initialize payment")

      setPaymentIntentId(data.paymentIntentId)

      if (data.mode === "development_mock") {
        setMode("mock")
        onAuthorizedRef.current(data.paymentIntentId)
        return
      }

      setClientSecret(data.clientSecret)
      setMode("stripe")
    } catch (err) {
      setMode("error")
      setError(err instanceof Error ? err.message : "Payment setup failed")
    }
  }, [amount, email, serviceType])

  useEffect(() => {
    initHold()
  }, [initHold])

  if (mode === "loading") {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
        <Loader2 className="h-4 w-4 animate-spin" /> Preparing secure payment...
      </div>
    )
  }

  if (mode === "mock") {
    return (
      <Alert>
        <AlertDescription>
          Development mode: payment hold simulated. Configure <code>STRIPE_SECRET_KEY</code> and{" "}
          <code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> for production.
        </AlertDescription>
      </Alert>
    )
  }

  if (mode === "error") {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }

  if (!clientSecret || !paymentIntentId || !stripePromise) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          Payment form is not configured yet. Enter your email above, then refresh — or call (248) 987-6182 for help.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div
      data-field="stripePayment"
      className={invalid ? "rounded-lg ring-2 ring-destructive p-2 -m-2" : undefined}
    >
      <Elements stripe={stripePromise} options={{ clientSecret, locale: "en", currency: "usd" }}>
        <StripePaymentHoldInner
          paymentIntentId={paymentIntentId}
          onAuthorized={onAuthorized}
          onError={setError}
        />
      </Elements>
      {error && <p className="text-sm text-destructive mt-2">{error}</p>}
    </div>
  )
}
