"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { VerifyEmailCodeForm } from "@/components/account/verify-email-code-form"
import {
  changeCustomerPassword,
  confirmCustomerEmailChangeCode,
  deleteCustomerHealthData,
  fetchCustomerGdprExport,
  formatAccountDate,
  formatAddressSummary,
  formatSubscriptionPaymentSummary,
  requestCustomerEmailChangeCode,
  updateCustomerProfileDetails,
  updateCustomerSubscriptionPaymentMethod,
  upsertCustomerDefaultAddress,
  type CustomerSubscriptionRecord,
  type LatestQuizSummary,
} from "@/lib/account-data"
import {
  requestCustomerPasswordReset,
  type SignedInCustomerProfile,
} from "@/lib/customer-session"

type DetailsTabProps = {
  profile: SignedInCustomerProfile
  primarySubscription: CustomerSubscriptionRecord | null
  latestQuiz: LatestQuizSummary | null
  initialSection?: "details" | "address" | "password"
  onProfileReloadRequested: () => Promise<void>
  onSubscriptionUpdated: (updated: CustomerSubscriptionRecord) => void
}

type OpenRowKind = "name" | "email" | "address" | "payment" | "password" | null

/**
 * Renders the Figma Details tab, single-row inline editing, Change password sub-view,
 * quiz retake row, and GDPR JSON export / health-data deletion controls.
 */
export function AccountDetailsTab({
  profile,
  primarySubscription,
  latestQuiz,
  initialSection = "details",
  onProfileReloadRequested,
  onSubscriptionUpdated,
}: DetailsTabProps) {
  const router = useRouter()
  const [subView, setSubView] = React.useState<"overview" | "password">(
    initialSection === "password" ? "password" : "overview"
  )
  const [openRow, setOpenRow] = React.useState<OpenRowKind>(
    initialSection === "address" ? "address" : null
  )
  const [savedRow, setSavedRow] = React.useState<OpenRowKind>(null)

  const [firstName, setFirstName] = React.useState(profile.firstName)
  const [lastName, setLastName] = React.useState(profile.lastName)
  const [emailInput, setEmailInput] = React.useState(profile.email)
  const [pendingEmailVerification, setPendingEmailVerification] =
    React.useState<string | null>(null)

  const [address1, setAddress1] = React.useState(
    profile.defaultAddress?.address1 ?? ""
  )
  const [address2, setAddress2] = React.useState(
    profile.defaultAddress?.address2 ?? ""
  )
  const [city, setCity] = React.useState(profile.defaultAddress?.city ?? "")
  const [province, setProvince] = React.useState(
    profile.defaultAddress?.province ?? ""
  )
  const [postalCode, setPostalCode] = React.useState(
    profile.defaultAddress?.postalCode ?? ""
  )
  const [countryCode, setCountryCode] = React.useState(
    profile.defaultAddress?.countryCode ?? "US"
  )
  const [phone, setPhone] = React.useState(profile.phone)

  const [paymentProvider, setPaymentProvider] = React.useState(
    primarySubscription?.payment_provider ?? "pp_stripe_stripe"
  )
  const [paymentToken, setPaymentToken] = React.useState("")

  const [currentPassword, setCurrentPassword] = React.useState("")
  const [newPassword, setNewPassword] = React.useState("")
  const [showCurrentPassword, setShowCurrentPassword] = React.useState(false)
  const [showNewPassword, setShowNewPassword] = React.useState(false)
  const [resetEmailNotice, setResetEmailNotice] = React.useState<string | null>(
    null
  )

  const [confirmDeleteHealthData, setConfirmDeleteHealthData] =
    React.useState(false)
  const [savingKey, setSavingKey] = React.useState<string | null>(null)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [quizDeleted, setQuizDeleted] = React.useState(false)
  const [quizDeletedNotice, setQuizDeletedNotice] = React.useState<string | null>(
    null
  )
  const quizSummary = quizDeleted ? null : latestQuiz

  React.useEffect(() => {
    if (!savedRow) {
      return
    }
    const timer = window.setTimeout(() => setSavedRow(null), 3000)
    return () => window.clearTimeout(timer)
  }, [savedRow])

  /**
   * Saves edited first and last name to Medusa and displays the 3-second "Saved" indicator.
   */
  async function handleSaveName(event: React.FormEvent) {
    event.preventDefault()
    if (!firstName.trim()) {
      setErrorMessage("First name cannot be empty.")
      return
    }
    setSavingKey("name")
    setErrorMessage(null)
    try {
      await updateCustomerProfileDetails({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
      })
      await onProfileReloadRequested()
      setOpenRow(null)
      setSavedRow("name")
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to update your name."
      )
    } finally {
      setSavingKey(null)
    }
  }

  /**
   * Sends a 6-digit verification code to the requested new email address before updating the profile.
   */
  async function handleSaveEmail(event: React.FormEvent) {
    event.preventDefault()
    const normalizedEmail = emailInput.trim().toLowerCase()
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setErrorMessage("Enter a valid email address.")
      return
    }
    if (normalizedEmail === profile.email.trim().toLowerCase()) {
      setOpenRow(null)
      setPendingEmailVerification(null)
      return
    }
    setSavingKey("email")
    setErrorMessage(null)
    try {
      await requestCustomerEmailChangeCode(normalizedEmail)
      setPendingEmailVerification(normalizedEmail)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to send verification code."
      )
    } finally {
      setSavingKey(null)
    }
  }

  /**
   * Confirms the 6-digit email-change verification code and reloads the customer profile.
   */
  async function handleConfirmEmailChange(code: string) {
    if (!pendingEmailVerification) {
      return
    }
    setSavingKey("email-verify")
    setErrorMessage(null)
    try {
      await confirmCustomerEmailChangeCode(pendingEmailVerification, code)
      await onProfileReloadRequested()
      setPendingEmailVerification(null)
      setOpenRow(null)
      setSavedRow("email")
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "That code isn’t right. Check your email and try again."
      )
    } finally {
      setSavingKey(null)
    }
  }

  /**
   * Resends a fresh 6-digit email-change verification code to the pending email address.
   */
  async function handleResendEmailChange() {
    if (!pendingEmailVerification) {
      return
    }
    setErrorMessage(null)
    await requestCustomerEmailChangeCode(pendingEmailVerification)
  }

  /**
   * Creates or updates the customer's default shipping address in Medusa.
   */
  async function handleSaveAddress(event: React.FormEvent) {
    event.preventDefault()
    if (!address1.trim() || !city.trim() || !postalCode.trim()) {
      setErrorMessage("Street address, city, and postal code are required.")
      return
    }
    setSavingKey("address")
    setErrorMessage(null)
    try {
      await upsertCustomerDefaultAddress(profile.defaultAddressId, {
        first_name: firstName.trim() || profile.firstName || "Customer",
        last_name: lastName.trim() || profile.lastName || "",
        address_1: address1.trim(),
        address_2: address2.trim(),
        city: city.trim(),
        province: province.trim(),
        postal_code: postalCode.trim(),
        country_code: countryCode.trim() || "US",
        phone: phone.trim(),
      })
      await onProfileReloadRequested()
      setOpenRow(null)
      setSavedRow("address")
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to save shipping address."
      )
    } finally {
      setSavingKey(null)
    }
  }

  /**
   * Updates the payment method saved on the customer's primary active subscription.
   */
  async function handleSavePayment(event: React.FormEvent) {
    event.preventDefault()
    if (!primarySubscription) {
      setOpenRow(null)
      return
    }
    if (!paymentToken.trim()) {
      setErrorMessage("Enter a card ending digits or payment token.")
      return
    }
    setSavingKey("payment")
    setErrorMessage(null)
    try {
      const updated = await updateCustomerSubscriptionPaymentMethod(
        primarySubscription.id,
        paymentProvider,
        paymentToken.trim()
      )
      onSubscriptionUpdated(updated)
      setOpenRow(null)
      setSavedRow("payment")
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to update payment method."
      )
    } finally {
      setSavingKey(null)
    }
  }

  /**
   * Submits verified current + new password updates to `/store/customers/me/password`.
   */
  async function handleChangePasswordSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!currentPassword) {
      setErrorMessage("That password isn’t right.")
      return
    }
    if (newPassword.length < 8) {
      setErrorMessage("Use at least 8 characters.")
      return
    }
    setSavingKey("password")
    setErrorMessage(null)
    try {
      await changeCustomerPassword({ currentPassword, newPassword })
      setCurrentPassword("")
      setNewPassword("")
      setResetEmailNotice(null)
      setSubView("overview")
      setSavedRow("password")
    } catch (err) {
      const rawMessage =
        err instanceof Error ? err.message : "Unable to change password."
      const looksWrongPassword =
        /incorrect|invalid|wrong|mismatch|unauthorized|401/i.test(rawMessage)
      setErrorMessage(
        looksWrongPassword ? "That password isn’t right." : rawMessage
      )
    } finally {
      setSavingKey(null)
    }
  }

  /**
   * Triggers a portable JSON download of the customer's health and account records.
   */
  async function handleDownloadExport() {
    setSavingKey("export")
    setErrorMessage(null)
    try {
      const jsonText = await fetchCustomerGdprExport()
      const blob = new Blob([jsonText], { type: "application/json" })
      const url = window.URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = "halden-health-data-export.json"
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to export your data."
      )
    } finally {
      setSavingKey(null)
    }
  }

  /**
   * Permanently deletes customer quiz answers and health profile data via GDPR endpoint.
   */
  async function handleDeleteQuizData() {
    setSavingKey("delete-health")
    setErrorMessage(null)
    try {
      await deleteCustomerHealthData()
      setQuizDeleted(true)
      setQuizDeletedNotice("Your quiz answers are deleted.")
      setConfirmDeleteHealthData(false)
      await onProfileReloadRequested()
      router.refresh()
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to delete quiz answers."
      )
    } finally {
      setSavingKey(null)
    }
  }

  if (subView === "password") {
    return (
      <div className="flex flex-col gap-[32px] md:gap-[48px]">
        <div className="flex flex-col gap-[12px]">
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null)
              setSubView("overview")
            }}
            className="w-fit cursor-pointer font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
          >
            &larr; DETAILS
          </button>
          <h2 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
            Change password
          </h2>
        </div>

        <form
          onSubmit={handleChangePasswordSubmit}
          noValidate
          className="flex w-full max-w-[440px] flex-col gap-[20px]"
        >
          <div className="flex flex-col gap-[8px]">
            <label
              htmlFor="account-current-password"
              className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
            >
              CURRENT PASSWORD
            </label>
            <div className="flex items-center gap-[8px] border border-[#d6d6d6] bg-white px-[16px] py-[14px] focus-within:border-2 focus-within:border-black">
              <input
                id="account-current-password"
                type={showCurrentPassword ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••••"
                className="min-w-0 flex-1 bg-transparent font-manrope text-[14px] text-black outline-none md:text-[16px]"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword((prev) => !prev)}
                className="cursor-pointer font-geistMono text-[12px] uppercase text-[#666666] hover:text-black md:text-[16px]"
              >
                {showCurrentPassword ? "HIDE" : "SHOW"}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-[8px]">
            <label
              htmlFor="account-new-password"
              className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
            >
              NEW PASSWORD
            </label>
            <div className="flex items-center gap-[8px] border border-[#d6d6d6] bg-white px-[16px] py-[14px] focus-within:border-2 focus-within:border-black">
              <input
                id="account-new-password"
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="min-w-0 flex-1 bg-transparent font-manrope text-[14px] text-black outline-none md:text-[16px]"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="cursor-pointer font-geistMono text-[12px] uppercase text-[#666666] hover:text-black md:text-[16px]"
              >
                {showNewPassword ? "HIDE" : "SHOW"}
              </button>
            </div>
            <p className="font-manrope text-[14px] leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
              At least 8 characters.
            </p>
          </div>

          {errorMessage ? (
            <p role="alert" className="font-manrope text-[14px] text-[#c62828]">
              {errorMessage}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-[12px]">
            <button
              type="submit"
              disabled={savingKey === "password"}
              className="inline-flex cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] disabled:opacity-60"
            >
              <span>
                {savingKey === "password" ? "Saving..." : "Save password"}
              </span>
              <Image
                src="/images/icons/arrow-white.svg"
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px]"
                loading="eager"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null)
                setSubView("overview")
              }}
              className="cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
            >
              CANCEL
            </button>
          </div>

          <div className="flex flex-wrap items-start gap-x-[8px] gap-y-[4px]">
            <span className="font-manrope text-[14px] text-[#666666] md:text-[16px]">
              Forgot your current password?
            </span>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null)
                void requestCustomerPasswordReset(profile.email)
                  .then(() =>
                    setResetEmailNotice(
                      `Reset instructions sent to ${profile.email}.`
                    )
                  )
                  .catch((err) =>
                    setErrorMessage(
                      err instanceof Error
                        ? err.message
                        : "Unable to send reset email."
                    )
                  )
              }}
              className="cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
            >
              RESET IT BY EMAIL
            </button>
          </div>

          {resetEmailNotice ? (
            <p role="status" className="font-manrope text-[14px] text-black">
              {resetEmailNotice}
            </p>
          ) : null}
        </form>
      </div>
    )
  }

  const addressLine = profile.defaultAddress
    ? formatAddressSummary({
        address1: profile.defaultAddress.address1,
        address2: profile.defaultAddress.address2,
        city: profile.defaultAddress.city,
        province: profile.defaultAddress.province,
        postalCode: profile.defaultAddress.postalCode,
      })
    : "No address saved"

  return (
    <div className="flex flex-col gap-[32px] md:gap-[48px]">
      {errorMessage ? (
        <p
          role="alert"
          className="border border-[#ff5247] bg-white px-[16px] py-[12px] font-manrope text-[14px] text-[#c62828]"
        >
          {errorMessage}
        </p>
      ) : null}

      {resetEmailNotice || quizDeletedNotice ? (
        <p
          role="status"
          className="border border-[#d6d6d6] bg-[#f5f5f5] px-[16px] py-[12px] font-manrope text-[14px] text-black"
        >
          {quizDeletedNotice ?? resetEmailNotice}
        </p>
      ) : null}

      <section aria-label="Your details" className="flex flex-col gap-[16px]">
        <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
          Your details
        </h2>

        <div className="flex flex-col">
          {openRow === "name" ? (
            <form
              onSubmit={handleSaveName}
              className="flex flex-col gap-[16px] border-t border-[#d6d6d6] py-[20px]"
            >
              <span className="font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:text-[16px] md:leading-[24px]">
                NAME
              </span>
              <div className="flex flex-col gap-[16px] md:flex-row">
                <div className="flex flex-1 flex-col gap-[8px]">
                  <label
                    htmlFor="details-first-name"
                    className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                  >
                    FIRST NAME
                  </label>
                  <input
                    id="details-first-name"
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full border border-[#d6d6d6] bg-white px-[16px] py-[14px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black md:text-[16px]"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-[8px]">
                  <label
                    htmlFor="details-last-name"
                    className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                  >
                    LAST NAME
                  </label>
                  <input
                    id="details-last-name"
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full border border-[#d6d6d6] bg-white px-[16px] py-[14px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black md:text-[16px]"
                  />
                </div>
              </div>
              <div className="flex items-center gap-[12px]">
                <button
                  type="submit"
                  disabled={savingKey === "name"}
                  className="inline-flex cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white"
                >
                  <span>{savingKey === "name" ? "Saving..." : "Save"}</span>
                  <Image
                    src="/images/icons/arrow-white.svg"
                    alt=""
                    width={18}
                    height={18}
                    unoptimized
                    aria-hidden="true"
                    className="size-[18px]"
                    loading="eager"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setOpenRow(null)}
                  className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline md:text-[16px]"
                >
                  CANCEL
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-[6px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
              <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                NAME
              </span>
              <span className="min-w-0 flex-1 font-manrope text-[14px] leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {profile.fullName || "Not set"}
                {savedRow === "name" ? (
                  <span className="ml-[12px] font-geistMono text-[12px] uppercase text-[#00a854]">
                    Saved
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null)
                  setOpenRow("name")
                }}
                className="w-fit cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
              >
                EDIT
              </button>
            </div>
          )}

          {openRow === "email" ? (
            pendingEmailVerification ? (
              <div className="border-t border-[#d6d6d6] py-[20px]">
                <div className="w-full max-w-[440px]">
                  <VerifyEmailCodeForm
                    email={pendingEmailVerification}
                    purpose="email_change"
                    submitting={savingKey === "email-verify"}
                    errorMessage={errorMessage}
                    onVerify={handleConfirmEmailChange}
                    onResend={handleResendEmailChange}
                    onChangeEmail={() => {
                      setPendingEmailVerification(null)
                      setErrorMessage(null)
                    }}
                  />
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSaveEmail}
                className="flex flex-col gap-[16px] border-t border-[#d6d6d6] py-[20px]"
              >
                <label
                  htmlFor="details-email-input"
                  className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px]"
                >
                  EMAIL
                </label>
                <input
                  id="details-email-input"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full max-w-[440px] border border-[#d6d6d6] bg-white px-[16px] py-[14px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black md:text-[16px]"
                />
                <div className="flex items-center gap-[12px]">
                  <button
                    type="submit"
                    disabled={savingKey === "email"}
                    className="inline-flex cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold text-white"
                  >
                    <span>{savingKey === "email" ? "Sending..." : "Save"}</span>
                    <Image
                      src="/images/icons/arrow-white.svg"
                      alt=""
                      width={18}
                      height={18}
                      unoptimized
                      aria-hidden="true"
                      className="size-[18px]"
                      loading="eager"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingEmailVerification(null)
                      setOpenRow(null)
                    }}
                    className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline md:text-[16px]"
                  >
                    CANCEL
                  </button>
                </div>
              </form>
            )
          ) : (
            <div className="flex flex-col gap-[6px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
              <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                EMAIL
              </span>
              <span className="min-w-0 flex-1 font-manrope text-[14px] leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {profile.email}
                {savedRow === "email" ? (
                  <span className="ml-[12px] font-geistMono text-[12px] uppercase text-[#00a854]">
                    Saved
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null)
                  setOpenRow("email")
                }}
                className="w-fit cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
              >
                EDIT
              </button>
            </div>
          )}

          <div className="flex flex-col gap-[6px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
            <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
              PASSWORD
            </span>
            <span className="min-w-0 flex-1 font-manrope text-[14px] leading-[20px] text-black md:text-[16px] md:leading-[24px]">
              ••••••••
              {savedRow === "password" ? (
                <span className="ml-[12px] font-geistMono text-[12px] uppercase text-[#00a854]">
                  Password updated
                </span>
              ) : null}
            </span>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null)
                setOpenRow(null)
                setSubView("password")
              }}
              className="w-fit cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
            >
              CHANGE
            </button>
          </div>
        </div>
      </section>

      <section
        aria-label="Address and payment"
        className="flex flex-col gap-[16px]"
      >
        <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
          Address and payment
        </h2>

        <div className="flex flex-col">
          {openRow === "address" ? (
            <form
              onSubmit={handleSaveAddress}
              className="flex flex-col gap-[16px] border-t border-[#d6d6d6] py-[20px]"
            >
              <span className="font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:text-[16px]">
                ADDRESS
              </span>
              <div className="grid gap-[12px] md:grid-cols-2">
                <input
                  type="text"
                  value={address1}
                  onChange={(e) => setAddress1(e.target.value)}
                  placeholder="Street address"
                  className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black md:col-span-2"
                />
                <input
                  type="text"
                  value={address2}
                  onChange={(e) => setAddress2(e.target.value)}
                  placeholder="Apt / Suite (optional)"
                  className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black"
                />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black"
                />
                <input
                  type="text"
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  placeholder="State / County"
                  className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black"
                />
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="Postal code"
                  className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black"
                />
                <input
                  type="text"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  placeholder="Country code (US, GB, IN)"
                  className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone"
                  className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black"
                />
              </div>
              <div className="flex items-center gap-[12px]">
                <button
                  type="submit"
                  disabled={savingKey === "address"}
                  className="inline-flex cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold text-white"
                >
                  <span>{savingKey === "address" ? "Saving..." : "Save"}</span>
                  <Image
                    src="/images/icons/arrow-white.svg"
                    alt=""
                    width={18}
                    height={18}
                    unoptimized
                    aria-hidden="true"
                    className="size-[18px]"
                    loading="eager"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setOpenRow(null)}
                  className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline md:text-[16px]"
                >
                  CANCEL
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-[6px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
              <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                ADDRESS
              </span>
              <span className="min-w-0 flex-1 font-manrope text-[14px] leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {addressLine}
                {savedRow === "address" ? (
                  <span className="ml-[12px] font-geistMono text-[12px] uppercase text-[#00a854]">
                    {primarySubscription
                      ? "Saved. Applies from your next box."
                      : "Saved"}
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null)
                  setOpenRow("address")
                }}
                className="w-fit cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
              >
                EDIT
              </button>
            </div>
          )}

          {openRow === "payment" ? (
            <form
              onSubmit={handleSavePayment}
              className="flex flex-col gap-[16px] border-t border-[#d6d6d6] py-[20px]"
            >
              <span className="font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:text-[16px]">
                PAYMENT
              </span>
              {primarySubscription ? (
                <div className="grid gap-[12px] md:grid-cols-2">
                  <select
                    value={paymentProvider}
                    onChange={(e) => setPaymentProvider(e.target.value)}
                    className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black"
                  >
                    <option value="pp_stripe_stripe">Stripe Card</option>
                    <option value="pp_paypal_paypal">PayPal</option>
                    <option value="pp_razorpay_razorpay">Razorpay</option>
                  </select>
                  <input
                    type="text"
                    value={paymentToken}
                    onChange={(e) => setPaymentToken(e.target.value)}
                    placeholder="New card last 4 or method token"
                    className="border border-[#d6d6d6] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black outline-none focus:border-2 focus:border-black"
                  />
                </div>
              ) : (
                <p className="font-manrope text-[14px] text-[#666666]">
                  Payment methods are saved automatically when you start a subscription at checkout.
                </p>
              )}
              <div className="flex items-center gap-[12px]">
                {primarySubscription ? (
                  <button
                    type="submit"
                    disabled={savingKey === "payment"}
                    className="inline-flex cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold text-white"
                  >
                    <span>
                      {savingKey === "payment" ? "Saving..." : "Save"}
                    </span>
                    <Image
                      src="/images/icons/arrow-white.svg"
                      alt=""
                      width={18}
                      height={18}
                      unoptimized
                      aria-hidden="true"
                      className="size-[18px]"
                      loading="eager"
                    />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setOpenRow(null)}
                  className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline md:text-[16px]"
                >
                  CANCEL
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-[6px] border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
              <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
                PAYMENT
              </span>
              <span className="min-w-0 flex-1 font-manrope text-[14px] leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {formatSubscriptionPaymentSummary(primarySubscription)}
                {savedRow === "payment" ? (
                  <span className="ml-[12px] font-geistMono text-[12px] uppercase text-[#00a854]">
                    {primarySubscription
                      ? "Saved. Applies from your next box."
                      : "Saved"}
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null)
                  setOpenRow("payment")
                }}
                className="w-fit cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
              >
                EDIT
              </button>
            </div>
          )}
        </div>
      </section>

      <section
        aria-label="Your quiz answers"
        className="flex flex-col gap-[16px]"
      >
        <div className="flex flex-col gap-[4px]">
          <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
            Your quiz answers
          </h2>
          <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
            Only you can see them. We use them to build your plan.
          </p>
        </div>

        <div className="flex flex-col border-t border-[#d6d6d6] py-[18px] md:flex-row md:items-center md:gap-[24px]">
          <span className="shrink-0 font-geistMono text-[12px] uppercase leading-[16px] text-[#666666] md:w-[200px] md:text-[16px] md:leading-[24px]">
            LAST TAKEN
          </span>
          <span className="min-w-0 flex-1 font-manrope text-[14px] leading-[20px] text-black md:text-[16px] md:leading-[24px]">
            {quizSummary
              ? `${formatAccountDate(quizSummary.takenAt)} · ${quizSummary.goalSummary}`
              : "No saved quiz answers"}
          </span>
          <Link
            href="/quiz"
            className="w-fit font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
          >
            {quizSummary ? "RETAKE" : "TAKE QUIZ"}
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-[20px]">
          <button
            type="button"
            disabled={savingKey === "export"}
            onClick={() => void handleDownloadExport()}
            className="cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
          >
            {savingKey === "export"
              ? "PREPARING EXPORT..."
              : "EXPORT MY DATA (JSON)"}
          </button>

          {confirmDeleteHealthData ? (
            <div className="flex flex-wrap items-center gap-[12px] border border-[#d6d6d6] bg-[#f5f5f5] p-[16px]">
              <p className="w-full font-manrope text-[14px] text-black md:text-[16px]">
                This permanently deletes your quiz answers. Orders and subscriptions stay.
              </p>
              <button
                type="button"
                disabled={savingKey === "delete-health"}
                onClick={() => void handleDeleteQuizData()}
                className="cursor-pointer border border-black bg-black px-[16px] py-[8px] font-manrope text-[14px] font-bold text-white"
              >
                {savingKey === "delete-health" ? "Deleting..." : "Delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteHealthData(false)}
                className="cursor-pointer font-geistMono text-[12px] uppercase text-black underline md:text-[16px]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteHealthData(true)}
              className="cursor-pointer font-geistMono text-[12px] uppercase leading-[16px] text-black underline md:text-[16px] md:leading-[24px]"
            >
              DELETE MY ANSWERS
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
