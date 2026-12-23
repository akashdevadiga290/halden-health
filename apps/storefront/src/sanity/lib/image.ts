import { createImageUrlBuilder } from "@sanity/image-url"
import { isSanityConfigured, sanityEnv } from "../env"

export type SanityImageSource = {
  _type?: string
  asset?: {
    _ref?: string
    _type?: string
    url?: string
  }
  hotspot?: {
    x?: number
    y?: number
    height?: number
    width?: number
  }
  crop?: {
    top?: number
    bottom?: number
    left?: number
    right?: number
  }
}

const builder = isSanityConfigured()
  ? createImageUrlBuilder({
      projectId: sanityEnv.projectId,
      dataset: sanityEnv.dataset,
    })
  : null

/**
 * Generates an auto-formatted Sanity Image CDN (`cdn.sanity.io`) URL builder for
 * responsive image sizing, or returns null when Sanity is unconfigured.
 */
export function urlForSanityImage(
  source: SanityImageSource | null | undefined,
  options?: { width?: number; height?: number; quality?: number }
): string | null {
  if (!builder || !source?.asset) {
    return source?.asset?.url ?? null
  }

  let img = builder.image(source).auto("format")
  if (options?.width) {
    img = img.width(options.width)
  }
  if (options?.height) {
    img = img.height(options.height)
  }
  if (options?.quality) {
    img = img.quality(options.quality)
  }

  return img.url()
}
