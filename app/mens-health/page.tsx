import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import {
  ClinicalLandingShell,
  ContentSection,
  FaqSection,
  PremiumCta,
  PremiumDisclaimer,
  PremiumHero,
  ProcessSteps,
  SectionIntro,
  TrustRibbon,
} from "@/components/clinical-landing-shell"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CompoundedMedicationNotice } from "@/components/compounded-medication-notice"
import { LIVE_VIDEO_VISIT_NOTE } from "@/lib/us-states"
import { ServiceBuyButton } from "@/components/service-buy-button"
import {
  SITE_URL,
  MENS_HEALTH_FAQS,
  buildFaqJsonLd,
  pharmacyProviderSchema,
} from "@/lib/clinical-seo"
import { ED_FORMULATIONS, formatEdBillingLabel } from "@/lib/ed-troche-catalog"
import { buildEdProductUrl } from "@/lib/intake-prefill"
import { HORMONE_THERAPY_CONTROLLED_NOTE } from "@/lib/site-config"
import {
  ALL_IN_INCLUSIONS,
  formatUsd,
  getBestEdPlan,
  getEdDosesPerSupply,
  getEdPricePerDose,
} from "@/lib/pricing-clarity"
import { AllInInclusions, PricingCompareNote } from "@/components/pricing-clarity"

const ED_LANDING_URL = "/mens-health#ed-troches"

export const metadata: Metadata = {
  title: "Sildenafil from $39/mo and Tadalafil from $149 | Men's Health",
  description:
    "Sildenafil ED troches from $39/mo. Tadalafil is $149 for 30 troches and $299 for 90. The combination is $139 for 8 troches. Ola Health reviews the intake. RxAve routes an approved prescription to a compounding pharmacy licensed to dispense in the patient's state, which dispenses it.",
  keywords: [
    "tadalafil",
    "sildenafil",
    "cialis",
    "viagra",
    "ED medication",
    "erectile dysfunction",
    "ED troches",
    "men's health",
  ],
  alternates: {
    canonical: `${SITE_URL}/mens-health`,
  },
  openGraph: {
    title: "Sildenafil from $39/mo and Tadalafil from $149 | Clear Choice Pharmacy",
    description:
      "ED medications from $39/mo. Ola Health reviews the intake. RxAve routes an approved prescription to a compounding pharmacy licensed to dispense in the patient's state, which dispenses it.",
    url: `${SITE_URL}/mens-health`,
    type: "website",
  },
}

export default function MensHealthPage() {
  const pageJsonLd = {
    "@context": "https://schema.org",
    "@type": "MedicalWebPage",
    name: "Sildenafil from $39/mo and Tadalafil from $149 | Clear Choice Pharmacy",
    url: `${SITE_URL}/mens-health`,
    description:
      "Sildenafil and tadalafil after Ola Health reviews the intake. RxAve routes an approved prescription to a compounding pharmacy licensed to dispense in the patient's state, which dispenses it.",
    about: [
      { "@type": "MedicalTherapy", name: "Tadalafil ED Treatment" },
      { "@type": "MedicalTherapy", name: "Sildenafil ED Treatment" },
    ],
    provider: pharmacyProviderSchema(),
  }

  return (
    <ClinicalLandingShell jsonLd={[pageJsonLd, buildFaqJsonLd(MENS_HEALTH_FAQS)]}>
      <PremiumHero
        badge="Men's Health · ED"
        headline="Tadalafil & Sildenafil"
        subheadline="Sildenafil from $39/mo. Tadalafil is $149 for 30 troches and $299 for 90. The combination is $139 for 8 troches."
        description="Sildenafil and tadalafil after Ola Health reviews your intake."
        highlight="Start your intake · Provider review · Pharmacy-compounded · Discreet delivery"
        primaryCta={{
          label: "Start your intake",
          href: ED_LANDING_URL,
          scrollTo: "#ed-troches",
        }}
      />

      <ContentSection id="ed-troches">
        <SectionIntro
          eyebrow="ED Medications"
          title="Tadalafil, Sildenafil & Dual Combination"
          description="Compounded sublingual troches with transparent monthly pricing and clear $/dose math. Provider review required."
        />
        <AllInInclusions items={ALL_IN_INCLUSIONS.ed} className="mt-6" />

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mt-8">
          {ED_FORMULATIONS.map((formulation) => {
            const best = getBestEdPlan(formulation)
            const monthlyPlan = formulation.pricing.find((p) => p.plan === "monthly")
            const doses = getEdDosesPerSupply(formulation.id)
            const monthlyDosePrice = getEdPricePerDose(
              monthlyPlan?.pricePerMonth ?? best.pricePerMonth,
              formulation.id
            )
            return (
              <Card key={formulation.id} className="overflow-hidden p-0 flex flex-col h-full">
                <div className="relative aspect-[4/3] w-full bg-muted/40">
                  <Image
                    src={formulation.image.src}
                    alt={formulation.image.alt}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-center"
                  />
                </div>
                <div className="p-6 flex flex-col flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  {formulation.highlight && <Badge variant="secondary">{formulation.highlight}</Badge>}
                </div>
                <h3 className="text-xl font-bold">{formulation.name}</h3>
                <p className="text-sm text-primary font-medium mt-1">{formulation.subtitle}</p>
                <p className="text-sm text-muted-foreground mt-3 flex-1">{formulation.description}</p>
                <div className="mt-5 pt-4 border-t space-y-2">
                  {formulation.id === "tadalafil-daily" ? (
                    <>
                      <p className="text-3xl font-bold text-primary">$149</p>
                      <p className="text-sm text-muted-foreground">30 troches. 90 troches are $299.</p>
                    </>
                  ) : formulation.id === "combination-troche" ? (
                    <>
                      <p className="text-3xl font-bold text-primary">$139</p>
                      <p className="text-sm text-muted-foreground">8 troches</p>
                    </>
                  ) : (
                    <>
                      <p className="text-3xl font-bold text-primary">
                        {formatUsd(best.pricePerMonth)}
                        <span className="text-base font-normal text-muted-foreground">/mo all-in</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        About {formatUsd(best.pricePerDose, 2)}/dose on {formatEdBillingLabel(best.plan).toLowerCase()} ·{" "}
                        {doses} troches / 30 days
                      </p>
                      {monthlyPlan ? (
                        <p className="text-xs text-muted-foreground">
                          Monthly plan {formatUsd(monthlyPlan.pricePerMonth)}/mo ({formatUsd(monthlyDosePrice, 2)}/dose)
                        </p>
                      ) : null}
                    </>
                  )}
                  <CompoundedMedicationNotice />
                  <div className="mt-4">
                    <ServiceBuyButton href={buildEdProductUrl(formulation.id)} fullWidth label="Start your intake" />
                  </div>
                </div>
                </div>
              </Card>
            )
          })}
        </div>

        <PricingCompareNote
          className="mt-8"
          title="How our ED troches compare"
          body="National telehealth brands often price generic tablets from ~$2/dose or compounded combo mints around $6–$12/dose. Our sublingual troches are a compounded, food-resistant format with physician review included. Sildenafil starts at $39/mo. Tadalafil is $149 for 30 troches and $299 for 90. The combination is $139 for 8 troches. Prefer plain generic tablets? Use our low cost prescription drugs search for cash-pay tablet pricing."
        />

        <p className="text-xs text-muted-foreground mt-4">
          Prescription required. Payment authorized as a hold and captured only upon provider approval. Some states
          require a live video visit before a prescription can be issued. In those states, the visit adds $20.
        </p>
      </ContentSection>

      <TrustRibbon
        items={[
          {
            icon: "flask-conical",
            title: "Pharmacy Compounded",
            description: "ED troches prepared by licensed pharmacists",
          },
          {
            icon: "sparkles",
            title: "Faster Than Pills",
            description: "Sublingual ED troches bypass the digestive tract",
          },
          {
            icon: "lock",
            title: "Private & Discreet",
            description: "Confidential checkout and direct delivery",
          },
          {
            icon: "shield",
            title: "Transparent Pricing",
            description: "Clear Choice cash-pay model—no hidden fees",
          },
        ]}
      />

      <ProcessSteps
        title="How It Works"
        subtitle="From intake to a prescription filled in your state"
        steps={[
          {
            step: 1,
            title: "Review the medication",
            description: "Explore ED medication details and pricing, then start your secure intake.",
          },
          {
            step: 2,
            title: "Clinician review",
            description: `Ola Health reviews your intake and decides whether a prescription is appropriate. ${LIVE_VIDEO_VISIT_NOTE}`,
          },
          {
            step: 3,
            title: "Pharmacy fulfillment",
            description: "If approved, RxAve routes an approved prescription to a compounding pharmacy licensed to dispense in the patient's state, which dispenses and ships the medication.",
          },
        ]}
      />

      <FaqSection
        title="Tadalafil and Sildenafil FAQs"
        subtitle="ED medications and how they compare with brand-name products"
        items={MENS_HEALTH_FAQS}
      />

      <ContentSection>
        <SectionIntro
          eyebrow="Learn"
          title="Men's Health Guides"
          description="Educational articles on tadalafil, sildenafil, and how they compare with brand-name products."
        />
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/learn/tadalafil-vs-cialis">Tadalafil vs Cialis</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/learn/sildenafil-vs-viagra">Sildenafil vs Viagra</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/learn">All Learn articles</Link>
          </Button>
        </div>
      </ContentSection>

      <ContentSection id="hormone-therapy">
        <SectionIntro
          eyebrow="Hormone therapy"
          title="Testosterone therapy after a state-licensed review"
          description={HORMONE_THERAPY_CONTROLLED_NOTE}
        />
        <CompoundedMedicationNotice className="mt-6" />
        <div className="mt-6">
          <Button asChild>
            <Link href="/mens-health/trt/start">Start your intake</Link>
          </Button>
        </div>
      </ContentSection>

      <PremiumDisclaimer>
        Compounded medications are prepared pursuant to a patient-specific prescription. Provider clinical
        evaluation is required. Individual results may vary.
      </PremiumDisclaimer>

      <PremiumCta
        icon="heart"
        title="Ready to Get Started?"
        description="Start your intake for ED medication. Ola Health reviews it before a prescription is issued."
        primaryCta={{
          label: "Start your intake",
          href: ED_LANDING_URL,
          scrollTo: "#ed-troches",
        }}
      />
    </ClinicalLandingShell>
  )
}
