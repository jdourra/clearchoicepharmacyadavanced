import { NextResponse } from "next/server"
import { isReportDate, profitReport } from "@/lib/profit-report"
import { staffAuth } from "@/lib/auth"
import { canReviewClinicalIntakesStaff } from "@/lib/staff-roles"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET(request: Request) {
  try {
    const staff = await staffAuth.getCurrentStaff(request)
    if (!canReviewClinicalIntakesStaff(staff)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const params = new URL(request.url).searchParams
    const from = params.get("from")?.trim() || ""
    const to = params.get("to")?.trim() || ""
    if (!isReportDate(from) || !isReportDate(to) || from > to) {
      return NextResponse.json({ error: "Choose a start date and an end date." }, { status: 400 })
    }
    const report = await profitReport(from, to)
    return NextResponse.json(report, {
      headers: { "Cache-Control": "private, no-store, no-cache, must-revalidate" },
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Could not load profit"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
