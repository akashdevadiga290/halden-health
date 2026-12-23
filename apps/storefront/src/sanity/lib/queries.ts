import "server-only"
import type { PortableTextBlock } from "@portabletext/react"
import { sanityFetch } from "./client"
import type { SanityImageSource } from "./image"

export type SanitySeoFields = {
  metaTitle?: string | null
  metaDescription?: string | null
  socialImage?: (SanityImageSource & { alt?: string | null }) | null
  canonicalUrl?: string | null
  noIndex?: boolean | null
}

export type SanityRegionOverride = {
  region: "US" | "GB" | "IN"
  titleOverride?: string | null
  summaryOverride?: string | null
  bodyOverride?: PortableTextBlock[] | null
}

export type SanityProductEditorial = {
  _id: string
  medusaId: string
  title: string
  handle: string
  thumbnail?: string | null
  editorialSummary?: string | null
  longDescription?: PortableTextBlock[] | null
  howItWorks?: PortableTextBlock[] | null
  howToTake?: PortableTextBlock[] | null
  mechanismImages?: Array<
    SanityImageSource & { alt?: string | null; caption?: string | null }
  > | null
  faqs?: Array<{
    _id: string
    question: string
    answer: PortableTextBlock[]
  }> | null
  seo?: SanitySeoFields | null
  regionOverrides?: SanityRegionOverride[] | null
}

export type SanityGoalArticle = {
  _id: string
  title: string
  slug: string
  goalSlug: string
  summary: string
  body: PortableTextBlock[]
  heroImage?: (SanityImageSource & { alt?: string | null }) | null
  seo?: SanitySeoFields | null
  regionOverrides?: SanityRegionOverride[] | null
}

export type SanityScienceArticle = {
  _id: string
  title: string
  slug: string
  category?: string | null
  summary: string
  body: PortableTextBlock[]
  featuredImage?: (SanityImageSource & { alt?: string | null }) | null
  publishedAt?: string | null
  seo?: SanitySeoFields | null
}

export type SanityGlossaryTerm = {
  _id: string
  term: string
  slug: string
  shortDefinition: string
  detailedExplanation?: PortableTextBlock[] | null
  relatedGoalSlug?: string | null
  relatedIngredientSlug?: string | null
}

export type SanityAnnouncement = {
  _id: string
  title: string
  message: string
  ctaLabel?: string | null
  ctaHref?: string | null
}

export type SanityLegalPage = {
  _id: string
  title: string
  slug: string
  effectiveDate?: string | null
  fdaDisclaimer?: string | null
  body: PortableTextBlock[]
  seo?: SanitySeoFields | null
}

export const PRODUCT_EDITORIAL_BY_HANDLE_QUERY = `
  *[_type == "product" && handle == $handle][0] {
    _id,
    medusaId,
    title,
    handle,
    thumbnail,
    editorialSummary,
    longDescription,
    howItWorks,
    howToTake,
    mechanismImages,
    "faqs": coalesce(faqs[]->{ _id, question, answer }, *[_type == "faq" && references(^._id)] | order(displayOrder asc) { _id, question, answer }),
    seo,
    regionOverrides
  }
`

export const GOAL_ARTICLE_BY_GOAL_QUERY = `
  *[_type == "goalArticle" && goalSlug == $goalSlug][0] {
    _id,
    title,
    "slug": slug.current,
    goalSlug,
    summary,
    body,
    heroImage,
    seo,
    regionOverrides
  }
`

export const SCIENCE_ARTICLES_QUERY = `
  *[_type == "scienceArticle"] | order(publishedAt desc) {
    _id,
    title,
    "slug": slug.current,
    category,
    summary,
    body,
    featuredImage,
    publishedAt,
    seo
  }
`

export const GLOSSARY_TERMS_QUERY = `
  *[_type == "glossaryTerm"] | order(term asc) {
    _id,
    term,
    "slug": slug.current,
    shortDefinition,
    detailedExplanation,
    relatedGoalSlug,
    relatedIngredientSlug
  }
`

export const ACTIVE_ANNOUNCEMENT_QUERY = `
  *[_type == "announcement" && isActive == true][0] {
    _id,
    title,
    message,
    ctaLabel,
    ctaHref
  }
`

export const LEGAL_PAGE_BY_SLUG_QUERY = `
  *[_type == "legalPage" && slug.current == $slug][0] {
    _id,
    title,
    "slug": slug.current,
    effectiveDate,
    fdaDisclaimer,
    body,
    seo
  }
`

/**
 * Fetches rich Sanity editorial content for a Medusa product handle on the server.
 */
export async function fetchSanityProductEditorial(
  handle: string,
  preview?: boolean
): Promise<SanityProductEditorial | null> {
  return sanityFetch<SanityProductEditorial>({
    query: PRODUCT_EDITORIAL_BY_HANDLE_QUERY,
    params: { handle },
    tags: [`product:${handle}`, "sanity:product"],
    preview,
  })
}

/**
 * Fetches the Sanity explainer article for a given Medusa health goal slug.
 */
export async function fetchSanityGoalArticle(
  goalSlug: string,
  preview?: boolean
): Promise<SanityGoalArticle | null> {
  return sanityFetch<SanityGoalArticle>({
    query: GOAL_ARTICLE_BY_GOAL_QUERY,
    params: { goalSlug },
    tags: [`goal:${goalSlug}`, "sanity:goalArticle"],
    preview,
  })
}

/**
 * Fetches Science Hub articles from Sanity on the server.
 */
export async function fetchSanityScienceArticles(
  preview?: boolean
): Promise<SanityScienceArticle[]> {
  const result = await sanityFetch<SanityScienceArticle[]>({
    query: SCIENCE_ARTICLES_QUERY,
    tags: ["content:science", "sanity:scienceArticle"],
    preview,
  })
  return result ?? []
}

/**
 * Fetches glossary terms for the Science Hub from Sanity on the server.
 */
export async function fetchSanityGlossaryTerms(
  preview?: boolean
): Promise<SanityGlossaryTerm[]> {
  const result = await sanityFetch<SanityGlossaryTerm[]>({
    query: GLOSSARY_TERMS_QUERY,
    tags: ["content:science", "content:glossary", "sanity:glossaryTerm"],
    preview,
  })
  return result ?? []
}

/**
 * Fetches the active announcement bar message from Sanity on the server.
 */
export async function fetchSanityAnnouncement(
  preview?: boolean
): Promise<SanityAnnouncement | null> {
  return sanityFetch<SanityAnnouncement>({
    query: ACTIVE_ANNOUNCEMENT_QUERY,
    tags: ["content:announcement", "sanity:announcement"],
    preview,
  })
}

/**
 * Fetches a legal document from Sanity by slug on the server.
 */
export async function fetchSanityLegalPage(
  slug: string,
  preview?: boolean
): Promise<SanityLegalPage | null> {
  return sanityFetch<SanityLegalPage>({
    query: LEGAL_PAGE_BY_SLUG_QUERY,
    params: { slug },
    tags: [`content:${slug}`, "sanity:legalPage"],
    preview,
  })
}
