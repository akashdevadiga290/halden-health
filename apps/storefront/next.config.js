const PRIVATE_CACHE_HEADERS = [
  {
    key: "Cache-Control",
    value: "private, no-store, max-age=0",
  },
  {
    key: "X-Robots-Tag",
    value: "noindex, nofollow",
  },
]

/**
 * Normalizes an optional Cloudflare R2 custom hostname env var (strips protocol and path)
 * so Next.js image optimization allows custom R2 domains without hardcoding them in git.
 */
function resolveCustomR2Patterns() {
  const raw = process.env.NEXT_PUBLIC_R2_HOSTNAME?.trim()
  if (!raw) {
    return []
  }

  const hostname = raw
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .trim()

  if (!hostname) {
    return []
  }

  return [
    {
      protocol: "https",
      hostname,
    },
  ]
}

/** @type {import("next").NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
      },
      {
        protocol: "https",
        hostname: "*.s3.*.amazonaws.com",
      },
      {
        protocol: "https",
        hostname: "*.s3.amazonaws.com",
      },
      {
        protocol: "https",
        hostname: "*.r2.dev",
      },
      ...resolveCustomR2Patterns(),
    ],
  },
  /**
   * Enforces private, non-cacheable headers on customer, cart, checkout, order,
   * quiz result, sign-in, and embedded Sanity Studio routes.
   */
  async headers() {
    return [
      { source: "/quiz/results", headers: PRIVATE_CACHE_HEADERS },
      { source: "/quiz/results/:path*", headers: PRIVATE_CACHE_HEADERS },
      { source: "/cart", headers: PRIVATE_CACHE_HEADERS },
      { source: "/checkout", headers: PRIVATE_CACHE_HEADERS },
      { source: "/order/:path*", headers: PRIVATE_CACHE_HEADERS },
      { source: "/account", headers: PRIVATE_CACHE_HEADERS },
      { source: "/account/:path*", headers: PRIVATE_CACHE_HEADERS },
      { source: "/sign-in", headers: PRIVATE_CACHE_HEADERS },
      { source: "/studio/:path*", headers: PRIVATE_CACHE_HEADERS },
    ]
  },
}

module.exports = nextConfig
