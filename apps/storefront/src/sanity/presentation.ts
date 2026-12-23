import {
  defineDocuments,
  defineLocations,
  type PresentationPluginOptions,
} from "sanity/presentation"

/**
 * Presentation Tool location and route resolvers wiring Sanity visual editing
 * directly to Next.js storefront preview routes.
 */
export const presentationResolve: PresentationPluginOptions["resolve"] = {
  mainDocuments: defineDocuments([
    {
      route: "/products/:handle",
      filter: `_type == "product" && handle == $handle`,
    },
    {
      route: "/goals/:goal",
      filter: `_type == "goalArticle" && goalSlug == $goal`,
    },
    {
      route: "/science/:slug",
      filter: `_type == "scienceArticle" && slug.current == $slug`,
    },
    {
      route: "/legal/:slug",
      filter: `_type == "legalPage" && slug.current == $slug`,
    },
    {
      route: "/:slug",
      filter: `_type == "page" && slug.current == $slug`,
    },
  ]),
  locations: {
    product: defineLocations({
      select: { title: "title", handle: "handle" },
      resolve: (doc) => ({
        locations: doc?.handle
          ? [
              {
                title: doc.title || "Product Page",
                href: `/products/${doc.handle}`,
              },
            ]
          : [],
      }),
    }),
    goalArticle: defineLocations({
      select: { title: "title", goalSlug: "goalSlug" },
      resolve: (doc) => ({
        locations: doc?.goalSlug
          ? [
              {
                title: doc.title || "Goal Page",
                href: `/goals/${doc.goalSlug}`,
              },
            ]
          : [],
      }),
    }),
    scienceArticle: defineLocations({
      select: { title: "title", slug: "slug.current" },
      resolve: (doc) => ({
        locations: doc?.slug
          ? [
              {
                title: doc.title || "Science Article",
                href: `/science/${doc.slug}`,
              },
            ]
          : [],
      }),
    }),
    page: defineLocations({
      select: { title: "title", slug: "slug.current" },
      resolve: (doc) => ({
        locations: doc?.slug
          ? [
              {
                title: doc.title || "Landing Page",
                href: doc.slug === "home" ? "/" : `/${doc.slug}`,
              },
            ]
          : [],
      }),
    }),
    legalPage: defineLocations({
      select: { title: "title", slug: "slug.current" },
      resolve: (doc) => ({
        locations: doc?.slug
          ? [
              {
                title: doc.title || "Legal Page",
                href: `/legal/${doc.slug}`,
              },
            ]
          : [],
      }),
    }),
  },
}
