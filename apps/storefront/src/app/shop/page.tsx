import * as React from "react"
import type { Metadata } from "next"
import { ShopCatalogClient } from "@/components/shop/shop-catalog-client"
import { fetchShopCatalog } from "@/lib/shop-catalog"

export const revalidate = 3600

export const metadata: Metadata = {
  title: "All Products | Shop Halden Health",
  description:
    "Browse all 40 Halden Health supplements with live filtering by health goal, evidence grade, format, diet, price, and availability.",
}

/**
 * Static Shop All storefront page populated with live Medusa catalog data and
 * URL-synced client filtering across Desktop, Tablet, and Mobile viewports.
 */
export default async function ShopPage() {
  const products = await fetchShopCatalog()

  return (
    <React.Suspense
      fallback={
        <div className="mx-auto w-full max-w-[1200px] px-[16px] py-[48px] font-geistMono text-[14px] uppercase text-[#666] sm:px-[32px] lg:px-[60px]">
          Loading catalog...
        </div>
      }
    >
      <ShopCatalogClient initialProducts={products} />
    </React.Suspense>
  )
}
