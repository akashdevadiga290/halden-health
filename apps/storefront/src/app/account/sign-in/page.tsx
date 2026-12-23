import type { Metadata } from "next"
import { Suspense } from "react"
import { SignInClient } from "@/components/account/sign-in-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Sign In",
  robots: { index: false, follow: false },
}

/**
 * Customer sign-in and account registration page for /account/sign-in.
 */
export default function AccountSignInPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-[1440px] bg-white pb-[72px] pt-[137px] md:pb-[96px] md:pt-[160px] xl:pb-[120px] xl:pt-[187px]" />
      }
    >
      <SignInClient />
    </Suspense>
  )
}
