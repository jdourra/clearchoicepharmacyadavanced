import { PARTNER_COMPOUNDING_PHARMACY_LIST, SITE_URL } from "@/lib/site-config"
import { PHARMACY_PHONE_DISPLAY } from "@/lib/phone"

export { SITE_URL }

export const HOME_TITLE = "Online GLP-1 Weight Loss | Clear Choice Pharmacy"

export const HOME_DESCRIPTION =
  "Online GLP-1 weight loss with compounded semaglutide and tirzepatide from $134/mo. All compounded medications are not FDA-approved. A licensed doctor reviews the intake before any prescription."

/** Primary service pages — used for JSON-LD navigation hints and consistent SEO labels. */
export const SITE_NAV_LINKS = [
  { name: "Semaglutide & Tirzepatide Weight Loss", path: "/weight-loss" },
  { name: "GLP-1 Weight Management", path: "/weight-loss/glp-1" },
  { name: "Semaglutide Kits", path: "/weight-loss/semaglutide" },
  { name: "Tirzepatide Kits", path: "/weight-loss/tirzepatide" },
  { name: "Weight Loss Medications", path: "/weight-loss/medications" },
  { name: "Weight Loss FAQ", path: "/weight-loss/faq" },
  { name: "Low Cost Prescription Drugs", path: "/prescriptions" },
  { name: "Partner pharmacies", path: "/compounding" },
  { name: "Tadalafil & Sildenafil", path: "/mens-health" },
  { name: "About", path: "/about" },
  { name: "Contact", path: "/contact" },
  { name: "Learn", path: "/learn" },
] as const

export function buildSiteNavigationJsonLd() {
  return SITE_NAV_LINKS.map((link) => ({
    "@type": "WebPage" as const,
    name: link.name,
    url: `${SITE_URL}${link.path}`,
  }))
}

export type BreadcrumbItem = { name: string; path: string }

/** BreadcrumbList JSON-LD for weight-loss cluster and trust pages. */
export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path.startsWith("http") ? item.path : `${SITE_URL}${item.path}`,
    })),
  }
}

export { PHARMACY_PHONE_E164 as PHARMACY_PHONE } from "@/lib/phone"
import { PHARMACY_PHONE_E164 as PHARMACY_PHONE } from "@/lib/phone"

export const PHARMACY_ADDRESS = {
  "@type": "PostalAddress" as const,
  streetAddress: "8276 Merriman Rd",
  addressLocality: "Westland",
  addressRegion: "MI",
  postalCode: "48185",
  addressCountry: "US",
}

/** Cities and region served — used in JSON-LD for local clinical SEO (Michigan only). */
export const AREA_SERVED = [
  { "@type": "State" as const, name: "Michigan" },
  { "@type": "AdministrativeArea" as const, name: "Metro Detroit" },
  { "@type": "City" as const, name: "Westland", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Northville", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Farmington Hills", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Wixom", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "South Lyon", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Livonia", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Canton", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Plymouth", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Ann Arbor", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Troy", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "West Bloomfield", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
  { "@type": "City" as const, name: "Commerce Township", containedInPlace: { "@type": "State" as const, name: "Michigan" } },
]

/**
 * Weight loss, hormone therapy, and ED intake area. This is not a claim that
 * Clear Choice Pharmacy dispenses nationwide, and it is not guaranteed
 * partner-pharmacy shipping coverage. The Westland pharmacy listing stays on AREA_SERVED.
 */
export const NATIONWIDE_AREA_SERVED = {
  "@type": "AdministrativeArea" as const,
  name: "United States except Alaska, Mississippi, and New Jersey",
  description:
    "Telehealth intakes are open in every U.S. state and the District of Columbia except Alaska, Mississippi, and New Jersey. Intake availability does not guarantee that a partner pharmacy can dispense or ship to every location.",
}

/** Short keyword list — rely on titles, H1s, and content rather than keyword stuffing. */
export const SITE_KEYWORDS = [
  "Semaglutide weight loss",
  "Tirzepatide weight loss",
  "compounded Semaglutide",
  "compounded Tirzepatide",
  "GLP-1 weight loss",
]

export type FaqItem = { question: string; answer: string }

export function buildFaqJsonLd(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  }
}

export function pharmacyProviderSchema() {
  return {
    "@type": "Pharmacy" as const,
    name: "Clear Choice Pharmacy",
    telephone: PHARMACY_PHONE,
    address: PHARMACY_ADDRESS,
  }
}

/** Publisher of the online intake. Not a claim that this pharmacy dispenses nationwide. */
export function intakeCoordinatorSchema() {
  return {
    "@type": "Organization" as const,
    name: "Clear Choice Pharmacy",
    url: SITE_URL,
    description:
      "Michigan-licensed pharmacy that coordinates the online intake and payment. It does not prescribe, compound, or dispense the compounded medication.",
  }
}

export function nationwideServiceSchema(input: {
  name: string
  serviceType: string
  description: string
  path: string
}) {
  return {
    "@type": "Service" as const,
    name: input.name,
    serviceType: input.serviceType,
    description: input.description,
    url: `${SITE_URL}${input.path}`,
    areaServed: NATIONWIDE_AREA_SERVED,
    provider: intakeCoordinatorSchema(),
  }
}

export const NATIONWIDE_SERVICES = [
  nationwideServiceSchema({
    name: "Semaglutide and tirzepatide weight loss",
    serviceType: "Medical weight loss",
    path: "/weight-loss",
    description:
      "Patients can start an intake in every U.S. state and the District of Columbia except Alaska, Mississippi, and New Jersey. Ola Health reviews it. Clear Choice Pharmacy does not compound or dispense the medication. A partner pharmacy licensed to dispense in the patient's state fills an approved prescription.",
  }),
  nationwideServiceSchema({
    name: "Hormone therapy",
    serviceType: "Hormone therapy",
    path: "/mens-health/trt/testosterone-cypionate",
    description:
      "Patients can start a hormone-therapy intake in every U.S. state and the District of Columbia except Alaska, Mississippi, and New Jersey. Ola Health reviews it. Clear Choice Pharmacy does not dispense this compounded medication. A pharmacy licensed to dispense in the patient's state fills an approved prescription.",
  }),
  nationwideServiceSchema({
    name: "ED medication",
    serviceType: "Erectile dysfunction treatment",
    path: "/mens-health",
    description:
      "Patients can start an ED medication intake in every U.S. state and the District of Columbia except Alaska, Mississippi, and New Jersey. Ola Health reviews it. Clear Choice Pharmacy does not dispense this compounded medication. A pharmacy licensed to dispense in the patient's state fills an approved prescription.",
  }),
]

export const MENS_HEALTH_FAQS: FaqItem[] = [
  {
    question: "Do you offer Tadalafil and Sildenafil?",
    answer:
      "Yes. Sildenafil, tadalafil, and a dual combination are available after Ola Health reviews your intake. Sildenafil starts at $39/mo. Tadalafil is $149 for 30 troches and $299 for 90. The combination is $139 for 8 troches.",
  },
  {
    question: "Is Tadalafil the same as Cialis?",
    answer:
      "No. This program uses compounded tadalafil troches. All compounded medications are not FDA-approved. This compounded medication is not a commercially manufactured product. This program does not dispense brand-name Cialis.",
  },
  {
    question: "Is Sildenafil the same as Viagra?",
    answer:
      "No. This program uses compounded sildenafil troches. All compounded medications are not FDA-approved. This compounded medication is not a commercially manufactured product. This program does not dispense brand-name Viagra.",
  },
  {
    question: "Why choose sublingual troches over regular ED pills?",
    answer:
      "Troches absorb through the oral mucosa, often working in half the time of swallowed tablets. Because they bypass the digestive tract, they are not affected by food or heavy meals.",
  },
  {
    question: "Can you combine Sildenafil and Tadalafil?",
    answer:
      "Yes. A licensed pharmacy can prepare a dual-action combination with strengths that are not available as a single retail tablet, after a clinician licensed in your state approves it.",
  },
  {
    question: "Do you serve patients outside Michigan?",
    answer:
      "Yes for weight loss, hormone therapy, and ED medication, except in Alaska, Mississippi, and New Jersey. Prescriptions that Clear Choice Pharmacy dispenses itself remain limited to Michigan patients.",
  },
  {
    question: "Is the consultation private?",
    answer:
      "Yes. The online consultation is confidential, and approved medication ships discreetly.",
  },
]

export const WEIGHT_LOSS_FAQS: FaqItem[] = [
  {
    question: "Do you offer Semaglutide and Tirzepatide for weight management?",
    answer:
      "Yes. This is a cash-pay program. A licensed doctor reviews the intake. Individual results may vary.",
  },
  {
    question: "Is compounded Semaglutide the same as Ozempic or Wegovy?",
    answer:
      "No. This program uses compounded semaglutide. All compounded medications are not FDA-approved. It is not a commercially manufactured product. Clear Choice Pharmacy does not dispense brand-name Ozempic or Wegovy.",
  },
  {
    question: "Is compounded Tirzepatide the same as Zepbound or Mounjaro?",
    answer:
      "No. This program uses compounded tirzepatide. All compounded medications are not FDA-approved. It is not a commercially manufactured product. Clear Choice Pharmacy does not dispense brand-name Zepbound or Mounjaro.",
  },
  {
    question: "What is the difference between Semaglutide and Tirzepatide?",
    answer:
      "Semaglutide is a GLP-1 receptor agonist. Tirzepatide activates both GLP-1 and GIP pathways. Your provider recommends the option best suited to your clinical profile and goals.",
  },
  {
    question: "Do I need a prescription for GLP-1 weight loss therapy?",
    answer:
      "Yes. Semaglutide and Tirzepatide require a valid prescription and clinical evaluation. Complete our online intake to begin provider review.",
  },
  {
    question: "How much does provider-guided weight management cost?",
    answer:
      "Compounded semaglutide kits are priced by weekly injection dose from $134–$249 depending on strength and billing plan. Tirzepatide kits range from $149–$319 by weekly dose. Every 30-day kit includes 4 weekly injections, doctor review, supplies, and shipping. If a live visit is required, a $25 add-on applies on monthly billing and is waived with the 90-day (3-kit) supply.",
  },
  {
    question: "Which pharmacy fills an approved prescription?",
    answer: `Ola Health reviews the intake. If a doctor approves treatment, RxAve routes the prescription to ${PARTNER_COMPOUNDING_PHARMACY_LIST}. That pharmacy compounds and ships the medication. Clear Choice Pharmacy does not compound. Please do not contact the dispensing pharmacy directly. Questions go to Clear Choice Pharmacy at ${PHARMACY_PHONE_DISPLAY}.`,
  },
  {
    question: "Who is eligible for provider-guided weight management?",
    answer:
      "Eligibility is determined by a licensed doctor after your online health review. Approval is not guaranteed.",
  },
]

export const PRESCRIPTIONS_FAQS: FaqItem[] = [
  {
    question: "How do I find low cost prescription drug prices?",
    answer:
      "Search any medication on our prescriptions page to see transparent cash-pay pricing. Most common meds hover around $5 for a 30-day supply. Formula: Drug Cost + 15% + $5 dispensing fee.",
  },
  {
    question: "Do you offer low cost Cialis or Viagra generics?",
    answer:
      "Yes. We fill cash-pay generic Tadalafil tablets (Cialis active ingredient) and Sildenafil tablets (Viagra active ingredient) with the same Drug Cost + 15% + $5 formula. See /prescriptions/tadalafil and /prescriptions/sildenafil. These are standard tablets—not compounded troches.",
  },
  {
    question: "Do I need insurance?",
    answer:
      "No. Our low-cost prescription program is cash-pay with upfront pricing—no insurance required.",
  },
  {
    question: "Can I order prescriptions if I live outside Michigan?",
    answer:
      "Not right now. Clear Choice Pharmacy can currently fill and ship prescriptions only for Michigan patients.",
  },
]
