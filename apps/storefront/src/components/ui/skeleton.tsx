import * as React from "react"
import { cn } from "@/lib/cn"

export type SkeletonProps = React.HTMLAttributes<HTMLDivElement>

/**
 * Placeholder loading block matching surface borders with subtle pulse animation.
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-subtle", className)}
      {...props}
    />
  )
}
