import Image from "next/image"
import { urlForSanityImage, type SanityImageSource } from "@/sanity/lib/image"

export type SanityImageProps = {
  image: (SanityImageSource & { alt?: string | null; caption?: string | null }) | null | undefined
  alt?: string
  width?: number
  height?: number
  className?: string
  priority?: boolean
  sizes?: string
}

/**
 * Renders a responsive image through Sanity's Image CDN (`cdn.sanity.io`) with
 * explicit dimensions to prevent layout shift and accessible alt text.
 */
export function SanityImage({
  image,
  alt,
  width = 1200,
  height = 800,
  className = "",
  priority = false,
  sizes = "(max-width: 768px) 100vw, 720px",
}: SanityImageProps) {
  const src = urlForSanityImage(image, { width })
  if (!src) {
    return null
  }

  const resolvedAlt = (alt ?? image?.alt ?? "").trim()

  return (
    <figure className={className}>
      <Image
        src={src}
        alt={resolvedAlt}
        width={width}
        height={height}
        sizes={sizes}
        priority={priority}
        className="h-auto w-full rounded-md border border-border object-cover"
        loading="eager"
      />
      {image?.caption ? (
        <figcaption className="mt-2 font-mono text-xs text-ink-muted">
          {image.caption}
        </figcaption>
      ) : null}
    </figure>
  )
}
