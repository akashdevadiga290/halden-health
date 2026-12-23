import { redirect } from "next/navigation"

/**
 * Legacy safety interaction checker route redirecting to /interactions per the Halden Health site map.
 */
export default function LegacyInteractionsRedirectPage() {
  redirect("/interactions")
}
