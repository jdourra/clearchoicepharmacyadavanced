import type { LucideIcon } from "lucide-react"
import { Heart, Pill, Scale, Syringe } from "lucide-react"

export type ServicePathType = "cash-pay" | "consultation" | "insurance"

export interface ClinicalService {
  href: string
  title: string
  description: string
  pathType: ServicePathType
  pathLabel: string
  cta: string
  icon: LucideIcon
  image?: { src: string; alt: string }
}

export const CLINICAL_SERVICES: ClinicalService[] = [
  {
    href: "/weight-loss",
    title: "Medical Weight Loss & GLP-1",
    description:
      "Provider-guided Semaglutide and Tirzepatide kits from $134/mo. Ola Health reviews the intake. RxAve routes an approved prescription to a compounding pharmacy licensed to dispense in the patient's state.",
    pathType: "consultation",
    pathLabel: "Provider review required",
    cta: "Explore weight loss",
    icon: Scale,
    image: {
      src: "/images/weight-loss-card.png",
      alt: "Provider-guided medical weight management program",
    },
  },
  {
    href: "/prescriptions",
    title: "Low Cost Prescription Drugs",
    description:
      "Most common medications hover around $5 for a 30-day supply. Cash-pay Sildenafil and Tadalafil tablets too. Drug Cost + 15% + $5—no insurance required.",
    pathType: "cash-pay",
    pathLabel: "Cash pay",
    cta: "Look up prices",
    icon: Pill,
    image: {
      src: "/images/low-cost-prescriptions-card.png",
      alt: "Prescription bottle with pills next to a five dollar bill — most meds cost around $5",
    },
  },
  {
    href: "/mens-health",
    title: "Tadalafil & Sildenafil",
    description:
      "Sildenafil from $39/mo. Tadalafil is $149 for 30 troches and $299 for 90, after physician review.",
    pathType: "consultation",
    pathLabel: "Provider review required",
    cta: "Start your intake",
    icon: Heart,
    image: {
      src: "/images/mens-health-card.png",
      alt: "Athlete running outdoors as part of an active men's health lifestyle",
    },
  },
  {
    href: "/mens-health/trt/enclomiphene",
    title: "Enclomiphene",
    description:
      "Oral enclomiphene from $99/mo after physician review. Ola Health reviews the intake. A partner pharmacy licensed to dispense in the patient's state fills an approved prescription. Clear Choice Pharmacy does not dispense this medication.",
    pathType: "consultation",
    pathLabel: "Provider review required",
    cta: "View enclomiphene",
    icon: Pill,
    image: {
      src: "/images/enclomiphene-tablets.png",
      alt: "Enclomiphene citrate tablets for oral testosterone support",
    },
  },
  {
    href: "/mens-health/trt/testosterone-cypionate",
    title: "Testosterone Cypionate",
    description:
      "Injectable testosterone from $109/mo after physician review. Testosterone is a Schedule III medication. Clear Choice Pharmacy does not dispense this medication.",
    pathType: "consultation",
    pathLabel: "Provider review required",
    cta: "View testosterone cypionate",
    icon: Syringe,
    image: {
      src: "/images/testosterone-cypionate-vial.png",
      alt: "Testosterone Cypionate injection vial for TRT",
    },
  },
  {
    href: "/mens-health/trt/testosterone-cream",
    title: "Testosterone Cream",
    description:
      "Topical testosterone from $129/mo after physician review. Testosterone is a Schedule III medication. Clear Choice Pharmacy does not dispense this medication.",
    pathType: "consultation",
    pathLabel: "Provider review required",
    cta: "View testosterone cream",
    icon: Syringe,
    image: {
      src: "/images/testosterone-gel.png",
      alt: "Testosterone gel tube and pump dispenser for topical TRT",
    },
  },
]

export function pathBadgeClass(type: ServicePathType): string {
  switch (type) {
    case "cash-pay":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
    case "consultation":
      return "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200"
    case "insurance":
      return "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200"
  }
}
