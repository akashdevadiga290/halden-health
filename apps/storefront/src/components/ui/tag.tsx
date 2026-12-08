import * as React from "react"
import { cn } from "@/lib/cn"

export interface TagProps extends React.HTMLAttributes<HTMLSpanElement> {
  removable?: boolean
  onRemove?: () => void
}

/**
 * Pill tag for dietary flags, health goals, or active catalog filters.
 */
export function Tag({
  className,
  children,
  removable = false,
  onRemove,
  ...props
}: TagProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-secondary",
        className
      )}
      {...props}
    >
      <span>{children}</span>
      {removable && onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove tag"
          className="rounded-pill px-0.5 text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
        >
          ×
        </button>
      ) : null}
    </span>
  )
}
