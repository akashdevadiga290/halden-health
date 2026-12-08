"use client"

import * as React from "react"
import * as ToastPrimitive from "@radix-ui/react-toast"
import { cn } from "@/lib/cn"

export const ToastProvider = ToastPrimitive.Provider

/**
 * Screen-edge container where active toast notifications appear.
 */
export const ToastViewport = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Viewport>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Viewport>
>(function ToastViewport({ className, ...props }, ref) {
  return (
    <ToastPrimitive.Viewport
      ref={ref}
      className={cn(
        "fixed bottom-4 right-4 z-[60] flex max-h-screen w-full max-w-sm flex-col gap-2 outline-none",
        className
      )}
      {...props}
    />
  )
})

/**
 * Individual clinical toast notification built on Radix Toast.
 */
export const Toast = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Root>
>(function Toast({ className, ...props }, ref) {
  return (
    <ToastPrimitive.Root
      ref={ref}
      className={cn(
        "flex items-start justify-between gap-3 rounded-md border border-border bg-surface p-4 text-ink shadow-md",
        className
      )}
      {...props}
    />
  )
})

/**
 * Heading text inside a Toast notification.
 */
export const ToastTitle = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Title>
>(function ToastTitle({ className, ...props }, ref) {
  return (
    <ToastPrimitive.Title
      ref={ref}
      className={cn("text-sm font-medium text-ink", className)}
      {...props}
    />
  )
})

/**
 * Supporting description inside a Toast notification.
 */
export const ToastDescription = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Description>
>(function ToastDescription({ className, ...props }, ref) {
  return (
    <ToastPrimitive.Description
      ref={ref}
      className={cn("text-xs text-ink-secondary", className)}
      {...props}
    />
  )
})

/**
 * Dismiss button inside a Toast notification.
 */
export const ToastClose = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Close>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Close>
>(function ToastClose({ className, ...props }, ref) {
  return (
    <ToastPrimitive.Close
      ref={ref}
      aria-label="Close notification"
      className={cn(
        "rounded-sm px-1.5 py-0.5 text-xs text-ink-muted hover:bg-subtle hover:text-ink",
        className
      )}
      {...props}
    >
      ×
    </ToastPrimitive.Close>
  )
})
