"use client"

import * as React from "react"
import Image from "next/image"
import { useRouter, useSearchParams } from "next/navigation"
import { VerifyEmailCodeForm } from "@/components/account/verify-email-code-form"
import {
  confirmSignupVerificationCode,
  fetchSignedInCustomer,
  requestCustomerMagicLink,
  requestCustomerPasswordReset,
  requestSignupVerificationCode,
  signInCustomerWithPassword,
} from "@/lib/customer-session"

type AuthViewMode =
  | "sign-in"
  | "sign-up"
  | "verify-email"
  | "forgot"
  | "magic-link"
  | "email-sent"

/**
 * Interactive Figma-faithful Sign in, Create account, Forgot password, and Magic-link request flow.
 */
export function SignInClient() {
  const router = useRouter()
  const routerRef = React.useRef(router)
  React.useEffect(() => {
    routerRef.current = router
  }, [router])
  const searchParams = useSearchParams()

  const redirectTarget = React.useMemo(() => {
    const raw = searchParams.get("redirect")?.trim() ?? ""
    return raw.startsWith("/") && !raw.startsWith("//") ? raw : "/account"
  }, [searchParams])

  const initialMode: AuthViewMode =
    searchParams.get("mode") === "sign-up"
      ? "sign-up"
      : searchParams.get("mode") === "magic-link"
        ? "magic-link"
        : "sign-in"

  const [mode, setMode] = React.useState<AuthViewMode>(initialMode)
  const [sentKind, setSentKind] = React.useState<"magic-link" | "reset">(
    "magic-link"
  )
  const [firstName, setFirstName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [showPassword, setShowPassword] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [resendCooldown, setResendCooldown] = React.useState(0)

  React.useEffect(() => {
    let active = true
    void fetchSignedInCustomer().then((profile) => {
      if (active && profile.isSignedIn) {
        routerRef.current.replace(redirectTarget)
      }
    })
    return () => {
      active = false
    }
  }, [redirectTarget])

  React.useEffect(() => {
    if (resendCooldown <= 0) {
      return
    }
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldown])

  /**
   * Switches between Sign in, Create account, Forgot password, and Email-link views cleanly.
   */
  function switchMode(nextMode: AuthViewMode) {
    setErrorMessage(null)
    setShowPassword(false)
    setMode(nextMode)
  }

  /**
   * Submits Email + Password sign in via Medusa auth and navigates to the target destination.
   */
  async function handleSignInSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setErrorMessage("Enter your email and password.")
      return
    }

    setSubmitting(true)
    setErrorMessage(null)
    try {
      await signInCustomerWithPassword({ email, password })
      router.replace(redirectTarget)
      router.refresh()
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Email or password did not match. Try again or use an email link."
      )
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * Requests a 6-digit email verification code before finalizing a new customer account.
   */
  async function handleSignUpSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!firstName.trim()) {
      setErrorMessage("Enter your first name.")
      return
    }
    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("Enter a valid email address.")
      return
    }
    if (password.length < 8) {
      setErrorMessage("Use at least 8 characters.")
      return
    }

    setSubmitting(true)
    setErrorMessage(null)
    try {
      await requestSignupVerificationCode({ email, firstName })
      setMode("verify-email")
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to send your verification code right now."
      )
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * Verifies the 6-digit sign-up code, creates the Medusa customer account, and signs in.
   */
  async function handleVerifySignupCode(code: string) {
    setSubmitting(true)
    setErrorMessage(null)
    try {
      await confirmSignupVerificationCode({
        email,
        firstName,
        password,
        code,
      })
      router.replace(redirectTarget)
      router.refresh()
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "That code isn’t right. Check your email and try again."
      )
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * Resends a fresh 6-digit verification code for the pending sign-up email address.
   */
  async function handleResendSignupCode() {
    setErrorMessage(null)
    await requestSignupVerificationCode({ email, firstName })
  }

  /**
   * Dispatches either a 15-minute passwordless magic sign-in link or a password reset email.
   */
  async function dispatchEmailAction(kind: "magic-link" | "reset") {
    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("Enter a valid email address.")
      return
    }

    setSubmitting(true)
    setErrorMessage(null)
    try {
      if (kind === "magic-link") {
        await requestCustomerMagicLink({
          email,
          redirectPath: "/account/magic-link",
        })
      } else {
        await requestCustomerPasswordReset(email)
      }
      setSentKind(kind)
      setResendCooldown(30)
      setMode("email-sent")
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to send the email right now."
      )
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * Handles submission of the Forgot password or Sign in with email link form.
   */
  function handleEmailFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void dispatchEmailAction(mode === "forgot" ? "reset" : "magic-link")
  }

  return (
    <main className="mx-auto w-full max-w-[1440px] bg-white pb-[72px] pt-[137px] md:pb-[96px] md:pt-[160px] xl:pb-[120px] xl:pt-[187px]">
      <div className="mx-auto flex w-full justify-center px-[16px] md:px-[32px] xl:px-[60px]">
        <div className="flex w-full max-w-[440px] flex-col gap-[20px] md:border md:border-[#d6d6d6] md:p-[40px]">
          {mode === "sign-in" ? (
            <form
              onSubmit={handleSignInSubmit}
              noValidate
              className="flex flex-col gap-[20px]"
            >
              <div className="flex flex-col gap-[8px]">
                <h1 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                  Sign in
                </h1>
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  Welcome back.
                </p>
              </div>

              <div className="flex flex-col gap-[8px]">
                <label
                  htmlFor="signin-email"
                  className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                >
                  EMAIL
                </label>
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-[#d6d6d6] bg-white px-[16px] py-[14px] font-manrope text-[14px] font-normal leading-[20px] text-black outline-none focus:border-2 focus:border-black md:text-[16px] md:leading-[24px]"
                />
              </div>

              <div className="flex flex-col gap-[8px]">
                <label
                  htmlFor="signin-password"
                  className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                >
                  PASSWORD
                </label>
                <div className="flex items-center gap-[8px] border border-[#d6d6d6] bg-white px-[16px] py-[14px] focus-within:border-2 focus-within:border-black">
                  <input
                    id="signin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••"
                    className="min-w-0 flex-1 bg-transparent font-manrope text-[14px] font-normal leading-[20px] text-black outline-none md:text-[16px] md:leading-[24px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="shrink-0 cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] hover:text-black md:text-[16px] md:leading-[24px]"
                  >
                    {showPassword ? "HIDE" : "SHOW"}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-[12px]">
                <button
                  type="button"
                  onClick={() => switchMode("magic-link")}
                  className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] underline hover:text-black md:text-[14px] md:leading-[20px]"
                >
                  USE EMAIL LINK
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("forgot")}
                  className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                >
                  FORGOT PASSWORD?
                </button>
              </div>

              {errorMessage ? (
                <p
                  role="alert"
                  className="font-manrope text-[14px] leading-[20px] text-[#c62828]"
                >
                  {errorMessage}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{submitting ? "Signing in..." : "Sign in"}</span>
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
              </button>

              <div className="flex flex-wrap items-center gap-[8px] border-t border-[#d6d6d6] pt-[20px]">
                <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  New to Halden?
                </span>
                <button
                  type="button"
                  onClick={() => switchMode("sign-up")}
                  className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                >
                  CREATE AN ACCOUNT
                </button>
              </div>
            </form>
          ) : null}

          {mode === "sign-up" ? (
            <form
              onSubmit={handleSignUpSubmit}
              noValidate
              className="flex flex-col gap-[20px]"
            >
              <div className="flex flex-col gap-[8px]">
                <h1 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                  Create an account
                </h1>
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  Track orders and manage subscriptions in one place.
                </p>
              </div>

              <div className="flex flex-col gap-[8px]">
                <label
                  htmlFor="signup-first-name"
                  className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                >
                  FIRST NAME
                </label>
                <input
                  id="signup-first-name"
                  type="text"
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Your first name"
                  className="w-full border border-[#d6d6d6] bg-white px-[16px] py-[14px] font-manrope text-[14px] font-normal leading-[20px] text-black outline-none focus:border-2 focus:border-black md:text-[16px] md:leading-[24px]"
                />
              </div>

              <div className="flex flex-col gap-[8px]">
                <label
                  htmlFor="signup-email"
                  className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                >
                  EMAIL
                </label>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-[#d6d6d6] bg-white px-[16px] py-[14px] font-manrope text-[14px] font-normal leading-[20px] text-black outline-none focus:border-2 focus:border-black md:text-[16px] md:leading-[24px]"
                />
              </div>

              <div className="flex flex-col gap-[8px]">
                <label
                  htmlFor="signup-password"
                  className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                >
                  PASSWORD
                </label>
                <div className="flex items-center gap-[8px] border border-[#d6d6d6] bg-white px-[16px] py-[14px] focus-within:border-2 focus-within:border-black">
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="min-w-0 flex-1 bg-transparent font-manrope text-[14px] font-normal leading-[20px] text-black outline-none placeholder:text-[#666666] md:text-[16px] md:leading-[24px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="shrink-0 cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] hover:text-black md:text-[16px] md:leading-[24px]"
                  >
                    {showPassword ? "HIDE" : "SHOW"}
                  </button>
                </div>
              </div>

              {errorMessage ? (
                <p
                  role="alert"
                  className="font-manrope text-[14px] leading-[20px] text-[#c62828]"
                >
                  {errorMessage}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{submitting ? "Creating account..." : "Create account"}</span>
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
              </button>

              <div className="flex flex-wrap items-center gap-[8px] border-t border-[#d6d6d6] pt-[20px]">
                <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  Already have an account?
                </span>
                <button
                  type="button"
                  onClick={() => switchMode("sign-in")}
                  className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                >
                  SIGN IN
                </button>
              </div>
            </form>
          ) : null}

          {mode === "verify-email" ? (
            <VerifyEmailCodeForm
              email={email.trim()}
              purpose="signup"
              submitting={submitting}
              errorMessage={errorMessage}
              onVerify={handleVerifySignupCode}
              onResend={handleResendSignupCode}
              onChangeEmail={() => switchMode("sign-up")}
            />
          ) : null}

          {mode === "forgot" || mode === "magic-link" ? (
            <form
              onSubmit={handleEmailFormSubmit}
              noValidate
              className="flex flex-col gap-[20px]"
            >
              <div className="flex flex-col gap-[8px]">
                <h1 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                  {mode === "forgot" ? "Reset password" : "Email sign-in link"}
                </h1>
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  {mode === "forgot"
                    ? "Enter your account email and we will send a password reset link."
                    : "Enter your email for a single-use 15-minute sign-in link."}
                </p>
              </div>

              <div className="flex flex-col gap-[8px]">
                <label
                  htmlFor="email-link-address"
                  className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                >
                  EMAIL
                </label>
                <input
                  id="email-link-address"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-[#d6d6d6] bg-white px-[16px] py-[14px] font-manrope text-[14px] font-normal leading-[20px] text-black outline-none focus:border-2 focus:border-black md:text-[16px] md:leading-[24px]"
                />
              </div>

              {errorMessage ? (
                <p
                  role="alert"
                  className="font-manrope text-[14px] leading-[20px] text-[#c62828]"
                >
                  {errorMessage}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>
                  {submitting
                    ? "Sending..."
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Send sign-in link"}
                </span>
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
              </button>

              <div className="flex flex-wrap items-center gap-[8px] border-t border-[#d6d6d6] pt-[20px]">
                <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  Remember your password?
                </span>
                <button
                  type="button"
                  onClick={() => switchMode("sign-in")}
                  className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                >
                  SIGN IN
                </button>
              </div>
            </form>
          ) : null}

          {mode === "email-sent" ? (
            <div className="flex flex-col gap-[20px]">
              <div className="flex flex-col gap-[8px]">
                <h1 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                  Check your email
                </h1>
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  {sentKind === "magic-link"
                    ? `We sent a single-use sign-in link to ${email.trim()}. Open it within 15 minutes to sign in.`
                    : `If an account exists for ${email.trim()}, we sent instructions to reset your password.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
                <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  Didn&apos;t get it? Check spam, or
                </span>
                {resendCooldown > 0 ? (
                  <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] md:text-[16px] md:leading-[24px]">
                    RESEND IN 0:{String(resendCooldown).padStart(2, "0")}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void dispatchEmailAction(sentKind)}
                    className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                  >
                    RESEND LINK
                  </button>
                )}
              </div>

              {errorMessage ? (
                <p
                  role="alert"
                  className="font-manrope text-[14px] leading-[20px] text-[#c62828]"
                >
                  {errorMessage}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-[8px] border-t border-[#d6d6d6] pt-[20px]">
                <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                  Wrong email?
                </span>
                <button
                  type="button"
                  onClick={() =>
                    switchMode(sentKind === "magic-link" ? "magic-link" : "forgot")
                  }
                  className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
                >
                  CHANGE IT
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  )
}
