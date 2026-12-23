"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { QuizOptionCard } from "@/components/quiz/quiz-option-card"
import { cn } from "@/lib/cn"
import {
  clearStoredQuizDraft,
  createEmptyQuizDraft,
  QUIZ_FORMAT_CHOICES,
  QUIZ_GOAL_OPTIONS,
  QUIZ_MEDICATION_CHOICES,
  readStoredQuizDraft,
  saveStoredQuizDraft,
  submitQuizAnswers,
  type QuizDraftState,
  type QuizFormatPreference,
  type QuizMedicationValue,
} from "@/lib/quiz-client"

type QuizScreen =
  | "intro"
  | "consent"
  | "under_18"
  | "step_1"
  | "step_2"
  | "step_3"
  | "step_4"
  | "building"

const FOUR_STEP_OVERVIEW = [
  { num: "01", title: "Your goals", sub: "Pick up to 3" },
  { num: "02", title: "Your top goal", sub: "Choose the one that matters most" },
  { num: "03", title: "Safety", sub: "Pregnancy and medication" },
  { num: "04", title: "Preferences", sub: "Capsules, gummies or powders" },
]

/**
 * Maps active QuizScreen step identifier to numeric step 1..4 and uppercase header caption.
 */
function resolveStepProgressMeta(screen: QuizScreen): {
  stepNumber: number
  label: string
  introEyebrow: string
} {
  switch (screen) {
    case "step_1":
      return {
        stepNumber: 1,
        label: "STEP 1 OF 4 · YOUR GOALS",
        introEyebrow: "01 — YOUR GOALS",
      }
    case "step_2":
      return {
        stepNumber: 2,
        label: "STEP 2 OF 4 · YOUR TOP GOAL",
        introEyebrow: "02 — YOUR TOP GOAL",
      }
    case "step_3":
      return {
        stepNumber: 3,
        label: "STEP 3 OF 4 · SAFETY",
        introEyebrow: "03 — SAFETY",
      }
    default:
      return {
        stepNumber: 4,
        label: "STEP 4 OF 4 · PREFERENCES",
        introEyebrow: "04 — PREFERENCES",
      }
  }
}

/**
 * Full 4-step Find My Plan interactive Quiz client matching Figma Desktop 1200,
 * Tablet 641, and Mobile 360 frames across Intro, Resume banner, Consent, Under-18 gate,
 * Questions 1-4, Leave modal, and Building Your Plan transition.
 */
export function QuizFlowClient({
  resumeToken,
}: {
  resumeToken?: string | null
}) {
  const router = useRouter()
  const [screen, setScreen] = React.useState<QuizScreen>("intro")
  const [draft, setDraft] = React.useState<QuizDraftState>(() =>
    createEmptyQuizDraft("anon_init")
  )
  const [savedDraftBanner, setSavedDraftBanner] =
    React.useState<QuizDraftState | null>(null)
  const [isLeaveModalOpen, setLeaveModalOpen] = React.useState(false)
  const [consentError, setConsentError] = React.useState<string | null>(null)
  const [stepError, setStepError] = React.useState<string | null>(null)
  const [buildPhase, setBuildPhase] = React.useState<number>(1)

  React.useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (!active) {
        return
      }
      const stored = readStoredQuizDraft()
      if (stored && stored.selectedGoals.length > 0) {
        setSavedDraftBanner(stored)
      } else if (stored) {
        setDraft(stored)
      } else {
        setDraft(createEmptyQuizDraft())
      }
    })
    return () => {
      active = false
    }
  }, [resumeToken])

  /**
   * Updates draft state and refreshes 7-day localStorage persistence when consent was given.
   */
  const updateDraft = React.useCallback(
    (updater: (prev: QuizDraftState) => QuizDraftState) => {
      setDraft((prev) => {
        const next = updater(prev)
        if (next.consentAccepted && next.isAdultConfirmed) {
          saveStoredQuizDraft(next)
        }
        return next
      })
    },
    []
  )

  /**
   * Begins a fresh quiz session from the Consent / Before we start screen.
   */
  const handleStartFresh = () => {
    const fresh = createEmptyQuizDraft()
    setDraft(fresh)
    setConsentError(null)
    setScreen("consent")
  }

  /**
   * Clears existing draft progress and resets the Intro banner immediately.
   */
  const handleStartOverFromBanner = () => {
    clearStoredQuizDraft()
    setSavedDraftBanner(null)
    handleStartFresh()
  }

  /**
   * Continues a previously paused quiz draft directly on its saved step.
   */
  const handleResumeFromBanner = () => {
    if (!savedDraftBanner) {
      handleStartFresh()
      return
    }
    setDraft(savedDraftBanner)
    setScreen(`step_${savedDraftBanner.currentStep}` as QuizScreen)
  }

  /**
   * Handles Consent acceptance and enters Step 1 (or stops at Under-18 if unchecked).
   */
  const handleConfirmConsent = () => {
    if (!draft.isAdultConfirmed) {
      clearStoredQuizDraft()
      setSavedDraftBanner(null)
      setScreen("under_18")
      return
    }
    if (!draft.consentAccepted) {
      setConsentError(
        "Please tick both boxes above so we can save your answers and match products safely."
      )
      return
    }
    setConsentError(null)
    const nextDraft: QuizDraftState = { ...draft, currentStep: 1 }
    saveStoredQuizDraft(nextDraft)
    setDraft(nextDraft)
    setScreen("step_1")
  }

  /**
   * Exits cleanly to the Under-18 guidance page without persisting answers.
   */
  const handleUnder18Exit = () => {
    clearStoredQuizDraft()
    setSavedDraftBanner(null)
    setConsentError(null)
    setScreen("under_18")
  }

  /**
   * Toggles a health goal selection on Step 1 up to the 3-goal ceiling.
   */
  const handleToggleGoal = (slug: string) => {
    setStepError(null)
    updateDraft((prev) => {
      const exists = prev.selectedGoals.includes(slug)
      if (exists) {
        const nextGoals = prev.selectedGoals.filter((g) => g !== slug)
        return {
          ...prev,
          selectedGoals: nextGoals,
          topGoal:
            prev.topGoal && nextGoals.includes(prev.topGoal)
              ? prev.topGoal
              : nextGoals[0] ?? null,
        }
      }
      if (prev.selectedGoals.length >= 3) {
        return prev
      }
      const nextGoals = [...prev.selectedGoals, slug]
      return {
        ...prev,
        selectedGoals: nextGoals,
        topGoal: prev.topGoal ?? slug,
      }
    })
  }

  /**
   * Selects a single top-priority goal on Step 2.
   */
  const handleSelectTopGoal = (slug: string) => {
    setStepError(null)
    updateDraft((prev) => ({
      ...prev,
      topGoal: slug,
    }))
  }

  /**
   * Toggles a medication choice on Step 3 while enforcing mutual exclusivity with "None of these".
   */
  const handleToggleMedication = (medValue: QuizMedicationValue) => {
    updateDraft((prev) => {
      if (medValue === "none") {
        const alreadyNone = prev.medications.includes("none")
        return {
          ...prev,
          medications: alreadyNone ? [] : ["none"],
        }
      }
      const filtered = prev.medications.filter((m) => m !== "none")
      const exists = filtered.includes(medValue)
      const next = exists
        ? filtered.filter((m) => m !== medValue)
        : [...filtered, medValue]
      return {
        ...prev,
        medications: next,
      }
    })
  }

  /**
   * Toggles a delivery format preference checkbox on Step 4.
   */
  const handleToggleFormat = (formatValue: QuizFormatPreference) => {
    updateDraft((prev) => {
      const exists = prev.preferredFormats.includes(formatValue)
      const next = exists
        ? prev.preferredFormats.filter((item) => item !== formatValue)
        : [...prev.preferredFormats, formatValue]
      return {
        ...prev,
        preferredFormats: next,
      }
    })
  }

  /**
   * Saves progress and returns cleanly from the Leave quiz modal to Intro/Resume.
   */
  const handleConfirmLeaveQuiz = async () => {
    saveStoredQuizDraft(draft)
    setSavedDraftBanner(draft.selectedGoals.length > 0 ? draft : null)
    setLeaveModalOpen(false)
    setScreen("intro")
    void submitQuizAnswers(draft, { complete: false, saveAndResume: true }).then(
      (res) => {
        if (res.responseId) {
          updateDraft((prev) => ({ ...prev, responseId: res.responseId }))
        }
      }
    )
  }

  /**
   * Advances between quiz steps 1 -> 2 -> 3 -> 4 and triggers plan building on Step 4 completion.
   */
  const handleContinueStep = async () => {
    if (screen === "step_1") {
      if (draft.selectedGoals.length === 0) {
        setStepError("Pick at least 1 goal to continue.")
        return
      }
      const nextDraft: QuizDraftState = {
        ...draft,
        currentStep: 2,
        topGoal:
          draft.topGoal && draft.selectedGoals.includes(draft.topGoal)
            ? draft.topGoal
            : draft.selectedGoals[0],
      }
      saveStoredQuizDraft(nextDraft)
      setDraft(nextDraft)
      setScreen("step_2")
      return
    }

    if (screen === "step_2") {
      const nextDraft: QuizDraftState = { ...draft, currentStep: 3 }
      saveStoredQuizDraft(nextDraft)
      setDraft(nextDraft)
      setScreen("step_3")
      return
    }

    if (screen === "step_3") {
      const nextDraft: QuizDraftState = { ...draft, currentStep: 4 }
      saveStoredQuizDraft(nextDraft)
      setDraft(nextDraft)
      setScreen("step_4")
      return
    }

    if (screen === "step_4") {
      setScreen("building")
      setBuildPhase(1)
      const [result] = await Promise.all([
        submitQuizAnswers(draft, { complete: true }),
        new Promise((resolve) => setTimeout(resolve, 650)),
      ])
      setBuildPhase(3)
      await new Promise((resolve) => setTimeout(resolve, 450))
      clearStoredQuizDraft()
      router.push(`/quiz/results/${encodeURIComponent(result.responseId)}`)
    }
  }

  /**
   * Navigates backwards through steps cleanly.
   */
  const handleBackStep = () => {
    setStepError(null)
    if (screen === "consent") {
      setScreen("intro")
      return
    }
    if (screen === "step_1") {
      setScreen("consent")
      return
    }
    if (screen === "step_2") {
      updateDraft((prev) => ({ ...prev, currentStep: 1 }))
      setScreen("step_1")
      return
    }
    if (screen === "step_3") {
      updateDraft((prev) => ({ ...prev, currentStep: 2 }))
      setScreen("step_2")
      return
    }
    if (screen === "step_4") {
      updateDraft((prev) => ({ ...prev, currentStep: 3 }))
      setScreen("step_3")
    }
  }

  const activeStepMeta = resolveStepProgressMeta(screen)
  const stepTwoGoalChoices = React.useMemo(() => {
    if (draft.selectedGoals.length === 0) {
      return QUIZ_GOAL_OPTIONS
    }
    return QUIZ_GOAL_OPTIONS.filter((opt) =>
      draft.selectedGoals.includes(opt.slug)
    )
  }, [draft.selectedGoals])

  const activeMedicationNotices = React.useMemo(() => {
    const notices: Array<{ title: string; body: string }> = []
    if (draft.pregnantOrBreastfeeding) {
      notices.push({
        title: "PREGNANCY & BREASTFEEDING",
        body: "We’ll exclude herbs and high-dose actives not suitable during pregnancy or nursing.",
      })
    }
    for (const med of draft.medications) {
      const def = QUIZ_MEDICATION_CHOICES.find((c) => c.value === med)
      if (def?.noticeTitle && def.noticeBody) {
        notices.push({ title: def.noticeTitle, body: def.noticeBody })
      }
    }
    return notices
  }, [draft.medications, draft.pregnantOrBreastfeeding])

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="pb-[72px] pt-[97px] md:pb-[96px] xl:pb-[120px] xl:pt-[107px]">
        {/* ================= INTRO SCREEN (with optional Resume banner) ================= */}
        {screen === "intro" ? (
          <div>
            {savedDraftBanner ? (
              <div className="flex flex-col items-start gap-[12px] bg-[#f5f5f5] px-[16px] py-[16px] md:flex-row md:items-center md:gap-[16px] md:px-[32px] xl:px-[60px]">
                <p className="flex-1 font-manrope text-[16px] font-normal leading-[24px] text-black md:text-[20px] md:leading-[28px]">
                  {`You have a quiz in progress. You stopped at step ${savedDraftBanner.currentStep} of 4.`}
                </p>
                <div className="flex items-center gap-[12px]">
                  <button
                    type="button"
                    onClick={handleStartOverFromBanner}
                    className="border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black"
                  >
                    Start over
                  </button>
                  <button
                    type="button"
                    onClick={handleResumeFromBanner}
                    className="inline-flex items-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#333]"
                  >
                    <span>Continue</span>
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
                </div>
              </div>
            ) : null}

            {/* Intro Hero */}
            <section className="flex flex-col items-start gap-[32px] px-[16px] pb-[56px] pt-[40px] md:px-[32px] xl:flex-row xl:items-center xl:gap-[64px] xl:px-[60px] xl:pb-[96px] xl:pt-[72px]">
              <div className="flex flex-1 flex-col items-start gap-[24px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                  FIND MY PLAN · 4 QUESTIONS
                </p>
                <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
                  Your shelf, edited in three minutes.
                </h1>
                <p className="font-manrope text-[16px] font-normal leading-[24px] text-black md:text-[20px] md:leading-[28px]">
                  Answer four quick questions. We pick 2–4 products, show why each one is in, and leave out anything that doesn’t suit you.
                </p>

                <div className="flex w-full flex-col border-b border-[#d6d6d6]">
                  <div className="flex items-start gap-[20px] border-t border-[#d6d6d6] py-[14px]">
                    <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                      01
                    </span>
                    <span className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      One question per screen, four in all
                    </span>
                  </div>
                  <div className="flex items-start gap-[20px] border-t border-[#d6d6d6] py-[14px]">
                    <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                      02
                    </span>
                    <span className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      A plan of 2–4 products, each with its dose and evidence grade
                    </span>
                  </div>
                  <div className="flex items-start gap-[20px] border-t border-[#d6d6d6] py-[14px]">
                    <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                      03
                    </span>
                    <span className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      Anything unsuitable is removed, and we tell you why
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartFresh}
                  className="inline-flex items-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                >
                  <span>Start the quiz</span>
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

                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                  Answers are saved for 7 days. Delete them anytime.
                </p>
              </div>

              <div className="relative aspect-square w-full shrink-0 bg-[#f5f5f5] md:h-[480px] xl:h-[560px] xl:w-[500px]">
                <Image
                  src="/images/home/all-products.webp"
                  alt="Halden Health daily personalised supplement bottles"
                  fill
                  unoptimized
                  priority
                  className="object-cover"
                  loading="eager"
                />
              </div>
            </section>

            {/* The Four Steps */}
            <section className="flex flex-col gap-[24px] px-[16px] md:px-[32px] xl:px-[60px]">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                THE FOUR STEPS
              </p>
              <div className="grid grid-cols-2 gap-[12px] md:grid-cols-4">
                {FOUR_STEP_OVERVIEW.map((step) => (
                  <div
                    key={step.num}
                    className="flex flex-col gap-[6px] border-t-2 border-black pt-[16px]"
                  >
                    <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                      {step.num}
                    </p>
                    <p className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                      {step.title}
                    </p>
                    <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                      {step.sub}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {/* ================= BEFORE WE START (Consent & 18+ gate) ================= */}
        {screen === "consent" ? (
          <section className="flex flex-col gap-[32px] px-[16px] pb-[48px] pt-[40px] md:px-[32px] xl:flex-row xl:items-start xl:gap-[64px] xl:px-[60px] xl:pb-[96px] xl:pt-[88px]">
            <div className="flex flex-col gap-[16px] xl:w-[380px] xl:shrink-0">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                FIND MY PLAN
              </p>
              <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
                Before we start
              </h1>
              <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                Some questions are about your health. Here is how we handle your answers.
              </p>
            </div>

            <div className="flex flex-1 flex-col gap-[32px]">
              <div className="flex flex-col border-b border-[#d6d6d6]">
                <div className="flex items-start gap-[24px] border-t border-[#d6d6d6] py-[20px]">
                  <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                    01
                  </span>
                  <div className="flex flex-col gap-[4px]">
                    <p className="font-manrope text-[16px] font-normal leading-[24px] text-black md:text-[20px] md:leading-[28px]">
                      Encrypted and kept apart
                    </p>
                    <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                      Your answers are stored separately from your orders and address.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-[24px] border-t border-[#d6d6d6] py-[20px]">
                  <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                    02
                  </span>
                  <div className="flex flex-col gap-[4px]">
                    <p className="font-manrope text-[16px] font-normal leading-[24px] text-black md:text-[20px] md:leading-[28px]">
                      Never used for ads
                    </p>
                    <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                      We use them only to build and update your plan.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-[24px] border-t border-[#d6d6d6] py-[20px]">
                  <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                    03
                  </span>
                  <div className="flex flex-col gap-[4px]">
                    <p className="font-manrope text-[16px] font-normal leading-[24px] text-black md:text-[20px] md:leading-[28px]">
                      Yours to delete
                    </p>
                    <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                      Remove them anytime from your account. Orders and subscriptions stay.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-[12px]">
                <QuizOptionCard
                  mode="multi"
                  label="I’m 18 or over."
                  selected={draft.isAdultConfirmed}
                  onClick={() => {
                    setConsentError(null)
                    setDraft((prev) => ({
                      ...prev,
                      isAdultConfirmed: !prev.isAdultConfirmed,
                    }))
                  }}
                />
                <QuizOptionCard
                  mode="multi"
                  label="I agree to Halden using my answers to recommend products."
                  selected={draft.consentAccepted}
                  onClick={() => {
                    setConsentError(null)
                    setDraft((prev) => ({
                      ...prev,
                      consentAccepted: !prev.consentAccepted,
                    }))
                  }}
                />
                <div>
                  <button
                    type="button"
                    onClick={handleUnder18Exit}
                    className="font-geistMono text-[12px] uppercase text-[#666] underline underline-offset-4 hover:text-black md:text-[14px]"
                  >
                    I’m under 18
                  </button>
                </div>
              </div>

              {consentError ? (
                <p role="alert" className="font-manrope text-[14px] font-semibold text-[#c9342a]">
                  {consentError}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-[12px]">
                <button
                  type="button"
                  onClick={handleBackStep}
                  className="border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleConfirmConsent}
                  className="inline-flex items-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#333]"
                >
                  <span>Start the quiz</span>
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
              </div>

              <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                This quiz is not medical advice. Check with your doctor before starting a supplement, especially if you take medication.
              </p>
            </div>
          </section>
        ) : null}

        {/* ================= UNDER 18 SCREEN ================= */}
        {screen === "under_18" ? (
          <section className="flex flex-col items-start gap-[20px] px-[16px] py-[56px] md:px-[32px] xl:px-[60px] xl:py-[120px] xl:pr-[480px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              AGE CHECK
            </p>
            <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
              Halden is for adults
            </h1>
            <p className="font-manrope text-[16px] font-normal leading-[24px] text-black md:text-[20px] md:leading-[28px]">
              Our products are for people 18 and over. Talk to a doctor or pharmacist about supplements for teens.
            </p>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
              You told us you’re under 18, so we haven’t saved any answers.
            </p>
            <div className="flex flex-wrap items-center gap-[12px] pt-[4px]">
              <Link
                href="/"
                className="inline-flex items-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#333]"
              >
                <span>Back to home</span>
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
              </Link>
              <Link
                href="/evidence"
                className="border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black"
              >
                How we grade evidence
              </Link>
            </div>
          </section>
        ) : null}

        {/* ================= STEPS 1 TO 4 ================= */}
        {screen === "step_1" ||
        screen === "step_2" ||
        screen === "step_3" ||
        screen === "step_4" ? (
          <div>
            {/* Progress Header */}
            <div className="flex flex-col justify-between gap-[16px] px-[16px] pt-[32px] md:flex-row md:items-end md:px-[32px] xl:px-[60px] xl:pt-[48px]">
              <div className="flex flex-col gap-[10px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                  {activeStepMeta.label}
                </p>
                <div className="flex gap-[4px]">
                  {[1, 2, 3, 4].map((num) => (
                    <span
                      key={num}
                      aria-hidden="true"
                      className={cn(
                        "h-[4px] flex-1 md:w-[110px] md:flex-none",
                        num <= activeStepMeta.stepNumber
                          ? "bg-black"
                          : "bg-[#d6d6d6]"
                      )}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLeaveModalOpen(true)}
                className="self-start font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black hover:underline md:self-auto md:text-[16px] md:leading-[24px]"
              >
                SAVE AND EXIT ×
              </button>
            </div>

            {/* Two-column Question Layout */}
            <section className="flex flex-col gap-[32px] px-[16px] pb-[24px] pt-[40px] md:px-[32px] xl:flex-row xl:items-start xl:gap-[64px] xl:px-[60px] xl:pt-[56px]">
              {/* Left Intro & Why We Ask */}
              <div className="flex flex-col gap-[16px] xl:w-[380px] xl:shrink-0">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                  {activeStepMeta.introEyebrow}
                </p>
                <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
                  {screen === "step_1"
                    ? "What would you like help with?"
                    : screen === "step_2"
                      ? "Which matters most right now?"
                      : screen === "step_3"
                        ? "A quick safety check."
                        : "How do you like to take them?"}
                </h1>
                <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                  {screen === "step_1"
                    ? "Pick up to 3."
                    : screen === "step_2"
                      ? "We build the plan around this one first."
                      : screen === "step_3"
                        ? "These answers only ever remove products, never add them."
                        : "Pick any that work for you."}
                </p>

                <div className="flex flex-col gap-[8px] bg-[#f5f5f5] p-[20px] text-black">
                  <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]">
                    WHY WE ASK
                  </p>
                  <p className="font-manrope text-[14px] font-normal leading-[20px] md:text-[16px] md:leading-[24px]">
                    {screen === "step_1"
                      ? "Your goals decide which products we look at. Fewer goals give a smaller, more focused plan."
                      : screen === "step_2"
                        ? "When two products overlap, we keep the one that fits your top goal."
                        : screen === "step_3"
                          ? "Some ingredients aren’t suitable in pregnancy or can interact with medicines. We take those out and tell you why."
                          : "A plan you’ll actually take beats a perfect one you won’t."}
                  </p>
                </div>
              </div>

              {/* Right Answer Choices */}
              <div className="flex flex-1 flex-col gap-[40px]">
                {screen === "step_1" ? (
                  <div
                    role="group"
                    aria-label="Health goals"
                    className="grid grid-cols-1 gap-[12px] sm:grid-cols-2"
                  >
                    {QUIZ_GOAL_OPTIONS.map((goal) => {
                      const isSelected = draft.selectedGoals.includes(goal.slug)
                      const limitReached =
                        !isSelected && draft.selectedGoals.length >= 3
                      return (
                        <QuizOptionCard
                          key={goal.slug}
                          mode="multi"
                          label={goal.label}
                          supportingText={goal.description}
                          selected={isSelected}
                          disabled={limitReached}
                          onClick={() => handleToggleGoal(goal.slug)}
                          className="min-h-[90px] xl:max-w-[330px]"
                        />
                      )
                    })}
                  </div>
                ) : null}

                {screen === "step_2" ? (
                  <div
                    role="radiogroup"
                    aria-label="Your top goal"
                    className="grid grid-cols-1 gap-[12px] sm:grid-cols-2"
                  >
                    {stepTwoGoalChoices.map((goal) => (
                      <QuizOptionCard
                        key={goal.slug}
                        mode="single"
                        label={goal.label}
                        supportingText={goal.description}
                        selected={draft.topGoal === goal.slug}
                        onClick={() => handleSelectTopGoal(goal.slug)}
                        className="min-h-[90px] xl:max-w-[330px]"
                      />
                    ))}
                  </div>
                ) : null}

                {screen === "step_3" ? (
                  <div className="flex flex-col gap-[40px]">
                    <div className="flex flex-col gap-[16px]">
                      <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                        Are you pregnant or breastfeeding?
                      </h2>
                      <div
                        role="radiogroup"
                        aria-label="Pregnant or breastfeeding"
                        className="grid grid-cols-1 gap-[12px] sm:grid-cols-2"
                      >
                        <QuizOptionCard
                          mode="single"
                          label="Yes"
                          selected={draft.pregnantOrBreastfeeding === true}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              pregnantOrBreastfeeding: true,
                            }))
                          }
                          className="min-h-[64px] xl:max-w-[312px]"
                        />
                        <QuizOptionCard
                          mode="single"
                          label="No"
                          selected={draft.pregnantOrBreastfeeding === false}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              pregnantOrBreastfeeding: false,
                            }))
                          }
                          className="min-h-[64px] xl:max-w-[312px]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-[16px]">
                      <div className="flex flex-col gap-[4px]">
                        <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                          Do you take any of these?
                        </h2>
                        <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                          Pick all that apply.
                        </p>
                      </div>

                      <div
                        role="group"
                        aria-label="Medications"
                        className="grid grid-cols-1 gap-[12px] sm:grid-cols-2"
                      >
                        {QUIZ_MEDICATION_CHOICES.map((med) => (
                          <QuizOptionCard
                            key={med.value}
                            mode="multi"
                            label={med.label}
                            selected={draft.medications.includes(med.value)}
                            onClick={() => handleToggleMedication(med.value)}
                            className="min-h-[64px] xl:max-w-[312px]"
                          />
                        ))}
                      </div>

                      {activeMedicationNotices.map((notice) => (
                        <div
                          key={notice.title}
                          className="flex flex-col gap-[6px] border border-black bg-white p-[16px] text-black"
                        >
                          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] md:text-[16px] md:leading-[24px]">
                            {notice.title}
                          </p>
                          <p className="font-manrope text-[14px] font-normal leading-[20px] md:text-[16px] md:leading-[24px]">
                            {notice.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {screen === "step_4" ? (
                  <div
                    role="group"
                    aria-label="Preferred formats"
                    className="grid grid-cols-1 gap-[12px] sm:grid-cols-3"
                  >
                    {QUIZ_FORMAT_CHOICES.map((fmt) => (
                      <QuizOptionCard
                        key={fmt.value}
                        mode="multi"
                        label={fmt.label}
                        selected={draft.preferredFormats.includes(fmt.value)}
                        onClick={() => handleToggleFormat(fmt.value)}
                        className="min-h-[64px]"
                      />
                    ))}
                  </div>
                ) : null}

                {stepError ? (
                  <p role="alert" className="font-manrope text-[14px] font-semibold text-[#c9342a]">
                    {stepError}
                  </p>
                ) : null}

                {/* Step Footer Navigation */}
                <div className="flex flex-wrap items-center gap-[16px] border-t border-[#d6d6d6] pt-[24px]">
                  <button
                    type="button"
                    onClick={handleBackStep}
                    className="border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black"
                  >
                    Back
                  </button>

                  <p className="flex-1 font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
                    {screen === "step_1"
                      ? `${draft.selectedGoals.length} OF 3 PICKED`
                      : screen === "step_2"
                        ? "ANSWERS SAVED"
                        : screen === "step_3"
                          ? "ANSWERS ENCRYPTED"
                          : "LAST STEP"}
                  </p>

                  <button
                    type="button"
                    onClick={handleContinueStep}
                    className="inline-flex items-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#333]"
                  >
                    <span>
                      {screen === "step_4" ? "See my plan" : "Continue"}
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
                </div>
              </div>
            </section>
          </div>
        ) : null}

        {/* ================= BUILDING YOUR PLAN SCREEN ================= */}
        {screen === "building" ? (
          <section className="flex flex-col gap-[24px] px-[16px] py-[56px] md:px-[32px] xl:px-[60px] xl:py-[120px] xl:pr-[420px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
              STEP 4 OF 4 · DONE
            </p>
            <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
              Putting your plan together…
            </h1>
            <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666] md:text-[20px] md:leading-[28px]">
              This takes a few seconds. We check every product against your answers.
            </p>

            <div className="h-[4px] w-full overflow-hidden bg-[#d6d6d6]">
              <div
                style={{ width: buildPhase >= 3 ? "92%" : "68%" }}
                className="h-full bg-black transition-all duration-500"
              />
            </div>

            <div className="flex w-full flex-col border-b border-[#d6d6d6]">
              <div className="flex items-center gap-[24px] border-t border-[#d6d6d6] py-[16px] text-black">
                <span className="w-[56px] shrink-0 font-geistMono text-[12px] uppercase md:text-[16px]">
                  DONE
                </span>
                <span className="font-manrope text-[16px] md:text-[20px]">
                  {`Matched your ${Math.max(1, draft.selectedGoals.length)} ${
                    draft.selectedGoals.length === 1 ? "goal" : "goals"
                  } to our catalog`}
                </span>
              </div>
              <div className="flex items-center gap-[24px] border-t border-[#d6d6d6] py-[16px] text-black">
                <span className="w-[56px] shrink-0 font-geistMono text-[12px] uppercase md:text-[16px]">
                  DONE
                </span>
                <span className="font-manrope text-[16px] md:text-[20px]">
                  {draft.medications.some((m) => m !== "none")
                    ? "Checked medication interactions and removed conflicts"
                    : "Verified product safety profile against your answers"}
                </span>
              </div>
              <div className="flex items-center gap-[24px] border-t border-[#d6d6d6] py-[16px] text-black">
                <span className="w-[56px] shrink-0 font-geistMono text-[12px] uppercase md:text-[16px]">
                  {buildPhase >= 3 ? "DONE" : "NOW"}
                </span>
                <span className="font-manrope text-[16px] md:text-[20px]">
                  Comparing doses with the research
                </span>
              </div>
              <div
                className={cn(
                  "flex items-center gap-[24px] border-t border-[#d6d6d6] py-[16px]",
                  buildPhase >= 3 ? "text-black" : "text-[#666]"
                )}
              >
                <span className="w-[56px] shrink-0 font-geistMono text-[12px] uppercase md:text-[16px]">
                  {buildPhase >= 3 ? "NOW" : "NEXT"}
                </span>
                <span className="font-manrope text-[16px] md:text-[20px]">
                  Keeping to the formats you picked
                </span>
              </div>
            </div>
          </section>
        ) : null}

        {/* ================= LEAVE QUIZ MODAL ================= */}
        <DialogPrimitive.Root
          open={isLeaveModalOpen}
          onOpenChange={setLeaveModalOpen}
        >
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px]" />
            <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 flex w-[calc(100%-32px)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col gap-[16px] bg-white p-[32px] shadow-2xl focus:outline-none">
              <DialogPrimitive.Title className="font-manrope text-[24px] font-semibold leading-[32px] tracking-[-0.24px] text-black">
                Leave the quiz?
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="font-manrope text-[16px] font-normal leading-[24px] text-[#666]">
                Your answers are saved for 7 days. Pick up where you left off from the quiz page.
              </DialogPrimitive.Description>
              <div className="flex flex-wrap gap-[12px] pt-[8px]">
                <button
                  type="button"
                  onClick={() => setLeaveModalOpen(false)}
                  className="inline-flex items-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#333]"
                >
                  <span>Stay</span>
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
                  onClick={handleConfirmLeaveQuiz}
                  className="border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black"
                >
                  Leave
                </button>
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </div>
    </div>
  )
}
