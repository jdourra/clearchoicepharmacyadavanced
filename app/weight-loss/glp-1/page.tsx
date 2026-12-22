import type { Metadata } from "next"
import Link from "next/link"
import {
  BenefitList,
  ClinicalLandingShell,
  ContentSection,
  PremiumCta,
  PremiumDisclaimer,
  PremiumHero,
  SectionIntro,
} from "@/components/clinical-landing-shell"
import { Button } from "@/components/ui/button"
import { SITE_URL, buildBreadcrumbJsonLd } from "@/lib/clinical-seo"

export const metadata: Metadata = {
  title: { absolute: "GLP-1 Medications for Weight Loss | Clear Choice Pharmacy" },
  description:
    "GLP-1 medications for weight loss. This program uses compounded semaglutide and tirzepatide. All compounded medications are not FDA-approved. These are not brand-name products.",
  alternates: { canonical: `${SITE_URL}/weight-loss/glp-1` },
  openGraph: {
    title: "GLP-1 Medications for Weight Loss | Clear Choice Pharmacy",
    description:
      "GLP-1 medications for weight loss. All compounded medications are not FDA-approved. Compounded semaglutide and tirzepatide are not brand-name products.",
    url: `${SITE_URL}/weight-loss/glp-1`,
    type: "website",
  },
}

export default function Glp1Page() {
  const breadcrumbs = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Medical Weight Loss", path: "/weight-loss" },
    { name: "GLP-1", path: "/weight-loss/glp-1" },
  ])

  return (
    <ClinicalLandingShell jsonLd={[breadcrumbs]}>
      <PremiumHero
        badge="GLP-1 education"
        headline="GLP-1 Medications for Weight Loss"
        subheadline="How glucagon-like peptide-1 therapies fit into provider-guided care."
        description="GLP-1 receptor agonists are prescription medications used under clinician supervision for weight management and related metabolic care."
        highlight="Educational overview · Not medical advice · Partner pharmacy fulfillment"
        primaryCta={{ label: "View medical weight loss program", href: "/weight-loss" }}
        secondaryCta={{ label: "Compare medications", href: "/weight-loss/medications" }}
      />

      <ContentSection>
        <SectionIntro
          eyebrow="Basics"
          title="What are GLP-1 medications?"
          description="GLP-1 receptor agonists mimic a hormone involved in appetite regulation and glucose control. They are not over-the-counter supplements and require a prescription."
        />
        <div className="mt-6 prose prose-sm max-w-3xl text-muted-foreground space-y-4">
          <p>
            When clinically appropriate, GLP-1 therapies may help patients feel fuller sooner and support reduced calorie
            intake as part of a broader plan that includes nutrition, activity, and follow-up. Individual responses vary,
            and these medications are not appropriate for everyone.
          </p>
          <p>
            These programs use compounded semaglutide and compounded tirzepatide. All compounded medications are not
            FDA-approved. This compounded medication is not a commercially manufactured product. Clear Choice Pharmacy does not dispense
            brand-name Ozempic, Wegovy, Mounjaro, or Zepbound.
          </p>
        </div>
      </ContentSection>

      <ContentSection tone="muted">
        <SectionIntro
          eyebrow="Options"
          title="Semaglutide and Tirzepatide"
          description="Both are once-weekly injectable options used under clinician supervision. Your provider recommends the pathway that fits your clinical profile."
        />
        <BenefitList
          items={[
            "Semaglutide: GLP-1 receptor agonist used in provider-guided weight management.",
            "Tirzepatide: Dual GLP-1/GIP pathway option when a doctor determines it is appropriate.",
            "Evaluation first: intake, photo ID, and doctor review happen before any prescription.",
            "An approved kit ships after a doctor approves treatment.",
          ]}
        />
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/weight-loss/semaglutide">Semaglutide kits</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/weight-loss/tirzepatide">Tirzepatide kits</Link>
          </Button>
        </div>
      </ContentSection>

      <ContentSection>
        <SectionIntro
          eyebrow="Expectations"
          title="What to expect"
          description="Starting a GLP-1 medication involves clinical screening, titration, and monitoring for side effects—especially gastrointestinal symptoms during dose increases."
        />
        <div className="mt-6 prose prose-sm max-w-3xl text-muted-foreground space-y-4">
          <p>
            Your clinician sets the starting dose and titration plan. Many patients experience nausea, fullness, or other
            GI effects early on; report concerning symptoms promptly. Serious risks are uncommon but require medical
            evaluation if they occur.
          </p>
          <p>
            For program steps, pricing, and eligibility, return to the{" "}
            <Link href="/weight-loss" className="text-primary hover:underline">
              online medical weight loss program
            </Link>
            , compare{" "}
            <Link href="/weight-loss/semaglutide" className="text-primary hover:underline">
              semaglutide pricing
            </Link>{" "}
            and{" "}
            <Link href="/weight-loss/tirzepatide" className="text-primary hover:underline">
              tirzepatide pricing
            </Link>
            , or read the{" "}
            <Link href="/weight-loss/faq" className="text-primary hover:underline">
              GLP-1 weight loss FAQ
            </Link>{" "}
            and the{" "}
            <Link href="/learn/compounded-semaglutide-vs-ozempic" className="text-primary hover:underline">
              compounded semaglutide and brand-name comparison
            </Link>
            .
          </p>
        </div>
      </ContentSection>

      <PremiumDisclaimer>
        This page is educational and does not replace advice from your licensed clinician. GLP-1 therapies require a
        valid prescription. Compounded medications are prepared pursuant to a patient-specific prescription. Individual
        results may vary.
      </PremiumDisclaimer>

      <PremiumCta
        icon="scale"
        title="Continue to the medical weight loss program"
        description="Review kits, pricing, and how provider-guided care works at Clear Choice Pharmacy."
        primaryCta={{ label: "Medical weight loss overview", href: "/weight-loss" }}
        secondaryCta={{ label: "Weight loss FAQ", href: "/weight-loss/faq" }}
      />
    </ClinicalLandingShell>
  )
}
