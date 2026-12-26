import type { Metadata } from "next"
import { buildFaqJsonLd, HOME_DESCRIPTION, HOME_TITLE, SITE_KEYWORDS, SITE_URL } from "@/lib/clinical-seo"

export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  description: HOME_DESCRIPTION,
  keywords: [...SITE_KEYWORDS],
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: SITE_URL,
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Clear Choice Pharmacy — Semaglutide and Tirzepatide weight loss",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: ["/og-image.jpg"],
  },
}

const homeFaqJsonLd = buildFaqJsonLd([
  {
    question: "Where can patients start a Semaglutide or Tirzepatide intake?",
    answer:
      "Intakes are open except in Alaska, Mississippi, and New Jersey. Individual results may vary. Explore the medical weight loss program.",
  },
  {
    question: "Is compounded Semaglutide the same as Ozempic?",
    answer:
      "No. This program uses compounded semaglutide. All compounded medications are not FDA-approved. It is not a commercially manufactured product. Clear Choice Pharmacy does not dispense brand-name Ozempic or Wegovy. Learn about Semaglutide kits.",
  },
  {
    question: "Who evaluates and who fills the medication?",
    answer:
      "Ola Health reviews your intake. A partner pharmacy fills an approved prescription. Other non-compounded prescriptions we fill are dispensed from Westland to Michigan patients. About Clear Choice Pharmacy.",
  },
  {
    question: "How do Semaglutide and Tirzepatide kits work?",
    answer:
      "Each kit is a cash-pay supply of weekly injections. Review dosing and starter options on each program page. Compare medication options.",
  },
])

export default function HomeLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeFaqJsonLd) }}
      />
      {children}
    </>
  )
}
