import * as React from "react"
import { cn } from "@/lib/cn"

export interface DemoDataLabelProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  text?: string
}

/**
 * Subtle disclosure badge required on all mock studies, certificates, reviews, and footer.
 */
export function DemoDataLabel({
  className,
  text = "Demo data",
  ...props
}: DemoDataLabelProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border border-border bg-subtle px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-ink-muted",
        className
      )}
      {...props}
    >
      <span className="h-1.5 w-1.5 rounded-pill bg-ink-muted" aria-hidden="true" />
      {text}
    </span>
  )
}
