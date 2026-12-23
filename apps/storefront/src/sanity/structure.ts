import type { StructureResolver } from "sanity/structure"

/**
 * Organizes Halden Health CMS documents in Sanity Studio into Editorial Pages,
 * Medusa-synced Products, Science Hub, and Site Chrome.
 */
export const structure: StructureResolver = (S) =>
  S.list()
    .title("Halden Health Content")
    .items([
      S.listItem()
        .title("Editorial Pages")
        .schemaType("page")
        .child(S.documentTypeList("page").title("Pages")),
      S.listItem()
        .title("Products (Medusa Synced)")
        .schemaType("product")
        .child(S.documentTypeList("product").title("Products")),
      S.divider(),
      S.listItem()
        .title("Goal Articles")
        .schemaType("goalArticle")
        .child(S.documentTypeList("goalArticle").title("Goal Articles")),
      S.listItem()
        .title("Science Hub Articles")
        .schemaType("scienceArticle")
        .child(S.documentTypeList("scienceArticle").title("Science Articles")),
      S.listItem()
        .title("Glossary Terms")
        .schemaType("glossaryTerm")
        .child(S.documentTypeList("glossaryTerm").title("Glossary Terms")),
      S.listItem()
        .title("FAQs")
        .schemaType("faq")
        .child(S.documentTypeList("faq").title("FAQs")),
      S.divider(),
      S.listItem()
        .title("Announcements")
        .schemaType("announcement")
        .child(S.documentTypeList("announcement").title("Announcements")),
      S.listItem()
        .title("Legal & Disclaimers")
        .schemaType("legalPage")
        .child(S.documentTypeList("legalPage").title("Legal Pages")),
    ])
