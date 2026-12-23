"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useCart } from "@/components/cart"
import {
  formatAccountCurrency,
  formatAccountDate,
  formatAddressSummary,
  resolveAccountProductMeta,
  type CustomerOrderRecord,
} from "@/lib/account-data"
import type { ShopProductItem } from "@/lib/shop-catalog"

type OrdersTabProps = {
  orders: CustomerOrderRecord[]
  catalogProducts: ShopProductItem[]
  customerFullName: string
  selectedOrderId: string | null
  onSelectOrder: (orderId: string | null) => void
}

/**
 * Formats an order's display code consistently (`HL-10482` or fallback ID).
 */
function formatOrderCode(order: CustomerOrderRecord): string {
  if (typeof order.display_id === "number") {
    return `HL-${order.display_id}`
  }
  return order.id.toUpperCase()
}

/**
 * Resolves concise fulfillment status labels matching Figma Orders & Order detail views.
 */
function resolveOrderStatusLabel(order: CustomerOrderRecord): string {
  if (order.status === "canceled") {
    return "Cancelled"
  }
  const fulfillment = (order.fulfillment_status || "").toLowerCase()
  if (fulfillment === "delivered") {
    return "Delivered"
  }
  if (fulfillment === "shipped" || fulfillment === "partially_shipped") {
    return "Shipped"
  }
  return "Processing"
}

/**
 * Renders the Figma Orders list tab and individual Order detail view (`<- ALL ORDERS`).
 */
export function AccountOrdersTab({
  orders,
  catalogProducts,
  customerFullName,
  selectedOrderId,
  onSelectOrder,
}: OrdersTabProps) {
  const { addItem, openSideCart } = useCart()
  const [reorderingId, setReorderingId] = React.useState<string | null>(null)
  const [helpOpen, setHelpOpen] = React.useState(false)

  const selectedOrder = React.useMemo(
    () =>
      selectedOrderId
        ? orders.find(
            (order) =>
              order.id === selectedOrderId ||
              String(order.display_id ?? "") === selectedOrderId
          ) ?? null
        : null,
    [orders, selectedOrderId]
  )

  /**
   * Re-adds all line items from a previous order into the customer's active CartDrawer.
   */
  async function handleReorder(order: CustomerOrderRecord) {
    setReorderingId(order.id)
    try {
      for (const item of order.items) {
        const meta = resolveAccountProductMeta(
          item.title,
          catalogProducts,
          item.product_handle,
          item.thumbnail
        )
        const catalogProduct = catalogProducts.find(
          (entry) => entry.handle === meta.handle
        )
        await addItem(
          {
            productId: item.product_id ?? catalogProduct?.id ?? meta.handle,
            variantId: item.variant_id ?? catalogProduct?.variantId,
            handle: meta.handle,
            title: item.title,
            subtitle: meta.subtitle,
            goal: meta.goal,
            thumbnail: meta.thumbnail,
            unitPriceUsd: Number(
              item.unit_price || catalogProduct?.oneTimeUsd || 0
            ),
          },
          {
            purchaseType: "one_time",
            quantity: item.quantity || 1,
          }
        )
      }
      openSideCart()
    } finally {
      setReorderingId(null)
    }
  }

  if (selectedOrder) {
    const orderCode = formatOrderCode(selectedOrder)
    const statusLabel = resolveOrderStatusLabel(selectedOrder)
    const isDelivered = statusLabel === "Delivered"
    const isShipped = isDelivered || statusLabel === "Shipped"
    const deliveryRecipient = [
      customerFullName,
      formatAddressSummary(selectedOrder.shipping_address),
    ]
      .filter(Boolean)
      .join(", ")

    return (
      <div className="flex flex-col gap-[32px] md:gap-[48px]">
        <div className="flex flex-col gap-[12px]">
          <button
            type="button"
            onClick={() => {
              setHelpOpen(false)
              onSelectOrder(null)
            }}
            className="w-fit cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
          >
            &larr; ALL ORDERS
          </button>

          <div className="flex items-center gap-[12px]">
            <h2 className="min-w-0 flex-1 font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
              Order {orderCode}
            </h2>
            <span className="inline-flex shrink-0 items-center gap-[6px] bg-[#f5f5f5] px-[8px] py-[4px]">
              <span
                aria-hidden="true"
                className="size-[8px]"
                style={{
                  backgroundColor: isDelivered ? "#00e676" : "#ffe500",
                }}
              />
              <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                {statusLabel.toUpperCase()}
              </span>
            </span>
          </div>

          <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
            Placed {formatAccountDate(selectedOrder.created_at)}
          </p>
        </div>

        <div className="flex flex-col md:flex-row md:gap-[12px]">
          <div className="flex flex-1 flex-col gap-[4px] border-l-2 border-black py-[12px] pl-[14px] md:border-l-0 md:border-t-2 md:pb-0 md:pl-0 md:pt-[14px]">
            <p className="font-geistMono text-[12px] uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
              &check; PLACED
            </p>
            <p className="font-manrope text-[14px] leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
              {formatAccountDate(selectedOrder.created_at, "day-month")}
            </p>
          </div>

          <div
            className={`flex flex-1 flex-col gap-[4px] border-l-2 py-[12px] pl-[14px] md:border-l-0 md:border-t-2 md:pb-0 md:pl-0 md:pt-[14px] ${
              isShipped ? "border-black" : "border-[#d6d6d6]"
            }`}
          >
            <p
              className={`font-geistMono text-[12px] uppercase leading-[16px] md:text-[16px] md:leading-[24px] ${
                isShipped ? "text-black" : "text-[#666666]"
              }`}
            >
              {isShipped ? <>&check; SHIPPED</> : "SHIPPED"}
            </p>
            <p className="font-manrope text-[14px] leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
              {selectedOrder.shipped_at
                ? `${formatAccountDate(selectedOrder.shipped_at, "day-month")}${
                    selectedOrder.carrier ? ` · ${selectedOrder.carrier}` : ""
                  }`
                : "Preparing shipment"}
            </p>
          </div>

          <div
            className={`flex flex-1 flex-col gap-[4px] border-l-2 py-[12px] pl-[14px] md:border-l-0 md:border-t-2 md:pb-0 md:pl-0 md:pt-[14px] ${
              isDelivered ? "border-black" : "border-[#d6d6d6]"
            }`}
          >
            <p
              className={`font-geistMono text-[12px] uppercase leading-[16px] md:text-[16px] md:leading-[24px] ${
                isDelivered ? "text-black" : "text-[#666666]"
              }`}
            >
              {isDelivered ? <>&check; DELIVERED</> : "DELIVERED"}
            </p>
            <p className="font-manrope text-[14px] leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
              {selectedOrder.delivered_at
                ? formatAccountDate(selectedOrder.delivered_at, "day-month")
                : "Pending delivery"}
            </p>
          </div>
        </div>

        <section aria-label="Items" className="flex flex-col gap-[16px]">
          <div className="flex flex-col gap-[4px]">
            <h3 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
              Items
            </h3>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
              Tell others how they worked for you.
            </p>
          </div>

          <div className="flex flex-col">
            {selectedOrder.items.map((item) => {
              const meta = resolveAccountProductMeta(
                item.title,
                catalogProducts,
                item.product_handle,
                item.thumbnail
              )
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-[12px] border-t border-[#d6d6d6] py-[16px] md:flex-row md:items-center md:gap-[16px]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-[14px]">
                    <div className="relative size-[56px] shrink-0 bg-[#f5f5f5]">
                      <Image
                        src={meta.thumbnail}
                        alt={item.title}
                        fill
                        sizes="56px"
                        className="object-cover"
                        loading="eager"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                        {item.title}
                      </p>
                      <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                        Qty {item.quantity} ·{" "}
                        {formatAccountCurrency(
                          item.unit_price * item.quantity,
                          selectedOrder.currency_code
                        )}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/products/${meta.handle}#reviews`}
                    className="inline-flex w-full items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black md:w-auto"
                  >
                    <span>Write a review</span>
                  </Link>
                </div>
              )
            })}
          </div>
        </section>

        <section
          aria-label="Delivery and payment"
          className="flex flex-col gap-[16px]"
        >
          <h3 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
            Delivery and payment
          </h3>

          <div className="flex flex-col">
            <div className="flex flex-col gap-[4px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
              <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                DELIVERED TO
              </span>
              <span className="min-w-0 flex-1 font-manrope text-[14px] leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {deliveryRecipient || "No address recorded"}
              </span>
            </div>

            <div className="flex flex-col gap-[4px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
              <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                TRACKING
              </span>
              <span className="min-w-0 flex-1 font-manrope text-[14px] leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {selectedOrder.tracking_number
                  ? `${selectedOrder.carrier ? `${selectedOrder.carrier} ` : ""}${selectedOrder.tracking_number}`
                  : "Tracking issued on dispatch"}
              </span>
            </div>

            <div className="flex flex-col gap-[4px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
              <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                PAYMENT STATUS
              </span>
              <span className="min-w-0 flex-1 font-manrope text-[14px] capitalize leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {selectedOrder.payment_status?.replace(/_/g, " ") || "Paid"}
              </span>
            </div>
          </div>
        </section>

        <section aria-label="Total" className="flex flex-col gap-[16px]">
          <h3 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
            Total
          </h3>

          <div className="flex flex-col text-black">
            <div className="flex items-start justify-between py-[10px] font-manrope text-[14px] leading-[20px] md:text-[16px] md:leading-[24px]">
              <span>Subtotal</span>
              <span>
                {formatAccountCurrency(
                  selectedOrder.subtotal,
                  selectedOrder.currency_code
                )}
              </span>
            </div>
            {selectedOrder.discount_total > 0 ? (
              <div className="flex items-start justify-between py-[10px] font-manrope text-[14px] leading-[20px] md:text-[16px] md:leading-[24px]">
                <span>Discounts</span>
                <span>
                  &minus;
                  {formatAccountCurrency(
                    selectedOrder.discount_total,
                    selectedOrder.currency_code
                  )}
                </span>
              </div>
            ) : null}
            <div className="flex items-start justify-between py-[10px] font-manrope text-[14px] leading-[20px] md:text-[16px] md:leading-[24px]">
              <span>Shipping</span>
              <span>
                {selectedOrder.shipping_total > 0
                  ? formatAccountCurrency(
                      selectedOrder.shipping_total,
                      selectedOrder.currency_code
                    )
                  : "Free"}
              </span>
            </div>
            <div className="flex items-start justify-between py-[10px] font-manrope text-[14px] leading-[20px] md:text-[16px] md:leading-[24px]">
              <span>Tax</span>
              <span>
                {formatAccountCurrency(
                  selectedOrder.tax_total,
                  selectedOrder.currency_code
                )}
              </span>
            </div>
            <div className="flex items-start justify-between border-t border-[#d6d6d6] pb-[10px] pt-[16px] font-manrope text-[14px] font-bold leading-[20px] md:text-[16px] md:leading-[24px]">
              <span>Total</span>
              <span>
                {formatAccountCurrency(
                  selectedOrder.total,
                  selectedOrder.currency_code
                )}
              </span>
            </div>
          </div>
        </section>

        <div className="flex flex-col items-stretch gap-[12px] md:flex-row md:items-center">
          <button
            type="button"
            disabled={reorderingId === selectedOrder.id}
            onClick={() => void handleReorder(selectedOrder)}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:opacity-60 md:w-auto"
          >
            <span>
              {reorderingId === selectedOrder.id ? "Adding..." : "Reorder"}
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
            onClick={() => setHelpOpen((prev) => !prev)}
            className="cursor-pointer text-left font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
          >
            GET HELP WITH THIS ORDER
          </button>
        </div>

        {helpOpen ? (
          <div className="flex flex-col gap-[8px] border border-[#d6d6d6] bg-[#f5f5f5] p-[16px]">
            <p className="font-manrope text-[14px] font-bold text-black">
              Support for {orderCode}
            </p>
            <p className="font-manrope text-[14px] text-[#666666]">
              Email support@haldenhealth.com with reference {orderCode}, or browse shipping and return answers on our FAQ page.
            </p>
            <Link
              href="/faq"
              className="w-fit font-geistMono text-[12px] uppercase text-black underline"
            >
              READ SHIPPING &amp; RETURNS FAQ
            </Link>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <section aria-label="Your orders" className="flex flex-col gap-[16px]">
      <div className="flex flex-col gap-[4px]">
        <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
          Your orders
        </h2>
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
          {orders.length} {orders.length === 1 ? "order" : "orders"}
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="flex flex-col gap-[16px] border-t border-[#d6d6d6] pt-[20px]">
          <p className="font-manrope text-[14px] text-[#666666] md:text-[16px]">
            No orders placed yet. Once you complete checkout, your receipts and tracking updates appear here.
          </p>
          <Link
            href="/shop"
            className="inline-flex w-fit items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold text-white transition-colors hover:bg-[#404040]"
          >
            <span>Shop supplements</span>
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
        </div>
      ) : (
        <div className="flex flex-col">
          {orders.map((order) => {
            const statusLabel = resolveOrderStatusLabel(order)
            const orderCode = formatOrderCode(order)
            return (
              <div
                key={order.id}
                className="flex items-center gap-[24px] border-t border-[#d6d6d6] py-[18px]"
              >
                <button
                  type="button"
                  onClick={() => onSelectOrder(order.id)}
                  className="flex min-w-0 flex-1 cursor-pointer flex-col gap-[4px] text-left"
                >
                  <span className="font-manrope text-[14px] font-bold leading-[20px] text-black hover:underline md:text-[16px] md:leading-[24px]">
                    {orderCode} ·{" "}
                    {formatAccountCurrency(order.total, order.currency_code)}
                  </span>
                  <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                    {formatAccountDate(order.created_at, "short")} · {statusLabel}
                  </span>
                </button>

                {statusLabel === "Delivered" ? (
                  <button
                    type="button"
                    disabled={reorderingId === order.id}
                    onClick={() => void handleReorder(order)}
                    className="shrink-0 cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                  >
                    {reorderingId === order.id ? "ADDING..." : "REORDER"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectOrder(order.id)}
                    className="shrink-0 cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                  >
                    TRACK
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
