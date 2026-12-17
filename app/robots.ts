import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site-config"

/**
 * One rule for every crawler. A more specific Googlebot or Bingbot group would
 * replace this list instead of adding to it. Intake and checkout URLs stay
 * crawlable so Google can read their noindex tags. Private apps stay blocked.
 * Retired service URLs are not listed here; they return HTTP 404.
 */
const PRIVATE_PREFIXES = [
  "/api/",
  "/admin/",
  "/staff/",
  "/dashboard/",
  "/doctor/",
  "/account/",
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: PRIVATE_PREFIXES,
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
