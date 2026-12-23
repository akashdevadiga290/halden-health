"use client"

import * as React from "react"
import Link from "next/link"
import { cn } from "@/lib/cn"
import {
  checkCatalogSafety,
  CONDITION_OPTIONS,
  groupFlagsByProduct,
  MEDICATION_OPTIONS,
  runOfflineSafetyCheck,
  type FlaggedProductSummary,
  type SafetyBadgeLabel,
  type SafetyCheckResult,
  type SafetyOptionItem,
} from "@/lib/safety-checker"
import type { ShopProductItem } from "@/lib/shop-catalog"

const BADGE_SURFACE_BY_LABEL: Record<SafetyBadgeLabel, string> = {
  AVOID: "bg-[#ffbab5]",
  CAUTION: "bg-[#ffd599]",
  TIMING: "bg-[#fff599]",
}

/**
 * Finds option items matching a search query by label or known clinical aliases.
 */
function filterTriggerOptions(
  options: SafetyOptionItem[],
  selectedCodes: string[],
  query: string
): SafetyOptionItem[] {
  const normalized = query.trim().toLowerCase()
  const selectedSet = new Set(selectedCodes)
  return options.filter((opt) => {
    if (selectedSet.has(opt.code)) {
      return false
    }
    if (!normalized) {
      return true
    }
    return (
      opt.label.toLowerCase().includes(normalized) ||
      opt.code.replace(/_/g, " ").includes(normalized) ||
      opt.aliases.some((alias) => alias.includes(normalized))
    )
  })
}

/**
 * Searchable multi-select tag field with quick-pick pills matching Figma Checker inputs.
 */
function TriggerSelectorField({
  label,
  placeholder,
  emptyLabel,
  options,
  selectedCodes,
  emphasizeBorder = false,
  onAddCode,
  onRemoveCode,
}: {
  label: string
  placeholder: string
  emptyLabel: string
  options: SafetyOptionItem[]
  selectedCodes: string[]
  emphasizeBorder?: boolean
  onAddCode: (code: string) => void
  onRemoveCode: (code: string) => void
}) {
  const [query, setQuery] = React.useState("")
  const [isOpen, setIsOpen] = React.useState(false)
  const fieldId = React.useId()

  const optionByCode = React.useMemo(
    () => new Map(options.map((item) => [item.code, item])),
    [options]
  )
  const suggestions = React.useMemo(
    () => filterTriggerOptions(options, selectedCodes, query),
    [options, selectedCodes, query]
  )

  /**
   * Adds the chosen option code, resets search text, and keeps focus smooth.
   */
  const handleSelectOption = (code: string) => {
    onAddCode(code)
    setQuery("")
    setIsOpen(false)
  }

  /**
   * Submits the first matching suggestion when pressing Enter in the search input.
   */
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && suggestions.length > 0) {
      event.preventDefault()
      handleSelectOption(suggestions[0].code)
    } else if (event.key === "Escape") {
      setIsOpen(false)
    }
  }

  return (
    <div className="relative flex w-full flex-col gap-[8px]">
      <label
        htmlFor={fieldId}
        className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={fieldId}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setIsOpen(true)
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full border border-[#d6d6d6] bg-white px-[14px] py-[10px] font-manrope text-[14px] font-normal leading-[20px] text-black placeholder:text-[#666] focus:border-black focus:outline-none md:text-[16px] md:leading-[24px]"
        />

        {isOpen && suggestions.length > 0 ? (
          <div
            role="listbox"
            aria-label={`${label} suggestions`}
            className="absolute left-0 right-0 top-full z-20 mt-[4px] max-h-[220px] overflow-y-auto border border-black bg-white shadow-sm"
          >
            {suggestions.map((opt) => (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => {
                  e.preventDefault()
                  handleSelectOption(opt.code)
                }}
                className="flex w-full items-center justify-between border-b border-[#efefef] px-[14px] py-[10px] text-left font-manrope text-[14px] font-normal text-black transition-colors last:border-b-0 hover:bg-[#f5f5f5]"
              >
                <span>{opt.label}</span>
                <span className="font-geistMono text-[11px] uppercase text-[#666]">
                  + ADD
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Quick-pick unselected chips for one-tap mobile/desktop selection */}
      {suggestions.length > 0 ? (
        <div className="flex flex-wrap gap-[6px]">
          {suggestions.slice(0, 4).map((opt) => (
            <button
              key={`quick-${opt.code}`}
              type="button"
              onClick={() => handleSelectOption(opt.code)}
              className="border border-[#e5e5e5] bg-[#f8f8f8] px-[8px] py-[4px] font-geistMono text-[11px] uppercase leading-[16px] text-[#444] transition-colors hover:border-black hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              {`+ ${opt.label}`}
            </button>
          ))}
        </div>
      ) : null}

      {/* Selected Chips Box */}
      <div
        className={cn(
          "flex min-h-[56px] w-full flex-wrap items-center gap-[8px] px-[16px] py-[14px]",
          emphasizeBorder ? "border-2 border-black" : "border border-[#666]"
        )}
      >
        {selectedCodes.length === 0 ? (
          <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666]">
            {emptyLabel}
          </p>
        ) : (
          selectedCodes.map((code) => {
            const option = optionByCode.get(code)
            const displayLabel = option?.label ?? code.replace(/_/g, " ")
            return (
              <button
                key={code}
                type="button"
                onClick={() => onRemoveCode(code)}
                aria-label={`Remove ${displayLabel}`}
                className="inline-flex items-center gap-[6px] border border-[#d6d6d6] bg-white px-[10px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:text-[16px] md:leading-[24px]"
              >
                <span>{displayLabel}</span>
                <span aria-hidden="true">×</span>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

/**
 * Displays a single flagged supplement row with packshot, title, interaction explanation,
 * clinical guidance, and severity badge (`AVOID`, `CAUTION`, `TIMING`).
 */
function FlaggedProductRow({ item }: { item: FlaggedProductSummary }) {
  return (
    <article className="flex items-start gap-[14px] border-b border-[#d6d6d6] py-[20px] md:items-center md:gap-[20px]">
      <Link
        href={`/products/${encodeURIComponent(item.product.handle)}`}
        className="relative size-[56px] shrink-0 overflow-hidden bg-[#f5f5f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:size-[72px]"
      >
        <img
          src={item.product.thumbnail}
          alt={item.product.title}
          className="size-full object-cover"
          loading="eager"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
        <Link
          href={`/products/${encodeURIComponent(item.product.handle)}`}
          className="w-fit font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]"
        >
          {item.product.title}
        </Link>
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
          {item.summaryText}
        </p>
        {item.guidanceText ? (
          <p className="font-manrope text-[12px] font-normal leading-[18px] text-[#444] md:text-[14px] md:leading-[20px]">
            {item.guidanceText}
          </p>
        ) : null}
      </div>

      <span
        className={cn(
          "shrink-0 px-[8px] py-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]",
          BADGE_SURFACE_BY_LABEL[item.badgeLabel]
        )}
      >
        {item.badgeLabel}
      </span>
    </article>
  )
}

/**
 * Interactive Supplement Interaction Checker mapped to `/interactions`, matching Figma
 * Desktop 1200, Tablet 641, and Mobile 360 designs and wired live to `POST /store/safety/check`.
 */
export function InteractionCheckerClient({
  catalog,
  initialProductHandle = null,
}: {
  catalog: ShopProductItem[]
  initialProductHandle?: string | null
}) {
  const [selectedMedications, setSelectedMedications] = React.useState<string[]>([])
  const [selectedConditions, setSelectedConditions] = React.useState<string[]>([])
  const [focusedHandle, setFocusedHandle] = React.useState<string | null>(
    initialProductHandle
  )
  const [isChecking, setIsChecking] = React.useState(false)
  const [safetyResult, setSafetyResult] = React.useState<SafetyCheckResult>(
    () => runOfflineSafetyCheck(catalog, [], [])
  )

  const requestSeqRef = React.useRef(0)

  /**
   * Evaluates the full 40-product catalog against the chosen medications and conditions
   * via `POST /store/safety/check` with seamless offline rule fallback.
   */
  const runEvaluation = React.useCallback(
    async (meds: string[], conds: string[]) => {
      const seq = ++requestSeqRef.current
      setIsChecking(true)
      try {
        const result = await checkCatalogSafety(catalog, meds, conds)
        if (seq === requestSeqRef.current) {
          setSafetyResult(result)
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsChecking(false)
        }
      }
    },
    [catalog]
  )

  /**
   * Adds a medication trigger code and immediately refreshes flagged products.
   */
  const handleAddMedication = (code: string) => {
    if (selectedMedications.includes(code)) {
      return
    }
    const next = [...selectedMedications, code]
    setSelectedMedications(next)
    void runEvaluation(next, selectedConditions)
  }

  /**
   * Removes a medication trigger code and immediately refreshes flagged products.
   */
  const handleRemoveMedication = (code: string) => {
    const next = selectedMedications.filter((item) => item !== code)
    setSelectedMedications(next)
    void runEvaluation(next, selectedConditions)
  }

  /**
   * Adds a condition, life-stage, diet, or allergy trigger and immediately refreshes results.
   */
  const handleAddCondition = (code: string) => {
    if (selectedConditions.includes(code)) {
      return
    }
    const next = [...selectedConditions, code]
    setSelectedConditions(next)
    void runEvaluation(selectedMedications, next)
  }

  /**
   * Removes a condition trigger and immediately refreshes results.
   */
  const handleRemoveCondition = (code: string) => {
    const next = selectedConditions.filter((item) => item !== code)
    setSelectedConditions(next)
    void runEvaluation(selectedMedications, next)
  }

  const flaggedProducts = React.useMemo(
    () => groupFlagsByProduct(safetyResult, catalog),
    [safetyResult, catalog]
  )

  const focusedProduct = React.useMemo(
    () =>
      focusedHandle
        ? catalog.find((item) => item.handle === focusedHandle) ?? null
        : null,
    [catalog, focusedHandle]
  )

  const focusedFlagSummary = React.useMemo(
    () =>
      focusedProduct
        ? flaggedProducts.find(
            (entry) => entry.product.handle === focusedProduct.handle
          ) ?? null
        : null,
    [flaggedProducts, focusedProduct]
  )

  const triggerCount = selectedMedications.length + selectedConditions.length
  const unflaggedCount = Math.max(0, catalog.length - flaggedProducts.length)

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="flex flex-col gap-[32px] pb-[72px] pt-[121px] md:gap-[40px] md:pb-[96px] xl:gap-[48px] xl:pb-[120px] xl:pt-[140px]">
        {/* Header */}
        <header className="flex flex-col gap-[12px] px-[16px] md:px-[32px] xl:px-[60px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
            TOOLS
          </p>
          <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
            Interaction checker
          </h1>
          <p className="max-w-[640px] font-manrope text-[16px] font-normal leading-[24px] text-[#666] md:text-[20px] md:leading-[28px]">
            Pick your medications and conditions to see which products may not
            suit you, and why.
          </p>
        </header>

        {/* Two-column Checker */}
        <section
          aria-label="Medication and condition interaction checker"
          className="flex flex-col gap-[32px] px-[16px] md:gap-[40px] md:px-[32px] xl:flex-row xl:items-start xl:gap-[48px] xl:px-[60px]"
        >
          {/* Left Column: Inputs, Submit Button, Disclaimer */}
          <div className="flex w-full shrink-0 flex-col gap-[24px] xl:w-[440px]">
            <TriggerSelectorField
              label="MEDICATIONS"
              placeholder="Add a medication"
              emptyLabel="No medications selected yet."
              options={MEDICATION_OPTIONS}
              selectedCodes={selectedMedications}
              emphasizeBorder
              onAddCode={handleAddMedication}
              onRemoveCode={handleRemoveMedication}
            />

            <TriggerSelectorField
              label="CONDITIONS"
              placeholder="Add a condition"
              emptyLabel="No conditions, sensitivities, or diet restrictions selected."
              options={CONDITION_OPTIONS}
              selectedCodes={selectedConditions}
              onAddCode={handleAddCondition}
              onRemoveCode={handleRemoveCondition}
            />

            <button
              type="button"
              disabled={isChecking}
              onClick={() =>
                void runEvaluation(selectedMedications, selectedConditions)
              }
              className="inline-flex w-full items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus disabled:opacity-60"
            >
              <span>{isChecking ? "Checking..." : "Check products"}</span>
              <img
                src="/images/icons/arrow-white.svg"
                alt=""
                aria-hidden="true"
                className="size-[18px]"
                loading="eager"
              />
            </button>

            <div className="bg-[#f5f5f5] p-[16px]">
              <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                This checker covers common interactions only. Ask your doctor or
                pharmacist if you’re unsure.
              </p>
            </div>
          </div>

          {/* Right Column: Live Flagged Product Summary & Results */}
          <div className="flex min-w-0 flex-1 flex-col">
            {focusedProduct ? (
              <div className="mb-[20px] flex flex-wrap items-center justify-between gap-[12px] border border-black bg-[#f8f8f8] px-[16px] py-[12px]">
                <div className="flex flex-col gap-[2px]">
                  <p className="font-geistMono text-[12px] uppercase text-[#666]">
                    CHECKED PRODUCT FROM STORE
                  </p>
                  <p className="font-manrope text-[16px] font-semibold text-black">
                    {focusedProduct.title}
                    {triggerCount === 0
                      ? " — select medications or conditions on the left to check"
                      : focusedFlagSummary
                        ? ` — ${focusedFlagSummary.badgeLabel}`
                        : " — Not flagged for your current choices"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFocusedHandle(null)}
                  className="font-geistMono text-[12px] uppercase text-black underline underline-offset-4"
                >
                  Clear focus
                </button>
              </div>
            ) : null}

            <div className="flex flex-col gap-[4px] border-b border-black pb-[16px] md:flex-row md:items-center md:justify-between md:gap-[12px]">
              <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                {triggerCount === 0
                  ? "No triggers selected"
                  : `${flaggedProducts.length} ${flaggedProducts.length === 1 ? "product" : "products"} flagged`}
              </h2>
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                {triggerCount === 0
                  ? "PICK MEDICATIONS OR CONDITIONS"
                  : `FOR ${selectedMedications.length} ${selectedMedications.length === 1 ? "MEDICATION" : "MEDICATIONS"}, ${selectedConditions.length} ${selectedConditions.length === 1 ? "CONDITION" : "CONDITIONS"}`}
              </p>
            </div>

            {safetyResult.blocked_reason ? (
              <div className="mt-[16px] border-l-4 border-[#ff5247] bg-[#ffbab5]/40 p-[16px]">
                <p className="font-manrope text-[14px] font-semibold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                  {safetyResult.blocked_reason}
                </p>
              </div>
            ) : null}

            {safetyResult.pregnancy_notice ? (
              <div className="mt-[16px] border-l-4 border-[#ffb800] bg-[#fff599]/50 p-[16px]">
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                  {safetyResult.pregnancy_notice}
                </p>
              </div>
            ) : null}

            {flaggedProducts.length > 0 ? (
              <div className="flex flex-col">
                {flaggedProducts.map((entry) => (
                  <FlaggedProductRow key={entry.product.id} item={entry} />
                ))}
              </div>
            ) : null}

            <div className="flex items-center gap-[10px] pt-[20px]">
              <span
                aria-hidden="true"
                className="size-[10px] shrink-0 bg-[#00e676]"
              />
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                {triggerCount === 0
                  ? `${catalog.length} HALDEN PRODUCTS AVAILABLE TO CHECK`
                  : `${unflaggedCount} OTHER ${unflaggedCount === 1 ? "PRODUCT" : "PRODUCTS"} NOT FLAGGED FOR YOUR CHOICES`}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
