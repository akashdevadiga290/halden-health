"use client"

import Link from "next/link"
import { HEALTH_GOALS } from "@/lib/goals"
import type { SanityGlossaryTerm } from "@/sanity/lib/queries"

export type ScienceGlossaryEntry = {
  term: string
  definition: string
  slug?: string
}

const ANCHOR_INDEX_ITEMS = [
  { num: "01", label: "How we grade evidence", href: "#how-we-grade" },
  { num: "02", label: "How we choose doses", href: "#how-we-choose-doses" },
  { num: "03", label: "How we test batches", href: "#how-we-test-batches" },
  { num: "04", label: "Goals explained", href: "#goals-explained" },
  { num: "05", label: "Glossary", href: "#glossary" },
] as const

const EVIDENCE_GRADE_TIERS = [
  {
    grade: "A",
    label: "Strong",
    description: "Many well-run human trials agree on the effect.",
    barWidthClass: "w-full",
  },
  {
    grade: "B",
    label: "Moderate",
    description: "Several human trials, mostly positive, with some limits.",
    barWidthClass: "w-[66%]",
  },
  {
    grade: "C",
    label: "Early",
    description: "Small, short or mixed studies. Promising, not proven.",
    barWidthClass: "w-[33%]",
  },
] as const

const BATCH_TEST_PILLS = [
  "IDENTITY",
  "POTENCY VS LABEL",
  "HEAVY METALS",
  "MICROBES",
] as const

const GOAL_SCIENCE_EXPLANATIONS: Record<string, string> = {
  sleep:
    "Falling asleep depends on a calm mind, relaxed muscles and a small drop in body temperature.",
  stress:
    "Adaptogens like ashwagandha are taken every day and build up over weeks.",
  focus:
    "Some ingredients work within the hour, like caffeine with L-theanine. Others build over 8–12 weeks.",
  energy:
    "Tiredness often comes from low iron, B12 or vitamin D. A blood test is a good first step.",
  gut: "Fibre has the strongest evidence of anything here, so start there.",
  immunity:
    "Most of the benefit comes from avoiding a shortfall, not from megadoses.",
  "hair-and-skin": "Skin and hair change over months, not days.",
  "healthy-ageing":
    "Protein, creatine and strength training together have the strongest evidence.",
}

const DEFAULT_GLOSSARY_ENTRIES: ScienceGlossaryEntry[] = [
  {
    term: "Adaptogen",
    definition:
      "A plant taken daily to support your body’s normal response to stress.",
  },
  {
    term: "Bioavailability",
    definition: "How much of an ingredient your body absorbs and uses.",
  },
  {
    term: "Bisglycinate",
    definition:
      "A mineral bound to glycine, which absorbs well and is gentle on the stomach.",
  },
  {
    term: "Certificate of analysis",
    definition:
      "A lab report confirming what’s in a batch and that it passed testing.",
  },
  {
    term: "CFU",
    definition:
      "Colony-forming units: the count of live bacteria in a probiotic.",
  },
  {
    term: "Double-blind",
    definition:
      "Neither the people in a trial nor the researchers know who gets what.",
  },
  {
    term: "Elemental",
    definition:
      "The amount of the mineral itself, not the compound it’s bound to.",
  },
  {
    term: "Meta-analysis",
    definition: "A study that combines the results of many trials.",
  },
  {
    term: "Placebo",
    definition:
      "A dummy pill used in trials to compare against the real ingredient.",
  },
  {
    term: "Standardised",
    definition:
      "An extract made to contain a set amount of its active compound.",
  },
  {
    term: "Study dose",
    definition: "The dose used in the research we grade.",
  },
  {
    term: "Upper limit",
    definition: "The most you should take in a day from all sources.",
  },
]

/**
 * Merges optional Sanity glossary terms onto the baseline Figma glossary list,
 * keeping alphabetical order while never dropping the core 12 terms.
 */
export function buildMergedGlossaryEntries(
  sanityTerms: SanityGlossaryTerm[]
): ScienceGlossaryEntry[] {
  const byTerm = new Map<string, ScienceGlossaryEntry>()

  for (const item of DEFAULT_GLOSSARY_ENTRIES) {
    byTerm.set(item.term.toLowerCase(), item)
  }

  for (const doc of sanityTerms) {
    const cleanTerm = doc.term?.trim()
    const cleanDef = doc.shortDefinition?.trim()
    if (!cleanTerm || !cleanDef) {
      continue
    }
    byTerm.set(cleanTerm.toLowerCase(), {
      term: cleanTerm,
      definition: cleanDef,
      slug: doc.slug,
    })
  }

  return Array.from(byTerm.values()).sort((a, b) =>
    a.term.localeCompare(b.term)
  )
}

/**
 * Science Hub client view matching Figma Desktop 1201, Tablet 641, and Mobile 360 designs.
 * Renders the 5 anchored science pillars: evidence grading, dose selection, batch testing,
 * health goals explained, and plain-language glossary.
 */
export function ScienceHubClient({
  sanityGlossaryTerms = [],
}: {
  sanityGlossaryTerms?: SanityGlossaryTerm[]
}) {
  const glossaryEntries = buildMergedGlossaryEntries(sanityGlossaryTerms)

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="flex flex-col gap-[56px] pb-[72px] pt-[121px] md:gap-[72px] md:pb-[96px] xl:gap-[96px] xl:pb-[120px] xl:pt-[140px]">
        {/* Hero Title & Section Index */}
        <header className="flex flex-col gap-[24px] px-[16px] md:gap-[32px] md:px-[32px] xl:flex-row xl:items-start xl:gap-[64px] xl:px-[60px]">
          <div className="flex flex-1 flex-col gap-[16px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              SCIENCE
            </p>
            <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
              The science behind Halden
            </h1>
            <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666] md:text-[20px] md:leading-[28px]">
              How we grade evidence, choose doses and test batches, in plain
              words.
            </p>
          </div>

          <nav
            aria-label="Science sections"
            className="w-full shrink-0 border-t border-black xl:w-[400px]"
          >
            {ANCHOR_INDEX_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="group flex items-center gap-[16px] border-b border-black py-[14px] transition-colors hover:bg-[#f5f5f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
              >
                <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                  {item.num}
                </span>
                <span className="flex-1 font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                  {item.label}
                </span>
                <span
                  aria-hidden="true"
                  className="font-manrope text-[14px] font-normal leading-[20px] text-black transition-transform group-hover:translate-y-[2px] md:text-[16px] md:leading-[24px]"
                >
                  ↓
                </span>
              </a>
            ))}
          </nav>
        </header>

        {/* 01 · How we grade evidence (Full-bleed dark band) */}
        <section
          id="how-we-grade"
          aria-labelledby="science-grade-heading"
          className="scroll-mt-[120px] bg-black px-[16px] py-[40px] md:px-[32px] md:py-[56px] xl:px-[60px] xl:py-[72px]"
        >
          <div className="flex flex-col gap-[24px] md:gap-[32px] xl:flex-row xl:items-start xl:gap-[64px]">
            <div className="flex flex-col items-start gap-[16px] xl:w-[420px] xl:shrink-0">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#d6d6d6] md:text-[16px] md:leading-[24px]">
                01
              </p>
              <h2
                id="science-grade-heading"
                className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-white md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]"
              >
                How we grade evidence
              </h2>
              <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#d6d6d6] md:text-[16px] md:leading-[24px]">
                For each ingredient and goal, we look at the human trials: how
                many there are, how large and long they ran, and whether they
                agree. Then we give one of three grades. A grade describes the
                research, not how well a product sells.
              </p>
              <Link
                href="/science/how-we-grade"
                className="inline-flex items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:bg-[#e5e5e5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
              >
                Full methodology
              </Link>
            </div>

            <div className="flex flex-1 flex-col border-t border-white">
              {EVIDENCE_GRADE_TIERS.map((tier) => (
                <div
                  key={tier.grade}
                  className="flex flex-wrap items-center gap-[16px] border-b border-[#666] py-[24px] md:flex-nowrap md:gap-[24px]"
                >
                  <span className="w-[36px] shrink-0 font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-white md:w-[48px] md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
                    {tier.grade}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
                    <p className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-white md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                      {tier.label}
                    </p>
                    <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#d6d6d6] md:text-[16px] md:leading-[24px]">
                      {tier.description}
                    </p>
                  </div>
                  <div
                    aria-hidden="true"
                    className="w-[80px] shrink-0 bg-[#666] md:w-[120px]"
                  >
                    <div className={`h-[6px] bg-white ${tier.barWidthClass}`} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 02 · How we choose doses & 03 · How we test batches */}
        <section
          aria-label="Dosing and batch testing standards"
          className="flex flex-col gap-[24px] px-[16px] md:px-[32px] xl:flex-row xl:items-stretch xl:px-[60px]"
        >
          {/* 02 · How we choose doses */}
          <article
            id="how-we-choose-doses"
            className="scroll-mt-[120px] flex flex-1 flex-col gap-[16px] border border-black p-[24px] md:p-[32px]"
          >
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              02
            </p>
            <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
              How we choose doses
            </h2>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
              We aim for the dose used in the research. When a format can’t hold
              it, like a gummy, we show the gap on the product page and point
              you to a full-dose option.
            </p>
            <div className="mt-auto flex flex-col gap-[8px] border-t border-[#d6d6d6] pt-[16px]">
              <Link
                href="/products/calm-night-gummies"
                className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] underline-offset-4 hover:text-black hover:underline md:text-[16px] md:leading-[24px]"
              >
                EXAMPLE · CALM NIGHT GUMMIES
              </Link>
              <div
                aria-label="Example dose comparison bar showing 100 mg delivered versus 200 to 400 mg studied"
                className="relative h-[10px] w-full overflow-hidden bg-[#f5f5f5]"
              >
                <div className="absolute left-[44%] top-0 h-[10px] w-[56%] bg-[#d6d6d6]" />
                <div className="absolute left-0 top-0 h-[10px] w-[22%] bg-black" />
              </div>
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                L-THEANINE 100 MG · STUDIED 200–400 MG · GAP SHOWN
              </p>
            </div>
          </article>

          {/* 03 · How we test batches */}
          <article
            id="how-we-test-batches"
            className="scroll-mt-[120px] flex flex-1 flex-col items-start gap-[16px] bg-[#99f5c8] p-[24px] md:p-[32px]"
          >
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              03
            </p>
            <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
              How we test batches
            </h2>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
              Every batch is tested by an independent lab for identity, potency
              against the label, heavy metals and microbes. Enter the code on
              your bottle to see its certificate.
            </p>
            <div className="flex flex-wrap gap-[8px]">
              {BATCH_TEST_PILLS.map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-[6px] bg-white px-[10px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]"
                >
                  <span
                    aria-hidden="true"
                    className="size-[8px] shrink-0 bg-[#00e676]"
                  />
                  {label}
                </span>
              ))}
            </div>
            <Link
              href="/batch"
              className="mt-auto inline-flex items-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              <span>Look up a batch</span>
              <img
                src="/images/icons/arrow-white.svg"
                alt=""
                aria-hidden="true"
                className="size-[18px]"
                loading="eager"
              />
            </Link>
          </article>
        </section>

        {/* 04 · Goals explained */}
        <section
          id="goals-explained"
          aria-labelledby="goals-explained-heading"
          className="scroll-mt-[120px] flex flex-col gap-[24px] px-[16px] md:gap-[32px] md:px-[32px] xl:px-[60px]"
        >
          <div className="flex flex-col gap-[8px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              04
            </p>
            <h2
              id="goals-explained-heading"
              className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]"
            >
              Goals explained
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-[24px] md:grid-cols-2">
            {HEALTH_GOALS.map((goal) => (
              <article
                key={goal.slug}
                className="flex flex-col gap-[10px] border-t-4 py-[20px]"
                style={{ borderTopColor: goal.colorHex }}
              >
                <h3 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                  {goal.label}
                </h3>
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                  {GOAL_SCIENCE_EXPLANATIONS[goal.slug] ?? goal.description}
                </p>
                <Link
                  href={`/goals/${encodeURIComponent(goal.slug)}`}
                  className="mt-auto inline-flex items-center font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:text-[16px] md:leading-[24px]"
                >
                  READ MORE →
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* 05 · Glossary */}
        <section
          id="glossary"
          aria-labelledby="glossary-heading"
          className="scroll-mt-[120px] flex flex-col gap-[24px] px-[16px] md:gap-[32px] md:px-[32px] xl:px-[60px]"
        >
          <div className="flex flex-col gap-[8px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              05
            </p>
            <h2
              id="glossary-heading"
              className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]"
            >
              Glossary
            </h2>
          </div>

          <dl className="grid grid-cols-1 gap-x-[32px] md:grid-cols-2 xl:grid-cols-3">
            {glossaryEntries.map((entry) => (
              <div
                key={entry.term}
                className="flex flex-col gap-[4px] border-t border-[#d6d6d6] py-[16px]"
              >
                <dt className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                  {entry.term}
                </dt>
                <dd className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                  {entry.definition}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  )
}
