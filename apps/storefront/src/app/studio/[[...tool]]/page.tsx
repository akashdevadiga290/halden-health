import Link from "next/link"
import { isSanityConfigured, sanityEnv } from "@/sanity/env"
import { StudioClient } from "./studio-client"

export { metadata, viewport } from "next-sanity/studio"

export const dynamic = "force-dynamic"

/**
 * Renders the embedded Sanity Studio at `/studio`, or displays a guided setup screen
 * when the current environment has not yet supplied Sanity project credentials.
 */
export default function StudioPage() {
  if (!isSanityConfigured()) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <div className="rounded-lg border border-border bg-surface p-8">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
            Embedded CMS Setup
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-ink">
            Connect your Sanity project to launch Studio
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            Halden Health&apos;s Sanity Studio is env-driven so you can connect
            your own free Sanity project with{" "}
            <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-xs">
              staging
            </code>{" "}
            and{" "}
            <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-xs">
              production
            </code>{" "}
            datasets and Administrator / Editor roles.
          </p>

          <div className="mt-6 rounded-md border border-border bg-subtle p-4 font-mono text-xs text-ink">
            <p># apps/storefront/.env.local</p>
            <p>NEXT_PUBLIC_SANITY_PROJECT_ID=&lt;your-project-id&gt;</p>
            <p>NEXT_PUBLIC_SANITY_DATASET={sanityEnv.dataset || "staging"}</p>
            <p>SANITY_API_READ_TOKEN=&lt;viewer-token&gt;</p>
            <p>SANITY_WEBHOOK_SECRET=&lt;webhook-signing-secret&gt;</p>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/design"
              className="inline-flex items-center rounded-md border border-border px-4 py-2 text-sm font-medium text-ink hover:border-border-strong"
            >
              Back to storefront
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return <StudioClient />
}
