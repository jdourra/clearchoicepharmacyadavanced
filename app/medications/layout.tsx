import type { Metadata } from "next"

// Page-level metadata in page.tsx overrides this for /medications.
export const metadata: Metadata = {
  title: "Medication Prices for Michigan Patients",
  description:
    "Search prescription medications and see transparent cash-pay pricing for Michigan patients at Clear Choice Pharmacy in Westland, MI.",
}

export default function MedicationsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
