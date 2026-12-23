import {
  BestSellersSection,
  EvidenceExplainedSection,
  FaqSection,
  HeroSection,
  HowHaldenIsDifferentSection,
  HowSubscriptionsWorkSection,
  QuizCalloutSection,
  ReviewsSection,
  ShopByGoalSection,
} from "@/components/home"
import { fetchHomeCatalogSnapshot } from "@/lib/home-catalog"

export const revalidate = 300

/**
 * Halden Health Home Page matching the Figma Home design across desktop, tablet, and mobile:
 * annotated hero stage, 3-minute quiz call-out, comparison table, interactive goal directory,
 * best sellers with Quick Add, evidence tiers, subscription timeline, reviews, and FAQ accordion.
 */
export default async function HomePage() {
  const snapshot = await fetchHomeCatalogSnapshot()

  return (
    <div className="flex w-full flex-col gap-[64px] bg-white pb-[64px] sm:gap-[90px] sm:pb-[90px]">
      <HeroSection products={snapshot.heroProducts} />
      <QuizCalloutSection totalProducts={snapshot.totalProducts} />
      <HowHaldenIsDifferentSection />
      <ShopByGoalSection
        goals={snapshot.goals}
        totalProducts={snapshot.totalProducts}
        goalThumbnails={snapshot.goalThumbnails}
      />
      <BestSellersSection products={snapshot.bestSellers} />
      <EvidenceExplainedSection grades={snapshot.gradeCounts} />
      <HowSubscriptionsWorkSection />
      <ReviewsSection />
      <FaqSection />
    </div>
  )
}
