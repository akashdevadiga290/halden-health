"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { AccountDetailsTab } from "@/components/account/account-details-tab"
import { AccountOrdersTab } from "@/components/account/account-orders-tab"
import { AccountSubscriptionTab } from "@/components/account/account-subscription-tab"
import {
  formatAddressSummary,
  loadAccountDashboardData,
  type AccountDashboardPayload,
  type CustomerSubscriptionRecord,
} from "@/lib/account-data"
import { signOutCustomerSession } from "@/lib/customer-session"

export type AccountTabKey = "subscription" | "orders" | "details"

type AccountPageClientProps = {
  initialTab?: AccountTabKey
  defaultToOrdersIfNoSubscriptions?: boolean
  initialOrderId?: string | null
  initialSubscriptionId?: string
  initialDetailsSection?: "details" | "address" | "password"
  currentPath?: string
}

/**
 * Unified 3-tab Figma Account workspace powering `/account` and matching `/account/*` sub-routes.
 * Redirects unauthenticated visitors to `/account/sign-in` and renders live customer data only.
 */
export function AccountPageClient({
  initialTab = "subscription",
  defaultToOrdersIfNoSubscriptions = false,
  initialOrderId = null,
  initialSubscriptionId,
  initialDetailsSection = "details",
  currentPath = "/account",
}: AccountPageClientProps) {
  const router = useRouter()
  const routerRef = React.useRef(router)
  React.useEffect(() => {
    routerRef.current = router
  }, [router])
  const [activeTab, setActiveTab] = React.useState<AccountTabKey>(initialTab)
  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(
    initialOrderId
  )
  const [detailsSection, setDetailsSection] = React.useState<
    "details" | "address" | "password"
  >(initialDetailsSection)
  const [loading, setLoading] = React.useState(true)
  const [signingOut, setSigningOut] = React.useState(false)
  const [dashboard, setDashboard] =
    React.useState<AccountDashboardPayload | null>(null)

  const refreshDashboard = React.useCallback(async () => {
    const data = await loadAccountDashboardData()
    if (!data.profile.isSignedIn) {
      const encoded = encodeURIComponent(currentPath)
      routerRef.current.replace(`/account/sign-in?redirect=${encoded}`)
      return
    }
    setDashboard(data)
    setLoading(false)
  }, [currentPath])

  React.useEffect(() => {
    let active = true
    void loadAccountDashboardData().then((data) => {
      if (!active) {
        return
      }
      if (!data.profile.isSignedIn) {
        const encoded = encodeURIComponent(currentPath)
        routerRef.current.replace(`/account/sign-in?redirect=${encoded}`)
        return
      }
      setDashboard(data)
      if (defaultToOrdersIfNoSubscriptions && data.subscriptions.length === 0) {
        setActiveTab("orders")
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [currentPath, defaultToOrdersIfNoSubscriptions])

  /**
   * Clears active Medusa session cookies and bearer tokens and returns to the home page.
   */
  async function handleSignOut() {
    setSigningOut(true)
    await signOutCustomerSession()
    router.replace("/")
    router.refresh()
  }

  /**
   * Updates the local subscription list immediately after a mutation completes.
   */
  function handleSubscriptionUpdated(updated: CustomerSubscriptionRecord) {
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            subscriptions: prev.subscriptions.map((sub) =>
              sub.id === updated.id ? updated : sub
            ),
          }
        : prev
    )
  }

  if (loading || !dashboard) {
    return (
      <main className="mx-auto w-full max-w-[1440px] bg-white pb-[72px] pt-[129px] md:pb-[96px] md:pt-[145px] xl:pb-[120px] xl:pt-[163px]">
        <div className="mx-auto flex w-full max-w-[800px] flex-col gap-[24px] px-[16px] md:px-[32px] xl:px-0">
          <div className="h-[50px] w-[220px] animate-pulse bg-[#f5f5f5]" />
          <div className="h-[40px] w-full animate-pulse border-b border-[#d6d6d6]" />
          <div className="h-[260px] w-full animate-pulse bg-[#f5f5f5]" />
        </div>
      </main>
    )
  }

  const greetingName =
    dashboard.profile.firstName ||
    dashboard.profile.email.split("@")[0] ||
    "there"
  const primarySubscription =
    dashboard.subscriptions.find((sub) => sub.status !== "cancelled") ??
    dashboard.subscriptions[0] ??
    null
  const defaultAddressSummary = dashboard.profile.defaultAddress
    ? formatAddressSummary({
        address1: dashboard.profile.defaultAddress.address1,
        address2: dashboard.profile.defaultAddress.address2,
        city: dashboard.profile.defaultAddress.city,
        province: dashboard.profile.defaultAddress.province,
        postalCode: dashboard.profile.defaultAddress.postalCode,
      })
    : "No address saved"

  return (
    <main className="mx-auto w-full max-w-[1440px] bg-white pb-[72px] pt-[129px] md:pb-[96px] md:pt-[145px] xl:pb-[120px] xl:pt-[163px]">
      <div className="mx-auto flex w-full max-w-[800px] flex-col gap-[32px] px-[16px] md:gap-[48px] md:px-[32px] xl:px-0">
        <header className="flex flex-col gap-[16px] md:gap-[24px]">
          <div className="flex items-end justify-between gap-[16px]">
            <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
              Hi, {greetingName}
            </h1>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="shrink-0 cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
            >
              {signingOut ? "SIGNING OUT..." : "SIGN OUT"}
            </button>
          </div>

          <nav
            aria-label="Account sections"
            className="flex gap-[20px] border-b border-[#d6d6d6] md:gap-[32px]"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null)
                setActiveTab("subscription")
              }}
              className={`cursor-pointer pb-[12px] font-manrope text-[14px] font-bold leading-[20px] md:text-[16px] md:leading-[24px] ${
                activeTab === "subscription"
                  ? "border-b-2 border-black text-black"
                  : "text-[#666666] hover:text-black"
              }`}
            >
              Subscription
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null)
                setActiveTab("orders")
              }}
              className={`cursor-pointer pb-[12px] font-manrope text-[14px] font-bold leading-[20px] md:text-[16px] md:leading-[24px] ${
                activeTab === "orders"
                  ? "border-b-2 border-black text-black"
                  : "text-[#666666] hover:text-black"
              }`}
            >
              Orders
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null)
                setDetailsSection("details")
                setActiveTab("details")
              }}
              className={`cursor-pointer pb-[12px] font-manrope text-[14px] font-bold leading-[20px] md:text-[16px] md:leading-[24px] ${
                activeTab === "details"
                  ? "border-b-2 border-black text-black"
                  : "text-[#666666] hover:text-black"
              }`}
            >
              Details
            </button>
          </nav>
        </header>

        {activeTab === "subscription" ? (
          <AccountSubscriptionTab
            subscriptions={dashboard.subscriptions}
            catalogProducts={dashboard.catalogProducts}
            customerAddressSummary={defaultAddressSummary}
            highlightedSubscriptionId={initialSubscriptionId}
            onSubscriptionUpdated={handleSubscriptionUpdated}
            onEditAddressRequested={() => {
              setDetailsSection("address")
              setActiveTab("details")
            }}
          />
        ) : null}

        {activeTab === "orders" ? (
          <AccountOrdersTab
            orders={dashboard.orders}
            catalogProducts={dashboard.catalogProducts}
            customerFullName={dashboard.profile.fullName}
            selectedOrderId={selectedOrderId}
            onSelectOrder={setSelectedOrderId}
          />
        ) : null}

        {activeTab === "details" ? (
          <AccountDetailsTab
            profile={dashboard.profile}
            primarySubscription={primarySubscription}
            latestQuiz={dashboard.latestQuiz}
            initialSection={detailsSection}
            onProfileReloadRequested={refreshDashboard}
            onSubscriptionUpdated={handleSubscriptionUpdated}
          />
        ) : null}
      </div>
    </main>
  )
}
