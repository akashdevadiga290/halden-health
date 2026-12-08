"use client"

import * as React from "react"
import { cn } from "@/lib/cn"

export type EntryPath = "plan" | "browsing" | "direct"

const PATH_OPTIONS: { id: EntryPath; label: string }[] = [
  { id: "plan", label: "Plan" },
  { id: "browsing", label: "Browsing" },
  { id: "direct", label: "Direct" },
]

const COOKIE_NAME = "halden_entry_path"
const CHANGE_EVENT = "halden-entry-path-change"

/**
 * Reads the persisted entry path cookie in the browser, defaulting to "browsing".
 */
function readEntryPathCookie(): EntryPath {
  if (typeof document === "undefined") {
    return "browsing"
  }

  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${COOKIE_NAME}=`))
  const value = match?.split("=")[1]
  if (value === "plan" || value === "browsing" || value === "direct") {
    return value
  }
  return "browsing"
}

/**
 * Returns the SSR snapshot for the entry path selector.
 */
function getServerEntryPath(): EntryPath {
  return "browsing"
}

/**
 * Subscribes to custom entry-path change events in the browser.
 */
function subscribeEntryPath(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback)
  return () => window.removeEventListener(CHANGE_EVENT, callback)
}

/**
 * Persists the customer's chosen entry path in a session cookie and notifies listeners.
 */
function writeEntryPathCookie(path: EntryPath) {
  if (typeof document === "undefined") {
    return
  }
  document.cookie = `${COOKIE_NAME}=${path}; path=/; SameSite=Lax`
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

/**
 * Compact header pill allowing one-tap switching between Plan, Browsing, and Direct paths.
 */
export function PathSwitcher() {
  const activePath = React.useSyncExternalStore(
    subscribeEntryPath,
    readEntryPathCookie,
    getServerEntryPath
  )

  return (
    <div
      role="group"
      aria-label="Shopping path"
      className="inline-flex items-center gap-1 rounded-pill border border-border bg-subtle p-0.5 text-xs"
    >
      <span className="hidden px-2 text-ink-muted sm:inline">Path:</span>
      {PATH_OPTIONS.map((option) => {
        const isActive = activePath === option.id
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => writeEntryPathCookie(option.id)}
            className={cn(
              "rounded-pill px-2.5 py-0.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              isActive
                ? "bg-surface text-ink shadow-sm"
                : "text-ink-secondary hover:text-ink"
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
