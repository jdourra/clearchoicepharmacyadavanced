import type { Metadata } from "next"
import Link from "next/link"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { Button } from "@/components/ui/button"
import { SITE_URL, buildBreadcrumbJsonLd } from "@/lib/clinical-seo"
import { PHARMACY_PHONE_DISPLAY, PHARMACY_PHONE_TEL_HREF } from "@/lib/phone"
import { PARTNER_COMPOUNDING_PHARMACIES, PARTNER_COMPOUNDING_ROUTE } from "@/lib/site-config"

export const metadata: Metadata = {
  title: { absolute: "Partner Pharmacies | Clear Choice Pharmacy" },
  description:
    "Clear Choice Pharmacy does not compound any medication. Ola Health reviews compounded-medication intakes. RxAve routes an approved prescription to Vios Compounding Pharmacy, MediVera Compounding Pharmacy, or The Pharmacy Hub.",
  alternates: { canonical: `${SITE_URL}/compounding` },
}

export default function CompoundingPage() {
  const breadcrumbs = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Partner pharmacies", path: "/compounding" },
  ])

  return (
    <div className="flex min-h-screen flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
      <SiteHeader />
      <main className="flex-1">
        <section className="border-b bg-slate-50">
          <div className="container max-w-3xl mx-auto px-4 py-12 md:py-16">
            <p className="text-sm font-semibold uppercase tracking-wide text-primary mb-2">Pharmacy services</p>
            <h1 className="text-3xl md:text-4xl font-bold mb-4">Partner compounding pharmacies</h1>
            <p className="text-muted-foreground leading-relaxed">
              Clear Choice Pharmacy does not compound any medication. Ola Health reviews the intake. {PARTNER_COMPOUNDING_ROUTE} This
              covers semaglutide, tirzepatide, ED troches, and hormone therapy.
            </p>
          </div>
        </section>

        <section className="container max-w-3xl mx-auto px-4 py-12 space-y-8">
          <div>
            <h2 className="text-xl font-bold mb-3">Pharmacies that compound these medications</h2>
            <ul className="space-y-3 text-sm text-muted-foreground">
              {PARTNER_COMPOUNDING_PHARMACIES.map((pharmacy) => (
                <li key={pharmacy.name}>
                  <p className="font-medium text-foreground">{pharmacy.name}</p>
                  <p>
                    {pharmacy.city}, {pharmacy.state}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              Questions go to Clear Choice Pharmacy at{" "}
              <a href={PHARMACY_PHONE_TEL_HREF} className="text-primary hover:underline">
                {PHARMACY_PHONE_DISPLAY}
              </a>
              . Please do not contact the dispensing pharmacy directly.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-bold mb-3">What compounding means</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              A compounding pharmacy prepares medications tailored to an individual prescription—such as a specific
              strength, combination, or dosage form—when commercially available products may not meet that need. Compounded
              medications are not the same as FDA-approved brand-name finished products, even when they use related
              active ingredients.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-bold mb-3">Weight management compounding</h2>
            <p className="text-sm text-muted-foreground leading-relaxed mb-3">
              For our{" "}
              <Link href="/weight-loss" className="text-primary hover:underline">
                medical weight loss program
              </Link>
              , Ola Health reviews the intake. If a prescription is approved, RxAve routes it to Vios Compounding Pharmacy, MediVera Compounding Pharmacy, or The Pharmacy Hub. That pharmacy compounds, dispenses, and ships the semaglutide or
              tirzepatide. Clear Choice Pharmacy does not compound those vials. Learn
              more about{" "}
              <Link href="/weight-loss/semaglutide" className="text-primary hover:underline">
                Semaglutide kits
              </Link>{" "}
              and{" "}
              <Link href="/weight-loss/tirzepatide" className="text-primary hover:underline">
                Tirzepatide kits
              </Link>
              .
            </p>
          </div>

          <div>
            <h2 className="text-xl font-bold mb-3">Other compounded services</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              ED troches are handled the same way as weight loss: Ola Health reviews the intake and RxAve routes an approved prescription to one of the partner pharmacies above, which compounds and dispenses it. See{" "}
              <Link href="/mens-health" className="text-primary hover:underline">
                sildenafil and tadalafil
              </Link>
              . Non-compounded retail prescriptions for Michigan patients remain available via our{" "}
              <Link href="/prescriptions" className="text-primary hover:underline">
                cash-pay medication lookup
              </Link>
              .
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/weight-loss">Medical weight loss</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/contact">Contact the pharmacy</Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
