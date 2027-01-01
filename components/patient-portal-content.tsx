"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Package,
  User,
  FileText,
  Heart,
  Scale,
  Syringe,
  ArrowRight,
  Stethoscope,
  FlaskConical,
  Activity,
  CreditCard,
  MessageSquare,
} from "lucide-react"
import { SiteHeader } from "@/components/site-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { authFetch, clearSession } from "@/lib/session"
import { formatPhoneInput, formatPhoneDisplay } from "@/lib/phone"
import toast from "react-hot-toast"
import { weightLossPaymentPatientNote } from "@/lib/weight-loss-catalog"
import type { Order, Message } from "@/lib/auth-types"
import { getOrderPayPath, isOrderPaid } from "@/lib/order-payment"
import { prescriptionMethodLabel, type PrescriptionMethod } from "@/lib/order-prescription"
import type {
  ClinicalProgramSubmission,
  PatientPortalData,
  PortalPrescription,
} from "@/lib/patient-portal-types"
import { formatPortalStatus, portalStatusVariant } from "@/lib/patient-portal-types"
import { PatientTherapyTimelineTable } from "@/components/patient-therapy-timeline-table"
import { GlpReorderButton } from "@/components/glp-reorder-button"
import type { TherapyTimelineResult } from "@/lib/patient-therapy-timeline"

interface PatientProfile {
  id: string
  email: string
  name: string
  firstName?: string
  lastName?: string
  phone?: string
  dob?: string
  address?: string
  city?: string
  state?: string
  zip?: string
  created_at: string
}

const TAB_VALUES = ["overview", "orders", "messages", "prescriptions", "programs", "therapy", "profile"] as const

const US_STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA",
  "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
  "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT",
  "VA", "WA", "WV", "WI", "WY",
]

function programIcon(type: ClinicalProgramSubmission["type"]) {
  switch (type) {
    case "mens_health":
      return Heart
    case "trt":
      return Activity
    case "weight_loss":
      return Scale
    case "iv_rejuvenation":
      return Syringe
    case "rejuvenation_vial":
      return FlaskConical
    case "specialty_pharmacy":
      return Stethoscope
  }
}

export function PatientPortalContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get("tab")
  const initialTab = TAB_VALUES.includes(tabParam as (typeof TAB_VALUES)[number])
    ? (tabParam as (typeof TAB_VALUES)[number])
    : "overview"

  const [user, setUser] = useState<PatientProfile | null>(null)
  const [portal, setPortal] = useState<PatientPortalData | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [therapy, setTherapy] = useState<TherapyTimelineResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && TAB_VALUES.includes(tabParam as (typeof TAB_VALUES)[number])) {
      setActiveTab(tabParam as (typeof TAB_VALUES)[number])
    }
  }, [tabParam])

  useEffect(() => {
    async function load() {
      try {
        const meRes = await authFetch("/api/auth/me")
        const meData = await meRes.json()
        if (!meData.user) {
          router.push("/auth/login?redirect=/account")
          return
        }
        setUser(meData.user)

        const portalRes = await authFetch("/api/patient-portal")
        if (portalRes.ok) {
          setPortal(await portalRes.json())
        } else {
          setPortal({ orders: [], prescriptions: [], clinicalPrograms: [] })
        }

        const messagesRes = await authFetch("/api/patient-messages")
        if (messagesRes.ok) {
          const msgData = await messagesRes.json()
          setMessages(msgData.messages || [])
        }

        const therapyRes = await authFetch("/api/patient-therapy")
        if (therapyRes.ok) {
          const therapyData = await therapyRes.json()
          setTherapy(therapyData.timeline || null)
        }
      } catch {
        router.push("/auth/login?redirect=/account")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [router])

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="flex-1 py-12 flex items-center justify-center">
          <p>Loading your portal...</p>
        </main>
      </div>
    )
  }

  const orders = portal?.orders ?? []
  const prescriptions = portal?.prescriptions ?? []
  const clinicalPrograms = portal?.clinicalPrograms ?? []
  const unreadCount = messages.filter((m) => !m.is_read).length

  const reloadPortal = () => {
    void authFetch("/api/patient-portal").then(async (res) => {
      if (res.ok) setPortal(await res.json())
    })
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1 py-8 md:py-12 bg-muted/30">
        <div className="container max-w-6xl mx-auto px-4">
          <div className="mb-8">
            <p className="text-sm font-semibold uppercase tracking-wide text-primary mb-1">Patient portal</p>
            <h1 className="text-3xl md:text-4xl font-bold">
              Welcome, {user?.name?.trim() || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "there"}
            </h1>
            <p className="text-muted-foreground mt-1">
              Orders, prescriptions, and clinical program updates in one place.
            </p>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-6">
            <TabsList className="flex flex-wrap h-auto gap-1">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="orders">Orders ({orders.length + clinicalPrograms.length})</TabsTrigger>
              <TabsTrigger value="messages">
                Messages{unreadCount > 0 ? ` (${unreadCount} new)` : messages.length > 0 ? ` (${messages.length})` : ""}
              </TabsTrigger>
              <TabsTrigger value="prescriptions">Prescriptions ({prescriptions.length})</TabsTrigger>
              <TabsTrigger value="programs">Clinical programs ({clinicalPrograms.length})</TabsTrigger>
              <TabsTrigger value="therapy">
                Therapy chart{therapy?.rows?.length ? ` (${therapy.rows.length})` : ""}
              </TabsTrigger>
              <TabsTrigger value="profile">Profile</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">Orders</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-3xl font-bold">{orders.length}</p>
                    <Button variant="link" className="px-0 h-auto mt-1" onClick={() => setActiveTab("orders")}>
                      View orders
                    </Button>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">Prescriptions</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-3xl font-bold">{prescriptions.length}</p>
                    <Button
                      variant="link"
                      className="px-0 h-auto mt-1"
                      onClick={() => setActiveTab("prescriptions")}
                    >
                      View prescriptions
                    </Button>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">Clinical programs</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-3xl font-bold">{clinicalPrograms.length}</p>
                    <Button variant="link" className="px-0 h-auto mt-1" onClick={() => setActiveTab("programs")}>
                      View programs
                    </Button>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">Messages</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-3xl font-bold">{messages.length}</p>
                    {unreadCount > 0 && (
                      <p className="text-sm text-primary font-medium">{unreadCount} unread</p>
                    )}
                    <Button variant="link" className="px-0 h-auto mt-1" onClick={() => setActiveTab("messages")}>
                      View messages
                    </Button>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">Need a refill?</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Button asChild size="sm" className="w-full">
                      <Link href="/prescriptions">Search medications</Link>
                    </Button>
                  </CardContent>
                </Card>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Prescription prices</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Cash-pay medication lookup and reordering.
                    </p>
                    <Button asChild variant="outline" className="w-full bg-transparent">
                      <Link href="/prescriptions">
                        Search medications
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Clinical services</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Start or track GLP-1 or men&apos;s health.
                    </p>
                    <Button asChild variant="outline" className="w-full bg-transparent">
                      <Link href="/services">
                        Explore programs
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="orders">
              <OrdersTab
                orders={orders}
                clinicalPrograms={clinicalPrograms}
                patientEmail={user?.email || ""}
                onReordered={reloadPortal}
              />
            </TabsContent>

            <TabsContent value="messages">
              <MessagesTab
                messages={messages}
                onMarkRead={async (id) => {
                  await authFetch(`/api/patient-messages/${id}/read`, { method: "PATCH" })
                  setMessages((prev) =>
                    prev.map((m) => (m.id === id ? { ...m, is_read: true } : m))
                  )
                }}
              />
            </TabsContent>

            <TabsContent value="prescriptions">
              <PrescriptionsTab prescriptions={prescriptions} />
            </TabsContent>

            <TabsContent value="programs">
              <ProgramsTab
                programs={clinicalPrograms}
                patientEmail={user?.email || ""}
                onReordered={reloadPortal}
              />
            </TabsContent>

            <TabsContent value="therapy">
              <Card>
                <CardHeader>
                  <CardTitle>Your therapy chart</CardTitle>
                </CardHeader>
                <CardContent>
                  {therapy ? (
                    <PatientTherapyTimelineTable timeline={therapy} compact />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Your month-by-month GLP dose history will appear here after an approved weight-loss order.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="profile">
              <ProfileTab user={user} router={router} onUserUpdated={setUser} />
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  )
}

function MessagesTab({
  messages,
  onMarkRead,
}: {
  messages: Message[]
  onMarkRead: (id: string) => Promise<void>
}) {
  if (messages.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <MessageSquare className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-xl font-semibold mb-2">No messages yet</h3>
          <p className="text-muted-foreground">
            Updates from Clear Choice Pharmacy about your orders will appear here.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {messages.map((msg) => {
        const showPay =
          msg.order_id &&
          (msg.subject?.toLowerCase().includes("payment") ||
            msg.subject?.toLowerCase().includes("prescription ready"))
        return (
          <Card
            key={msg.id}
            className={!msg.is_read ? "border-primary/40 bg-primary/5" : undefined}
            onClick={() => {
              if (!msg.is_read) onMarkRead(msg.id)
            }}
          >
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg">{msg.subject || "Message from pharmacy"}</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    {new Date(msg.created_at).toLocaleString()}
                  </p>
                </div>
                {!msg.is_read && <Badge>New</Badge>}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm whitespace-pre-wrap">{msg.body}</p>
              {showPay && msg.order_id && (
                <Button asChild size="sm">
                  <Link href={getOrderPayPath(msg.order_id)}>
                    <CreditCard className="h-4 w-4 mr-2" />
                    View payment options
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function orderAcceptsPayment(order: Order): boolean {
  if (isOrderPaid(order)) return false
  const status = order.status.toLowerCase()
  return !["cancelled", "completed", "shipped", "delivered"].includes(status)
}

function OrdersTab({
  orders,
  clinicalPrograms,
  patientEmail,
  onReordered,
}: {
  orders: Order[]
  clinicalPrograms: ClinicalProgramSubmission[]
  patientEmail: string
  onReordered: () => void
}) {
  if (orders.length === 0 && clinicalPrograms.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Package className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-xl font-semibold mb-2">No orders yet</h3>
          <p className="text-muted-foreground mb-6">
            Prescription orders and medical program intakes (such as Semaglutide or Tirzepatide) will appear here.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link href="/prescriptions">Search medications</Link>
            </Button>
            <Button asChild variant="outline" className="bg-transparent">
              <Link href="/weight-loss">Weight loss programs</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {clinicalPrograms.length > 0 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Medical program intakes</h2>
            <p className="text-sm text-muted-foreground">
              GLP-1 weight loss and other clinical programs appear here. Prescription checkout orders are listed below.
            </p>
          </div>
          {clinicalPrograms.map((program) => {
            const Icon = programIcon(program.type)
            return (
              <Card key={`${program.type}-${program.id}`}>
                <CardContent className="p-6">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div className="flex gap-4">
                      <Icon className="h-8 w-8 text-primary shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-lg">{program.title}</p>
                        {program.subtitle && (
                          <p className="text-sm text-muted-foreground capitalize">{program.subtitle}</p>
                        )}
                        <p className="text-xs text-muted-foreground mt-2">
                          Reference {program.id} · Submitted{" "}
                          {new Date(program.submittedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 self-start">
                      <Badge variant={portalStatusVariant(program.status)}>
                        {formatPortalStatus(program.status)}
                      </Badge>
                      {program.paymentStatusLabel && (
                        <Badge variant="outline">{program.paymentStatusLabel}</Badge>
                      )}
                    </div>
                  </div>
                  {program.type === "weight_loss" &&
                    program.paymentStatus === "awaiting_pharmacy" &&
                    !program.needsReorderPayment && (
                      <p className="text-sm text-muted-foreground mt-4">
                        {weightLossPaymentPatientNote()} If treatment is approved, RxAve routes the prescription to a compounding pharmacy licensed to dispense in the patient's state, which ships your medication.
                      </p>
                    )}
                  {program.needsReorderPayment && (
                    <p className="text-sm text-muted-foreground mt-4">
                      This reorder is waiting for the same card hold used on a new intake. The hold is charged only if a clinician approves.
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {program.canReorder ? (
                      <GlpReorderButton
                        intakeId={program.id}
                        summary={program.reorderSummary}
                        email={patientEmail}
                        holdAmount={program.reorderHoldAmount ?? 0}
                        state={program.reorderState}
                        needsVideoVisit={program.reorderNeedsVideoVisit}
                        onReordered={onReordered}
                      />
                    ) : null}
                    {program.needsReorderPayment ? (
                      <GlpReorderButton
                        intakeId={program.id}
                        summary={program.reorderSummary}
                        email={patientEmail}
                        holdAmount={program.reorderHoldAmount ?? 0}
                        state={program.reorderState}
                        needsVideoVisit={program.reorderNeedsVideoVisit}
                        payExisting
                        onReordered={onReordered}
                      />
                    ) : null}
                    <Button asChild variant="link" className="px-0 h-auto">
                      <Link href={program.href}>View program details</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {orders.length > 0 && (
        <div className="space-y-4">
          {clinicalPrograms.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold">Prescription orders</h2>
              <p className="text-sm text-muted-foreground">Medications ordered through the pharmacy catalog.</p>
            </div>
          )}
          {orders.map((order) => (
            <Card key={order.id}>
              <CardContent className="p-6">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <p className="font-semibold text-lg">Order #{order.order_number}</p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(order.created_at).toLocaleDateString()} at{" "}
                      {new Date(order.created_at).toLocaleTimeString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-xl text-primary">${(order.total_amount || 0).toFixed(2)}</p>
                    <div className="flex gap-2 justify-end mt-1">
                      <Badge variant={portalStatusVariant(order.status)}>{formatPortalStatus(order.status)}</Badge>
                      <Badge variant="outline">{formatPortalStatus(order.payment_status)}</Badge>
                    </div>
                  </div>
                </div>
                {order.items && order.items.length > 0 && (
                  <div className="mt-4 pt-4 border-t">
                    <p className="text-sm font-medium mb-2">Items</p>
                    <ul className="flex flex-col gap-1">
                      {order.items.map((item, idx) => (
                        <li key={idx} className="text-sm text-muted-foreground">
                          {item.drug_name} — Qty {item.quantity} — ${(item.price || 0).toFixed(2)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {orderAcceptsPayment(order) && (
                  <div className="mt-4 pt-4 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                      {order.payment_preference === "pay_by_phone"
                        ? "We'll call you to collect payment."
                        : "Pay now for faster processing, or wait for our pharmacy to call you."}
                    </p>
                    <Button asChild size="sm">
                      <Link href={getOrderPayPath(order.id)}>
                        <CreditCard className="h-4 w-4 mr-2" />
                        Choose payment option
                      </Link>
                    </Button>
                  </div>
                )}
                <div className="mt-4 pt-4 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-sm text-muted-foreground">
                    {order.prescription_method ? (
                      <span>
                        Prescription:{" "}
                        {prescriptionMethodLabel(order.prescription_method as PrescriptionMethod)}
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">Prescription info needed</span>
                    )}
                  </div>
                  <Button asChild size="sm" variant="outline" className="bg-transparent">
                    <Link href={`/account/orders/${order.id}`}>
                      <FileText className="h-4 w-4 mr-2" />
                      Manage order & prescription
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

function PrescriptionsTab({ prescriptions }: { prescriptions: PortalPrescription[] }) {
  if (prescriptions.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <FileText className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-xl font-semibold mb-2">No prescriptions on file</h3>
          <p className="text-muted-foreground mb-6">
            Prescriptions from your doctor or clinical programs will appear here.
          </p>
          <Button asChild variant="outline" className="bg-transparent">
            <Link href="/prescriptions">Browse medications</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-4">
      {prescriptions.map((rx) => (
        <Card key={rx.id}>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="text-xl">{rx.medication_name}</CardTitle>
                {(rx.strength || rx.dosage_form) && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {[rx.strength, rx.dosage_form].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              <Badge variant={portalStatusVariant(rx.status)}>{formatPortalStatus(rx.status)}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              {rx.quantity_prescribed != null && (
                <div>
                  <p className="font-medium text-muted-foreground">Quantity</p>
                  <p>{rx.quantity_prescribed}</p>
                </div>
              )}
              {rx.refills_remaining != null && (
                <div>
                  <p className="font-medium text-muted-foreground">Refills left</p>
                  <p>{rx.refills_remaining}</p>
                </div>
              )}
              {rx.prescriber_name && (
                <div>
                  <p className="font-medium text-muted-foreground">Prescriber</p>
                  <p>{rx.prescriber_name}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function ProgramsTab({
  programs,
  patientEmail,
  onReordered,
}: {
  programs: ClinicalProgramSubmission[]
  patientEmail: string
  onReordered: () => void
}) {
  if (programs.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Stethoscope className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-xl font-semibold mb-2">No clinical program submissions</h3>
          <p className="text-muted-foreground mb-2 max-w-md mx-auto">
            Intakes submitted with <strong>{`your account email`}</strong> will show up here with review status.
          </p>
          <p className="text-sm text-muted-foreground mb-6">
            Already submitted with a different email? Call (248) 987-6182 to link your records.
          </p>
          <Button asChild>
            <Link href="/services">Explore clinical programs</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-4">
      {programs.map((program) => {
        const Icon = programIcon(program.type)
        return (
          <Card key={`${program.type}-${program.id}`}>
            <CardContent className="p-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="flex gap-4">
                  <Icon className="h-8 w-8 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-lg">{program.title}</p>
                    {program.subtitle && (
                      <p className="text-sm text-muted-foreground">{program.subtitle}</p>
                    )}
                    <p className="text-xs text-muted-foreground mt-2">
                      Reference {program.id} · Submitted{" "}
                      {new Date(program.submittedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 self-start">
                  <Badge variant={portalStatusVariant(program.status)}>
                    {formatPortalStatus(program.status)}
                  </Badge>
                  {program.paymentStatusLabel && (
                    <Badge variant="outline">{program.paymentStatusLabel}</Badge>
                  )}
                </div>
              </div>
              {program.type === "weight_loss" &&
                program.paymentStatus === "awaiting_pharmacy" &&
                !program.needsReorderPayment && (
                <p className="text-sm text-muted-foreground mt-4">
                  {weightLossPaymentPatientNote()} If treatment is approved, RxAve routes the prescription to a compounding pharmacy licensed to dispense in the patient's state, which ships your medication.
                </p>
              )}
              {program.needsReorderPayment && (
                <p className="text-sm text-muted-foreground mt-4">
                  This reorder is waiting for the same card hold used on a new intake. The hold is charged only if a clinician approves.
                </p>
              )}
              <p className="text-sm text-muted-foreground mt-4">
                A licensed provider or our pharmacy team will update you by email when your status changes. Weight loss, hormone therapy, and ED intakes are reviewed by Ola Health through a clinician licensed in your state.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {program.canReorder ? (
                  <GlpReorderButton
                    intakeId={program.id}
                    summary={program.reorderSummary}
                    email={patientEmail}
                    holdAmount={program.reorderHoldAmount ?? 0}
                    state={program.reorderState}
                    needsVideoVisit={program.reorderNeedsVideoVisit}
                    onReordered={onReordered}
                  />
                ) : null}
                {program.needsReorderPayment ? (
                  <GlpReorderButton
                    intakeId={program.id}
                    summary={program.reorderSummary}
                    email={patientEmail}
                    holdAmount={program.reorderHoldAmount ?? 0}
                    state={program.reorderState}
                    needsVideoVisit={program.reorderNeedsVideoVisit}
                    payExisting
                    onReordered={onReordered}
                  />
                ) : null}
                <Button asChild variant="link" className="px-0 h-auto">
                  <Link href={program.href}>View program details</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function ProfileTab({
  user,
  router,
  onUserUpdated,
}: {
  user: PatientProfile | null
  router: ReturnType<typeof useRouter>
  onUserUpdated: (user: PatientProfile) => void
}) {
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [phone, setPhone] = useState("")
  const [dob, setDob] = useState("")
  const [address, setAddress] = useState("")
  const [city, setCity] = useState("")
  const [state, setState] = useState("")
  const [zip, setZip] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!user) return
    setFirstName(user.firstName || user.name?.split(" ")[0] || "")
    setLastName(user.lastName || user.name?.split(" ").slice(1).join(" ") || "")
    setPhone(formatPhoneDisplay(user.phone || ""))
    setDob(user.dob ? user.dob.split("T")[0] : "")
    setAddress(user.address || "")
    setCity(user.city || "")
    setState(user.state || "")
    setZip(user.zip || "")
  }, [user])

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await authFetch("/api/patient-profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName, phone, dob, address, city, state, zip }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Failed to update profile")
      }
      onUserUpdated(data.user)
      toast.success("Profile updated successfully")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update profile")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <User className="h-8 w-8" />
          <div>
            <CardTitle>Profile information</CardTitle>
            <p className="text-sm text-muted-foreground">Update your contact and delivery details</p>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="firstName">First name</Label>
              <Input
                id="firstName"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lastName">Last name</Label>
              <Input
                id="lastName"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={user?.email || ""} disabled className="bg-muted" />
              <p className="text-xs text-muted-foreground">
                Email cannot be changed here. Clinical intakes are matched to this address—contact the
                pharmacy to update it.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                placeholder="(248) 555-0100"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dob">Date of birth</Label>
              <Input id="dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="address">Street address</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="8276 Merriman Rd"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="state">State</Label>
              <Select value={state || undefined} onValueChange={setState}>
                <SelectTrigger id="state">
                  <SelectValue placeholder="Select state" />
                </SelectTrigger>
                <SelectContent>
                  {US_STATES.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="zip">ZIP code</Label>
              <Input id="zip" value={zip} onChange={(e) => setZip(e.target.value)} placeholder="48185" />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-4 border-t">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await authFetch("/api/auth/signout", { method: "POST" })
                clearSession()
                router.push("/")
              }}
            >
              Sign out
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
