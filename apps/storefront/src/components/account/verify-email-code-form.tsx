"use client"

import * as React from "react"
import Image from "next/image"

type VerifyEmailCodeFormProps = {
  email: string
  purpose: "signup" | "email_change"
  submitting?: boolean
  errorMessage?: string | null
  initialCooldownSeconds?: number
  onVerify: (code: string) => Promise<void> | void
  onResend: () => Promise<void> | void
  onChangeEmail: () => void
}

/**
 * Reusable Figma 6-box email verification code form (`Check your email`) used by
 * both account registration and email address changes on Account Details.
 */
export function VerifyEmailCodeForm({
  email,
  purpose,
  submitting = false,
  errorMessage = null,
  initialCooldownSeconds = 30,
  onVerify,
  onResend,
  onChangeEmail,
}: VerifyEmailCodeFormProps) {
  const [digits, setDigits] = React.useState<string[]>([
    "",
    "",
    "",
    "",
    "",
    "",
  ])
  const [localError, setLocalError] = React.useState<string | null>(null)
  const [cooldown, setCooldown] = React.useState(initialCooldownSeconds)
  const [resending, setResending] = React.useState(false)
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([])

  React.useEffect(() => {
    if (cooldown <= 0) {
      return
    }
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  /**
   * Updates one digit cell and advances focus to the next empty input box.
   */
  function handleDigitChange(index: number, rawValue: string) {
    const numeric = rawValue.replace(/\D/g, "")
    if (numeric.length > 1) {
      const next = [...digits]
      for (let offset = 0; offset < 6 && offset < numeric.length; offset += 1) {
        const targetIndex = Math.min(5, index + offset)
        next[targetIndex] = numeric[offset]
      }
      setDigits(next)
      setLocalError(null)
      const focusIdx = Math.min(5, index + numeric.length)
      inputRefs.current[focusIdx]?.focus()
      return
    }

    const next = [...digits]
    next[index] = numeric
    setDigits(next)
    setLocalError(null)
    if (numeric && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  /**
   * Moves focus backward cleanly when pressing Backspace on an empty digit box.
   */
  function handleKeyDown(
    index: number,
    event: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
    if (event.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
    if (event.key === "ArrowRight" && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  /**
   * Handles pasting a full 6-digit verification code from the clipboard.
   */
  function handlePaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6)
    if (!pasted) {
      return
    }
    event.preventDefault()
    const next = ["", "", "", "", "", ""]
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i]
    }
    setDigits(next)
    setLocalError(null)
    inputRefs.current[Math.min(5, pasted.length)]?.focus()
  }

  /**
   * Validates that all 6 digits are entered before invoking the verification callback.
   */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = digits.join("")
    if (code.length !== 6) {
      setLocalError("Enter all 6 digits from your email.")
      return
    }
    setLocalError(null)
    void onVerify(code)
  }

  /**
   * Triggers resend callback and restarts the 30-second countdown timer.
   */
  async function handleResendClick() {
    setResending(true)
    setLocalError(null)
    try {
      await onResend()
      setCooldown(30)
      setDigits(["", "", "", "", "", ""])
      inputRefs.current[0]?.focus()
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Unable to resend code."
      )
    } finally {
      setResending(false)
    }
  }

  const displayedError = errorMessage || localError

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex w-full flex-col gap-[20px]"
    >
      <div className="flex flex-col gap-[8px]">
        <h1 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
          Check your email
        </h1>
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
          {purpose === "email_change"
            ? `We’ve sent a 6-digit verification code to ${email}. Enter it below to confirm your new email address.`
            : `We’ve sent a 6-digit verification code to ${email}. Enter it below to finish creating your account.`}
        </p>
      </div>

      <div className="flex flex-col gap-[8px]">
        <label
          htmlFor="verify-digit-0"
          className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
        >
          VERIFICATION CODE
        </label>
        <div className="flex items-start gap-[8px]">
          {digits.map((digit, index) => (
            <input
              key={index}
              id={`verify-digit-${index}`}
              ref={(el) => {
                inputRefs.current[index] = el
              }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              aria-label={`Verification digit ${index + 1}`}
              maxLength={6}
              value={digit}
              onChange={(e) => handleDigitChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={handlePaste}
              className="h-[56px] w-full min-w-0 flex-1 border border-[#d6d6d6] bg-white text-center font-manrope text-[28px] font-bold leading-none text-black outline-none focus:border-2 focus:border-black md:text-[42px]"
            />
          ))}
        </div>
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
          The code expires in 10 minutes.
        </p>
      </div>

      {displayedError ? (
        <p
          role="alert"
          className="font-manrope text-[14px] leading-[20px] text-[#c62828]"
        >
          {displayedError}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span>{submitting ? "Verifying..." : "Verify email"}</span>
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

      <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
        <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
          Didn&apos;t get it? Check spam, or
        </span>
        {cooldown > 0 ? (
          <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] md:text-[16px] md:leading-[24px]">
            {`RESEND IN 0:${String(cooldown).padStart(2, "0")}`}
          </span>
        ) : (
          <button
            type="button"
            disabled={resending}
            onClick={() => void handleResendClick()}
            className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
          >
            {resending ? "SENDING..." : "RESEND"}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-[8px] border-t border-[#d6d6d6] pt-[20px]">
        <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
          Wrong email?
        </span>
        <button
          type="button"
          onClick={onChangeEmail}
          className="cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
        >
          CHANGE IT
        </button>
      </div>
    </form>
  )
}
