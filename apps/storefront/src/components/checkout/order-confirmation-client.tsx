"use client"

import * as React from "react"
import Link from "next/link"
import {
  buildFallbackOrderConfirmation,
  readSavedOrderConfirmationReceipt,
  type OrderConfirmationData,
} from "@/lib/order-confirmation"

/**
 * External store no-op subscriber for reading one-shot order confirmation receipts cleanly.
 */
function subscribeOrderReceipt(): () => void {
  return () => {}
}

/**
 * Order Confirmation client view mapped to `/order/confirmed/[id]`, matching Figma
 * Desktop 1201, Tablet 641, and Mobile 360 designs with daily schedule cards,
 * subscription renewal details, and guest account creation prompt.
 */
export function OrderConfirmationClient({
  orderId,
  initialServerOrder = null,
}: {
  orderId: string
  initialServerOrder?: OrderConfirmationData | null
}) {
  const clientReceiptJson = React.useSyncExternalStore(
    subscribeOrderReceipt,
    () => {
      const saved = readSavedOrderConfirmationReceipt(orderId)
      return saved ? JSON.stringify(saved) : null
    },
    () => null
  )

  const order = React.useMemo<OrderConfirmationData>(() => {
    if (initialServerOrder) {
      return initialServerOrder
    }
    if (clientReceiptJson) {
      try {
        return JSON.parse(clientReceiptJson) as OrderConfirmationData
      } catch {
        // Ignore malformed receipt snapshot
      }
    }
    return buildFallbackOrderConfirmation(orderId)
  }, [clientReceiptJson, initialServerOrder, orderId])

  const fallbackOrder = React.useMemo(
    () => buildFallbackOrderConfirmation(orderId),
    [orderId]
  )
  const showMorningCard =
    order.morningSchedule.length > 0 || order.eveningSchedule.length === 0
  const showEveningCard =
    order.eveningSchedule.length > 0 || order.morningSchedule.length === 0

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="flex flex-col gap-[40px] pb-[72px] pt-[121px] md:gap-[56px] md:pb-[96px] xl:gap-[72px] xl:pb-[120px] xl:pt-[140px]">
        {/* Thank You Header Block */}
        <header className="flex flex-col items-start gap-[16px] px-[16px] md:px-[32px] xl:px-[60px]">
          <div
            aria-hidden="true"
            className="flex size-[56px] items-center justify-center bg-[#00e676]"
          >
            <span className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
              ✓
            </span>
          </div>

          <h1 className="max-w-[760px] font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
            {`Thank you, ${order.customerFirstName}. Your order is in.`}
          </h1>

          <div className="flex flex-col gap-[12px] font-geistMono text-[12px] font-normal uppercase leading-[16px] md:gap-[16px] md:text-[16px] md:leading-[24px] xl:gap-[24px]">
            <p className="text-black">{`ORDER ${order.displayId}`}</p>
            <p className="text-black">{`ARRIVES ${order.estimatedArrival}`}</p>
            <p className="text-[#666]">
              {`CONFIRMATION SENT TO ${order.email.toUpperCase()}`}
            </p>
          </div>
        </header>

        {/* Daily Schedule Cards */}
        <section
          aria-labelledby="order-daily-schedule-heading"
          className="flex flex-col gap-[16px] px-[16px] md:gap-[24px] md:px-[32px] xl:flex-row xl:items-stretch xl:px-[60px]"
        >
          <div className="flex flex-col justify-center gap-[8px] md:gap-[12px] xl:w-[320px] xl:shrink-0">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              START WHEN IT ARRIVES
            </p>
            <h2
              id="order-daily-schedule-heading"
              className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]"
            >
              Your daily schedule
            </h2>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-[16px] md:grid-cols-2 md:gap-[24px]">
            {showMorningCard ? (
              <div className="flex flex-col gap-[12px] bg-[#fff599] p-[20px] md:min-h-[218px] md:p-[24px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                  MORNING
                </p>
                {(order.morningSchedule.length > 0
                  ? order.morningSchedule
                  : fallbackOrder.morningSchedule
                ).map((entry) => (
                  <div
                    key={`morning-${entry.handle}-${entry.productTitle}`}
                    className="border-t border-black pt-[12px]"
                  >
                    <p className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      {`${entry.productTitle} · ${entry.instruction}`}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}

            {showEveningCard ? (
              <div className="flex flex-col gap-[12px] bg-[#b8d4ff] p-[20px] md:min-h-[218px] md:p-[24px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                  EVENING
                </p>
                {(order.eveningSchedule.length > 0
                  ? order.eveningSchedule
                  : fallbackOrder.eveningSchedule
                ).map((entry) => (
                  <div
                    key={`evening-${entry.handle}-${entry.productTitle}`}
                    className="border-t border-black pt-[12px]"
                  >
                    <p className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      {`${entry.productTitle} · ${entry.instruction}`}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        {/* Subscription Renewal Banner */}
        {order.hasSubscription ? (
          <section
            aria-label="Subscription renewal details"
            className="px-[16px] md:px-[32px] xl:px-[60px]"
          >
            <div className="flex flex-col items-start gap-[16px] bg-black p-[20px] md:flex-row md:items-center md:gap-[24px] md:p-[24px]">
              <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#d6d6d6] md:text-[16px] md:leading-[24px]">
                  SUBSCRIPTION
                </p>
                <p className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-white md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                  {`Your first renewal is on ${order.firstRenewalDate ?? "17 January"}. You can skip or change it anytime.`}
                </p>
              </div>
              <Link
                href="/account/subscriptions"
                className="inline-flex w-full shrink-0 items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:bg-[#e5e5e5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:w-auto"
              >
                Manage subscription
              </Link>
            </div>
          </section>
        ) : null}

        {/* Guest Account Prompt */}
        {order.isGuestOrder ? (
          <section
            aria-label="Save order details"
            className="px-[16px] md:px-[32px] xl:px-[60px]"
          >
            <div className="flex flex-col items-start gap-[16px] border border-black p-[20px] md:flex-row md:items-center md:gap-[24px] md:p-[24px]">
              <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                  GUESTS, ONE-TIME ORDERS ONLY
                </p>
                <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                  Save your order details
                </h2>
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                  Create an account to track this order and reorder in one tap.
                </p>
              </div>
              <Link
                href={`/account/sign-in?email=${encodeURIComponent(order.email)}`}
                className="inline-flex w-full shrink-0 items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:w-auto"
              >
                <span>Create account</span>
                <img
                  src="/images/icons/arrow-white.svg"
                  alt=""
                  aria-hidden="true"
                  className="size-[18px]"
                  loading="eager"
                />
              </Link>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
