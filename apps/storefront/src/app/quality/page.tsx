import { redirect } from "next/navigation"

/**
 * Legacy batch lookup entry route redirecting to /batch per the Halden Health site map.
 */
export default function LegacyQualityRedirectPage() {
  redirect("/batch")
}
