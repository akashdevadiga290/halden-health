import Image from "next/image"
import Link from "next/link"
import { NewsletterForm } from "./newsletter-form"

type FooterColumn = {
  heading: string
  links: { label: string; href: string }[]
  colSpanMobile?: boolean
}

type SocialItem = {
  label: string
  href: string
  desktopIcon: string
  mobileIcon: string
}

const FOOTER_COLUMNS: FooterColumn[] = [
  {
    heading: "SHOP",
    links: [
      { label: "Shop by goal", href: "/shop" },
      { label: "Best sellers", href: "/shop?sort=best-sellers" },
      { label: "Find my plan", href: "/quiz" },
    ],
  },
  {
    heading: "SUPPORT",
    links: [
      { label: "Subscriptions", href: "/account/subscriptions" },
      { label: "Questions", href: "/faq" },
    ],
  },
  {
    heading: "THE STANDARD",
    colSpanMobile: true,
    links: [
      { label: "How we grade evidence", href: "/science/how-we-grade" },
      { label: "Batch certificates", href: "/batch" },
      { label: "Interaction checker", href: "/interactions" },
    ],
  },
]

const SOCIAL_LINKS: SocialItem[] = [
  {
    label: "Halden on LinkedIn",
    href: "https://www.linkedin.com",
    desktopIcon: "/images/footer/social-linkedin.svg",
    mobileIcon: "/images/footer/social-linkedin-mobile.svg",
  },
  {
    label: "Halden on Instagram",
    href: "https://www.instagram.com",
    desktopIcon: "/images/footer/social-instagram.svg",
    mobileIcon: "/images/footer/social-instagram-mobile.svg",
  },
  {
    label: "Halden on YouTube",
    href: "https://www.youtube.com",
    desktopIcon: "/images/footer/social-youtube.svg",
    mobileIcon: "/images/footer/social-youtube-mobile.svg",
  },
  {
    label: "Halden on Facebook",
    href: "https://www.facebook.com",
    desktopIcon: "/images/footer/social-facebook.svg",
    mobileIcon: "/images/footer/social-facebook-mobile.svg",
  },
]

/**
 * Global responsive bento footer matching the Figma Desktop, Tablet, and Mobile specifications.
 */
export function Footer() {
  return (
    <footer className="relative w-full overflow-hidden">
      <Image
        src="/images/footer/footer-bg.webp"
        alt=""
        fill
        unoptimized
        aria-hidden="true"
        className="pointer-events-none select-none object-cover"
        loading="eager"
      />

      <div className="relative z-10 flex w-full flex-col gap-[8px] p-[8px]">
        <div className="grid grid-cols-[1.21fr_1fr] gap-[8px] sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex h-[88px] items-center justify-center bg-black px-[12px] py-[16px] backdrop-blur-[4px] sm:h-[120px] sm:p-[24px] lg:h-auto lg:min-h-[168px] lg:p-[32px]">
            <Link
              href="/"
              aria-label="Halden home"
              className="flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              <Image
                src="/images/footer/halden-wordmark-mobile.svg"
                alt="Halden"
                width={148}
                height={47}
                unoptimized
                className="block h-auto w-[148px] max-w-full sm:hidden"
                loading="eager"
              />
              <Image
                src="/images/footer/halden-wordmark-tablet.svg"
                alt="Halden"
                width={223}
                height={71}
                unoptimized
                className="hidden h-auto w-[223px] max-w-full sm:block lg:hidden"
                loading="eager"
              />
              <Image
                src="/images/footer/halden-wordmark-desktop.svg"
                alt="Halden"
                width={257}
                height={82}
                unoptimized
                className="hidden h-auto w-[257px] max-w-full lg:block"
                loading="eager"
              />
            </Link>
          </div>

          <div className="flex h-[88px] items-center justify-center bg-black px-[12px] py-[16px] backdrop-blur-[4px] sm:h-[120px] sm:p-[24px] lg:h-auto lg:min-h-[168px] lg:p-[32px]">
            <nav
              aria-label="Social links"
              className="flex items-center justify-center gap-[4px] sm:gap-[8px]"
            >
              {SOCIAL_LINKS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label={item.label}
                  className="inline-flex shrink-0 items-center justify-center opacity-90 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                >
                  <Image
                    src={item.mobileIcon}
                    alt=""
                    width={24}
                    height={24}
                    unoptimized
                    aria-hidden="true"
                    className="block size-[24px] sm:hidden"
                    loading="eager"
                  />
                  <Image
                    src={item.desktopIcon}
                    alt=""
                    width={32}
                    height={32}
                    unoptimized
                    aria-hidden="true"
                    className="hidden size-[32px] sm:block"
                    loading="eager"
                  />
                </a>
              ))}
            </nav>
          </div>

          <div className="col-span-2 flex flex-col justify-center bg-black p-[20px] backdrop-blur-[4px] sm:p-[24px] lg:col-span-1 lg:p-[32px]">
            <NewsletterForm />
          </div>
        </div>

        <nav
          aria-label="Footer navigation"
          className="grid grid-cols-2 gap-[8px] sm:grid-cols-[172fr_167fr_270fr] lg:grid-cols-3"
        >
          {FOOTER_COLUMNS.map((column) => (
            <div
              key={column.heading}
              className={`flex flex-col items-start bg-black p-[20px] backdrop-blur-[4px] sm:px-[24px] sm:py-[60px] lg:px-[32px] ${
                column.colSpanMobile ? "col-span-2 sm:col-span-1" : ""
              }`}
            >
              <div className="flex w-full flex-col items-start gap-[9px]">
                <p className="w-full font-geistMono text-[12px] font-normal uppercase leading-[16px] text-accent-focus sm:text-[16px] sm:leading-[24px]">
                  {column.heading}
                </p>
                <ul className="flex w-full flex-col gap-[9px]">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="font-manrope text-[14px] font-normal leading-[20px] text-white transition-colors hover:text-accent-focus focus-visible:text-accent-focus focus-visible:outline-none sm:text-[16px] sm:leading-[24px]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </nav>

        <div className="flex w-full items-center justify-center gap-[10px] bg-black px-[12px] py-[20px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[var(--footer-muted)] backdrop-blur-[4px] sm:gap-[16px] sm:px-[24px] sm:text-[16px] sm:leading-[1.3] lg:px-[16px]">
          <span className="whitespace-nowrap">Built by Kalvec</span>
          <span aria-hidden="true">|</span>
          <span className="whitespace-nowrap">All right reserved.</span>
        </div>
      </div>
    </footer>
  )
}
