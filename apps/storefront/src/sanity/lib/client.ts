import "server-only"
import { createClient, type QueryParams, type SanityClient } from "next-sanity"
import { draftMode } from "next/headers"
import { isSanityConfigured, sanityEnv } from "../env"

/**
 * Base published Sanity client for server-side builds and ISR fetches.
 * Returns null when Sanity project credentials have not been configured yet.
 */
export const sanityClient: SanityClient | null = isSanityConfigured()
  ? createClient({
      projectId: sanityEnv.projectId,
      dataset: sanityEnv.dataset,
      apiVersion: sanityEnv.apiVersion,
      useCdn: true,
      perspective: "published",
      stega: {
        studioUrl: "/studio",
      },
    })
  : null

/**
 * Returns a read client configured either for uncached draft preview (`drafts`
 * perspective + read token) or published CDN reads.
 */
export async function getSanityServerClient(
  forcePreview?: boolean
): Promise<{ client: SanityClient; isPreview: boolean } | null> {
  if (!sanityClient) {
    return null
  }

  let preview = forcePreview ?? false
  if (forcePreview === undefined) {
    try {
      const draft = await draftMode()
      preview = draft.isEnabled
    } catch {
      preview = false
    }
  }

  if (preview) {
    return {
      isPreview: true,
      client: sanityClient.withConfig({
        useCdn: false,
        perspective: "drafts",
        token: process.env.SANITY_API_READ_TOKEN,
        stega: { enabled: true, studioUrl: "/studio" },
      }),
    }
  }

  return {
    isPreview: false,
    client: sanityClient,
  }
}

/**
 * Executes a typed server-only GROQ query. Preview requests bypass all Next.js
 * caching (`revalidate: 0`), while published requests tag cache entries for webhook purge.
 */
export async function sanityFetch<T>({
  query,
  params = {},
  tags = [],
  preview,
}: {
  query: string
  params?: QueryParams
  tags?: string[]
  preview?: boolean
}): Promise<T | null> {
  const resolved = await getSanityServerClient(preview)
  if (!resolved) {
    return null
  }

  return resolved.client.fetch<T>(query, params, {
    cache: resolved.isPreview ? "no-store" : "force-cache",
    next: resolved.isPreview
      ? { revalidate: 0 }
      : { tags, revalidate: false },
  })
}
