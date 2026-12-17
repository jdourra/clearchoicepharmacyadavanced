import type { Metadata } from "next"
import { privatePageRobots } from "@/lib/crawler-metadata"

export const metadata: Metadata = { robots: privatePageRobots }

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return children
}
