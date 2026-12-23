"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { verifyCustomerMagicLinkToken } from "@/lib/customer-session"

/**
 * Client verifier for `/account/magic-link?token=...`, exchanging the single-use token
 * against `POST /store/auth/magic-link/verify` and persisting the customer session.
 */
export function MagicLinkClient({ token }: { token?: string }) {
  const router = useRouter()
  const [status, setStatus] = React.useState<"verifying" | "success" | "error">(
    token ? "verifying" : "error"
  )
  const [message, setMessage] = React.useState<string>(
    token
      ? "Verifying your single-use sign-in link..."
      : "This sign-in link is missing a token or has expired."
  )

  React.useEffect(() => {
    if (!token) {
      return
    }
    let cancelled = false

    void verifyCustomerMagicLinkToken(token)
      .then(() => {
        if (cancelled) {
          return
        }
        setStatus("success")
        setMessage("Signed in. Taking you to your account...")
        router.replace("/account")
        router.refresh()
      })
      .catch((err) => {
        if (cancelled) {
          return
        }
        setStatus("error")
        setMessage(
          err instanceof Error
            ? err.message
            : "Sign-in link is invalid or has expired."
        )
      })

    return () => {
      cancelled = true
    }
  }, [router, token])

  return (
    <main className="mx-auto w-full max-w-[1440px] bg-white pb-[72px] pt-[137px] md:pb-[96px] md:pt-[160px] xl:pb-[120px] xl:pt-[187px]">
      <div className="mx-auto flex w-full justify-center px-[16px] md:px-[32px] xl:px-[60px]">
        <div className="flex w-full max-w-[440px] flex-col gap-[20px] md:border md:border-[#d6d6d6] md:p-[40px]">
          <div className="flex flex-col gap-[8px]">
            <p className="font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:text-[16px] md:leading-[24px]">
              {status === "verifying"
                ? "VERIFYING"
                : status === "success"
                  ? "SIGNED IN"
                  : "LINK EXPIRED"}
            </p>
            <h1 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
              {status === "verifying"
                ? "Signing you in"
                : status === "success"
                  ? "Welcome back"
                  : "Link unavailable"}
            </h1>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
              {message}
            </p>
          </div>

          {status === "error" ? (
            <Link
              href="/account/sign-in?mode=magic-link"
              className="inline-flex w-full items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040]"
            >
              <span>Request a new sign-in link</span>
              <Image
                src="/images/icons/arrow-white.svg"
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px] shrink-0"
                loading="eager"
              />
            </Link>
          ) : (
            <Link
              href="/account"
              className="inline-flex w-full items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black"
            >
              <span>Continue to account</span>
            </Link>
          )}
        </div>
      </div>
    </main>
  )
}
