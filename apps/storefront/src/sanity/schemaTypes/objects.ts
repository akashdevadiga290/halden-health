import { defineArrayMember, defineField, defineType } from "sanity"

/**
 * Shared Portable Text block schema supporting rich editorial headings, lists,
 * accessible images (alt text required), and safe links.
 */
export const blockContentType = defineType({
  name: "blockContent",
  title: "Rich Text Content",
  type: "array",
  of: [
    defineArrayMember({
      type: "block",
      styles: [
        { title: "Normal", value: "normal" },
        { title: "H2", value: "h2" },
        { title: "H3", value: "h3" },
        { title: "H4", value: "h4" },
        { title: "Quote", value: "blockquote" },
      ],
      lists: [
        { title: "Bullet", value: "bullet" },
        { title: "Numbered", value: "number" },
      ],
      marks: {
        decorators: [
          { title: "Strong", value: "strong" },
          { title: "Emphasis", value: "em" },
          { title: "Code", value: "code" },
        ],
        annotations: [
          {
            name: "link",
            type: "object",
            title: "Link",
            fields: [
              defineField({
                name: "href",
                title: "URL or Path",
                type: "string",
                validation: (rule) => rule.required(),
              }),
              defineField({
                name: "openInNewTab",
                title: "Open in new tab",
                type: "boolean",
                initialValue: false,
              }),
            ],
          },
        ],
      },
    }),
    defineArrayMember({
      type: "image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          title: "Alternative Text",
          type: "string",
          description: "Required for accessibility and SEO.",
          validation: (rule) => rule.required(),
        }),
        defineField({
          name: "caption",
          title: "Caption",
          type: "string",
        }),
      ],
    }),
  ],
})

/**
 * Shared SEO object included on pages, editorial articles, products, and legal docs.
 */
export const seoFieldsType = defineType({
  name: "seoFields",
  title: "SEO & Social Metadata",
  type: "object",
  fields: [
    defineField({
      name: "metaTitle",
      title: "Meta Title",
      type: "string",
      validation: (rule) => rule.max(70),
    }),
    defineField({
      name: "metaDescription",
      title: "Meta Description",
      type: "text",
      rows: 3,
      validation: (rule) => rule.max(160),
    }),
    defineField({
      name: "socialImage",
      title: "Social Share Image",
      type: "image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          title: "Alternative Text",
          type: "string",
        }),
      ],
    }),
    defineField({
      name: "canonicalUrl",
      title: "Canonical URL",
      type: "url",
    }),
    defineField({
      name: "noIndex",
      title: "Exclude from search indexing (noindex)",
      type: "boolean",
      initialValue: false,
    }),
  ],
})

/**
 * Region-specific editorial override supporting US, UK (GB), and India (IN) copy variants.
 */
export const regionOverrideType = defineType({
  name: "regionOverride",
  title: "Region Copy Override",
  type: "object",
  fields: [
    defineField({
      name: "region",
      title: "Region Code",
      type: "string",
      options: {
        list: [
          { title: "United States (US)", value: "US" },
          { title: "United Kingdom (GB)", value: "GB" },
          { title: "India (IN)", value: "IN" },
        ],
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "titleOverride",
      title: "Title Override",
      type: "string",
    }),
    defineField({
      name: "summaryOverride",
      title: "Summary Override",
      type: "text",
      rows: 3,
    }),
    defineField({
      name: "bodyOverride",
      title: "Body Override",
      type: "blockContent",
    }),
  ],
  preview: {
    select: {
      region: "region",
      titleOverride: "titleOverride",
    },
    prepare({ region, titleOverride }) {
      return {
        title: `${region ?? "Region"} Override`,
        subtitle: titleOverride ?? "Uses default copy when blank",
      }
    },
  },
})

/**
 * Hero section block for marketing/editorial landing pages.
 */
export const heroSectionType = defineType({
  name: "heroSection",
  title: "Hero Section",
  type: "object",
  fields: [
    defineField({
      name: "eyebrow",
      title: "Eyebrow",
      type: "string",
    }),
    defineField({
      name: "headline",
      title: "Headline",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "subheadline",
      title: "Subheadline",
      type: "text",
      rows: 3,
    }),
    defineField({
      name: "primaryCtaLabel",
      title: "Primary CTA Label",
      type: "string",
    }),
    defineField({
      name: "primaryCtaHref",
      title: "Primary CTA Path",
      type: "string",
    }),
    defineField({
      name: "secondaryCtaLabel",
      title: "Secondary CTA Label",
      type: "string",
    }),
    defineField({
      name: "secondaryCtaHref",
      title: "Secondary CTA Path",
      type: "string",
    }),
    defineField({
      name: "heroImage",
      title: "Hero Image",
      type: "image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          title: "Alternative Text",
          type: "string",
        }),
      ],
    }),
  ],
  preview: {
    select: { title: "headline", subtitle: "eyebrow" },
    prepare({ title, subtitle }) {
      return {
        title: title ?? "Hero Section",
        subtitle: subtitle ? `Hero · ${subtitle}` : "Hero Section",
      }
    },
  },
})

/**
 * Feature grid section highlighting clinical principles, lab proof, or guarantees.
 */
export const featureGridSectionType = defineType({
  name: "featureGridSection",
  title: "Feature Grid",
  type: "object",
  fields: [
    defineField({
      name: "heading",
      title: "Section Heading",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "items",
      title: "Feature Items",
      type: "array",
      of: [
        defineArrayMember({
          type: "object",
          fields: [
            defineField({
              name: "title",
              title: "Title",
              type: "string",
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "description",
              title: "Description",
              type: "text",
              rows: 3,
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "metricLabel",
              title: "Metric / Badge Example",
              type: "string",
            }),
          ],
        }),
      ],
    }),
  ],
  preview: {
    select: { title: "heading" },
    prepare({ title }) {
      return { title: title ?? "Feature Grid", subtitle: "Feature Grid Section" }
    },
  },
})

/**
 * FAQ list section referencing Sanity FAQ entries.
 */
export const faqListSectionType = defineType({
  name: "faqListSection",
  title: "FAQ List",
  type: "object",
  fields: [
    defineField({
      name: "heading",
      title: "Heading",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "faqs",
      title: "FAQs",
      type: "array",
      of: [defineArrayMember({ type: "reference", to: [{ type: "faq" }] })],
    }),
  ],
  preview: {
    select: { title: "heading" },
    prepare({ title }) {
      return { title: title ?? "FAQ List", subtitle: "FAQ List Section" }
    },
  },
})

/**
 * Portable Text rich editorial content section.
 */
export const richTextSectionType = defineType({
  name: "richTextSection",
  title: "Rich Text Section",
  type: "object",
  fields: [
    defineField({
      name: "heading",
      title: "Optional Heading",
      type: "string",
    }),
    defineField({
      name: "body",
      title: "Body",
      type: "blockContent",
      validation: (rule) => rule.required(),
    }),
  ],
  preview: {
    select: { title: "heading" },
    prepare({ title }) {
      return { title: title ?? "Rich Text", subtitle: "Rich Text Section" }
    },
  },
})

/**
 * Product rail section highlighting curated Medusa-synced products.
 */
export const productRailSectionType = defineType({
  name: "productRailSection",
  title: "Product Rail",
  type: "object",
  fields: [
    defineField({
      name: "heading",
      title: "Heading",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "subtitle",
      title: "Subtitle",
      type: "string",
    }),
    defineField({
      name: "products",
      title: "Products",
      type: "array",
      of: [defineArrayMember({ type: "reference", to: [{ type: "product" }] })],
    }),
  ],
  preview: {
    select: { title: "heading" },
    prepare({ title }) {
      return { title: title ?? "Product Rail", subtitle: "Product Rail Section" }
    },
  },
})

/**
 * Goal tiles section linking to Medusa-backed health goal routes (/goals/[goal]).
 */
export const goalTilesSectionType = defineType({
  name: "goalTilesSection",
  title: "Goal Tiles",
  type: "object",
  fields: [
    defineField({
      name: "heading",
      title: "Heading",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "goalSlugs",
      title: "Goal Slugs to Feature (e.g. sleep, energy, focus)",
      type: "array",
      of: [defineArrayMember({ type: "string" })],
    }),
    defineField({
      name: "ctaLabel",
      title: "Tile Action Label",
      type: "string",
      initialValue: "Explore goal",
    }),
  ],
  preview: {
    select: { title: "heading" },
    prepare({ title }) {
      return { title: title ?? "Goal Tiles", subtitle: "Goal Tiles Section" }
    },
  },
})

export const objectSchemaTypes = [
  blockContentType,
  seoFieldsType,
  regionOverrideType,
  heroSectionType,
  featureGridSectionType,
  faqListSectionType,
  richTextSectionType,
  productRailSectionType,
  goalTilesSectionType,
]
