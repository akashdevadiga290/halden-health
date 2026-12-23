"use client"

import { NextStudio } from "next-sanity/studio"
import config from "../../../../sanity.config"

/**
 * Client wrapper mounting the embedded Sanity Studio inside a full-viewport container.
 */
export function StudioClient() {
  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-white">
      <NextStudio config={config} />
    </div>
  )
}
