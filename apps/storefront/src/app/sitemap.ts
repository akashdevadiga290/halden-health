import type { MetadataRoute } from "next"
import { ROUTE_MAP } from "@/lib/route-map"

/**
 * Generates the storefront sitemap from indexable static/top-level routes in ROUTE_MAP.
 * Explicitly excludes private routes and /design.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:8000"

  return ROUTE_MAP.filter(
    (route) => route.indexable && !route.pattern.includes("[")
  ).map((route) => ({
    url: `${baseUrl}${route.pattern}`,
    lastModified: new Date(),
  }))
}
