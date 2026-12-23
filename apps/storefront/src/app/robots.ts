import type { MetadataRoute } from "next"

/**
 * Generates robots.txt disallowing private customer, cart, checkout, quiz-result,
 * internal /design, /studio, and API routes while pointing crawlers to /sitemap.xml.
 */
export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:8000"

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/quiz/results",
          "/cart",
          "/checkout",
          "/order/",
          "/account",
          "/account/sign-in",
          "/sign-in",
          "/review/",
          "/design",
          "/studio",
          "/api/",
        ],
      },
    ],
    sitemap: `${baseUrl.replace(/\/+$/, "")}/sitemap.xml`,
  }
}
