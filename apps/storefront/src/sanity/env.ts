/**
 * Public Sanity configuration resolved strictly from environment variables so any
 * developer or team can connect their own Sanity project without code changes.
 */
export const sanityEnv = {
  projectId: (process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "").trim(),
  dataset: (process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production").trim(),
  apiVersion: (
    process.env.NEXT_PUBLIC_SANITY_API_VERSION ?? "2026-01-01"
  ).trim(),
  studioTitle: (
    process.env.NEXT_PUBLIC_SANITY_STUDIO_TITLE ?? "Halden Health CMS"
  ).trim(),
} as const

/**
 * Returns true when a Sanity project ID and valid dataset name are configured.
 */
export function isSanityConfigured(): boolean {
  return (
    sanityEnv.projectId.length > 0 &&
    /^[a-z0-9-]+$/.test(sanityEnv.projectId) &&
    sanityEnv.dataset.length > 0
  )
}

/**
 * Builds the canonical Studio document URL for a Medusa product ID.
 */
export function buildSanityProductStudioUrl(
  baseStudioUrl: string,
  medusaProductId: string
): string {
  const cleanBase = baseStudioUrl.replace(/\/+$/, "")
  return `${cleanBase}/structure/product;product-${encodeURIComponent(
    medusaProductId
  )}`
}
