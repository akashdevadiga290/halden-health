"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  downloadCertificatePdf,
  lookupBatchCertificate,
  SAMPLE_BATCH_CODES,
  type BatchCertificateView,
} from "@/lib/batch-lookup"

type AssayDetailRow = {
  label: string
  value: string
}

/**
 * Interactive Batch Certificate Lookup view mapped to `/batch` and `/quality/[batch]`,
 * matching Figma Desktop 1200, Tablet 641, and Mobile 360 designs.
 */
export function BatchLookupClient({
  initialCode = "HD-2412-07",
  initialCertificate = null,
}: {
  initialCode?: string
  initialCertificate?: BatchCertificateView | null
}) {
  const router = useRouter()
  const fieldId = React.useId()

  const [inputCode, setInputCode] = React.useState(initialCode)
  const [certificate, setCertificate] =
    React.useState<BatchCertificateView | null>(initialCertificate)
  const [hasSearched, setHasSearched] = React.useState(Boolean(initialCode))
  const [isLoading, setIsLoading] = React.useState(false)

  /**
   * Queries `GET /store/quality/:batch` (with demo/offline fallback) for a given batch lot code
   * and updates the URL query string cleanly without scrolling.
   */
  const executeLookup = React.useCallback(
    async (rawCode: string) => {
      const normalized = rawCode.trim().toUpperCase()
      setInputCode(normalized)
      if (!normalized) {
        setCertificate(null)
        setHasSearched(false)
        return
      }

      setIsLoading(true)
      setHasSearched(true)
      try {
        const result = await lookupBatchCertificate(normalized)
        setCertificate(result)
        router.replace(`/batch?code=${encodeURIComponent(normalized)}`, {
          scroll: false,
        })
      } finally {
        setIsLoading(false)
      }
    },
    [router]
  )

  /**
   * Handles form submission from keyboard Enter or clicking "Look up".
   */
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    void executeLookup(inputCode)
  }

  const reportRows: AssayDetailRow[] = certificate
    ? [
        { label: "PURITY", value: certificate.puritySummary },
        { label: "HEAVY METALS", value: certificate.heavyMetalsSummary },
        { label: "MICROBES", value: certificate.microbesSummary },
        { label: "POTENCY VS LABEL", value: certificate.potencySummary },
        { label: "TEST DATE", value: certificate.testDateSummary },
      ]
    : []

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="flex flex-col gap-[32px] pb-[72px] pt-[121px] md:gap-[40px] md:pb-[96px] xl:gap-[48px] xl:pb-[120px] xl:pt-[140px]">
        {/* Header */}
        <header className="flex flex-col gap-[12px] px-[16px] md:px-[32px] xl:px-[60px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
            QUALITY
          </p>
          <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
            Batch lookup
          </h1>
          <p className="max-w-[640px] font-manrope text-[16px] font-normal leading-[24px] text-[#666] md:text-[20px] md:leading-[28px]">
            Every batch is tested by an independent lab. Enter the code on your
            bottle to see its certificate.
          </p>
        </header>

        {/* Search Input + CTA */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-[12px] px-[16px] md:flex-row md:items-start md:px-[32px] xl:px-[60px]"
        >
          <div className="flex w-full flex-col gap-[8px] md:w-[440px]">
            <label
              htmlFor={fieldId}
              className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
            >
              BATCH CODE
            </label>
            <input
              id={fieldId}
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="HD-2412-07"
              autoComplete="off"
              className="w-full border-2 border-black bg-white px-[16px] py-[14px] font-manrope text-[16px] font-normal leading-[24px] text-black placeholder:text-[#666] focus:outline-none"
            />
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
              Printed on the bottom of the bottle.
            </p>
            <div className="flex flex-wrap items-center gap-[6px]">
              <span className="font-geistMono text-[11px] uppercase text-[#666]">
                TRY:
              </span>
              {SAMPLE_BATCH_CODES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void executeLookup(sample)}
                  className="border border-[#d6d6d6] bg-[#f8f8f8] px-[8px] py-[2px] font-geistMono text-[11px] uppercase text-black transition-colors hover:border-black"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex w-full items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus disabled:opacity-60 md:mt-[32px] md:w-auto md:py-[16px]"
          >
            <span>{isLoading ? "Looking up..." : "Look up"}</span>
            <img
              src="/images/icons/arrow-white.svg"
              alt=""
              aria-hidden="true"
              className="size-[18px]"
              loading="eager"
            />
          </button>
        </form>

        {/* Certificate Result Card */}
        {certificate ? (
          <section
            aria-label={`Certificate of Analysis for ${certificate.batchCode}`}
            className="flex flex-col px-[16px] md:px-[32px] xl:flex-row xl:items-stretch xl:px-[60px]"
          >
            {/* Product Summary Panel */}
            <div className="flex items-center gap-[20px] bg-[#f5f5f5] p-[20px] md:p-[24px] xl:w-[360px] xl:shrink-0 xl:flex-col xl:items-start xl:gap-[16px] xl:p-[32px]">
              <div className="relative size-[80px] shrink-0 overflow-hidden bg-white md:size-[120px] xl:size-[296px]">
                <img
                  src={
                    certificate.productThumbnail ||
                    "/images/products/magnesium-glycinate-1.webp"
                  }
                  alt={certificate.productTitle}
                  className="size-full object-cover"
                  loading="eager"
                />
              </div>
              <div className="flex min-w-0 flex-col gap-[6px]">
                {certificate.productHandle ? (
                  <Link
                    href={`/products/${encodeURIComponent(certificate.productHandle)}`}
                    className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black underline-offset-4 hover:underline md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]"
                  >
                    {certificate.productTitle}
                  </Link>
                ) : (
                  <p className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                    {certificate.productTitle}
                  </p>
                )}
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                  {`BATCH ${certificate.batchCode} · ${certificate.packLabel.replace(/^BATCH\s+\S+\s*·\s*/i, "")}`}
                </p>
              </div>
            </div>

            {/* Lab Test Report Details */}
            <div className="flex flex-1 flex-col border border-black px-[20px] py-[24px] md:px-[28px] xl:px-[40px] xl:py-[32px]">
              <div className="flex flex-wrap items-center gap-[12px] pb-[20px]">
                <span className="inline-flex items-center gap-[6px] bg-[#99f5c8] px-[10px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                  <span
                    aria-hidden="true"
                    className="size-[8px] shrink-0 bg-[#00e676]"
                  />
                  <span>
                    {certificate.allTestsPassed
                      ? "ALL TESTS PASSED"
                      : "TESTS IN REVIEW"}
                  </span>
                </span>
                {certificate.isDemoData ? (
                  <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                    DEMO DATA
                  </span>
                ) : null}
              </div>

              {reportRows.map((row) => (
                <div
                  key={row.label}
                  className="flex flex-col gap-[4px] border-t border-[#d6d6d6] py-[16px] md:flex-row md:items-start md:gap-[24px]"
                >
                  <p className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:w-[200px] md:shrink-0 md:text-[16px] md:leading-[24px]">
                    {row.label}
                  </p>
                  <p className="flex-1 font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                    {row.value}
                  </p>
                </div>
              ))}

              <div className="flex flex-wrap items-center gap-[12px] pt-[20px]">
                <button
                  type="button"
                  onClick={() => downloadCertificatePdf(certificate)}
                  className="inline-flex items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                >
                  Download certificate (PDF)
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {/* Not Found State */}
        {hasSearched && !certificate ? (
          <section
            role="status"
            aria-label="Batch code not found"
            className="px-[16px] md:px-[32px] xl:px-[60px]"
          >
            <div className="flex flex-col gap-[6px] border border-[#ff5247] p-[16px] md:flex-row md:items-center md:gap-[12px]">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                STATE · NOT FOUND
              </p>
              <p className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                We couldn’t find that batch code. Check it and try again.
              </p>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
