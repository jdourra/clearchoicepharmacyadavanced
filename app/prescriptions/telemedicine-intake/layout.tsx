import type { Metadata } from "next"
import { unlistedPageRobots } from "@/lib/crawler-metadata"

export const metadata: Metadata = { robots: unlistedPageRobots }

export default function TelemedicineIntakeLayout({ children }: { children: React.ReactNode }) {
  return children
}
