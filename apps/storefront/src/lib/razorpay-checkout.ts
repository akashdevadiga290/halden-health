"use client"

export type RazorpayPaymentResponse = {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

type RazorpayInstance = {
  open: () => void
  on: (
    event: string,
    handler: (payload: {
      error?: { description?: string; reason?: string }
    }) => void
  ) => void
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance

export type OpenRazorpayCheckoutParams = {
  keyId: string
  orderId: string
  amountPaise: number
  currency: string
  name?: string
  description?: string
  prefill?: {
    name?: string
    email?: string
    contact?: string
  }
  preferredMethod?: "card" | "upi" | "netbanking"
}

const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js"

/**
 * Loads the official Razorpay Checkout.js script lazily in the browser when the customer
 * initiates a Razorpay payment session.
 */
export async function loadRazorpayCheckoutScript(): Promise<RazorpayConstructor> {
  if (typeof window === "undefined") {
    throw new Error("Razorpay Checkout can only run in the browser.")
  }

  const win = window as Window & { Razorpay?: RazorpayConstructor }
  if (win.Razorpay) {
    return win.Razorpay
  }

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_SCRIPT_SRC}"]`
    )
    if (existing) {
      if (win.Razorpay) {
        resolve()
        return
      }
      existing.addEventListener("load", () => resolve(), { once: true })
      existing.addEventListener(
        "error",
        () => reject(new Error("Failed to load Razorpay Checkout script.")),
        { once: true }
      )
      return
    }

    const script = document.createElement("script")
    script.src = RAZORPAY_SCRIPT_SRC
    script.async = true
    script.onload = () => resolve()
    script.onerror = () =>
      reject(new Error("Failed to load Razorpay Checkout script."))
    document.body.appendChild(script)
  })

  if (!win.Razorpay) {
    throw new Error("Razorpay Checkout failed to initialize.")
  }

  return win.Razorpay
}

/**
 * Opens the Razorpay Checkout modal for an initiated Razorpay order and resolves with the
 * signed payment payload returned by Razorpay upon authorization.
 */
export async function openRazorpayCheckout(
  params: OpenRazorpayCheckoutParams
): Promise<RazorpayPaymentResponse> {
  const Razorpay = await loadRazorpayCheckoutScript()

  return await new Promise<RazorpayPaymentResponse>((resolve, reject) => {
    let settled = false

    const settleResolve = (value: RazorpayPaymentResponse) => {
      if (settled) {
        return
      }
      settled = true
      resolve(value)
    }

    const settleReject = (err: Error) => {
      if (settled) {
        return
      }
      settled = true
      reject(err)
    }

    const options: Record<string, unknown> = {
      key: params.keyId,
      order_id: params.orderId,
      amount: params.amountPaise,
      currency: params.currency.toUpperCase(),
      name: params.name ?? "Halden Health",
      description: params.description ?? "Halden Health Order",
      prefill: {
        name: params.prefill?.name || undefined,
        email: params.prefill?.email || undefined,
        contact: params.prefill?.contact || undefined,
      },
      theme: {
        color: "#000000",
      },
      modal: {
        ondismiss: () => {
          settleReject(
            new Error(
              "Razorpay checkout was cancelled before payment completed."
            )
          )
        },
      },
      handler: (response: RazorpayPaymentResponse) => {
        if (
          !response?.razorpay_order_id ||
          !response?.razorpay_payment_id ||
          !response?.razorpay_signature
        ) {
          settleReject(
            new Error("Razorpay returned an incomplete payment confirmation.")
          )
          return
        }
        settleResolve(response)
      },
    }

    if (params.preferredMethod) {
      options.config = {
        display: {
          preferences: {
            show_default_blocks: true,
          },
        },
      }
    }

    const instance = new Razorpay(options)
    instance.on("payment.failed", (event) => {
      const description =
        event?.error?.description ||
        event?.error?.reason ||
        "Payment was declined by Razorpay."
      settleReject(new Error(description))
    })
    instance.open()
  })
}
