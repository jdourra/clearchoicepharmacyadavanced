"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { staffAuthFetch } from "@/lib/staff-session"

type ProfitOrder = {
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

type ProfitPatient = {
  email: string
  name: string
  orderCount: number
  medicationCost: number
  doctorFee: number
  shipping: number
  profit: number
}

type ProfitReport = {
  from: string
  to: string
  orderCount: number
  patientCount: number
  patientPaid: number
  medicationCost: number
  doctorFee: number
  shipping: number
  profit: number
  patients: ProfitPatient[]
  orders: ProfitOrder[]
}

function dollars(amount: number): string {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" })
}

function detroitMonth(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Detroit",
    year: "numeric",
    month: "2-digit",
  }).format(date)
  return parts.slice(0, 7)
}

function monthBounds(month: string): { from: string; to: string } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return null
  const year = Number(match[1])
  const mon = Number(match[2])
  if (mon < 1 || mon > 12) return null
  const last = new Date(year, mon, 0).getDate()
  const mm = String(mon).padStart(2, "0")
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${String(last).padStart(2, "0")}` }
}

function formatDay(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)
}

export function AdminProfitReport() {
  const router = useRouter()
  const [mode, setMode] = useState<"month" | "range">("month")
  const [month, setMonth] = useState(detroitMonth)
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [report, setReport] = useState<ProfitReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const load = useCallback(
    (start: string, end: string) => {
      setLoading(true)
      setError("")
      staffAuthFetch(`/api/admin/profit?from=${encodeURIComponent(start)}&to=${encodeURIComponent(end)}`)
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/admin/login")
            return
          }
          const data = await res.json()
          if (!res.ok) throw new Error(data.error || "Could not load profit")
          setReport(data)
        })
        .catch((err: unknown) => {
          setReport(null)
          setError(err instanceof Error ? err.message : "Could not load profit")
        })
        .finally(() => setLoading(false))
    },
    [router]
  )

  useEffect(() => {
    const bounds = monthBounds(detroitMonth())
    if (bounds) load(bounds.from, bounds.to)
  }, [load])

  const applyMonth = (value: string) => {
    setMonth(value)
    const bounds = monthBounds(value)
    if (bounds) load(bounds.from, bounds.to)
  }

  const applyRange = (event: React.FormEvent) => {
    event.preventDefault()
    if (!from || !to || from > to) {
      setError("Choose a start date and an end date.")
      return
    }
    load(from, to)
  }

  return (
    <Card className="mb-8">
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Profit</h2>
            <p className="text-sm text-muted-foreground">
              Paid weight-loss intakes that were sent to the doctor. Dates use Eastern time.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === "month" ? "default" : "outline"}
              onClick={() => {
                setMode("month")
                const bounds = monthBounds(month)
                if (bounds) load(bounds.from, bounds.to)
              }}
            >
              Month
            </Button>
            <Button type="button" size="sm" variant={mode === "range" ? "default" : "outline"} onClick={() => setMode("range")}>
              Date range
            </Button>
          </div>
        </div>

        {mode === "month" ? (
          <label className="block max-w-xs text-sm">
            Month
            <Input className="mt-1" type="month" value={month} onChange={(event) => applyMonth(event.target.value)} />
          </label>
        ) : (
          <form onSubmit={applyRange} className="flex flex-wrap items-end gap-2">
            <label className="text-sm">
              From
              <Input className="mt-1" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label className="text-sm">
              To
              <Input className="mt-1" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
            <Button type="submit">Apply</Button>
          </form>
        )}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {loading ? <p className="text-sm text-muted-foreground">Loading profit…</p> : null}

        {report && !loading ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border px-3 py-2">
                <p className="text-xs text-muted-foreground">Profit</p>
                <p className="text-lg font-semibold">{dollars(report.profit)}</p>
              </div>
              <div className="rounded-md border px-3 py-2">
                <p className="text-xs text-muted-foreground">Product</p>
                <p className="text-lg font-semibold">{dollars(report.medicationCost)}</p>
              </div>
              <div className="rounded-md border px-3 py-2">
                <p className="text-xs text-muted-foreground">Shipping</p>
                <p className="text-lg font-semibold">{dollars(report.shipping)}</p>
              </div>
              <div className="rounded-md border px-3 py-2">
                <p className="text-xs text-muted-foreground">Physician</p>
                <p className="text-lg font-semibold">{dollars(report.doctorFee)}</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              {report.orderCount} order{report.orderCount === 1 ? "" : "s"} · {report.patientCount} patient
              {report.patientCount === 1 ? "" : "s"} · patients paid {dollars(report.patientPaid)}
            </p>

            {report.orders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No paid intakes were sent to the doctor in this period.</p>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Patient</TableHead>
                      <TableHead>Orders</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead>Physician</TableHead>
                      <TableHead>Shipping</TableHead>
                      <TableHead>Profit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.patients.map((patient) => (
                      <TableRow key={patient.email || patient.name}>
                        <TableCell>
                          <div className="font-medium">{patient.name}</div>
                          <div className="text-xs text-muted-foreground">{patient.email}</div>
                        </TableCell>
                        <TableCell>{patient.orderCount}</TableCell>
                        <TableCell>{dollars(patient.medicationCost)}</TableCell>
                        <TableCell>{dollars(patient.doctorFee)}</TableCell>
                        <TableCell>{dollars(patient.shipping)}</TableCell>
                        <TableCell className="font-medium">{dollars(patient.profit)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date sent</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Order</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead>Physician</TableHead>
                      <TableHead>Shipping</TableHead>
                      <TableHead>Profit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.orders.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell>{formatDay(order.earnedAt)}</TableCell>
                        <TableCell>{order.name}</TableCell>
                        <TableCell>
                          <Link className="underline-offset-2 hover:underline" href={`/admin/intakes/weight_loss/${order.id}`}>
                            {order.treatmentLabel}
                          </Link>
                        </TableCell>
                        <TableCell>{dollars(order.patientPaid)}</TableCell>
                        <TableCell>{dollars(order.medicationCost)}</TableCell>
                        <TableCell>{dollars(order.doctorFee)}</TableCell>
                        <TableCell>{dollars(order.shipping)}</TableCell>
                        <TableCell className="font-medium">{dollars(order.profit)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
