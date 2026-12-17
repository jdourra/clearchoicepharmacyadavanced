import type { Metadata } from "next"

/** Signed-in apps. Crawlers are also blocked in robots.txt. */
export const privatePageRobots: Metadata["robots"] = { index: false, follow: false }

/** Public URLs that should not compete in search, but must stay crawlable so noindex is seen. */
export const unlistedPageRobots: Metadata["robots"] = { index: false, follow: true }
