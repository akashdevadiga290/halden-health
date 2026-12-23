"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import {
  cancelCustomerSubscription,
  formatAccountCurrency,
  formatAccountDate,
  formatAddressSummary,
  formatSubscriptionPaymentSummary,
  pauseCustomerSubscription,
  reactivateCustomerSubscription,
  resolveAccountProductMeta,
  resumeCustomerSubscription,
  skipCustomerSubscription,
  updateCustomerSubscriptionCadence,
  updateCustomerSubscriptionPaymentMethod,
  type CustomerSubscriptionRecord,
} from "@/lib/account-data"
import type { ShopProductItem } from "@/lib/shop-catalog"

type SubscriptionTabProps = {
  subscriptions: CustomerSubscriptionRecord[]
  catalogProducts: ShopProductItem[]
  customerAddressSummary: string
  highlightedSubscriptionId?: string
  onSubscriptionUpdated: (updated: CustomerSubscriptionRecord) => void
  onEditAddressRequested: () => void
}

type ActiveInlineEditor =
  | { id: string; kind: "pause" | "cadence" | "payment" | "cancel" }
  | null

/**
 * Resolves a human-readable plan title from subscription metadata or its line items.
 */
function resolvePlanTitle(sub: CustomerSubscriptionRecord): string {
  const customTitle = sub.metadata?.plan_name
  if (typeof customTitle === "string" && customTitle.trim()) {
    return customTitle.trim()
  }
  if (sub.items.length === 1) {
    return sub.items[0].title
  }
  return "Personalized supplement plan"
}

/**
 * Resolves the unit price stored on a subscription item's price_rule snapshot or catalog fallback.
 */
function resolveSubscriptionItemUnitPrice(
  item: CustomerSubscriptionRecord["items"][number],
  catalogProducts: ShopProductItem[]
): number {
  const rule = item.price_rule ?? {}
  const candidate =
    rule.unit_price ?? rule.amount ?? rule.subscribed_usd ?? rule.price
  if (typeof candidate === "number" && Number.isFinite(candidate)) {
    return candidate
  }
  const catalogMatch = catalogProducts.find(
    (entry) => entry.title.toLowerCase() === item.title.trim().toLowerCase()
  )
  return catalogMatch?.subscribedUsd ?? 0
}

/**
 * Computes the total estimated recurring box amount for a subscription.
 */
function computeSubscriptionTotal(
  sub: CustomerSubscriptionRecord,
  catalogProducts: ShopProductItem[]
): number {
  return sub.items.reduce(
    (sum, item) =>
      sum +
      resolveSubscriptionItemUnitPrice(item, catalogProducts) *
        (item.quantity || 1),
    0
  )
}

/**
 * Renders the Figma Subscription tab supporting active, paused, skipped, and cancelled plans.
 */
export function AccountSubscriptionTab({
  subscriptions,
  catalogProducts,
  customerAddressSummary,
  highlightedSubscriptionId,
  onSubscriptionUpdated,
  onEditAddressRequested,
}: SubscriptionTabProps) {
  const [busyKey, setBusyKey] = React.useState<string | null>(null)
  const [inlineEditor, setInlineEditor] =
    React.useState<ActiveInlineEditor>(null)
  const [pauseMonths, setPauseMonths] = React.useState<1 | 2 | 3>(1)
  const [cadenceChoice, setCadenceChoice] = React.useState<30 | 60 | 90>(30)
  const [paymentProvider, setPaymentProvider] = React.useState("pp_stripe_stripe")
  const [paymentLast4, setPaymentLast4] = React.useState("")
  const [cancelReason, setCancelReason] = React.useState("Too much product right now")
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [skippedUndo, setSkippedUndo] = React.useState<{
    id: string
    oldDateLabel: string
    newDateLabel: string
    previousRenewalIso: string
  } | null>(null)

  React.useEffect(() => {
    if (!skippedUndo) {
      return
    }
    const timer = window.setTimeout(() => setSkippedUndo(null), 8000)
    return () => window.clearTimeout(timer)
  }, [skippedUndo])

  const orderedSubscriptions = React.useMemo(() => {
    if (!highlightedSubscriptionId) {
      return subscriptions
    }
    const target = subscriptions.find((s) => s.id === highlightedSubscriptionId)
    if (!target) {
      return subscriptions
    }
    return [
      target,
      ...subscriptions.filter((s) => s.id !== highlightedSubscriptionId),
    ]
  }, [highlightedSubscriptionId, subscriptions])

  /**
   * Executes a subscription mutation workflow while tracking inline loading and feedback states.
   */
  async function runMutation(
    key: string,
    fn: () => Promise<CustomerSubscriptionRecord>,
    successText: string | ((updated: CustomerSubscriptionRecord) => string),
    afterSuccess?: (updated: CustomerSubscriptionRecord) => void
  ) {
    setBusyKey(key)
    setErrorMessage(null)
    setStatusNotice(null)
    try {
      const updated = await fn()
      onSubscriptionUpdated(updated)
      setInlineEditor(null)
      setStatusNotice(
        typeof successText === "function" ? successText(updated) : successText
      )
      afterSuccess?.(updated)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to update subscription."
      )
    } finally {
      setBusyKey(null)
    }
  }

  if (orderedSubscriptions.length === 0) {
    return (
      <section
        aria-label="Subscription"
        className="flex flex-col gap-[20px] bg-[#f5f5f5] p-[20px] md:p-[28px]"
      >
        <div className="flex flex-col gap-[8px]">
          <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
            No active subscription yet
          </h2>
          <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
            Subscribe to any supplement for 15% off and flexible 30, 60, or 90-day deliveries you can skip, pause, or cancel anytime.
          </p>
        </div>
        <div className="flex flex-wrap gap-[12px]">
          <Link
            href="/quiz"
            className="inline-flex items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040]"
          >
            <span>Find my plan</span>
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
          </Link>
          <Link
            href="/shop"
            className="inline-flex items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black"
          >
            <span>Browse supplements</span>
          </Link>
        </div>
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-[32px] md:gap-[48px]">
      {statusNotice ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-[12px] border border-[#d6d6d6] bg-[#f5f5f5] px-[16px] py-[12px] font-manrope text-[14px] text-black"
        >
          <span>{statusNotice}</span>
          {skippedUndo ? (
            <button
              type="button"
              disabled={busyKey === `${skippedUndo.id}:undo-skip`}
              onClick={() => {
                const target = skippedUndo
                void runMutation(
                  `${target.id}:undo-skip`,
                  () => resumeCustomerSubscription(target.id),
                  (updated) =>
                    `Skip undone. Next box ships ${formatAccountDate(updated.next_renewal_at)}.`,
                  () => setSkippedUndo(null)
                )
              }}
              className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline"
            >
              Undo
            </button>
          ) : null}
        </div>
      ) : null}

      {errorMessage ? (
        <p
          role="alert"
          className="border border-[#ff5247] bg-white px-[16px] py-[12px] font-manrope text-[14px] text-[#c62828]"
        >
          {errorMessage}
        </p>
      ) : null}

      {orderedSubscriptions.map((sub) => {
        const isCancelled = sub.status === "cancelled"
        const isPaused = sub.status === "paused"
        const isSkipped = sub.status === "skipped"
        const isPastDue = sub.status === "past_due"
        const boxTotal = computeSubscriptionTotal(sub, catalogProducts)
        const addressText = sub.shipping_address
          ? formatAddressSummary(sub.shipping_address)
          : customerAddressSummary

        const statusDotColor = isCancelled
          ? "#666666"
          : isPastDue
            ? "#ff5247"
            : isPaused
              ? "#ffe500"
              : "#00e676"

        const statusLabel = isPastDue
          ? "PAYMENT FAILED"
          : isSkipped
            ? "ACTIVE"
            : sub.status.replace("_", " ").toUpperCase()
        const undoInfo = skippedUndo?.id === sub.id ? skippedUndo : null
        const scheduleCopy = isCancelled
          ? `Cancelled${sub.updated_at ? ` on ${formatAccountDate(sub.updated_at)}` : ""}. Your plan is saved.`
          : isPaused
            ? `Paused until ${formatAccountDate(sub.pause_until ?? sub.next_renewal_at)}. We’ll email you a week before it restarts.`
            : isSkipped && undoInfo
              ? `Next box ships ${formatAccountDate(sub.next_renewal_at)}. You skipped the ${undoInfo.oldDateLabel} box.`
              : `Next box ships ${formatAccountDate(sub.next_renewal_at)} · ${formatAccountCurrency(boxTotal, sub.currency_code)}`

        if (isCancelled) {
          return (
            <section
              key={sub.id}
              aria-label={resolvePlanTitle(sub)}
              className="flex flex-col gap-[20px] border border-[#d6d6d6] bg-white p-[20px] md:p-[28px]"
            >
              <div className="flex items-center gap-[12px]">
                <h2 className="min-w-0 flex-1 font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                  {resolvePlanTitle(sub)}
                </h2>
                <span className="inline-flex shrink-0 items-center gap-[6px] bg-[#d6d6d6] px-[8px] py-[4px]">
                  <span
                    aria-hidden="true"
                    className="size-[8px]"
                    style={{ backgroundColor: statusDotColor }}
                  />
                  <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                    {statusLabel}
                  </span>
                </span>
              </div>

              <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666666] md:text-[20px] md:leading-[28px]">
                {scheduleCopy}
              </p>

              <div className="flex flex-col gap-[12px] opacity-55">
                {sub.items.map((item) => {
                  const meta = resolveAccountProductMeta(
                    item.title,
                    catalogProducts
                  )
                  const unitPrice = resolveSubscriptionItemUnitPrice(
                    item,
                    catalogProducts
                  )
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-[14px]"
                    >
                      <div className="relative size-[48px] shrink-0 bg-white">
                        <Image
                          src={meta.thumbnail}
                          alt={item.title}
                          fill
                          sizes="48px"
                          className="object-cover"
                          loading="eager"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                          {item.title}
                        </p>
                        <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                          Qty {item.quantity} · {meta.subtitle}
                        </p>
                      </div>
                      <p className="shrink-0 font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                        {formatAccountCurrency(
                          unitPrice * item.quantity,
                          sub.currency_code
                        )}
                      </p>
                    </div>
                  )
                })}
              </div>

              <div className="flex items-start">
                <button
                  type="button"
                  disabled={busyKey === `${sub.id}:restart`}
                  onClick={() =>
                    void runMutation(
                      `${sub.id}:restart`,
                      () => reactivateCustomerSubscription(sub.id),
                      (updated) =>
                        `Plan restarted. First box ships ${formatAccountDate(updated.next_renewal_at)}.`
                    )
                  }
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:opacity-60 md:w-auto"
                >
                  <span>
                    {busyKey === `${sub.id}:restart`
                      ? "Restarting..."
                      : "Restart plan"}
                  </span>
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
              </div>
            </section>
          )
        }

        const isEditingPause =
          inlineEditor?.id === sub.id && inlineEditor.kind === "pause"
        const isEditingCadence =
          inlineEditor?.id === sub.id && inlineEditor.kind === "cadence"
        const isEditingPayment =
          inlineEditor?.id === sub.id && inlineEditor.kind === "payment"
        const isEditingCancel =
          inlineEditor?.id === sub.id && inlineEditor.kind === "cancel"

        return (
          <section
            key={sub.id}
            aria-label={resolvePlanTitle(sub)}
            className="flex flex-col gap-[20px] bg-[#f5f5f5] p-[20px] md:p-[28px]"
          >
            <div className="flex items-center gap-[12px]">
              <h2 className="min-w-0 flex-1 font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                {resolvePlanTitle(sub)}
              </h2>
              <span className="inline-flex shrink-0 items-center gap-[6px] bg-white px-[8px] py-[4px]">
                <span
                  aria-hidden="true"
                  className="size-[8px]"
                  style={{ backgroundColor: statusDotColor }}
                />
                <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                  {statusLabel}
                </span>
              </span>
            </div>

            {isPastDue ? (
              <div
                role="alert"
                className="border border-[#ff5247] bg-white px-[16px] py-[12px] font-manrope text-[14px] text-black md:text-[16px]"
              >
                {`We couldn’t charge your ${formatSubscriptionPaymentSummary(sub)}. Your box is on hold.`}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-[12px]">
              <p className="font-manrope text-[16px] font-normal leading-[24px] text-black md:text-[20px] md:leading-[28px]">
                {scheduleCopy}
              </p>
              {isSkipped && undoInfo ? (
                <button
                  type="button"
                  disabled={busyKey === `${sub.id}:undo-skip`}
                  onClick={() =>
                    void runMutation(
                      `${sub.id}:undo-skip`,
                      () => resumeCustomerSubscription(sub.id),
                      (updated) =>
                        `Skip undone. Next box ships ${formatAccountDate(updated.next_renewal_at)}.`,
                      () => setSkippedUndo(null)
                    )
                  }
                  className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline md:text-[16px]"
                >
                  Undo
                </button>
              ) : null}
            </div>

            <div className="flex flex-col gap-[12px]">
              {sub.items.map((item) => {
                const meta = resolveAccountProductMeta(
                  item.title,
                  catalogProducts
                )
                const unitPrice = resolveSubscriptionItemUnitPrice(
                  item,
                  catalogProducts
                )
                const timingNote =
                  typeof item.price_rule?.timing_label === "string"
                    ? item.price_rule.timing_label
                    : `Qty ${item.quantity} · ${meta.subtitle}`
                return (
                  <div key={item.id} className="flex items-center gap-[14px]">
                    <div className="relative size-[48px] shrink-0 bg-white">
                      <Image
                        src={meta.thumbnail}
                        alt={item.title}
                        fill
                        sizes="48px"
                        className="object-cover"
                        loading="eager"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                        {item.title}
                      </p>
                      <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                        {timingNote}
                      </p>
                    </div>
                    <p className="shrink-0 font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      {formatAccountCurrency(
                        unitPrice * item.quantity,
                        sub.currency_code
                      )}
                    </p>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-col items-stretch gap-[12px] md:flex-row md:items-start">
              {isPastDue ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentProvider(
                        sub.payment_provider || "pp_stripe_stripe"
                      )
                      setPaymentLast4("")
                      setInlineEditor(
                        isEditingPayment
                          ? null
                          : { id: sub.id, kind: "payment" }
                      )
                    }}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] md:w-auto"
                  >
                    <span>Update payment</span>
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
                  <button
                    type="button"
                    disabled={busyKey === `${sub.id}:retry`}
                    onClick={() =>
                      void runMutation(
                        `${sub.id}:retry`,
                        () => resumeCustomerSubscription(sub.id),
                        (updated) =>
                          `Welcome back. Next box ships ${formatAccountDate(updated.next_renewal_at)}.`
                      )
                    }
                    className="inline-flex w-full cursor-pointer items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black disabled:opacity-60 md:w-auto"
                  >
                    <span>
                      {busyKey === `${sub.id}:retry`
                        ? "Retrying..."
                        : "Try again"}
                    </span>
                  </button>
                </>
              ) : isPaused ? (
                <button
                  type="button"
                  disabled={busyKey === `${sub.id}:resume`}
                  onClick={() =>
                    void runMutation(
                      `${sub.id}:resume`,
                      () => resumeCustomerSubscription(sub.id),
                      (updated) =>
                        `Welcome back. Next box ships ${formatAccountDate(updated.next_renewal_at)}.`
                    )
                  }
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:opacity-60 md:w-auto"
                >
                  <span>
                    {busyKey === `${sub.id}:resume`
                      ? "Resuming..."
                      : "Resume now"}
                  </span>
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
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busyKey === `${sub.id}:skip`}
                    onClick={() => {
                      const oldDateLabel = formatAccountDate(
                        sub.next_renewal_at
                      )
                      const previousRenewalIso = sub.next_renewal_at
                      void runMutation(
                        `${sub.id}:skip`,
                        () => skipCustomerSubscription(sub.id),
                        (updated) =>
                          `Skipped. Next box ships ${formatAccountDate(updated.next_renewal_at)}.`,
                        (updated) =>
                          setSkippedUndo({
                            id: sub.id,
                            oldDateLabel,
                            newDateLabel: formatAccountDate(
                              updated.next_renewal_at
                            ),
                            previousRenewalIso,
                          })
                      )
                    }}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:opacity-60 md:w-auto"
                  >
                    <span>
                      {busyKey === `${sub.id}:skip`
                        ? "Skipping..."
                        : "Skip next box"}
                    </span>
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

                  <button
                    type="button"
                    onClick={() =>
                      setInlineEditor(
                        isEditingPause ? null : { id: sub.id, kind: "pause" }
                      )
                    }
                    className="inline-flex w-full cursor-pointer items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black md:w-auto"
                  >
                    <span>Pause</span>
                  </button>
                </>
              )}
            </div>

            {isEditingPause ? (
              <div className="flex flex-col gap-[12px] border border-[#d6d6d6] bg-white p-[16px]">
                <p className="font-geistMono text-[12px] font-medium uppercase text-black">
                  PAUSE DURATION (UP TO 3 MONTHS)
                </p>
                <div className="flex flex-wrap gap-[8px]">
                  {([1, 2, 3] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPauseMonths(m)}
                      className={`cursor-pointer border px-[14px] py-[8px] font-manrope text-[14px] ${
                        pauseMonths === m
                          ? "border-black bg-black font-bold text-white"
                          : "border-[#d6d6d6] bg-white text-black"
                      }`}
                    >
                      {m} {m === 1 ? "month" : "months"}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-[12px]">
                  <button
                    type="button"
                    disabled={busyKey === `${sub.id}:pause`}
                    onClick={() =>
                      void runMutation(
                        `${sub.id}:pause`,
                        () => pauseCustomerSubscription(sub.id, pauseMonths),
                        (updated) =>
                          `Paused until ${formatAccountDate(updated.pause_until ?? updated.next_renewal_at)}. We’ll email you a week before it restarts.`
                      )
                    }
                    className="cursor-pointer border border-black bg-black px-[20px] py-[10px] font-manrope text-[14px] font-bold text-white"
                  >
                    {busyKey === `${sub.id}:pause`
                      ? "Pausing..."
                      : "Pause subscription"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineEditor(null)}
                    className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline"
                  >
                    CANCEL
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-[20px]">
              <div className="flex flex-col gap-[16px]">
                <h3 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                  Delivery and payment
                </h3>

                <div className="flex flex-col">
                  <div className="flex flex-col gap-[8px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
                    <span className="shrink-0 font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                      DELIVERS
                    </span>
                    <span className="min-w-0 flex-1 font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      Every {sub.cadence_days} days
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCadenceChoice(
                          sub.cadence_days === 60 || sub.cadence_days === 90
                            ? sub.cadence_days
                            : 30
                        )
                        setInlineEditor(
                          isEditingCadence
                            ? null
                            : { id: sub.id, kind: "cadence" }
                        )
                      }}
                      className="w-fit cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                    >
                      CHANGE
                    </button>
                  </div>

                  {isEditingCadence ? (
                    <div className="mb-[16px] flex flex-col gap-[12px] border border-[#d6d6d6] bg-white p-[16px]">
                      <div className="flex flex-wrap gap-[8px]">
                        {([30, 60, 90] as const).map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => setCadenceChoice(days)}
                            className={`cursor-pointer border px-[14px] py-[8px] font-manrope text-[14px] ${
                              cadenceChoice === days
                                ? "border-black bg-black font-bold text-white"
                                : "border-[#d6d6d6] bg-white text-black"
                            }`}
                          >
                            Every {days} days
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-[12px]">
                        <button
                          type="button"
                          disabled={busyKey === `${sub.id}:cadence`}
                          onClick={() =>
                            void runMutation(
                              `${sub.id}:cadence`,
                              () =>
                                updateCustomerSubscriptionCadence(
                                  sub.id,
                                  cadenceChoice
                                ),
                              (updated) =>
                                `Now every ${cadenceChoice} days. Next box ships ${formatAccountDate(updated.next_renewal_at)}.`
                            )
                          }
                          className="cursor-pointer border border-black bg-black px-[20px] py-[10px] font-manrope text-[14px] font-bold text-white"
                        >
                          {busyKey === `${sub.id}:cadence`
                            ? "Saving..."
                            : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setInlineEditor(null)}
                          className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline"
                        >
                          CANCEL
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-[8px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
                    <span className="shrink-0 font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                      PAYMENT
                    </span>
                    <span className="min-w-0 flex-1 font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      {formatSubscriptionPaymentSummary(sub)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentProvider(
                          sub.payment_provider || "pp_stripe_stripe"
                        )
                        setPaymentLast4("")
                        setInlineEditor(
                          isEditingPayment
                            ? null
                            : { id: sub.id, kind: "payment" }
                        )
                      }}
                      className="w-fit cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                    >
                      CHANGE
                    </button>
                  </div>

                  {isEditingPayment ? (
                    <div className="mb-[16px] flex flex-col gap-[12px] border border-[#d6d6d6] bg-white p-[16px]">
                      <div className="grid gap-[12px] md:grid-cols-2">
                        <div className="flex flex-col gap-[6px]">
                          <label
                            htmlFor={`sub-pay-provider-${sub.id}`}
                            className="font-geistMono text-[12px] font-medium uppercase text-black"
                          >
                            PAYMENT PROVIDER
                          </label>
                          <select
                            id={`sub-pay-provider-${sub.id}`}
                            value={paymentProvider}
                            onChange={(e) => setPaymentProvider(e.target.value)}
                            className="border border-[#d6d6d6] bg-white px-[12px] py-[10px] font-manrope text-[14px] text-black outline-none focus:border-black"
                          >
                            <option value="pp_stripe_stripe">Stripe Card</option>
                            <option value="pp_paypal_paypal">PayPal</option>
                            <option value="pp_razorpay_razorpay">Razorpay</option>
                          </select>
                        </div>
                        <div className="flex flex-col gap-[6px]">
                          <label
                            htmlFor={`sub-pay-last4-${sub.id}`}
                            className="font-geistMono text-[12px] font-medium uppercase text-black"
                          >
                            CARD LAST 4 OR TOKEN
                          </label>
                          <input
                            id={`sub-pay-last4-${sub.id}`}
                            type="text"
                            value={paymentLast4}
                            onChange={(e) => setPaymentLast4(e.target.value)}
                            placeholder="e.g. 4242 or pm_card_visa"
                            className="border border-[#d6d6d6] bg-white px-[12px] py-[10px] font-manrope text-[14px] text-black outline-none focus:border-black"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-[12px]">
                        <button
                          type="button"
                          disabled={
                            busyKey === `${sub.id}:payment` ||
                            !paymentLast4.trim()
                          }
                          onClick={() =>
                            void runMutation(
                              `${sub.id}:payment`,
                              () =>
                                updateCustomerSubscriptionPaymentMethod(
                                  sub.id,
                                  paymentProvider,
                                  paymentLast4.trim()
                                ),
                              "Saved. Applies from your next box."
                            )
                          }
                          className="cursor-pointer border border-black bg-black px-[20px] py-[10px] font-manrope text-[14px] font-bold text-white disabled:opacity-60"
                        >
                          {busyKey === `${sub.id}:payment`
                            ? "Saving..."
                            : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setInlineEditor(null)}
                          className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline"
                        >
                          CANCEL
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-[8px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
                    <span className="shrink-0 font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                      ADDRESS
                    </span>
                    <span className="min-w-0 flex-1 font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      {addressText}
                    </span>
                    <button
                      type="button"
                      onClick={onEditAddressRequested}
                      className="w-fit cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                    >
                      CHANGE
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-[6px]">
                <button
                  type="button"
                  onClick={() =>
                    setInlineEditor(
                      isEditingCancel ? null : { id: sub.id, kind: "cancel" }
                    )
                  }
                  className="w-fit cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                >
                  CANCEL SUBSCRIPTION
                </button>
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  You can restart anytime. Your plan stays saved.
                </p>
              </div>

              {isEditingCancel ? (
                <div className="flex flex-col gap-[14px] border border-[#d6d6d6] bg-white p-[16px]">
                  <p className="font-manrope text-[16px] font-semibold text-black">
                    Cancel your plan? You won’t be charged again. Your plan stays saved.
                  </p>
                  <div className="flex flex-col gap-[6px]">
                    <label
                      htmlFor={`cancel-reason-${sub.id}`}
                      className="font-geistMono text-[12px] font-medium uppercase text-[#666666]"
                    >
                      REASON
                    </label>
                    <input
                      id={`cancel-reason-${sub.id}`}
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      className="border border-[#d6d6d6] bg-white px-[12px] py-[10px] font-manrope text-[14px] text-black outline-none focus:border-black"
                    />
                  </div>
                  <div className="flex flex-wrap gap-[8px]">
                    <button
                      type="button"
                      disabled={busyKey === `${sub.id}:cancel`}
                      onClick={() => {
                        const pauseDate = new Date()
                        pauseDate.setMonth(pauseDate.getMonth() + 1)
                        void runMutation(
                          `${sub.id}:cancel`,
                          () =>
                            cancelCustomerSubscription(sub.id, {
                              reason: cancelReason,
                              save_action: "accept_pause",
                              pause_until: pauseDate.toISOString(),
                            }),
                          (updated) =>
                            `Paused until ${formatAccountDate(updated.pause_until ?? updated.next_renewal_at)}. We’ll email you a week before it restarts.`
                        )
                      }}
                      className="cursor-pointer border border-[#d6d6d6] bg-white px-[16px] py-[10px] font-manrope text-[14px] font-bold text-black hover:border-black"
                    >
                      Skip a box or pause instead
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `${sub.id}:cancel`}
                      onClick={() =>
                        void runMutation(
                          `${sub.id}:cancel`,
                          () =>
                            cancelCustomerSubscription(sub.id, {
                              reason: cancelReason,
                              save_action: "confirm",
                            }),
                          "Cancelled. You won’t be charged again."
                        )
                      }
                      className="cursor-pointer border border-black bg-black px-[16px] py-[10px] font-manrope text-[14px] font-bold text-white"
                    >
                      {busyKey === `${sub.id}:cancel`
                        ? "Cancelling..."
                        : "Cancel subscription"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInlineEditor(null)}
                      className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline"
                    >
                      Keep my plan
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        )
      })}
    </div>
  )
}
