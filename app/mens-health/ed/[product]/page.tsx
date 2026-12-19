import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { EdProductDetail } from "@/components/ed-product-detail"
import { ED_PRODUCT_CONTENT, getEdProductPageTitle } from "@/lib/ed-product-content"
import {
  ED_PRODUCT_IDS,
  getEdStartingMonthlyPrice,
  getEdTrocheProduct,
  isEdProductId,
} from "@/lib/ed-troche-catalog"
import { NATIONWIDE_AREA_SERVED, SITE_URL } from "@/lib/clinical-seo"

type PageProps = {
  params: Promise<{ product: string }>
}

export function generateStaticParams() {
  return ED_PRODUCT_IDS.map((product) => ({ product }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { product: slug } = await params
  if (!isEdProductId(slug)) {
    return { title: "Product Not Found" }
  }

  const product = getEdTrocheProduct(slug)!
  const startingPrice = getEdStartingMonthlyPrice(product)
  const title = getEdProductPageTitle(product)
  const description =
    slug === "tadalafil-daily"
      ? "Tadalafil ED troches are $149 for 30 and $299 for 90. Ola Health reviews the intake before RxAve routes an approved prescription to a compounding pharmacy licensed to dispense in the patient's state, which dispenses it."
      : slug === "sildenafil-fast"
        ? `Sildenafil ED medication from $${startingPrice}/mo. Ola Health reviews the intake before RxAve routes an approved prescription to a compounding pharmacy licensed to dispense in the patient's state, which dispenses it.`
        : "Sildenafil and tadalafil combination troches are $139 for 8. Ola Health reviews the intake before RxAve routes an approved prescription to a compounding pharmacy licensed to dispense in the patient's state, which dispenses it."

  return {
    title,
    description,
    keywords:
      slug === "tadalafil-daily"
        ? ["tadalafil", "cialis", "ED medication", "erectile dysfunction", "tadalafil cost"]
        : slug === "sildenafil-fast"
          ? ["sildenafil", "viagra", "ED medication", "erectile dysfunction", "sildenafil cost"]
          : ["sildenafil", "tadalafil", "ED medication", "combination troche"],
    alternates: {
      canonical: `${SITE_URL}/mens-health/ed/${slug}`,
    },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/mens-health/ed/${slug}`,
      type: "website",
      images: [{ url: product.image.src, alt: product.image.alt }],
    },
  }
}

export default async function EdProductPage({ params }: PageProps) {
  const { product: slug } = await params
  if (!isEdProductId(slug)) {
    notFound()
  }

  const product = getEdTrocheProduct(slug)
  if (!product) {
    notFound()
  }

  const content = ED_PRODUCT_CONTENT[slug]
  const offerAmount = (tier: (typeof product.pricing)[number]) =>
    slug === "sildenafil-fast" ? tier.pricePerMonth : tier.totalBilled
  const offerPrices = product.pricing.map(offerAmount)
  const lowPrice = Math.min(...offerPrices)
  const highPrice = Math.max(...offerPrices)

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: content.homeKitTitle,
    description: product.description,
    image: `${SITE_URL}${product.image.src}`,
    brand: {
      "@type": "Brand",
      name: "Clear Choice Pharmacy",
    },
    offers: {
      "@type": "AggregateOffer",
      lowPrice,
      highPrice,
      priceCurrency: "USD",
      areaServed: NATIONWIDE_AREA_SERVED,
      offerCount: product.pricing.length,
      url: `${SITE_URL}/mens-health/ed/${slug}`,
      offers: product.pricing.map((tier) => ({
        "@type": "Offer",
        price: offerAmount(tier),
        priceCurrency: "USD",
        name: `${tier.plan} billing`,
        url: `${SITE_URL}/mens-health/ed/${slug}`,
      })),
    },
  }

  return (
    <div className="flex min-h-screen flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />
      <SiteHeader />
      <main className="flex-1 bg-background">
        <EdProductDetail product={product} content={content} />
      </main>
      <SiteFooter />
    </div>
  )
}
