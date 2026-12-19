import type { MetadataRoute } from "next"
import { getLearnArticles } from "@/lib/learn-articles"
import { SITE_URL } from "@/lib/site-config"

/** Content revision for public pages updated in the national SEO pass. Not a deploy clock. */
const CONTENT_UPDATED = new Date("2026-12-19T12:00:00.000Z")

function validDate(value: unknown): Date | undefined {
  if (!value) return undefined
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? undefined : date
}

type ChangeFrequency = "weekly" | "monthly"

function entry(path: string, priority: number, changeFrequency: ChangeFrequency): MetadataRoute.Sitemap[number] {
  return {
    url: path === "/" ? SITE_URL : `${SITE_URL}${path}`,
    lastModified: CONTENT_UPDATED,
    changeFrequency,
    priority,
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages: MetadataRoute.Sitemap = [
    entry("/", 1, "weekly"),
    entry("/prescriptions", 0.9, "weekly"),
    entry("/prescriptions/sildenafil", 0.85, "monthly"),
    entry("/prescriptions/tadalafil", 0.85, "monthly"),
    entry("/medications", 0.8, "weekly"),
    entry("/pricing", 0.8, "monthly"),
    entry("/services", 0.8, "monthly"),
    entry("/mens-health", 0.85, "weekly"),
    entry("/mens-health/ed/sildenafil-fast", 0.8, "monthly"),
    entry("/mens-health/ed/tadalafil-daily", 0.8, "monthly"),
    entry("/mens-health/ed/combination-troche", 0.8, "monthly"),
    entry("/mens-health/trt/testosterone-cypionate", 0.75, "monthly"),
    entry("/mens-health/trt/testosterone-cream", 0.75, "monthly"),
    entry("/mens-health/trt/enclomiphene", 0.75, "monthly"),
    entry("/weight-loss", 0.95, "weekly"),
    entry("/weight-loss/glp-1", 0.9, "monthly"),
    entry("/weight-loss/medications", 0.9, "monthly"),
    entry("/weight-loss/faq", 0.88, "monthly"),
    entry("/weight-loss/semaglutide", 0.9, "weekly"),
    entry("/weight-loss/tirzepatide", 0.9, "weekly"),
    entry("/about", 0.7, "monthly"),
    entry("/contact", 0.7, "monthly"),
    entry("/compounding", 0.75, "monthly"),
    entry("/privacy", 0.3, "monthly"),
    entry("/terms-and-conditions", 0.3, "monthly"),
    entry("/refund-policy", 0.3, "monthly"),
    entry("/telehealth-consent", 0.3, "monthly"),
  ]

  const learnPages: MetadataRoute.Sitemap = [
    entry("/learn", 0.86, "monthly"),
    ...getLearnArticles().map((article) => ({
      url: `${SITE_URL}/learn/${article.slug}`,
      lastModified: validDate(article.updatedAt) ?? CONTENT_UPDATED,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ]

  // /medications/{uuid} pages are client-rendered price calculators with no
  // article body. They stay available to patients and are noindex. They are
  // omitted here until Search Console shows a URL with its own rankings.
  return [...staticPages, ...learnPages]
}
