import { defineConfig, loadEnv } from "@medusajs/framework/utils"
import type { InputConfigModules } from "@medusajs/framework/types"

loadEnv(process.env.NODE_ENV || "development", process.cwd())

/**
 * Builds PostgreSQL driver SSL options when DATABASE_SSL is enabled (required for Supabase).
 */
function resolveDatabaseDriverOptions() {
  if (process.env.DATABASE_SSL !== "true") {
    return undefined
  }

  return {
    connection: {
      ssl: {
        rejectUnauthorized: false,
      },
    },
  }
}

/**
 * Enables Redis-backed event bus, caching, workflow engine, and locking when REDIS_URL is set.
 */
function resolveRedisModules(): InputConfigModules {
  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) {
    return []
  }

  return [
    {
      resolve: "@medusajs/medusa/workflow-engine-redis",
      options: {
        redis: {
          redisUrl,
        },
      },
    },
    {
      resolve: "@medusajs/medusa/cache-redis",
      options: {
        redisUrl,
      },
    },
    {
      resolve: "@medusajs/medusa/caching",
      options: {
        providers: [
          {
            id: "caching-redis",
            resolve: "@medusajs/medusa/caching-redis",
            is_default: true,
            options: {
              redisUrl,
            },
          },
        ],
      },
    },
    {
      resolve: "@medusajs/medusa/event-bus-redis",
      options: {
        redisUrl,
      },
    },
    {
      resolve: "@medusajs/medusa/locking",
      options: {
        providers: [
          {
            id: "locking-redis",
            resolve: "@medusajs/medusa/locking-redis",
            is_default: true,
            options: {
              redisUrl,
            },
          },
        ],
      },
    },
  ]
}

/**
 * Enables the S3 file provider (MinIO locally or cloud S3 later) when bucket credentials are set.
 */
function resolveFileModules(): InputConfigModules {
  const bucket = process.env.S3_BUCKET
  const accessKeyId = process.env.S3_ACCESS_KEY_ID
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY
  const fileUrl = process.env.S3_FILE_URL
  const region = process.env.S3_REGION

  if (!bucket || !accessKeyId || !secretAccessKey || !fileUrl || !region) {
    return []
  }

  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === "true"

  return [
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          {
            id: "s3",
            resolve: "@medusajs/medusa/file-s3",
            options: {
              authentication_method: "access-key",
              file_url: fileUrl,
              access_key_id: accessKeyId,
              secret_access_key: secretAccessKey,
              region,
              bucket,
              prefix: process.env.S3_PREFIX || "",
              endpoint: process.env.S3_ENDPOINT || undefined,
              additional_client_config: forcePathStyle
                ? { forcePathStyle: true }
                : undefined,
            },
          },
        ],
      },
    },
  ]
}

/**
 * Registers Stripe Tax, Shippo fulfillment, and Stripe/PayPal/Razorpay payment providers
 * so regional capabilities work in local dev and automatically go live once keys are supplied.
 */
function resolveCommerceProviderModules(): InputConfigModules {
  const isProd = process.env.NODE_ENV === "production"
  const stripeApiKey =
    process.env.STRIPE_API_KEY ||
    (!isProd ? "sk_test_halden_placeholder_unset" : undefined)

  return [
    {
      resolve: "@medusajs/medusa/tax",
      options: {
        providers: [
          {
            resolve: "./src/modules/tax-stripe",
            id: "stripe-tax",
            options: {
              apiKey: process.env.STRIPE_API_KEY,
            },
          },
        ],
      },
    },
    {
      resolve: "@medusajs/medusa/fulfillment",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/fulfillment-manual",
            id: "manual",
            options: {},
          },
          {
            resolve: "./src/modules/fulfillment-shippo",
            id: "shippo",
            options: {
              apiKey: process.env.SHIPPO_API_KEY,
              webhookSecret: process.env.SHIPPO_WEBHOOK_SECRET,
            },
          },
        ],
      },
    },
    {
      resolve: "@medusajs/medusa/payment",
      options: {
        providers: [
          ...(stripeApiKey
            ? [
                {
                  resolve: "@medusajs/medusa/payment-stripe",
                  id: "stripe",
                  options: {
                    apiKey: stripeApiKey,
                    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
                    automaticPaymentMethods: true,
                  },
                },
              ]
            : []),
          {
            resolve: "./src/modules/payment-paypal",
            id: "paypal",
            options: {
              clientId: process.env.PAYPAL_CLIENT_ID,
              clientSecret: process.env.PAYPAL_CLIENT_SECRET,
              sandbox: process.env.PAYPAL_SANDBOX !== "false",
              webhookId: process.env.PAYPAL_WEBHOOK_ID,
            },
          },
          {
            resolve: "./src/modules/payment-razorpay",
            id: "razorpay",
            options: {
              keyId: process.env.RAZORPAY_KEY_ID,
              keySecret: process.env.RAZORPAY_KEY_SECRET,
              webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
            },
          },
        ],
      },
    },
    {
      resolve: "@medusajs/medusa/notification",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/notification-local",
            id: "local",
            options: {
              channels: ["feed"],
            },
          },
          {
            resolve: "./src/modules/notification-resend",
            id: "resend",
            options: {
              channels: ["email"],
              apiKey: process.env.RESEND_API_KEY,
              from: process.env.EMAIL_FROM,
              testOverrideTo: process.env.RESEND_TEST_OVERRIDE_TO,
              smtpHost: process.env.SMTP_HOST,
              smtpPort: process.env.SMTP_PORT
                ? Number(process.env.SMTP_PORT)
                : 1025,
            },
          },
        ],
      },
    },
  ]
}

/**
 * Resolves the Medusa worker mode from MEDUSA_WORKER_MODE, defaulting to "shared".
 */
function resolveWorkerMode(): "shared" | "worker" | "server" {
  const mode = process.env.MEDUSA_WORKER_MODE
  if (mode === "worker" || mode === "server" || mode === "shared") {
    return mode
  }
  return "shared"
}

const databaseDriverOptions = resolveDatabaseDriverOptions()

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    ...(databaseDriverOptions ? { databaseDriverOptions } : {}),
    ...(process.env.REDIS_URL ? { redisUrl: process.env.REDIS_URL } : {}),
    workerMode: resolveWorkerMode(),
    http: {
      storeCors: process.env.STORE_CORS || "http://localhost:8000",
      adminCors:
        process.env.ADMIN_CORS ||
        "http://localhost:5173,http://localhost:9000",
      authCors:
        process.env.AUTH_CORS ||
        "http://localhost:5173,http://localhost:9000,http://localhost:8000",
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
    },
  },
  admin: {
    disable: process.env.DISABLE_MEDUSA_ADMIN === "true",
    ...(process.env.MEDUSA_BACKEND_URL
      ? { backendUrl: process.env.MEDUSA_BACKEND_URL }
      : {}),
  },
  modules: [
    {
      resolve: "./src/modules/science",
    },
    {
      resolve: "./src/modules/safety",
    },
    {
      resolve: "./src/modules/privacy",
    },
    {
      resolve: "./src/modules/quiz",
    },
    {
      resolve: "./src/modules/subscription",
    },
    {
      resolve: "./src/modules/integration",
    },
    {
      resolve: "./src/modules/review",
    },
    ...resolveCommerceProviderModules(),
    ...resolveRedisModules(),
    ...resolveFileModules(),
  ],
})
