import {
  PortableText as SanityPortableText,
  type PortableTextBlock,
  type PortableTextComponents,
} from "@portabletext/react"
import Link from "next/link"
import type { SanityImageSource } from "@/sanity/lib/image"
import { SanityImage } from "./sanity-image"

const haldenPortableTextComponents: PortableTextComponents = {
  block: {
    normal: ({ children }) => (
      <p className="mb-4 text-base leading-relaxed text-ink-secondary">
        {children}
      </p>
    ),
    h2: ({ children }) => (
      <h2 className="mb-3 mt-8 text-2xl font-semibold tracking-tight text-ink">
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3 className="mb-2 mt-6 text-lg font-semibold text-ink">{children}</h3>
    ),
    h4: ({ children }) => (
      <h4 className="mb-2 mt-4 text-base font-semibold text-ink">{children}</h4>
    ),
    blockquote: ({ children }) => (
      <blockquote className="my-5 border-l-2 border-accent pl-4 text-sm italic text-ink-secondary">
        {children}
      </blockquote>
    ),
  },
  list: {
    bullet: ({ children }) => (
      <ul className="mb-4 list-disc space-y-1.5 pl-5 text-base text-ink-secondary">
        {children}
      </ul>
    ),
    number: ({ children }) => (
      <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-base text-ink-secondary">
        {children}
      </ol>
    ),
  },
  marks: {
    strong: ({ children }) => (
      <strong className="font-semibold text-ink">{children}</strong>
    ),
    em: ({ children }) => <em className="italic">{children}</em>,
    code: ({ children }) => (
      <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink">
        {children}
      </code>
    ),
    link: ({ value, children }) => {
      const href = typeof value?.href === "string" ? value.href : "#"
      const isExternal = /^https?:\/\//i.test(href) || value?.openInNewTab

      if (isExternal) {
        return (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline underline-offset-4 hover:opacity-80"
          >
            {children}
          </a>
        )
      }

      return (
        <Link
          href={href}
          className="text-accent underline underline-offset-4 hover:opacity-80"
        >
          {children}
        </Link>
      )
    },
  },
  types: {
    image: ({ value }) => (
      <SanityImage
        image={
          value as SanityImageSource & {
            alt?: string | null
            caption?: string | null
          }
        }
        className="my-6"
      />
    ),
  },
}

/**
 * Renders Sanity Portable Text blocks with Halden Health typography, safe links,
 * and `cdn.sanity.io`-backed images without raw HTML injection.
 */
export function PortableText({
  value,
  className = "",
}: {
  value: PortableTextBlock[] | null | undefined
  className?: string
}) {
  if (!value || value.length === 0) {
    return null
  }

  return (
    <div className={className}>
      <SanityPortableText
        value={value}
        components={haldenPortableTextComponents}
      />
    </div>
  )
}
