"use client"

import Image from "next/image"
import Link from "next/link"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  CartLineItem,
  CartSuggestionRow,
  FreeShippingBar,
  InteractionBanner,
  SummaryRow,
} from "@/components/cart/cart-primitives"
import { formatUsd, useCart } from "@/components/cart/cart-provider"

/**
 * Right-to-left slide-over Side Cart drawer matching Figma Desktop 440px and Mobile 360px specs.
 */
export function CartDrawer() {
  const {
    isSideCartOpen,
    setSideCartOpen,
    closeSideCart,
    items,
    suggestions,
    safetyNotice,
    totals,
    addItem,
    updateQuantity,
    updatePurchaseType,
    updateCadenceDays,
    removeItem,
  } = useCart()

  const regimenItems = items.filter((item) => item.isRegimen)
  const standaloneItems = items.filter((item) => !item.isRegimen)

  return (
    <DialogPrimitive.Root open={isSideCartOpen} onOpenChange={setSideCartOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          aria-label={`Your cart (${totals.itemCount})`}
          className="fixed inset-y-0 right-0 z-50 flex w-full flex-col gap-[8px] bg-[#e0e0e0] p-[8px] shadow-2xl focus:outline-none sm:w-[440px]"
        >
          <div className="flex shrink-0 items-center justify-between bg-white py-[16px] pl-[16px] pr-[12px] sm:pl-[24px] sm:pr-[16px]">
            <DialogPrimitive.Title className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
              {`Your cart (${totals.itemCount})`}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Side cart drawer showing your regimen plan, standalone items, savings summary, and checkout links.
            </DialogPrimitive.Description>
            <DialogPrimitive.Close
              aria-label="Close cart"
              className="flex items-center justify-center border border-[#d6d6d6] bg-white p-[7px] transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:p-[8px]"
            >
              <Image
                src="/images/icons/close.svg"
                alt=""
                width={24}
                height={24}
                unoptimized
                aria-hidden="true"
                className="size-[24px]"
                loading="eager"
              />
            </DialogPrimitive.Close>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-start justify-center gap-[24px] bg-white p-[24px] sm:p-[32px]">
              <p className="w-full font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]">
                Your cart is empty
              </p>
              <div className="flex w-full flex-col gap-[8px]">
                <Link
                  href="/quiz"
                  onClick={closeSideCart}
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
                  onClick={closeSideCart}
                  className="flex w-full items-center justify-center border border-black bg-white px-[24px] py-[14px] font-geistMono text-[16px] font-bold uppercase leading-[24px] text-black transition-colors hover:bg-[#f2f4f2]"
                >
                  JUST BROWSING
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-1 flex-col gap-[8px] overflow-y-auto">
                <div className="bg-white p-[16px] sm:p-[24px]">
                  <FreeShippingBar
                    unlocked={totals.freeShippingUnlocked}
                    amountRemaining={totals.amountToFreeShipping}
                    progressAmount={totals.freeShippingProgressAmount}
                    threshold={totals.freeShippingThreshold}
                  />
                </div>

                {safetyNotice ? (
                  <InteractionBanner
                    title={safetyNotice.title}
                    message={safetyNotice.message}
                    variant="compact"
                  />
                ) : null}

                {regimenItems.length > 0 ? (
                  <div className="flex flex-col bg-white px-[12px] pb-[16px] pt-[16px] sm:px-[24px] sm:pt-[24px]">
                    <h3 className="pb-[8px] font-manrope text-[16px] font-semibold leading-[24px] text-black sm:pb-[12px] sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
                      {`Your plan (${regimenItems.length} ${
                        regimenItems.length === 1 ? "product" : "products"
                      })`}
                    </h3>
                    {regimenItems.map((item) => (
                      <CartLineItem
                        key={item.id}
                        item={item}
                        layout="compact"
                        onUpdateQuantity={updateQuantity}
                        onUpdatePurchaseType={updatePurchaseType}
                        onUpdateCadenceDays={updateCadenceDays}
                        onRemove={removeItem}
                      />
                    ))}
                  </div>
                ) : null}

                {standaloneItems.length > 0 ? (
                  <div className="flex flex-col bg-white px-[16px] sm:px-[24px]">
                    {standaloneItems.map((item) => (
                      <CartLineItem
                        key={item.id}
                        item={item}
                        layout="compact"
                        onUpdateQuantity={updateQuantity}
                        onUpdatePurchaseType={updatePurchaseType}
                        onUpdateCadenceDays={updateCadenceDays}
                        onRemove={removeItem}
                      />
                    ))}
                  </div>
                ) : null}

                {suggestions.length > 0 ? (
                  <div className="flex flex-col bg-white p-[16px] sm:p-[24px]">
                    <p className="pb-[8px] font-manrope text-[14px] font-normal leading-[20px] text-[#404040] sm:pb-[12px] sm:text-[16px] sm:leading-[24px]">
                      Pairs well with your cart
                    </p>
                    {suggestions.slice(0, 2).map((suggestion) => (
                      <CartSuggestionRow
                        key={suggestion.handle}
                        item={suggestion}
                        onAdd={(candidate) => void addItem(candidate)}
                      />
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex shrink-0 flex-col gap-[10px] bg-white p-[16px] sm:gap-[12px] sm:p-[24px]">
                <SummaryRow
                  label="Subtotal"
                  value={formatUsd(
                    Math.max(0, totals.baseSubtotal - totals.totalSavings)
                  )}
                  tone="strong"
                />
                {totals.totalSavings > 0 ? (
                  <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#008343] sm:text-[16px] sm:leading-[24px]">
                    {`You save ${formatUsd(totals.totalSavings)}`}
                  </p>
                ) : null}
                <Link
                  href="/checkout"
                  onClick={closeSideCart}
                  className="flex w-full items-center justify-center gap-[10px] bg-black px-[24px] py-[12px] font-geistMono text-[14px] font-bold uppercase leading-[20px] text-white transition-colors hover:bg-[#404040] sm:py-[14px] sm:text-[16px] sm:leading-[24px]"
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
                <Link
                  href="/cart"
                  onClick={closeSideCart}
                  className="text-center font-manrope text-[14px] font-normal leading-[20px] text-black underline underline-offset-2 hover:opacity-80 sm:text-[16px] sm:leading-[24px]"
                >
                  View full cart
                </Link>
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
