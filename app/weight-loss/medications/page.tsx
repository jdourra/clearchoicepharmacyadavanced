import type { Metadata } from "next"
import Link from "next/link"
import {
  ClinicalLandingShell,
  ContentSection,
  FeatureGrid,
  PremiumCta,
  PremiumDisclaimer,
  PremiumHero,
  SectionIntro,
} from "@/components/clinical-landing-shell"
import { CompoundedMedicationNotice } from "@/components/compounded-medication-notice"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { SITE_URL, buildBreadcrumbJsonLd } from "@/lib/clinical-seo"
import { formatUsd, getWeightLossPriceRange } from "@/lib/pricing-clarity"
import { WEIGHT_LOSS_PROGRAMS } from "@/lib/weight-loss-catalog"

export const metadata: Metadata = {
  title: { absolute: "Weight Loss Medication Options | Clear Choice Pharmacy" },
  description:
    "Weight loss medication options: compounded semaglutide and compounded tirzepatide. All compounded medications are not FDA-approved. These are not brand-name products.",
  alternates: { canonical: `${SITE_URL}/weight-loss/medications` },
  openGraph: {
    title: "Weight Loss Medication Options | Clear Choice Pharmacy",
    description:
      "Compare compounded semaglutide and compounded tirzepatide. All compounded medications are not FDA-approved. These are not brand-name products.",
    url: `${SITE_URL}/weight-loss/medications`,
    type: "website",
  },
}

export default function WeightLossMedicationsPage() {
  const breadcrumbs = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Medical Weight Loss", path: "/weight-loss" },
    { name: "Medications", path: "/weight-loss/medications" },
  ])

  const sema = WEIGHT_LOSS_PROGRAMS.find((p) => p.id === "semaglutide")
  const tirz = WEIGHT_LOSS_PROGRAMS.find((p) => p.id === "tirzepatide")
  const semaRange = sema ? getWeightLossPriceRange(sema) : null
  const tirzRange = tirz ? getWeightLossPriceRange(tirz) : null

  return (
    <ClinicalLandingShell jsonLd={[breadcrumbs]}>
      <PremiumHero
        badge="Medication options"
        headline="Weight Loss Medication Options"
        subheadline="Semaglutide and tirzepatide. A live video visit is required in some states before a prescription."
        description="Semaglutide and tirzepatide ship after a doctor approves treatment."
        highlight="Not a drug catalog search · Clinical evaluation required"
        primaryCta={{ label: "View Semaglutide kits", href: "/weight-loss/semaglutide" }}
        secondaryCta={{ label: "View Tirzepatide kits", href: "/weight-loss/tirzepatide" }}
      />

      <ContentSection>
        <SectionIntro
          eyebrow="Compare"
          title="Primary GLP-1 options"
          description="Both kits include doctor review and shipping."
        />
        <div className="mt-8 grid md:grid-cols-2 gap-4">
          <Card className="p-6 flex flex-col">
            <h3 className="text-xl font-bold mb-1">Semaglutide</h3>
            <p className="text-sm text-primary font-medium mb-3">GLP-1 receptor agonist</p>
            <p className="text-sm text-muted-foreground mb-4 flex-1">
              Once-weekly compounded injectable for provider-guided weight management. Clear Choice Pharmacy does not
              dispense brand-name Ozempic or Wegovy.
            </p>
            <CompoundedMedicationNotice className="mb-4" />
            {semaRange && (
              <p className="text-lg font-semibold mb-4">
                from {formatUsd(semaRange.fromQuarterly)}
                <span className="text-sm font-normal text-muted-foreground">/mo · 90-day</span>
              </p>
            )}
            <Button asChild className="w-fit">
              <Link href="/weight-loss/semaglutide">Semaglutide kit details</Link>
            </Button>
          </Card>
          <Card className="p-6 flex flex-col">
            <h3 className="text-xl font-bold mb-1">Tirzepatide</h3>
            <p className="text-sm text-primary font-medium mb-3">Dual GLP-1 / GIP pathway</p>
            <p className="text-sm text-muted-foreground mb-4 flex-1">
              Once-weekly compounded injectable when a clinician determines a dual-pathway medication is appropriate.
              Clear Choice Pharmacy does not dispense brand-name Mounjaro or Zepbound.
            </p>
            <CompoundedMedicationNotice className="mb-4" />
            {tirzRange && (
              <p className="text-lg font-semibold mb-4">
                from {formatUsd(tirzRange.fromQuarterly)}
                <span className="text-sm font-normal text-muted-foreground">/mo · 90-day</span>
              </p>
            )}
            <Button asChild className="w-fit">
              <Link href="/weight-loss/tirzepatide">Tirzepatide kit details</Link>
            </Button>
          </Card>
        </div>
      </ContentSection>

      <ContentSection>
        <SectionIntro
          eyebrow="Important"
          title="How to choose responsibly"
          description="Medication selection is a clinical decision. Start your intake after a provider reviews it."
        />
        <FeatureGrid
          items={[
            {
              icon: "file-check",
              title: "Clinician decides",
              description: "Eligibility, contraindications, and dose plans are determined after intake review.",
            },
            {
              icon: "shield",
              title: "Brand clarity",
              description: "All compounded medications are not FDA-approved. These preparations are not brand-name Ozempic, Wegovy, Zepbound, or Mounjaro.",
            },
            {
              icon: "activity",
              title: "Results vary",
              description: "Outcomes depend on clinical factors and lifestyle. No therapy guarantees weight loss.",
            },
          ]}
        />
        <p className="mt-8 text-sm text-muted-foreground">
          Read the{" "}
          <Link href="/weight-loss/faq" className="text-primary hover:underline">
            GLP-1 weight loss FAQ
          </Link>
          , the{" "}
          <Link href="/weight-loss/glp-1" className="text-primary hover:underline">
            GLP-1 medications overview
          </Link>
          , or the{" "}
          <Link href="/learn/semaglutide-vs-tirzepatide" className="text-primary hover:underline">
            semaglutide and tirzepatide comparison
          </Link>
          . Looking for everyday generic tablets instead? Use our{" "}
          <Link href="/medications" className="text-primary hover:underline">
            medication price lookup
          </Link>{" "}
          (separate from this clinical weight management program).
        </p>
      </ContentSection>

      <PremiumDisclaimer>
        This comparison page is informational. A valid prescription and clinical evaluation are required. Individual
        results may vary.
      </PremiumDisclaimer>

      <PremiumCta
        icon="scale"
        title="Return to the medical weight loss program"
        description="See how provider-guided care works end to end at Clear Choice Pharmacy."
        primaryCta={{ label: "Medical weight loss overview", href: "/weight-loss" }}
        secondaryCta={{ label: "GLP-1 overview", href: "/weight-loss/glp-1" }}
      />
    </ClinicalLandingShell>
  )
}
