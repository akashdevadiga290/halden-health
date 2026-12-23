"use client"

import * as React from "react"
import {
  useCart,
  type CadenceDays,
  type PurchaseType,
} from "@/components/cart/cart-provider"
import { PdpFactsAndCards } from "@/components/pdp/pdp-facts-and-cards"
import { PdpGalleryAndBuyBox } from "@/components/pdp/pdp-gallery-and-buybox"
import { PdpStickyAtc } from "@/components/pdp/pdp-sticky-atc"
import { ProductReviewsSection } from "@/components/reviews/product-reviews-section"
import { FaqAccordionSection } from "@/components/shop/faq-accordion-section"
import { ProductCatalogCard } from "@/components/shop/product-catalog-card"
import type { PdpProductDetail } from "@/lib/pdp-catalog"
import type { StoreProductReviewsPayload } from "@/lib/reviews"

/**
 * Interactive PDP shell coordinating Buy Box state (subscribe vs one-time, cadence, qty),
 * sticky Add-to-Cart visibility, clinical facts cards, live verified Reviews, Pairs Well With, and FAQ.
 */
export function PdpPageClient({
  detail,
  initialReviews,
}: {
  detail: PdpProductDetail
  initialReviews: StoreProductReviewsPayload
}) {
  const { addItem } = useCart()
  const [purchaseType, setPurchaseType] =
    React.useState<PurchaseType>("subscription")
  const [cadenceDays, setCadenceDays] = React.useState<CadenceDays>(30)
  const [quantity, setQuantity] = React.useState(1)
  const [stickyVisible, setStickyVisible] = React.useState(false)
  const buyBoxCtaRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const target = buyBoxCtaRef.current
    if (!target || typeof IntersectionObserver === "undefined") {
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setStickyVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0)
      },
      { threshold: 0 }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  /**
   * Adds the currently configured quantity, purchase option, and delivery cadence to Side Cart.
   */
  async function handleAddConfiguredToCart() {
    const { product } = detail
    await addItem(
      {
        productId: product.id,
        variantId: product.variantId,
        handle: product.handle,
        title: product.title,
        subtitle: `${product.servings} servings · ${product.doseSummary}`,
        goal: product.goalLabel,
        unitPriceUsd: product.oneTimeUsd,
        thumbnail: product.thumbnail,
      },
      {
        purchaseType,
        quantity,
        cadenceDays,
      }
    )
  }

  const isDemoReviewData =
    initialReviews.reviews.length > 0
      ? initialReviews.reviews.some((row) => row.is_demo_data)
      : true

  return (
    <div className="flex w-full flex-col bg-white pb-[72px] lg:pb-[88px]">
      <PdpGalleryAndBuyBox
        detail={detail}
        reviewAvg={initialReviews.stats.average_rating}
        reviewCount={initialReviews.stats.review_count}
        isDemoReviewData={isDemoReviewData}
        purchaseType={purchaseType}
        onPurchaseTypeChange={setPurchaseType}
        cadenceDays={cadenceDays}
        onCadenceDaysChange={setCadenceDays}
        quantity={quantity}
        onQuantityChange={setQuantity}
        onAddToCart={() => void handleAddConfiguredToCart()}
        ctaContainerRef={buyBoxCtaRef}
      />

      <PdpFactsAndCards detail={detail} />

      <ProductReviewsSection
        productId={detail.product.id}
        productHandle={detail.product.handle}
        productTitle={detail.product.title}
        productThumbnail={detail.product.thumbnail}
        initialData={initialReviews}
      />

      {/* Pairs well with */}
      {detail.pairsWellWith.length > 0 && (
        <section
          aria-labelledby="pdp-pairs-heading"
          className="mx-auto flex w-full max-w-[1440px] flex-col items-center gap-[32px] px-[16px] py-[40px] sm:px-[32px] sm:py-[48px] lg:p-[60px]"
        >
          <div className="flex w-full flex-col items-center gap-[8px] text-center">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              BUILD A ROUTINE
            </p>
            <h2
              id="pdp-pairs-heading"
              className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
            >
              Pairs well with
            </h2>
          </div>

          <div className="flex w-full flex-wrap items-stretch justify-center gap-[16px] sm:gap-[24px]">
            {detail.pairsWellWith.map((item) => (
              <ProductCatalogCard
                key={item.handle}
                product={item}
                className="w-[calc(50%-8px)] max-w-[272px] sm:w-[272px]"
              />
            ))}
          </div>
        </section>
      )}

      <FaqAccordionSection items={detail.faqs} />

      <PdpStickyAtc
        visible={stickyVisible}
        product={detail.product}
        purchaseType={purchaseType}
        quantity={quantity}
        onQuantityChange={setQuantity}
        reviewAvg={initialReviews.stats.average_rating}
        reviewCount={initialReviews.stats.review_count}
        onAddToCart={() => void handleAddConfiguredToCart()}
      />
    </div>
  )
}
