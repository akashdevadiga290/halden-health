"use client"

import Image from "next/image"
import { cn } from "@/lib/cn"

/**
 * Reusable quiz option card matching Figma `Quiz/Option` (Single radio & Multi checkbox)
 * with Selected/Default surface states and accessible pressed/checked semantics.
 */
export function QuizOptionCard({
  label,
  supportingText,
  selected,
  mode = "single",
  disabled = false,
  onClick,
  className,
}: {
  label: string
  supportingText?: string
  selected: boolean
  mode?: "single" | "multi"
  disabled?: boolean
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      role={mode === "single" ? "radio" : "checkbox"}
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-[14px] p-[18px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
        selected
          ? "border-2 border-black bg-[#f5f5f5]"
          : "border border-[#d6d6d6] bg-white hover:border-black",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      {mode === "single" ? (
        <span className="relative size-[20px] shrink-0">
          {selected ? (
            <Image
              src="/images/quiz/radio-selected.svg"
              alt=""
              width={20}
              height={20}
              unoptimized
              aria-hidden="true"
              className="size-[20px]"
              loading="eager"
            />
          ) : (
            <span
              aria-hidden="true"
              className="block size-[20px] rounded-full border border-black bg-white"
            />
          )}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "flex size-[20px] shrink-0 items-center justify-center border border-black",
            selected ? "bg-black" : "bg-white"
          )}
        >
          {selected ? (
            <Image
              src="/images/quiz/check-white.svg"
              alt=""
              width={12}
              height={12}
              unoptimized
              className="size-[12px]"
              loading="eager"
            />
          ) : null}
        </span>
      )}

      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span className="font-manrope text-[16px] font-bold leading-[24px] text-black">
          {label}
        </span>
        {supportingText ? (
          <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
            {supportingText}
          </span>
        ) : null}
      </span>
    </button>
  )
}
