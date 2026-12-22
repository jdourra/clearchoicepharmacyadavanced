import type { Metadata } from "next"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { ClinicalServicesGrid } from "@/components/clinical-services-grid"
import { Button } from "@/components/ui/button"
import { SITE_URL } from "@/lib/clinical-seo"

export const metadata: Metadata = {
  title: "Pharmacy Services | Medical Weight Loss, Prescriptions & More",
  description:
    "Medical weight loss and GLP-1 care, low-cost prescriptions, men's health, enclomiphene, and testosterone therapy. Partner pharmacies compound the medications. Clear Choice Pharmacy, Westland, MI, does not.",
  alternates: {
    canonical: `${SITE_URL}/services`,
  },
  openGraph: {
    title: "Pharmacy Services | Clear Choice Pharmacy",
    description:
      "Medical weight management, prescriptions, and ED medications. Compounded medications come from partner pharmacies, not from Clear Choice Pharmacy in Westland, MI.",
    url: `${SITE_URL}/services`,
    type: "website",
  },
}

export default function ServicesPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1 py-12 md:py-16">
        <div className="container max-w-4xl mx-auto px-4">
          <Button asChild variant="ghost" className="mb-6">
            <Link href="/">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to home
            </Link>
          </Button>

          <div className="text-center mb-10">
            <p className="text-sm font-semibold uppercase tracking-wide text-primary mb-2">Clear Choice Pharmacy</p>
            <h1 className="text-3xl md:text-4xl font-bold mb-4">Our Services</h1>
            <p className="text-muted-foreground max-w-2xl mx-auto mb-4">
              Our primary clinical focus is{" "}
              <Link href="/weight-loss" className="text-primary hover:underline">
                medical weight loss and GLP-1 care
              </Link>
              . Ola Health reviews those intakes, and RxAve routes an approved prescription to Vios Compounding Pharmacy, MediVera Compounding Pharmacy, or The Pharmacy Hub. Clear Choice Pharmacy does not compound any medication. Non-compounded prescriptions that Clear Choice Pharmacy dispenses itself are for
              Michigan patients. Hormone therapy options include{" "}
              <Link href="/mens-health/trt/enclomiphene" className="text-primary hover:underline">
                enclomiphene
              </Link>
              ,{" "}
              <Link href="/mens-health/trt/testosterone-cypionate" className="text-primary hover:underline">
                testosterone cypionate
              </Link>
              , and{" "}
              <Link href="/mens-health/trt/testosterone-cream" className="text-primary hover:underline">
                testosterone cream
              </Link>
              .
            </p>
            <p className="text-sm text-muted-foreground">
              Prefer a quick start?{" "}
              <Link href="/weight-loss" className="text-primary hover:underline">
                View the weight loss program
              </Link>{" "}
              or{" "}
              <Link href="/compounding" className="text-primary hover:underline">
                see the partner pharmacies
              </Link>
              .
            </p>
          </div>

          <ClinicalServicesGrid showViewAll={false} prescriptionLast />
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
