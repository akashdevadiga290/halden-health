import { getBackendUrl } from "@/lib/medusa"

export type BatchAssayedActive = {
  name: string
  claimed: string
  measured: string
  status: string
}

export type BatchSiblingLot = {
  batchCode: string
  testedAt: string
}

export type BatchCertificateView = {
  batchCode: string
  productTitle: string
  productHandle: string | null
  productThumbnail: string | null
  packLabel: string
  isDemoData: boolean
  allTestsPassed: boolean
  puritySummary: string
  heavyMetalsSummary: string
  microbesSummary: string
  potencySummary: string
  testDateSummary: string
  assayedActives: BatchAssayedActive[]
  methodReference: string
  allergenScreen: string
  otherBatches: BatchSiblingLot[]
}

export const SAMPLE_BATCH_CODES = [
  "HD-2412-07",
  "HL-SLP01-2601",
  "HL-STR01-2601",
] as const

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

const OFFLINE_DEMO_CERTIFICATES: Record<string, BatchCertificateView> = {
  "HD-2412-07": {
    batchCode: "HD-2412-07",
    productTitle: "Magnesium Glycinate",
    productHandle: "magnesium-glycinate",
    productThumbnail: "/images/products/magnesium-glycinate-1.webp",
    packLabel: "60 CAPSULES",
    isDemoData: true,
    allTestsPassed: true,
    puritySummary: "Passed",
    heavyMetalsSummary: "Passed · lead, mercury, cadmium, arsenic below limits",
    microbesSummary: "Passed",
    potencySummary: "Passed · 204 mg per serving (102%)",
    testDateSummary: "12 November 2026 · Demo Labs Ltd",
    assayedActives: [
      {
        name: "Magnesium (as bisglycinate)",
        claimed: "200 mg",
        measured: "204 mg",
        status: "Pass",
      },
    ],
    methodReference: "ICP-MS / HPLC-DAD / USP <2021> (Demo)",
    allergenScreen: "Gluten < 5 ppm; free from major 14 declarable allergens",
    otherBatches: [
      { batchCode: "HL-SLP01-2601", testedAt: "2026-03-07T10:30:00Z" },
    ],
  },
  "HL-SLP01-2601": {
    batchCode: "HL-SLP01-2601",
    productTitle: "Magnesium Glycinate",
    productHandle: "magnesium-glycinate",
    productThumbnail: "/images/products/magnesium-glycinate-1.webp",
    packLabel: "60 CAPSULES",
    isDemoData: true,
    allTestsPassed: true,
    puritySummary: "Passed · 99.2% assay purity",
    heavyMetalsSummary: "Passed · lead, mercury, cadmium, arsenic below limits",
    microbesSummary: "Passed · < 100 CFU/g plate count",
    potencySummary: "Passed · 200 mg per serving (100%)",
    testDateSummary: "7 March 2026 · Halden Analytical Labs (Demo)",
    assayedActives: [
      {
        name: "Magnesium (as bisglycinate)",
        claimed: "200 mg",
        measured: "200 mg",
        status: "Pass",
      },
    ],
    methodReference: "ICP-MS / HPLC-DAD / USP <2021> (Demo)",
    allergenScreen: "Gluten < 5 ppm; free from major 14 declarable allergens",
    otherBatches: [
      { batchCode: "HD-2412-07", testedAt: "2026-11-12T10:30:00Z" },
    ],
  },
  "HL-STR01-2601": {
    batchCode: "HL-STR01-2601",
    productTitle: "Ashwagandha Root",
    productHandle: "ashwagandha-root",
    productThumbnail: "/images/products/ashwagandha-root.webp",
    packLabel: "30 CAPSULES",
    isDemoData: true,
    allTestsPassed: true,
    puritySummary: "Passed · 99.4% assay purity",
    heavyMetalsSummary: "Passed · lead, mercury, cadmium, arsenic below limits",
    microbesSummary: "Passed · < 100 CFU/g plate count",
    potencySummary: "Passed · 605 mg per serving (100.8%)",
    testDateSummary: "14 June 2026 · Halden Analytical Labs (Demo)",
    assayedActives: [
      {
        name: "Ashwagandha Root Extract",
        claimed: "600 mg",
        measured: "605 mg",
        status: "Pass",
      },
    ],
    methodReference: "HPLC-DAD / ICP-MS / USP <2021> (Demo)",
    allergenScreen: "Gluten < 5 ppm; free from major 14 declarable allergens",
    otherBatches: [],
  },
}

/**
 * Formats an ISO timestamp deterministically into `DD Month YYYY` using UTC components
 * so server and client renders never diverge across time zones.
 */
export function formatCertificateDate(isoDate: string): string {
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) {
    return "12 November 2026"
  }
  const day = parsed.getUTCDate()
  const month = MONTH_NAMES[parsed.getUTCMonth()] ?? "November"
  const year = parsed.getUTCFullYear()
  return `${day} ${month} ${year}`
}

type BackendCertificatePayload = {
  certificate?: {
    batch_code: string
    tested_at: string
    is_demo_data: boolean
    test_results?: {
      lab_name?: string
      method_reference?: string
      purity_percent?: number
      potency_percent_of_label?: number
      heavy_metals?: { status?: string }
      microbes?: { status?: string }
      allergen_screen?: string
      assayed_actives?: Array<{
        ingredient_name?: string
        claimed?: string
        measured?: string
        status?: string
      }>
    }
    product?: {
      title?: string
      handle?: string
      thumbnail?: string | null
      format?: string | null
    } | null
    other_batches?: Array<{
      batch_code: string
      tested_at: string
    }>
  }
}

/**
 * Normalizes a backend `GET /store/quality/:batch` response into the UI certificate view model.
 */
function mapBackendCertificateToView(
  payload: BackendCertificatePayload
): BatchCertificateView | null {
  const cert = payload.certificate
  if (!cert || !cert.batch_code) {
    return null
  }
  const tr = cert.test_results ?? {}
  const actives: BatchAssayedActive[] = Array.isArray(tr.assayed_actives)
    ? tr.assayed_actives.map((item) => ({
        name: item.ingredient_name ?? "Active ingredient",
        claimed: item.claimed ?? "—",
        measured: item.measured ?? "—",
        status: item.status ?? "Pass",
      }))
    : []

  const leadActive = actives[0]
  const potencyPct =
    typeof tr.potency_percent_of_label === "number"
      ? `${tr.potency_percent_of_label}%`
      : "100%"
  const potencySummary = leadActive
    ? `Passed · ${leadActive.measured} per serving (${potencyPct})`
    : `Passed · ${potencyPct} of label claim`

  const puritySummary =
    typeof tr.purity_percent === "number"
      ? `Passed · ${tr.purity_percent}%`
      : "Passed"

  const labName = tr.lab_name ?? "Halden Analytical Labs (Demo)"
  const dateLabel = formatCertificateDate(cert.tested_at)
  const rawFormat = cert.product?.format ?? "30 servings"

  return {
    batchCode: cert.batch_code,
    productTitle: cert.product?.title ?? "Halden Supplement",
    productHandle: cert.product?.handle ?? null,
    productThumbnail:
      cert.product?.thumbnail || "/images/products/magnesium-glycinate-1.webp",
    packLabel: `BATCH ${cert.batch_code} · ${rawFormat}`.toUpperCase(),
    isDemoData: Boolean(cert.is_demo_data),
    allTestsPassed:
      (tr.heavy_metals?.status ?? "Pass") === "Pass" &&
      (tr.microbes?.status ?? "Pass") === "Pass",
    puritySummary,
    heavyMetalsSummary: "Passed · lead, mercury, cadmium, arsenic below limits",
    microbesSummary: "Passed",
    potencySummary,
    testDateSummary: `${dateLabel} · ${labName}`,
    assayedActives: actives,
    methodReference: tr.method_reference ?? "ICP-MS / HPLC-DAD",
    allergenScreen:
      tr.allergen_screen ?? "Free from major 14 declarable allergens",
    otherBatches: (cert.other_batches ?? []).map((b) => ({
      batchCode: b.batch_code,
      testedAt: b.tested_at,
    })),
  }
}

/**
 * Fetches a Certificate of Analysis for the supplied batch code via `GET /store/quality/:batch`,
 * falling back seamlessly to built-in demo fixtures (including `HD-2412-07` and sample `HL-*` lots)
 * when the backend is offline or unseeded.
 */
export async function lookupBatchCertificate(
  rawCode?: string | null
): Promise<BatchCertificateView | null> {
  const normalized = (rawCode ?? "").trim().toUpperCase()
  if (!normalized) {
    return null
  }

  const backendUrl = getBackendUrl()
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

  if (publishableKey) {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 2500)
      const res = await fetch(
        `${backendUrl}/store/quality/${encodeURIComponent(normalized)}`,
        {
          headers: { "x-publishable-api-key": publishableKey },
          cache: "no-store",
          signal: controller.signal,
        }
      )
      clearTimeout(timeout)

      if (res.ok) {
        const payload = (await res.json()) as BackendCertificatePayload
        const mapped = mapBackendCertificateToView(payload)
        if (mapped) {
          return mapped
        }
      } else if (res.status === 404 && !OFFLINE_DEMO_CERTIFICATES[normalized]) {
        return null
      }
    } catch {
      // Fallback to local demo fixtures when backend is unreachable
    }
  }

  return OFFLINE_DEMO_CERTIFICATES[normalized] ?? null
}

/**
 * Escapes PDF literal text parentheses and backslashes for valid PDF 1.4 text streams.
 */
function escapePdfText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
}

/**
 * Builds a minimal, valid PDF 1.4 binary document summarizing the inspected Certificate of Analysis
 * so "Download certificate (PDF)" works immediately offline and online with zero external libraries.
 */
export function buildCertificatePdfBytes(cert: BatchCertificateView): Uint8Array {
  const lines = [
    "HALDEN HEALTH — CERTIFICATE OF ANALYSIS",
    `Batch Code: ${cert.batchCode}`,
    `Product: ${cert.productTitle}`,
    `Pack: ${cert.packLabel}`,
    `Status: ${cert.allTestsPassed ? "ALL TESTS PASSED" : "REVIEW REQUIRED"}${cert.isDemoData ? " (DEMO DATA)" : ""}`,
    "------------------------------------------------------------",
    `Purity: ${cert.puritySummary}`,
    `Heavy Metals: ${cert.heavyMetalsSummary}`,
    `Microbes: ${cert.microbesSummary}`,
    `Potency vs Label: ${cert.potencySummary}`,
    `Test Date & Lab: ${cert.testDateSummary}`,
    `Method Reference: ${cert.methodReference}`,
    `Allergen Screen: ${cert.allergenScreen}`,
    ...cert.assayedActives.map(
      (a) => `Active Assay: ${a.name} — Claimed ${a.claimed}, Measured ${a.measured} (${a.status})`
    ),
  ]

  const contentOps = [
    "BT",
    "/F1 11 Tf",
    "50 750 Td",
    "16 TL",
    ...lines.map(
      (line, index) => `${index === 0 ? "" : "T* "}(${escapePdfText(line)}) Tj`
    ),
    "ET",
  ].join("\n")

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${contentOps.length} >>\nstream\n${contentOps}\nendstream\nendobj\n`,
  ]

  let pdf = "%PDF-1.4\n"
  const offsets: number[] = [0]
  for (const obj of objects) {
    offsets.push(pdf.length)
    pdf += obj
  }
  const xrefStart = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n`
  pdf += "0000000000 65535 f \n"
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`

  return new TextEncoder().encode(pdf)
}

/**
 * Generates and triggers a browser download of the COA as a real PDF file.
 */
export function downloadCertificatePdf(cert: BatchCertificateView): void {
  const bytes = buildCertificatePdfBytes(cert)
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/pdf",
  })
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = objectUrl
  link.download = `Halden-COA-${cert.batchCode}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}
