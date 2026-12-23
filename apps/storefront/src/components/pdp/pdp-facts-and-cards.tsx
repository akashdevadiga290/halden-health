import Link from "next/link"
import { cn } from "@/lib/cn"
import type { PdpProductDetail } from "@/lib/pdp-catalog"

/**
 * PDP Product Facts + Evidence / Cautions / Batch 3-card Grid matching Figma
 * nodes 944:2975, 944:2995, 1068:5201, 1069:5295, and 1069:5318.
 */
export function PdpFactsAndCards({ detail }: { detail: PdpProductDetail }) {
  const { product, facts, evidenceSummary, cautionsText, batchCode } = detail

  const factRows: Array<{ label: string; value: string }> = [
    { label: "KEY BENEFITS", value: facts.keyBenefits },
    { label: "WHO IT’S FOR", value: facts.whoItsFor },
    { label: "HOW TO USE", value: facts.howToUse },
    { label: "WHY THIS FORM", value: facts.whyThisForm },
    { label: "WHAT TO EXPECT", value: facts.whatToExpect },
  ]

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col">
      {/* Product Facts */}
      <section
        aria-labelledby="pdp-facts-heading"
        className="flex w-full flex-col gap-[24px] px-[16px] py-[40px] sm:gap-[32px] sm:px-[32px] sm:py-[48px] lg:flex-row lg:items-start lg:gap-[64px] lg:p-[60px]"
      >
        <div className="flex w-full shrink-0 flex-col gap-[12px] lg:w-[450px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            WHAT IT IS
          </p>
          <h2
            id="pdp-facts-heading"
            className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
          >
            {facts.whatItIs}
          </h2>
        </div>

        <div className="flex min-w-0 flex-1 flex-col border-t border-black">
          {factRows.map((row) => (
            <div
              key={row.label}
              className="flex flex-col gap-[6px] border-b border-[#d6d6d6] py-[16px] lg:flex-row lg:items-start lg:gap-[24px] lg:py-[20px]"
            >
              <p className="shrink-0 font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black lg:w-[180px] lg:text-[16px] lg:leading-[24px]">
                {row.label}
              </p>
              <p className="flex-1 font-manrope text-[14px] font-normal leading-[20px] text-[#666] lg:text-[16px] lg:leading-[24px]">
                {row.value}
              </p>
            </div>
          ))}

          {/* Ingredients Row */}
          <div className="flex flex-col gap-[6px] border-b border-[#d6d6d6] py-[16px] lg:flex-row lg:items-start lg:gap-[24px] lg:py-[20px]">
            <p className="shrink-0 font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black lg:w-[180px] lg:text-[16px] lg:leading-[24px]">
              INGREDIENTS
            </p>
            <p className="flex-1 font-manrope text-[14px] font-normal leading-[20px] text-[#666] lg:text-[16px] lg:leading-[24px]">
              {facts.ingredients.map((item, idx) => (
                <span key={`${item.name}-${idx}`}>
                  {idx > 0 ? ", " : ""}
                  {item.slug ? (
                    <Link
                      href={`/ingredients/${item.slug}`}
                      className="underline decoration-solid underline-offset-2 hover:text-black"
                    >
                      {item.name}
                    </Link>
                  ) : (
                    <span className="underline decoration-solid underline-offset-2">
                      {item.name}
                    </span>
                  )}
                </span>
              ))}
            </p>
          </div>
        </div>
      </section>

      {/* Evidence, Cautions, Batch Cards */}
      <section
        aria-label="Evidence grade, safety cautions, and batch certificate"
        className="grid w-full grid-cols-1 gap-[16px] px-[16px] py-[40px] sm:px-[32px] sm:py-[48px] lg:grid-cols-3 lg:gap-[24px] lg:p-[60px]"
      >
        {/* Evidence Card */}
        <article className="flex flex-col justify-between gap-[12px] bg-black p-[28px] text-white">
          <div className="flex flex-col gap-[12px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#d6d6d6] sm:text-[16px] sm:leading-[24px]">
              EVIDENCE
            </p>
            <p className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-white sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px]">
              {product.grade}
            </p>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-white sm:text-[16px] sm:leading-[24px]">
              {evidenceSummary}
            </p>
          </div>
          <Link
            href="/science/how-we-grade"
            className="pt-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white hover:underline sm:text-[16px] sm:leading-[24px]"
          >
            HOW WE GRADE →
          </Link>
        </article>

        {/* Cautions Card */}
        <article className="flex flex-col justify-between gap-[12px] bg-[#fff599] p-[28px] text-black">
          <div className="flex flex-col gap-[12px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black sm:text-[16px] sm:leading-[24px]">
              ⚠ CAUTIONS
            </p>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
              {cautionsText}
            </p>
          </div>
          <Link
            href={`/interactions?product=${encodeURIComponent(product.handle)}`}
            className="pt-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black hover:underline sm:text-[16px] sm:leading-[24px]"
          >
            OPEN INTERACTION CHECKER →
          </Link>
        </article>

        {/* Batch Card */}
        <article className="flex flex-col justify-between gap-[12px] border border-black bg-white p-[28px] text-black">
          <div className="flex flex-col items-start gap-[12px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black sm:text-[16px] sm:leading-[24px]">
              {`BATCH ${batchCode}`}
            </p>
            <span className="inline-flex items-center gap-[6px] bg-[#99f5c8] px-[8px] py-[4px]">
              <span
                aria-hidden="true"
                className={cn("size-[8px] shrink-0 bg-[#00e676]")}
              />
              <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black sm:text-[16px] sm:leading-[24px]">
                CERTIFICATE PASSED
              </span>
            </span>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              Tested by an independent lab for identity, potency, heavy metals and microbes.
            </p>
          </div>
          <Link
            href={`/batch?code=${encodeURIComponent(batchCode)}`}
            className="pt-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black hover:underline sm:text-[16px] sm:leading-[24px]"
          >
            LOOK UP YOUR BATCH →
          </Link>
        </article>
      </section>
    </div>
  )
}
