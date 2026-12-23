"use client"

import * as React from "react"
import Link from "next/link"
import { cn } from "@/lib/cn"
import {
  ALPHABET_LETTERS,
  filterIngredientsCatalog,
  getIngredientCardSummary,
  INGREDIENT_GOAL_FILTERS,
  INGREDIENT_GRADE_FILTERS,
  type IngredientGoalFilterSlug,
  type IngredientListItem,
} from "@/lib/ingredients-catalog"
import type { ShopGrade } from "@/lib/shop-catalog"

/**
 * Interactive A-Z Ingredients Collection explorer matching Figma Desktop 1200,
 * Tablet 641, and Mobile 360 designs with live Goal and Evidence Grade filters.
 */
export function IngredientsCollectionClient({
  ingredients,
  initialGoal = "all",
  initialGrade = null,
}: {
  ingredients: IngredientListItem[]
  initialGoal?: IngredientGoalFilterSlug
  initialGrade?: ShopGrade | null
}) {
  const [goalFilter, setGoalFilter] =
    React.useState<IngredientGoalFilterSlug>(initialGoal)
  const [gradeFilter, setGradeFilter] = React.useState<ShopGrade | null>(
    initialGrade
  )

  const filteredIngredients = React.useMemo(
    () => filterIngredientsCatalog(ingredients, goalFilter, gradeFilter),
    [ingredients, goalFilter, gradeFilter]
  )

  const groupedByLetter = React.useMemo(() => {
    const groups = new Map<string, IngredientListItem[]>()
    for (const item of filteredIngredients) {
      const firstChar = item.name.trim().charAt(0).toUpperCase()
      const letterKey = /[A-Z]/.test(firstChar) ? firstChar : "0"
      const bucket = groups.get(letterKey) ?? []
      bucket.push(item)
      groups.set(letterKey, bucket)
    }
    return groups
  }, [filteredIngredients])

  const orderedLetters = React.useMemo(() => {
    const letters: string[] = []
    if (groupedByLetter.has("0")) {
      letters.push("0")
    }
    for (const letter of ALPHABET_LETTERS) {
      if (groupedByLetter.has(letter)) {
        letters.push(letter)
      }
    }
    return letters
  }, [groupedByLetter])

  /**
   * Toggles a Goal filter chip and smoothly resets back to ALL if clicked again.
   */
  const handleSelectGoal = (nextGoal: IngredientGoalFilterSlug) => {
    setGoalFilter((prev) => (prev === nextGoal && nextGoal !== "all" ? "all" : nextGoal))
  }

  /**
   * Toggles an Evidence Grade filter chip (A, B, or C).
   */
  const handleToggleGrade = (nextGrade: ShopGrade) => {
    setGradeFilter((prev) => (prev === nextGrade ? null : nextGrade))
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="flex flex-col gap-[32px] pb-[72px] pt-[121px] md:gap-[40px] md:pb-[96px] xl:gap-[48px] xl:pb-[120px] xl:pt-[140px]">
        {/* Header section */}
        <header className="flex flex-col gap-[12px] px-[16px] md:px-[32px] xl:px-[60px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
            SCIENCE &nbsp;/&nbsp; INGREDIENTS
          </p>
          <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
            Ingredients A–Z
          </h1>
          <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666] md:text-[20px] md:leading-[28px]">
            Every ingredient we use, with its grade for each goal.
          </p>
        </header>

        {/* Goal & Grade filter bar */}
        <section
          aria-label="Filter ingredients by health goal and evidence grade"
          className="flex flex-col gap-[12px] px-[16px] md:px-[32px] xl:flex-row xl:items-center xl:justify-between xl:px-[60px]"
        >
          <div className="flex flex-wrap items-center gap-[8px]">
            <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              GOAL
            </span>
            {INGREDIENT_GOAL_FILTERS.map((goalItem) => {
              const isActive = goalFilter === goalItem.slug
              return (
                <button
                  key={goalItem.slug}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleSelectGoal(goalItem.slug)}
                  className={cn(
                    "border px-[10px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:text-[16px] md:leading-[24px]",
                    isActive
                      ? "border-black bg-black text-white"
                      : "border-[#d6d6d6] bg-white text-black hover:border-black"
                  )}
                >
                  {goalItem.label}
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-[8px]">
            <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              GRADE
            </span>
            {INGREDIENT_GRADE_FILTERS.map((gradeItem) => {
              const isActive = gradeFilter === gradeItem
              return (
                <button
                  key={gradeItem}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleToggleGrade(gradeItem)}
                  className={cn(
                    "border px-[10px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:text-[16px] md:leading-[24px]",
                    isActive
                      ? "border-black bg-black text-white"
                      : "border-[#d6d6d6] bg-white text-black hover:border-black"
                  )}
                >
                  {gradeItem}
                </button>
              )
            })}
          </div>
        </section>

        {/* Alphabet jump navigation */}
        <nav
          aria-label="Alphabet index"
          className="flex flex-wrap items-center justify-between gap-x-[8px] gap-y-[6px] px-[16px] font-geistMono text-[14px] font-medium uppercase leading-[20px] md:px-[32px] md:text-[16px] md:leading-[24px] xl:px-[60px]"
        >
          {ALPHABET_LETTERS.map((letter) => {
            const hasEntries = groupedByLetter.has(letter)
            if (!hasEntries) {
              return (
                <span
                  key={letter}
                  aria-disabled="true"
                  className="select-none text-[#d6d6d6]"
                >
                  {letter}
                </span>
              )
            }
            return (
              <a
                key={letter}
                href={`#letter-${letter}`}
                className="text-black transition-opacity hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
              >
                {letter}
              </a>
            )
          })}
        </nav>

        {/* Grouped A-Z ingredient cards */}
        <section
          aria-label="Ingredients directory"
          className="flex flex-col px-[16px] md:px-[32px] xl:px-[60px]"
        >
          {orderedLetters.length === 0 ? (
            <div className="border-t border-black py-[40px]">
              <p className="font-manrope text-[16px] font-semibold text-black">
                No ingredients match this filter combination.
              </p>
              <button
                type="button"
                onClick={() => {
                  setGoalFilter("all")
                  setGradeFilter(null)
                }}
                className="mt-[12px] border border-black bg-white px-[14px] py-[8px] font-geistMono text-[12px] uppercase text-black hover:bg-black hover:text-white"
              >
                RESET FILTERS
              </button>
            </div>
          ) : (
            orderedLetters.map((letter) => {
              const items = groupedByLetter.get(letter) ?? []
              return (
                <div
                  key={letter}
                  id={`letter-${letter === "0" ? "num" : letter}`}
                  className="flex flex-col gap-[16px] border-t border-black py-[24px] md:flex-row md:items-start md:gap-[24px]"
                >
                  <h2 className="shrink-0 font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:w-[80px] md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                    {letter === "0" ? "#" : letter}
                  </h2>

                  <div className="grid flex-1 grid-cols-1 gap-[12px] sm:grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(216px,232px))] md:gap-[16px]">
                    {items.map((ingredient) => {
                      const summary = getIngredientCardSummary(
                        ingredient,
                        goalFilter
                      )
                      return (
                        <Link
                          key={ingredient.id}
                          href={`/ingredients/${ingredient.slug}`}
                          className="group flex flex-col gap-[10px] border border-[#d6d6d6] bg-white p-[16px] transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                        >
                          <div className="flex items-start justify-between gap-[8px] text-black">
                            <span className="font-manrope text-[16px] font-bold leading-[24px] text-black">
                              {ingredient.name}
                            </span>
                            <span
                              aria-hidden="true"
                              className="shrink-0 font-manrope text-[16px] font-normal leading-[24px] transition-transform group-hover:translate-x-[2px]"
                            >
                              →
                            </span>
                          </div>
                          <div className="flex items-center gap-[6px]">
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: summary.colorHex }}
                              className="size-[8px] shrink-0"
                            />
                            <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[14px] md:leading-[20px]">
                              {`${summary.gradeLabel} · ${summary.goalLabel}`}
                            </span>
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              )
            })
          )}
        </section>
      </div>
    </div>
  )
}
