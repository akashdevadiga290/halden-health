export type HaldenEmailTemplateId =
  | "order-placed"
  | "auth-sign-in-link"
  | "auth-verification-code"
  | "quiz-plan"
  | "quiz-resume"
  | "subscription-renewal-reminder"
  | "subscription-payment-failed"
  | "subscription-paused"
  | "subscription-resumed"
  | "subscription-cancelled"
  | "review-request"
  | "review-reminder"

export type RenderedEmailTemplate = {
  subject: string
  html: string
  text: string
}

/**
 * Escapes unsafe HTML characters in dynamic text interpolated into branded email templates.
 */
function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/**
 * Wraps email body sections in the simple branded Halden Health HTML layout.
 */
function wrapHaldenBrandedHtml(params: {
  preheader: string
  eyebrow: string
  headline: string
  bodyHtml: string
  ctaLabel?: string
  ctaUrl?: string
  footerNote?: string
}): string {
  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<p style="margin:24px 0;">
          <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background-color:#132a23;color:#f7f5f0;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:6px;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </p>`
      : ""

  return [
    "<!doctype html>",
    '<html lang="en">',
    "<body style=\"margin:0;padding:24px;background-color:#f4f2ec;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#17221d;line-height:1.55;\">",
    `<span style="display:none;max-height:0;overflow:hidden;">${escapeHtml(params.preheader)}</span>`,
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #e2ded3;border-radius:10px;overflow:hidden;">',
    '<tr><td style="background-color:#132a23;padding:20px 28px;">',
    '<div style="font-size:16px;font-weight:600;letter-spacing:0.04em;color:#f7f5f0;">HALDEN HEALTH</div>',
    `<div style="font-size:12px;color:#b8c7bf;margin-top:2px;">${escapeHtml(params.eyebrow)}</div>`,
    "</td></tr>",
    '<tr><td style="padding:28px;">',
    `<h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#132a23;">${escapeHtml(params.headline)}</h1>`,
    params.bodyHtml,
    ctaBlock,
    '<hr style="border:none;border-top:1px solid #ece8df;margin:24px 0 14px;" />',
    `<p style="margin:0;font-size:12px;color:#5c6661;">${escapeHtml(
      params.footerNote ??
        "Evidence-led personalized supplements · Halden Health"
    )}</p>`,
    "</td></tr>",
    "</table>",
    "</body>",
    "</html>",
  ].join("")
}

/**
 * Formats an item summary list cleanly for both HTML and plain-text emails.
 */
function formatLineItems(
  items: Array<{
    title?: string
    sku?: string | null
    quantity?: number
    daily_timing?: string
  }>
): { html: string; text: string } {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      html: "<p style=\"margin:12px 0;color:#5c6661;\">No line items listed.</p>",
      text: "- No line items listed.",
    }
  }

  const htmlRows = items
    .map((item) => {
      const title = escapeHtml(item.title ?? item.sku ?? "Supplement")
      const skuPart = item.sku ? ` (${escapeHtml(item.sku)})` : ""
      const qty = Math.max(1, Number(item.quantity ?? 1))
      const timing = item.daily_timing
        ? ` · ${escapeHtml(item.daily_timing)}`
        : ""
      return `<li style="margin:6px 0;"><strong>${title}</strong>${skuPart} &times; ${qty}${timing}</li>`
    })
    .join("")

  const textRows = items
    .map((item) => {
      const title = item.title ?? item.sku ?? "Supplement"
      const skuPart = item.sku ? ` (${item.sku})` : ""
      const qty = Math.max(1, Number(item.quantity ?? 1))
      const timing = item.daily_timing ? ` - ${item.daily_timing}` : ""
      return `- ${title}${skuPart} x ${qty}${timing}`
    })
    .join("\n")

  return {
    html: `<ul style="margin:12px 0;padding-left:20px;">${htmlRows}</ul>`,
    text: textRows,
  }
}

/**
 * Renders branded Halden Health email subject, HTML, and plain text for a template ID.
 */
export function renderHaldenEmailTemplate(
  template: string,
  data: Record<string, unknown> = {}
): RenderedEmailTemplate {
  switch (template as HaldenEmailTemplateId) {
    case "order-placed": {
      const displayId = String(
        data.display_id ?? data.order_id ?? "Pending"
      )
      const currency = String(data.currency_code ?? "usd").toUpperCase()
      const total = Number(data.total ?? 0).toFixed(2)
      const orderUrl = String(
        data.order_url ?? "http://localhost:8000/account"
      )
      const items = (data.items as Array<{
        title?: string
        sku?: string | null
        quantity?: number
      }>) ?? []
      const list = formatLineItems(items)

      return {
        subject: `Order confirmed (#${displayId}) — Halden Health`,
        html: wrapHaldenBrandedHtml({
          preheader: `Your Halden Health order #${displayId} is confirmed.`,
          eyebrow: "Order Confirmation",
          headline: `Thank you for your order (#${displayId})`,
          bodyHtml: `<p style="margin:0 0 12px;">We have received your order for <strong>${escapeHtml(currency)} ${escapeHtml(total)}</strong> and are preparing your dispatch.</p>${list.html}`,
          ctaLabel: "View order details",
          ctaUrl: orderUrl,
        }),
        text: [
          `Halden Health — Order Confirmed (#${displayId})`,
          "",
          `Total: ${currency} ${total}`,
          "",
          "Items:",
          list.text,
          "",
          `View order details: ${orderUrl}`,
        ].join("\n"),
      }
    }

    case "auth-sign-in-link": {
      const signInUrl = String(data.sign_in_url ?? "http://localhost:8000/account")
      const expiresMinutes = Number(data.expires_in_minutes ?? 15)

      return {
        subject: "Your Halden Health sign-in link",
        html: wrapHaldenBrandedHtml({
          preheader: `Sign in securely with this single-use link (expires in ${expiresMinutes} minutes).`,
          eyebrow: "Secure Account Access",
          headline: "Sign in to Halden Health",
          bodyHtml: `<p style="margin:0 0 12px;">Use the single-use button below to sign in to your account. This link expires in <strong>${escapeHtml(expiresMinutes)} minutes</strong> and can only be used once.</p>`,
          ctaLabel: "Sign in to Halden Health",
          ctaUrl: signInUrl,
          footerNote:
            "If you did not request this email, you can safely ignore it. Password login remains available anytime.",
        }),
        text: [
          "Halden Health — Sign-In Link",
          "",
          `Use this single-use link within ${expiresMinutes} minutes to sign in:`,
          signInUrl,
          "",
          "If you did not request this email, you can safely ignore it.",
        ].join("\n"),
      }
    }

    case "auth-verification-code": {
      const code = String(data.code ?? "").trim()
      const expiresMinutes = Number(data.expires_in_minutes ?? 10)
      const isEmailChange = data.purpose === "email_change"
      const headline = isEmailChange
        ? "Confirm your new email address"
        : "Verify your email address"
      const intro = isEmailChange
        ? "Enter this 6-digit code in your Halden Health account to finish updating your email address."
        : "Enter this 6-digit code to finish creating your Halden Health account."

      return {
        subject: `${code} is your Halden Health verification code`,
        html: wrapHaldenBrandedHtml({
          preheader: `Your verification code is ${code}. It expires in ${expiresMinutes} minutes.`,
          eyebrow: "Email Verification",
          headline,
          bodyHtml: `<p style="margin:0 0 16px;">${escapeHtml(intro)}</p><div style="margin:18px 0;padding:16px 20px;background-color:#f5f5f5;border:1px solid #d6d6d6;text-align:center;font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#000000;">${escapeHtml(code)}</div><p style="margin:12px 0 0;color:#5c6661;font-size:14px;">The code expires in <strong>${escapeHtml(expiresMinutes)} minutes</strong>.</p>`,
          footerNote:
            "If you did not request this code, you can safely ignore this email.",
        }),
        text: [
          `Halden Health — ${headline}`,
          "",
          intro,
          "",
          `Verification code: ${code}`,
          `The code expires in ${expiresMinutes} minutes.`,
          "",
          "If you did not request this code, you can safely ignore this email.",
        ].join("\n"),
      }
    }

    case "quiz-plan": {
      const headline = String(
        data.headline_summary ?? "Your personalized daily supplement plan"
      )
      const planUrl = String(
        data.plan_url ?? "http://localhost:8000/quiz"
      )
      const items = (data.items as Array<{
        title?: string
        sku?: string | null
        quantity?: number
        daily_timing?: string
        reasons?: string[]
      }>) ?? []

      const htmlItems =
        items.length > 0
          ? `<ul style="margin:12px 0;padding-left:20px;">${items
              .map((item) => {
                const reason =
                  Array.isArray(item.reasons) && item.reasons[0]
                    ? `<div style="font-size:13px;color:#4f5a55;margin-top:2px;">${escapeHtml(
                        item.reasons[0]
                      )}</div>`
                    : ""
                return `<li style="margin:8px 0;"><strong>${escapeHtml(
                  item.title ?? item.sku ?? "Supplement"
                )}</strong>${
                  item.daily_timing
                    ? ` <span style="color:#5c6661;">(${escapeHtml(
                        item.daily_timing
                      )})</span>`
                    : ""
                }${reason}</li>`
              })
              .join("")}</ul>`
          : "<p style=\"margin:12px 0;\">Open your plan link below to view your customized regimen.</p>"

      const textItems =
        items.length > 0
          ? items
              .map((item) => {
                const timing = item.daily_timing ? ` (${item.daily_timing})` : ""
                const reason =
                  Array.isArray(item.reasons) && item.reasons[0]
                    ? ` — ${item.reasons[0]}`
                    : ""
                return `- ${item.title ?? item.sku ?? "Supplement"}${timing}${reason}`
              })
              .join("\n")
          : "- Open your plan link below to view your customized regimen."

      return {
        subject: "Your Halden Health personalized plan is ready",
        html: wrapHaldenBrandedHtml({
          preheader: headline,
          eyebrow: "Personalized Regimen",
          headline: "Your personalized daily plan",
          bodyHtml: `<p style="margin:0 0 12px;">${escapeHtml(headline)}</p>${htmlItems}`,
          ctaLabel: "Open my plan & schedule",
          ctaUrl: planUrl,
          footerNote:
            "For your privacy, no quiz health answers are ever included in emails.",
        }),
        text: [
          "Halden Health — Your Personalized Daily Plan",
          "",
          headline,
          "",
          textItems,
          "",
          `Open my plan: ${planUrl}`,
        ].join("\n"),
      }
    }

    case "quiz-resume": {
      const resumeUrl = String(data.resume_url ?? "http://localhost:8000/quiz")
      const expiresAt = String(data.expires_at ?? "")

      return {
        subject: "Resume your Halden Health personalized plan quiz",
        html: wrapHaldenBrandedHtml({
          preheader: "Pick up your personalized plan quiz right where you left off.",
          eyebrow: "Save & Resume",
          headline: "Continue your Find my plan quiz",
          bodyHtml: `<p style="margin:0 0 12px;">You saved your progress on the Halden Health quiz. Use the link below to resume where you left off.</p><p style="margin:0 0 12px;font-size:13px;color:#5c6661;">Expires at: <strong>${escapeHtml(expiresAt)}</strong></p>`,
          ctaLabel: "Resume your quiz",
          ctaUrl: resumeUrl,
          footerNote:
            "Your quiz health answers stay field-encrypted (AES-256-GCM) and are never included in emails.",
        }),
        text: [
          "Halden Health — Resume Your Quiz",
          "",
          "Use your private link below to continue where you left off:",
          resumeUrl,
          "",
          expiresAt ? `Expires at: ${expiresAt}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      }
    }

    case "subscription-renewal-reminder": {
      const renewalDate = String(data.next_renewal_at ?? "")
      const currency = String(data.currency_code ?? "usd").toUpperCase()
      const amount = Number(data.amount ?? 0).toFixed(2)
      const editUrl = String(
        data.edit_url ?? "http://localhost:8000/account/subscriptions"
      )
      const items = (data.items as Array<{
        title?: string
        sku?: string | null
        quantity?: number
      }>) ?? []
      const list = formatLineItems(items)

      return {
        subject: "Reminder: Your Halden Health box renews in 3 days",
        html: wrapHaldenBrandedHtml({
          preheader: `Upcoming renewal (${currency} ${amount}) on ${renewalDate}. Edit or skip anytime.`,
          eyebrow: "3-Day Renewal Reminder",
          headline: "Your next box ships soon",
          bodyHtml: `<p style="margin:0 0 12px;">Your Halden Health subscription is scheduled to renew on <strong>${escapeHtml(
            renewalDate
          )}</strong> for <strong>${escapeHtml(currency)} ${escapeHtml(
            amount
          )}</strong>.</p><p style="margin:0 0 6px;font-weight:600;">What is in your box:</p>${list.html}`,
          ctaLabel: "Edit box, swap items, or skip",
          ctaUrl: editUrl,
        }),
        text: [
          "Halden Health — 3-Day Renewal Reminder",
          "",
          `Scheduled renewal date: ${renewalDate}`,
          `Estimated charge: ${currency} ${amount}`,
          "",
          "Box contents:",
          list.text,
          "",
          `Edit or manage your box: ${editUrl}`,
        ].join("\n"),
      }
    }

    case "subscription-payment-failed": {
      const subscriptionId = String(data.subscription_id ?? "")
      const status = String(data.status ?? "past_due")
      const isCancelled = status === "cancelled"
      const currency = String(data.currency_code ?? "usd").toUpperCase()
      const amount = Number(data.amount ?? 0).toFixed(2)
      const reason = String(data.reason ?? "Payment declined")
      const nextRetryAt = data.next_retry_at ? String(data.next_retry_at) : null
      const updateUrl = String(
        data.update_payment_url ??
          `http://localhost:8000/account/subscriptions/${encodeURIComponent(
            subscriptionId
          )}?action=update-payment`
      )

      const copy = isCancelled
        ? "All automatic payment retries (days 1, 3, and 7) were unsuccessful, so your subscription has been cancelled. Update your payment method to reactivate anytime."
        : `Your renewal charge of ${currency} ${amount} did not go through (${reason}). We will automatically retry on ${
            nextRetryAt ?? "your next scheduled retry date"
          }.`

      return {
        subject: isCancelled
          ? "Action required: Your Halden Health subscription was cancelled"
          : `Action required: Update your payment method (${currency} ${amount})`,
        html: wrapHaldenBrandedHtml({
          preheader: copy,
          eyebrow: "Billing Notice",
          headline: isCancelled
            ? "Subscription cancelled after payment retries"
            : "Update your payment method",
          bodyHtml: `<p style="margin:0 0 12px;">${escapeHtml(copy)}</p><p style="margin:0;font-size:13px;color:#5c6661;">Subscription ID: <code>${escapeHtml(subscriptionId)}</code></p>`,
          ctaLabel: "Update payment method",
          ctaUrl: updateUrl,
        }),
        text: [
          copy,
          "",
          `Update your payment method: ${updateUrl}`,
          `Subscription ID: ${subscriptionId}`,
        ].join("\n"),
      }
    }

    case "subscription-paused": {
      const subscriptionId = String(data.subscription_id ?? "")
      const pauseUntil = String(data.pause_until ?? "")
      const manageUrl = String(
        data.manage_url ??
          `http://localhost:8000/account/subscriptions/${encodeURIComponent(
            subscriptionId
          )}`
      )

      return {
        subject: "Your Halden Health subscription is paused",
        html: wrapHaldenBrandedHtml({
          preheader: `Your subscription is paused until ${pauseUntil}.`,
          eyebrow: "Subscription Paused",
          headline: "Your subscription has been paused",
          bodyHtml: `<p style="margin:0 0 12px;">No charges will run while paused. Your deliveries are scheduled to automatically resume on <strong>${escapeHtml(
            pauseUntil
          )}</strong>.</p>`,
          ctaLabel: "Resume early or manage plan",
          ctaUrl: manageUrl,
        }),
        text: [
          "Halden Health — Subscription Paused",
          "",
          `Paused until: ${pauseUntil}`,
          `Manage or resume early: ${manageUrl}`,
        ].join("\n"),
      }
    }

    case "subscription-resumed": {
      const subscriptionId = String(data.subscription_id ?? "")
      const nextRenewalAt = String(data.next_renewal_at ?? "")
      const manageUrl = String(
        data.manage_url ??
          `http://localhost:8000/account/subscriptions/${encodeURIComponent(
            subscriptionId
          )}`
      )

      return {
        subject: "Your Halden Health subscription is active again",
        html: wrapHaldenBrandedHtml({
          preheader: `Welcome back — next renewal scheduled for ${nextRenewalAt}.`,
          eyebrow: "Subscription Resumed",
          headline: "Your subscription has been resumed",
          bodyHtml: `<p style="margin:0 0 12px;">Your daily plan is active again. Your next renewal charge is scheduled for <strong>${escapeHtml(
            nextRenewalAt
          )}</strong>.</p>`,
          ctaLabel: "Manage your subscription",
          ctaUrl: manageUrl,
        }),
        text: [
          "Halden Health — Subscription Resumed",
          "",
          `Next renewal date: ${nextRenewalAt}`,
          `Manage your subscription: ${manageUrl}`,
        ].join("\n"),
      }
    }

    case "subscription-cancelled": {
      const subscriptionId = String(data.subscription_id ?? "")
      const reason = data.reason ? String(data.reason) : null
      const manageUrl = String(
        data.manage_url ??
          `http://localhost:8000/account/subscriptions/${encodeURIComponent(
            subscriptionId
          )}`
      )

      return {
        subject: "Your Halden Health subscription has been cancelled",
        html: wrapHaldenBrandedHtml({
          preheader: "Confirmation that your Halden Health subscription was cancelled.",
          eyebrow: "Subscription Cancelled",
          headline: "Your subscription is cancelled",
          bodyHtml: `<p style="margin:0 0 12px;">We have cancelled subscription <code>${escapeHtml(
            subscriptionId
          )}</code> so you will not receive future renewal charges.${
            reason ? ` Recorded reason: <em>${escapeHtml(reason)}</em>.` : ""
          }</p>`,
          ctaLabel: "Reactivate anytime",
          ctaUrl: manageUrl,
        }),
        text: [
          "Halden Health — Subscription Cancelled",
          "",
          `Subscription ${subscriptionId} has been cancelled.`,
          reason ? `Reason: ${reason}` : "",
          `Reactivate anytime: ${manageUrl}`,
        ]
          .filter(Boolean)
          .join("\n"),
      }
    }

    case "review-request":
    case "review-reminder": {
      const isReminder = template === "review-reminder"
      const reviewUrl = String(data.review_url ?? "http://localhost:8000/shop")
      const unsubscribeUrl = String(
        data.unsubscribe_url ?? "http://localhost:8000/account/privacy"
      )
      const orderNumber = data.display_id ? `#${data.display_id}` : ""
      const products = Array.isArray(data.products)
        ? (data.products as Array<{
            product_id?: string
            title?: string
            thumbnail?: string | null
            star_urls?: Array<{ rating: number; url: string }>
          }>)
        : []

      const rowsHtml = products
        .map((product) => {
          const title = escapeHtml(product.title ?? "Halden supplement")
          const thumbHtml = product.thumbnail
            ? `<img src="${escapeHtml(product.thumbnail)}" alt="" width="48" height="48" style="border-radius:4px;object-fit:cover;display:block;" />`
            : `<div style="width:48px;height:48px;background-color:#f4f2ec;border-radius:4px;"></div>`
          const stars = (product.star_urls ?? [1, 2, 3, 4, 5].map((r) => ({
            rating: r,
            url: `${reviewUrl}?product=${encodeURIComponent(String(product.product_id ?? ""))}&rating=${r}`,
          })))
            .map(
              (star) =>
                `<a href="${escapeHtml(star.url)}" style="display:inline-block;padding:4px 6px;margin-right:4px;border:1px solid #d6d6d6;border-radius:4px;text-decoration:none;color:#132a23;font-size:13px;font-weight:600;">&#9733; ${star.rating}</a>`
            )
            .join("")

          return `<tr>
            <td style="padding:12px 0;border-bottom:1px solid #ece8df;width:60px;vertical-align:top;">${thumbHtml}</td>
            <td style="padding:12px 0;border-bottom:1px solid #ece8df;vertical-align:top;">
              <div style="font-weight:600;color:#132a23;margin-bottom:6px;">${title}</div>
              <div>${stars}</div>
            </td>
          </tr>`
        })
        .join("")

      const rowsText = products
        .map((p) => `- ${p.title ?? "Halden supplement"}`)
        .join("\n")

      const subject = isReminder
        ? "Still have a minute for a quick review?"
        : "How’s your Halden order going?"

      const headline = isReminder
        ? "Still have a minute to share how it’s going?"
        : `How’s your Halden order${orderNumber ? ` ${orderNumber}` : ""} going?`

      const intro = isReminder
        ? "A quick review helps other customers compare dosing, taste, and tolerability. These items from your order are still waiting:"
        : "You’ve had two weeks with your daily routine. Tap a star below to review any supplement in your order:"

      return {
        subject,
        html: wrapHaldenBrandedHtml({
          preheader: intro,
          eyebrow: "Verified Buyer Review",
          headline,
          bodyHtml: `<p style="margin:0 0 14px;">${escapeHtml(intro)}</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;">${rowsHtml}</table>
            <p style="margin:12px 0 0;font-size:12px;color:#5c6661;">
              Reviews from verified buyers only. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#132a23;">Unsubscribe from review emails</a>.
            </p>`,
          ctaLabel: "Review your order",
          ctaUrl: reviewUrl,
          footerNote:
            "Reviews from verified buyers only · Halden Health",
        }),
        text: [
          subject,
          "",
          intro,
          "",
          rowsText,
          "",
          `Review your order: ${reviewUrl}`,
          `Unsubscribe from review emails: ${unsubscribeUrl}`,
        ].join("\n"),
      }
    }

    default: {
      const subject = String(data.subject ?? "Notification from Halden Health")
      const message = String(
        data.message ?? data.text ?? "You have an update from Halden Health."
      )
      return {
        subject,
        html: wrapHaldenBrandedHtml({
          preheader: message,
          eyebrow: "Update",
          headline: subject,
          bodyHtml: `<p style="margin:0;">${escapeHtml(message)}</p>`,
        }),
        text: `${subject}\n\n${message}`,
      }
    }
  }
}
