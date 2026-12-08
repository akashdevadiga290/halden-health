"use client"

import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { cn } from "@/lib/cn"

export interface CheckboxProps
  extends React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> {
  label?: string
}

/**
 * Accessible checkbox built on Radix Checkbox with optional inline label.
 */
export const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(function Checkbox({ className, label, id, ...props }, ref) {
  const generatedId = React.useId()
  const checkboxId = id ?? generatedId

  return (
    <div className="inline-flex items-center gap-2.5">
      <CheckboxPrimitive.Root
        id={checkboxId}
        ref={ref}
        className={cn(
          "flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-border-strong bg-surface text-accent-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-accent data-[state=checked]:bg-accent",
          className
        )}
        {...props}
      >
        <CheckboxPrimitive.Indicator className="text-[11px] font-bold leading-none">
          ✓
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      {label ? (
        <label
          htmlFor={checkboxId}
          className="cursor-pointer select-none text-sm text-ink"
        >
          {label}
        </label>
      ) : null}
    </div>
  )
})
