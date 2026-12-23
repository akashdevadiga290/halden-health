export type SanityWebhookDocument = {
  _id?: string
  _type?: string
  handle?: string
  slug?: string | { current?: string | null } | null
  goalSlug?: string | null
  productHandle?: string | null
  relatedGoalSlug?: string | null
  relatedIngredientSlug?: string | null
}

/**
 * Extracts a normalized slug string whether GROQ projects `slug` directly or as `{ current }`.
 */
function extractSlug(
  slug: SanityWebhookDocument["slug"]
): string | undefined {
  if (typeof slug === "string" && slug.trim().length > 0) {
    return slug.trim()
  }
  if (
    slug &&
    typeof slug === "object" &&
    typeof slug.current === "string" &&
    slug.current.trim().length > 0
  ) {
    return slug.current.trim()
  }
  return undefined
}

/**
 * Maps a Sanity webhook payload (supports GROQ-filtered projections) into the
 * authoritative Halden storefront cache tags (`product:{handle}`, `goal:{slug}`, etc.).
 */
export function resolveSanityRevalidationTags(
  doc: SanityWebhookDocument | null | undefined
): string[] {
  if (!doc?._type) {
    return []
  }

  const tags = new Set<string>([`sanity:${doc._type}`])
  const slug = extractSlug(doc.slug)

  switch (doc._type) {
    case "product": {
      const handle = doc.handle?.trim() || slug
      if (handle) {
        tags.add(`product:${handle}`)
      }
      break
    }
    case "goalArticle": {
      const goalSlug = doc.goalSlug?.trim() || slug
      if (goalSlug) {
        tags.add(`goal:${goalSlug}`)
      }
      tags.add("content:science")
      break
    }
    case "scienceArticle": {
      if (slug) {
        tags.add(`content:${slug}`)
      }
      tags.add("content:science")
      break
    }
    case "glossaryTerm": {
      if (slug) {
        tags.add(`content:${slug}`)
      }
      if (doc.relatedGoalSlug?.trim()) {
        tags.add(`goal:${doc.relatedGoalSlug.trim()}`)
      }
      if (doc.relatedIngredientSlug?.trim()) {
        tags.add(`ingredient:${doc.relatedIngredientSlug.trim()}`)
      }
      tags.add("content:glossary")
      tags.add("content:science")
      break
    }
    case "faq": {
      if (doc.productHandle?.trim()) {
        tags.add(`product:${doc.productHandle.trim()}`)
      }
      if (doc.goalSlug?.trim()) {
        tags.add(`goal:${doc.goalSlug.trim()}`)
      }
      tags.add("content:faq")
      break
    }
    case "page": {
      if (slug) {
        tags.add(slug === "home" ? "content:home" : `content:${slug}`)
      }
      break
    }
    case "announcement": {
      tags.add("content:announcement")
      break
    }
    case "legalPage": {
      if (slug) {
        tags.add(`content:${slug}`)
      }
      break
    }
    default:
      break
  }

  return Array.from(tags)
}
