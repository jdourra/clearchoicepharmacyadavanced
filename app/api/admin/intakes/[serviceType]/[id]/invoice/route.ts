import { NextResponse } from "next/server"
import { staffAuth } from "@/lib/auth"
import { getIntakeInvoiceState, sendIntakeInvoice } from "@/lib/intake-invoice"
import { isAdminRole } from "@/lib/staff-roles"

type RouteParams = { params: Promise<{ serviceType: string; id: string }> }

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const staff = await staffAuth.getCurrentStaff(request)
    if (!staff || !isAdminRole(staff.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { serviceType, id } = await params
    const invoice = await getIntakeInvoiceState(serviceType, id)
    return NextResponse.json(invoice)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Could not load the invoice"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const staff = await staffAuth.getCurrentStaff(request)
    if (!staff || !isAdminRole(staff.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { serviceType, id } = await params
    const result = await sendIntakeInvoice({
      serviceType,
      intakeId: id,
      staffId: staff.id,
    })

    return NextResponse.json({
      success: true,
      emailSent: result.emailSent,
      emailError: result.emailError,
      amount: result.amount,
      description: result.description,
      request: result.request,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Could not send the invoice"
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
