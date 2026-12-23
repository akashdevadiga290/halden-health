"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useCart } from "@/components/cart/cart-provider"
import { cn } from "@/lib/cn"
import { HEALTH_GOALS } from "@/lib/goals"
import { SearchModal } from "./search-modal"

/**
 * Promo announcement bar matching the Figma Top Mast design (mobile, tablet, desktop).
 */
export function TopMastBar() {
  return (
    <div
      role="region"
      aria-label="Promotional announcement"
      className="flex w-full items-center justify-center bg-black p-[8px]"
    >
      <p className="font-geistMono text-center text-[14px] font-normal uppercase leading-[1.2] tracking-[-0.28px] text-[var(--mast-text)] min-[430px]:whitespace-nowrap sm:text-[16px] sm:tracking-[-0.32px]">
        {"// Use code WELCOME10 & get 10% off on your order"}
      </p>
    </div>
  )
}

/**
 * Global sticky navigation header matching Figma desktop, tablet, and mobile states:
 * boxed [HALDEN] wordmark, SHOP dropdown mega-menu with hover/click support,
 * QUIZ and SCIENCE links with #404040 hover surfaces, Search overlay trigger,
 * Account link, mobile menu drawer, and live Cart drawer trigger with count badge.
 */
export function Header() {
  const { totals, openSideCart } = useCart()
  const [shopOpen, setShopOpen] = React.useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)
  const [mobileShopExpanded, setMobileShopExpanded] = React.useState(false)
  const [searchOpen, setSearchOpen] = React.useState(false)

  const headerRef = React.useRef<HTMLElement>(null)
  const hoverCloseTimer = React.useRef<number | null>(null)

  /**
   * Cancels any scheduled hover-close timeout so moving from SHOP into the panel stays open.
   */
  function cancelHoverClose() {
    if (hoverCloseTimer.current !== null) {
      window.clearTimeout(hoverCloseTimer.current)
      hoverCloseTimer.current = null
    }
  }

  /**
   * Schedules Shop mega-menu close on pointer leave so subtle pointer travel does not flicker.
   */
  function scheduleHoverClose() {
    cancelHoverClose()
    hoverCloseTimer.current = window.setTimeout(() => {
      setShopOpen(false)
    }, 150)
  }

  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShopOpen(false)
        setMobileMenuOpen(false)
      }
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target as Node)
      ) {
        setShopOpen(false)
        setMobileMenuOpen(false)
      }
    }

    function handleOpenSearchEvent() {
      setShopOpen(false)
      setMobileMenuOpen(false)
      setSearchOpen(true)
    }

    document.addEventListener("keydown", handleKeyDown)
    document.addEventListener("mousedown", handleClickOutside)
    window.addEventListener("halden:open-search", handleOpenSearchEvent)
    return () => {
      cancelHoverClose()
      document.removeEventListener("keydown", handleKeyDown)
      document.removeEventListener("mousedown", handleClickOutside)
      window.removeEventListener("halden:open-search", handleOpenSearchEvent)
    }
  }, [])

  return (
    <>
      <TopMastBar />
      <header
        ref={headerRef}
        className="sticky top-0 z-40 w-full bg-canvas/85 backdrop-blur-sm"
      >
        <div className="relative mx-auto flex h-[64px] w-full max-w-[1200px] items-center justify-between px-[16px] py-[8px] lg:h-[72px]">
          <div className="flex min-w-0 flex-1 items-center">
            <Link
              href="/"
              aria-label="Halden home"
              onClick={() => {
                setShopOpen(false)
                setMobileMenuOpen(false)
              }}
              className="inline-flex shrink-0 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              <Image
                src="/images/nav/halden-logo.svg"
                alt="HALDEN"
                width={150}
                height={48}
                unoptimized
                priority
                className="h-[48px] w-[150px]"
                loading="eager"
              />
            </Link>
          </div>

          <nav
            aria-label="Primary"
            className="hidden min-w-0 flex-1 items-center justify-center sm:flex sm:gap-[4px] lg:gap-[12px]"
          >
            <div
              onMouseEnter={() => {
                cancelHoverClose()
                setShopOpen(true)
              }}
              onMouseLeave={scheduleHoverClose}
            >
              <button
                type="button"
                aria-expanded={shopOpen}
                aria-controls="desktop-shop-menu"
                onClick={() => setShopOpen((prev) => !prev)}
                className={cn(
                  "flex items-center gap-[6px] px-[8px] py-[4px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#e5e5e5] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                  shopOpen ? "bg-[#404040]" : "bg-black hover:bg-[#404040]"
                )}
              >
                <span>SHOP</span>
                <Image
                  src="/images/nav/chevron-down.svg"
                  alt=""
                  width={10}
                  height={6}
                  unoptimized
                  aria-hidden="true"
                  className={cn(
                    "h-[4px] w-[8px] transition-transform duration-150",
                    shopOpen && "rotate-180"
                  )}
                  loading="eager"
                />
              </button>
            </div>

            <Link
              href="/quiz"
              onClick={() => setShopOpen(false)}
              className="flex items-center justify-center bg-black px-[8px] py-[4px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#e5e5e5] transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              QUIZ
            </Link>

            <Link
              href="/science"
              onClick={() => setShopOpen(false)}
              className="flex items-center justify-center bg-black px-[8px] py-[4px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#e5e5e5] transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              SCIENCE
            </Link>
          </nav>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-[6px] lg:gap-[12px]">
            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex size-[36px] shrink-0 items-center justify-center bg-black p-[6px] transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:hidden"
            >
              <Image
                src={
                  mobileMenuOpen
                    ? "/images/nav/menu-close.svg"
                    : "/images/nav/menu.svg"
                }
                alt=""
                width={24}
                height={24}
                unoptimized
                aria-hidden="true"
                className="size-[24px]"
                loading="eager"
              />
            </button>

            <button
              type="button"
              aria-label="Search supplements, ingredients, or goals"
              onClick={() => {
                setShopOpen(false)
                setMobileMenuOpen(false)
                setSearchOpen(true)
              }}
              className="flex size-[36px] shrink-0 items-center justify-center bg-black p-[6px] transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:size-[44px] lg:size-[56px] lg:p-[12px]"
            >
              <Image
                src="/images/nav/search-mobile.svg"
                alt=""
                width={24}
                height={24}
                unoptimized
                aria-hidden="true"
                className="block size-[24px] sm:hidden"
                loading="eager"
              />
              <Image
                src="/images/nav/search.svg"
                alt=""
                width={32}
                height={32}
                unoptimized
                aria-hidden="true"
                className="hidden size-[32px] sm:block"
                loading="eager"
              />
            </button>

            <Link
              href="/account"
              aria-label="Account"
              onClick={() => setShopOpen(false)}
              className="hidden size-[44px] shrink-0 items-center justify-center bg-black p-[6px] transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:flex lg:size-[56px] lg:p-[12px]"
            >
              <Image
                src="/images/nav/account.svg"
                alt=""
                width={32}
                height={32}
                unoptimized
                aria-hidden="true"
                className="size-[32px]"
                loading="eager"
              />
            </Link>

            <button
              type="button"
              aria-label={`Cart, ${totals.itemCount} items`}
              onClick={() => {
                setShopOpen(false)
                setMobileMenuOpen(false)
                openSideCart()
              }}
              className="relative flex size-[36px] shrink-0 items-center justify-center bg-black p-[6px] transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:size-[44px] lg:size-[56px] lg:p-[12px]"
            >
              <Image
                src="/images/nav/cart-mobile.svg"
                alt=""
                width={24}
                height={24}
                unoptimized
                aria-hidden="true"
                className="block size-[24px] sm:hidden"
                loading="eager"
              />
              <Image
                src="/images/nav/cart.svg"
                alt=""
                width={32}
                height={32}
                unoptimized
                aria-hidden="true"
                className="hidden size-[32px] sm:block"
                loading="eager"
              />
              {totals.itemCount > 0 ? (
                <span className="absolute right-0 top-0 flex h-[20px] min-w-[20px] items-center justify-center bg-white px-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black sm:h-[24px] sm:min-w-[24px] sm:text-[16px] sm:leading-[24px]">
                  {totals.itemCount}
                </span>
              ) : null}
            </button>
          </div>

          {shopOpen ? (
            <div
              id="desktop-shop-menu"
              onMouseEnter={cancelHoverClose}
              onMouseLeave={scheduleHoverClose}
              className="absolute left-1/2 top-full z-50 hidden w-[min(625px,calc(100vw-16px))] -translate-x-1/2 bg-black px-[40px] py-[20px] shadow-2xl sm:block lg:w-[min(1184px,calc(100vw-16px))] lg:px-[60px]"
            >
              <div className="grid grid-cols-2 gap-x-[36px] gap-y-[32px] lg:grid-cols-4 lg:gap-x-[32px] lg:gap-y-[36px]">
                {HEALTH_GOALS.map((goal) => (
                  <Link
                    key={goal.slug}
                    href={`/goals/${goal.slug}`}
                    onClick={() => setShopOpen(false)}
                    className="group flex flex-col items-start gap-[6px] border-t border-white pb-[32px] pt-[20px] transition-colors hover:border-accent-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                  >
                    <div className="flex w-full items-center justify-between pr-[16px]">
                      <div className="flex min-w-0 flex-1 items-center gap-[4px]">
                        <span
                          aria-hidden="true"
                          className="size-[16px] shrink-0"
                          style={{ backgroundColor: goal.colorHex }}
                        />
                        <span className="truncate font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#e5e5e5]">
                          {goal.label}
                        </span>
                      </div>
                      <Image
                        src="/images/nav/arrow-right.svg"
                        alt=""
                        width={12}
                        height={10}
                        unoptimized
                        aria-hidden="true"
                        className="h-[8px] w-[10px] shrink-0 transition-transform duration-150 group-hover:translate-x-1"
                        loading="eager"
                      />
                    </div>
                    <p className="w-full font-manrope text-[16px] font-normal leading-[24px] text-[#cccccc]">
                      {goal.description}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {mobileMenuOpen ? (
            <div
              id="mobile-nav-menu"
              className="absolute left-1/2 top-full z-50 flex w-[calc(100vw-16px)] max-w-[344px] -translate-x-1/2 flex-col gap-[16px] bg-black px-[16px] pb-[24px] pt-[16px] shadow-2xl sm:hidden"
            >
              <nav
                aria-label="Mobile menu"
                className="flex w-full flex-col gap-[16px]"
              >
                <Link
                  href="/account"
                  onClick={() => setMobileMenuOpen(false)}
                  className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#e5e5e5] transition-colors hover:text-white"
                >
                  PROFILE
                </Link>
                <Link
                  href="/quiz"
                  onClick={() => setMobileMenuOpen(false)}
                  className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#e5e5e5] transition-colors hover:text-white"
                >
                  QUIZ
                </Link>
                <Link
                  href="/science"
                  onClick={() => setMobileMenuOpen(false)}
                  className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#e5e5e5] transition-colors hover:text-white"
                >
                  SCIENCE
                </Link>
                <button
                  type="button"
                  aria-expanded={mobileShopExpanded}
                  onClick={() => setMobileShopExpanded((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-[6px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#e5e5e5]"
                >
                  <span>SHOP</span>
                  <Image
                    src="/images/nav/chevron-down.svg"
                    alt=""
                    width={10}
                    height={6}
                    unoptimized
                    aria-hidden="true"
                    className={cn(
                      "h-[4px] w-[8px] transition-transform duration-150",
                      mobileShopExpanded && "rotate-180"
                    )}
                    loading="eager"
                  />
                </button>
              </nav>

              {mobileShopExpanded ? (
                <div className="flex w-full flex-col gap-[16px]">
                  {HEALTH_GOALS.map((goal) => (
                    <Link
                      key={goal.slug}
                      href={`/goals/${goal.slug}`}
                      onClick={() => {
                        setMobileMenuOpen(false)
                        setMobileShopExpanded(false)
                      }}
                      className="flex w-full flex-col gap-[6px] border-t border-white py-[12px]"
                    >
                      <div className="flex w-full items-center justify-between pr-[16px]">
                        <div className="flex min-w-0 flex-1 items-center gap-[4px]">
                          <span
                            aria-hidden="true"
                            className="size-[16px] shrink-0"
                            style={{ backgroundColor: goal.colorHex }}
                          />
                          <span className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-[#e5e5e5]">
                            {goal.label}
                          </span>
                        </div>
                        <Image
                          src="/images/nav/arrow-right.svg"
                          alt=""
                          width={12}
                          height={10}
                          unoptimized
                          aria-hidden="true"
                          className="h-[8px] w-[10px] shrink-0"
                          loading="eager"
                        />
                      </div>
                      <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#cccccc]">
                        {goal.description}
                      </p>
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      <SearchModal open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  )
}
