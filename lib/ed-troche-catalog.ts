import type { EdFormulationAddOn } from "@/lib/ed-add-ons"
import {
  calculateEdAddOnsMonthlyPrice,
  calculateEdAddOnsTotalBilled,
  ED_FORMULATION_ADD_ONS,
  getEdAddOnPricing,
} from "@/lib/ed-add-ons"
import { requiresSyncVisit } from "@/lib/us-states"

/** Added to the ED card hold only when the patient's state requires a live video visit. */
export const ED_LIVE_VISIT_ADDON = 20

export const ED_LIVE_VISIT_FEE_NOTE =
  "Some states require a live video visit before a prescription can be issued. In those states, the visit adds $20."

export function edLiveVisitAddon(state: unknown): number {
  return requiresSyncVisit(state) ? ED_LIVE_VISIT_ADDON : 0
}

export type EdBillingPlan = "monthly" | "quarterly" | "annual"

export type EdTrocheProduct = {
  id: string
  name: string
  subtitle: string
  description: string
  dosage: string
  frequency: string
  supplyLabel: string
  features: string[]
  highlight?: string
  image: { src: string; alt: string }
  pricing: {
    plan: EdBillingPlan
    pricePerMonth: number
    totalBilled: number
    badge?: "Best Seller" | "Best Value"
  }[]
}

/** All ED troche formulations — one card per option (TRT-style picker). */
export const ED_FORMULATIONS: EdTrocheProduct[] = [
  {
    id: "sildenafil-fast",
    name: "Sildenafil",
    subtitle: "Fast-Acting Troche",
    description:
      "Rapid-onset sublingual troche for on-demand use. Dissolves under the tongue for faster absorption than swallowed pills.",
    dosage: "50mg or 100mg",
    frequency: "As needed, 30–60 min before activity",
    supplyLabel: "30-day supply · 10 sublingual troches",
    features: ["Works in 15–30 minutes", "Lasts 4–6 hours", "Unaffected by food", "Take as needed"],
    image: {
      src: "/images/sildenafil-troches.png",
      alt: "Sildenafil troches blister pack dispensed by a partner pharmacy",
    },
    pricing: [
      { plan: "monthly", pricePerMonth: 69, totalBilled: 69 },
      { plan: "quarterly", pricePerMonth: 39, totalBilled: 117, badge: "Best Seller" },
      { plan: "annual", pricePerMonth: 29, totalBilled: 348 },
    ],
  },
  {
    id: "tadalafil-daily",
    name: "Tadalafil",
    subtitle: "Extended-Duration Troche",
    description:
      "Long-window sublingual troche for continuous readiness—up to 36 hours of support without timing pressure.",
    dosage: "20mg or 40mg",
    frequency: "As needed or daily",
    supplyLabel: "30 troches, or 90 troches on the 3-month plan",
    features: ["Up to 36-hour window", "Great for spontaneity", "Can take daily", "Unaffected by food"],
    image: {
      src: "/images/tadalafil-troches.png",
      alt: "Tadalafil troches blister pack dispensed by a partner pharmacy",
    },
    pricing: [
      { plan: "monthly", pricePerMonth: 149, totalBilled: 149 },
      { plan: "quarterly", pricePerMonth: 100, totalBilled: 299 },
    ],
  },
  {
    id: "combination-troche",
    name: "Sildenafil + Tadalafil",
    subtitle: "Dual-Action Combination",
    description:
      "Dual-action troche combining fast Sildenafil onset with extended Tadalafil duration in one compounded lozenge.",
    dosage: "60 mg / 12 mg or 110 mg / 22 mg",
    frequency: "As directed by physician",
    supplyLabel: "8 sublingual troches",
    features: ["Fast onset + long duration", "Dual PDE5 action", "Two listed strengths", "Pharmacy compounded"],
    image: {
      src: "/images/combination-troches.png",
      alt: "Sildenafil and Tadalafil combination troches blister pack dispensed by a partner pharmacy",
    },
    pricing: [{ plan: "monthly", pricePerMonth: 139, totalBilled: 139 }],
  },
]

/** @deprecated Use ED_FORMULATIONS */
export const ALL_ED_TROCHES = ED_FORMULATIONS

export function getEdTrocheProduct(id: string): EdTrocheProduct | undefined {
  return ED_FORMULATIONS.find((p) => p.id === id)
}

export const ED_COMBO_STRENGTHS = [
  { id: "60mg12mg", label: "Sildenafil 60 mg + tadalafil 12 mg" },
  { id: "110mg22mg", label: "Sildenafil 110 mg + tadalafil 22 mg" },
] as const

export type EdComboStrength = (typeof ED_COMBO_STRENGTHS)[number]["id"]

export function isEdComboStrength(value: string): value is EdComboStrength {
  return ED_COMBO_STRENGTHS.some((item) => item.id === value)
}

export function edComboStrengthLabel(value: string | null | undefined): string {
  return ED_COMBO_STRENGTHS.find((item) => item.id === value)?.label || ""
}

export const ED_PRODUCT_IDS = ED_FORMULATIONS.map((p) => p.id)

export function isEdProductId(value: string): value is (typeof ED_PRODUCT_IDS)[number] {
  return ED_PRODUCT_IDS.includes(value as (typeof ED_PRODUCT_IDS)[number])
}

/** Headline “from” price uses the lowest listed plan (usually quarterly/annual). */
export function getEdStartingMonthlyPrice(product: EdTrocheProduct | string): number {
  const p = typeof product === "string" ? getEdTrocheProduct(product) : product
  if (!p || p.pricing.length === 0) return 0
  return Math.min(...p.pricing.map((tier) => tier.pricePerMonth))
}

export function formatEdBillingLabel(plan: EdBillingPlan): string {
  if (plan === "monthly") return "Billed monthly"
  if (plan === "quarterly") return "Billed every 3 months"
  return "Billed annually"
}

export function resolveEdBillingPlan(productId: string, plan: EdBillingPlan): EdBillingPlan {
  const product = getEdTrocheProduct(productId)
  if (!product) return plan
  if (product.pricing.some((tier) => tier.plan === plan)) return plan
  return product.pricing.find((tier) => tier.plan === "quarterly")?.plan ?? product.pricing[0]?.plan ?? plan
}

export function getEdPricing(productId: string, billingPlan: EdBillingPlan) {
  return getEdTrocheProduct(productId)?.pricing.find((p) => p.plan === billingPlan)
}

export function calculateEdMonthlyPrice(productId: string, billingPlan: EdBillingPlan): number {
  return getEdPricing(productId, billingPlan)?.pricePerMonth ?? 0
}

/** Plans removed from sale. Kept so older intakes still total at the price they were sold. */
const RETIRED_ED_TOTALS: Record<string, Partial<Record<EdBillingPlan, number>>> = {
  "tadalafil-daily": { annual: 408 },
  "combination-troche": { quarterly: 195, annual: 588 },
}

export function calculateEdTotalBilled(productId: string, billingPlan: EdBillingPlan): number {
  const current = getEdPricing(productId, billingPlan)?.totalBilled
  if (current != null) return current
  return RETIRED_ED_TOTALS[productId]?.[billingPlan] ?? 0
}

export type EdOrderPricing = {
  baseMonthly: number
  baseTotalBilled: number
  addOnMonthly: number
  addOnTotalBilled: number
  pricePerMonth: number
  totalBilled: number
  addOnLineItems: {
    id: EdFormulationAddOn
    label: string
    pricePerMonth: number
    totalBilled: number
  }[]
}

export function calculateEdOrderPricing(
  productId: string,
  billingPlan: EdBillingPlan,
  addOns: EdFormulationAddOn[] = []
): EdOrderPricing {
  const plan = resolveEdBillingPlan(productId, billingPlan)
  const baseMonthly = calculateEdMonthlyPrice(productId, plan)
  const baseTotalBilled = calculateEdTotalBilled(productId, plan)
  const addOnMonthly = calculateEdAddOnsMonthlyPrice(addOns, plan)
  const addOnTotalBilled = calculateEdAddOnsTotalBilled(addOns, plan)

  return {
    baseMonthly,
    baseTotalBilled,
    addOnMonthly,
    addOnTotalBilled,
    pricePerMonth: baseMonthly + addOnMonthly,
    totalBilled: baseTotalBilled + addOnTotalBilled,
    addOnLineItems: addOns.map((id) => {
      const pricing = getEdAddOnPricing(id, plan)
      const label = ED_FORMULATION_ADD_ONS.find((a) => a.id === id)?.label ?? id
      return { id, label, ...pricing }
    }),
  }
}

export const ED_PRODUCT_LABELS: Record<string, string> = {
  "sildenafil-fast": "Sildenafil Fast-Acting Troches",
  "tadalafil-daily": "Tadalafil Extended-Duration Troches",
  "combination-troche": "Sildenafil + Tadalafil Combination Troches",
}
