"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import {
  CartLineItem,
  CartSuggestionCard,
  CartSuggestionRow,
  FreeShippingBar,
  InteractionBanner,
  SummaryRow,
} from "@/components/cart/cart-primitives"
import { formatUsd, useCart } from "@/components/cart/cart-provider"

/**
 * Full Cart Page client view matching Figma Desktop (1200+) and Mobile (360) specifications.
 */
export function CartPageClient() {
  const {
    items,
    savedItems,
    suggestions,
    promoCode,
    promoFeedback,
    safetyNotice,
    totals,
    addItem,
    updateQuantity,
    updatePurchaseType,
    updateCadenceDays,
    removeItem,
    saveForLater,
    moveToCart,
    removeSavedItem,
    applyPromoCode,
    clearPromoCode,
  } = useCart()

  const [promoDraft, setPromoDraft] = React.useState<string | null>(null)
  const promoInput = promoDraft ?? promoCode ?? ""

  const regimenItems = items.filter((item) => item.isRegimen)
  const standaloneItems = items.filter((item) => !item.isRegimen)

  const morningCount = regimenItems.filter(
    (item) => (item.timing ?? "morning") === "morning"
  ).length
  const eveningCount = regimenItems.filter(
    (item) => item.timing === "evening"
  ).length

  /**
   * Submits entered promo code to CartProvider validation/discount handler.
   */
  function handleApplyPromo(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    applyPromoCode(promoInput)
  }

  return (
    <div className="w-full bg-[#e0e0e0]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[8px] p-[8px]">
        <div className="flex w-full items-baseline justify-between bg-white p-[20px] sm:p-[32px]">
          <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px]">
            Your cart
          </h1>
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            {`${totals.itemCount} ${totals.itemCount === 1 ? "ITEM" : "ITEMS"}`}
          </p>
        </div>

        {items.length === 0 ? (
          <div className="flex w-full flex-col items-start gap-[24px] bg-white p-[24px] sm:p-[48px]">
            <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]">
              Your cart is empty
            </h2>
            <div className="flex w-full flex-col gap-[8px] sm:max-w-[360px]">
              <Link
                href="/quiz"
                className="flex w-full items-center justify-center gap-[10px] bg-black px-[24px] py-[14px] font-geistMono text-[16px] font-bold uppercase leading-[24px] text-white transition-colors hover:bg-[#404040]"
              >
                <span>FIND MY PLAN</span>
                <Image
                  src="/images/cart/arrow-white.svg"
                  alt=""
                  width={16}
                  height={16}
                  unoptimized
                  aria-hidden="true"
                  className="size-[16px]"
                  loading="eager"
                />
              </Link>
              <Link
                href="/shop"
                className="flex w-full items-center justify-center border border-black bg-white px-[24px] py-[14px] font-geistMono text-[16px] font-bold uppercase leading-[24px] text-black transition-colors hover:bg-[#f2f4f2]"
              >
                JUST BROWSING
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex w-full flex-col items-start gap-[8px] lg:flex-row">
            <div className="flex w-full min-w-0 flex-1 flex-col gap-[8px]">
              {safetyNotice ? (
                <InteractionBanner
                  title={safetyNotice.title}
                  message={safetyNotice.message}
                  variant="full"
                />
              ) : null}

              {regimenItems.length > 0 ? (
                <section
                  aria-label="Your plan"
                  className="flex w-full flex-col bg-white px-[12px] pb-[4px] pt-[20px] sm:px-[32px] sm:pb-[8px] sm:pt-[32px]"
                >
                  <div className="flex flex-col gap-[8px] pb-[12px] sm:flex-row sm:items-center sm:justify-between sm:pb-[20px]">
                    <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
                      {`Your plan (${regimenItems.length} ${
                        regimenItems.length === 1 ? "product" : "products"
                      })`}
                    </h2>

                    <div className="flex items-center gap-[16px]">
                      <div className="flex items-center gap-[8px]">
                        <Image
                          src="/images/cart/dot-morning.svg"
                          alt=""
                          width={8}
                          height={8}
                          unoptimized
                          aria-hidden="true"
                          className="size-[8px]"
                          loading="eager"
                        />
                        <span className="font-geistMono text-[12px] uppercase leading-[16px] text-[#404040] sm:text-[16px] sm:leading-[24px]">
                          {`MORNING · ${morningCount}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-[8px]">
                        <Image
                          src="/images/cart/dot-evening.svg"
                          alt=""
                          width={8}
                          height={8}
                          unoptimized
                          aria-hidden="true"
                          className="size-[8px]"
                          loading="eager"
                        />
                        <span className="font-geistMono text-[12px] uppercase leading-[16px] text-[#404040] sm:text-[16px] sm:leading-[24px]">
                          {`EVENING · ${eveningCount}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {regimenItems.map((item) => (
                    <CartLineItem
                      key={item.id}
                      item={item}
                      layout="page"
                      onUpdateQuantity={updateQuantity}
                      onUpdatePurchaseType={updatePurchaseType}
                      onUpdateCadenceDays={updateCadenceDays}
                      onSaveForLater={saveForLater}
                      onRemove={removeItem}
                    />
                  ))}
                </section>
              ) : null}

              {standaloneItems.length > 0 ? (
                <section
                  aria-label="Cart items"
                  className="flex w-full flex-col bg-white px-[12px] py-[4px] sm:px-[32px] sm:py-[8px]"
                >
                  {standaloneItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className={idx === 0 ? "[&>div]:border-t-0" : undefined}
                    >
                      <CartLineItem
                        item={item}
                        layout="page"
                        onUpdateQuantity={updateQuantity}
                        onUpdatePurchaseType={updatePurchaseType}
                        onUpdateCadenceDays={updateCadenceDays}
                        onSaveForLater={saveForLater}
                        onRemove={removeItem}
                      />
                    </div>
                  ))}
                </section>
              ) : null}

              {savedItems.length > 0 ? (
                <section
                  aria-label="Saved for later"
                  className="flex w-full flex-col bg-white px-[12px] pb-[4px] pt-[20px] sm:px-[32px] sm:pb-[8px] sm:pt-[32px]"
                >
                  <h2 className="pb-[12px] font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:pb-[20px] sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
                    {`Saved for later (${savedItems.length})`}
                  </h2>
                  {savedItems.map((item) => (
                    <CartLineItem
                      key={item.id}
                      item={item}
                      layout="page"
                      saved
                      onMoveToCart={moveToCart}
                      onRemove={removeSavedItem}
                    />
                  ))}
                </section>
              ) : null}
            </div>

            <aside
              aria-label="Order summary"
              className="flex w-full shrink-0 flex-col bg-white p-[12px] py-[20px] sm:p-[32px] lg:w-[400px]"
            >
              <div className="flex w-full flex-col gap-[16px] sm:gap-[20px]">
                <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
                  Order summary
                </h2>

                <FreeShippingBar
                  unlocked={totals.freeShippingUnlocked}
                  amountRemaining={totals.amountToFreeShipping}
                  progressAmount={totals.freeShippingProgressAmount}
                  threshold={totals.freeShippingThreshold}
                />

                <div className="hidden h-px w-full bg-[#d6d6d6] sm:block" />

                <div className="flex w-full flex-col gap-[10px] sm:gap-[12px]">
                  <SummaryRow
                    label="Subtotal"
                    value={formatUsd(totals.baseSubtotal)}
                  />
                  {totals.subscribeDiscount > 0 ? (
                    <SummaryRow
                      label="Subscribe and save"
                      value={`−${formatUsd(totals.subscribeDiscount)}`}
                      tone="discount"
                    />
                  ) : null}
                  {totals.firstMonthOffer > 0 ? (
                    <SummaryRow
                      label="First-month offer"
                      value={`−${formatUsd(totals.firstMonthOffer)}`}
                      tone="discount"
                    />
                  ) : null}
                  {totals.promoDiscount > 0 ? (
                    <SummaryRow
                      label={`Promo (${promoCode})`}
                      value={`−${formatUsd(totals.promoDiscount)}`}
                      tone="discount"
                    />
                  ) : null}
                  <SummaryRow
                    label="Estimated shipping"
                    value={
                      totals.freeShippingUnlocked
                        ? "Free"
                        : formatUsd(totals.estimatedShipping)
                    }
                    tone={totals.freeShippingUnlocked ? "discount" : "default"}
                  />
                  <SummaryRow
                    label="Estimated tax"
                    value={formatUsd(totals.estimatedTax)}
                  />
                </div>

                <div className="hidden h-px w-full bg-[#d6d6d6] sm:block" />

                <div className="flex w-full items-baseline justify-between pt-[8px] sm:pt-0">
                  <span className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
                    Total
                  </span>
                  <span className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
                    {formatUsd(totals.total)}
                  </span>
                </div>

                <form
                  onSubmit={handleApplyPromo}
                  className="flex w-full flex-col gap-[8px]"
                >
                  <div className="flex w-full items-stretch gap-[8px]">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(event) => setPromoDraft(event.target.value)}
                      placeholder="Promo code"
                      aria-label="Promo code"
                      className="min-h-[50px] min-w-0 flex-1 border border-[#666] bg-white px-[13px] font-geistMono text-[14px] font-medium uppercase text-black placeholder:text-[#666] focus-visible:border-black focus-visible:outline-none sm:min-h-[54px] sm:px-[17px] sm:text-[16px]"
                    />
                    <button
                      type="submit"
                      className="shrink-0 border border-black bg-white px-[20px] py-[12px] font-geistMono text-[14px] font-bold uppercase leading-[20px] text-black transition-colors hover:bg-black hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:px-[24px] sm:py-[14px] sm:text-[16px] sm:leading-[24px]"
                    >
                      APPLY
                    </button>
                  </div>
                  {promoFeedback.message ? (
                    <div className="flex items-center justify-between gap-[8px]">
                      <p
                        role="status"
                        className={
                          promoFeedback.type === "error"
                            ? "font-geistMono text-[12px] text-danger"
                            : "font-geistMono text-[12px] text-[#008343]"
                        }
                      >
                        {promoFeedback.message}
                      </p>
                      {promoCode ? (
                        <button
                          type="button"
                          onClick={() => {
                            clearPromoCode()
                            setPromoDraft("")
                          }}
                          className="font-geistMono text-[12px] uppercase text-[#666] underline"
                        >
                          Clear
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </form>

                <Link
                  href="/checkout"
                  className="flex w-full items-center justify-center gap-[10px] bg-black px-[24px] py-[14px] font-geistMono text-[16px] font-bold uppercase leading-[24px] text-white transition-colors hover:bg-[#404040]"
                >
                  <span>CHECKOUT</span>
                  <Image
                    src="/images/cart/arrow-white.svg"
                    alt=""
                    width={16}
                    height={16}
                    unoptimized
                    aria-hidden="true"
                    className="size-[16px]"
                    loading="eager"
                  />
                </Link>
              </div>
            </aside>
          </div>
        )}

        {items.length === 0 && savedItems.length > 0 ? (
          <section
            aria-label="Saved for later"
            className="flex w-full flex-col bg-white px-[12px] pb-[4px] pt-[20px] sm:px-[32px] sm:pb-[8px] sm:pt-[32px]"
          >
            <h2 className="pb-[12px] font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:pb-[20px] sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
              {`Saved for later (${savedItems.length})`}
            </h2>
            {savedItems.map((item) => (
              <CartLineItem
                key={item.id}
                item={item}
                layout="page"
                saved
                onMoveToCart={moveToCart}
                onRemove={removeSavedItem}
              />
            ))}
          </section>
        ) : null}

        {suggestions.length > 0 ? (
          <section
            aria-label="Recommendations"
            className="flex w-full flex-col gap-[12px] bg-white px-[12px] py-[20px] sm:gap-[24px] sm:p-[32px]"
          >
            <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]">
              Pairs well with your cart
            </h2>

            <div className="flex flex-col md:hidden">
              {suggestions.slice(0, 3).map((suggestion) => (
                <CartSuggestionRow
                  key={suggestion.handle}
                  item={suggestion}
                  onAdd={(candidate) => void addItem(candidate)}
                />
              ))}
            </div>

            <div className="hidden md:grid md:grid-cols-2 md:gap-[16px] lg:grid-cols-4">
              {suggestions.slice(0, 4).map((suggestion) => (
                <CartSuggestionCard
                  key={suggestion.handle}
                  item={suggestion}
                  onQuickAdd={(candidate) => void addItem(candidate)}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
