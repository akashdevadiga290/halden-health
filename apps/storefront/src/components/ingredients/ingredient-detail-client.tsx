"use client"

import * as React from "react"
import Link from "next/link"
import { ProductCatalogCard } from "@/components/shop/product-catalog-card"
import { cn } from "@/lib/cn"
import type {
  IngredientDetailData,
  IngredientGradeValue,
  IngredientProductDose,
} from "@/lib/ingredients-catalog"

/**
 * Returns Figma-aligned pill background and text colors for an evidence grade badge.
 */
function getGradeBadgeClasses(grade: IngredientGradeValue): string {
  if (grade === "A") {
    return "bg-black text-white"
  }
  if (grade === "B") {
    return "bg-[#666] text-white"
  }
  return "bg-[#d6d6d6] text-black"
}

/**
 * Computes clinical study range, axis ticks, and scaled product pin percentages
 * for the ingredient Dose Ruler chart.
 */
function buildDoseRulerConfig(detail: IngredientDetailData): {
  headerText: string
  maxAxisValue: number
  rangeMin: number
  rangeMax: number
  unitLabel: string
  ticks: number[]
  pins: Array<{
    item: IngredientProductDose
    pct: number
    matchesResearch: boolean
  }>
} | null {
  const leadGrade = detail.gradesByGoal[0]
  const baseStudyDose =
    leadGrade?.typicalStudyDose ??
    detail.products.find((p) => p.studyDose !== null)?.studyDose ??
    null
  const unit =
    leadGrade?.typicalStudyUnit ??
    detail.products.find((p) => p.unit !== null)?.unit ??
    "mg"

  const numericProducts = detail.products.filter(
    (p) => typeof p.amountPerServing === "number" && p.amountPerServing > 0
  )

  if (!baseStudyDose || numericProducts.length === 0) {
    return null
  }

  const isMagnesium = detail.slug.startsWith("magnesium-glycinate")
  const rangeMin = baseStudyDose
  const rangeMax = isMagnesium ? 400 : Math.round(baseStudyDose * 1.5)
  const highestAmount = Math.max(
    rangeMax,
    ...numericProducts.map((p) => p.amountPerServing ?? 0)
  )
  const maxAxisValue = isMagnesium ? 600 : Math.ceil(highestAmount * 1.5)

  const stepCount = 6
  const stepSize = maxAxisValue / stepCount
  const ticks = Array.from({ length: stepCount + 1 }, (_, i) =>
    Number((i * stepSize).toFixed(2))
  )

  const pins = numericProducts
    .map((item) => {
      const amount = item.amountPerServing ?? 0
      const pct = Math.min(96, Math.max(4, (amount / maxAxisValue) * 100))
      const matchesResearch =
        item.studyDosePct !== null ? item.studyDosePct >= 100 : !item.isUnderDosed
      return { item, pct, matchesResearch }
    })
    .sort((a, b) => b.pct - a.pct)

  const unitUpper = unit.toUpperCase()
  const headerText = `TYPICAL STUDY DOSE: ${rangeMin}–${rangeMax} ${unitUpper} A DAY`

  return {
    headerText,
    maxAxisValue,
    rangeMin,
    rangeMax,
    unitLabel: unitUpper,
    ticks,
    pins,
  }
}

/**
 * Interactive Ingredient Detail monograph page matching Figma Desktop 1200, Tablet 641,
 * and Mobile 360 designs with live evidence grades, dose ruler, filterable studies,
 * safety cards, and linked products.
 */
export function IngredientDetailClient({
  detail,
}: {
  detail: IngredientDetailData
}) {
  const [studyGoalFilter, setStudyGoalFilter] = React.useState<string>("all")
  const [studyGradeFilter, setStudyGradeFilter] = React.useState<string | null>(
    null
  )

  const studyGoals = React.useMemo(() => {
    const seen = new Map<string, string>()
    for (const study of detail.studies) {
      seen.set(study.goal.slug, study.goal.name.toUpperCase())
    }
    return Array.from(seen.entries()).map(([slug, label]) => ({ slug, label }))
  }, [detail.studies])

  const studyGrades = React.useMemo(() => {
    const set = new Set<IngredientGradeValue>()
    for (const study of detail.studies) {
      if (study.grade !== "UNGRADED") {
        set.add(study.grade)
      }
    }
    return Array.from(set).sort()
  }, [detail.studies])

  const visibleStudies = React.useMemo(() => {
    return detail.studies.filter((study) => {
      if (studyGoalFilter !== "all" && study.goal.slug !== studyGoalFilter) {
        return false
      }
      if (studyGradeFilter && study.grade !== studyGradeFilter) {
        return false
      }
      return true
    })
  }, [detail.studies, studyGoalFilter, studyGradeFilter])

  const doseRuler = React.useMemo(() => buildDoseRulerConfig(detail), [detail])
  const leadGoalLightHex = detail.primaryGoal.lighterHex || "#b8d4ff"

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="flex flex-col gap-[56px] pb-[72px] pt-[121px] md:gap-[72px] md:pb-[96px] xl:gap-[88px] xl:pb-[120px] xl:pt-[140px]">
        {/* Hero & Forms/Origin Breakdown */}
        <section className="flex flex-col gap-[24px] px-[16px] md:gap-[32px] md:px-[32px] xl:flex-row xl:items-start xl:gap-[64px] xl:px-[60px]">
          <div className="flex flex-1 flex-col gap-[16px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              <Link
                href="/ingredients"
                className="transition-colors hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
              >
                INGREDIENTS
              </Link>
              <span> &nbsp;/&nbsp; </span>
              <span>
                {detail.categoryLabel.replace(/^INGREDIENTS\s*\/\s*/i, "")}
              </span>
            </p>

            <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
              {detail.name}
            </h1>

            {detail.description ? (
              <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666] md:text-[20px] md:leading-[28px]">
                {detail.description}
              </p>
            ) : null}

            {detail.gradesByGoal.length > 0 ? (
              <div className="flex flex-wrap gap-[8px] pt-[4px]">
                {detail.gradesByGoal.map((entry) => (
                  <Link
                    key={entry.id}
                    href={`/goals/${entry.goal.slug}`}
                    className="flex items-center gap-[6px] border border-[#d6d6d6] bg-white px-[10px] py-[6px] transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: entry.goal.colorHex }}
                      className="size-[8px] shrink-0"
                    />
                    <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                      {`${entry.goal.name.toUpperCase()} · ${entry.grade}`}
                    </span>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          <dl className="flex w-full shrink-0 flex-col border-t border-black xl:w-[480px]">
            <div className="flex flex-col gap-[4px] border-b border-[#d6d6d6] py-[14px]">
              <dt className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                FORMS
              </dt>
              <dd className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {detail.formsListText}
              </dd>
            </div>
            <div className="flex flex-col gap-[4px] border-b border-[#d6d6d6] py-[14px]">
              <dt className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                WHERE IT COMES FROM
              </dt>
              <dd className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {detail.source}
              </dd>
            </div>
            <div className="flex flex-col gap-[4px] border-b border-[#d6d6d6] py-[14px]">
              <dt className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                THE FORM WE USE
              </dt>
              <dd className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {detail.form}
              </dd>
            </div>
            <div className="flex flex-col gap-[4px] border-b border-[#d6d6d6] py-[14px]">
              <dt className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                WHY THIS FORM
              </dt>
              <dd className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {detail.whyForm ?? "Selected for reliable human absorption and stability."}
              </dd>
            </div>
          </dl>
        </section>

        {/* Evidence by goal */}
        {detail.gradesByGoal.length > 0 ? (
          <section className="flex flex-col gap-[32px] px-[16px] md:px-[32px] xl:px-[60px]">
            <div className="flex flex-col gap-[8px]">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                EVIDENCE
              </p>
              <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                Evidence by goal
              </h2>
            </div>

            <div className="flex flex-col">
              {/* Desktop & Tablet Header */}
              <div className="hidden gap-[24px] border-b border-black pb-[12px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666] md:flex">
                <span className="w-[150px] shrink-0 xl:w-[240px]">GOAL</span>
                <span className="w-[100px] shrink-0 xl:w-[120px]">GRADE</span>
                <span className="flex-1">WHAT STUDIES FOUND</span>
              </div>

              {detail.gradesByGoal.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-[8px] border-b border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]"
                >
                  <div className="flex items-center gap-[8px] md:w-[150px] md:shrink-0 xl:w-[240px]">
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: entry.goal.colorHex }}
                      className="size-[10px] shrink-0"
                    />
                    <Link
                      href={`/goals/${entry.goal.slug}`}
                      className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black hover:underline md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]"
                    >
                      {entry.goal.name}
                    </Link>
                  </div>

                  <div className="flex items-start md:w-[100px] md:shrink-0 xl:w-[120px]">
                    <span
                      className={cn(
                        "px-[8px] py-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]",
                        getGradeBadgeClasses(entry.grade)
                      )}
                    >
                      {`GRADE ${entry.grade}`}
                    </span>
                  </div>

                  <p className="flex-1 font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                    {entry.summary}
                  </p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Dose ruler */}
        {doseRuler ? (
          <section className="flex flex-col gap-[32px] bg-[#f5f5f5] px-[16px] py-[32px] md:px-[32px] md:py-[56px] xl:px-[60px]">
            <div className="flex flex-col gap-[8px]">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                {doseRuler.headerText}
              </p>
              <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                Dose
              </h2>
            </div>

            <div className="overflow-x-auto pb-[4px]">
              <div className="relative min-w-[328px] pt-[32px]">
                {/* Studied range highlight band */}
                <div
                  aria-hidden="true"
                  style={{
                    left: `${(doseRuler.rangeMin / doseRuler.maxAxisValue) * 100}%`,
                    width: `${Math.max(
                      12,
                      ((doseRuler.rangeMax - doseRuler.rangeMin) /
                        doseRuler.maxAxisValue) *
                        100
                    )}%`,
                    backgroundColor: leadGoalLightHex,
                  }}
                  className="absolute bottom-[36px] top-[24px]"
                />
                <span
                  style={{
                    left: `${(doseRuler.rangeMin / doseRuler.maxAxisValue) * 100}%`,
                  }}
                  className="absolute top-[2px] z-10 px-[8px] py-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:top-[30px] md:text-[14px]"
                >
                  STUDIED RANGE
                </span>

                {/* Stacked product marker rows */}
                <div className="relative z-20 flex flex-col gap-[10px] pb-[20px] pt-[28px]">
                  {doseRuler.pins.map((pin) => (
                    <div
                      key={pin.item.product.id}
                      className="relative h-[34px] w-full"
                    >
                      <div
                        style={{ left: `${pin.pct}%` }}
                        className="absolute bottom-[-20px] top-0 w-[2px] bg-black"
                      />
                      <Link
                        href={`/products/${pin.item.product.handle}`}
                        style={{
                          left: `min(${pin.pct}%, calc(100% - 220px))`,
                        }}
                        className={cn(
                          "absolute top-0 inline-flex items-center border border-black px-[8px] py-[4px] font-manrope text-[13px] font-normal leading-[20px] whitespace-nowrap transition-opacity hover:opacity-85 md:text-[15px] md:leading-[24px]",
                          pin.matchesResearch
                            ? "bg-black text-white"
                            : "bg-white text-black"
                        )}
                      >
                        {`${pin.item.product.title} · ${pin.item.amountPerServing} ${pin.item.unit ?? ""}`}
                      </Link>
                    </div>
                  ))}
                </div>

                {/* Ruler axis & tick marks */}
                <div className="relative h-[36px] border-t border-black">
                  {doseRuler.ticks.map((tick, index) => {
                    const pct = (tick / doseRuler.maxAxisValue) * 100
                    const isLast = index === doseRuler.ticks.length - 1
                    const hideIntermediateOnMobile =
                      index % 2 === 1 ? "hidden md:block" : "block"
                    return (
                      <div
                        key={tick}
                        style={{ left: `${pct}%` }}
                        className={cn("absolute top-0", hideIntermediateOnMobile)}
                      >
                        <div className="h-[8px] w-px bg-black" />
                        <span
                          className={cn(
                            "mt-[6px] block font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] whitespace-nowrap md:text-[14px]",
                            isLast ? "-translate-x-full" : "-translate-x-0"
                          )}
                        >
                          {`${tick} ${doseRuler.unitLabel}`}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Dose legend */}
            <div className="flex flex-wrap gap-[16px] md:gap-[24px]">
              <div className="flex items-center gap-[8px]">
                <span
                  aria-hidden="true"
                  className="size-[12px] shrink-0 border border-black bg-black"
                />
                <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                  MATCHES THE RESEARCH
                </span>
              </div>
              <div className="flex items-center gap-[8px]">
                <span
                  aria-hidden="true"
                  className="size-[12px] shrink-0 border border-black bg-white"
                />
                <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                  BELOW THE STUDIED DOSE
                </span>
              </div>
            </div>
          </section>
        ) : null}

        {/* Studies section */}
        {detail.studies.length > 0 ? (
          <section className="flex flex-col gap-[32px] px-[16px] md:px-[32px] xl:px-[60px]">
            <div className="flex flex-col gap-[16px] xl:flex-row xl:items-end xl:justify-between">
              <div className="flex flex-col gap-[8px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                  DEMO DATA
                </p>
                <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                  Studies
                </h2>
              </div>

              <div className="flex flex-wrap items-start gap-[8px]">
                <button
                  type="button"
                  onClick={() => {
                    setStudyGoalFilter("all")
                    setStudyGradeFilter(null)
                  }}
                  className={cn(
                    "border border-black px-[10px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] transition-colors md:text-[16px] md:leading-[24px]",
                    studyGoalFilter === "all" && !studyGradeFilter
                      ? "bg-black text-white"
                      : "bg-white text-black hover:bg-[#f5f5f5]"
                  )}
                >
                  ALL GOALS
                </button>

                {studyGoals.map((g) => (
                  <button
                    key={g.slug}
                    type="button"
                    onClick={() =>
                      setStudyGoalFilter((prev) =>
                        prev === g.slug ? "all" : g.slug
                      )
                    }
                    className={cn(
                      "border border-black px-[10px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] transition-colors md:text-[16px] md:leading-[24px]",
                      studyGoalFilter === g.slug
                        ? "bg-black text-white"
                        : "bg-white text-black hover:bg-[#f5f5f5]"
                    )}
                  >
                    {g.label}
                  </button>
                ))}

                {studyGrades.map((grade) => (
                  <button
                    key={grade}
                    type="button"
                    onClick={() =>
                      setStudyGradeFilter((prev) =>
                        prev === grade ? null : grade
                      )
                    }
                    className={cn(
                      "border border-black px-[10px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] transition-colors md:text-[16px] md:leading-[24px]",
                      studyGradeFilter === grade
                        ? "bg-black text-white"
                        : "bg-white text-black hover:bg-[#f5f5f5]"
                    )}
                  >
                    {`GRADE ${grade}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col border-t border-black">
              {visibleStudies.map((study) => {
                const sampleText =
                  study.weeks === 0
                    ? `${study.participants} trials · —`
                    : `${study.participants} people · ${study.weeks} weeks`
                return (
                  <article
                    key={study.id}
                    className="flex flex-col gap-[6px] border-b border-[#d6d6d6] py-[16px] md:flex-row md:items-center md:gap-[24px]"
                  >
                    <div className="flex flex-wrap items-center gap-x-[12px] gap-y-[4px] md:contents">
                      <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:w-[80px] md:shrink-0 md:text-[16px] md:leading-[24px]">
                        {study.goal.name.toUpperCase()}
                      </span>
                      <span className="font-manrope text-[14px] font-bold leading-[20px] text-black md:w-[220px] md:shrink-0 md:text-[16px] md:leading-[24px] xl:w-[260px]">
                        {study.title}
                      </span>
                      <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:w-[180px] md:shrink-0 md:text-[16px] md:leading-[24px] xl:w-[200px]">
                        {sampleText}
                      </span>
                    </div>
                    <p className="flex-1 font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      {study.outcome}
                    </p>
                  </article>
                )
              })}
            </div>
          </section>
        ) : null}

        {/* Safety Cards */}
        <section className="grid grid-cols-1 gap-[16px] px-[16px] md:px-[32px] xl:grid-cols-3 xl:gap-[24px] xl:px-[60px]">
          <div className="flex flex-col gap-[12px] bg-[#fff599] p-[28px] text-black">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]">
              SAFETY · UPPER LIMIT
            </p>
            <p className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
              {detail.safety.upperLimit ??
                "Follow standard daily serving guidelines unless advised by a doctor."}
            </p>
          </div>

          <div className="flex flex-col gap-[12px] border border-black bg-white p-[28px] text-black">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]">
              INTERACTIONS
            </p>
            <p className="font-manrope text-[14px] font-normal leading-[20px] md:text-[16px] md:leading-[24px]">
              {detail.interactionsText}
            </p>
            <Link
              href="/tools/interactions"
              className="mt-auto pt-[8px] font-geistMono text-[12px] uppercase leading-[16px] text-black underline underline-offset-4 md:text-[14px]"
            >
              CHECK INTERACTIONS →
            </Link>
          </div>

          <div className="flex flex-col gap-[12px] border border-black bg-white p-[28px] text-black">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]">
              WHO SHOULD AVOID IT
            </p>
            <p className="font-manrope text-[14px] font-normal leading-[20px] md:text-[16px] md:leading-[24px]">
              {detail.whoShouldAvoidText}
            </p>
          </div>
        </section>

        {/* Linked Products */}
        {detail.products.length > 0 ? (
          <section className="flex flex-col gap-[32px] px-[16px] md:px-[32px] xl:px-[60px]">
            <div className="flex flex-col items-center gap-[8px] text-center">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                {`${detail.products.length} ${
                  detail.products.length === 1 ? "PRODUCT" : "PRODUCTS"
                }`}
              </p>
              <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                {`Products with ${detail.name.toLowerCase()}`}
              </h2>
            </div>

            <div className="grid grid-cols-2 justify-center gap-x-[12px] gap-y-[24px] md:grid-cols-3 md:gap-[24px] xl:flex xl:flex-wrap xl:justify-center">
              {detail.products.map((entry) => (
                <ProductCatalogCard
                  key={entry.product.id}
                  product={entry.product}
                  className="xl:w-[272px]"
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
