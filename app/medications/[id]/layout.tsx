import type { Metadata } from "next"
import { unlistedPageRobots } from "@/lib/crawler-metadata"

export const metadata: Metadata = {
  title: "Medication price",
  robots: unlistedPageRobots,
}

export default function MedicationDetailLayout({ children }: { children: React.ReactNode }) {
  return children
}
