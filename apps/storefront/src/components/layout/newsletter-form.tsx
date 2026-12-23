"use client"

import * as React from "react"

/**
 * Interactive newsletter signup form matching the Figma footer specification.
 */
export function NewsletterForm() {
  const [email, setEmail] = React.useState("")
  const [status, setStatus] = React.useState<{
    type: "idle" | "error" | "success"
    message: string
  }>({ type: "idle", message: "" })

  /**
   * Validates the submitted email address and renders inline confirmation feedback.
   */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = email.trim()
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setStatus({
        type: "error",
        message: "Enter a valid email address.",
      })
      return
    }

    setStatus({
      type: "success",
      message: "Subscribed. Watch your inbox for research updates.",
    })
    setEmail("")
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex w-full flex-col items-start gap-[12px] lg:gap-[16px]"
    >
      <label
        htmlFor="footer-newsletter-email"
        className="w-full font-geistMono text-[14px] font-medium uppercase leading-[20px] text-[var(--footer-label)] sm:text-[16px] sm:font-normal sm:leading-[1.3]"
      >
        Sign Up to our newsletter
      </label>

      <div className="flex w-full items-stretch gap-[8px]">
        <input
          id="footer-newsletter-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            if (status.type !== "idle") {
              setStatus({ type: "idle", message: "" })
            }
          }}
          placeholder="Your email"
          aria-invalid={status.type === "error"}
          aria-describedby={
            status.message ? "footer-newsletter-status" : undefined
          }
          className="min-h-[44px] min-w-0 flex-1 border border-[var(--footer-border)] bg-transparent px-[16px] py-[4px] font-geistMono text-[14px] font-medium leading-[20px] text-white placeholder:uppercase placeholder:text-[var(--footer-border)] focus-visible:border-accent-focus focus-visible:outline-none sm:text-[16px] sm:font-normal sm:leading-[1.3]"
        />
        <button
          type="submit"
          className="min-h-[44px] shrink-0 whitespace-nowrap bg-[var(--footer-border)] px-[16px] py-[12px] font-geistMono text-[14px] font-bold uppercase leading-[20px] text-[var(--footer-btn-text)] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[1.3]"
        >
          Subscribe
        </button>
      </div>

      {status.message ? (
        <p
          id="footer-newsletter-status"
          role="status"
          className={
            status.type === "error"
              ? "font-geistMono text-[12px] text-[#fca5a5]"
              : "font-geistMono text-[12px] text-accent-focus"
          }
        >
          {status.message}
        </p>
      ) : null}
    </form>
  )
}
