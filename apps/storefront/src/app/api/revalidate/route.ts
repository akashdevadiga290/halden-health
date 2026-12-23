import { timingSafeEqual } from "crypto"
import { revalidatePath, revalidateTag } from "next/cache"
import { type NextRequest, NextResponse } from "next/server"
import { parseBody } from "next-sanity/webhook"
import {
  resolveSanityRevalidationTags,
  type SanityWebhookDocument,
} from "@/lib/sanity-webhook"

export const dynamic = "force-dynamic"

type RevalidateWebhookBody = SanityWebhookDocument & {
  tags?: string[]
  paths?: string[]
}

/**
 * Constant-time string comparison for webhook shared secrets.
 */
function safeSecretEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length) {
    return false
  }
  return timingSafeEqual(a, b)
}

/**
 * Signed Sanity GROQ-filtered webhook and backend cache revalidation endpoint.
 * Purges storefront Next.js cache tags immediately on publish or commerce update.
 */
export async function POST(req: NextRequest) {
  const sanitySecret = (process.env.SANITY_WEBHOOK_SECRET ?? "").trim()
  const backendSecret = (process.env.REVALIDATION_SECRET ?? "").trim()

  const providedBackendSecret =
    req.headers.get("x-revalidation-secret")?.trim() ??
    req.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim() ??
    ""

  // Allow shared-secret calls from Medusa outbound webhook when configured
  if (
    backendSecret.length > 0 &&
    providedBackendSecret.length > 0 &&
    safeSecretEquals(providedBackendSecret, backendSecret)
  ) {
    const body = (await req.json()) as RevalidateWebhookBody
    const tags = Array.from(
      new Set([
        ...(Array.isArray(body.tags) ? body.tags : []),
        ...resolveSanityRevalidationTags(body),
      ])
    )
    const paths = Array.isArray(body.paths) ? body.paths : []

    for (const tag of tags) {
      revalidateTag(tag, { expire: 0 })
    }
    for (const path of paths) {
      if (path.startsWith("/")) {
        revalidatePath(path)
      }
    }

    return NextResponse.json(
      { revalidated: true, source: "backend", tags, paths },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    )
  }

  if (!sanitySecret) {
    return NextResponse.json(
      { error: "SANITY_WEBHOOK_SECRET is not configured." },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    )
  }

  const { isValidSignature, body } = await parseBody<RevalidateWebhookBody>(
    req,
    sanitySecret,
    true
  )

  if (!isValidSignature) {
    return NextResponse.json(
      { error: "Invalid Sanity webhook signature." },
      { status: 401, headers: { "Cache-Control": "no-store, max-age=0" } }
    )
  }

  if (!body) {
    return NextResponse.json(
      { error: "Empty webhook payload." },
      { status: 400, headers: { "Cache-Control": "no-store, max-age=0" } }
    )
  }

  const tags = Array.from(
    new Set([
      ...resolveSanityRevalidationTags(body),
      ...(Array.isArray(body.tags) ? body.tags : []),
    ])
  )

  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 })
  }

  return NextResponse.json(
    { revalidated: true, source: "sanity", tags },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  )
}
