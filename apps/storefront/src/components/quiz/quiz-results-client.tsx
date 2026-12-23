"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useCart, type RegimenPlanBilling } from "@/components/cart/cart-provider"
import { cn } from "@/lib/cn"
import {
  calculateRegimenPricing,
  emailMyQuizPlan,
  fetchQuizRegimenByResponseId,
  formatScheduleLineCopy,
  getOrCreateAnonymousQuizId,
  patchQuizRegimen,
  saveQuizRegimenToAccount,
  type QuizRegimenModel,
} from "@/lib/quiz-client"
import { buildFallbackShopCatalog } from "@/lib/shop-catalog"

/**
 * Interactive Quiz Results page matching Figma Desktop 1200, Tablet 641, and Mobile 360
 * specs: summary banner, product explanations, daily schedule, safety removals,
 * selectable subscription/3-month prepaid/one-time pricing, edit mode, email/save actions,
 * and Add Plan to Cart integration with CartProvider.
 */
export function QuizResultsClient({
  responseId,
  resumeToken,
}: {
  responseId: string
  resumeToken?: string | null
}) {
  const { addRegimenPlan } = useCart()
  const [regimen, setRegimen] = React.useState<QuizRegimenModel | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [billingPlan, setBillingPlan] =
    React.useState<RegimenPlanBilling>("monthly")
  const [isEditing, setIsEditing] = React.useState(false)
  const [isEmailFormOpen, setEmailFormOpen] = React.useState(false)
  const [emailInput, setEmailInput] = React.useState("")
  const [actionStatus, setActionStatus] = React.useState<string | null>(null)

  React.useEffect(() => {
    let active = true
    async function load() {
      setIsLoading(true)
      const data = await fetchQuizRegimenByResponseId(responseId, {
        resumeToken: resumeToken ?? null,
      })
      if (active) {
        setRegimen(data)
        setIsLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [responseId, resumeToken])

  const pricing = React.useMemo(
    () => calculateRegimenPricing(regimen?.items ?? []),
    [regimen?.items]
  )

  const morningItems = React.useMemo(
    () =>
      (regimen?.items ?? []).filter(
        (item) => item.dailyTiming !== "evening"
      ),
    [regimen?.items]
  )

  const eveningItems = React.useMemo(
    () =>
      (regimen?.items ?? []).filter(
        (item) => item.dailyTiming === "evening"
      ),
    [regimen?.items]
  )

  const candidateAddOns = React.useMemo(() => {
    if (!regimen) {
      return []
    }
    const existingHandles = new Set(regimen.items.map((item) => item.handle))
    const excludedHandles = new Set(
      regimen.removedForSafety.map((item) => item.handle)
    )
    return buildFallbackShopCatalog()
      .filter(
        (p) => !existingHandles.has(p.handle) && !excludedHandles.has(p.handle)
      )
      .slice(0, 4)
  }, [regimen])

  /**
   * Formats the active CTA price tag according to the selected payment plan.
   */
  const selectedPlanCtaLabel = React.useMemo(() => {
    if (billingPlan === "monthly") {
      return `$${pricing.monthlySubscriptionTotal.toFixed(2)}/mo`
    }
    if (billingPlan === "prepaid_3m") {
      return `$${pricing.prepaidThreeMonthTotal.toFixed(2)}`
    }
    return `$${pricing.oneTimeTotal.toFixed(2)}`
  }, [billingPlan, pricing])

  /**
   * Adds every active regimen formula to the Cart and opens the Side Cart drawer.
   */
  const handleAddPlanToCart = async () => {
    if (!regimen || regimen.items.length === 0) {
      return
    }
    await addRegimenPlan({
      responseId: regimen.responseId,
      regimenId: regimen.regimenId,
      billingPlan,
      anonymousId: getOrCreateAnonymousQuizId(),
      resumeToken: resumeToken ?? null,
      items: regimen.items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId,
        sku: item.sku,
        handle: item.handle,
        title: item.title,
        subtitle: `${item.format} · Grade ${item.leadGrade}`,
        goal: item.goalSlug,
        thumbnail: item.thumbnail,
        unitPriceUsd: item.usdOneTime,
        quantity: item.quantity,
        timing: item.dailyTiming === "evening" ? "evening" : "morning",
      })),
    })
  }

  /**
   * Removes an item from the active regimen while updating pricing and daily timing live.
   */
  const handleRemoveRegimenItem = async (sku: string) => {
    if (!regimen) {
      return
    }
    const updated = await patchQuizRegimen(regimen, { removeSkus: [sku] })
    setRegimen(updated)
    setActionStatus("Updated your plan.")
  }

  /**
   * Adds a safe product candidate into the active regimen and closes any stale warning messages.
   */
  const handleAddRegimenItem = async (handle: string) => {
    if (!regimen) {
      return
    }
    const updated = await patchQuizRegimen(regimen, { addHandles: [handle] })
    setRegimen(updated)
    setActionStatus("Added product to your plan.")
  }

  /**
   * Persists the regimen to the authenticated customer account or displays sign-in feedback.
   */
  const handleSavePlan = async () => {
    if (!regimen) {
      return
    }
    const res = await saveQuizRegimenToAccount(regimen)
    setActionStatus(res.message)
    if (res.saved) {
      setRegimen((prev) => (prev ? { ...prev, isSaved: true } : prev))
    }
  }

  /**
   * Submits an email copy request for the personalized plan.
   */
  const handleEmailPlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!regimen || !emailInput.trim()) {
      return
    }
    const res = await emailMyQuizPlan(regimen.responseId, emailInput.trim())
    setActionStatus(res.message)
    setEmailFormOpen(false)
    setEmailInput("")
  }

  if (isLoading || !regimen) {
    return (
      <div className="mx-auto w-full max-w-[1440px] bg-white px-[16px] py-[140px] md:px-[32px] xl:px-[60px]">
        <p className="font-geistMono text-[14px] uppercase text-[#666]">
          LOADING YOUR PLAN…
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="flex flex-col gap-[56px] pb-[72px] pt-[97px] md:gap-[72px] md:pb-[96px] xl:gap-[88px] xl:pb-[120px] xl:pt-[107px]">
        {/* Dark Summary Hero */}
        <section className="flex flex-col gap-[20px] bg-black px-[16px] py-[40px] text-white md:px-[32px] md:py-[56px] xl:px-[60px] xl:py-[72px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#d6d6d6] md:text-[16px] md:leading-[24px]">
            YOUR PLAN · BUILT FROM 4 ANSWERS
          </p>
          <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-white md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
            {regimen.headlineSummary}
          </h1>
          <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#d6d6d6] md:text-[20px] md:leading-[28px]">
            {`${regimen.items.length} ${
              regimen.items.length === 1 ? "product" : "products"
            }, picked from your answers.`}
          </p>

          <div className="flex flex-wrap items-center gap-x-[24px] gap-y-[12px] pt-[4px]">
            <button
              type="button"
              onClick={handleAddPlanToCart}
              disabled={regimen.items.length === 0}
              className="border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:bg-[#e5e5e5] disabled:opacity-50"
            >
              {`Add plan to cart · ${selectedPlanCtaLabel}`}
            </button>

            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white underline-offset-4 hover:underline md:text-[16px] md:leading-[24px]"
            >
              {isEditing ? "DONE EDITING" : "EDIT PLAN"}
            </button>

            <button
              type="button"
              onClick={handleSavePlan}
              className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white underline-offset-4 hover:underline md:text-[16px] md:leading-[24px]"
            >
              {regimen.isSaved ? "PLAN SAVED" : "SAVE PLAN"}
            </button>

            <button
              type="button"
              onClick={() => setEmailFormOpen((prev) => !prev)}
              className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white underline-offset-4 hover:underline md:text-[16px] md:leading-[24px]"
            >
              EMAIL ME MY PLAN
            </button>
          </div>

          {isEmailFormOpen ? (
            <form
              onSubmit={handleEmailPlanSubmit}
              className="mt-[8px] flex flex-col gap-[8px] sm:flex-row sm:items-center"
            >
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@example.com"
                aria-label="Email address for plan summary"
                className="border border-[#666] bg-[#1a1a1a] px-[16px] py-[10px] font-manrope text-[14px] text-white placeholder:text-[#999] focus:border-white focus:outline-none sm:w-[280px]"
              />
              <button
                type="submit"
                className="border border-white bg-white px-[20px] py-[10px] font-geistMono text-[13px] uppercase text-black hover:bg-[#e5e5e5]"
              >
                SEND PLAN
              </button>
            </form>
          ) : null}

          {actionStatus ? (
            <p
              role="status"
              className="font-geistMono text-[12px] uppercase text-[#d6d6d6] md:text-[14px]"
            >
              {actionStatus}
            </p>
          ) : null}
        </section>

        {/* Regimen Items List */}
        <section className="flex flex-col gap-[32px] px-[16px] md:px-[32px] xl:px-[60px]">
          <div className="flex flex-col gap-[8px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              YOUR PLAN
            </p>
            <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
              {`${regimen.items.length} ${
                regimen.items.length === 1 ? "product" : "products"
              }, and why`}
            </h2>
          </div>

          {regimen.items.length === 0 ? (
            <div className="border-t border-black py-[32px]">
              <p className="font-manrope text-[16px] text-[#666]">
                All items were removed. Add a product below or retake the quiz.
              </p>
              <Link
                href="/quiz"
                className="mt-[12px] inline-block border border-black px-[20px] py-[10px] font-geistMono text-[13px] uppercase text-black hover:bg-black hover:text-white"
              >
                RETAKE QUIZ
              </Link>
            </div>
          ) : (
            <div className="flex flex-col border-t border-black">
              {regimen.items.map((item) => (
                <article
                  key={item.sku}
                  className="flex flex-col gap-[16px] border-b border-[#d6d6d6] py-[24px] md:flex-row md:items-start md:gap-[32px]"
                >
                  <Link
                    href={`/products/${item.handle}`}
                    className="relative size-[120px] shrink-0 overflow-hidden bg-[#f5f5f5] md:size-[180px]"
                  >
                    <Image
                      src={
                        item.thumbnail ??
                        "/images/products/magnesium-glycinate-1.webp"
                      }
                      alt={item.title}
                      fill
                      unoptimized
                      className="object-cover"
                      loading="eager"
                    />
                  </Link>

                  <div className="flex flex-1 flex-col gap-[10px]">
                    <div className="flex items-center gap-[8px]">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: item.goalColorHex }}
                        className="size-[8px] shrink-0"
                      />
                      <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                        {item.goalLabel}
                      </span>
                      <span className="bg-[#666] px-[8px] py-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white md:text-[16px] md:leading-[24px]">
                        {`GRADE ${item.leadGrade}`}
                      </span>
                    </div>

                    <Link
                      href={`/products/${item.handle}`}
                      className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black hover:underline md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]"
                    >
                      {item.title}
                    </Link>

                    <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                      WHY IT’S IN YOUR PLAN
                    </p>
                    <p className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      {item.reason}
                    </p>
                    <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                      {`GRADE ${item.leadGrade} · TAKE IN THE ${
                        item.dailyTiming === "evening" ? "EVENING" : "MORNING"
                      } · $${item.usdSubscribe.toFixed(2)}/MONTH`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveRegimenItem(item.sku)}
                    className="self-start font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] hover:text-black hover:underline md:text-[16px] md:leading-[24px]"
                  >
                    REMOVE
                  </button>
                </article>
              ))}
            </div>
          )}

          {/* Optional inline Edit Plan candidate drawer */}
          {isEditing && candidateAddOns.length > 0 ? (
            <div className="flex flex-col gap-[16px] border border-black bg-[#f5f5f5] p-[24px]">
              <p className="font-geistMono text-[12px] uppercase text-black md:text-[14px]">
                ADD TO YOUR PLAN (SAFETY VERIFIED)
              </p>
              <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2 xl:grid-cols-4">
                {candidateAddOns.map((candidate) => (
                  <div
                    key={candidate.id}
                    className="flex items-center justify-between gap-[12px] border border-[#d6d6d6] bg-white p-[14px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-manrope text-[14px] font-bold text-black">
                        {candidate.title}
                      </p>
                      <p className="font-geistMono text-[12px] uppercase text-[#666]">
                        {`${candidate.goalLabel} · $${candidate.subscribedUsd.toFixed(2)}/mo`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddRegimenItem(candidate.handle)}
                      className="shrink-0 border border-black bg-black px-[12px] py-[6px] font-geistMono text-[12px] uppercase text-white hover:bg-[#333]"
                    >
                      ADD
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        {/* Your Day Schedule */}
        {regimen.items.length > 0 ? (
          <section className="flex flex-col gap-[32px] px-[16px] md:px-[32px] xl:px-[60px]">
            <div className="flex flex-col gap-[8px]">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                SCHEDULE
              </p>
              <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                Your day
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-[16px] md:grid-cols-2 md:gap-[24px]">
              <div className="flex flex-col gap-[12px] bg-[#fff599] p-[24px] text-black">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]">
                  MORNING · WITH BREAKFAST
                </p>
                {morningItems.length === 0 ? (
                  <div className="border-t border-black pt-[12px]">
                    <p className="font-manrope text-[14px] font-normal text-[#333] md:text-[16px]">
                      Nothing scheduled in the morning.
                    </p>
                  </div>
                ) : (
                  morningItems.map((item) => (
                    <div
                      key={item.sku}
                      className="border-t border-black pt-[12px]"
                    >
                      <p className="font-manrope text-[14px] font-bold leading-[20px] md:text-[16px] md:leading-[24px]">
                        {formatScheduleLineCopy(item)}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-col gap-[12px] bg-[#b8d4ff] p-[24px] text-black">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]">
                  EVENING · 30–60 MIN BEFORE BED
                </p>
                {eveningItems.length === 0 ? (
                  <div className="border-t border-black pt-[12px]">
                    <p className="font-manrope text-[14px] font-normal text-[#333] md:text-[16px]">
                      Nothing scheduled in the evening.
                    </p>
                  </div>
                ) : (
                  eveningItems.map((item) => (
                    <div
                      key={item.sku}
                      className="border-t border-black pt-[12px]"
                    >
                      <p className="font-manrope text-[14px] font-bold leading-[20px] md:text-[16px] md:leading-[24px]">
                        {formatScheduleLineCopy(item)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        ) : null}

        {/* Removed For Your Safety */}
        {regimen.removedForSafety.length > 0 ? (
          <section className="px-[16px] md:px-[32px] xl:px-[60px]">
            <div className="flex flex-col gap-[12px] border border-black bg-white p-[24px] text-black md:flex-row md:items-start md:gap-[20px]">
              <div className="flex flex-1 flex-col gap-[8px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]">
                  ⚠ REMOVED FOR YOUR SAFETY
                </p>
                {regimen.removedForSafety.map((removed) => (
                  <p
                    key={removed.sku || removed.title}
                    className="font-manrope text-[14px] font-normal leading-[20px] md:text-[16px] md:leading-[24px]"
                  >
                    {removed.reason}
                  </p>
                ))}
              </div>
              <Link
                href="/tools/interactions"
                className="shrink-0 font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black hover:underline md:text-[16px] md:leading-[24px]"
              >
                OPEN INTERACTION CHECKER →
              </Link>
            </div>
          </section>
        ) : null}

        {/* Plan Pricing Options */}
        <section className="flex flex-col gap-[32px] px-[16px] md:px-[32px] xl:px-[60px]">
          <div className="flex flex-col gap-[8px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              PRICING
            </p>
            <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
              Choose how to pay
            </h2>
          </div>

          <div
            role="radiogroup"
            aria-label="Choose how to pay"
            className="grid grid-cols-1 gap-[12px] md:grid-cols-3 md:gap-[16px]"
          >
            {/* Monthly Subscription */}
            <button
              type="button"
              role="radio"
              aria-checked={billingPlan === "monthly"}
              onClick={() => setBillingPlan("monthly")}
              className={cn(
                "flex flex-col items-start gap-[8px] bg-white p-[24px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                billingPlan === "monthly"
                  ? "border-2 border-black"
                  : "border border-[#d6d6d6] hover:border-black"
              )}
            >
              <Image
                src={
                  billingPlan === "monthly"
                    ? "/images/icons/radio-selected.svg"
                    : "/images/icons/radio-unselected.svg"
                }
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px]"
                loading="eager"
              />
              <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                SUBSCRIPTION
              </span>
              <span className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                {`$${pricing.monthlySubscriptionTotal.toFixed(2)}/month`}
              </span>
              <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                {`First month $${pricing.firstMonthTotal.toFixed(2)} · skip or cancel anytime`}
              </span>
            </button>

            {/* 3-Month Prepaid */}
            <button
              type="button"
              role="radio"
              aria-checked={billingPlan === "prepaid_3m"}
              onClick={() => setBillingPlan("prepaid_3m")}
              className={cn(
                "flex flex-col items-start gap-[8px] bg-white p-[24px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                billingPlan === "prepaid_3m"
                  ? "border-2 border-black"
                  : "border border-[#d6d6d6] hover:border-black"
              )}
            >
              <Image
                src={
                  billingPlan === "prepaid_3m"
                    ? "/images/icons/radio-selected.svg"
                    : "/images/icons/radio-unselected.svg"
                }
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px]"
                loading="eager"
              />
              <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                3-MONTH PREPAID
              </span>
              <span className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                {`$${pricing.prepaidThreeMonthTotal.toFixed(2)}`}
              </span>
              <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                One charge, ships every 30 days
              </span>
            </button>

            {/* One-Time */}
            <button
              type="button"
              role="radio"
              aria-checked={billingPlan === "one_time"}
              onClick={() => setBillingPlan("one_time")}
              className={cn(
                "flex flex-col items-start gap-[8px] bg-white p-[24px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                billingPlan === "one_time"
                  ? "border-2 border-black"
                  : "border border-[#d6d6d6] hover:border-black"
              )}
            >
              <Image
                src={
                  billingPlan === "one_time"
                    ? "/images/icons/radio-selected.svg"
                    : "/images/icons/radio-unselected.svg"
                }
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px]"
                loading="eager"
              />
              <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                ONE-TIME
              </span>
              <span className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                {`$${pricing.oneTimeTotal.toFixed(2)}`}
              </span>
              <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                No subscription
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-[24px] gap-y-[12px]">
            <button
              type="button"
              onClick={handleAddPlanToCart}
              disabled={regimen.items.length === 0}
              className="inline-flex items-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#333] disabled:opacity-50"
            >
              <span>Add plan to cart</span>
              <Image
                src="/images/icons/arrow-white.svg"
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px]"
                loading="eager"
              />
            </button>

            <Link
              href="/account/sign-in"
              className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] hover:text-black hover:underline md:text-[16px] md:leading-[24px]"
            >
              SIGN IN TO SAVE YOUR PLAN
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
