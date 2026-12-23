import { redirect } from "next/navigation"

/**
 * Legacy sign-in route redirecting to /account/sign-in per the Halden Health site map.
 */
export default function LegacySignInRedirectPage() {
  redirect("/account/sign-in")
}
