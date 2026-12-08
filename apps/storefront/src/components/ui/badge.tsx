import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/cn"

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs font-medium tracking-tight",
  {
    variants: {
      variant: {
        neutral: "border-border bg-subtle text-ink-secondary",
        accent: "border-accent/25 bg-accent-soft text-accent",
        gradeA: "border-grade-a/30 bg-emerald-50 text-grade-a font-mono",
        gradeB: "border-grade-b/30 bg-sky-50 text-grade-b font-mono",
        gradeC: "border-grade-c/30 bg-amber-50 text-grade-c font-mono",
        danger: "border-danger/30 bg-danger-soft text-danger",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

/**
 * Compact status or evidence-grade badge rendered in lab-report style.
 */
export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}
