import { defineArrayMember, defineField, defineType } from "sanity"

/**
 * Medusa-synced Product editorial document.
 * Core commerce fields (`medusaId`, `title`, `handle`, `thumbnail`, `variants`)
 * are pushed one-way by Medusa and locked read-only in Sanity Studio.
 */
export const productDocumentType = defineType({
  name: "product",
  title: "Product (Editorial)",
  type: "document",
  groups: [
    { name: "editorial", title: "Editorial Content", default: true },
    { name: "medusa", title: "Medusa Synced (Read-Only)" },
    { name: "seo", title: "SEO & Regions" },
  ],
  fields: [
    defineField({
      name: "medusaId",
      title: "Medusa Product ID",
      type: "string",
      group: "medusa",
      readOnly: true,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "title",
      title: "Title (Medusa)",
      type: "string",
      group: "medusa",
      readOnly: true,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "handle",
      title: "Handle / Slug (Medusa)",
      type: "string",
      group: "medusa",
      readOnly: true,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "thumbnail",
      title: "Thumbnail URL (Medusa)",
      type: "string",
      group: "medusa",
      readOnly: true,
    }),
    defineField({
      name: "variants",
      title: "Variants (Medusa)",
      type: "array",
      group: "medusa",
      readOnly: true,
      of: [
        defineArrayMember({
          type: "object",
          fields: [
            defineField({
              name: "medusaId",
              title: "Variant ID",
              type: "string",
              readOnly: true,
            }),
            defineField({
              name: "title",
              title: "Variant Title",
              type: "string",
              readOnly: true,
            }),
            defineField({
              name: "sku",
              title: "SKU",
              type: "string",
              readOnly: true,
            }),
          ],
          preview: {
            select: { title: "title", subtitle: "sku" },
          },
        }),
      ],
    }),
    defineField({
      name: "lastSyncedAt",
      title: "Last Synced From Medusa",
      type: "datetime",
      group: "medusa",
      readOnly: true,
    }),
    defineField({
      name: "editorialSummary",
      title: "Editorial Lead Summary",
      type: "text",
      rows: 2,
      group: "editorial",
    }),
    defineField({
      name: "longDescription",
      title: "Long Description",
      type: "blockContent",
      group: "editorial",
    }),
    defineField({
      name: "howItWorks",
      title: "How It Works (Mechanism)",
      type: "blockContent",
      group: "editorial",
    }),
    defineField({
      name: "mechanismImages",
      title: "Mechanism & Gallery Images",
      type: "array",
      group: "editorial",
      of: [
        defineArrayMember({
          type: "image",
          options: { hotspot: true },
          fields: [
            defineField({
              name: "alt",
              title: "Alternative Text",
              type: "string",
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
    }),
    defineField({
      name: "howToTake",
      title: "How To Take It",
      type: "blockContent",
      group: "editorial",
    }),
    defineField({
      name: "faqs",
      title: "Product FAQs",
      type: "array",
      group: "editorial",
      of: [defineArrayMember({ type: "reference", to: [{ type: "faq" }] })],
    }),
    defineField({
      name: "seo",
      title: "SEO",
      type: "seoFields",
      group: "seo",
    }),
    defineField({
      name: "regionOverrides",
      title: "Region Overrides",
      type: "array",
      group: "seo",
      of: [defineArrayMember({ type: "regionOverride" })],
    }),
  ],
  preview: {
    select: {
      title: "title",
      subtitle: "handle",
    },
    prepare({ title, subtitle }) {
      return {
        title: title ?? "Untitled Product",
        subtitle: subtitle ? `/products/${subtitle}` : "Medusa synced",
      }
    },
  },
})

/**
 * Modular landing or marketing page composed of typed sections, SEO, and region overrides.
 */
export const pageDocumentType = defineType({
  name: "page",
  title: "Page",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Page Title",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      options: { source: "title", maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "sections",
      title: "Sections",
      type: "array",
      of: [
        defineArrayMember({ type: "heroSection" }),
        defineArrayMember({ type: "featureGridSection" }),
        defineArrayMember({ type: "faqListSection" }),
        defineArrayMember({ type: "richTextSection" }),
        defineArrayMember({ type: "productRailSection" }),
        defineArrayMember({ type: "goalTilesSection" }),
      ],
    }),
    defineField({
      name: "seo",
      title: "SEO",
      type: "seoFields",
    }),
    defineField({
      name: "regionOverrides",
      title: "Region Overrides",
      type: "array",
      of: [defineArrayMember({ type: "regionOverride" })],
    }),
  ],
  preview: {
    select: { title: "title", slug: "slug.current" },
    prepare({ title, slug }) {
      return {
        title: title ?? "Page",
        subtitle: slug ? `/${slug}` : undefined,
      }
    },
  },
})

/**
 * Editorial explainer paired with a Medusa health goal (e.g. "How magnesium affects sleep").
 */
export const goalArticleDocumentType = defineType({
  name: "goalArticle",
  title: "Goal Article",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Article Title",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      options: { source: "title", maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "goalSlug",
      title: "Medusa Goal Slug",
      type: "string",
      description: "Matches the goal slug in Medusa (e.g. sleep, energy, focus).",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "summary",
      title: "Plain-Language Summary",
      type: "text",
      rows: 3,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "body",
      title: "Article Body",
      type: "blockContent",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "heroImage",
      title: "Article Image",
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
      name: "seo",
      title: "SEO",
      type: "seoFields",
    }),
    defineField({
      name: "regionOverrides",
      title: "Region Overrides",
      type: "array",
      of: [defineArrayMember({ type: "regionOverride" })],
    }),
  ],
})

/**
 * Science Hub editorial article (methodology, how we grade evidence, batch testing).
 */
export const scienceArticleDocumentType = defineType({
  name: "scienceArticle",
  title: "Science Article",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      options: { source: "title", maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "category",
      title: "Topic Category",
      type: "string",
      options: {
        list: [
          { title: "Evidence Grading", value: "grading" },
          { title: "Dosing & Bioavailability", value: "dosing" },
          { title: "Batch Quality Testing", value: "quality" },
          { title: "Ingredient Spotlight", value: "ingredient" },
        ],
      },
      initialValue: "grading",
    }),
    defineField({
      name: "summary",
      title: "Summary",
      type: "text",
      rows: 3,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "body",
      title: "Body",
      type: "blockContent",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "featuredImage",
      title: "Featured Image",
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
      name: "publishedAt",
      title: "Published Date",
      type: "datetime",
    }),
    defineField({
      name: "seo",
      title: "SEO",
      type: "seoFields",
    }),
    defineField({
      name: "regionOverrides",
      title: "Region Overrides",
      type: "array",
      of: [defineArrayMember({ type: "regionOverride" })],
    }),
  ],
})

/**
 * Plain-language glossary term rendered inside the /science hub.
 */
export const glossaryTermDocumentType = defineType({
  name: "glossaryTerm",
  title: "Glossary Term",
  type: "document",
  fields: [
    defineField({
      name: "term",
      title: "Term",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      options: { source: "term", maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "shortDefinition",
      title: "Short Definition",
      type: "text",
      rows: 2,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "detailedExplanation",
      title: "Detailed Explanation",
      type: "blockContent",
    }),
    defineField({
      name: "relatedGoalSlug",
      title: "Related Medusa Goal Slug",
      type: "string",
    }),
    defineField({
      name: "relatedIngredientSlug",
      title: "Related Medusa Ingredient Slug",
      type: "string",
    }),
  ],
})

/**
 * FAQ entry optionally linked to a Sanity product document or a Medusa goal slug.
 */
export const faqDocumentType = defineType({
  name: "faq",
  title: "FAQ",
  type: "document",
  fields: [
    defineField({
      name: "question",
      title: "Question",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "answer",
      title: "Answer",
      type: "blockContent",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "product",
      title: "Linked Product",
      type: "reference",
      to: [{ type: "product" }],
    }),
    defineField({
      name: "goalSlug",
      title: "Linked Medusa Goal Slug",
      type: "string",
    }),
    defineField({
      name: "displayOrder",
      title: "Display Order",
      type: "number",
      initialValue: 0,
    }),
    defineField({
      name: "regionOverrides",
      title: "Region Overrides",
      type: "array",
      of: [defineArrayMember({ type: "regionOverride" })],
    }),
  ],
  preview: {
    select: {
      title: "question",
      goalSlug: "goalSlug",
    },
    prepare({ title, goalSlug }) {
      return {
        title: title ?? "FAQ",
        subtitle: goalSlug ? `Goal: ${goalSlug}` : "Product / General FAQ",
      }
    },
  },
})

/**
 * Top-of-site clinical announcement banner document.
 */
export const announcementDocumentType = defineType({
  name: "announcement",
  title: "Announcement Bar",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Internal Label",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "message",
      title: "Banner Message",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "ctaLabel",
      title: "Optional CTA Label",
      type: "string",
    }),
    defineField({
      name: "ctaHref",
      title: "Optional CTA Path",
      type: "string",
    }),
    defineField({
      name: "isActive",
      title: "Active",
      type: "boolean",
      initialValue: true,
    }),
    defineField({
      name: "startsAt",
      title: "Starts At",
      type: "datetime",
    }),
    defineField({
      name: "endsAt",
      title: "Ends At",
      type: "datetime",
    }),
    defineField({
      name: "regionOverrides",
      title: "Region Overrides",
      type: "array",
      of: [defineArrayMember({ type: "regionOverride" })],
    }),
  ],
})

/**
 * Legal, privacy, and compliance policy document (Terms, Privacy Policy, FDA Disclaimer).
 */
export const legalPageDocumentType = defineType({
  name: "legalPage",
  title: "Legal Page",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      options: { source: "title", maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "effectiveDate",
      title: "Effective Date",
      type: "date",
    }),
    defineField({
      name: "fdaDisclaimer",
      title: "Standard Dietary Supplement Disclaimer",
      type: "text",
      rows: 3,
    }),
    defineField({
      name: "body",
      title: "Body",
      type: "blockContent",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "seo",
      title: "SEO",
      type: "seoFields",
    }),
    defineField({
      name: "regionOverrides",
      title: "Region Overrides",
      type: "array",
      of: [defineArrayMember({ type: "regionOverride" })],
    }),
  ],
})

export const documentSchemaTypes = [
  pageDocumentType,
  productDocumentType,
  goalArticleDocumentType,
  scienceArticleDocumentType,
  glossaryTermDocumentType,
  faqDocumentType,
  announcementDocumentType,
  legalPageDocumentType,
]
