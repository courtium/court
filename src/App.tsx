// React types are unavailable in this project; suppress TypeScript declaration and JSX errors.
// @ts-nocheck
// @ts-ignore
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react"
import courtiumLogo from "./assets/Courtium-logo.png"
import courtiumLogoLabel from "./assets/Courtium-logo-label.png"
import homeHero from "./assets/home-hero.jpg"
import homeDate from "./assets/home-date.jpg"
import homeSunset from "./assets/home-sunset.jpg"
import stateIcon from "./assets/State_Icon.svg"
import nigeriaLocations from "./data/nigeria-locations.json"
import { supabase } from "./lib/supabaseClient"
import { recoverStaleSession } from "./lib/recoverStaleSession" // adjust path
import { normalizeResumeScreen } from "./lib/resumeScreen"
import { getDateActionError } from "./lib/dateActionError"
import { QuestionnairePage, type QuestionnaireQuestion, type QuestionnaireSection } from "./QuestionnairePage"
import { ThemeToggle } from "./Theme"

// ── Shared tokens ─────────────────────────────────────────────────────────

const T = {
  teal: "#2D7D7A",
  tealDark: "#1F5F5C",
  cream: "#EDE8DF",
  backdrop: "#6B8A92",
  headingDark: "var(--app-heading)",
  bodyMuted: "var(--app-muted)",
  border: "#C8D8DA",
  shieldBg: "#FFF8E1",
  shieldStroke: "#B8860B",
}

const TERMS_PRIVACY_DOCUMENT_VERSION = "2026-12-12.1"
const TERMS_PRIVACY_NOTICE_VERSION = "2026-12-12.1"
const NIN_CONSENT_DOCUMENT_VERSION = "2026-12-12.1"
const NIN_CONSENT_NOTICE_VERSION = "2026-12-12.1"

const APP_BACKGROUND = "var(--app-background)"
const SUCCESS_DIALOG_BACKGROUND = "var(--app-success-background)"
const NOTICE_DIALOG_BACKGROUND = "var(--app-notice-background)"

// ── Shared types ──────────────────────────────────────────────────────────

type ProgressState = {
  firstName: string
  surname: string
  gender: string
  dateOfBirth: string
  age: number | null
  selectedPlan: {
    name: string
    amount: number
  } | null
  questionnaireLocation: {
    state: string
    localGovernment: string
  }
  questionnaireOrigin: {
    state: string
    localGovernment: string
  }
  questionnaireReligion: string
  partnerReligionPreference: string
  preferredPartnerReligion: string
  preferredPartnerAgeRange: string
  questionnaireAdditionalAnswers: Record<string, string | string[]>
  questionnaireComplete: boolean
  lastSavedAt: string | null
  lockedUntil: string | null
  profilePhoto: string | null

  // questionnaire UI state persisted so resume is exact
  questionnaireCurrentQuestion: number | null
  questionnaireShowSummary: boolean
  questionnaireShowLockedModal: boolean
}

type ProgressContextValue = ProgressState & {
  authUserId: string | null
  isHydrated: boolean
  setFirstName: (firstName: string) => void
  setSurname: (surname: string) => void
  setGender: (gender: string) => void
  setDateOfBirth: (dob: string) => void
  setAge: (age: number | null) => void
  saveProgress: (options?: { resumeScreen?: string; requireSuccess?: boolean }) => Promise<void>
  setSelectedPlan: (plan: ProgressState["selectedPlan"]) => void
  setQuestionnaireLocation: (location: ProgressState["questionnaireLocation"]) => void
  setQuestionnaireOrigin: (location: ProgressState["questionnaireOrigin"]) => void
  setQuestionnaireReligion: (religion: string) => void
  setPartnerReligionPreference: (preference: string) => void
  setPreferredPartnerReligion: (religion: string) => void
  setPreferredPartnerAgeRange: (ageRange: string) => void
  setQuestionnaireAdditionalAnswers: (answers: Record<string, string | string[]>) => void
  setQuestionnaireComplete: (complete: boolean) => void
  setLastSavedAt: (iso: string | null) => void
  setLockedUntil: (iso: string | null) => void
  setProfilePhoto: (dataUrl: string | null) => void

  setQuestionnaireCurrentQuestion: (n: number | null) => void
  setQuestionnaireShowSummary: (v: boolean) => void
  setQuestionnaireShowLockedModal: (v: boolean) => void
}

const EMPTY_PROGRESS: ProgressState = {
  firstName: "",
  surname: "",
  gender: "",
  dateOfBirth: "",
  age: null,
  selectedPlan: null,
  questionnaireLocation: { state: "", localGovernment: "" },
  questionnaireOrigin: { state: "", localGovernment: "" },
  questionnaireReligion: "",
  partnerReligionPreference: "",
  preferredPartnerReligion: "",
  preferredPartnerAgeRange: "",
  questionnaireAdditionalAnswers: {},
  questionnaireComplete: false,
  lastSavedAt: null,
  lockedUntil: null,
  profilePhoto: null,

  questionnaireCurrentQuestion: null,
  questionnaireShowSummary: false,
  questionnaireShowLockedModal: false,
}

type OnboardingRow = {
  user_id: string
  first_name: string | null
  surname: string | null
  date_of_birth: string | null
  gender: string | null
  selected_plan_name: string | null
  selected_plan_amount: number | null
  location_state: string | null
  location_lga: string | null
  origin_state: string | null
  origin_lga: string | null
  religion: string | null
  partner_religion_preference: string | null
  preferred_partner_religion: string | null
  preferred_partner_age_range: string | null
  additional_answers: Record<string, string | string[]> | null
  questionnaire_complete: boolean | null
  last_saved_at: string | null
  locked_until: string | null
  profile_photo_url: string | null
  questionnaire_current_question: number | null
  questionnaire_show_summary: boolean | null
  resume_screen: string | null
}

function rowToProgress(row: Partial<OnboardingRow>): ProgressState {
  return {
    ...EMPTY_PROGRESS,
    firstName: row.first_name ?? "",
    surname: row.surname ?? "",
    gender: row.gender ?? "",
    dateOfBirth: row.date_of_birth ?? "",
    age: row.date_of_birth ? getAge(row.date_of_birth) : null,
    selectedPlan:
      row.selected_plan_name && typeof row.selected_plan_amount === "number"
        ? { name: row.selected_plan_name, amount: row.selected_plan_amount }
        : null,
    questionnaireLocation: {
      state: row.location_state ?? "",
      localGovernment: row.location_lga ?? "",
    },
    questionnaireOrigin: {
      state: row.origin_state ?? "",
      localGovernment: row.origin_lga ?? "",
    },
    questionnaireReligion: row.religion ?? "",
    partnerReligionPreference: row.partner_religion_preference ?? "",
    preferredPartnerReligion: row.preferred_partner_religion ?? "",
    preferredPartnerAgeRange: row.preferred_partner_age_range ?? "",
    questionnaireAdditionalAnswers: row.additional_answers ?? {},
    questionnaireComplete: row.questionnaire_complete === true,
    lastSavedAt: row.last_saved_at ?? null,
    lockedUntil: row.locked_until ?? null,
    profilePhoto: row.profile_photo_url ?? null,
    questionnaireCurrentQuestion:
      typeof row.questionnaire_current_question === "number"
        ? row.questionnaire_current_question
        : null,
    questionnaireShowSummary: row.questionnaire_show_summary === true,
    questionnaireShowLockedModal: false,
  }
}

function progressToRow(progress: ProgressState, resumeScreen?: string) {
  return {
    first_name: progress.firstName || null,
    surname: progress.surname || null,
    gender: progress.gender || null,
    date_of_birth: progress.dateOfBirth || null,
    selected_plan_name: progress.selectedPlan?.name ?? null,
    selected_plan_amount: progress.selectedPlan?.amount ?? null,
    location_state: progress.questionnaireLocation.state || null,
    location_lga: progress.questionnaireLocation.localGovernment || null,
    origin_state: progress.questionnaireOrigin.state || null,
    origin_lga: progress.questionnaireOrigin.localGovernment || null,
    religion: progress.questionnaireReligion || null,
    partner_religion_preference: progress.partnerReligionPreference || null,
    preferred_partner_religion: progress.preferredPartnerReligion || null,
    preferred_partner_age_range: progress.preferredPartnerAgeRange || null,
    additional_answers: progress.questionnaireAdditionalAnswers ?? {},
    questionnaire_complete: progress.questionnaireComplete,
    last_saved_at: progress.lastSavedAt,
    locked_until: progress.lockedUntil,
    profile_photo_url: progress.profilePhoto,
    questionnaire_current_question: progress.questionnaireCurrentQuestion,
    questionnaire_show_summary: progress.questionnaireShowSummary,
    ...(resumeScreen ? { resume_screen: resumeScreen } : {}),
  }
}

const ONBOARDING_TABLE = "onboarding_profiles"
const ProgressContext = createContext<ProgressContextValue | null>(null)

function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [progress, setProgress] = useState<ProgressState>(EMPTY_PROGRESS)
  const [authUserId, setAuthUserId] = useState<string | null>(null)
  const lastPersistedRef = useRef<string>("")
  const progressRef = useRef<ProgressState>(EMPTY_PROGRESS)
  const hydratedRef = useRef(false)
  const update = (patch: Partial<ProgressState>) =>
  setProgress((c) => {
    const next = { ...c, ...patch }
    progressRef.current = next
    return next
  })

  useEffect(() => {
  progressRef.current = progress
}, [progress])
  
useEffect(() => {
  let mounted = true

  const loadProfile = async (user: any) => {
    const { data, error } = await supabase
      .from(ONBOARDING_TABLE)
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle()

    if (!mounted) return
    if (error) {
      console.error("profile load failed:", error)
      return
    }

    let row = data
    if (!row) {
      const meta = user.user_metadata || {}
      await supabase.from(ONBOARDING_TABLE).upsert({
        user_id: user.id,
        first_name: meta.first_name ?? null,
        surname: meta.surname ?? null,
        gender: meta.gender ?? null,
        date_of_birth: meta.date_of_birth ?? null,
      })

      const { data: inserted, error: insertedError } = await supabase
        .from(ONBOARDING_TABLE)
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle()

      if (insertedError) {
        console.error("profile create+fetch failed:", insertedError)
        return
      }
      row = inserted
    }

    if (row && mounted) {
      const mapped = rowToProgress(row as OnboardingRow)
      progressRef.current = mapped
      hydratedRef.current = true
      setProgress(mapped)
    }
  }

  const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
    const user = session?.user ?? null
    const id = user?.id ?? null
    setAuthUserId(id)

    if (!id) {
      hydratedRef.current = false
      progressRef.current = EMPTY_PROGRESS
      setProgress(EMPTY_PROGRESS)
      return
    }

    if (event === "SIGNED_IN") {
      hydratedRef.current = false
      setTimeout(() => {
        loadProfile(user).catch((e) => console.error("loadProfile(SIGNED_IN) failed:", e))
      }, 0)
    }
  })

  ;(async () => {
    const { user } = await recoverStaleSession()
    if (!mounted) return

    if (!user) {
      setAuthUserId(null)
      hydratedRef.current = false
      return
    }

    setAuthUserId(user.id)
    hydratedRef.current = false
    await loadProfile(user)
  })()

  return () => {
    mounted = false
    authSub.subscription.unsubscribe()
  }
}, [])


const setters = useMemo(() => {
  const patch = (p: Partial<ProgressState>) => {
    const next = { ...progressRef.current, ...p }
    progressRef.current = next
    setProgress(next)
  }

  return {
    setFirstName: (firstName: string) => patch({ firstName }),
    setSurname: (surname: string) => patch({ surname }),
    setGender: (gender: string) => patch({ gender }),
    setDateOfBirth: (dateOfBirth: string) => patch({ dateOfBirth }),
    setAge: (age: number | null) => patch({ age }),
    setSelectedPlan: (selectedPlan) => patch({ selectedPlan }),
    setQuestionnaireLocation: (v) => patch({ questionnaireLocation: v }),
    setQuestionnaireOrigin: (v) => patch({ questionnaireOrigin: v }),
    setQuestionnaireReligion: (v) => patch({ questionnaireReligion: v }),
    setPartnerReligionPreference: (v) => patch({ partnerReligionPreference: v }),
    setPreferredPartnerReligion: (v) => patch({ preferredPartnerReligion: v }),
    setPreferredPartnerAgeRange: (v) => patch({ preferredPartnerAgeRange: v }),
    setQuestionnaireAdditionalAnswers: (v) => patch({ questionnaireAdditionalAnswers: v }),
    setQuestionnaireComplete: (v) => patch({ questionnaireComplete: v }),
    setLastSavedAt: (v) => patch({ lastSavedAt: v }),
    setLockedUntil: (v) => patch({ lockedUntil: v }),
    setProfilePhoto: (v) => patch({ profilePhoto: v }),
    setQuestionnaireCurrentQuestion: (v) => patch({ questionnaireCurrentQuestion: v }),
    setQuestionnaireShowSummary: (v) => patch({ questionnaireShowSummary: v }),
    setQuestionnaireShowLockedModal: (v) => patch({ questionnaireShowLockedModal: v }),
  }
}, [])
 const saveProgress = async (options?: { resumeScreen?: string; requireSuccess?: boolean }) => {
  if (!authUserId) {
    if (options?.requireSuccess) throw new Error("Cannot save progress without a signed-in user")
    return
  }
  if (!hydratedRef.current) {
    console.warn("saveProgress skipped: profile not hydrated yet")
    if (options?.requireSuccess) throw new Error("Cannot save progress before the profile is loaded")
    return
  }
  const { error } = await supabase
    .from(ONBOARDING_TABLE)
    .update(progressToRow(progressRef.current, options?.resumeScreen))
    .eq("user_id", authUserId)
  if (error) {
    console.error("saveProgress failed:", error)
    if (options?.requireSuccess) throw error
  }
}

const value: ProgressContextValue = {
  ...progress,
  ...setters,
  saveProgress,
  authUserId,
  isHydrated: hydratedRef.current,
}
  
  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>
}

function useProgress() {
  const context = useContext(ProgressContext)
  if (!context) {
    throw new Error("useProgress must be used within ProgressProvider")
  }
  return context
}

function formatNaira(amount: number) {
  return `₦${new Intl.NumberFormat("en-NG").format(amount)}`
}

function getPlanAmount(price: string) {
  const amount = Number(price.replace(/[^\d]/g, ""))
  if (!Number.isFinite(amount)) {
    throw new Error(`Invalid membership plan price: ${price}`)
  }
  return amount
}

function getAge(dob: string): number | null {
  const parts = dob.includes("-") ? dob.split("-") : dob.split("/")
  if (parts.length !== 3) return null

  const [dd, mm, yyyy] =
    dob.includes("-")
      ? [parts[2], parts[1], parts[0]].map((part) => parseInt(part, 10))
      : parts.map((part) => parseInt(part.trim(), 10))

  if ([dd, mm, yyyy].some(Number.isNaN) || yyyy < 1900) return null
  const birth = new Date(yyyy, mm - 1, dd)
  if (
    birth.getFullYear() !== yyyy ||
    birth.getMonth() !== mm - 1 ||
    birth.getDate() !== dd
  ) {
    return null
  }
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const beforeBirthday =
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
  if (beforeBirthday) age--
  return age
}

// ── Shared icons ──────────────────────────────────────────────────────────

function LogoIcon({ className = "w-8 h-8" }: { className?: string }) {
  return <img src={courtiumLogo} className={className} alt="" aria-hidden="true" />
}

function LogoLabel({ className = "h-auto w-32" }: { className?: string }) {
  return <img src={courtiumLogoLabel} className={className} alt="Courtium" />
}

function ShieldCheckIcon({ color = T.shieldStroke }: { color?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-8 h-8">
      <path
        d="M12 2L4 6v6c0 5.25 3.5 10.15 8 11.35C16.5 22.15 20 17.25 20 12V6l-8-4z"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 12l2 2 4-4"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// ── Layout shell shared by onboarding forms ───────────────────────────────

const GO_HOME_EVENT = "courtium:go-home"

function AppShell({ children, homeLink = true }: { children: React.ReactNode; homeLink?: boolean }) {
  const logo = (
    <>
      <LogoIcon className="h-8 w-8 sm:h-9 sm:w-9" />
      <LogoLabel className="h-auto w-[104px] sm:w-32" />
    </>
  )
  return (
    <div
      className="app-shell relative isolate flex min-h-dvh flex-col"
      style={{ background: APP_BACKGROUND }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -right-32 -top-40 h-[35rem] w-[35rem] rounded-full bg-white/40 blur-3xl" />
        <div className="absolute -bottom-32 -left-28 h-[32rem] w-[32rem] rounded-full bg-[#2D7D7A]/8 blur-3xl" />
      </div>
      <header className="sticky top-0 z-30 flex shrink-0 items-center justify-between border-b border-[#2D7D7A]/10 bg-[#E8F4F3]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] shadow-sm backdrop-blur-md sm:px-6 sm:py-4">
        {homeLink ? (
          <button
            type="button"
            aria-label="Courtium home"
            onClick={() => window.dispatchEvent(new Event(GO_HOME_EVENT))}
            className="flex items-center gap-3"
          >
            {logo}
          </button>
        ) : (
          <div className="flex items-center gap-3">{logo}</div>
        )}
        <ThemeToggle />
      </header>
      <div className="flex-1 flex items-center justify-center px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-4 sm:py-8">
        {children}
      </div>
    </div>
  )
}

// ── Screen 1: Home ────────────────────────────────────────────────────────

const HOME_STEPS = [
  {
    number: "01",
    title: "Create account",
    description: "Sign up in minutes and complete a quick identity check.",
  },
  {
    number: "02",
    title: "Select membership",
    description: "Choose the tier that fits how you want to meet people.",
  },
  {
    number: "03",
    title: "Value questionnaire",
    description: "Share what you stand for, what you need and what you won’t compromise on.",
  },
  {
    number: "04",
    title: "Value-based matching",
    description: "We introduce you to people whose preferences and answers align with yours.",
  },
  {
    number: "05",
    title: "Soft date",
    description: "A relaxed, low-pressure first meeting to see if the chemistry is there.",
  },
  {
    number: "06",
    title: "Second proper date",
    description: "If you both feel it, plan a proper evening together.",
  },
]

const HOME_PILLARS = [
  { title: "Authenticity", description: "Genuine people who show up as themselves.", icon: "shield" },
  { title: "Compatibility", description: "Matches built on shared values, not just photos.", icon: "rings" },
  { title: "Excellence", description: "A refined experience, curated from first step to first date.", icon: "bars" },
  { title: "Exclusivity", description: "A community where quality outweighs quantity.", icon: "diamond" },
  { title: "Dignity", description: "Respect for every member, in every interaction.", icon: "heart" },
]

function HomeIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    shield: <path d="M12 2 4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6L12 2Z" />,
    rings: <><circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" /></>,
    bars: <><path d="M3 20V12h4v8M10 20V7h4v13M17 20V3h4v17" /></>,
    diamond: <path d="M2 9 7 3h10l5 6-10 12L2 9Z" />,
    heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />,
    account: <><circle cx="12" cy="7" r="3" /><path d="M4 21a8 8 0 0 1 16 0M12 1v2M5 5l1 1M19 5l-1 1" /></>,
    membership: <path d="m3 19 2-12 7 6 7-6 2 12H3Z" />,
    questionnaire: <rect x="5" y="2" width="14" height="20" rx="1" />,
    matching: <path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z" />,
    date: <><rect x="3" y="5" width="18" height="16" rx="1" /><path d="M7 2v6M17 2v6M3 10h18" /></>,
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

const TERMS_SECTIONS = [
  { title: "1. Eligibility & 25+ Age Restriction", paragraphs: [
    "You must be at least 25 years old to create an account, access, or use Courtium. By registering, you represent and warrant that you are 25 years of age or older and have the legal capacity to enter into a binding agreement.",
    "Persons under the age of 25 are strictly prohibited from using this platform. We reserve the right to immediately terminate any account and permanently ban any user suspected of misrepresenting their age or registering while underage.",
    "You may maintain only one active account on Courtium. Creating multiple or duplicate accounts, or registering again after being banned, is strictly prohibited.",
  ] },
  { title: "2. Mandatory Identity Verification (NIN)", paragraphs: [
    "To promote community safety and reduce fraudulent profiles, users must complete identity verification using a valid National Identification Number (NIN) before accessing matching features.",
    "You agree to provide accurate, truthful, and up-to-date personal details (including your legal name, gender, and date of birth) that match your official government records. Submitting another person's NIN or falsified identity details is a material breach of these Terms and will result in an immediate permanent ban.",
    "We reserve the right to suspend or restrict access to any account if identity verification fails, cannot be confirmed, or is later found to be compromised.",
  ] },
  { title: "3. Acceptable Use & Community Conduct", paragraphs: [
    "You agree to use Courtium solely for lawful, personal matchmaking purposes. You strictly agree not to:",
    "Create a fake profile, use photos that do not belong to you, or misrepresent your identity, marital status, or intentions.",
    "Engage in harassment, bullying, hate speech, threats, stalking, or sexually explicit unsolicited messaging toward another member.",
    "Use the platform to request financial assistance, promote investment or cryptocurrency schemes, advertise commercial products/services, or engage in romance scams.",
    "Screenshot, record, publish, or distribute another user's private photos, personal contact details, or conversations without their explicit consent.",
    "Use bots, scrapers, or automated scripts to access the platform or harvest user data.",
  ] },
  { title: "4. User Safety & Offline Interactions", paragraphs: [
    "While Courtium verifies basic identity details (Name, Gender, and Date of Birth) through licensed NIMC verification partners, we do not conduct criminal background checks on users.",
    "You are solely responsible for your interactions with other members, both on and off the platform. Always exercise caution, protect your financial and personal information, and meet in public places when meeting someone in person for the first time.",
  ] },
  { title: "5. Account Suspension & Termination", paragraphs: [
    "We reserve the right to investigate reported violations and suspend, restrict, or permanently terminate your account at our sole discretion, without prior notice or refund, if you violate these Terms or pose a safety risk to other members.",
  ] },
]

const PRIVACY_SECTIONS = [
  { title: "Identity Verification & National Identification Number (NIN) Processing", paragraphs: [
    "To maintain a safe, authentic matchmaking community and enforce our strict 25+ age requirement, we verify the identity of users prior to enabling matching features. We collect your National Identification Number (NIN) solely to confirm your legal name, gender, and date of birth.",
    "We process your identity verification data strictly on the basis of your explicit, informed consent provided during registration, in compliance with the Nigeria Data Protection Act (NDPA) 2023 and National Identity Management Commission (NIMC) guidelines.",
    "Identity lookups are securely transmitted via encrypted connections to our licensed identity verification partner (Dojah), which cross-checks your details against official NIMC records. We do not sell, rent, or publicly display your NIN on your profile.",
    "We do not store your raw 11-digit NIN in plain text after verification is complete. Once verified, we retain only your verification status (Verified), your confirmed age eligibility, and a one-way cryptographic hash used strictly to prevent duplicate or fraudulent accounts.",
    "Under the NDPA, you have the right to request access to, correction of, or deletion of your personal data, or to withdraw consent by closing your account. To exercise these rights, contact our Data Protection Officer at privacy@Courtium.app.",
  ] },
]

const REFUND_SECTIONS = [
  { title: "Subscription & Payment Refund Policy", paragraphs: [
    "Courtium provides digital matchmaking subscriptions. Because digital features are activated immediately upon payment confirmation, subscription fees are generally non-refundable once a billing cycle begins.",
    "You may cancel your subscription at any time through your account settings. Cancellation stops future recurring charges, and you will continue to have full access to your paid features until the end of your current billing period.",
    "If you are debited for a transaction that fails to activate your subscription due to a network or payment gateway error, please contact support@Courtium.app with your transaction reference within 7 days. Verified duplicate or failed charges will be refunded to your original payment method within 5 to 10 business days.",
    "Accounts suspended or banned for violating our Terms & Conditions (including providing false identity details, underage registration, or harassment) are not eligible for refunds.",
  ] },
]

function LegalDocumentOverlay({
  document,
  onClose,
}: {
  document: "terms" | "privacy" | "refund"
  onClose: () => void
}) {
  const isTerms = document === "terms"
  const isPrivacy = document === "privacy"
  const title = isTerms ? "Terms & Conditions" : isPrivacy ? "Privacy Policy" : "Refund & Cancellation Policy"
  const sections = isTerms ? TERMS_SECTIONS : isPrivacy ? PRIVACY_SECTIONS : REFUND_SECTIONS
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-[#173744]/55 px-3 py-4 sm:px-6">
      <section role="dialog" aria-modal="true" aria-labelledby="legal-document-title" className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-[760px] overflow-y-auto rounded-[22px] bg-white shadow-[0_24px_70px_rgba(20,70,74,0.28)]">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#d7e1e4] bg-white px-5 py-5 sm:px-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#147b86]">Courtium</p>
            <h1 id="legal-document-title" className="mt-1 text-2xl font-bold text-[#183d4d]">{title}</h1>
          </div>
          <button type="button" onClick={onClose} autoFocus aria-label={`Close ${title}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#d7e1e4] text-xl text-[#147b86]">×</button>
        </header>
        {isTerms && <p className="px-5 pt-5 text-sm font-bold text-[#183d4d] sm:px-8">Please read carefully</p>}
        <div className="space-y-5 px-5 py-5 sm:px-8 sm:py-7">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-base font-bold text-[#183d4d]">{section.title}</h2>
              <div className="mt-2 space-y-2">
                {section.paragraphs.map((paragraph) => <p key={paragraph} className="text-sm leading-6 text-[#4A6B6F]">{paragraph}</p>)}
              </div>
            </section>
          ))}
        </div>
        <div className="sticky bottom-0 border-t border-[#d7e1e4] bg-white px-5 py-4 text-right sm:px-8">
          <button type="button" onClick={onClose} className="h-11 rounded-xl bg-[#147b86] px-7 text-sm font-bold text-white hover:bg-[#106b73]">Close</button>
        </div>
      </section>
    </div>
  )
}

function TermsConsentOverlay({
  onCancel,
  onConsent,
  onOpenTerms,
  onOpenPrivacy,
}: {
  onCancel: () => void
  onConsent: () => void
  onOpenTerms: () => void
  onOpenPrivacy: () => void
}) {
  const [step, setStep] = useState<"terms" | "privacy">("terms")
  const [confirmed, setConfirmed] = useState(false)
  const [reachedEnd, setReachedEnd] = useState({ terms: false, privacy: false })
  const contentRef = useRef<HTMLDivElement | null>(null)
  const isTerms = step === "terms"
  const sections = isTerms ? TERMS_SECTIONS : PRIVACY_SECTIONS

  useEffect(() => {
    const content = contentRef.current
    if (!content) return

    content.scrollTop = 0
    const updateReachedEnd = () => {
      if (content.scrollHeight <= content.clientHeight + 1) {
        setReachedEnd((current) => ({ ...current, [step]: true }))
      }
    }
    updateReachedEnd()
    window.addEventListener("resize", updateReachedEnd)
    return () => window.removeEventListener("resize", updateReachedEnd)
  }, [step])

  const canContinue = reachedEnd[step] && (isTerms || confirmed)
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-[#173744]/55 px-3 py-4 sm:px-6">
      <section role="dialog" aria-modal="true" aria-labelledby="terms-consent-title" className="my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-[556px] flex-col overflow-hidden rounded-[22px] bg-[#fbfcfa] shadow-[0_24px_70px_rgba(20,70,74,0.28)]">
        <header className="shrink-0 border-b border-[#e5eeec] bg-[#f1f8f6] px-5 pb-4 pt-4 sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex h-10 items-center gap-1">
                <LogoIcon className="h-10 w-7 object-contain" />
                <LogoLabel className="h-auto w-[104px]" />
              </div>
              <h1 id="terms-consent-title" className="mt-1 text-[21px] font-bold leading-tight tracking-[-0.03em] text-[#183d4d]">Before we begin</h1>
              <p className="mt-1 text-xs text-[#7892a0]">Review our Terms and Privacy Policy before continuing.</p>
            </div>
            <button type="button" onClick={onCancel} aria-label="Close terms and privacy" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#c8d8da] text-xl leading-none text-[#147b86] hover:bg-white">×</button>
          </div>
        </header>

        <div
          ref={contentRef}
          onScroll={(event) => {
            const content = event.currentTarget
            if (content.scrollHeight - content.scrollTop <= content.clientHeight + 2) {
              setReachedEnd((current) => ({ ...current, [step]: true }))
            }
          }}
          className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-5"
        >
          <div className="rounded-[12px] border border-[#e0e8e6] bg-white px-5 py-6 sm:px-6">
            <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-[#147b86]">
              STEP {isTerms ? "1 OF 2 • TERMS & CONDITIONS" : "2 OF 2 • PRIVACY POLICY"}
            </p>
            <h2 className="mt-2 text-base font-bold text-[#183d4d]">{isTerms ? "Terms & Conditions" : "Privacy Policy"}</h2>
            <p className="mt-1 text-xs text-[#7892a0]">{isTerms ? "Please read carefully" : "How we use and protect your information"}</p>
            <div className="mt-4 space-y-5">
              {sections.map((section) => (
                <section key={section.title}>
                  <h3 className="text-[13px] font-bold text-[#183d4d]">{section.title}</h3>
                  <div className="mt-1.5 space-y-1.5">
                    {section.paragraphs.map((paragraph) => (
                      <p key={paragraph} className="text-xs leading-[1.55] text-[#4A6B6F]">{paragraph}</p>
                    ))}
                  </div>
                </section>
              ))}
            </div>
            {!isTerms && (
              <>
                <div className="my-5 border-t border-[#e1e9e7]" />
                <p className="text-[13px] font-bold text-[#183d4d]">End of Terms &amp; Privacy Policy</p>
                <p className="mt-1 text-xs text-[#7892a0]">You have reached the end of both documents.</p>
                <div className="mt-5 rounded-[11px] border border-[#cfe2df] bg-[#f2f8f6] p-4">
                  <div className="flex items-start gap-3">
                    <input
                      id="terms-privacy-confirmation"
                      type="checkbox"
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-[#147b86]"
                    />
                    <label htmlFor="terms-privacy-confirmation" className="text-xs font-bold leading-[1.6] text-[#183d4d]">
                      I confirm that I am at least 25 years old and agree to the Terms &amp; Conditions and Privacy Policy.
                    </label>
                  </div>
                  <p className="ml-8 mt-3 text-[11px] text-[#7892a0]">Check this box to enable Agree &amp; Continue.</p>
                  <div className="ml-8 mt-2 flex gap-4 text-[11px]">
                    <button type="button" onClick={onOpenTerms} className="font-bold text-[#147b86] underline">Terms &amp; Conditions</button>
                    <button type="button" onClick={onOpenPrivacy} className="font-bold text-[#147b86] underline">Privacy Policy</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <footer className="flex shrink-0 flex-col gap-3 border-t border-[#e5eeec] px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p aria-live="polite" className="text-[11px] font-bold text-[#147b86]">
            {reachedEnd[step] ? "Reached the end • Consent available above" : "↓ Scroll to read the full terms and privacy policy"}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onCancel} className="h-10 min-w-[86px] rounded-lg border border-[#c8d8da] bg-white px-4 text-xs font-bold text-[#183d4d]">Cancel</button>
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => {
                if (isTerms) setStep("privacy")
                else onConsent()
              }}
              className="h-10 min-w-[126px] rounded-lg bg-[#147b86] px-4 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-[#b2c1bf]"
            >
              Agree &amp; Continue
            </button>
          </div>
        </footer>
      </section>
    </div>
  )
}

function SplashScreen({
  onGetStarted,
  onSignIn,
  onOpenTerms,
  onOpenPrivacy,
  onOpenRefund,
}: {
  onGetStarted: () => void
  onSignIn: () => void
  onOpenTerms: () => void
  onOpenPrivacy: () => void
  onOpenRefund: () => void
}) {
  return (
    <div className="landing min-h-dvh">
      <header className="landing-header">
        <div className="landing-container landing-nav">
          <a href="#home" className="landing-brand"><LogoIcon className="landing-brand-mark" /><LogoLabel className="landing-brand-label" /></a>
          <nav className="landing-nav-links" aria-label="Main navigation">
            <a href="#how-it-works">How It Works</a><a href="#features">Features</a><a href="#membership">Membership</a><a href="#about">About</a>
          </nav>
          <div className="landing-nav-actions">
            <ThemeToggle />
            <button type="button" onClick={onSignIn}>Login</button>
            <button type="button" className="landing-button landing-button-light" onClick={onGetStarted}>Get Started</button>
          </div>
        </div>
      </header>

      <main id="home">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <div className="landing-hero-inner">
              <p className="landing-eyebrow landing-gold">PRIVATE • ELITE • VALUE-BASED</p>
              <h1>Real Dates,<br />Real Values,<br /><em>No Noise.</em></h1>
              <p className="landing-hero-description">Courtium is a private matchmaking community for people who date with intention where shared values, respect and real compatibility lead to meaningful, in-person connections.</p>
              <div className="landing-hero-actions">
                <button type="button" className="landing-button landing-button-light" onClick={onGetStarted}>Get Started <span aria-hidden="true">→</span></button>
                <a className="landing-button landing-button-outline" href="#how-it-works"><span aria-hidden="true">▷</span> How It Works</a>
              </div>
            </div>
          </div>
          <img className="landing-hero-image" src={homeHero} alt="A smiling couple sharing a moment together" />
        </section>

        <section id="about" className="landing-pillars">
          <div className="landing-container">
            <div className="landing-section-intro">
              <div><p className="landing-eyebrow">OUR PILLARS</p><h2>Five principles.<br /><em>One standard.</em></h2></div>
              <p>Everything we build — and everyone we admit — is held to these five commitments.</p>
            </div>
            <div className="landing-pillar-grid">
              {HOME_PILLARS.map((pillar) => <article className="landing-pillar" key={pillar.title}><div className="landing-pillar-icon"><HomeIcon name={pillar.icon} /></div><h3>{pillar.title}</h3><p>{pillar.description}</p></article>)}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="landing-how">
          <div className="landing-container">
            <div className="landing-section-intro landing-how-intro">
              <div><p className="landing-eyebrow">HOW IT WORKS</p><h2>From sign-up to <em>second date.</em></h2></div>
              <p>Six simple steps, designed to take you from a profile to a proper evening together.</p>
            </div>
            <div className="landing-step-grid">
              {HOME_STEPS.map((step, index) => <article className="landing-step" key={step.number}>
                <div className="landing-step-art"><span className="landing-step-number">{step.number}</span><div className="landing-step-icon"><HomeIcon name={["account", "membership", "questionnaire", "matching", "date", "heart"][index]} /></div></div>
                <h3>{step.title}</h3><p>{step.description}</p>
              </article>)}
            </div>
          </div>
        </section>

        <section id="features" className="landing-features">
          <div className="landing-container landing-features-inner">
            <img src={homeDate} alt="A couple talking over coffee" loading="lazy" />
            <div><h2>A better way to date.</h2><div className="landing-feature-grid">
              <article><h3>Private &amp; Curated</h3><p>A respectful, members-only community.</p></article>
              <article><h3>Value-Based Matching</h3><p>Go beyond looks — meet people who align with your values and preferences.</p></article>
              <article><h3>Intentional Connection</h3><p>Real conversations, real dates, and a chance of something lasting.</p></article>
            </div></div>
          </div>
        </section>

        <section className="landing-testimonials">
          <div className="landing-container landing-testimonial-grid">
            <div><h2>What our<br /><em>members say.</em></h2><p className="landing-sample-label">Illustrative examples</p></div>
            <blockquote><span aria-hidden="true">“</span><p>Courtium feels different — intentional, respectful and refreshingly real. I finally met someone who shares my values.</p><footer>Tolu A.<small>Courtium Member</small></footer></blockquote>
            <blockquote><span aria-hidden="true">“</span><p>The process is clear, the community is high quality, and the dates feel natural. It’s dating with purpose.</p><footer>Daniel O.<small>Courtium Member</small></footer></blockquote>
          </div>
        </section>

        <section id="membership" className="landing-cta">
          <div className="landing-cta-copy"><div><h2>Ready for something <em>real?</em></h2><p>Find a community for dating with intention.</p><button type="button" className="landing-button landing-button-light" onClick={onGetStarted}>Get Started <span aria-hidden="true">→</span></button></div></div>
          <img src={homeSunset} alt="A couple watching the sunset together" loading="lazy" />
        </section>
      </main>

      <footer id="contact" className="landing-footer">
        <div className="landing-container landing-footer-grid">
          <div><a href="#home" className="landing-brand"><LogoIcon className="landing-brand-mark" /><LogoLabel className="landing-brand-label" /></a><p className="landing-footer-tagline">Real Dates, Real Values, No Noise.</p></div>
          <div><h3>How It Works</h3><a href="#how-it-works">Our Process</a><a href="#features">Features</a><a href="#membership">Membership</a></div>
          <div><h3>Company</h3><a href="#about">About Courtium</a><a href="#contact">Contact</a><p>Contact details coming soon.</p></div>
          <div><h3>Legal</h3><button type="button" onClick={onOpenTerms}>Terms &amp; Conditions</button><button type="button" onClick={onOpenPrivacy}>Privacy Policy</button><button type="button" onClick={onOpenRefund}>Refund &amp; Cancellation Policy</button></div>
        </div>
        <div className="landing-footer-bottom"><div className="landing-container">© {new Date().getFullYear()} Courtium. All rights reserved.</div></div>
      </footer>
    </div>
  )
}

// ── Check Fit form ────────────────────────────────────────────────────────

const inputBase: React.CSSProperties = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: "10px",
  borderWidth: "1.5px",
  borderStyle: "solid",
  borderColor: T.border,
  outline: "none",
  fontSize: "14px",
  color: T.headingDark,
  backgroundColor: "white",
  fontFamily: "inherit",
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label
      className="block text-sm font-semibold mb-1.5"
      style={{ color: T.headingDark }}
    >
      {children}
    </label>
  )
}

type AgeError = "too_young" | null

function AgeModal({ type, onExit }: { type: AgeError; onExit: () => void }) {
  if (!type) return null
  const message = "You need to be at least 25 years to register."

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
    >
      <div
        className="relative flex w-full max-w-sm flex-col items-center gap-5 overflow-hidden rounded-[24px] border border-[#2D7D7A]/20 p-6 text-center shadow-[0_24px_70px_rgba(20,70,74,0.22)] sm:gap-6 sm:p-8"
        style={{ background: NOTICE_DIALOG_BACKGROUND }}
      >
        <svg
          viewBox="0 0 48 48"
          className="animate-modal-icon h-12 w-12 shrink-0 text-[#B8860B] sm:h-14 sm:w-14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M24 4 8 11v11c0 10 6.6 17.6 16 22 9.4-4.4 16-12 16-22V11L24 4Z" />
          <path d="M24 15v10" />
          <circle cx="24" cy="32" r="1.4" fill="currentColor" stroke="none" />
        </svg>

        <p
          className="max-w-[28ch] break-words text-balance text-center text-[15px] font-semibold leading-relaxed sm:text-base"
          style={{ color: T.headingDark }}
        >
          {message}
        </p>

        <button
          onClick={onExit}
          className="w-full py-3.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
          style={{ backgroundColor: T.teal, color: "white" }}
          onMouseEnter={(e) =>
            (e.currentTarget.style.backgroundColor = T.tealDark)
          }
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = T.teal)}
        >
          Exit
        </button>
      </div>
    </div>
  )
}

function CheckFitScreen({
  onBack,
  onProceed,
}: {
  onBack: () => void
  onProceed: () => void
}) {
   const {
    firstName: savedFirstName,
    surname: savedSurname,
    gender: savedGender,
    dateOfBirth: savedDob,
    setFirstName,
    setSurname,
    setGender,
    setDateOfBirth,
    setAge,
    saveProgress,
  } = useProgress()
  const [form, setForm] = useState({
    firstName: savedFirstName ?? "",
    surname: savedSurname ?? "",
    gender: savedGender ?? "",
    dob: savedDob ?? "",
  })
  const [focused, setFocused] = useState<string | null>(null)
  const [ageError, setAgeError] = useState<AgeError>(null)
  const [showNinConfirmation, setShowNinConfirmation] = useState(false)
  const [touched, setTouched] =
    useState<Partial<Record<keyof typeof form, boolean>>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)

  const errors: Partial<Record<keyof typeof form, string>> = {
    firstName: form.firstName.trim() ? undefined : "First name is required",
    surname: form.surname.trim() ? undefined : "Surname is required",
    gender: form.gender ? undefined : "Gender is required",
    dob: form.dob.trim() ? undefined : "Date of birth is required",
  }

  const showError = (k: keyof typeof form) =>
    !!(errors[k] && (touched[k] || submitAttempted))

  const fieldStyle = (name: keyof typeof form): React.CSSProperties => {
    if (showError(name))
      return {
        ...inputBase,
        borderColor: "#DC2626",
        boxShadow: "0 0 0 3px #DC262622",
      }
    if (focused === name)
      return {
        ...inputBase,
        borderColor: T.teal,
        boxShadow: `0 0 0 3px ${T.teal}22`,
      }
    return inputBase
  }

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setForm((f) => ({ ...f, [k]: e.target.value }))
      if (k === "firstName") setFirstName(e.target.value)
      if (k === "surname") setSurname(e.target.value)
      if (k === "gender") setGender(e.target.value)
      if (k === "dob") setDateOfBirth(e.target.value)
    }

  const blur = (k: keyof typeof form) => {
    setFocused(null)
    setTouched((t) => ({ ...t, [k]: true }))
  }

  const handleDobBlur = () => {
    blur("dob")
    const age = getAge(form.dob)
    if (age === null) return
    if (age < 25) setAgeError("too_young")
  }

  const handleProceed = () => {
    setSubmitAttempted(true)
    const hasErrors = Object.values(errors).some(Boolean)
    if (hasErrors || !form.dob.trim()) return

    const age = getAge(form.dob)
    if (age === null) return
    if (age < 25) {
      setAgeError("too_young")
      return
    }
    setFirstName(form.firstName.trim())
    setSurname(form.surname.trim())
    setGender(form.gender)
    setDateOfBirth(form.dob)
    setAge(age)
    setShowNinConfirmation(true)
  }

  return (
    <AppShell>
      <AgeModal type={ageError} onExit={() => setAgeError(null)} />

      {showNinConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 py-6">
          <section
            className="flex w-full max-w-[420px] flex-col items-center rounded-[24px] border border-[#2D7D7A]/20 px-6 py-8 text-center shadow-[0_24px_70px_rgba(20,70,74,0.22)] sm:px-12 sm:py-11"
            style={{ background: NOTICE_DIALOG_BACKGROUND }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="nin-confirmation-title"
          >
            <svg
              viewBox="0 0 48 48"
              className="animate-modal-icon h-14 w-14 shrink-0 text-[#B8860B] sm:h-16 sm:w-16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M24 4 8 11v11c0 10 6.6 17.6 16 22 9.4-4.4 16-12 16-22V11L24 4Z" />
              <path d="M19 20a5 5 0 0 1 10 0c0 3-5 4-5 8" />
              <circle cx="24" cy="34" r="1.2" fill="currentColor" stroke="none" />
            </svg>
            <h3
              id="nin-confirmation-title"
              className="mt-7 max-w-[30ch] break-words text-balance text-[17px] font-bold leading-[1.35] text-[#183d4d] sm:mt-11 sm:text-[18px]"
            >
              Are you sure all your details are the same as those on your NIN?
            </h3>
            <div className="mt-8 flex w-full max-w-[274px] gap-3 sm:mt-11 sm:gap-8">
              <button
                type="button"
                onClick={() => {
                  setShowNinConfirmation(false)
                  onBack()
                }}
                className="h-[30px] flex-1 rounded-[8px] border border-[#147b86] text-[13px] font-bold text-[#147b86] hover:bg-[#eefafa]"
              >
                NO
              </button>

              <button
                type="button"
                onClick={() => {
                  const age = getAge(form.dob)
                  if (age === null) {
                    setShowNinConfirmation(false)
                    return
                  }
                  if (age < 25) {
                    setAgeError("too_young")
                    setShowNinConfirmation(false)
                    return
                  }
                  setFirstName(form.firstName.trim())
                  setSurname(form.surname.trim())
                  setGender(form.gender)
                  setDateOfBirth(form.dob)
                  setAge(age)
                  setShowNinConfirmation(false)
                  onProceed() // navigate right away
                  // fire-and-forget; progressRef is updated synchronously by the setters
                  saveProgress().catch((err) => console.error("saveProgress (NIN) failed:", err))
                }}
                className="h-[30px] flex-1 rounded-[8px] bg-[#20777b] text-[13px] font-bold text-white hover:bg-[#1a666a]"
              >
                YES
              </button>
            </div>
          </section>
        </div>
      )}

      <div
        className="signup-card relative isolate max-h-[calc(100dvh-7rem)] w-full max-w-lg overflow-y-auto overflow-x-hidden overscroll-contain rounded-[26px] border border-[#2D7D7A]/45 p-5 sm:max-h-none sm:overflow-visible sm:rounded-[30px] sm:p-8"
        style={{
          background:
            "radial-gradient(ellipse at 100% 0%, rgba(45,125,122,0.12), transparent 38%), linear-gradient(145deg, rgba(255,255,255,0.99), rgba(247,251,249,0.98) 65%, rgba(237,244,239,0.98))",
          boxShadow:
            "0 0 0 2px rgba(45,125,122,0.16), 0 0 22px 5px rgba(45,125,122,0.3), 0 20px 48px rgba(31,95,92,0.18)",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 -z-10 h-48 w-48 rounded-full bg-[#2D7D7A]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 -z-10 h-44 w-44 rounded-full bg-[#EDE8DF]/75 blur-3xl"
        />
        <div className="relative z-10">
          <div className="mb-4 flex justify-center sm:mb-5">
            <div className="animate-modal-icon flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-[#2D7D7A]/15 bg-white/85 text-[#2D7D7A] shadow-[0_10px_24px_rgba(45,125,122,0.12)] sm:h-[76px] sm:w-[76px]">
              <ShieldCheckIcon />
            </div>
          </div>

          <div className="mb-2 flex justify-center">
            <span className="rounded-full border border-[#2D7D7A]/15 bg-[#2D7D7A]/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2D7D7A]">
              Secure identity check
            </span>
          </div>

          <h2
            className="mx-auto max-w-[30ch] text-balance text-center text-[21px] font-bold leading-[1.2] tracking-[-0.035em] sm:text-[25px]"
            style={{ color: T.headingDark }}
          >
            Please input your details exactly as they appear on your NIN
          </h2>

          <p className="mx-auto mb-6 mt-2 max-w-[42ch] text-balance text-center text-[13px] leading-relaxed text-[#4A6B6F] sm:mb-7 sm:text-sm">
            Your details should match your National Identification Number (NIN).
          </p>

          <div className="flex flex-col gap-4">
            <div>
              <FieldLabel>
                First Name <span style={{ color: "#DC2626" }}>*</span>
              </FieldLabel>
              <input
                type="text"
                value={form.firstName}
                onChange={set("firstName")}
                onFocus={() => setFocused("firstName")}
                onBlur={() => blur("firstName")}
                style={fieldStyle("firstName")}
              />
              {showError("firstName") && (
                <p className="text-xs mt-1 px-1" style={{ color: "#DC2626" }}>
                  {errors.firstName}
                </p>
              )}
            </div>

            <div>
              <FieldLabel>
                Surname <span style={{ color: "#DC2626" }}>*</span>
              </FieldLabel>
              <input
                type="text"
                value={form.surname}
                onChange={set("surname")}
                onFocus={() => setFocused("surname")}
                onBlur={() => blur("surname")}
                style={fieldStyle("surname")}
              />
              {showError("surname") && (
                <p className="text-xs mt-1 px-1" style={{ color: "#DC2626" }}>
                  {errors.surname}
                </p>
              )}
            </div>

            <div>
              <FieldLabel>
                Gender <span style={{ color: "#DC2626" }}>*</span>
              </FieldLabel>
              <div className="relative">
                <select
                  value={form.gender}
                  onChange={set("gender")}
                  onFocus={() => setFocused("gender")}
                  onBlur={() => blur("gender")}
                  style={{
                    ...fieldStyle("gender"),
                    appearance: "none",
                    paddingRight: "36px",
                    color: form.gender ? T.headingDark : T.bodyMuted,
                  }}
                >
                  <option value="" disabled>
                    Select gender
                  </option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
                <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4"
                    fill="none"
                    stroke={T.bodyMuted}
                    strokeWidth="2"
                  >
                    <polyline
                      points="6 9 12 15 18 9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>
              {showError("gender") && (
                <p className="text-xs mt-1 px-1" style={{ color: "#DC2626" }}>
                  {errors.gender}
                </p>
              )}
            </div>

            <div>
              <FieldLabel>
                Date of Birth <span style={{ color: "#DC2626" }}>*</span>
              </FieldLabel>
              <input
                type="date"
                value={form.dob}
                onChange={set("dob")}
                onFocus={() => setFocused("dob")}
                onBlur={handleDobBlur}
                style={fieldStyle("dob")}
              />
              {showError("dob") && (
                <p className="text-xs mt-1 px-1" style={{ color: "#DC2626" }}>
                  {errors.dob}
                </p>
              )}
            </div>
          </div>

          <div className="-mx-5 -mb-5 sticky bottom-0 z-20 mt-7 flex gap-3 border-t border-[#2D7D7A]/10 bg-[#F7FBF9]/95 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:static sm:mx-0 sm:mb-0 sm:mt-8 sm:gap-4 sm:border-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-0 sm:backdrop-blur-none">
            <button
              onClick={onBack}
              className="min-h-12 flex-1 rounded-xl text-sm font-semibold cursor-pointer transition-colors hover:bg-teal-50"
              style={{
                backgroundColor: "white",
                color: T.teal,
                border: `2px solid ${T.teal}`,
              }}
            >
              Back
            </button>
            <button
              onClick={handleProceed}
              className="min-h-12 flex-1 rounded-xl text-sm font-bold text-white shadow-[0_10px_22px_rgba(45,125,122,0.2)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(45,125,122,0.28)]"
              style={{ backgroundColor: T.teal }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.backgroundColor = T.tealDark)
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.backgroundColor = T.teal)
              }
            >
              Proceed
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  )
}

// ── Screen 4: Community Questions ────────────────────────────────────────

interface RadioOptionProps {
  label: string
  selected: boolean
  onSelect: () => void
}

function RadioOption({ label, selected, onSelect }: RadioOptionProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex items-center gap-3 w-full px-4 py-3.5 rounded-xl text-sm text-left cursor-pointer transition-all duration-150"
      style={{
        borderWidth: "1.5px",
        borderStyle: "solid",
        borderColor: selected ? T.teal : T.border,
        backgroundColor: selected ? `${T.teal}0d` : "white",
        color: T.headingDark,
      }}
    >
      <span
        className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center transition-all duration-150"
        style={{
          borderWidth: "1.5px",
          borderStyle: "solid",
          borderColor: selected ? T.teal : "#B0C4C6",
          backgroundColor: "transparent",
        }}
      >
        {selected && (
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: T.teal }}
          />
        )}
      </span>
      {label}
    </button>
  )
}

interface Question {
  id: string
  text: string
  options: string[]
}

const COMMUNITY_QUESTIONS: Question[] = [
  {
    id: "readiness",
    text: "How ready are you to settle down?",
    options: ["Very Ready", "Somewhat Ready", "Not Ready"],
  },
  {
    id: "timeline",
    text: "With the right person, how soon are you looking to settle down?",
    options: ["Within the next 1 year", "Within the next 2-3 years", "Over 3 years"],
  },
]

function CommunityQuestionsScreen({
  onBack,
  onFit,
  onIneligible,
}: {
  onBack: () => void
  onFit: () => void
  onIneligible: () => void
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [resultModal, setResultModal] = useState<null | "fit" | "ineligible">(
    null,
  )

  const allAnswered = COMMUNITY_QUESTIONS.every((q) => answers[q.id])

  const isOptionC = (qId: string) =>
    answers[qId] === COMMUNITY_QUESTIONS.find((q) => q.id === qId)?.options[2]

  const handleContinue = () => {
    setSubmitAttempted(true)
    if (!allAnswered) return
    const anyC = COMMUNITY_QUESTIONS.some((q) => isOptionC(q.id))
    setResultModal(anyC ? "ineligible" : "fit")
  }

  return (
    <AppShell>
      {resultModal === "fit" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
          style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
        >
          <div
            className="w-full max-w-[560px] mx-auto rounded-[20px] border border-[#2D7D7A]/20 bg-white p-5 shadow-[0_24px_70px_rgba(20,70,74,0.22)] sm:p-8"
            style={{ background: SUCCESS_DIALOG_BACKGROUND }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="fit-modal-title"
          >
            <div className="flex flex-col items-center text-center gap-4">
              <div className="mb-1 flex h-14 w-14 items-center justify-center rounded-lg bg-white/80 text-[#2D7D7A] sm:h-16 sm:w-16">
                <svg viewBox="0 0 64 72" className="h-10 w-10 sm:h-14 sm:w-14" fill="none" aria-hidden="true">
                  <path d="M32 3 5 13v19c0 18 11 29 27 37 16-8 27-19 27-37V13L32 3Z" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
                  <path d="m20 35 8 8 17-18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>

              <h3
                id="fit-modal-title"
                className="mx-auto max-w-[42ch] text-[20px] sm:text-[22px] font-bold leading-snug text-[#183d4d]"
                style={{ lineHeight: 1.18 }}
              >
                Welcome to Courtium, let’s create your account
              </h3>

              <p className="mx-auto max-w-[48ch] text-sm text-[#4A6B6F]">
                Courtium is a paid elite match-making community, are you happy to proceed?
              </p>

              <div className="mt-3 w-full flex flex-col gap-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => { setResultModal(null); onIneligible(); }}
                  className="h-11 w-full rounded-[10px] border-2 border-[#147b86] px-4 text-sm font-bold text-[#147b86] hover:bg-[#eefafa] sm:w-[150px]"
                >
                  No
                </button>

                <button
                  type="button"
                  onClick={() => { setResultModal(null); onFit(); }}
                  className="h-11 w-full rounded-[10px] bg-[#20777b] px-4 text-sm font-bold text-white hover:bg-[#1a666a] sm:w-[170px]"
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {resultModal === "ineligible" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
          style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
        >
          <div
            className="flex w-full max-w-sm flex-col items-center gap-5 rounded-[24px] border border-[#B8860B]/20 p-6 text-center shadow-[0_24px_70px_rgba(70,56,20,0.2)] sm:gap-6 sm:p-8"
            style={{ background: NOTICE_DIALOG_BACKGROUND }}
          >
            <svg
              viewBox="0 0 48 48"
              className="animate-modal-icon h-12 w-12 shrink-0 text-[#B8860B] sm:h-14 sm:w-14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M24 5 4.5 40h39L24 5Z" />
              <path d="M24 17v10" />
              <circle cx="24" cy="33" r="1.3" fill="currentColor" stroke="none" />
            </svg>
            <div className="text-center">
              <h3
                className="mb-2 break-words text-balance text-lg font-bold leading-tight"
                style={{ color: T.headingDark }}
              >
                Not eligible at this time
              </h3>
              <p
                className="mx-auto max-w-[34ch] break-words text-balance text-sm leading-relaxed"
                style={{ color: T.bodyMuted }}
              >
                Based on some of your answers, you are ineligible to join
                Courtium at the moment, please try again in 6 months' time.
              </p>
            </div>
            <button
              onClick={() => { setResultModal(null); onIneligible() }}
              className="w-full py-3.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
              style={{ backgroundColor: T.teal, color: "white" }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.backgroundColor = T.tealDark)
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.backgroundColor = T.teal)
              }
            >
              Exit
            </button>
          </div>
        </div>
      )}

      <div
        className="signup-card relative isolate w-full max-w-2xl overflow-hidden rounded-[26px] border border-white/80 p-5 shadow-[0_24px_70px_rgba(31,95,92,0.2)] sm:rounded-[30px] sm:p-8"
        style={{
          background:
            "radial-gradient(ellipse at 100% 0%, rgba(45,125,122,0.12), transparent 38%), linear-gradient(145deg, rgba(255,255,255,0.98), rgba(247,251,249,0.98) 65%, rgba(237,244,239,0.98))",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 -z-10 h-52 w-52 rounded-full bg-[#2D7D7A]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 -z-10 h-48 w-48 rounded-full bg-[#EDE8DF]/70 blur-3xl"
        />
        <div className="relative z-10">
          <div className="flex flex-col items-center px-1 pb-5 pt-1 sm:px-3 sm:pb-6 sm:pt-2">
            <div className="animate-modal-icon mb-4 flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-[#2D7D7A]/15 bg-white/85 text-[#2D7D7A] shadow-[0_10px_24px_rgba(45,125,122,0.12)] sm:mb-5 sm:h-[76px] sm:w-[76px]">
              <ShieldCheckIcon />
            </div>
            <h2
              className="text-balance text-center text-[24px] font-bold leading-tight tracking-[-0.04em] sm:text-[29px]"
              style={{ color: T.headingDark }}
            >
              Let's know your intentions
            </h2>
            <p className="mt-2 max-w-[38ch] text-balance text-center text-[13px] leading-relaxed text-[#4A6B6F] sm:mt-3 sm:text-sm">
              Your answers help us create a more meaningful community for you.
            </p>
          </div>

          <div className="flex flex-col gap-6 px-1 pb-2 sm:gap-7 sm:px-3">
            {COMMUNITY_QUESTIONS.map((q) => (
              <div
                key={q.id}
                className="rounded-[18px] border border-[#2D7D7A]/10 bg-white/75 p-3 shadow-[0_8px_24px_rgba(31,95,92,0.05)] sm:p-5"
              >
                <h3
                  className="mb-3 text-balance text-[15px] font-bold leading-snug tracking-[-0.025em] sm:text-lg"
                  style={{ color: T.headingDark }}
                >
                  {q.text}
                </h3>
                <div className="flex flex-col gap-2">
                  {q.options.map((opt) => (
                    <RadioOption
                      key={opt}
                      label={opt}
                      selected={answers[q.id] === opt}
                      onSelect={() => setAnswers((a) => ({ ...a, [q.id]: opt }))}
                    />
                  ))}
                </div>
                {submitAttempted && !answers[q.id] && (
                  <p className="text-xs mt-1.5 px-1" style={{ color: "#DC2626" }}>
                    Please select an option to continue.
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 flex gap-3 border-t border-[#2D7D7A]/10 bg-white/65 px-1 py-4 sm:gap-4 sm:px-3 sm:py-5">
            <button
              onClick={onBack}
              className="min-h-12 flex-1 rounded-xl text-sm font-semibold cursor-pointer transition-colors hover:bg-teal-50"
              style={{
                backgroundColor: "white",
                color: T.teal,
                border: `2px solid ${T.teal}`,
              }}
            >
              Back
            </button>
            <button
              onClick={handleContinue}
              className="min-h-12 flex-1 rounded-xl text-sm font-bold text-white shadow-[0_10px_22px_rgba(45,125,122,0.2)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(45,125,122,0.28)]"
              style={{ backgroundColor: T.teal }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.backgroundColor = T.tealDark)
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.backgroundColor = T.teal)
              }
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  )
}

// ── Screen 5: Sign Up ─────────────────────────────────────────────────────

function passwordChecks(password: string) {
  return [
    { label: "8 to 20 characters", ok: password.length >= 8 && password.length <= 20 },
    { label: "At least one uppercase letter", ok: /[A-Z]/.test(password) },
    { label: "At least one number", ok: /\d/.test(password) },
    { label: "No spaces", ok: password.length > 0 && !/\s/.test(password) },
  ]
}

function passwordMeetsRules(password: string) {
  return passwordChecks(password).every((c) => c.ok)
}

function PasswordStrength({ password }: { password: string }) {
  const checks = passwordChecks(password)
  const passed = checks.filter((c) => c.ok).length
  const level = !password ? "" : passed === checks.length ? "Strong" : passed >= 3 ? "Almost there" : "Weak"
  const color = passed === checks.length ? "#15803d" : passed >= 3 ? "#b45309" : "#DC2626"
  return (
    <div id="password-rules" className="mt-2 px-1" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#d9e3e7]">
          <div className="h-full rounded-full transition-all" style={{ width: password ? `${(passed / checks.length) * 100}%` : "0%", backgroundColor: color }} />
        </div>
        {level && <span className="text-xs font-bold" style={{ color }}>{level}</span>}
      </div>
      <ul className="mt-2 space-y-1 text-xs">
        {checks.map((c) => (
          <li key={c.label} style={{ color: c.ok ? "#15803d" : "#4A6B6F" }}>
            <span aria-hidden="true">{c.ok ? "✓" : "○"}</span> {c.label}
            <span className="sr-only">{c.ok ? " met" : " not met"}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SignUpScreen({
  onSignedIn,
  onSignIn,
}: {
  onSignedIn: () => void
  onSignIn?: () => void
}) {
  const { firstName, surname, gender, dateOfBirth } = useProgress()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [focused, setFocused] = useState<string | null>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [showVerificationModal, setShowVerificationModal] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const emailError = !email.trim()
    ? "Email address is required"
    : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? "Enter a valid email address"
      : undefined

  const passwordError = !password
    ? "Password is required"
    : !passwordMeetsRules(password)
      ? "Password does not meet all the requirements below"
      : undefined

  const showErr = (k: string, err?: string) =>
    !!(err && (touched[k] || submitAttempted))

  const inputStyle = (name: string, hasError: boolean): React.CSSProperties => {
    if (hasError && (touched[name] || submitAttempted))
      return {
        ...inputBase,
        padding: "14px 15px",
        borderRadius: "12px",
        backgroundColor: "#FFFDFC",
        borderColor: "#DC2626",
        boxShadow: "0 0 0 3px #DC262622",
      }
    if (focused === name)
      return {
        ...inputBase,
        padding: "14px 15px",
        borderRadius: "12px",
        backgroundColor: "#FFFFFF",
        borderColor: T.teal,
        boxShadow: `0 0 0 3px ${T.teal}22`,
      }
    return {
      ...inputBase,
      padding: "14px 15px",
      borderRadius: "12px",
      backgroundColor: "#F8FBFB",
    }
  }

  const handleSubmit = async () => {
  if (isSubmitting) return

  setSubmitAttempted(true)
  setAuthError(null)
  if (emailError || passwordError) return

  setIsSubmitting(true)
  try {
    const referralId = new URLSearchParams(window.location.search).get("ref")
    const termsPrivacyConfirmed = window.sessionStorage.getItem("courtium_terms_privacy_confirmed") === "true"
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          first_name: firstName || null,
          surname: surname || null,
          gender: gender || null,
          date_of_birth: dateOfBirth || null,
          terms_privacy_confirmed: termsPrivacyConfirmed,
          terms_privacy_document_version: TERMS_PRIVACY_DOCUMENT_VERSION,
          terms_privacy_notice_version: TERMS_PRIVACY_NOTICE_VERSION,
          ...(/^\d{3,19}$/.test(referralId ?? "") ? { referral_id: referralId } : {}),
        },
      },
    })

    if (error) {
      console.error("signUp error:", error)
      const msg = String(error.message || "").toLowerCase()
      if (msg.includes("already registered") || msg.includes("already exists")) {
        setAuthError("An account with this email already exists. Please sign in instead.")
      } else if (msg.includes("rate limit") || msg.includes("too many")) {
        setAuthError("Too many attempts. Please wait a minute and try again.")
      } else if (msg.includes("password")) {
        setAuthError("Password is too weak. Use 8 to 20 characters with an uppercase letter and a number, and no spaces.")
      } else {
        setAuthError(error.message || "Could not create account right now. Please try again.")
      }
      return
    }

    // Supabase returns a user with empty identities when the email is already registered
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setAuthError("An account with this email already exists. Please sign in instead.")
      return
    }

    if (referralId) {
      const url = new URL(window.location.href)
      url.searchParams.delete("ref")
      window.history.replaceState({}, "", url.toString())
    }
    if (termsPrivacyConfirmed) window.sessionStorage.removeItem("courtium_terms_privacy_confirmed")
    if (data.session) {
      onSignedIn()
    } else {
      setShowVerificationModal(true)
    }
  } catch (error) {
    console.error("signUp failed:", error)
    setAuthError("Could not create account right now. Please try again.")
  } finally {
    setIsSubmitting(false)
  }
}

  return (
    <AppShell>
      <div
        className="signup-card relative isolate w-full max-w-lg overflow-hidden rounded-[26px] border border-white/80 p-5 shadow-[0_24px_70px_rgba(31,95,92,0.2)] sm:rounded-[30px] sm:p-10"
        style={{
          background:
            "radial-gradient(ellipse at 100% 0%, rgba(45,125,122,0.12), transparent 38%), linear-gradient(145deg, rgba(255,255,255,0.98), rgba(247,251,249,0.98) 65%, rgba(237,244,239,0.98))",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 -z-10 h-52 w-52 rounded-full bg-[#2D7D7A]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 -z-10 h-48 w-48 rounded-full bg-[#EDE8DF]/70 blur-3xl"
        />

        <div className="relative z-10">
          <div className="mb-5 flex justify-center sm:mb-6">
            <div className="flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-[#2D7D7A]/15 bg-white/80 shadow-[0_10px_24px_rgba(45,125,122,0.12)] sm:h-[76px] sm:w-[76px]">
              <img src={stateIcon} alt="" aria-hidden="true" className="h-12 w-12 sm:h-14 sm:w-14" />
            </div>
          </div>

          <div className="mb-2 flex justify-center">
            <span className="rounded-full border border-[#2D7D7A]/15 bg-[#2D7D7A]/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2D7D7A]">
              Your next chapter
            </span>
          </div>
          <h2
            className="text-balance text-center text-[25px] font-bold leading-tight tracking-[-0.04em] sm:text-[30px]"
            style={{ color: T.headingDark }}
          >
            Create your account
          </h2>
          <p className="mx-auto mb-7 mt-2 max-w-[34ch] text-balance text-center text-[13px] leading-relaxed text-[#4A6B6F] sm:mb-8 sm:mt-3 sm:text-sm">
            A more meaningful connection is just one step away. Add your email
            and create a password to get started.
          </p>

          <div className="flex flex-col gap-4 sm:gap-5">
            <div>
              <FieldLabel>
                Email address <span style={{ color: "#DC2626" }}>*</span>
              </FieldLabel>
              <input
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onFocus={() => setFocused("email")}
                onBlur={() => {
                  setFocused(null)
                  setTouched((t) => ({ ...t, email: true }))
                }}
                style={inputStyle("email", !!emailError)}
              />
              {showErr("email", emailError) && (
                <p className="text-xs mt-1 px-1" style={{ color: "#DC2626" }}>
                  {emailError}
                </p>
              )}
            </div>

            <div>
              <FieldLabel>
                Password <span style={{ color: "#DC2626" }}>*</span>
              </FieldLabel>
              <input
                type="password"
                placeholder="Create your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={() => setFocused("password")}
                onBlur={() => {
                  setFocused(null)
                  setTouched((t) => ({ ...t, password: true }))
                }}
                style={inputStyle("password", !!passwordError)}
                autoComplete="new-password"
                maxLength={64}
                aria-describedby="password-rules"
              />
              <PasswordStrength password={password} />
              {showErr("password", passwordError) && (
                <p className="text-xs mt-1 px-1" style={{ color: "#DC2626" }}>
                  {passwordError}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="mt-7 w-full cursor-pointer rounded-xl py-4 text-sm font-bold text-white shadow-[0_10px_22px_rgba(45,125,122,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(45,125,122,0.3)] disabled:cursor-not-allowed disabled:opacity-60 sm:mt-8"
            style={{ backgroundColor: T.teal }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = T.tealDark)}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = T.teal)}
          >
            {isSubmitting ? "Creating account..." : "Create account"}
          </button>
            {authError && (
                <div className="mt-3 text-center text-sm" style={{ color: "#DC2626" }}>
                  <p>{authError}</p>
                  {authError.toLowerCase().includes("already exists") && (
                    <button
                      type="button"
                      onClick={() => onSignIn?.()}
                      className="mt-2 font-bold underline"
                      style={{ color: T.teal }}
                    >
                      Go to Sign in
                    </button>
                  )}
                </div>
              )}
          <p className="mt-4 flex items-center justify-center gap-2 text-center text-[11px] leading-relaxed text-[#678187]">
            <svg
              viewBox="0 0 20 20"
              className="h-4 w-4 shrink-0 text-[#2D7D7A]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3.5" y="8" width="13" height="9" rx="2" />
              <path d="M6.5 8V5.5a3.5 3.5 0 0 1 7 0V8" />
            </svg>
            Your details are private and secure.
          </p>
        </div>
      </div>

      {showVerificationModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 animate-modal-backdrop"
          role="presentation"
        >
          <div
            className="w-full max-w-sm rounded-[24px] border border-[#2D7D7A]/20 p-6 text-center shadow-[0_24px_70px_rgba(20,70,74,0.22)] animate-modal-pop sm:p-8"
            style={{ background: SUCCESS_DIALOG_BACKGROUND }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="verification-title"
          >
            <svg
              viewBox="0 0 48 48"
              className="animate-modal-icon mx-auto mb-4 h-12 w-12 text-[#2D7D7A] sm:h-14 sm:w-14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="5" y="11" width="38" height="27" rx="5" />
              <path d="m7 15 17 12 17-12" />
              <path d="m30 34 4 4 8-9" />
            </svg>
            <h3
              id="verification-title"
              className="mx-auto max-w-[22ch] break-words text-balance text-xl font-bold leading-tight"
              style={{ color: T.headingDark }}
            >
              Check your mail for verification
            </h3>
            <p
              className="mx-auto mt-2 max-w-[32ch] break-words text-balance text-sm leading-relaxed"
              style={{ color: T.bodyMuted }}
            >
              We sent a verification link to your email address. If you already have an account, please sign in instead.
            </p>

            <button
              type="button"
              onClick={() => {
                setShowVerificationModal(false)
                onSignIn?.()
              }}
              className="mt-7 w-full rounded-xl py-3 text-sm font-semibold text-white transition-colors hover:opacity-90"
              style={{ backgroundColor: T.teal }}
            >
              OK
            </button>
          </div>
        </div>
      )}
    </AppShell>
  )
}

// ── New: Login (Sign In) screen ───────────────────────────────────────────

function ForgotPasswordScreen({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const [email, setEmail] = useState(initialEmail)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  const submit = async () => {
    if (sending) return
    if (!valid) {
      setError("Enter a valid email address")
      return
    }
    setSending(true)
    setError(null)
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + window.location.pathname,
    })
    setSending(false)
    const msg = String(resetError?.message || "").toLowerCase()
    if (resetError && (msg.includes("rate limit") || msg.includes("too many") || resetError.status === 429)) {
      setError("Too many requests. Please wait a few minutes and try again.")
      return
    }
    // Same response whether or not the account exists, to prevent account enumeration
    setSent(true)
  }

  return (
    <AppShell>
      <div className="w-full max-w-lg rounded-[26px] border border-white/80 bg-white/95 p-6 shadow-[0_24px_70px_rgba(31,95,92,0.2)] sm:p-10">
        <h2 className="text-center text-[25px] font-bold tracking-[-0.04em] sm:text-[30px]" style={{ color: T.headingDark }}>
          Reset your password
        </h2>
        {sent ? (
          <div role="status" className="mt-5 text-center text-sm text-[#315b68]">
            <p>If an account exists for <strong>{email.trim()}</strong>, we've sent a link to reset your password.</p>
            <p className="mt-2 text-xs text-[#4A6B6F]">Check your spam folder. The link expires soon. Still stuck? Contact support.</p>
            <button type="button" onClick={onBack} className="mt-6 w-full rounded-xl bg-[#147b86] px-4 py-3 text-sm font-bold text-white hover:bg-[#106b73]">
              Back to sign in
            </button>
          </div>
        ) : (
          <div className="mt-5">
            <p className="mb-4 text-center text-sm text-[#4A6B6F]">Enter your email and we'll send you a link to choose a new password.</p>
            <FieldLabel>Email address</FieldLabel>
            <input
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ ...inputBase, padding: "14px 15px", borderRadius: "12px" }}
            />
            {error && <p role="alert" className="mt-2 text-xs" style={{ color: "#DC2626" }}>{error}</p>}
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={onBack} disabled={sending} className="flex-1 rounded-xl border-2 border-[#147b86] px-4 py-3 text-sm font-bold text-[#147b86] hover:bg-[#eefafa] disabled:opacity-60">
                Back
              </button>
              <button type="button" onClick={submit} disabled={sending} className="flex-1 rounded-xl bg-[#147b86] px-4 py-3 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-60">
                {sending ? "Sending..." : "Send reset link"}
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}

function ResetPasswordScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (saving) return
    if (!passwordMeetsRules(password)) return setError("Password does not meet all the requirements below")
    if (password !== confirm) return setError("Passwords do not match")
    setSaving(true)
    setError(null)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) {
      setSaving(false)
      setError("Could not update your password. The link may have expired; request a new one.")
      return
    }
    await supabase.auth.signOut()
    onDone()
  }

  return (
    <AppShell homeLink={false}>
      <div className="w-full max-w-lg rounded-[26px] border border-white/80 bg-white/95 p-6 shadow-[0_24px_70px_rgba(31,95,92,0.2)] sm:p-10">
        <h2 className="text-center text-[25px] font-bold tracking-[-0.04em] sm:text-[30px]" style={{ color: T.headingDark }}>
          Choose a new password
        </h2>
        <div className="mt-5 flex flex-col gap-4">
          <div>
            <FieldLabel>New password</FieldLabel>
            <input type="password" autoComplete="new-password" maxLength={64} value={password} onChange={(e) => setPassword(e.target.value)} style={{ ...inputBase, padding: "14px 15px", borderRadius: "12px" }} />
            <PasswordStrength password={password} />
          </div>
          <div>
            <FieldLabel>Confirm new password</FieldLabel>
            <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={{ ...inputBase, padding: "14px 15px", borderRadius: "12px" }} />
          </div>
        </div>
        {error && <p role="alert" className="mt-3 text-sm" style={{ color: "#DC2626" }}>{error}</p>}
        <button type="button" onClick={submit} disabled={saving} className="mt-6 w-full rounded-xl bg-[#147b86] px-4 py-3 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-60">
          {saving ? "Saving..." : "Update password"}
        </button>
      </div>
    </AppShell>
  )
}

function LoginScreen({
  onBack,
  onProceedToOverlay,
  onSignedIn,
}: {
  onBack: () => void
  onProceedToOverlay: (destination: string) => void
  onSignedIn?: () => void
}) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [passwordVisible, setPasswordVisible] = useState(false)
  const passwordPreviewTimer = useRef<number | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [nextAllowedLoginAt, setNextAllowedLoginAt] = useState<number>(0)
  const [cooldownMs, setCooldownMs] = useState(0)
  const [forgot, setForgot] = useState(false)

  useEffect(() => {
    return () => {
      if (passwordPreviewTimer.current !== null) {
        window.clearTimeout(passwordPreviewTimer.current)
      }
    }
  }, [])

  const previewPassword = () => {
    if (passwordPreviewTimer.current !== null) {
      window.clearTimeout(passwordPreviewTimer.current)
    }
    setPasswordVisible(true)
    passwordPreviewTimer.current = window.setTimeout(() => {
      setPasswordVisible(false)
      passwordPreviewTimer.current = null
    }, 2000)
  }

  useEffect(() => {
    if (!nextAllowedLoginAt) return
    const tick = () => {
      const left = Math.max(0, nextAllowedLoginAt - Date.now())
      setCooldownMs(left)
      if (left === 0) setNextAllowedLoginAt(0)
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [nextAllowedLoginAt])

  const emailError = !email.trim()
    ? "Email address is required"
    : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? "Enter a valid email address"
      : undefined

  const passwordError = !password
    ? "Password is required"
    : password.length < 8
      ? "Password must be at least 8 characters"
      : undefined

  const showErr = (k: string, err?: string) =>
    !!(err && (touched[k] || submitAttempted))

  const inputStyle = (name: string, hasError: boolean): React.CSSProperties => {
    if (hasError && (touched[name] || submitAttempted))
      return {
        ...inputBase,
        padding: "14px 15px",
        borderRadius: "12px",
        backgroundColor: "#FFFDFC",
        borderColor: "#DC2626",
        boxShadow: "0 0 0 3px #DC262622",
      }
    if (focused === name)
      return {
        ...inputBase,
        padding: "14px 15px",
        borderRadius: "12px",
        backgroundColor: "#FFFFFF",
        borderColor: T.teal,
        boxShadow: `0 0 0 3px ${T.teal}22`,
      }
    return {
      ...inputBase,
      padding: "14px 15px",
      borderRadius: "12px",
      backgroundColor: "#F8FBFB",
    }
  }

  const handleSubmit = async () => {
    if (isSubmitting) return

    if (nextAllowedLoginAt && Date.now() < nextAllowedLoginAt) {
      const secs = Math.ceil((nextAllowedLoginAt - Date.now()) / 1000)
      setAuthError(`Please wait ${secs}s before trying again.`)
      return
    }

    setSubmitAttempted(true)
    setAuthError(null)
    if (emailError || passwordError) return

    setIsSubmitting(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })

      if (error || !data.user) {
        const msg = String(error?.message || "").toLowerCase()
        if (msg.includes("too many") || msg.includes("rate limit") || msg.includes("too many requests")) {
          const until = Date.now() + 60_000
          setNextAllowedLoginAt(until)
          setCooldownMs(60_000)
          setAuthError("Too many attempts. Please wait a minute and try again.")
        } else if (msg.includes("invalid login credentials")) {
          setAuthError("Incorrect email or password.")
        } else if (msg.includes("email not confirmed")) {
          setAuthError("Please verify your email before signing in.")
        } else {
          setAuthError("Could not sign in right now. Please try again.")
        }
        setIsSubmitting(false)
        return
      }

      // Success: show loader continuously until AppRouter hydrates and remounts next screen
      onSignedIn?.()
      return
    } catch (err) {
      console.error("signin failed:", err)
      setAuthError("Could not sign in right now. Please try again.")
      setIsSubmitting(false)
      return
    }
  }

  if (forgot) {
    return <ForgotPasswordScreen initialEmail={email} onBack={() => setForgot(false)} />
  }

  return (
    <AppShell>
      {isSubmitting && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          style={{ background: APP_BACKGROUND }}
          aria-live="polite"
          aria-busy="true"
        >
          <div role="status" aria-label="Signing in" className="text-[#167b83]">
            <LogoIcon className="h-14 w-14 animate-spin" />
          </div>
        </div>
      )}

      <div
        className="signup-card relative isolate w-full max-w-lg overflow-hidden rounded-[26px] border border-white/80 p-5 shadow-[0_24px_70px_rgba(31,95,92,0.2)] sm:rounded-[30px] sm:p-10"
        style={{
          background:
            "radial-gradient(ellipse at 100% 0%, rgba(45,125,122,0.12), transparent 38%), linear-gradient(145deg, rgba(255,255,255,0.98), rgba(247,251,249,0.98) 65%, rgba(237,244,239,0.98))",
        }}
      >
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 -z-10 h-52 w-52 rounded-full bg-[#2D7D7A]/10 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-16 -z-10 h-48 w-48 rounded-full bg-[#EDE8DF]/70 blur-3xl" />

        <div className="relative z-10">
          <div className="mb-5 flex justify-center sm:mb-6">
            <div className="flex h-[68px] w-[68px] items-center justify-center rounded-[22px] border border-[#2D7D7A]/15 bg-white/80 shadow-[0_10px_24px_rgba(45,125,122,0.12)] sm:h-[76px] sm:w-[76px]">
              <img src={stateIcon} alt="" aria-hidden="true" className="h-12 w-12 sm:h-14 sm:w-14" />
            </div>
          </div>

          <div className="mb-2 flex justify-center">
            <span className="rounded-full border border-[#2D7D7A]/15 bg-[#2D7D7A]/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2D7D7A]">
              Welcome back
            </span>
          </div>

          <h2 className="text-balance text-center text-[25px] font-bold leading-tight tracking-[-0.04em] sm:text-[30px]" style={{ color: T.headingDark }}>
            Sign in to your account
          </h2>

          <div className="flex flex-col gap-4 sm:gap-5">
            <div>
              <FieldLabel>
                Email address <span style={{ color: "#DC2626" }}>*</span>
              </FieldLabel>
              <input
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onFocus={() => setFocused("email")}
                onBlur={() => {
                  setFocused(null)
                  setTouched((t) => ({ ...t, email: true }))
                }}
                style={inputStyle("email", !!emailError)}
              />
              {showErr("email", emailError) && (
                <p className="text-xs mt-1 px-1" style={{ color: "#DC2626" }}>
                  {emailError}
                </p>
              )}
            </div>

            <div>
              <FieldLabel>
                Password <span style={{ color: "#DC2626" }}>*</span>
              </FieldLabel>
              <div className="relative">
                <input
                  type={passwordVisible ? "text" : "password"}
                  placeholder="Your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setFocused("password")}
                  onBlur={() => {
                    setFocused(null)
                    setTouched((t) => ({ ...t, password: true }))
                  }}
                  style={{ ...inputStyle("password", !!passwordError), paddingRight: 56 }}
                />
                <button
                  type="button"
                  aria-label="Show password for two seconds"
                  onClick={previewPassword}
                  className="absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-lg text-[#4A6B6F] hover:text-[#147b86] focus-visible:outline-2 focus-visible:outline-[#147b86]"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
              {showErr("password", passwordError) && (
                <p className="text-xs mt-1 px-1" style={{ color: "#DC2626" }}>
                  {passwordError}
                </p>
              )}
              <div className="mt-2 text-right">
                <button
                  type="button"
                  onClick={() => setForgot(true)}
                  disabled={isSubmitting}
                  className="text-xs font-bold text-[#147b86] underline hover:text-[#106b73]"
                >
                  Forgot password?
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={onBack}
              disabled={isSubmitting}
              className="flex-1 rounded-xl border-2 border-[#147b86] px-4 py-3 text-sm font-bold text-[#147b86] hover:bg-[#eefafa] disabled:opacity-60"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || (nextAllowedLoginAt > Date.now())}
              className="flex-1 rounded-xl bg-[#147b86] px-4 py-3 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? "Signing in..."
                : nextAllowedLoginAt > Date.now()
                  ? `Try again in ${Math.max(1, Math.ceil(cooldownMs / 1000))}s`
                  : "Sign in"}
            </button>
          </div>

          {authError && (
            <p className="mt-3 text-center text-sm" style={{ color: "#DC2626" }}>
              {authError}
            </p>
          )}
        </div>
      </div>
    </AppShell>
  )
}

// ── Dashboard screen ───────────────────────────────────────────────────────

function LogoMark() {
  return <LogoIcon className="h-8 w-8" />
}

function RouteLoading() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center" style={{ background: APP_BACKGROUND }}>
      <div role="status" aria-label="Loading" className="text-[#167b83]">
        <LogoIcon className="h-14 w-14 animate-spin" />
      </div>
      {slow && (
        <div role="alert" className="max-w-xs">
          <p className="text-sm font-semibold text-[#183d4d]">This is taking longer than usual.</p>
          <p className="mt-1 text-xs text-[#4A6B6F]">Check your connection, or try again.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-3 h-10 rounded-[9px] bg-[#147b86] px-5 text-[13px] font-bold text-white hover:bg-[#106b73]">
            Reload
          </button>
        </div>
      )}
    </div>
  )
}

function DashboardNavIcon({ item }: { item: string }) {
  const iconPaths = {
    Home: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v11h14V9M9 20v-7h6v7" />
      </>
    ),
    Profile: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M5 21v-1a7 7 0 0 1 14 0v1" />
      </>
    ),
    "My Questionnaire": (
      <>
        <path d="M8 4H6a2 2 0 0 0-2 2v14h16V6a2 2 0 0 0-2-2h-2" />
        <rect x="8" y="2" width="8" height="4" rx="1" />
        <path d="M8 11h8M8 15h8" />
      </>
    ),
    Recommendations: (
      <>
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
        <path d="m12 8 1 2.5 2.5 1-2.5 1L12 15l-1-2.5-2.5-1 2.5-1L12 8Z" />
      </>
    ),
    Dates: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18M8 14h3" />
      </>
    ),
    "Contact Us": (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
        <path d="M8 12h.01M12 12h.01M16 12h.01" />
      </>
    ),
    Location: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    "Report User": (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="M12 8v5M12 16h.01" />
      </>
    ),
    "Refer a friend": (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" />
      </>
    ),
    Rewards: (
      <>
        <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4" />
      </>
    ),
    "Book a 1-2-1 session": (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18M12 13v3l2 1" />
      </>
    ),
    Convein: (
      <>
        <circle cx="12" cy="8" r="3" />
        <circle cx="5" cy="17" r="2" />
        <circle cx="19" cy="17" r="2" />
        <path d="M9.5 10 6.5 15M14.5 10l3 5M7 17h10" />
      </>
    ),
    "Sign Out": (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
      </>
    ),
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {iconPaths[item as keyof typeof iconPaths]}
    </svg>
  )
}

function formatLastActivity(iso: string | null) {
  if (!iso) return null
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return null
  const mins = Math.floor((Date.now() - then) / 60000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`
  return new Date(iso).toLocaleDateString()
}

type RecommendationRecord = {
  candidate_user_id: string
  first_name: string | null
  surname: string | null
  gender: string | null
  age: number | null
  profile_photo_url: string | null
  location_state: string | null
  location_lga: string | null
  origin_state: string | null
  origin_lga: string | null
  religion: string | null
  partner_religion_preference: string | null
  preferred_partner_religion: string | null
  preferred_partner_age_range: string | null
  additional_answers: Record<string, string | string[]> | null
  user_fit_score: number
  candidate_fit_score: number
  status: "new" | "invited" | "accepted"
  sandbox_verified: boolean
}

async function loadMyRecommendations(): Promise<RecommendationRecord[]> {
  const [recommendations, verified] = await Promise.all([
    supabase.rpc("get_my_ideal_recommendations"),
    supabase.rpc("get_my_sandbox_verified_recommendations"),
  ])
  if (recommendations.error) throw recommendations.error
  if (verified.error) throw verified.error
  const verifiedIds = new Set((verified.data ?? []).map((row: { candidate_user_id: string }) => row.candidate_user_id))
  return (recommendations.data ?? []).map((row: RecommendationRecord) => ({
    ...row,
    sandbox_verified: verifiedIds.has(row.candidate_user_id),
  }))
}

function SandboxVerifiedBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-[#e8f3f4] px-2 py-1 text-xs font-bold text-[#147b86]"
      title="Sandbox test verification only; not proof of identity"
    >
      <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path fillRule="evenodd" d="M10 1.5 12.2 3l2.7.1.9 2.5L18 7.3l-.7 2.6.7 2.7-2.2 1.7-.9 2.5-2.7.1L10 18.5l-2.2-1.6-2.7-.1-.9-2.5L2 12.6l.7-2.7L2 7.3l2.2-1.7.9-2.5L7.8 3 10 1.5Zm3.2 6.7a.75.75 0 0 0-1.1-1L9 10.6 7.9 9.5a.75.75 0 0 0-1.1 1.1l1.7 1.6a.75.75 0 0 0 1.1 0l3.6-4Z" clipRule="evenodd" />
      </svg>
      Test verified
      <span className="sr-only"> (sandbox only; not proof of identity)</span>
    </span>
  )
}

async function runRecommendationAction(
  action: "invite" | "not_interested" | "accept" | "decline",
  candidateUserId: string,
) {
  const { data, error } = await supabase.functions.invoke("recommendation-action", {
    body: { action, candidateUserId },
  })
  if (error) throw error
  if (data?.error) {
    const failure = new Error(data.error)
    failure.name = data.actionCompleted ? "CompletedActionNotificationError" : "RecommendationActionError"
    throw failure
  }
  return data
}

function MatchingStatusControl() {
  const [inRelationship, setInRelationship] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    supabase.rpc("get_my_matching_status").then(({ data, error }) => {
      if (!active) return
      if (error) {
        console.error("Matching status load failed:", error)
        setError("Could not load your matching status.")
      } else {
        setInRelationship(data)
      }
    })
    return () => { active = false }
  }, [])

  const updateStatus = async (next: boolean) => {
    setBusy(true)
    setError("")
    const { error } = await supabase.rpc("set_my_matching_status", {
      p_in_relationship: next,
    })
    if (error) {
      console.error("Matching status update failed:", error)
      setError("Could not update your matching status. Please try again.")
    } else {
      setInRelationship(next)
    }
    setBusy(false)
  }

  return (
    <section className="mb-5 rounded-[18px] border border-[#d9e3e7] bg-white p-5">
      <h2 className="font-bold text-[#183d4d]">Matching status</h2>
      {inRelationship !== null && (
        <>
          <p className="mt-2 text-sm text-[#4A6B6F]">
            {inRelationship
              ? "You are in a relationship and excluded from new matching."
              : "You are available for matching unless you have an upcoming confirmed date."}
          </p>
          <button type="button" disabled={busy} onClick={() => updateStatus(!inRelationship)}
            className="mt-3 rounded-xl border border-[#147b86] px-4 py-2 text-sm font-bold text-[#147b86] disabled:opacity-50">
            {inRelationship ? "Relationship ended — resume matching" : "I'm in a relationship — pause matching"}
          </button>
        </>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-[#b42318]">{error}</p>}
    </section>
  )
}

type MatchingAuditRow = {
  run_date: string
  male_user_id: string
  female_user_id: string
  male_first_name: string | null
  female_first_name: string | null
  male_fit_score: number
  female_fit_score: number
  male_score_breakdown: Record<string, number>
  female_score_breakdown: Record<string, number>
  passed_preferences: boolean
  passed_threshold: boolean
}

function MatchingAuditPage({ onBack }: { onBack: () => void }) {
  const [rows, setRows] = useState<MatchingAuditRow[]>([])
  const [runs, setRuns] = useState<{ run_date: string; scored_pairs: number; passed_pairs: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  useEffect(() => {
    let active = true
    Promise.all([
      supabase.rpc("get_matching_audit"),
      supabase.rpc("get_matching_audit_runs"),
    ]).then(([audit, summaries]) => {
      if (!active) return
      if (audit.error || summaries.error) {
        console.error("Matching audit load failed:", audit.error || summaries.error)
        setError("Could not load the matching audit. Staff access is required.")
      } else {
        setRows(audit.data ?? [])
        setRuns(summaries.data ?? [])
      }
      setLoading(false)
    })
    return () => { active = false }
  }, [])
  return (
    <div className="mx-auto w-full max-w-[900px]">
      <button type="button" onClick={onBack} className="mb-5 text-sm font-bold text-[#147b86] hover:underline">Back</button>
      <h1 className="text-2xl font-bold text-[#183d4d]">Matching audit</h1>
      <p className="mt-2 text-sm text-[#4A6B6F]">Results are available here for 48 hours after the weekly run.</p>
      {loading && <p className="mt-4 text-sm">Loading audit results…</p>}
      {error && <p role="alert" className="mt-4 text-sm text-[#b42318]">{error}</p>}
      {!loading && !error && runs.length === 0 && <p className="mt-4 text-sm">No audit results are currently available.</p>}
      {runs.map((run) => (
        <p key={run.run_date} className="mt-4 rounded-xl border border-[#d9e3e7] bg-white p-4 text-sm text-[#315b68]">
          {run.run_date}: {run.scored_pairs} pairs scored; {run.passed_pairs} eligible for recommendation.
        </p>
      ))}
      <div className="mt-4 space-y-3">
        {rows.map((row) => (
          <section key={`${row.run_date}-${row.male_user_id}-${row.female_user_id}`} className="rounded-xl border border-[#d9e3e7] bg-white p-5 text-sm text-[#315b68]">
            <h2 className="font-bold text-[#183d4d]">{row.male_first_name || row.male_user_id} / {row.female_first_name || row.female_user_id} — {row.run_date}</h2>
            <p className="mt-2">Stage 1: male score {row.male_fit_score}%, female score {row.female_fit_score}%.</p>
            <p className="mt-1">Fit score threshold at the time of this run: {row.passed_threshold ? "passed" : "not passed"}.</p>
            <details className="mt-2">
              <summary className="cursor-pointer">Score breakdowns and user IDs</summary>
              <p className="mt-2 break-all">Male: {row.male_user_id}</p>
              <pre className="overflow-auto text-xs">{JSON.stringify(row.male_score_breakdown, null, 2)}</pre>
              <p className="mt-2 break-all">Female: {row.female_user_id}</p>
              <pre className="overflow-auto text-xs">{JSON.stringify(row.female_score_breakdown, null, 2)}</pre>
            </details>
          </section>
        ))}
      </div>
    </div>
  )
}

function DashboardScreen({
  onOpenHome,
  onOpenProfile,
  onOpenReferral,
  onOpenRewards,
  onOpenQuestionnaire,
  onOpenRecommendations,
  onOpenDates,
  onOpenLocation,
  onOpenReport,
  onOpenMatchingAudit,
  onOpenSelfie,
  onSignOut,
  navOpen,
  onNavOpenChange,
  pageContent,
  activePage = "Home",
}: {
  onOpenHome?: () => void
  onOpenProfile?: () => void
  onOpenReferral?: () => void
  onOpenRewards?: () => void
  onOpenQuestionnaire?: () => void
  onOpenRecommendations?: () => void
  onOpenDates?: () => void
  onOpenLocation?: () => void
  onOpenReport?: () => void
  onOpenMatchingAudit?: () => void
  onOpenSelfie?: () => void
  onSignOut: () => void
  navOpen?: boolean
  onNavOpenChange?: React.Dispatch<React.SetStateAction<boolean>>
  pageContent?: React.ReactNode
  activePage?: string
}) {
  const {
  firstName,
  authUserId,
  gender,
  selectedPlan,
  questionnaireComplete,
  profilePhoto,
  questionnaireCurrentQuestion,
  lastSavedAt,
} = useProgress()
const [recommendationCount, setRecommendationCount] = useState(0)
const recommendationCountRef = useRef(0)
const [recommendationLoadError, setRecommendationLoadError] = useState("")
const [recommendationPromptDismissed, setRecommendationPromptDismissed] = useState(false)
const [isMatchingStaff, setIsMatchingStaff] = useState(false)
const [sandboxVerified, setSandboxVerified] = useState(false)
const [verificationStatusError, setVerificationStatusError] = useState("")
const [pendingDateBookings, setPendingDateBookings] = useState<DateBookingRecord[]>([])
const [confirmedDateBookings, setConfirmedDateBookings] = useState<DateBookingRecord[]>([])
const [dateNotificationError, setDateNotificationError] = useState("")
const showDateNotifications =
  !!authUserId && !pageContent && !!onOpenDates

useEffect(() => {
  setSandboxVerified(false)
  setVerificationStatusError("")
  if (!authUserId) return
  let active = true
  const refresh = async () => {
    const { data, error } = await supabase.from("sandbox_identity_verifications")
      .select("user_id").eq("user_id", authUserId).maybeSingle()
    if (!active) return
    if (error) {
      console.error("Identity badge status load failed:", error)
      setSandboxVerified(false)
      setVerificationStatusError("Could not check your identity verification status.")
    } else {
      setSandboxVerified(!!data)
      setVerificationStatusError("")
    }
  }
  void refresh()
  window.addEventListener("focus", refresh)
  return () => {
    active = false
    window.removeEventListener("focus", refresh)
  }
}, [authUserId])

useEffect(() => {
  setPendingDateBookings([])
  setConfirmedDateBookings([])
  setDateNotificationError("")
  if (!showDateNotifications) return

  let active = true
  let loading = false
  const refresh = async () => {
    if (loading) return
    loading = true
    try {
      const bookings = await loadMyDateBookings()
      if (active) {
        setPendingDateBookings(bookings.filter((booking) => booking.status === "pending" && booking.my_role === "male"))
        setConfirmedDateBookings(bookings.filter((booking) => booking.status === "confirmed" && booking.confirmed_date))
        setDateNotificationError("")
      }
    } catch (error) {
      console.error("Date notification load failed:", error)
      if (active) setDateNotificationError("Could not check for soft-date requests. Please try again.")
    } finally {
      loading = false
    }
  }
  const refreshWhenVisible = () => {
    if (document.visibilityState === "visible") void refresh()
  }

  void refresh()
  const interval = window.setInterval(refreshWhenVisible, 30000)
  window.addEventListener("focus", refreshWhenVisible)
  window.addEventListener("online", refreshWhenVisible)
  document.addEventListener("visibilitychange", refreshWhenVisible)
  return () => {
    active = false
    window.clearInterval(interval)
    window.removeEventListener("focus", refreshWhenVisible)
    window.removeEventListener("online", refreshWhenVisible)
    document.removeEventListener("visibilitychange", refreshWhenVisible)
  }
}, [authUserId, showDateNotifications])

useEffect(() => {
  if (!authUserId) return
  let active = true
  supabase.rpc("is_matching_staff").then(({ data, error }) => {
    if (!active) return
    if (error) console.error("Staff access check failed:", error)
    else setIsMatchingStaff(data === true)
  })
  return () => { active = false }
}, [authUserId])

useEffect(() => {
  if (!authUserId || !questionnaireComplete) return
  let active = true
  let loading = false
  recommendationCountRef.current = 0
  const refresh = async () => {
    if (loading) return
    loading = true
    const { data, error } = await supabase.rpc("get_my_recommendation_count")
    loading = false
    if (!active) return
    if (error) {
      console.error("Recommendation prompt load failed:", error)
      setRecommendationLoadError("Recommendations are temporarily unavailable.")
      return
    }
    const count = Number(data)
    if (count > recommendationCountRef.current) setRecommendationPromptDismissed(false)
    recommendationCountRef.current = count
    setRecommendationCount(count)
    setRecommendationLoadError("")
  }
  const refreshWhenVisible = () => {
    if (document.visibilityState === "visible") void refresh()
  }
  void refresh()
  const interval = window.setInterval(refreshWhenVisible, 30000)
  window.addEventListener("focus", refreshWhenVisible)
  window.addEventListener("online", refreshWhenVisible)
  document.addEventListener("visibilitychange", refreshWhenVisible)
  return () => {
    active = false
    window.clearInterval(interval)
    window.removeEventListener("focus", refreshWhenVisible)
    window.removeEventListener("online", refreshWhenVisible)
    document.removeEventListener("visibilitychange", refreshWhenVisible)
  }
}, [authUserId, questionnaireComplete])

const showResume =
  !questionnaireComplete &&
  typeof questionnaireCurrentQuestion === "number" &&
  questionnaireCurrentQuestion > 0 &&
  !!onOpenQuestionnaire
const lastActivity = formatLastActivity(lastSavedAt)
const onboardingSteps = [
  {
    done: questionnaireComplete,
    title: showResume ? "Pick up where you left off" : "Complete your questionnaire",
    text: showResume
      ? `You stopped at question ${questionnaireCurrentQuestion}${lastActivity ? ` · Last activity ${lastActivity}` : ""}.`
      : "Answer a few questions so we can find your matches. It takes about 10 minutes.",
    cta: showResume ? "Resume" : "Start questionnaire",
    action: onOpenQuestionnaire,
  },
  {
    done: !!profilePhoto,
    title: "Add a profile photo",
    text: "Add a selfie to your profile.",
    cta: "Upload selfie",
    action: onOpenSelfie,
  },
  {
    done: sandboxVerified,
    title: "Verify your identity",
    text: "Verification is completed from your recommendations.",
    cta: "Go to recommendations",
    action: questionnaireComplete ? onOpenRecommendations : undefined,
  },
]
const completedSteps = onboardingSteps.filter((s) => s.done).length
const nextStep = onboardingSteps.find((s) => !s.done)
  const [localNavOpen, setLocalNavOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 768,
  )
  const isNavOpen = navOpen ?? localNavOpen
  const setIsNavOpen = onNavOpenChange ?? setLocalNavOpen
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const profileMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!isNavOpen) return
    const collapseNav = () => setIsNavOpen(false)
    window.addEventListener("scroll", collapseNav, { passive: true })
    return () => window.removeEventListener("scroll", collapseNav)
  }, [isNavOpen, setIsNavOpen])

  useEffect(() => {
    function handleDocClick(e: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false)
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setProfileMenuOpen(false)
    }
    document.addEventListener("click", handleDocClick)
    document.addEventListener("keydown", handleKey)
    return () => {
      document.removeEventListener("click", handleDocClick)
      document.removeEventListener("keydown", handleKey)
    }
  }, [])

  const navItems = [
    "Home",
    "Profile",
    "My Questionnaire",
    "Recommendations",
    "Dates",
    ...(isMatchingStaff ? ["Matching Audit"] : []),
    "Contact Us",
    "Location",
    "Report User",
    "Refer a friend",
    "Rewards",
    "Book a 1-2-1 session",
    "Convein",
    "Sign Out",
  ]

  return (
    <div
      className="min-h-dvh sm:p-3 md:p-[11px]"
      style={{ background: APP_BACKGROUND }}
    >
      <div className="relative mx-auto flex min-h-dvh max-w-[1420px] overflow-clip shadow-[0_12px_26px_rgba(40,61,66,0.1)] sm:min-h-[calc(100vh-24px)] sm:rounded-[18px] sm:border sm:border-[#d4dfe2] md:min-h-[calc(100vh-22px)]">
        {isNavOpen && (
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setIsNavOpen(false)}
            className="fixed inset-0 z-30 bg-[#173744]/35 md:hidden"
          />
        )}

        <aside
          id="dashboard-navigation"
          className={[
            "fixed inset-y-0 left-0 z-40 w-[min(82vw,280px)] shrink-0 overflow-y-auto overscroll-contain rounded-r-[22px] border-r border-[#d7e1e4] bg-[#f7fafa] px-3 py-4 shadow-xl transition-all duration-200 md:relative md:z-auto md:translate-x-0 md:overflow-visible md:overscroll-auto md:rounded-none md:shadow-none",
            isNavOpen
              ? "translate-x-0 md:w-[256px]"
              : "-translate-x-full border-r-0 px-0 py-0 md:hidden",
          ].join(" ")}
        >
          {isNavOpen && (
            <div className="flex justify-end md:hidden">
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setIsNavOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#147b86] hover:bg-[#edf5f6]"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          )}

          <nav className="mt-2 space-y-1.5">
            {navItems.map((item) => {
              const isAvailableBeforeQuestionnaire = [
                "Home",
                "Profile",
                "My Questionnaire",
                "Refer a friend",
                "Rewards",
                "Matching Audit",
                "Report User",
                "Sign Out",
              ].includes(item)
              const isLocked =
                !questionnaireComplete && !isAvailableBeforeQuestionnaire

              return (
                <button
                  key={item}
                  type="button"
                  aria-label={`${isLocked ? "Locked " : ""}${item}`}
                  aria-current={!isLocked && item === activePage ? "page" : undefined}
                  title={isNavOpen ? undefined : `${isLocked ? "Locked " : ""}${item}`}
                  onClick={() => {
                    if (isLocked) return
                    setIsNavOpen(false)
                    if (item === "Home" && onOpenHome) {
                      onOpenHome()
                      return
                    }
                    if (item === "Profile" && onOpenProfile) {
                      onOpenProfile()
                      return
                    }
                    if (item === "Refer a friend" && onOpenReferral) {
                      onOpenReferral()
                      return
                    }
                    if (item === "Rewards" && onOpenRewards) {
                      onOpenRewards()
                      return
                    }
                    if (item === "My Questionnaire" && onOpenQuestionnaire) {
                      onOpenQuestionnaire()
                      return
                    }
                    if (item === "Recommendations" && onOpenRecommendations) {
                      onOpenRecommendations()
                      return
                    }
                    if (item === "Dates" && onOpenDates) {
                      onOpenDates()
                      return
                    }
                    if (item === "Location" && onOpenLocation) {
                      onOpenLocation()
                      return
                    }
                    if (item === "Report User" && onOpenReport) {
                      onOpenReport()
                      return
                    }
                    if (item === "Matching Audit" && onOpenMatchingAudit) {
                      onOpenMatchingAudit()
                      return
                    }
                    if (item === "Sign Out") {
                      onSignOut()
                      return
                    }
                  }}
                  disabled={isLocked}
                  className={[
                    "relative flex min-h-10 w-full items-center rounded-[8px] text-[13px] font-medium transition-colors",
                    isNavOpen ? "justify-start gap-2 px-3 text-left" : "justify-center px-0",
                    isLocked
                      ? 'cursor-not-allowed text-[#9aa9ad] opacity-60'
                      : 'text-[#21495a] hover:bg-[#edf5f6]',
                    !isLocked && item === activePage
                      ? 'bg-[#e8f3f5] font-bold text-[#147b86]'
                      : '',
                  ].join(' ')}
                >
                  <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                    <DashboardNavIcon item={item} />
                  </span>
                  {isNavOpen && <span className="min-w-0 flex-1 whitespace-nowrap">{item}</span>}
                </button>
              )
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col bg-[#f1f6f7]">
          <header className="dashboard-header sticky top-0 z-20 flex items-center justify-between min-h-[60px] border-b border-[#d7e1e4] bg-white px-3 pt-[env(safe-area-inset-top)] sm:px-6 sm:pt-0 md:px-7">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label={isNavOpen ? "Collapse navigation menu" : "Open navigation menu"}
                aria-expanded={isNavOpen}
                aria-controls="dashboard-navigation"
                onClick={() => setIsNavOpen((open) => !open)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#147b86] transition-colors hover:bg-[#eefafa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#147b86]"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  {isNavOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
                </svg>
              </button>

              <button
                type="button"
                aria-label="Courtium home"
                onClick={() => onOpenHome?.()}
                className="flex items-center gap-2 text-[#167b83]"
              >
                <LogoMark />
                <LogoLabel className="h-auto w-[96px] sm:w-[116px]" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <ThemeToggle />
              <nav className="hidden md:flex items-center gap-5 text-[11px] font-bold text-[#183d4d]">
                <a className="hidden lg:inline" href="#contact">Contact us</a>
                <button type="button" className="hidden lg:inline" onClick={onOpenReport}>Report user</button>
                <button type="button" onClick={onSignOut} className="text-inherit hidden lg:inline">Sign Out</button>
              </nav>

              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((s) => !s)}
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  className="flex items-center gap-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#147b86] p-1"
                >
                  {profilePhoto ? (
                    <img
                      src={profilePhoto}
                      alt="Profile"
                      className="h-10 w-10 rounded-full object-cover ring-2 ring-[#dbecec]"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-full bg-[#e8f3f5] flex items-center justify-center text-[#147b86] font-bold">
                      {firstName ? firstName.charAt(0).toUpperCase() : "C"}
                    </div>
                  )}
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Profile menu"
                    className="absolute right-0 mt-2 w-48 rounded-md bg-white border shadow-lg ring-1 ring-black/5 z-50"
                  >
                    <div className="py-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setProfileMenuOpen(false); onOpenProfile?.() }}
                        className="w-full text-left px-4 py-2 text-sm text-[#1c4050] hover:bg-[#f1f6f7]"
                      >
                        Profile
                      </button>
                      {onOpenSelfie && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => { setProfileMenuOpen(false); onOpenSelfie() }}
                          className="w-full text-left px-4 py-2 text-sm text-[#1c4050] hover:bg-[#f1f6f7]"
                        >
                          {profilePhoto ? "Change selfie" : "Upload selfie"}
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setProfileMenuOpen(false); if (onOpenQuestionnaire) onOpenQuestionnaire() }}
                        className="w-full text-left px-4 py-2 text-sm text-[#1c4050] hover:bg-[#f1f6f7]"
                      >
                        My Questionnaire
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setProfileMenuOpen(false); onSignOut() }}
                        className="w-full text-left px-4 py-2 text-sm text-[#1c4050] hover:bg-[#f1f6f7]"
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main onScroll={(event) => { if (event.target === event.currentTarget && isNavOpen) setIsNavOpen(false) }} className="flex-1 overflow-auto px-4 py-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-8 sm:pb-24 md:px-9 md:pb-8">
            {pageContent ?? <div className="mx-auto w-full max-w-[900px]">
              <div className="mb-5">
                <h1 className="text-[24px] font-bold tracking-[-0.04em] text-[#183d4d] sm:text-[27px]">
                  {firstName ? `Welcome ${firstName}` : "Welcome"}
                </h1>
                <p className="mt-1 text-[13px] leading-5 text-[#7892a0]">
                  Complete your onboarding steps to unlock your full dashboard experience.
                </p>
                {sandboxVerified && <div className="mt-2"><SandboxVerifiedBadge /></div>}
                {verificationStatusError && <p role="alert" className="mt-2 text-sm text-red-700">{verificationStatusError}</p>}
              </div>
              <section aria-labelledby="next-step-heading" className="mb-5 rounded-[18px] border border-[#70b3b7] bg-[#f0fbfa] p-5 shadow-sm sm:px-6">
                <div className="flex items-center justify-between gap-3 text-[12px] font-bold text-[#315b68]">
                  <span>{completedSteps} of {onboardingSteps.length} steps complete</span>
                  <span className="uppercase tracking-wide text-[#147b86]">{nextStep ? "Next step" : "All set"}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#d9e3e7]" role="progressbar" aria-valuemin={0} aria-valuemax={onboardingSteps.length} aria-valuenow={completedSteps} aria-label="Onboarding progress">
                  <div className="h-full rounded-full bg-[#147b86]" style={{ width: `${(completedSteps / onboardingSteps.length) * 100}%` }} />
                </div>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 id="next-step-heading" className="text-[16px] font-bold text-[#1c4050]">{nextStep ? nextStep.title : "Onboarding complete"}</h2>
                    <p className="mt-1 text-[13px] leading-5 text-[#4A6B6F]">{nextStep ? nextStep.text : "You're ready for matches and dates."}</p>
                  </div>
                  {nextStep?.action && (
                    <button type="button" onClick={nextStep.action} className="h-10 shrink-0 rounded-[9px] bg-[#147b86] px-5 text-[13px] font-bold text-white hover:bg-[#106b73]">
                      {nextStep.cta}
                    </button>
                  )}
                </div>
              </section>
              <div aria-live="polite">
                {pendingDateBookings.length > 0 && (
                  <section className="mb-5 flex flex-col gap-4 rounded-[18px] border border-[#70b3b7] bg-[#e8f8f6] p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="text-base font-bold text-[#183d4d]">Soft date awaiting your confirmation</h2>
                      <ul className="mt-2 space-y-1 text-sm text-[#315b68]">
                        {pendingDateBookings.map((booking) => (
                          <li key={booking.id}>{booking.other_first_name || "Your match"} has sent you a soft-date request.</li>
                        ))}
                      </ul>
                    </div>
                    <button type="button" onClick={onOpenDates} className="h-10 shrink-0 rounded-xl bg-[#147b86] px-5 text-sm font-bold text-white hover:bg-[#106b73]">
                      Confirm soft date
                    </button>
                  </section>
                )}
              </div>
              {dateNotificationError && (
                <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {dateNotificationError} <button type="button" onClick={onOpenDates} className="font-bold underline">Open Dates</button>
                </p>
              )}
              {confirmedDateBookings.map((booking) => (
                <SoftDateGuidance key={booking.id} booking={booking} onOpenReport={onOpenReport} />
              ))}
              {questionnaireComplete && <DatePushSettings />}
              <MatchingStatusControl />
              {recommendationLoadError && (
                <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {recommendationLoadError}
                </p>
              )}
              {recommendationCount > 0 && !recommendationPromptDismissed && (
                <section className="mt-4 flex flex-col gap-3 rounded-[15px] border border-[#70b3b7] bg-[#f0fbfa] p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div>
                    <h2 className="text-[15px] font-bold text-[#1c4050] sm:text-[16px]">
                      You have a partner recommendation(s)
                    </h2>
                    <p className="mt-1 text-[12px] leading-5 text-[#4A6B6F]">
                      {recommendationCount} waiting for your response.
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={onOpenRecommendations}
                      className="h-10 rounded-[9px] bg-[#147b86] px-5 text-[13px] font-bold text-white hover:bg-[#106b73]"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecommendationPromptDismissed(true)}
                      className="h-10 rounded-[9px] border border-[#147b86] px-5 text-[13px] font-bold text-[#147b86] hover:bg-white"
                    >
                      Cancel
                    </button>
                  </div>
                </section>
              )}
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <section className="min-h-[132px] rounded-[15px] border border-[#d9e3e7] bg-white p-5 sm:min-h-[168px] sm:px-6 sm:py-5">
                  <h2 className="text-[15px] font-bold text-[#1c4050] sm:text-[16px]">Your membership</h2>
                  <dl className="mt-3 space-y-2 text-[12px] leading-5">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-[#315b68]">Status:</dt>
                      <dd className="text-[#7892a0]">Not matched yet</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-[#315b68]">Plan:</dt>
                      <dd className="text-[#7892a0]">
                        {selectedPlan?.name ?? "No plan selected"}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
              {/* SNIPPET FOR This will take about 10 minutes to complete */}
            </div>}
          </main>
        </div>
      </div>
    </div>
  )
}

// ── Additional questionnaire questions ───────────────────────────────────

const ADDITIONAL_QUESTIONNAIRE_QUESTIONS = [
  {
    id: "childrenCount",
    text: "How many Child(ren) do you have?",
    options: ["0", "1", "2", "3+"],
  },
  {
    id: "partnerChildren",
    text: "Can you be with a partner who already has children?",
    options: ["Yes", "No", "Depending on how many"],
  },
  {
    id: "partnerChildrenMaximum",
    text: "What is the maximum number of children you can deal with if your prospective partner already has a kid(s)?",
    options: ["1", "2", "3+"],
    showWhen: {
      questionId: "partnerChildren",
      values: ["Yes", "Depending on how many"],
    },
  },
  {
    id: "moreChildren",
    text: "Are you looking to ever have (more) kids?",
    options: ["Yes", "No"],
  },
  {
    id: "bodySizeNeckToWaist",
    text: "Which of the options below closely matches your body size from neck to waist?",
    options: ["Small", "Medium", "Large", "XL", "XXL+"],
  },
  {
    id: "bodySizeWaistToAnkle",
    text: "Which of the options below closely matches your body size from waist to Ankle?",
    options: ["Small", "Medium", "Large", "XL", "XXL+"],
  },
  {
    id: "bodyTypePreference",
    text: "Do you have a strong preference for a partner's body type?",
    options: ["Yes", "No", "I’m Indifferent"],
  },
  {
    id: "preferredBodySizeNeckToWaist",
    text: "What is the strong preference you are looking for? — Body size from neck to waist",
    options: ["Small", "Medium", "Large", "XL", "XXL+"],
    showWhen: { questionId: "bodyTypePreference", values: ["Yes"] },
  },
  {
    id: "preferredBodySizeWaistToAnkle",
    text: "What is the strong preference you are looking for? — Body size from waist to ankle",
    options: ["Small", "Medium", "Large", "XL", "XXL+"],
    showWhen: { questionId: "bodyTypePreference", values: ["Yes"] },
  },
  {
    id: "height",
    text: "Which of the option ranges below closely matches your height?",
    options: ["Below 150cm", "150cm - 159cm", "161 cm - 170cm", "170cm+"],
  },
  {
    id: "heightPreference",
    text: "Do you have a strong preference for a partner's height?",
    options: ["Yes", "No", "I’m Indifferent"],
  },
  {
    id: "preferredPartnerHeight",
    text: "What is the strong preference you are looking for? — Desired Partner’s Height",
    options: ["Below 150cm", "150cm - 159cm", "161 cm - 170cm", "170cm+"],
    showWhen: { questionId: "heightPreference", values: ["Yes"] },
  },
  {
    id: "relationshipCommunication",
    text: "What kind of partner are you in a relationship?",
    options: [
      "I prefer to talk to my partner all the time and share my whole day with them in real-time.",
      "I prefer to hear from my partner at least daily, and talk about the whole day at some point.",
      "I prefer to hear from my partner days apart and catch up then.",
    ],
  },
  {
    id: "conflictResolution",
    text: "In the event of conflict, how do you prefer to handle the situation?",
    options: [
      "Address it immediately",
      "Need some hours to think",
      "Need days to think",
      "Avoid it until it blows over",
    ],
  },
  {
    id: "partnerAnger",
    text: "How do you react when your partner gets angry at you?",
    options: [
      "I give it back hot",
      "I try to calm my partner down to address the issue",
      "I walk away",
    ],
  },
  {
    id: "showLove",
    text: "How do you show love to your partner?",
    options: [
      "Words of Affection",
      "Shower them with compliments",
      "Buy them gifts",
      "Acts of service",
      "Take them out",
      "I do nothing, I expect them to know I love them",
    ],
    multiple: true,
  },
  {
    id: "emotionalAvailability",
    text: "Think about your current job or engagements; Do you think you are emotionally available to be involved in a relationship?",
    options: ["Yes", "No", "I can try to"],
  },
  {
    id: "manFinancialResponsibility",
    text: "In a relationship/marriage, I believe a man should be:",
    options: [
      "A provider and fully financially responsible for their partner",
      "Partly responsible financially (50/50) for their partner",
      "Responsible for only himself",
    ],
  },
  {
    id: "financialResponsibilityPreference",
    text: "What’s your take on 50/50 financial responsibility in a relationship?",
    options: [
      "That’s my ideal relationship",
      "I can’t deal with that",
      "I am indifferent",
    ],
  },
  {
    id: "splitBills",
    text: "Are you happy to split bills with your partner on dates etc. before and into the relationship?",
    options: ["Yes", "No", "Maybe Sometimes"],
  },
]

// ── Questionnaire summary modal & lock flow ──────────────────────────────

function LockedModal({ until, onOk }: { until: string | null; onOk: () => void }) {
  if (!until) return null
  const formatted = new Date(until).toLocaleDateString()
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
      <div className="relative flex w-full max-w-sm flex-col items-center gap-5 overflow-hidden rounded-[24px] border border-[#B8860B]/20 p-6 text-center shadow-[0_24px_70px_rgba(70,56,20,0.2)] sm:gap-6 sm:p-8" style={{ background: NOTICE_DIALOG_BACKGROUND }}>
        <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0 text-[#B8860B]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M24 4 8 11v11c0 10 6.6 17.6 16 22 9.4-4.4 16-12 16-22V11L24 4Z" />
          <path d="M24 15v10" />
          <circle cx="24" cy="32" r="1.4" fill="currentColor" stroke="none" />
        </svg>

        <h3 className="text-[17px] font-bold text-[#183d4d]">Your responses are locked</h3>
        <p className="text-sm text-[#4A6B6F]">Your questionnaire was saved and locked until {formatted}. You can access your dashboard.</p>

        <button
          onClick={onOk}
          className="mt-3 w-full rounded-xl py-3 text-sm font-semibold text-white"
          style={{ backgroundColor: T.teal }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = T.tealDark)}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = T.teal)}
        >
          Okay
        </button>
      </div>
    </div>
  )
}

function SummaryModal({
  visible,
  onClose,
  onFinalize,
}: {
  visible: boolean
  onClose: () => void
  onFinalize: () => void
}) {
  const {
    questionnaireLocation,
    questionnaireOrigin,
    questionnaireReligion,
    partnerReligionPreference,
    preferredPartnerReligion,
    preferredPartnerAgeRange,
    questionnaireAdditionalAnswers,
    questionnaireComplete,
    lockedUntil,
    setLockedUntil,
    setQuestionnaireComplete,
    saveProgress,
  } = useProgress()

  const [stage, setStage] = useState<null | "confirm" | "saved">(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")

  if (!visible) return null

  const renderAdditionalAnswers = () =>
    ADDITIONAL_QUESTIONNAIRE_QUESTIONS.map((q) => {
      if (q.showWhen) {
        const trigger = questionnaireAdditionalAnswers[q.showWhen.questionId]
        if (typeof trigger !== "string" || !q.showWhen.values.includes(trigger)) return null
      }
      const ans = questionnaireAdditionalAnswers[q.id]
      if (ans === undefined || (Array.isArray(ans) && ans.length === 0) || (typeof ans === "string" && ans.trim() === "")) return null
      const display = Array.isArray(ans) ? ans.join(", ") : String(ans)
      return (
        <div key={q.id} className="mb-3 text-sm">
          <div className="font-semibold text-[#1c4050]">{q.text}</div>
          <div className="text-[#7892a0]">{display}</div>
        </div>
      )
    })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
    >
      <section
        className="w-full max-w-[720px] flex flex-col rounded-[20px] border p-0 shadow-[0_24px_70px_rgba(20,70,74,0.22)]"
        style={{
          background: SUCCESS_DIALOG_BACKGROUND,
          maxHeight: "90vh",
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="summary-title"
      >
        <div className="flex items-start gap-4 p-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/70 p-2 text-[#2D7D7A]">
            <ShieldCheckIcon color={T.teal} />
          </div>
          <div className="flex-1 pr-2">
            <h2 id="summary-title" className="text-lg font-bold text-[#183d4d]">
              Review your responses
            </h2>
            <p className="mt-1 text-sm text-[#4A6B6F]">
              Check your answers below. Edit to make changes, or Save to confirm and lock them for 3 months.
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={saving || stage === "saved"} className="ml-2 text-sm font-semibold text-[#147b86] disabled:opacity-50">
            Close
          </button>
        </div>

        <div className="px-4 pb-4 overflow-y-auto" style={{ flex: 1 }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="text-xs font-semibold text-[#1c4050]">Location</div>
              <div className="mt-1 text-sm text-[#7892a0]">
                {questionnaireLocation.state || "—"}, {questionnaireLocation.localGovernment || "—"}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#1c4050]">State of Origin</div>
              <div className="mt-1 text-sm text-[#7892a0]">
                {questionnaireOrigin.state || "—"}, {questionnaireOrigin.localGovernment || "—"}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#1c4050]">Your Religion</div>
              <div className="mt-1 text-sm text-[#7892a0]">{questionnaireReligion || "—"}</div>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#1c4050]">Partner religion preference</div>
              <div className="mt-1 text-sm text-[#7892a0]">
                {partnerReligionPreference || "—"}
              </div>
            </div>
            {partnerReligionPreference === "Yes" && (
              <div>
                <div className="text-xs font-semibold text-[#1c4050]">Preferred Partner Religion</div>
                <div className="mt-1 text-sm text-[#7892a0]">
                  {preferredPartnerReligion || "—"}
                </div>
              </div>
            )}
            <div>
              <div className="text-xs font-semibold text-[#1c4050]">Preferred Partner Age Range</div>
              <div className="mt-1 text-sm text-[#7892a0]">
                {preferredPartnerAgeRange || "—"}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="text-xs font-semibold text-[#1c4050]">Additional answers</div>
            <div className="mt-2 text-sm text-[#7892a0]">{renderAdditionalAnswers()}</div>
          </div>
        </div>

        <div className="border-t border-[#e6efef] bg-white/5 p-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || stage === "saved"}
              className="w-full sm:w-auto flex-1 rounded-[10px] border-2 border-[#147b86] px-4 py-2 text-sm font-bold text-[#147b86] hover:bg-[#eefafa]"
            >
              Edit
            </button>

            <div className="w-full sm:flex-1">
              <button
                type="button"
                onClick={() => setStage("confirm")}
                disabled={saving || stage === "saved"}
                className="w-full rounded-[10px] bg-[#147b86] px-4 py-2 text-sm font-bold text-white hover:bg-[#106b73]"
              >
                Save
              </button>
            </div>
          </div>

          {stage === "confirm" && (
            <div className="mt-3 rounded-[10px] border border-[#dcdcdc] bg-white p-3 text-center">
              <p className="mb-3 font-semibold text-[#183d4d]">
                Are you satisfied with all your responses?
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => setStage(null)}
                  disabled={saving}
                  className="w-full sm:w-auto rounded-[8px] border-2 border-[#147b86] px-4 py-2 font-bold text-[#147b86] hover:bg-[#eefafa]"
                >
                  No
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                  setSaving(true)
                  setSaveError("")
                  const lockDate = new Date()
                  lockDate.setMonth(lockDate.getMonth() + 3)
                  setLockedUntil(lockDate.toISOString())
                  setQuestionnaireComplete(true)
                  try {
                    await saveProgress({ resumeScreen: "questionnaire", requireSuccess: true })
                    setStage("saved")
                  } catch (error) {
                    console.error("Questionnaire lock save failed:", error)
                    setLockedUntil(lockedUntil)
                    setQuestionnaireComplete(questionnaireComplete)
                    setSaveError("We couldn't save your answers. Please try again.")
                  } finally {
                    setSaving(false)
                  }
                }}
                  className="w-full sm:w-auto rounded-[8px] bg-[#147b86] px-4 py-2 font-bold text-white hover:bg-[#106b73]"
                >
                  {saving ? "Saving…" : "Yes"}
                </button>
              </div>
              {saveError && <p role="alert" className="mt-3 text-sm text-red-700">{saveError}</p>}
            </div>
          )}

          {stage === "saved" && (
            <div className="mt-3 rounded-[10px] border border-[#dcdcdc] bg-white p-3 text-center">
              <p className="mb-3 font-bold text-[#183d4d]">
                Your responses have been saved and locked, you won’t be able to change them until after 3 months
              </p>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={onFinalize}
                  className="rounded-[8px] bg-[#147b86] px-4 py-2 font-bold text-white hover:bg-[#106b73]"
                >
                  Okay
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

// ── Questionnaire screen ──────────────────────────────────────────────────

function SectionedQuestionnaireScreen({
  onComplete,
  onLater,
  onSignOut,
  preserveCompletionIfUnchanged = false,
}: {
  onComplete: () => void
  onLater: () => void
  onSignOut: () => void
  preserveCompletionIfUnchanged?: boolean
}) {
  const progress = useProgress()
  const {
    firstName, selectedPlan, questionnaireLocation, questionnaireOrigin,
    questionnaireReligion, partnerReligionPreference, preferredPartnerReligion,
    preferredPartnerAgeRange, questionnaireAdditionalAnswers, questionnaireComplete,
    lockedUntil, questionnaireShowSummary, questionnaireShowLockedModal,
    setQuestionnaireLocation, setQuestionnaireOrigin, setQuestionnaireReligion,
    setPartnerReligionPreference, setPreferredPartnerReligion, setPreferredPartnerAgeRange,
    setQuestionnaireAdditionalAnswers, setQuestionnaireComplete, setLastSavedAt,
    setQuestionnaireCurrentQuestion, setQuestionnaireShowSummary, setQuestionnaireShowLockedModal, saveProgress,
  } = progress
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const saveVersion = useRef(0)
  const snapshot = JSON.stringify([
    questionnaireLocation, questionnaireOrigin, questionnaireReligion,
    partnerReligionPreference, preferredPartnerReligion, preferredPartnerAgeRange,
    questionnaireAdditionalAnswers,
  ])
  const initialQuestionnaire = useRef({ complete: questionnaireComplete, snapshot })

  useEffect(() => {
    if (!lockedUntil || questionnaireShowSummary) return
    const lockTime = new Date(lockedUntil).getTime()
    if (!Number.isNaN(lockTime) && lockTime > Date.now()) setQuestionnaireShowLockedModal(true)
  }, [lockedUntil, questionnaireShowSummary, setQuestionnaireShowLockedModal])

  const queueSave = (resumeScreen: string) => {
    const version = ++saveVersion.current
    setSaveStatus("saving")
    const next = saveQueue.current.catch(() => undefined).then(() =>
      saveProgress({ resumeScreen, requireSuccess: true }),
    )
    saveQueue.current = next
    next.then(
      () => { if (saveVersion.current === version) setSaveStatus("saved") },
      (error) => {
        console.error("Questionnaire save failed:", error)
        if (saveVersion.current === version) setSaveStatus("error")
      },
    )
    return next
  }

  const saveAnswer = (id: string) => {
    const index = sections.flatMap((section) => section.questions).findIndex((question) => question.id === id)
    if (index >= 0) setQuestionnaireCurrentQuestion(index + 1)
    setLastSavedAt(new Date().toISOString())
    void queueSave("questionnaire").catch(() => undefined)
  }

  const options = (
    id: string,
    choices: string[],
    value: string | string[],
    change: (value: string | string[]) => void,
    multiple = false,
  ) => (
    <>
      {multiple && <p className="questionnaire-hint">Select all that apply.</p>}
      <div className="questionnaire-options">
        {choices.map((choice) => {
          const checked = Array.isArray(value) ? value.includes(choice) : value === choice
          return (
            <label key={choice} className="questionnaire-option">
              <input
                type={multiple ? "checkbox" : "radio"}
                name={`questionnaire-${id}`}
                value={choice}
                checked={checked}
                onChange={() => {
                  change(multiple ? (Array.isArray(value) ? checked ? value.filter((item) => item !== choice) : [...value, choice] : [choice]) : choice)
                  saveAnswer(id)
                }}
              />
              <span>{choice}</span>
            </label>
          )
        })}
      </div>
    </>
  )

  const locationQuestion = (id: "location" | "origin", text: string): QuestionnaireQuestion => {
    const value = id === "location" ? questionnaireLocation : questionnaireOrigin
    const setValue = id === "location" ? setQuestionnaireLocation : setQuestionnaireOrigin
    const state = nigeriaLocations.find((item) => item.state === value.state)
    return {
      id,
      text,
      complete: !!value.state.trim() && !!value.localGovernment.trim(),
      content: (
        <div className="questionnaire-selects">
          <label>
            State
            <select value={value.state} onChange={(event) => {
              setValue({ state: event.target.value, localGovernment: "" })
              saveAnswer(id)
            }}>
              <option value="">Select state</option>
              {nigeriaLocations.map((item) => <option key={item.state} value={item.state}>{item.state}</option>)}
            </select>
          </label>
          <label>
            Local government
            <select value={value.localGovernment} disabled={!state} onChange={(event) => {
              setValue({ ...value, localGovernment: event.target.value })
              saveAnswer(id)
            }}>
              <option value="">{state ? "Select local government" : "Select state first"}</option>
              {state?.lgas.map((lga) => <option key={lga} value={lga}>{lga}</option>)}
            </select>
          </label>
        </div>
      ),
    }
  }
  const choiceQuestion = (
    id: string,
    text: string,
    choices: string[],
    value: string | string[],
    change: (value: string | string[]) => void,
    multiple = false,
  ): QuestionnaireQuestion => ({
    id, text,
    complete: Array.isArray(value) ? value.length > 0 && value.every((item) => choices.includes(item)) : choices.includes(value),
    content: options(id, choices, value, change, multiple),
  })
  const singleChoiceQuestion = (
    id: string, text: string, choices: string[], value: string, change: (value: string) => void,
  ) => choiceQuestion(id, text, choices, value, (next) => {
    if (typeof next === "string") change(next)
  })

  const additional = (start: number, end: number) =>
    ADDITIONAL_QUESTIONNAIRE_QUESTIONS.slice(start, end)
      .filter((question) => {
        if (!question.showWhen) return true
        const answer = questionnaireAdditionalAnswers[question.showWhen.questionId]
        return typeof answer === "string" && question.showWhen.values.includes(answer)
      })
      .map((question) => choiceQuestion(
        question.id,
        question.text,
        question.options,
        questionnaireAdditionalAnswers[question.id] ?? (question.multiple ? [] : ""),
        (value) => {
          const answers = { ...questionnaireAdditionalAnswers, [question.id]: value }
          for (const dependent of ADDITIONAL_QUESTIONNAIRE_QUESTIONS) {
            if (dependent.showWhen?.questionId === question.id &&
              (typeof value !== "string" || !dependent.showWhen.values.includes(value))) {
              delete answers[dependent.id]
            }
          }
          setQuestionnaireAdditionalAnswers(answers)
        },
        question.multiple === true,
      ))

  const sections: QuestionnaireSection[] = [
    { title: "Location and roots", questions: [
      locationQuestion("location", "Where are you located?"),
      locationQuestion("origin", "What is your state of origin?"),
    ] },
    { title: "Faith", questions: [
      singleChoiceQuestion("religion", "What is your religion?", ["Christianity", "Islam", "Traditional", "All in one", "None"], questionnaireReligion, setQuestionnaireReligion),
      singleChoiceQuestion("partner-religion", "Do you have a strong preference for a partner's religion?", ["Yes", "No", "I’m Indifferent"], partnerReligionPreference, (value) => {
        setPartnerReligionPreference(value)
        if (value !== "Yes") setPreferredPartnerReligion("")
      }),
      ...(partnerReligionPreference === "Yes" ? [
        singleChoiceQuestion("preferred-religion", "What is the strong preference you are looking for?", ["Christianity", "Islam", "Traditional"], preferredPartnerReligion, setPreferredPartnerReligion),
      ] : []),
    ] },
    { title: "Age and family", questions: [
      singleChoiceQuestion("partner-age", "What is the preferred age range you are looking for in a partner?", ["27-32", "33-38", "38+", "I am indifferent"], preferredPartnerAgeRange, setPreferredPartnerAgeRange),
      ...additional(0, 4),
    ] },
    { title: "Looks and height", questions: additional(4, 12) },
    { title: "Relationship style", questions: additional(12, 17) },
    { title: "Money and expectations", questions: additional(17, 20) },
  ]

  const handleLater = async () => {
    setLastSavedAt(new Date().toISOString())
    if (!preserveCompletionIfUnchanged || !initialQuestionnaire.current.complete || initialQuestionnaire.current.snapshot !== snapshot) {
      setQuestionnaireComplete(false)
    }
    try {
      await queueSave("dashboard")
      onLater()
    } catch {
      // The save status explains the failure and keeps the user on this screen.
    }
  }

  const handleReview = async () => {
    if (sections.some((section) => section.questions.some((question) => !question.complete))) return
    try {
      await queueSave("questionnaire")
      setQuestionnaireShowSummary(true)
    } catch {
      // The save status explains the failure and keeps the user on this screen.
    }
  }

  return (
    <>
      <QuestionnairePage
        firstName={firstName}
        planName={selectedPlan?.name}
        sections={sections}
        saveStatus={saveStatus}
        onReview={() => void handleReview()}
        onLater={() => void handleLater()}
        onSignOut={onSignOut}
      />
      {questionnaireShowSummary && (
        <SummaryModal
          visible
          onClose={() => setQuestionnaireShowSummary(false)}
          onFinalize={async () => {
            setQuestionnaireComplete(true)
            setQuestionnaireShowSummary(false)
            setQuestionnaireShowLockedModal(false)
            try {
              await saveProgress({ resumeScreen: "selfie", requireSuccess: true })
              onComplete()
            } catch (error) {
              console.error("Questionnaire finalization failed:", error)
              setQuestionnaireShowSummary(true)
              window.alert("We couldn't save your progress. Please try again.")
            }
          }}
        />
      )}
      {questionnaireShowLockedModal && (
        <LockedModal until={lockedUntil} onOk={() => {
          setQuestionnaireShowLockedModal(false)
          onLater()
        }} />
      )}
    </>
  )
}

// ── Payment screens ─────────────────────────────────────────────────────

const PAYMENT_PLAN_AMOUNTS: Record<string, number> = {
  "Premium Plan": 10000,
  "Exclusive Plan": 20000,
  "Diaspora Plan": 30000,
}
const isPaymentPlanName = (value: unknown): value is string =>
  typeof value === "string" && Object.hasOwn(PAYMENT_PLAN_AMOUNTS, value)

const PREMIUM_PLAN_FEATURES = [
  "Get connected to community members who are a value-fit in Nigeria.",
  "Free Dating & Relationship Tips.",
]

const EXCLUSIVE_PLAN_FEATURES = [
  "Get connected to community members who are a value-fit in Nigeria.",
  "Optional monthly sessions with a relationship consultant for support on relationship and life issues.",
  "Free Dating & Relationship Tips.",
  "Automatic membership in Convein, our professional networking community, for online and physical events.",
  "Access to invite-only dinners and red carpet events on Convein.",
]

const DIASPORA_PLAN_FEATURES = [
  "Get connected to community members who are a value-fit in Nigeria and abroad.",
  "Optional monthly sessions with a relationship consultant for support on relationship and life issues.",
  "Free Dating & Relationship Tips.",
  "Automatic membership in Convein, our professional networking community, for online and physical events.",
  "Access to invite-only dinners and red carpet events on Convein.",
]

type PaymentPlan = {
  id: string
  name: string
  price: string
  description: string
  features: string[]
}

const PAYMENT_PLANS: PaymentPlan[] = [
  {
    id: "premium",
    name: "Premium Plan",
    price: formatNaira(PAYMENT_PLAN_AMOUNTS["Premium Plan"]),
    description: "Connections with value-fit members in Nigeria, plus free dating and relationship tips.",
    features: PREMIUM_PLAN_FEATURES,
  },
  {
    id: "exclusive",
    name: "Exclusive Plan",
    price: formatNaira(PAYMENT_PLAN_AMOUNTS["Exclusive Plan"]),
    description: "Everything in Premium, plus monthly consultant sessions, community events and invite-only dinners.",
    features: EXCLUSIVE_PLAN_FEATURES,
  },
  {
    id: "diaspora",
    name: "Diaspora Plan",
    price: formatNaira(PAYMENT_PLAN_AMOUNTS["Diaspora Plan"]),
    description: "Everything in Exclusive, with connections in Nigeria and abroad.",
    features: DIASPORA_PLAN_FEATURES,
  },
]

function PaymentPlanCard({
  plan,
  selected,
  onSelect,
}: {
  plan: PaymentPlan
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={[
        "group flex w-full flex-col rounded-[13px] border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6fcabe]",
        selected
          ? "border-[#62c6b8] bg-[#102722] shadow-[0_0_0_1px_#62c6b8]"
          : "border-[#183a34] bg-[#0f211e] hover:border-[#386a60]",
      ].join(' ')}
    >
      <span className="flex w-full items-start justify-between gap-3">
        <span className="flex min-w-0 items-start gap-3">
          <span aria-hidden="true" className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? "border-[#70cfc3]" : "border-[#53635f]"}`}>
            {selected && <span className="h-2 w-2 rounded-full bg-[#70cfc3]" />}
          </span>
          <span className="min-w-0">
            <span className="block font-serif text-lg leading-tight text-[#e2eeea]">{plan.name}</span>
            <span className="mt-1 block text-sm leading-relaxed text-[#9bb5ad]">{plan.description}</span>
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-serif text-lg leading-tight text-[#70cfc3]">{plan.price}</span>
          <span className="block text-[13px] text-[#9bb5ad]">per year</span>
        </span>
      </span>
      {selected && (
        <ul className="mt-3 space-y-2 pl-7 text-sm leading-relaxed text-[#d3e2dd]">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <span className="shrink-0 font-bold text-[#70cfc3]" aria-hidden="true">✓</span>
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      )}
    </button>
  )
}

function PaymentProgress({ activeStep = 1 }: { activeStep?: number }) {
  const steps = ["Account created", "Membership and payment", "Values questionnaire", "Identity verification"]
  return (
    <div className="mx-auto mt-4 w-full max-w-[1000px] px-5 sm:px-8">
      <div className="grid grid-cols-4 gap-1">
        {steps.map((step, index) => (
          <div key={step} className={`h-[5px] rounded-full ${index <= activeStep ? "bg-[#65c7bb]" : "bg-[#203c36]"}`} />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-4 gap-2 text-[13px] leading-snug text-[#91aaa2]">
        {steps.map((step, index) => (
          <span key={step} className={index === activeStep ? "font-bold text-[#70cfc3]" : ""}>{step}</span>
        ))}
      </div>
    </div>
  )
}

function PaymentFlowHeader({
  firstName,
  surname,
  onSignOut,
}: {
  firstName: string
  surname: string
  onSignOut: () => void
}) {
  return (
    <>
      <header className="border-b border-[#17332e] bg-[#081512]">
        <div className="mx-auto flex min-h-16 w-full max-w-[1000px] items-center justify-between gap-3 px-5 py-2 sm:px-8">
          <div className="flex shrink-0 items-center gap-1.5">
            <LogoIcon className="h-7 w-5 object-contain" />
            <LogoLabel className="h-auto w-[70px]" />
          </div>
          <div className="flex min-w-0 items-center gap-2 text-sm text-[#c2d3ce] sm:gap-4">
            <ThemeToggle />
            <span className="truncate" title={[firstName, surname].filter(Boolean).join(", ")}>{[firstName, surname].filter(Boolean).join(", ")}</span>
            <button type="button" onClick={onSignOut} className="shrink-0 underline underline-offset-2 hover:text-[#70cfc3]">Sign out</button>
          </div>
        </div>
      </header>
      <PaymentProgress />
    </>
  )
}

function PaymentPlanSelection({
  firstName,
  surname,
  plans,
  selectedPlan,
  onSelect,
  onContinue,
  onSignOut,
}: {
  firstName: string
  surname: string
  plans: PaymentPlan[]
  selectedPlan: PaymentPlan
  onSelect: (id: string) => void
  onContinue: () => Promise<void>
  onSignOut: () => void
}) {
  const [isContinuing, setIsContinuing] = useState(false)
  const [error, setError] = useState("")
  const expiry = new Date()
  expiry.setFullYear(expiry.getFullYear() + 1)
  const validUntil = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(expiry)

  const handleContinue = async () => {
    setError("")
    setIsContinuing(true)
    try {
      await onContinue()
    } catch (continueError) {
      console.error("Could not save membership plan:", continueError)
      setError("We couldn't save your plan. Please try again.")
    } finally {
      setIsContinuing(false)
    }
  }

  return (
    <div className="payment-theme min-h-screen bg-[#071411] text-[#e2eeea]">
      <PaymentFlowHeader firstName={firstName} surname={surname} onSignOut={onSignOut} />
      <main className="mx-auto w-full max-w-[1000px] px-5 pb-10 pt-7 sm:px-8 sm:pt-8">
        <h1 className="font-serif text-[32px] leading-tight tracking-[-0.035em] text-[#70cfc3] sm:text-[36px]">Choose your plan</h1>
        <p className="mt-2 text-base leading-relaxed text-[#aec1bb]">
          Your account is ready. Pick a membership plan and pay to continue to your questionnaire.
        </p>

        <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(250px,0.85fr)] lg:gap-8">
          <div className="space-y-5">
            <section aria-labelledby="membership-plan-heading">
              <h2 id="membership-plan-heading" className="mb-2 font-serif text-xl text-[#e2eeea]">Membership plan</h2>
              <div className="space-y-2.5">
                {plans.map((plan) => (
                  <PaymentPlanCard
                    key={plan.id}
                    plan={plan}
                    selected={plan.id === selectedPlan.id}
                    onSelect={() => onSelect(plan.id)}
                  />
                ))}
              </div>
            </section>

            <section aria-labelledby="payment-method-heading">
              <h2 id="payment-method-heading" className="mb-2 font-serif text-xl text-[#e2eeea]">Payment method</h2>
              <div className="space-y-2">
                {[
                  { id: "card" as const, title: "Card", description: "Debit or credit card, local or international." },
                  { id: "bank-transfer" as const, title: "Bank transfer", description: "Pay from your bank app." },
                ].map((method) => (
                  <div
                    key={method.id}
                    className={`flex items-center gap-3 rounded-[12px] border p-3 ${method.id === "card" ? "border-[#62c6b8] bg-[#102722]" : "border-[#183a34] bg-[#0f211e]"}`}
                  >
                    <span aria-hidden="true" className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${method.id === "card" ? "border-[#70cfc3]" : "border-[#53635f]"}`}>
                      {method.id === "card" && <span className="h-2 w-2 rounded-full bg-[#70cfc3]" />}
                    </span>
                    <div>
                      <p className="font-serif text-base text-[#e2eeea]">{method.title}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-[#9bb5ad]">{method.description}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-[#91aaa2]">Choose your payment method on Paystack's secure checkout page.</p>
            </section>

            <section aria-labelledby="vip-code-heading">
              <h2 id="vip-code-heading" className="mb-2 font-serif text-xl text-[#e2eeea]">Invite or VIP code</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  disabled
                  aria-label="Invite or VIP code"
                  placeholder="Coming soon"
                  className="h-11 min-w-0 flex-1 rounded-[8px] border border-[#1b3b34] bg-[#091814] px-3 text-base text-[#9bb5ad] placeholder:text-[#668078] disabled:cursor-not-allowed"
                />
                <button type="button" disabled className="h-11 rounded-full border border-[#315b52] px-4 text-sm font-bold text-[#77978f] disabled:cursor-not-allowed">Apply</button>
              </div>
              <p className="mt-1.5 text-[13px] text-[#91aaa2]">Code redemption is not available yet.</p>
            </section>
          </div>

          <aside className="rounded-[14px] border border-[#1b3b34] bg-[#10231f] p-4 lg:sticky lg:top-6">
            <h2 className="font-serif text-xl text-[#e2eeea]">Order summary</h2>
            <div className="mt-3 space-y-2 border-t border-[#1b3b34] pt-3 text-sm">
              <div className="flex justify-between gap-3 text-[#a9c0b9]"><span>Plan</span><span className="text-right text-[#e2eeea]">{selectedPlan.name}</span></div>
              <div className="flex justify-between gap-3 border-t border-[#1b3b34] pt-2 text-[#a9c0b9]"><span>Billing</span><span className="text-[#e2eeea]">Yearly</span></div>
              <div className="flex justify-between gap-3 border-t border-[#1b3b34] pt-2 text-[#a9c0b9]"><span>Valid until</span><span className="text-[#e2eeea]">{validUntil}</span></div>
              <div className="flex items-center justify-between gap-3 border-t border-[#1b3b34] pt-3">
                <span className="font-serif text-lg text-[#e2eeea]">Total</span>
                <span className="font-serif text-xl text-[#e2eeea]">{selectedPlan.price}</span>
              </div>
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-[#ffaaa2]">{error}</p>}
            <button
              type="button"
              onClick={() => void handleContinue()}
              disabled={isContinuing}
              className="mt-4 min-h-11 w-full rounded-full bg-[#70cfc3] px-4 py-2 text-sm font-bold text-[#08211c] transition hover:bg-[#8adbd1] disabled:cursor-wait disabled:opacity-60"
            >
              {isContinuing ? "Saving plan…" : `Continue to payment • ${selectedPlan.price}`}
            </button>
            <p className="mt-2 text-[13px] text-[#9bb5ad]">T&amp;Cs apply.</p>
          </aside>
        </div>
      </main>
    </div>
  )
}
function PaymentOverlayScreen({
  onBack,
  onProceedToMain,
  onSignOut,
}: {
  onBack: () => void
  onProceedToMain?: () => void
  onSignOut: () => void
}) {
  const paymentPlans = PAYMENT_PLANS

  const {
    firstName,
    surname,
    selectedPlan: savedPlan,
    setSelectedPlan: saveSelectedPlan,
    saveProgress,
  } = useProgress()
  const [selectedPlan, setSelectedPlan] = useState(
    () => paymentPlans.find((plan) => plan.name === savedPlan?.name)?.id ?? 'premium',
  )

  useEffect(() => {
  const plan = paymentPlans.find((item) => item.id === selectedPlan)
  if (plan && (savedPlan?.name !== plan.name || savedPlan?.amount !== getPlanAmount(plan.price))) {
    saveSelectedPlan({ name: plan.name, amount: getPlanAmount(plan.price) })
  }
}, [selectedPlan])

  return (
    <PaymentPlanSelection
      firstName={firstName}
      surname={surname}
      plans={paymentPlans}
      selectedPlan={paymentPlans.find((plan) => plan.id === selectedPlan) ?? paymentPlans[0]}
      onSelect={setSelectedPlan}
      onContinue={async () => {
        const plan = paymentPlans.find((item) => item.id === selectedPlan) ?? paymentPlans[0]
        saveSelectedPlan({ name: plan.name, amount: getPlanAmount(plan.price) })
        await saveProgress({ resumeScreen: "main-payment" })
        onProceedToMain?.()
      }}
      onSignOut={onSignOut}
    />
  )
}

function OverLayThingsScreen({
  onBack,
  onProceedToMain,
  onSignOut,
}: {
  onBack?: () => void
  onProceedToMain?: () => void
  onSignOut: () => void
}) {
  return (
    <PaymentOverlayScreen
      onBack={onBack ?? (() => undefined)}
      onProceedToMain={onProceedToMain}
      onSignOut={onSignOut}
    />
  )
}

function PaymentOverlayFemaleScreen({
  onBack,
  onProceedToMain,
  onSignOut,
}: {
  onBack: () => void
  onProceedToMain?: () => void
  onSignOut: () => void
}) {
  const femalePlans = PAYMENT_PLANS

  const {
    firstName,
    surname,
    selectedPlan: savedPlan,
    setSelectedPlan: saveSelectedPlan,
    saveProgress,
  } = useProgress()
  const [selectedPlan, setSelectedPlan] = useState(
    () => femalePlans.find((plan) => plan.name === savedPlan?.name)?.id ?? 'premium',
  )

  useEffect(() => {
  const plan = femalePlans.find((item) => item.id === selectedPlan)
  if (plan && (savedPlan?.name !== plan.name || savedPlan?.amount !== getPlanAmount(plan.price))) {
    saveSelectedPlan({ name: plan.name, amount: getPlanAmount(plan.price) })
  }
}, [selectedPlan])
  return (
    <PaymentPlanSelection
      firstName={firstName}
      surname={surname}
      plans={femalePlans}
      selectedPlan={femalePlans.find((plan) => plan.id === selectedPlan) ?? femalePlans[0]}
      onSelect={setSelectedPlan}
      onContinue={async () => {
        const plan = femalePlans.find((item) => item.id === selectedPlan) ?? femalePlans[0]
        saveSelectedPlan({ name: plan.name, amount: getPlanAmount(plan.price) })
        await saveProgress({ resumeScreen: "main-payment" })
        onProceedToMain?.()
      }}
      onSignOut={onSignOut}
    />
  )
}

function Overlay27_37Screen({
  onBack,
  onProceedToMain,
  onSignOut,
}: {
  onBack: () => void
  onProceedToMain?: () => void
  onSignOut: () => void
}) {
  const plans27To37 = PAYMENT_PLANS

  const {
    firstName,
    surname,
    selectedPlan: savedPlan,
    setSelectedPlan: saveSelectedPlan,
    saveProgress,
  } = useProgress()
  const [selectedPlan, setSelectedPlan] = useState(
    () => plans27To37.find((plan) => plan.name === savedPlan?.name)?.id ?? "premium",
  )

  useEffect(() => {
  const plan = plans27To37.find((item) => item.id === selectedPlan)
  if (plan && (savedPlan?.name !== plan.name || savedPlan?.amount !== getPlanAmount(plan.price))) {
    saveSelectedPlan({ name: plan.name, amount: getPlanAmount(plan.price) })
  }
}, [selectedPlan])

  return (
    <PaymentPlanSelection
      firstName={firstName}
      surname={surname}
      plans={plans27To37}
      selectedPlan={plans27To37.find((plan) => plan.id === selectedPlan) ?? plans27To37[0]}
      onSelect={setSelectedPlan}
      onContinue={async () => {
        const plan = plans27To37.find((item) => item.id === selectedPlan) ?? plans27To37[0]
        saveSelectedPlan({ name: plan.name, amount: getPlanAmount(plan.price) })
        await saveProgress({ resumeScreen: "main-payment" })
        onProceedToMain?.()
      }}
      onSignOut={onSignOut}
    />
  )
}

function MainPaymentScreen({
  onBack,
  onPayNow,
  onSignOut,
}: {
  onBack: () => void
  onPayNow?: () => void
  onSignOut: () => void
}) {
  const [isProcessingPayment, setIsProcessingPayment] = useState(false)
  const [refundOpen, setRefundOpen] = useState(false)
  const [paymentError, setPaymentError] = useState("")
  const [pendingCheckout, setPendingCheckout] = useState("")
  const [pendingPlanName, setPendingPlanName] = useState("")
  const [pendingAmount, setPendingAmount] = useState<number | null>(null)
  const { firstName, surname, selectedPlan, setSelectedPlan, saveProgress } = useProgress()
  const displayedPlanName = pendingPlanName || selectedPlan?.name
  const plan = isPaymentPlanName(displayedPlanName)
    ? { name: displayedPlanName, amount: pendingAmount ?? PAYMENT_PLAN_AMOUNTS[displayedPlanName] }
    : null

  const checkPayment = async (action: "initialize" | "verify", reference?: string, quietIfNone = false) => {
    setPaymentError("")
    setIsProcessingPayment(true)
    try {
      const { data, error } = await supabase.functions.invoke("paystack-test", {
        body: { action, ...(action === "initialize" ? { planName: plan?.name } : {}), ...(reference ? { reference } : {}) },
      })
      if (error) throw error
      if (data?.status === "success") {
        if (!isPaymentPlanName(data.planName)) throw new Error("Invalid verified plan")
        if (!Number.isSafeInteger(data.amountKobo) || data.amountKobo <= 0) throw new Error("Invalid verified amount")
        setSelectedPlan({ name: data.planName, amount: data.amountKobo / 100 })
        const url = new URL(window.location.href)
        url.searchParams.delete("paystack_return")
        url.searchParams.delete("reference")
        url.searchParams.delete("trxref")
        window.history.replaceState({}, "", url.toString())
        await saveProgress({ resumeScreen: "payment-success" })
        onPayNow?.()
      } else if (data?.status === "pending" && typeof data.checkoutUrl === "string") {
        const checkout = new URL(data.checkoutUrl)
        if (checkout.protocol !== "https:" || checkout.hostname !== "checkout.paystack.com") throw new Error("Invalid checkout URL")
        if (!isPaymentPlanName(data.planName)) throw new Error("Invalid pending plan")
        if (!Number.isSafeInteger(data.amountKobo) || data.amountKobo <= 0) throw new Error("Invalid pending amount")
        setPendingCheckout(data.checkoutUrl)
        setPendingPlanName(data.planName)
        setPendingAmount(data.amountKobo / 100)
        if (action === "initialize" && data.planName === plan?.name && data.amountKobo === plan.amount * 100) window.location.assign(data.checkoutUrl)
        else setPaymentError("Your test payment is not yet confirmed. You can return to checkout or check again.")
      } else if (data?.status === "failed") {
        setPendingCheckout("")
        setPendingPlanName("")
        setPendingAmount(null)
        setPaymentError("This test payment was not completed. You can start a new payment.")
        const url = new URL(window.location.href)
        url.searchParams.delete("paystack_return")
        url.searchParams.delete("reference")
        url.searchParams.delete("trxref")
        window.history.replaceState({}, "", url.toString())
      } else if (data?.status === "none" || data?.status === "expired") {
        if (!quietIfNone) setPaymentError("No current test payment was found. Please start a payment.")
      } else {
        throw new Error("Unexpected payment response")
      }
    } catch (error) {
      console.error("Paystack test payment failed:", error)
      setPaymentError("We couldn't check or start your test payment. Please try again or contact support.")
    } finally {
      setIsProcessingPayment(false)
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    void checkPayment("verify", params.get("reference") || params.get("trxref") || undefined, params.get("paystack_return") !== "1")
  }, [])

  return (
    <>
    <div className="relative min-h-screen">
      <DashboardScreen onSignOut={onSignOut} />

      {isProcessingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071411]/95 px-4 py-6">
          <section
            className="flex w-full max-w-sm flex-col items-center rounded-[20px] border border-[#1b3b34] bg-[#10231f] px-8 py-10 text-center shadow-[0_18px_50px_rgba(0,0,0,0.35)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-processing-title"
            aria-busy="true"
          >
            <div role="status" aria-label="Processing payment" className="mb-6">
              <LogoIcon className="h-14 w-14 animate-spin" />
            </div>
            <h2
              id="payment-processing-title"
              className="text-xl font-bold text-[#e2eeea]"
            >
              Checking your test payment
            </h2>
            <p className="mt-2 text-sm text-[#9bb5ad]">
              Please wait while we confirm your payment.
            </p>
          </section>
        </div>
      )}

      <div
        className="payment-theme fixed inset-0 z-40 overflow-y-auto bg-[#071411]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="main-payment-title"
      >
        <PaymentFlowHeader firstName={firstName} surname={surname} onSignOut={onSignOut} />
        <section
          className="mx-auto flex w-full max-w-[1000px] flex-col px-5 py-7 sm:px-8 sm:py-8"
        >
          <h1 id="main-payment-title" className="font-serif text-[32px] leading-tight tracking-[-0.035em] text-[#70cfc3] sm:text-[36px]">
            Complete your payment
          </h1>
          <p className="mt-2 text-base leading-relaxed text-[#aec1bb]">
            Paystack test mode. This is a one-time payment for one year, with no automatic renewal.
          </p>

          <p className="mt-4 text-sm font-bold leading-[1.5] text-[#aec1bb] sm:mt-6">
            Selected plan: {plan?.name ?? "No plan selected"}
          </p>

          <div className="mt-4 grid items-start gap-4 sm:mt-5 sm:gap-6 md:grid-cols-[1fr_1fr]">
            <div>
              <div className="rounded-[14px] border border-[#1b3b34] bg-[#10231f] px-4 py-4 sm:px-5">
                <h2 className="font-serif text-xl text-[#e2eeea]">Order summary</h2>
                <p className="mt-3 text-sm font-medium text-[#9bb5ad]">
                  Annual {plan?.name ?? ""} membership
                </p>
                <div className="mt-5 space-y-2 sm:mt-6">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-[#9bb5ad]">
                    <span>Plan amount</span>
                    <span className="text-[#e2eeea]">{plan ? formatNaira(plan.amount) : "Select a plan"}</span>
                  </div>
                  <div className="border-t border-[#1b3b34] pt-3">
                    <p className="text-sm text-[#9bb5ad]">Amount payable</p>
                    <p className="mt-1 font-serif text-[24px] text-[#70cfc3]">
                      {plan ? formatNaira(plan.amount) : "Select a plan"}
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-[#91aaa2] sm:mt-5">
                Your account email is used for the test transaction. Paystack will return you here after checkout.
              </p>
            </div>

            <div className="rounded-[14px] border border-[#1b3b34] bg-[#10231f] px-4 py-4 sm:px-5">
              <h2 className="font-serif text-xl text-[#e2eeea]">Paystack test checkout</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#9bb5ad]">Choose your payment method on Paystack's secure checkout page. No real payment will be taken.</p>
              <button type="button" onClick={() => setRefundOpen(true)} className="mt-3 text-sm font-bold text-[#70cfc3] underline">Refund &amp; Cancellation Policy</button>
              {!plan && <p role="alert" className="mt-4 text-sm text-[#ffaaa2]">Select a valid plan before paying.</p>}
              {paymentError && <p role="alert" className="mt-4 text-sm text-[#ffaaa2]">{paymentError}</p>}
              <button type="button" onClick={() => void checkPayment("verify", new URLSearchParams(window.location.search).get("reference") || undefined)} disabled={isProcessingPayment} className="mt-4 text-sm font-bold text-[#70cfc3] underline disabled:opacity-50">
                Check payment status
              </button>
              {pendingCheckout && <p className="mt-2 text-sm text-[#9bb5ad]">A {pendingPlanName} checkout is already in progress. Pay Now will reopen it.</p>}
            </div>
          </div>

          <div className="mt-7 flex flex-col-reverse justify-start gap-2 sm:mt-8 sm:flex-row sm:gap-3">
            <button
              type="button"
              onClick={onBack}
              className="min-h-11 w-full rounded-full border border-[#62c6b8] px-5 py-2 text-sm font-bold text-[#70cfc3] hover:bg-[#102722] sm:w-auto"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => void checkPayment("initialize")}
              disabled={isProcessingPayment || !plan}
              className="min-h-11 w-full rounded-full bg-[#70cfc3] px-5 py-2 text-sm font-bold text-[#08211c] hover:bg-[#8adbd1] disabled:opacity-50 sm:w-auto"
            >
              Pay Now
            </button>
          </div>
        </section>
      </div>
    </div>
    {refundOpen && <LegalDocumentOverlay document="refund" onClose={() => setRefundOpen(false)} />}
    </>
  )
}

function PaymentSuccessfulScreen({
  onContinue,
  onSignOut,
}: {
  onContinue: () => void
  onSignOut: () => void
}) {
  return (
    <div className="relative min-h-screen">
      <DashboardScreen onSignOut={onSignOut} />

      <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#49626b]/55 px-3 py-4 sm:px-4 sm:py-6">
        <section
          className="flex max-h-[calc(100dvh-2rem)] min-h-0 w-full max-w-[524px] flex-col items-center justify-center overflow-y-auto rounded-[22px] border border-[#2D7D7A]/20 px-5 py-7 text-center shadow-[0_24px_70px_rgba(20,70,74,0.24)] sm:min-h-[450px] sm:rounded-[24px] sm:px-10 sm:py-10"
          style={{ background: SUCCESS_DIALOG_BACKGROUND }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-success-title"
        >
          <svg
            viewBox="0 0 48 48"
            className="animate-modal-icon h-14 w-14 shrink-0 text-[#2D7D7A] sm:h-16 sm:w-16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="24" cy="24" r="19" />
            <path d="m15 24 6 6 12-13" />
          </svg>

          <h1
            id="payment-success-title"
            className="mt-5 max-w-[24ch] break-words text-balance text-[24px] font-bold leading-tight tracking-[-0.04em] text-[#183d4d] sm:text-[29px]"
          >
            Payment successful
          </h1>
          <p className="mt-2 max-w-[32ch] break-words text-balance text-sm leading-relaxed text-[#4A6B6F]">
            Your membership payment has been confirmed.
            <br />
            You can now continue to your dashboard.
          </p>

          <button
            type="button"
            onClick={onContinue}
            className="mt-10 h-11 w-full max-w-[280px] rounded-[10px] bg-[#147b86] px-5 text-[13px] font-bold text-white hover:bg-[#106b73] sm:mt-24 sm:w-auto sm:px-6"
          >
            Ok
          </button>
        </section>
      </div>
    </div>
  )
}

function ContinueToDashboardScreen({
  onContinue,
  onSignOut,
}: {
  onContinue: () => void
  onSignOut: () => void
}) {
  return (
    <div className="relative min-h-screen">
      <DashboardScreen onSignOut={onSignOut} />
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#49626b]/60 px-4 py-6">
        <section
          className="flex min-h-[354px] w-full max-w-[708px] flex-col rounded-[24px] bg-white px-8 py-10 shadow-[0_18px_50px_rgba(25,47,54,0.2)] sm:px-9 md:px-10"
          role="dialog"
          aria-modal="true"
          aria-labelledby="continue-dashboard-title"
        >
          <h1
            id="continue-dashboard-title"
            className="text-[20px] font-bold tracking-[-0.03em] text-[#183d4d] sm:text-[21px]"
          >
            Let’s get to know more about you and your desired partner
          </h1>
          <p className="mt-12 text-center text-[12px] text-[#7892a0]">
            This will take about 10 minutes to complete.
          </p>

          <div className="mt-auto flex justify-center pt-16">
            <button
              type="button"
              onClick={onContinue}
              className="h-14 w-full rounded-[13px] bg-[#147b86] px-8 text-[14px] font-bold text-white hover:bg-[#106b73] sm:w-[240px]"
            >
              Ok
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}

// ── Selfie upload screen ───────────────────────────────────────────────────

type SandboxRewardSummary = {
  invited_users: number
  verified_users: number
  cycle_start: string
  exclusive_count: number
  premium_count: number
  level_unlocked: number
  reward_naira: number
}

function RewardsPage() {
  const [summary, setSummary] = useState<SandboxRewardSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [retry, setRetry] = useState(0)
  const [showDetails, setShowDetails] = useState(false)
  const [targetLevel, setTargetLevel] = useState<number | null>(null)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError("")
    const load = async () => {
      try {
        const { data, error: loadError } = await supabase.rpc("get_my_sandbox_referral_rewards").single()
        if (loadError) throw loadError
        if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data.cycle_start) ||
            !["invited_users", "verified_users", "exclusive_count", "premium_count", "level_unlocked", "reward_naira"]
              .every((key) => Number.isSafeInteger(data[key]) && data[key] >= 0) ||
            data.level_unlocked < 1 || data.level_unlocked > 4) {
          throw new Error("Invalid rewards summary")
        }
        if (active) setSummary(data)
      } catch (loadError) {
        console.error("Rewards load failed:", loadError)
        if (active) { setSummary(null); setError("Could not load your rewards. Please try again.") }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [retry])

  useEffect(() => {
    if (!showDetails || targetLevel === null) return
    const frame = requestAnimationFrame(() => document.getElementById(`reward-level-${targetLevel}`)?.scrollIntoView({ behavior: "smooth", block: "start" }))
    return () => cancelAnimationFrame(frame)
  }, [showDetails, targetLevel])

  const levels = [
    { level: 2, amount: 20000, detail: "Refer 3 friends and family to Exclusive (₦20,000/year) or 6 to Premium (₦10,000/year) within the same cycle to unlock ₦20,000." },
    { level: 3, amount: 40000, detail: "Refer 6 friends and family to Exclusive (₦20,000/year) or 12 to Premium (₦10,000/year) within the same cycle to unlock ₦40,000." },
    { level: 4, amount: 60000, detail: "Refer 9 friends and family to Exclusive (₦20,000/year) or 18 to Premium (₦10,000/year) within the same cycle to unlock ₦60,000. Earn an extra ₦20,000 for every additional 3 Exclusive referrals in the same cycle." },
  ]
  const cycleLabel = summary
    ? new Intl.DateTimeFormat("en-NG", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${summary.cycle_start}T00:00:00Z`))
    : ""
  return (
    <div className="mx-auto w-full max-w-[1050px] pb-8">
      <header className="relative overflow-hidden rounded-t-[22px] bg-[#fbf2df] px-6 py-10 sm:px-9 sm:py-12">
        <div aria-hidden="true" className="absolute -right-10 -top-20 h-52 w-52 rounded-full border-[28px] border-[#e5f3ed]" />
        <div aria-hidden="true" className="absolute right-8 top-7 text-6xl text-[#d99a2b] opacity-70 sm:right-16">✦</div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#16838a]">More connections, more rewards</p>
        <h1 className="relative mt-3 text-4xl font-bold tracking-[-0.04em] text-[#103e50]">Rewards</h1>
      </header>
      <div className="rounded-b-[22px] bg-white px-5 py-6 shadow-[0_8px_24px_rgba(27,74,72,0.05)] sm:px-8 sm:py-8">
        <div className="flex items-center gap-4">
          <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e6f5f1] text-2xl text-[#147b86]">✦</span>
          <h2 className="text-base font-bold text-[#103e50]">The more you invite, the more you start enjoying rewards</h2>
        </div>
        <p className="mt-4 rounded-xl bg-[#fff7e7] px-4 py-3 text-xs leading-5 text-[#826333]">Sandbox testing only. Verification and payments are simulated; rewards shown are estimates, not real cash or payouts.</p>
        {loading && <p role="status" className="mt-6 text-sm text-[#7892a0]">Loading your rewards…</p>}
        {error && <p role="alert" className="mt-6 text-sm text-red-700">{error} <button type="button" onClick={() => setRetry((value) => value + 1)} className="font-bold underline">Try again</button></p>}
        {summary && <>
          <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Invited users", value: summary.invited_users.toLocaleString(), icon: "↗" },
              { label: "Verified users", value: summary.verified_users.toLocaleString(), icon: "♧" },
              { label: "Level unlocked", value: `Level ${summary.level_unlocked}`, icon: "★" },
              { label: "Reward earned", value: formatNaira(summary.reward_naira), icon: "✧" },
            ].map((item, index) => <div key={item.label} className="flex items-center gap-3 rounded-xl bg-[#f7fbfa] p-3">
              <span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl ${index % 2 ? "bg-[#fff0cd] text-[#d99a2b]" : "bg-[#dff2ef] text-[#16838a]"}`}>{item.icon}</span>
              <div><p className="text-lg font-bold text-[#103e50]">{item.value}</p><p className="text-xs text-[#7892a0]">{item.label}</p></div>
            </div>)}
          </div>
          <p className="mt-3 text-xs leading-5 text-[#7892a0]">Invited and verified users are all-time totals. Level and estimated reward are for {cycleLabel}. This cycle: {summary.exclusive_count} Exclusive, {summary.premium_count} Premium.</p>
        </>}
        <div className="mt-10">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#16838a]">Reward levels</p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-[#103e50]">Your Journey to Bigger Rewards</h2>
          <p className="mt-2 text-sm text-[#7892a0]">Start at Level 1. Move on to the next level to start enjoying rewards.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {levels.map(({ level, amount }) => <article key={level} className="rounded-[16px] border border-[#d6e8e5] bg-[#fbfdfc] p-5">
              <span aria-hidden="true" className={`flex h-11 w-11 items-center justify-center rounded-full text-xl ${level === 3 ? "bg-[#dff2ef] text-[#16838a]" : "bg-[#fff0cd] text-[#d99a2b]"}`}>{level === 3 ? "★" : "✧"}</span>
              <h3 className="mt-3 text-lg font-bold text-[#103e50]">Level {level}</h3>
              <p className="mt-1 text-sm leading-5 text-[#7892a0]">Claim {formatNaira(amount)} and more into your bank account.</p>
              <a href={`#reward-level-${level}`} onClick={(event) => { event.preventDefault(); setShowDetails(true); setTargetLevel(level) }} className="mt-4 inline-block text-xs font-bold text-[#147b86] underline-offset-2 hover:underline">Learn more <span className="sr-only">about Level {level}</span> →</a>
            </article>)}
          </div>
          <div className="mt-6 text-center">
            <button type="button" aria-expanded={showDetails} aria-controls="reward-level-details" onClick={() => { setShowDetails((value) => !value); setTargetLevel(null) }} className="rounded-xl bg-[#dff2ef] px-7 py-3 text-sm font-bold text-[#147b86] hover:bg-[#d2ebe6]">{showDetails ? "Hide level information" : "Learn more"} <span aria-hidden="true">{showDetails ? "↑" : "↓"}</span></button>
          </div>
          {showDetails && <section id="reward-level-details" className="mt-8">
            <h2 className="text-lg font-bold text-[#103e50]">Level information</h2>
            <p className="mt-1 text-xs leading-5 text-[#7892a0]">The monthly cycle runs from the 1st to the 29th; qualifications on the 30th or 31st count in the next cycle. T&amp;Cs apply.</p>
            <div className="mt-4 space-y-3">
              {levels.map(({ level, detail }) => <article id={`reward-level-${level}`} key={level} className="scroll-mt-24 rounded-xl border border-[#e0ecea] bg-[#f7fbfa] p-4">
                <h3 className="font-bold text-[#103e50]">Level {level} details</h3>
                <p className="mt-2 text-sm leading-6 text-[#7892a0]">{detail}</p>
              </article>)}
            </div>
            <p className="mt-4 text-xs leading-5 text-[#7892a0]">Each referred account must complete a sandbox NIN check and a confirmed test payment. Premium and Exclusive counts are separate; the highest level applies. No real cash can be claimed from test activity.</p>
          </section>}
        </div>
      </div>
    </div>
  )
}

async function referralRequest(body: { action: "details" } | { action: "send"; email: string }) {
  const { data, error } = await supabase.functions.invoke("referral", { body })
  if (error) {
    if (error.context instanceof Response) {
      try {
        const response = await error.context.json()
        if (typeof response?.error === "string") throw new Error(response.error)
      } catch (parseError) {
        if (parseError instanceof Error && !(parseError instanceof SyntaxError)) throw parseError
      }
    }
    throw new Error("Could not contact the invitation service. Please try again.")
  }
  return data
}

function ReferralPage() {
  const [details, setDetails] = useState<{ referralId: string; inviteUrl: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [retry, setRetry] = useState(0)
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError("")
    referralRequest({ action: "details" }).then((data) => {
      if (!/^\d{3,}$/.test(data?.referralId) || typeof data?.inviteUrl !== "string") throw new Error("Invalid referral details")
      const url = new URL(data.inviteUrl)
      if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid referral link")
      if (active) setDetails({ referralId: data.referralId, inviteUrl: url.toString() })
    }).catch((err) => {
      console.error("Referral details failed:", err)
      if (active) setLoadError("Could not load your referral link.")
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [retry])

  const copyLink = async () => {
    if (!details) return
    setError("")
    setMessage("")
    try {
      await navigator.clipboard.writeText(details.inviteUrl)
      setMessage("Invite link copied.")
    } catch (err) {
      console.error("Copy referral link failed:", err)
      setError("Could not copy the link. Select the link and copy it manually.")
    }
  }
  const sendInvite = async (event: React.FormEvent) => {
    event.preventDefault()
    setSending(true)
    setError("")
    setMessage("")
    try {
      const data = await referralRequest({ action: "send", email: email.trim() })
      if (data?.sent !== true) throw new Error("Unexpected invitation response")
      setEmail("")
      setOpen(false)
      setMessage("Invitation sent.")
    } catch (err) {
      console.error("Referral invitation failed:", err)
      setError(err instanceof Error ? err.message : "Could not send your invitation.")
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1050px] pb-8">
      <section className="overflow-hidden rounded-[22px] bg-[#117981] text-white">
        <div className="relative overflow-hidden px-6 py-9 sm:px-9 sm:py-11">
          <div aria-hidden="true" className="absolute -right-12 -top-20 h-56 w-56 rounded-full border-[30px] border-white/10" />
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#c2e9e3]">A little more connection</p>
          <h1 className="relative mt-3 text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Refer a Friend</h1>
          <p className="relative mt-3 max-w-lg text-sm leading-6 text-[#ddf3ef]">Share Courtium with your friends and family. Meaningful connections are better together.</p>
        </div>
        <div className="mx-1 mb-1 rounded-[18px] bg-[#f7fbfa] p-5 text-[#183d4d] sm:p-7">
          {loading && <p role="status" className="text-sm text-[#7892a0]">Loading your referral link…</p>}
          {loadError && <p role="alert" className="text-sm text-red-700">{loadError} <button type="button" className="font-bold underline" onClick={() => setRetry((value) => value + 1)}>Try again</button></p>}
          {details && <>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold text-[#147b86]">Your Referral ID</span>
              <span className="rounded-full bg-[#fff0cd] px-5 py-2 text-sm font-bold text-[#315b58]">{details.referralId}</span>
            </div>
            <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1.4fr)_minmax(180px,1fr)]">
              <div>
                <label htmlFor="referral-link" className="block text-sm font-bold">Copy your invite link to send to F&amp;F</label>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input id="referral-link" readOnly value={details.inviteUrl} onFocus={(event) => event.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border border-[#d6e4e3] bg-white px-4 py-3 text-sm text-[#315b58]" />
                  <button type="button" onClick={() => void copyLink()} className="min-h-12 rounded-xl bg-[#0d6d75] px-7 text-sm font-bold text-white hover:bg-[#095c63]">Copy link</button>
                </div>
                <button type="button" aria-expanded={open} aria-controls="referral-email-form" onClick={() => { setOpen((value) => !value); setError(""); setMessage("") }} className="mt-4 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl bg-[#dff2ef] px-4 text-left text-sm font-bold text-[#235761] hover:bg-[#d2ebe6]">
                  <span><span aria-hidden="true" className="mr-3">✉</span>Click here to invite a friend or family via email</span><span aria-hidden="true">{open ? "−" : "+"}</span>
                </button>
              </div>
              <div className="self-center text-center">
                <h2 className="text-xl font-bold leading-6">Meaningful connections are better together.</h2>
                <p className="mt-3 text-sm leading-5 text-[#7892a0]">Invite people you care about to discover Courtium.</p>
              </div>
            </div>
            {open && <form id="referral-email-form" onSubmit={(event) => void sendInvite(event)} className="mt-4 rounded-xl border border-[#dce9e7] bg-white p-4 sm:p-5">
              <label htmlFor="referral-email" className="text-sm font-bold">Enter your friend’s email address</label>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input id="referral-email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} disabled={sending} placeholder="friend@example.com" className="min-w-0 flex-1 rounded-xl border border-[#d6e4e3] px-4 py-3 text-sm" />
                <button type="button" disabled={sending} onClick={() => { setOpen(false); setEmail(""); setError("") }} className="min-h-11 rounded-xl border border-[#147b86] px-6 text-sm font-bold text-[#147b86]">Cancel</button>
                <button type="submit" disabled={sending} className="min-h-11 rounded-xl bg-[#0d6d75] px-7 text-sm font-bold text-white disabled:opacity-50">{sending ? "Sending…" : "Submit"}</button>
              </div>
              <p className="mt-2 text-xs text-[#7892a0]">Submit will send the create account link to your friend’s email.</p>
            </form>}
            {message && <p role="status" className="mt-4 text-sm text-[#147b86]">{message}</p>}
            {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
          </>}
        </div>
      </section>
      <section className="mt-2 rounded-[20px] bg-[#f9efdc] p-5 sm:p-7">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#16838a]">How it works</p>
        <h2 className="mt-2 text-2xl font-bold text-[#183d4d]">It’s simple.</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ["01", "Share your link", "Copy your personal invite link or send it by email."],
            ["02", "They discover Courtium", "Your friend can start the signup journey."],
            ["03", "Make connections", "Share the community with people you care about."],
          ].map(([number, title, text]) => <div key={number} className="rounded-xl bg-white p-4"><span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#dff2ef] text-xs font-bold text-[#147b86]">{number}</span><h3 className="mt-3 text-sm font-bold text-[#183d4d]">{title}</h3><p className="mt-1 text-xs leading-5 text-[#7892a0]">{text}</p></div>)}
        </div>
      </section>
    </div>
  )
}

function ProfilePage({
  onPhoto,
  onQuestionnaire,
  onRecommendations,
}: {
  onPhoto: () => void
  onQuestionnaire: () => void
  onRecommendations: () => void
}) {
  const {
    authUserId, firstName, surname, gender, dateOfBirth, age, profilePhoto,
    selectedPlan, questionnaireComplete, questionnaireLocation, questionnaireOrigin,
    questionnaireReligion, partnerReligionPreference, preferredPartnerReligion,
    preferredPartnerAgeRange, questionnaireAdditionalAnswers, lockedUntil,
  } = useProgress()
  const [section, setSection] = useState<"about" | "values">("about")
  const [verification, setVerification] = useState<"loading" | "verified" | "unverified" | "error">("loading")
  const [retry, setRetry] = useState(0)
  const [paymentStatus, setPaymentStatus] = useState<
    | { state: "loading" | "none" | "error" }
    | { state: "confirmed"; planName: string; expiresAt: string }
  >({ state: "loading" })
  const [paymentRetry, setPaymentRetry] = useState(0)
  const fullName = [firstName, surname].filter(Boolean).join(" ") || "Courtium member"
  const initials = [firstName, surname].filter(Boolean).map((part) => part.charAt(0).toUpperCase()).join("") || "C"
  const lockDate = lockedUntil ? new Date(lockedUntil) : null
  const isLocked = !!lockDate && !Number.isNaN(lockDate.getTime()) && lockDate.getTime() > Date.now()
  const answers = ADDITIONAL_QUESTIONNAIRE_QUESTIONS
    .filter((question) => {
      if (question.showWhen) {
        const answer = questionnaireAdditionalAnswers[question.showWhen.questionId]
        if (typeof answer !== "string" || !question.showWhen.values.includes(answer)) return false
      }
      const answer = questionnaireAdditionalAnswers[question.id]
      return Array.isArray(answer) ? answer.length > 0 : typeof answer === "string" && !!answer.trim()
    })
    .map((question) => ({
      label: question.text,
      value: Array.isArray(questionnaireAdditionalAnswers[question.id])
        ? questionnaireAdditionalAnswers[question.id].join(", ")
        : questionnaireAdditionalAnswers[question.id],
    }))
  const details = section === "about"
    ? [
        { label: "First name", value: firstName },
        { label: "Surname", value: surname },
        { label: "Gender", value: gender },
        { label: "Date of birth", value: dateOfBirth },
        { label: "Location", value: [questionnaireLocation.state, questionnaireLocation.localGovernment].filter(Boolean).join(", ") },
        { label: "State of origin", value: [questionnaireOrigin.state, questionnaireOrigin.localGovernment].filter(Boolean).join(", ") },
      ]
    : [
        { label: "Religion", value: questionnaireReligion },
        { label: "Partner religion preference", value: partnerReligionPreference },
        ...(partnerReligionPreference.toLowerCase() === "yes" ? [{ label: "Preferred partner religion", value: preferredPartnerReligion }] : []),
        { label: "Preferred partner age", value: preferredPartnerAgeRange },
        ...answers,
      ]

  useEffect(() => {
    let active = true
    if (!authUserId) {
      setVerification("error")
      return
    }
    setVerification("loading")
    supabase.from("sandbox_identity_verifications").select("user_id").eq("user_id", authUserId).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          console.error("Profile verification status load failed:", error)
          setVerification("error")
        } else {
          setVerification(data ? "verified" : "unverified")
        }
      }, (error) => {
        if (!active) return
        console.error("Profile verification status load failed:", error)
        setVerification("error")
      })
    return () => { active = false }
  }, [authUserId, retry])

  useEffect(() => {
    let active = true
    if (!authUserId) {
      setPaymentStatus({ state: "error" })
      return
    }
    setPaymentStatus({ state: "loading" })
    const loadPaymentStatus = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("paystack-test", {
          body: { action: "membership-status" },
        })
        if (error) throw error
        if (data?.status === "none") {
          if (active) setPaymentStatus({ state: "none" })
        } else if (
          data?.status === "confirmed" &&
          isPaymentPlanName(data.planName) &&
          typeof data.expiresAt === "string" && Number.isFinite(Date.parse(data.expiresAt))
        ) {
          if (active) setPaymentStatus({ state: "confirmed", planName: data.planName, expiresAt: data.expiresAt })
        } else {
          throw new Error("Invalid test membership status")
        }
      } catch (error) {
        if (!active) return
        console.error("Test membership status load failed:", error)
        setPaymentStatus({ state: "error" })
      }
    }
    void loadPaymentStatus()
    return () => { active = false }
  }, [authUserId, paymentRetry])

  return (
    <div className="mx-auto w-full max-w-[1050px] pb-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#598b8c]">Your space / Profile</p>
          <h1 className="mt-2 text-[28px] font-bold tracking-[-0.045em] text-[#183d4d] sm:text-[34px]">A little more about you<span className="text-[#2d8e88]">.</span></h1>
          <p className="mt-1 text-sm leading-6 text-[#7892a0]">The details that help us get to know the real you.</p>
        </div>
        <button type="button" onClick={onQuestionnaire} className="min-h-11 rounded-xl border border-[#b8d5d4] bg-white px-4 text-sm font-bold text-[#147b86] transition hover:border-[#147b86] hover:bg-[#f4fbfa]">
          {questionnaireComplete ? "View questionnaire" : "Continue questionnaire"} <span aria-hidden="true">↗</span>
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(250px,1fr)]">
        <div className="flex min-w-0 flex-col gap-5 lg:contents">
          <section className="overflow-hidden rounded-[22px] border border-[#d7e5e3] bg-white shadow-[0_8px_24px_rgba(27,74,72,0.04)] lg:col-start-1 lg:row-start-1">
            <div className="relative h-28 overflow-hidden bg-[#cfe5df] sm:h-36" style={{ background: "radial-gradient(circle at 85% 20%, #f5eee1 0, transparent 36%), linear-gradient(120deg, #c4ddd6, #e4efdf 58%, #f4ede0)" }}>
              <span aria-hidden="true" className="absolute -right-7 -top-20 h-52 w-52 rounded-full border border-white/40" />
              <span aria-hidden="true" className="absolute right-8 top-2 h-40 w-40 rounded-full border border-white/40" />
              <span className="absolute left-5 top-5 rounded-full border border-white/70 bg-white/50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#3d7571] sm:left-7">Your Courtium profile</span>
            </div>
            <div className="relative px-5 pb-6 sm:px-7 sm:pb-7">
              <div className="-mt-12 flex flex-wrap items-end justify-between gap-3">
                <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-[22px] border-4 border-white bg-[#e6f3f0] text-3xl font-bold text-[#458681] shadow-md sm:h-28 sm:w-28">
                  {profilePhoto ? <img src={profilePhoto} alt={`${fullName}'s profile`} className="h-full w-full object-cover" /> : <span aria-label="No profile photo">{initials}</span>}
                </div>
                <button type="button" onClick={onPhoto} className="min-h-10 rounded-xl border border-[#d4e4e1] px-4 text-xs font-bold text-[#147b86] transition hover:bg-[#edf8f5]">
                  {profilePhoto ? "Change photo" : "Add a photo"} <span aria-hidden="true">↗</span>
                </button>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <h2 className="break-words text-2xl font-bold tracking-[-0.04em] text-[#183d4d]">{fullName}</h2>
                {verification === "verified" && <SandboxVerifiedBadge />}
              </div>
              <p className="mt-1 text-sm text-[#7892a0]">
                {[typeof age === "number" ? `${age} years old` : "", questionnaireLocation.state].filter(Boolean).join(" · ") || "Add your details through the questionnaire"}
              </p>
              {verification === "loading" && <p className="mt-3 text-xs text-[#7892a0]" role="status">Checking verification status…</p>}
              {verification === "error" && <p role="alert" className="mt-3 text-xs text-red-700">Could not check verification. <button type="button" onClick={() => setRetry((value) => value + 1)} className="font-bold underline">Try again</button></p>}
              {verification === "unverified" && <p className="mt-3 text-xs text-[#7892a0]">Identity verification is requested when you open recommendations.</p>}
              <div className="mt-6 flex flex-wrap gap-2 border-t border-[#edf3f1] pt-5">
                <span className="rounded-full bg-[#f2f7f5] px-3 py-1.5 text-xs font-semibold text-[#557873]">{questionnaireComplete ? "Questionnaire complete" : "Questionnaire in progress"}</span>
                <span className="rounded-full bg-[#f7f4ec] px-3 py-1.5 text-xs font-semibold text-[#887a5b]">{selectedPlan?.name || "No plan selected"}</span>
              </div>
            </div>
          </section>

          <section className="rounded-[22px] border border-[#d7e5e3] bg-white p-5 shadow-[0_8px_24px_rgba(27,74,72,0.04)] sm:p-6 lg:col-start-1 lg:row-start-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8baa9f]">The details</p>
                <h2 className="mt-1 text-xl font-bold tracking-[-0.03em] text-[#183d4d]">Your story so far</h2>
                <p className="mt-1 text-xs leading-5 text-[#7892a0]">A snapshot of what you have shared with us.</p>
              </div>
              <button type="button" onClick={onQuestionnaire} className="text-xs font-bold text-[#147b86] hover:underline">Open questionnaire <span aria-hidden="true">→</span></button>
            </div>
            <div className="mt-5 flex gap-1 rounded-xl bg-[#f1f7f5] p-1" aria-label="Profile sections">
              {([["about", "About me"], ["values", "Values & preferences"]] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)} className={`min-h-10 flex-1 rounded-lg px-3 text-xs font-bold transition ${section === id ? "bg-white text-[#147b86] shadow-sm" : "text-[#7892a0] hover:text-[#147b86]"}`}>{label}</button>
              ))}
            </div>
            <dl className="mt-4 grid gap-2 sm:grid-cols-2">
              {details.map(({ label, value }) => (
                <div key={label} className="min-w-0 rounded-xl bg-[#f8fbfa] px-4 py-3.5">
                  <dt className="text-[11px] font-semibold leading-4 text-[#8aa39d]">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-bold text-[#315b58]">{value || "Not added yet"}</dd>
                </div>
              ))}
            </dl>
            {isLocked && <p className="mt-4 text-xs leading-5 text-[#8b7954]">Questionnaire responses are locked until {lockDate!.toLocaleDateString()}.</p>}
          </section>
        </div>

        <aside className="flex flex-col gap-5 lg:contents">
          <section className="rounded-[22px] border border-[#d7e5e3] bg-white p-5 shadow-[0_8px_24px_rgba(27,74,72,0.04)] sm:p-6 lg:col-start-2 lg:row-start-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8baa9f]">Your journey</p>
            <h2 className="mt-1 text-lg font-bold tracking-[-0.03em] text-[#183d4d]">A profile with purpose</h2>
            <p className="mt-2 text-xs leading-5 text-[#7892a0]">A few thoughtful steps help you make meaningful connections.</p>
            <div className="mt-5 space-y-3">
              {[
                { title: "Profile photo", text: profilePhoto ? "Photo added" : "Add a photo", done: !!profilePhoto, action: onPhoto },
                { title: "Your questionnaire", text: questionnaireComplete ? "Completed" : "Continue your answers", done: questionnaireComplete, action: onQuestionnaire },
                { title: "Identity", text: verification === "verified" ? "Test verified" : verification === "unverified" ? "Verify via recommendations" : verification === "loading" ? "Checking status…" : "Status unavailable", done: verification === "verified", action: onRecommendations, disabled: !questionnaireComplete || verification === "error" || verification === "loading" },
              ].map((item) => (
                <button key={item.title} type="button" onClick={item.action} disabled={item.disabled} className="flex w-full items-center gap-3 rounded-xl border border-[#edf3f1] p-3 text-left transition hover:border-[#b8d9d3] hover:bg-[#f8fcfb] disabled:cursor-not-allowed disabled:opacity-60">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${item.done ? "bg-[#dff2e9] text-[#268877]" : "bg-[#f3f6f3] text-[#9aada5]"}`} aria-hidden="true">{item.done ? "✓" : "○"}</span>
                  <span className="min-w-0 flex-1"><span className="block text-xs font-bold text-[#315b58]">{item.title}</span><span className="mt-1 block text-[11px] text-[#8aa39d]">{item.text}</span></span>
                  <span aria-hidden="true" className="text-[#8daaa4]">→</span>
                </button>
              ))}
            </div>
            {!questionnaireComplete && <p className="mt-3 text-[11px] leading-5 text-[#8aa39d]">Complete your questionnaire to open recommendations.</p>}
          </section>

          <div className="flex flex-col gap-5 lg:col-start-2 lg:row-start-2">
          <section className="rounded-[22px] border border-[#e7e0d1] bg-[#fbf8f0] p-5 shadow-[0_8px_24px_rgba(27,74,72,0.04)] sm:p-6">
            <div className="flex items-center gap-2 text-[#a08759]"><ShieldCheckIcon color="#a08759" /><p className="text-[10px] font-bold uppercase tracking-[0.16em]">Thoughtfully shared</p></div>
            <h2 className="mt-3 text-base font-bold text-[#514a38]">Your details matter</h2>
            <p className="mt-2 text-xs leading-5 text-[#887f6d]">Visible recommendations can see profile details and questionnaire responses. Your date of birth is shown to them as age, not as a full date.</p>
            <details className="mt-4 border-t border-[#eae3d5] pt-3 text-xs text-[#746e5f]">
              <summary className="cursor-pointer font-bold text-[#806d4a]">What is shared? <span aria-hidden="true">↓</span></summary>
              <p className="mt-2 leading-5">Your name, photo, age, location, origin and questionnaire responses can appear on your recommendation profile. Your photo is stored using a public link.</p>
            </details>
          </section>
          <section className="flex-1 rounded-[22px] border border-[#d7e5e3] bg-white p-5 shadow-[0_8px_24px_rgba(27,74,72,0.04)] sm:p-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8baa9f]">Selected membership</p>
            <h2 className="mt-2 text-lg font-bold text-[#183d4d]">{selectedPlan?.name || "No plan selected"}</h2>
            <p className="mt-1 text-xs leading-5 text-[#7892a0]">Plan selection is shown here; test payments do not establish live membership.</p>
            <div className="mt-4 border-t border-[#edf3f1] pt-4">
              {paymentStatus.state === "loading" && <p role="status" className="text-xs text-[#7892a0]">Checking test payment date…</p>}
              {paymentStatus.state === "none" && <p className="text-xs leading-5 text-[#7892a0]">No confirmed test payment yet.</p>}
              {paymentStatus.state === "error" && <p role="alert" className="text-xs text-red-700">Could not check your test payment date. <button type="button" onClick={() => setPaymentRetry((value) => value + 1)} className="font-bold underline">Try again</button></p>}
              {paymentStatus.state === "confirmed" && (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8baa9f]">Test renewal due</p>
                  <p className="mt-1 text-sm font-bold text-[#315b58]">{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(paymentStatus.expiresAt))}</p>
                  <p className="mt-1 text-xs leading-5 text-[#7892a0]">{paymentStatus.planName} test payment. Renewal is manual; no automatic charge.</p>
                </>
              )}
            </div>
          </section>
          </div>
        </aside>
      </div>
    </div>
  )
}

function SelfieUploadScreen({
  onSubmit,
  onSkip,
  onSignOut,
}: {
  onSubmit: () => void
  onSkip?: () => void
  onSignOut: () => void
}) {
  const { profilePhoto, setProfilePhoto } = useProgress()
  const [preview, setPreview] = useState<string | null>(profilePhoto ?? null)
  const [file, setFile] = useState<File | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cameraInputRef = useRef<HTMLInputElement | null>(null)
  const uploadInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!file) {
      setPreview(profilePhoto ?? null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [profilePhoto, file])

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0]
    // Reset so selecting the same photo again still fires onChange.
    e.target.value = ""
    if (!selected) return
    setError(null)
    if (!selected.type.startsWith("image/")) {
      setError("Please choose an image file for your selfie.")
      return
    }
    setFile(selected)
  }

  const handleSubmit = async () => {
    setError(null)
    if (!file) {
      setError("Please take or choose a selfie first.")
      return
    }

    setIsSubmitting(true)
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      const user = authData.user
      if (!user) throw new Error("Not signed in")

      const extension = file.name.match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toLowerCase()
      const path = `${user.id}/selfie-${Date.now()}${extension ? `.${extension}` : ""}`
      const { error: uploadError } = await supabase.storage
        .from("selfies")
        .upload(path, file, { contentType: file.type })
      if (uploadError) throw uploadError

      const { data: pub } = supabase.storage.from("selfies").getPublicUrl(path)
      const { data: updatedProfile, error: profileError } = await supabase
        .from(ONBOARDING_TABLE)
        .update({ profile_photo_url: pub.publicUrl, resume_screen: "dashboard" })
        .eq("user_id", user.id)
        .select("user_id")
        .maybeSingle()
      if (profileError) throw profileError
      if (!updatedProfile) throw new Error("Profile could not be updated")

      setProfilePhoto(pub.publicUrl)
      onSubmit()
    } catch (err) {
      console.error("selfie upload failed:", err)
      setError("We couldn't save your selfie. Check your connection and try again, or choose another image.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-screen">
      <DashboardScreen onSignOut={onSignOut} />

      <div className="fixed inset-0 z-40 overflow-y-auto bg-[#49626b]/55 px-3 py-4">
        <section
          className="mx-auto my-auto w-full max-w-[540px] rounded-[18px] bg-white px-6 py-8 shadow-[0_18px_50px_rgba(25,47,54,0.2)]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="selfie-title"
        >
          <div className="text-center">
            <h2 id="selfie-title" className="text-[20px] font-bold text-[#183d4d]">
              Upload a selfie to complete your profile
            </h2>
            <p className="mt-2 text-sm text-[#708a99]">
              This helps us verify profiles in the community. Please use a clear front-facing photo.
            </p>
          </div>

          <div className="mt-6 flex flex-col items-center gap-4">
            <div
              className="h-[200px] w-[200px] rounded-md overflow-hidden border border-[#dbecec] bg-[#f8fbfb] flex items-center justify-center"
              aria-hidden
            >
              {preview ? (
                <img
                  src={preview}
                  alt="Selfie preview"
                  className="h-full w-full object-cover"
                  onError={() => setError("This image can't be previewed. Please take another photo or choose a JPEG or PNG.")}
                />
              ) : (
                <div className="px-4 text-sm text-[#7892a0]">No selfie yet</div>
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={onInputChange}
                className="hidden"
              />
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                onChange={onInputChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={isSubmitting}
                className="rounded-md bg-[#147b86] px-4 py-2 text-sm font-bold text-white hover:bg-[#106b73]"
              >
                {file ? "Retake photo" : "Take photo"}
              </button>

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="rounded-md border border-[#147b86] px-4 py-2 text-sm font-bold text-[#147b86] hover:bg-[#eefafa]"
                disabled={isSubmitting}
              >
                Choose from gallery
              </button>
            </div>

            <div className="w-full mt-2">
              <button
                type="button"
                onClick={handleSubmit}
                className="w-full rounded-md bg-[#147b86] px-4 py-3 text-sm font-bold text-white hover:bg-[#106b73]"
                disabled={isSubmitting || !file}
              >
                {isSubmitting ? "Uploading…" : "Submit"}
              </button>

              <button
                type="button"
                onClick={() => onSkip?.()}
                disabled={isSubmitting}
                className="mt-3 w-full rounded-md border border-[#d0dfe4] px-4 py-3 text-sm text-[#21495a] bg-white"
              >
                Skip for now
              </button>
            </div>

            {error && <p role="alert" className="mt-2 text-sm text-[#DC2626]">{error}</p>}
            <p className="mt-3 text-xs text-[#8aa0aa] text-center">
              By submitting, you confirm this photo is of you and may be used for verification.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

function IdentityVerificationOverlay({
  onCancel,
  onContinue,
}: {
  onCancel: () => void
  onContinue: () => void
}) {
  const { setDateOfBirth, setAge } = useProgress()
  const [nin, setNin] = useState("")
  const [isVerifying, setIsVerifying] = useState(false)
  const [error, setError] = useState("")
  const [outcome, setOutcome] = useState<"input" | "verified" | "not_found" | "correction_required" | "age_blocked">("input")

  const verifyNin = async () => {
    setError("")
    if (!/^\d{11}$/.test(nin)) {
      setError("Enter an 11-digit NIN.")
      return
    }

    setIsVerifying(true)
    try {
      const request = supabase.functions.invoke("verify-nin", {
        body: {
          nin,
          consent: {
            confirmed: true,
            documentVersion: NIN_CONSENT_DOCUMENT_VERSION,
            noticeVersion: NIN_CONSENT_NOTICE_VERSION,
          },
        },
      })
      setNin("")
      const { data, error: verificationError } = await request
      if (verificationError) throw verificationError
      if (data?.outcome === "not_found" || data?.outcome === "correction_required" || data?.outcome === "age_blocked") {
        setOutcome(data.outcome)
      } else if (data?.outcome === "verified" || data?.verified === true) {
        setOutcome("verified")
      } else {
        setError(typeof data?.error === "string" ? data.error : "We couldn't verify your identity. Please try again.")
      }
    } catch (verificationError) {
      console.error("NIN verification failed:", verificationError)
      setError("We couldn't verify your NIN right now. Please try again.")
    } finally {
      setIsVerifying(false)
    }
  }

  const confirmCorrection = async () => {
    setError("")
    setIsVerifying(true)
    try {
      const { data, error: confirmationError } = await supabase.functions.invoke("verify-nin", {
        body: { action: "confirm-dob" },
      })
      if (confirmationError) throw confirmationError
      if (data?.outcome === "verified" && typeof data.correctedDob === "string" && getAge(data.correctedDob) !== null) {
        setDateOfBirth(data.correctedDob)
        setAge(getAge(data.correctedDob))
        onContinue()
      } else if (data?.outcome === "age_blocked") {
        setOutcome("age_blocked")
      } else if (data?.outcome === "retry" && typeof data.error === "string") {
        setOutcome("input")
        setError(data.error)
      } else {
        throw new Error("Unexpected date correction response")
      }
    } catch (confirmationError) {
      console.error("NIN date correction failed:", confirmationError)
      setError("We couldn't update your date of birth. Please try again.")
    } finally {
      setIsVerifying(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#173744]/60 px-4 py-6">
      <section
        className="max-h-[calc(100dvh-3rem)] w-full max-w-[500px] overflow-y-auto rounded-[20px] border border-[#d9e3e7] bg-white p-6 shadow-[0_24px_70px_rgba(20,70,74,0.25)] sm:p-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby="identity-verification-title"
      >
        {outcome === "input" ? <>
        <h1 id="identity-verification-title" className="text-xl font-bold text-[#183d4d]">
          Verify your Identity
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#7892a0]">
          Your NIN will not be stored. Dojah sandbox checks retain a secure fingerprint to prevent duplicates.
        </p>
        <p className="mt-2 text-xs text-[#7892a0]">
          Sandbox testing only: use a test number, not your real NIN. The check may be bypassed for recommendation testing. This does not verify a real identity.
        </p>
        <label htmlFor="recommendation-nin" className="mt-6 block text-sm font-semibold text-[#1c4050]">
          National Identification Number (NIN)
        </label>
        <input
          id="recommendation-nin"
          autoFocus
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={11}
          value={nin}
          disabled={isVerifying}
          onChange={(event) => {
            setError("")
            setNin(event.target.value.replace(/\D/g, "").slice(0, 11))
          }}
          className="mt-2 h-12 w-full rounded-xl border border-[#c8d8da] bg-[#f8fbfb] px-4 text-sm tracking-[0.2em] text-[#183d4d] outline-none focus:border-[#147b86] focus:ring-2 focus:ring-[#147b86]/15"
          aria-describedby={error ? "nin-error" : undefined}
        />
        {error && <p id="nin-error" role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={isVerifying}
            className="h-11 rounded-xl border border-[#147b86] px-5 text-sm font-bold text-[#147b86] hover:bg-[#eefafa] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void verifyNin()}
            disabled={isVerifying || nin.length !== 11}
            className="h-11 rounded-xl bg-[#147b86] px-5 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-50"
          >
            {isVerifying ? "Verifying…" : "Verify"}
          </button>
        </div>
        </> : <>
          <h1 id="identity-verification-title" className="text-xl font-bold text-[#183d4d]">
            {outcome === "verified" ? "Validation successful" : outcome === "not_found" ? "Error verifying Identity" : "Date of birth"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#7892a0]" role={outcome === "verified" ? "status" : "alert"}>
            {outcome === "verified" && "Sandbox validation successful. This is not proof of identity."}
            {outcome === "not_found" && "Error verifying Identity, please re-confirm your NIN."}
            {outcome === "correction_required" && "Your date of birth on NIN does not match your profile, your profile will be updated."}
            {outcome === "age_blocked" && "Your date of birth on NIN does not match your profile, please return to Courtium once you are at least 25 years old."}
          </p>
          {outcome === "correction_required" && <p className="mt-2 text-xs leading-5 text-[#7892a0]">Sandbox test only: the mock date will replace the date on this test profile.</p>}
          {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            {outcome === "correction_required" && <button type="button" onClick={onCancel} disabled={isVerifying} className="h-11 rounded-xl border border-[#147b86] px-5 text-sm font-bold text-[#147b86] hover:bg-[#eefafa] disabled:opacity-50">Cancel</button>}
            <button type="button" disabled={isVerifying} onClick={() => {
              if (outcome === "verified") onContinue()
              else if (outcome === "not_found") { setError(""); setOutcome("input") }
              else if (outcome === "correction_required") void confirmCorrection()
              else onCancel()
            }} className="h-11 rounded-xl bg-[#147b86] px-5 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-50">
              {isVerifying ? "Updating…" : outcome === "verified" ? "Continue" : "Okay"}
            </button>
          </div>
        </>}
      </section>
    </div>
  )
}

function RecommendationAvatar({ recommendation }: { recommendation: RecommendationRecord }) {
  return recommendation.profile_photo_url ? (
    <img src={recommendation.profile_photo_url} alt="" className="h-14 w-14 shrink-0 rounded-full border border-[#d9e3e7] bg-[#e8f3f4] object-cover sm:h-16 sm:w-16" />
  ) : (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#d9e3e7] bg-[#e8f3f4] text-[#147b86] sm:h-16 sm:w-16" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-9 w-9"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6H4Z" /></svg>
    </span>
  )
}

function RecommendationPage({
  onBack,
  onBookDate,
}: {
  onBack: () => void
  onBookDate: (recommendation: RecommendationRecord) => void
}) {
  const { gender } = useProgress()
  const [recommendations, setRecommendations] = useState<RecommendationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const mountedRef = useRef(true)
  const [confirmation, setConfirmation] = useState<{
    action: "accept" | "decline"
    recommendation: RecommendationRecord
  } | null>(null)

  const refresh = async () => {
    const data = await loadMyRecommendations()
    setRecommendations(data)
  }

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  useEffect(() => {
    let active = true
    const loadRecommendations = async () => {
      try {
        const data = await loadMyRecommendations()
        if (active) setRecommendations(data)
      } catch (loadError) {
        console.error("Recommendation page load failed:", loadError)
        if (active) setError("We couldn't load your recommendations. Please try again.")
      } finally {
        if (active) setLoading(false)
      }
    }

    loadRecommendations()

    const handleFocus = () => {
      if (active && mountedRef.current) {
        loadRecommendations()
      }
    }

    window.addEventListener("focus", handleFocus)
    return () => {
      active = false
      window.removeEventListener("focus", handleFocus)
    }
  }, [])

  const handleAction = async (
    action: "invite" | "not_interested" | "accept" | "decline",
    recommendation: RecommendationRecord,
  ) => {
    setBusyUserId(recommendation.candidate_user_id)
    setError("")
    try {
      await runRecommendationAction(action, recommendation.candidate_user_id)
      if (action === "accept") {
        onBookDate(recommendation)
        return
      }
      await refresh()
      if (action === "not_interested" || action === "decline") setSelectedUserId(null)
    } catch (actionError) {
      console.error(`Recommendation action (${action}) failed:`, actionError)
      setError(
        actionError instanceof Error
          ? actionError.message
          : "We couldn't complete that action. Please try again.",
      )
      if (actionError?.name === "CompletedActionNotificationError") {
        try {
          await refresh()
        } catch (refreshError) {
          console.error("Recommendation refresh after action failed:", refreshError)
        }
      }
    } finally {
      setBusyUserId(null)
      setConfirmation(null)
    }
  }

  const openRecommendation = async (recommendation: RecommendationRecord) => {
    if (gender.toLowerCase() !== "female" || recommendation.status !== "accepted") {
      setSelectedUserId(recommendation.candidate_user_id)
      return
    }

    setBusyUserId(recommendation.candidate_user_id)
    setError("")
    try {
      const bookings = await loadMyDateBookings()
      if (!mountedRef.current) return
      if (bookings.some((booking) => booking.other_user_id === recommendation.candidate_user_id)) {
        onBookDate(recommendation)
      } else {
        setSelectedUserId(recommendation.candidate_user_id)
      }
    } catch (loadError) {
      console.error("Recommendation date lookup failed:", loadError)
      if (mountedRef.current) setError("We couldn't check your date booking. Please try again.")
    } finally {
      if (mountedRef.current) setBusyUserId(null)
    }
  }

  const isMale = gender.toLowerCase() === "male"
  const selected = recommendations.find((recommendation) => recommendation.candidate_user_id === selectedUserId)
  const selectedName = selected
    ? [selected.first_name, selected.surname].filter(Boolean).join(" ") || "Courtium member"
    : ""
  const answers = selected?.additional_answers ?? {}
  const profileAnswers = selected ? [
    { label: "Where are you located?", answer: [selected.location_state, selected.location_lga].filter(Boolean).join(", ") },
    { label: "What is your state of Origin?", answer: [selected.origin_state, selected.origin_lga].filter(Boolean).join(", ") },
    { label: "What is your religion?", answer: selected.religion },
    { label: "Do you have a strong preference for a partner's religion?", answer: selected.partner_religion_preference },
    ...(selected.partner_religion_preference?.toLowerCase() === "yes"
      ? [{ label: "What is your preferred partner's religion?", answer: selected.preferred_partner_religion }]
      : []),
    { label: "What is the preferred age range you are looking for in a partner?", answer: selected.preferred_partner_age_range },
    ...ADDITIONAL_QUESTIONNAIRE_QUESTIONS
      .filter((question) => {
        if (!question.showWhen) return true
        const answer = answers[question.showWhen.questionId]
        return typeof answer === "string" && question.showWhen.values.includes(answer)
      })
      .map((question) => ({ label: question.text, answer: answers[question.id] })),
  ] : []

  return (
    <div className="mx-auto w-full max-w-[900px] rounded-[18px] border border-[#d9e3e7] bg-white p-4 sm:p-7">
      <button
        type="button"
        onClick={() => {
          if (selected) {
            setSelectedUserId(null)
            void refresh()
          } else {
            onBack()
          }
        }}
        className="mb-4 text-sm font-bold text-[#147b86] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#147b86]"
      >
        {selected ? "← Back to recommendations" : "← Back to dashboard"}
      </button>
      <h1 className="text-2xl font-bold tracking-[-0.03em] text-[#183d4d]">{selected ? "User Profile" : "Recommendations"}</h1>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}
      {loading ? (
        <div className="mt-8 text-sm text-[#7892a0]" role="status">Loading recommendations…</div>
      ) : recommendations.length === 0 ? (
        <section className="mt-6 rounded-[15px] border border-[#d9e3e7] bg-[#f7fafa] p-6 text-sm text-[#7892a0]">
          You don’t have any partner recommendations right now.
        </section>
      ) : !selected ? (
        <div className="mt-6">
          <h2 className="rounded-xl border border-[#d9e3e7] bg-[#f5f8f8] px-5 py-4 text-sm font-bold text-[#183d4d]">Your recommendations</h2>
          <div className="mt-5 space-y-4 sm:space-y-6">
          {recommendations.map((recommendation) => {
            const name = [recommendation.first_name, recommendation.surname].filter(Boolean).join(" ") || "Courtium member"
            return (
              <button
                type="button"
                key={recommendation.candidate_user_id}
                onClick={() => void openRecommendation(recommendation)}
                disabled={!!busyUserId}
                className="flex w-full items-center gap-3 rounded-[14px] border border-[#d9e3e7] bg-white p-4 text-left transition-colors hover:border-[#93c4c6] hover:bg-[#f8fbfb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#147b86] disabled:opacity-50 sm:gap-5 sm:p-5"
                aria-label={`View ${name}'s ${gender.toLowerCase() === "female" && recommendation.status === "accepted" ? "profile or date" : "profile"},${recommendation.sandbox_verified ? " sandbox test verified, not proof of identity," : ""} your fit score ${recommendation.user_fit_score}%`}
              >
                <RecommendationAvatar recommendation={recommendation} />
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-base font-bold text-[#183d4d]">{name}</span>
                  {recommendation.sandbox_verified && <span className="mt-1 inline-block"><SandboxVerifiedBadge /></span>}
                  <span className="mt-1 block text-xs text-[#7892a0]">{busyUserId === recommendation.candidate_user_id ? "Checking your date…" : gender.toLowerCase() === "female" && recommendation.status === "accepted" ? "Click to view profile or date" : "Click to view profile"}</span>
                </div>
                <span className="rounded-full bg-[#e8f3f4] px-3 py-2 text-center text-xs font-bold text-[#147b86]">{recommendation.user_fit_score}% <span className="hidden sm:inline">fit score</span><span className="sm:hidden">fit</span></span>
                <span className="px-1 text-xl text-[#147b86]" aria-hidden="true">›</span>
              </button>
            )
          })}
          </div>
        </div>
      ) : (
        <div className="mt-6">
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#d9e3e7] bg-[#f5f8f8] p-4 sm:gap-6">
            <RecommendationAvatar recommendation={selected} />
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-lg font-bold text-[#183d4d] sm:text-xl">{selectedName}</h2>
              {selected.sandbox_verified && <div className="mt-1"><SandboxVerifiedBadge /></div>}
              <p className="mt-1 text-xs text-[#7892a0]">{typeof selected.age === "number" ? `${selected.age} years old` : "Age unavailable"}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-[#7892a0]">Fit score</p>
              <p className="text-2xl font-bold text-[#147b86]">{selected.user_fit_score}%</p>
            </div>
          </div>
          <h3 className="mt-6 text-sm font-bold text-[#183d4d]">Questionnaire responses</h3>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {profileAnswers.map(({ label, answer }) => (
              <div key={label} className="min-w-0 rounded-lg border border-[#d9e3e7] p-3">
                <dt className="text-xs font-semibold leading-4 text-[#7892a0]">{label}</dt>
                <dd className="mt-2 break-words text-sm font-bold leading-5 text-[#183d4d]">{(Array.isArray(answer) ? answer.join(", ") : answer) || "—"}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            {isMale && selected.status === "new" && (
              <>
                <button type="button" disabled={!!busyUserId} onClick={() => handleAction("not_interested", selected)} className="min-h-11 rounded-lg border border-[#d36a6a] px-6 text-sm font-bold text-[#b34d4d] hover:bg-red-50 disabled:opacity-50">Not Interested</button>
                <button type="button" disabled={!!busyUserId} onClick={() => handleAction("invite", selected)} className="min-h-11 rounded-lg bg-[#147b86] px-6 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-50">{busyUserId ? "Sending…" : "Interested - Send Invite"}</button>
              </>
            )}
            {isMale && selected.status === "invited" && <p className="text-sm font-semibold text-[#4A6B6F]">Invite sent. Waiting for a response.</p>}
            {!isMale && selected.status === "invited" && (
              <>
                <button type="button" disabled={!!busyUserId} onClick={() => setConfirmation({ action: "decline", recommendation: selected })} className="min-h-11 rounded-lg border border-[#d36a6a] px-6 text-sm font-bold text-[#b34d4d] hover:bg-red-50 disabled:opacity-50">Decline Invite</button>
                <button type="button" disabled={!!busyUserId} onClick={() => setConfirmation({ action: "accept", recommendation: selected })} className="min-h-11 rounded-lg bg-[#147b86] px-6 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-50">Accept Invite</button>
              </>
            )}
            {selected.status === "accepted" && <button type="button" onClick={() => onBookDate(selected)} className="min-h-11 rounded-lg bg-[#147b86] px-6 text-sm font-bold text-white hover:bg-[#106b73]">Continue to soft date</button>}
          </div>
        </div>
      )}

      {confirmation && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#173744]/60 px-4 py-6">
          <section
            className="w-full max-w-[420px] rounded-[18px] bg-white p-6 shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="recommendation-confirmation-title"
          >
            <h2 id="recommendation-confirmation-title" className="text-lg font-bold text-[#183d4d]">
              {confirmation.action === "accept"
                ? "Are you sure you want to accept the invite?"
                : "Are you sure you want to decline the invite?"}
            </h2>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmation(null)}
                className="h-10 rounded-xl border border-[#147b86] px-5 text-sm font-bold text-[#147b86]"
              >
                No
              </button>
              <button
                type="button"
                disabled={!!busyUserId}
                onClick={() => handleAction(confirmation.action, confirmation.recommendation)}
                className="h-10 rounded-xl bg-[#147b86] px-5 text-sm font-bold text-white disabled:opacity-50"
              >
                {busyUserId ? "Please wait…" : "Yes"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

type DateBookingRecord = {
  id: string
  status: "pending" | "confirmed"
  proposed_dates: string[]
  proposed_times: string[] | null
  confirmed_date: string | null
  confirmed_time: string | null
  venue_name: string
  venue_address: string | null
  venue_city: string | null
  my_role: "male" | "female"
  other_user_id: string
  other_first_name: string | null
  created_at: string
}

type DateVenue = { id: string; name: string; address: string | null; city: string | null }

async function loadMyDateBookings(): Promise<DateBookingRecord[]> {
  const { data, error } = await supabase.rpc("get_my_date_bookings")
  if (error) throw error
  return (data ?? []) as DateBookingRecord[]
}

async function runDateAction(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("recommendation-action", { body })
  if (error) throw await getDateActionError(error)
  if (data?.error) {
    const failure = new Error(data.error)
    failure.name = data.actionCompleted ? "CompletedActionNotificationError" : "DateActionError"
    throw failure
  }
  return data
}

const toIsoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

const todayInLagos = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value
  return `${part("year")}-${part("month")}-${part("day")}`
}

const formatLongDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })

const formatDateTime = (date: string, time: string | null | undefined) => {
  if (!time) return `${formatLongDate(date)} · Time not specified`
  const [hours, minutes] = time.split(":").map(Number)
  return `${formatLongDate(date)} · ${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "am" : "pm"} WAT`
}

function SoftDateGuidance({ booking, onOpenReport }: { booking: DateBookingRecord; onOpenReport?: () => void }) {
  if (!booking.confirmed_date) return null
  return (
    <section className="mb-5 rounded-[18px] border border-[#d9e3e7] bg-white p-5 sm:p-7">
      <h2 className="text-xl font-bold text-[#183d4d]">Your soft date is confirmed</h2>
      <p className="mt-2 text-sm text-[#7892a0]">Here are a few things to help you prepare for your date with {booking.other_first_name || "your match"}.</p>
      <div className="mt-5 rounded-xl bg-[#e8f4f3] p-4">
        <p className="text-xs font-bold text-[#7892a0]">Soft date</p>
        <p className="mt-1 text-sm font-bold text-[#147b86]">{formatDateTime(booking.confirmed_date, booking.confirmed_time)} · {booking.venue_name}</p>
        <p className="mt-1 text-xs text-[#56727c]">{booking.venue_address || "The specific branch has not been chosen yet."}</p>
      </div>
      <h3 className="mt-6 text-sm font-bold text-[#183d4d]">Soft Date Tips</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#315b68]">
        <li>Meet at the agreed public location.</li>
        <li>Keep your phone charged and accessible.</li>
        <li>Let someone you trust know where you are going.</li>
      </ul>
      <h3 className="mt-6 text-sm font-bold text-[#183d4d]">Possible questions</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#315b68]">
        <li>What does a meaningful relationship look like to you?</li>
        <li>What values matter most to you in a partner?</li>
        <li>What are you building toward in the next few years?</li>
      </ul>
      <div className="mt-6 rounded-xl border border-[#f4d49b] bg-[#fff8ed] p-4 text-sm text-[#315b68]">
        <h3 className="font-bold text-[#cd8525]">Safety reminder</h3>
        <p className="mt-2">If you feel in danger or notice anything unusual, <button type="button" onClick={onOpenReport} className="font-bold text-[#147b86] underline">report a user</button> in Courtium. If you are in immediate danger, contact local emergency services.</p>
      </div>
    </section>
  )
}

type ReportMember = { user_id: string; first_name: string; surname: string | null; profile_photo_url: string | null }
const REPORT_REASONS = ["Inappropriate behaviour", "Harassment", "Safety concern", "Fake identity", "No-show", "Other"]

function ReportUserPage({ onBack }: { onBack: () => void }) {
  const { authUserId } = useProgress()
  const [query, setQuery] = useState("")
  const [member, setMember] = useState<ReportMember | null>(null)
  const [results, setResults] = useState<ReportMember[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState("")
  const [reason, setReason] = useState("")
  const [details, setDetails] = useState("")
  const [evidence, setEvidence] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    let active = true
    setResults([])
    setSearchError("")
    if (member || query.trim().length < 2) {
      setSearching(false)
      return () => { active = false }
    }
    setSearching(true)
    const timer = window.setTimeout(async () => {
      const { data, error: searchFailure } = await supabase.rpc("search_report_members", { p_query: query.trim() })
      if (!active) return
      if (searchFailure) {
        console.error("Member search failed:", searchFailure)
        setSearchError("Could not search members. Please try again.")
      } else setResults((data ?? []) as ReportMember[])
      setSearching(false)
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [query, member])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!member || !reason || !authUserId || busy) {
      setError("Select a member and a reason for your report.")
      return
    }
    if (evidence && (evidence.size > 10 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(evidence.type))) {
      setError("Evidence must be a JPEG, PNG, WebP or PDF up to 10 MB.")
      return
    }
    setBusy(true)
    setError("")
    let path: string | null = null
    try {
      if (evidence) {
        path = `${authUserId}/${crypto.randomUUID()}`
        const { error: uploadError } = await supabase.storage.from("report-evidence").upload(path, evidence, { contentType: evidence.type })
        if (uploadError) { path = null; throw uploadError }
      }
      const { error: submitError } = await supabase.rpc("submit_user_report", {
        p_reported_user_id: member.user_id,
        p_reason: reason,
        p_details: details,
        p_evidence_path: path,
      })
      if (submitError) throw submitError
      setSubmitted(true)
    } catch (failure) {
      console.error("Report submission failed:", failure)
      if (path) {
        const { error: cleanupError } = await supabase.storage.from("report-evidence").remove([path])
        if (cleanupError) console.error("Unsubmitted report evidence cleanup failed:", cleanupError)
      }
      setError("We couldn't confirm your report was submitted. Please try again or contact Courtium for help.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto min-h-[600px] w-full max-w-[900px] rounded-[18px] border border-[#d9e3e7] bg-white p-5 sm:p-10">
      <h1 className="text-2xl font-bold text-[#183d4d]">Report a User</h1>
      {submitted ? (
        <div className="mt-8" role="status">
          <p className="text-sm text-[#315b68]">Your report has been submitted to the Courtium team. Thank you for letting us know.</p>
          <button type="button" onClick={onBack} className="mt-5 font-bold text-[#147b86] underline">Back to dashboard</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-7">
          <div>
            <label htmlFor="report-member" className="block text-sm font-bold text-[#183d4d]">Who are you reporting?</label>
            <input id="report-member" value={query} maxLength={100} onChange={(event) => { setQuery(event.target.value); setMember(null) }} placeholder="Search for a Courtium member" autoComplete="off" className="mt-2 h-11 w-full rounded-lg border border-[#d9e3e7] px-4 text-sm text-[#183d4d] outline-[#147b86]" />
            {member ? <p className="mt-2 text-sm text-[#147b86]">Selected: {member.first_name} {member.surname}</p> : query.trim().length < 2 ? <p className="mt-2 text-xs text-[#7892a0]">Enter at least two characters to search your confirmed-date partners.</p> : (
              <div aria-live="polite" className="mt-2">
                {searching && <p className="text-xs text-[#7892a0]">Searching…</p>}
                {searchError && <p role="alert" className="text-xs text-red-700">{searchError}</p>}
                {!searching && !searchError && results.length === 0 && <p className="text-xs text-[#7892a0]">No confirmed-date partners found.</p>}
                {results.length > 0 && <ul className="max-h-60 overflow-auto rounded-lg border border-[#d9e3e7]">
                  {results.map((result) => <li key={result.user_id}><button type="button" onClick={() => { setMember(result); setQuery(`${result.first_name} ${result.surname || ""}`.trim()) }} className="flex w-full items-center gap-3 p-3 text-left text-sm text-[#183d4d] hover:bg-[#eefafa] focus:bg-[#eefafa]">
                    {result.profile_photo_url ? <img src={result.profile_photo_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e8f3f4] font-bold text-[#147b86]">{result.first_name.charAt(0)}</span>}
                    <span>{result.first_name} {result.surname}</span>
                  </button></li>)}
                </ul>}
              </div>
            )}
          </div>
          <fieldset>
            <legend className="text-sm font-bold text-[#183d4d]">What are you reporting?</legend>
            <p className="mt-1 text-xs text-[#7892a0]">Select one reason.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {REPORT_REASONS.map((item) => <label key={item} className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#d9e3e7] bg-[#f7fafa] p-3 text-sm font-semibold text-[#183d4d]"><input type="radio" name="report-reason" value={item} checked={reason === item} onChange={() => setReason(item)} />{item}</label>)}
            </div>
          </fieldset>
          <div className="grid gap-5 md:grid-cols-[2fr_1fr]">
            <div><label htmlFor="report-details" className="block text-sm font-bold text-[#183d4d]">Describe what happened <span className="font-normal text-[#7892a0]">(optional)</span></label><textarea id="report-details" value={details} onChange={(event) => setDetails(event.target.value)} maxLength={5000} placeholder="Add any details you want Courtium to know." className="mt-2 min-h-28 w-full rounded-lg border border-[#d9e3e7] p-3 text-sm text-[#183d4d] outline-[#147b86]" /></div>
            <div><label htmlFor="report-evidence" className="block text-sm font-bold text-[#183d4d]">Upload evidence <span className="font-normal text-[#7892a0]">(optional)</span></label><input id="report-evidence" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setEvidence(event.target.files?.[0] || null)} className="mt-2 block w-full rounded-lg border border-dashed border-[#c8d8da] bg-[#f7fafa] p-3 text-xs text-[#315b68] file:mr-2 file:rounded file:border-0 file:bg-[#e8f3f4] file:p-2 file:font-bold file:text-[#147b86]" /><p className="mt-1 text-xs text-[#7892a0]">JPEG, PNG, WebP or PDF, up to 10 MB.</p></div>
          </div>
          <p className="text-xs text-[#7892a0]">If you are in immediate danger, contact local emergency services.</p>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" disabled={busy} onClick={onBack} className="h-11 rounded-lg border border-[#147b86] px-6 text-sm font-bold text-[#147b86]">Cancel</button><button type="submit" disabled={busy} className="h-11 rounded-lg bg-[#147b86] px-6 text-sm font-bold text-white disabled:opacity-50">{busy ? "Submitting…" : "Submit report"}</button></div>
        </form>
      )}
    </section>
  )
}

function TwoDatePicker({
  selected,
  onChange,
}: {
  selected: string[]
  onChange: (dates: string[]) => void
}) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const minDate = new Date(today)
  minDate.setDate(minDate.getDate() + 1)
  const maxDate = new Date(today)
  maxDate.setDate(maxDate.getDate() + 90)

  const [month, setMonth] = useState(() => new Date(minDate.getFullYear(), minDate.getMonth(), 1))
  const firstWeekday = (month.getDay() + 6) % 7
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const canGoBack = month > new Date(minDate.getFullYear(), minDate.getMonth(), 1)
  const canGoForward = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= maxDate

  const toggle = (iso: string) => {
    if (selected.includes(iso)) onChange(selected.filter((d) => d !== iso))
    else if (selected.length < 2) onChange([...selected, iso].sort())
  }

  return (
    <div className="w-full rounded-xl border border-[#d9e3e7] bg-white p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-bold text-[#183d4d]">
          {month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
        </span>
        <div className="flex items-center">
        <button
          type="button"
          aria-label="Previous month"
          disabled={!canGoBack}
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="h-8 w-8 rounded-lg text-[#147b86] hover:bg-[#eefafa] disabled:opacity-30"
        >
          ‹
        </button>
        <button
          type="button"
          aria-label="Next month"
          disabled={!canGoForward}
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="h-8 w-8 rounded-lg text-[#147b86] hover:bg-[#eefafa] disabled:opacity-30"
        >
          ›
        </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[#7892a0]">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: firstWeekday }).map((_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const date = new Date(month.getFullYear(), month.getMonth(), i + 1)
          const iso = toIsoDate(date)
          const isSelected = selected.includes(iso)
          const outOfRange = date < minDate || date > maxDate
          const limitReached = !isSelected && selected.length >= 2
          return (
            <button
              key={iso}
              type="button"
              aria-label={formatLongDate(iso)}
              aria-pressed={isSelected}
              disabled={outOfRange || limitReached}
              onClick={() => toggle(iso)}
              className={[
                "mx-auto flex h-10 w-10 max-w-full items-center justify-center rounded-full text-sm",
                isSelected
                  ? "bg-[#147b86] font-bold text-white"
                  : "text-[#183d4d] hover:bg-[#eefafa] disabled:text-[#c4d1d6] disabled:hover:bg-transparent",
              ].join(" ")}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function DatesPage({
  recommendation,
  onBack,
  onOpenRecommendations,
}: {
  recommendation: RecommendationRecord | null
  onBack: () => void
  onOpenRecommendations: () => void
}) {
  const { gender } = useProgress()
  const isMale = String(gender || "").toLowerCase() === "male"
  const [bookings, setBookings] = useState<DateBookingRecord[]>([])
  const [acceptedMatches, setAcceptedMatches] = useState<RecommendationRecord[]>([])
  const [venues, setVenues] = useState<DateVenue[]>([])
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [identityVerified, setIdentityVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [bookingFor, setBookingFor] = useState<RecommendationRecord | null>(recommendation)
  const [selectedDates, setSelectedDates] = useState<string[]>([])
  const [selectedTimes, setSelectedTimes] = useState<Record<string, string>>({})
  const [venueId, setVenueId] = useState("")
  const [chosenDates, setChosenDates] = useState<Record<string, string>>({})
  const [legacyBranches, setLegacyBranches] = useState<Record<string, string>>({})

  const refresh = async () => {
    const [bookingResult, verificationResult, venueResult] = await Promise.all([
      loadMyDateBookings(),
      supabase.from("sandbox_identity_verifications").select("user_id").maybeSingle(),
      supabase.rpc("get_my_date_venues"),
    ])
    if (verificationResult.error) throw verificationResult.error
    if (venueResult.error) throw venueResult.error
    const recommendationResult = verificationResult.data ? await loadMyRecommendations() : []
    setIdentityVerified(!!verificationResult.data)
    setBookings(bookingResult)
    setAcceptedMatches(recommendationResult.filter((item) => item.status === "accepted"))
    setVenues((venueResult.data ?? []) as DateVenue[])
    setHasLoaded(true)
  }

  useEffect(() => {
    let active = true
    refresh()
      .catch((loadError) => {
        console.error("Dates load failed:", loadError)
        if (active) setError("We couldn't load your dates. Please try again.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const run = async (body: Record<string, unknown>, success: string) => {
    setBusy(true)
    setError("")
    try {
      await runDateAction(body)
      setNotice(success)
      setBookingFor(null)
      setSelectedDates([])
      setSelectedTimes({})
      setVenueId("")
      await refresh()
    } catch (actionError) {
      console.error("Date action failed.")
      setError(
        actionError instanceof Error
          ? actionError.message
          : "We couldn't complete that action. Please try again.",
      )
      if (actionError?.name === "CompletedActionNotificationError") {
        setNotice("")
        setBookingFor(null)
        try {
          await refresh()
        } catch (refreshError) {
          console.error("Dates refresh after action failed:", refreshError)
          setError("Your action was saved, but we couldn't refresh your dates. Please reload this page.")
        }
      }
    } finally {
      setBusy(false)
    }
  }

  const selectExistingBranch = async (bookingId: string) => {
    setBusy(true)
    setError("")
    setNotice("")
    let saved = false
    try {
      const { error: branchError } = await supabase.rpc("select_existing_date_branch", {
        p_booking_id: bookingId,
        p_venue_id: legacyBranches[bookingId],
      })
      if (branchError) throw branchError
      saved = true
      await refresh()
      setNotice("The Coldstone branch has been saved. Your date can see it on their Dates page; please also let them know.")
    } catch (branchError) {
      console.error("Branch selection failed:", branchError)
      setError(saved ? "The branch was saved, but we couldn't refresh your dates. Please reload this page." : branchError instanceof Error ? branchError.message : "We couldn't save the branch. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  const bookedPartnerIds = new Set(bookings.map((b) => b.other_user_id))
  const selectedBooking = !isMale && recommendation
    ? bookings.find((booking) => booking.other_user_id === recommendation.candidate_user_id)
    : undefined
  const bookable = isMale
    ? []
    : acceptedMatches.filter((m) => !selectedBooking && !bookedPartnerIds.has(m.candidate_user_id))
  const formTarget = bookingFor && !isMale && !bookedPartnerIds.has(bookingFor.candidate_user_id) ? bookingFor : null
  const visibleBookings = selectedBooking ? [selectedBooking] : bookings
  const branchesAvailable = venues.some((venue) => !!venue.address)
  const today = todayInLagos()
  const pastBookings = visibleBookings
    .filter((booking): booking is DateBookingRecord & { confirmed_date: string } =>
      booking.status === "confirmed" && booking.confirmed_date !== null && booking.confirmed_date < today,
    )
    .sort((a, b) => b.confirmed_date.localeCompare(a.confirmed_date))
  const pastBookingIds = new Set(pastBookings.map((booking) => booking.id))
  const currentBookings = visibleBookings.filter((booking) => !pastBookingIds.has(booking.id))

  return (
    <div className="mx-auto w-full max-w-[900px] rounded-[18px] border border-[#d9e3e7] bg-white p-4 sm:p-7">
      <button type="button" onClick={onBack} className="mb-5 text-sm font-bold text-[#147b86] hover:underline">
        Back
      </button>
      <h1 className="text-2xl font-bold text-[#183d4d]">Dates</h1>

      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-[#eefafa] px-4 py-3 text-sm font-semibold text-[#147b86]">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-[#fdf1f1] px-4 py-3 text-sm font-semibold text-[#b42318]">
          {error}
        </p>
      )}
      {!loading && hasLoaded && !identityVerified && (
        <p className="mt-4 rounded-xl bg-[#eefafa] px-4 py-3 text-sm text-[#147b86]">
          Verify your identity to view accepted recommendations for booking.{" "}
          <button type="button" onClick={onOpenRecommendations} className="font-bold underline">Open recommendations</button>
        </p>
      )}

      {loading ? (
        <p className="mt-6 text-sm text-[#7892a0]">Loading your dates…</p>
      ) : !hasLoaded ? null : formTarget ? (
        <section className="mt-8">
          <h2 className="text-sm font-bold text-[#183d4d]">Choose two available days for a soft date</h2>
          <p className="mt-1 text-xs text-[#7892a0]">Select exactly two preferred dates and a time for each, for your soft date with {formTarget.first_name || "your match"}.</p>
          <div className="mt-4 grid items-start gap-5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <TwoDatePicker selected={selectedDates} onChange={(dates) => {
              setSelectedDates(dates)
              setSelectedTimes((times) => Object.fromEntries(Object.entries(times).filter(([date]) => dates.includes(date))))
            }} />
            <div className="space-y-5">
              <div className="rounded-xl border border-[#d9e3e7] bg-[#f5f8f8] p-4">
                <h3 className="text-sm font-bold text-[#183d4d]">Selected days &amp; times</h3>
                <p className="mt-1 text-xs text-[#7892a0]">All times are Nigeria time (WAT).</p>
                {selectedDates.length === 0 && <p className="mt-3 text-xs text-[#7892a0]">Choose two dates on the calendar.</p>}
                <div className="mt-3 space-y-3">
                  {selectedDates.map((date) => (
                    <div key={date} className="rounded-lg bg-[#e8f3f4] p-3">
                      <label htmlFor={`time-${date}`} className="block text-xs font-bold text-[#147b86]">{formatLongDate(date)}</label>
                      <input id={`time-${date}`} type="time" required value={selectedTimes[date] || ""} onChange={(event) => setSelectedTimes((times) => ({ ...times, [date]: event.target.value }))} className="mt-2 h-10 w-full rounded-lg border border-[#cbdfe1] bg-white px-3 text-sm text-[#183d4d] focus:outline-2 focus:outline-[#147b86]" />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="date-venue" className="mb-1 block text-sm font-bold text-[#183d4d]">{branchesAvailable ? "Select a Coldstone branch" : "Select your preferred venue"}</label>
                <p className="mb-2 text-xs text-[#7892a0]">We will always recommend a public place for your security.</p>
                <select id="date-venue" value={venueId} onChange={(event) => setVenueId(event.target.value)} className="h-11 w-full rounded-xl border border-[#d9e3e7] bg-white px-3 text-sm text-[#183d4d]">
                  <option value="">{venues.length ? (branchesAvailable ? "Select a branch" : "Select a venue") : "No venues available yet"}</option>
                  {venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}{venue.address ? ` — ${venue.address}` : ""}</option>)}
                </select>
                {branchesAvailable ? venueId && <p className="mt-2 text-xs text-[#7892a0]">{venues.find((venue) => venue.id === venueId)?.address}</p> : <p className="mt-2 text-xs text-[#7892a0]">The specific branch will be chosen later.</p>}
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" disabled={busy} onClick={() => {
              setBookingFor(null)
              setSelectedDates([])
              setSelectedTimes({})
              setVenueId("")
            }} className="h-11 rounded-xl border border-[#147b86] px-6 text-sm font-bold text-[#147b86] hover:bg-[#eefafa] disabled:opacity-50">Cancel</button>
            <button
              type="button"
              disabled={busy || selectedDates.length !== 2 || selectedDates.some((date) => !selectedTimes[date]) || !venueId}
              onClick={() =>
                run(
                  {
                    action: "date_create",
                    candidateUserId: formTarget.candidate_user_id,
                    dates: selectedDates,
                    times: selectedDates.map((date) => selectedTimes[date]),
                    venueId,
                  },
                  `Your date booking has been sent to ${formTarget.first_name} to confirm`,
                )
              }
              className="h-11 rounded-xl bg-[#147b86] px-6 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-50"
            >
              {busy ? "Submitting…" : "Submit"}
            </button>
          </div>
        </section>
      ) : (
        <div className="mt-6 space-y-4">
          {bookable.map((match) => (
            <section
              key={match.candidate_user_id}
              className="flex flex-col gap-3 rounded-[18px] border border-[#d9e3e7] bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm font-semibold text-[#183d4d]">
                {match.first_name} is waiting for you to book a soft date.
              </p>
              <button
                type="button"
                onClick={() => setBookingFor(match)}
                className="h-10 rounded-xl bg-[#147b86] px-5 text-sm font-bold text-white hover:bg-[#106b73]"
              >
                Book a date
              </button>
            </section>
          ))}

          {currentBookings.map((booking) => {
            const name = booking.other_first_name || "your match"
            const awaitingMe = booking.status === "pending" && booking.my_role === "male"
            const chosen = chosenDates[booking.id] ?? ""
            return (
              <section key={booking.id} className="rounded-[18px] border border-[#d9e3e7] bg-white p-4 sm:p-6">
                <div className="rounded-xl border border-[#d9e3e7] bg-[#f5f8f8] p-4 sm:p-5">
                  <h2 className="text-lg font-bold text-[#183d4d]">{awaitingMe ? "Confirm your soft date" : `Soft date with ${name}`}</h2>
                  {awaitingMe && <p className="mt-2 text-sm text-[#7892a0]">{name} selected two available days. Choose the date and time that works for you.</p>}
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <div>

                {booking.status === "confirmed" && booking.confirmed_date && (
                  <p className="mt-3 text-sm font-semibold text-[#147b86]">
                    Booked for {formatDateTime(booking.confirmed_date, booking.confirmed_time)}
                  </p>
                )}

                {booking.status === "pending" && !awaitingMe && (
                  <div className="mt-3">
                    <p className="text-sm font-semibold text-[#4A6B6F]">
                      Your date booking has been sent to {name} to confirm.
                    </p>
                    <ul className="mt-3 space-y-2">
                      {booking.proposed_dates.map((date, index) => (
                        <li key={date} className="rounded-xl border border-[#d9e3e7] p-4 text-sm font-bold text-[#183d4d]">
                          {formatDateTime(date, booking.proposed_times?.[index])}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {awaitingMe && (
                  <fieldset className="mt-4">
                    <legend className="mb-2 text-sm font-semibold text-[#315b68]">
                      Choose the date that works for you
                    </legend>
                    <div className="space-y-2">
                      {booking.proposed_dates.map((iso, index) => (
                        <label key={iso} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-sm text-[#183d4d] ${chosen === iso ? "border-[#147b86] bg-[#f2fafa]" : "border-[#d9e3e7] bg-white"}`}>
                          <input
                            type="radio"
                            name={`booking-${booking.id}`}
                            checked={chosen === iso}
                            onChange={() => setChosenDates((prev) => ({ ...prev, [booking.id]: iso }))}
                          />
                          <span><span className="block font-bold">{formatDateTime(iso, booking.proposed_times?.[index])}</span><span className="mt-1 block text-xs text-[#7892a0]">Proposed soft-date day</span></span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                  </div>
                  <div className="rounded-xl border border-[#9acbd0] bg-[#f5f8f8] p-4">
                    <p className="text-xs font-semibold text-[#7892a0]">Preferred venue</p>
                    <p className="mt-2 text-sm font-bold text-[#183d4d]">{booking.venue_name}</p>
                    {booking.venue_address ? <p className="mt-1 text-xs text-[#7892a0]">{booking.venue_address}</p> : <p className="mt-1 text-xs text-[#7892a0]">The specific branch has not been chosen yet.</p>}
                    {!booking.venue_address && branchesAvailable && booking.my_role === "female" && (
                      <div className="mt-4">
                        <label htmlFor={`branch-${booking.id}`} className="block text-xs font-bold text-[#183d4d]">Choose a Coldstone branch</label>
                        <select id={`branch-${booking.id}`} value={legacyBranches[booking.id] || ""} onChange={(event) => setLegacyBranches((branches) => ({ ...branches, [booking.id]: event.target.value }))} className="mt-2 h-10 w-full rounded-lg border border-[#d9e3e7] bg-white px-2 text-sm text-[#183d4d]">
                          <option value="">Select a branch</option>
                          {venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name} — {venue.address}</option>)}
                        </select>
                        <button type="button" disabled={busy || !legacyBranches[booking.id]} onClick={() => selectExistingBranch(booking.id)} className="mt-3 rounded-lg bg-[#147b86] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Save branch</button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run({ action: "date_cancel", bookingId: booking.id }, "The date has been cancelled.")
                    }
                    className="h-10 rounded-xl border border-[#147b86] px-5 text-sm font-bold text-[#147b86] hover:bg-[#eefafa] disabled:opacity-50"
                  >
                    Cancel date
                  </button>
                  {awaitingMe && (
                    <button
                      type="button"
                      disabled={busy || !chosen}
                      onClick={() =>
                        run(
                          { action: "date_confirm", bookingId: booking.id, chosenDate: chosen },
                          "Your soft date is confirmed.",
                        )
                      }
                      className="h-10 rounded-xl bg-[#147b86] px-5 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-50"
                    >
                      Confirm date
                    </button>
                  )}
                </div>
              </section>
            )
          })}

          {!bookable.length && !bookings.length && (
            <p className="rounded-[18px] border border-[#d9e3e7] bg-white p-6 text-sm text-[#7892a0]">
              You have no dates yet. Dates appear here once an invite has been accepted.
            </p>
          )}

          <section aria-labelledby="past-dates-heading" className="rounded-[18px] border border-[#d9e3e7] bg-[#f7fafa] p-4 sm:p-6">
            <h2 id="past-dates-heading" className="text-lg font-bold text-[#183d4d]">Past booked dates</h2>
            <p className="mt-1 text-xs text-[#7892a0]">Past confirmed bookings are shown here; attendance is not tracked.</p>
            {pastBookings.length ? (
              <ul className="mt-4 space-y-3">
                {pastBookings.map((booking) => (
                  <li key={booking.id} className="rounded-xl border border-[#d9e3e7] bg-white p-4">
                    <p className="font-bold text-[#183d4d]">Soft date with {booking.other_first_name || "your match"}</p>
                    <p className="mt-2 text-sm text-[#147b86]">{formatDateTime(booking.confirmed_date, booking.confirmed_time)}</p>
                    <p className="mt-1 text-sm text-[#7892a0]">{booking.venue_name}{booking.venue_address ? ` · ${booking.venue_address}` : ""}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-[#7892a0]">No past booked dates yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function DatePushSettings() {
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [publicKey, setPublicKey] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const supported = typeof window !== "undefined" && window.isSecureContext &&
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window

  useEffect(() => {
    if (!supported) return
    let active = true
    const check = async () => {
      const { data: key, error: keyError } = await supabase.rpc("get_date_push_public_key")
      if (keyError) throw keyError
      if (active) setPublicKey(typeof key === "string" && key ? key : null)
      const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
      const subscription = await registration?.pushManager.getSubscription()
      if (!subscription) return
      const { data, error: checkError } = await supabase.rpc("has_date_push_subscription", { p_endpoint: subscription.endpoint })
      if (checkError) throw checkError
      if (active) setEnabled(!!data && Notification.permission === "granted")
    }
    check().catch((checkError) => {
      console.error("Notification settings check failed:", checkError)
      if (active) setError("We couldn't check notification settings. Please try again.")
    }).finally(() => { if (active) setChecked(true) })
    return () => { active = false }
  }, [supported])

  const change = async () => {
    setError("")
    setBusy(true)
    try {
      if (!enabled) {
        if (!publicKey) throw new Error("Date reminders are not configured yet.")
        const permission = await Notification.requestPermission()
        if (permission !== "granted") throw new Error("Notification permission was not granted. Change it in your browser settings to receive reminders.")
        const bytes = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - publicKey.length % 4) % 4)), (character) => character.charCodeAt(0))
        const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}courtium-push-sw.js`)
        let subscription = await registration.pushManager.getSubscription()
        if (subscription?.options.applicationServerKey) {
          const existingKey = new Uint8Array(subscription.options.applicationServerKey)
          if (existingKey.length !== bytes.length || existingKey.some((byte, index) => byte !== bytes[index])) {
            const { error: removeError } = await supabase.rpc("remove_date_push_subscription", { p_endpoint: subscription.endpoint })
            if (removeError) throw removeError
            if (!await subscription.unsubscribe()) throw new Error("The old notification subscription could not be removed.")
            subscription = null
          }
        }
        subscription = subscription || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
        const details = subscription.toJSON()
        if (!details.keys?.p256dh || !details.keys.auth) throw new Error("The browser returned an incomplete notification subscription.")
        const { error: saveError } = await supabase.rpc("save_date_push_subscription", {
          p_endpoint: subscription.endpoint, p_p256dh: details.keys.p256dh, p_auth: details.keys.auth,
        })
        if (saveError) throw saveError
        setEnabled(true)
      } else {
        const registration = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
        const subscription = await registration?.pushManager.getSubscription()
        if (subscription) {
          const { error: removeError } = await supabase.rpc("remove_date_push_subscription", { p_endpoint: subscription.endpoint })
          if (removeError) throw removeError
          setEnabled(false)
          if (!await subscription.unsubscribe()) throw new Error("Reminders were disabled, but the browser subscription could not be removed.")
        } else {
          setEnabled(false)
        }
      }
    } catch (notificationError) {
      console.error("Notification settings update failed:", notificationError)
      setError(notificationError instanceof Error ? notificationError.message : "We couldn't update notifications. Please try again.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="mb-5 rounded-[15px] border border-[#d9e3e7] bg-white p-5">
      <h2 className="text-sm font-bold text-[#183d4d]">Soft date notifications</h2>
      <p className="mt-1 text-xs leading-5 text-[#7892a0]">Get a reminder on your date day and a nearby alert while the Location screen is open. Notifications require permission; on iPhone, add Courtium to your Home Screen first.</p>
      {!supported ? <p className="mt-2 text-xs text-[#7892a0]">Push notifications are unavailable in this browser or connection.</p> : (
        <button type="button" disabled={busy || !checked || (!enabled && !publicKey)} onClick={change} className="mt-3 rounded-lg border border-[#147b86] px-4 py-2 text-xs font-bold text-[#147b86] disabled:opacity-50">{busy ? "Updating…" : enabled ? "Turn off notifications" : "Enable notifications"}</button>
      )}
      {supported && checked && !publicKey && <p className="mt-2 text-xs text-[#7892a0]">Date reminders are temporarily unavailable.</p>}
      {error && <p role="alert" className="mt-2 text-xs text-[#b42318]">{error}</p>}
    </section>
  )
}

function LocationPage({ onBack }: { onBack: () => void }) {
  const [bookings, setBookings] = useState<DateBookingRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState("")
  const [session, setSession] = useState<{ bookingId: string; leaseId: string } | null>(null)
  const [starting, setStarting] = useState(false)
  const [status, setStatus] = useState("off")
  const [error, setError] = useState("")
  const mounted = useRef(false)
  const nearbyNotified = useRef(false)

  useEffect(() => {
    mounted.current = true
    loadMyDateBookings().then((items) => {
      if (!mounted.current) return
      const today = items.filter((booking) => booking.status === "confirmed" && booking.confirmed_date === todayInLagos())
      setBookings(today)
      setSelectedId(today[0]?.id || "")
    }).catch((loadError) => {
      console.error("Location dates load failed:", loadError)
      if (mounted.current) setError("We couldn't load your dates. Please reload this page.")
    }).finally(() => {
      if (mounted.current) setLoading(false)
    })
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!session) return
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const stopWhenHidden = () => {
      if (document.visibilityState !== "visible") {
        setError("Location sharing stopped because this screen is no longer visible.")
        setSession(null)
      }
    }
    document.addEventListener("visibilitychange", stopWhenHidden)
    const update = async (position?: GeolocationPosition) => {
      const { data, error: updateError } = await supabase.rpc("date_location_update", {
        p_booking_id: session.bookingId,
        p_lease_id: session.leaseId,
        p_latitude: position?.coords.latitude ?? null,
        p_longitude: position?.coords.longitude ?? null,
        p_accuracy: position?.coords.accuracy ?? null,
      })
      if (updateError) throw updateError
      return data as string
    }
    const tick = async () => {
      try {
        let nextStatus = await update()
        if (!active) return
        if (nextStatus !== "waiting_for_partner") {
          const position = await new Promise<GeolocationPosition>((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 }),
          )
          if (!active || document.visibilityState !== "visible") return
          nextStatus = await update(position)
        }
        if (!active) return
        setStatus(nextStatus)
        if (nextStatus === "nearby" && !nearbyNotified.current) {
          nearbyNotified.current = true
          if ("Notification" in window && Notification.permission === "granted" && "serviceWorker" in navigator) {
            navigator.serviceWorker.getRegistration().then((registration) =>
              registration?.showNotification("Your date may be nearby", {
                body: "Open Courtium to see your date location status.",
                tag: `date-nearby-${session.bookingId}`,
              }),
            ).catch((notificationError) => console.error("Nearby notification failed:", notificationError))
          }
        }
        timer = setTimeout(tick, 10000)
      } catch (locationError) {
        console.error("Location check failed:", locationError)
        if (active) {
          setError("Location could not be checked. Check location permission and your connection, then try again.")
          setSession(null)
        }
      }
    }
    tick()
    return () => {
      active = false
      if (timer) clearTimeout(timer)
      document.removeEventListener("visibilitychange", stopWhenHidden)
      supabase.rpc("date_location_stop", { p_booking_id: session.bookingId, p_lease_id: session.leaseId })
        .then(({ error: stopError }) => { if (stopError) console.error("Location stop failed; the session will expire:", stopError) })
    }
  }, [session])

  const begin = async () => {
    if (!navigator.geolocation || !window.isSecureContext) {
      setError("Location requires a supported browser and a secure HTTPS connection.")
      return
    }
    setStarting(true)
    setError("")
    nearbyNotified.current = false
    try {
      const { data, error: startError } = await supabase.rpc("date_location_start", { p_booking_id: selectedId })
      if (startError) throw startError
      if (!data) throw new Error("Location session could not be started")
      if (!mounted.current || document.visibilityState !== "visible") {
        const { error: stopError } = await supabase.rpc("date_location_stop", { p_booking_id: selectedId, p_lease_id: data })
        if (stopError) console.error("Location stop failed; the session will expire:", stopError)
        return
      }
      setStatus("waiting_for_partner")
      setSession({ bookingId: selectedId, leaseId: data })
    } catch (startError) {
      console.error("Location start failed:", startError)
      if (mounted.current) setError("We couldn't start location sharing. Check your date and branch, then try again.")
    } finally {
      if (mounted.current) setStarting(false)
    }
  }

  const selected = bookings.find((booking) => booking.id === selectedId)
  const statusText: Record<string, string> = {
    waiting_for_partner: "Waiting for your date to turn on location…",
    locating: "Checking both locations…",
    inaccurate: "Your location isn't accurate enough yet. Try moving to an open area.",
    searching: "Looking for your date nearby…",
    nearby: "Your date may be nearby.",
  }
  return (
    <div className="mx-auto min-h-[550px] w-full max-w-[900px] rounded-[18px] border border-[#d9e3e7] bg-white p-4 sm:p-7">
      <button type="button" onClick={onBack} className="mb-5 text-sm font-bold text-[#147b86] hover:underline">Back</button>
      <h1 className="text-2xl font-bold text-[#183d4d]">Location</h1>
      <p className="mt-2 text-sm text-[#7892a0]">Connect with your date at your selected Coldstone branch.</p>
      <div className="mt-5"><DatePushSettings /></div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#fdf1f1] p-4 text-sm text-[#b42318]">{error}</p>}
      {loading ? <p className="mt-8 text-sm text-[#7892a0]">Loading your dates…</p> : !bookings.length ? (
        <p className="mt-8 rounded-xl bg-[#f5f8f8] p-6 text-sm text-[#7892a0]">You have no confirmed dates today. Location is available on the date day in Nigeria time.</p>
      ) : (
        <section className="mt-8 rounded-2xl border border-[#d9e3e7] bg-[#f5f8f8] p-5 sm:p-9">
          <label htmlFor="location-date" className="text-sm font-bold text-[#183d4d]">Today's date</label>
          <select id="location-date" disabled={!!session || starting} value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#d9e3e7] bg-white px-3 text-sm text-[#183d4d]">
            {bookings.map((booking) => <option key={booking.id} value={booking.id}>{booking.other_first_name || "Your date"} — {booking.confirmed_time ? formatDateTime(booking.confirmed_date!, booking.confirmed_time) : "Time not specified"}</option>)}
          </select>
          <div className="mx-auto mt-8 max-w-[500px]">
            <p className="text-sm font-bold text-[#268877]">{session ? "Location is on" : "Location is off"}</p>
            <h2 className="mt-2 text-xl font-bold text-[#183d4d]">{session ? "Connecting you to your date" : "Turn on location to connect"}</h2>
            <p className="mt-2 text-sm leading-6 text-[#7892a0]">Both of you must opt in and keep this screen open on your date day. Sharing stops when either turns it off, and expires shortly after either screen closes or loses connection. Your exact location is never shown to your date.</p>
            <div className="mt-6 rounded-xl border border-[#d9e3e7] bg-white p-4">
              <p className="text-xs font-semibold text-[#7892a0]">Venue</p>
              <p className="mt-1 text-sm font-bold text-[#183d4d]">{selected?.venue_name}</p>
              <p className="mt-1 text-xs text-[#7892a0]">{selected?.venue_address || "A Coldstone branch must be selected on the Dates page first."}</p>
            </div>
            {session && <div role="status" aria-live="polite" className="mt-4 rounded-xl border border-[#d9e3e7] bg-white p-4"><p className="text-xs font-semibold text-[#7892a0]">Status</p><p className="mt-1 text-sm font-bold text-[#147b86]">{statusText[status]}</p></div>}
            <button type="button" disabled={starting || (!session && !selected?.venue_address)} onClick={() => session ? setSession(null) : begin()} className="mt-5 h-11 rounded-xl bg-[#147b86] px-5 text-sm font-bold text-white hover:bg-[#106b73] disabled:opacity-50">{starting ? "Starting…" : session ? "Turn off location" : "Turn on location"}</button>
          </div>
        </section>
      )}
    </div>
  )
}

// ── App router ────────────────────────────────────────────────────────────

type Screen =
  | "splash"
  | "checkfit"
  | "questions"
  | "signup"
  | "signin"
  | "overlay"
  | "payment"
  | "payment-female"
  | "payment-27-37"
  | "main-payment"
  | "payment-success"
  | "continue-dashboard"
  | "questionnaire"
  | "selfie"
  | "identity-verification"
  | "recommendations"
  | "dates"
  | "location"
  | "report-user"
  | "matching-audit"
  | "profile"
  | "referral"
  | "rewards"
  | "dashboard"

function AppRouter({ requestSignOut }: { requestSignOut: (perform: () => Promise<void>) => void }) {
  const [screen, setScreen] = useState<Screen>("splash")
  const [routing, setRouting] = useState(true)
  const [dateRecommendation, setDateRecommendation] = useState<RecommendationRecord | null>(null)
  const [selfieReturnScreen, setSelfieReturnScreen] = useState<"dashboard" | "profile">("dashboard")
  const [questionnaireReturnScreen, setQuestionnaireReturnScreen] = useState<"dashboard" | "profile">("dashboard")
  const [navOpen, setNavOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 768,
  )
  const [termsConsentOpen, setTermsConsentOpen] = useState(false)
  const [legalDocument, setLegalDocument] = useState<"terms" | "privacy" | "refund" | null>(null)

  const {
  authUserId,
  isHydrated,
  questionnaireCurrentQuestion,
  setQuestionnaireCurrentQuestion,
  questionnaireShowSummary,
  setQuestionnaireShowSummary,
  questionnaireShowLockedModal,
  setQuestionnaireShowLockedModal,
  saveProgress,
} = useProgress()

  useEffect(() => {
    const validScreens = new Set<Screen>([
      "splash",
      "checkfit",
      "questions",
      "signup",
      "signin",
      "overlay",
      "payment",
      "payment-female",
      "payment-27-37",
      "main-payment",
      "payment-success",
      "continue-dashboard",
      "questionnaire",
      "selfie",
      "identity-verification",
      "recommendations",
      "dates",
      "location",
      "report-user",
      "matching-audit",
      "profile",
      "referral",
      "rewards",
      "dashboard",
    ])

    const hydrateAndRoute = async (userId: string) => {
      if (!userId) {
        setScreen("splash")
        setRouting(false)
        return
      }

      setRouting(true)
      try {
      const { data: row } = await supabase
        .from(ONBOARDING_TABLE)
        .select(
  "resume_screen, gender, date_of_birth, questionnaire_complete, profile_photo_url, questionnaire_current_question, questionnaire_show_summary",
)
        .eq("user_id", userId)
        .maybeSingle()

      if (typeof row?.questionnaire_current_question === "number") {
        setQuestionnaireCurrentQuestion(row.questionnaire_current_question)
      }
      if (typeof row?.questionnaire_show_summary === "boolean") {
        setQuestionnaireShowSummary(row.questionnaire_show_summary)
      }
      // keep locked modal default false unless you truly persist that column
      setQuestionnaireShowLockedModal(false)
    
     const next = row?.resume_screen
      if (new URLSearchParams(window.location.search).get("paystack_return") === "1") {
        setScreen("main-payment")
        return
      }
      if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("open") === "report") {
        window.history.replaceState({}, "", window.location.pathname)
        setScreen("report-user")
        return
      }
      if (
        row?.questionnaire_complete === true &&
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("open") === "dates"
      ) {
        window.history.replaceState({}, "", window.location.pathname)
        setScreen("dates")
        return
      }
      if (row?.questionnaire_complete === true && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("open") === "location") {
        window.history.replaceState({}, "", window.location.pathname)
        setScreen("location")
        return
      }
      if (next && validScreens.has(next as Screen)) {
        setScreen(next === "payment-success" ? "main-payment" : normalizeResumeScreen(next) as Screen)
        return
      }

      // Returning user fallbacks (resume_screen missing/stale)
      if (row?.questionnaire_complete === true) {
        setScreen(row?.profile_photo_url ? "dashboard" : "selfie")
        return
      }

      if (typeof row?.questionnaire_current_question === "number" && row.questionnaire_current_question > 0) {
        setScreen("questionnaire")
        return
      }

      // First-time / pre-questionnaire fallback
      if (row?.gender === "female") {
        setScreen("payment-female")
      } else {
        const age = row?.date_of_birth ? getAge(row.date_of_birth) : null
        setScreen(typeof age === "number" && age >= 27 && age <= 37 ? "payment-27-37" : "payment")
      }
}
    finally {
      setRouting(false)
    }
    }

    if (!authUserId) {
      const referral = new URLSearchParams(window.location.search).get("ref")
      setScreen(referral && /^\d{3,}$/.test(referral) ? "checkfit" : "splash")
      setRouting(false)
      return
    }

    if (!isHydrated) {
      setRouting(true)
      return
    }

    hydrateAndRoute(authUserId)
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        setRouting(true)
        setTimeout(() => {
          hydrateAndRoute(session.user.id)
        }, 0)
      }
      if (event === "SIGNED_OUT") {
        setScreen("splash")
        setRouting(false)
      }
    })

    return () => {
      sub.subscription.unsubscribe()
    }
  }, [
    authUserId, 
    isHydrated,
    setQuestionnaireCurrentQuestion,
    setQuestionnaireShowSummary,
    setQuestionnaireShowLockedModal,
  ])
  useEffect(() => {
  const persistable = new Set<Screen>([
    "payment","payment-female","payment-27-37","main-payment",
    "payment-success","continue-dashboard","questionnaire","selfie","dashboard",
  ])
  if (!persistable.has(screen)) return
  ;(async () => {
    const { data } = await supabase.auth.getUser()
    if (!authUserId) return
    const { error } = await supabase
      .from(ONBOARDING_TABLE)
      .update({ resume_screen: screen })
      .eq("user_id", authUserId)
    if (error) console.error("resume_screen save failed:", error.message)
  })()
}, [screen, authUserId])

  const screenRef = useRef<Screen>("splash")
  useEffect(() => {
    if (authUserId) return
    const goHome = () => setScreen("splash")
    window.addEventListener(GO_HOME_EVENT, goHome)
    return () => window.removeEventListener(GO_HOME_EVENT, goHome)
  }, [authUserId])
useEffect(() => { screenRef.current = screen }, [screen])

const performSignOut = async () => {
  await saveProgress({ resumeScreen: normalizeResumeScreen(screenRef.current) })
  await supabase.auth.signOut()
  setScreen("splash")
}
const handleSignOut = () => {
  requestSignOut(performSignOut)
}
if (routing) {
  return <RouteLoading />
}
  if (screen === "checkfit") {
    return (
      <CheckFitScreen
        onBack={() => setScreen("splash")}
        onProceed={() => setScreen("questions")}
      />
    )
  }

  if (screen === "questions") {
    return (
      <CommunityQuestionsScreen
        onBack={() => setScreen("checkfit")}
        onFit={() => setScreen("signup")}
        onIneligible={() => setScreen("splash")}
      />
    )
  }

  if (screen === "overlay") {
    return (
      <OverLayThingsScreen
        onBack={() => setScreen("splash")}
        onProceedToMain={() => setScreen("main-payment")}
        onSignOut={handleSignOut}
      />
    )
  }

  if (screen === "payment") {
    return (
      <PaymentOverlayScreen
        onBack={() => setScreen("overlay")}
        onProceedToMain={() => setScreen("main-payment")}
        onSignOut={handleSignOut}
      />
    )
  }

  if (screen === "payment-female") {
    return (
      <PaymentOverlayFemaleScreen
        onBack={() => setScreen("payment")}
        onProceedToMain={() => setScreen("main-payment")}
        onSignOut={handleSignOut}
      />
    )
  }

  if (screen === "payment-27-37") {
    return (
      <Overlay27_37Screen
        onBack={() => setScreen("payment")}
        onProceedToMain={() => setScreen("main-payment")}
        onSignOut={handleSignOut}
      />
    )
  }

  if (screen === "main-payment") {
    return (
      <MainPaymentScreen
        onBack={() => setScreen("payment")}
        onPayNow={() => setScreen("payment-success")}
        onSignOut={handleSignOut}
      />
    )
  }

  if (screen === "payment-success") {
    return (
      <PaymentSuccessfulScreen
        onContinue={() => setScreen("continue-dashboard")}
        onSignOut={handleSignOut}
      />
    )
  }

  if (screen === "continue-dashboard") {
    return (
      <ContinueToDashboardScreen
        onContinue={() => setScreen("questionnaire")}
        onSignOut={handleSignOut}
      />
    )
  }

  if (screen === "questionnaire") {
    return (
      <SectionedQuestionnaireScreen
        onLater={() => setScreen(questionnaireReturnScreen)}
        preserveCompletionIfUnchanged={questionnaireReturnScreen === "profile"}
        onComplete={() => {
          setSelfieReturnScreen(questionnaireReturnScreen)
          setScreen("selfie")
        }}
        onSignOut={handleSignOut}
      />
    )
  }

  if (screen === "selfie") {
    return (
      <SelfieUploadScreen
        onSubmit={() => setScreen(selfieReturnScreen)}
        onSkip={() => setScreen(selfieReturnScreen)}
        onSignOut={handleSignOut}
      />
    )
  }

  const openRecommendations = async () => {
    if (!authUserId) return
    const { data, error } = await supabase
      .from("sandbox_identity_verifications")
      .select("verified_at")
      .eq("user_id", authUserId)
      .maybeSingle()
    if (error) {
      console.error("Identity verification status load failed:", error)
      window.alert("We couldn't check your identity status. Please try again.")
      return
    }
    setScreen(data?.verified_at ? "recommendations" : "identity-verification")
  }
  const dashboardProps = {
    navOpen,
    onNavOpenChange: setNavOpen,
    onOpenHome: () => setScreen("dashboard"),
    onOpenProfile: () => setScreen("profile"),
    onOpenReferral: () => setScreen("referral"),
    onOpenRewards: () => setScreen("rewards"),
    onOpenQuestionnaire: () => {
      setQuestionnaireReturnScreen(screen === "profile" ? "profile" : "dashboard")
      setScreen("questionnaire")
    },
    onOpenRecommendations: openRecommendations,
    onOpenDates: () => {
      setDateRecommendation(null)
      setScreen("dates")
    },
    onOpenLocation: () => setScreen("location"),
    onOpenReport: () => setScreen("report-user"),
    onOpenMatchingAudit: () => setScreen("matching-audit"),
    onOpenSelfie: () => {
      setSelfieReturnScreen(screen === "profile" ? "profile" : "dashboard")
      setScreen("selfie")
    },
    onSignOut: handleSignOut,
  }

  if (screen === "matching-audit") {
    return (
      <DashboardScreen
        {...dashboardProps}
        activePage="Matching Audit"
        pageContent={<MatchingAuditPage onBack={() => setScreen("dashboard")} />}
      />
    )
  }

  if (screen === "profile") {
    return (
      <DashboardScreen
        {...dashboardProps}
        activePage="Profile"
        pageContent={
          <ProfilePage
            onPhoto={dashboardProps.onOpenSelfie}
            onQuestionnaire={dashboardProps.onOpenQuestionnaire}
            onRecommendations={openRecommendations}
          />
        }
      />
    )
  }

  if (screen === "referral") {
    return <DashboardScreen {...dashboardProps} activePage="Refer a friend" pageContent={<ReferralPage />} />
  }

  if (screen === "rewards") {
    return <DashboardScreen {...dashboardProps} activePage="Rewards" pageContent={<RewardsPage />} />
  }

  if (screen === "identity-verification") {
    return (
      <>
        <DashboardScreen {...dashboardProps} activePage="Recommendations" />
        <IdentityVerificationOverlay
          onCancel={() => setScreen("dashboard")}
          onContinue={() => setScreen("recommendations")}
        />
      </>
    )
  }

  if (screen === "recommendations") {
    return (
      <DashboardScreen
        {...dashboardProps}
        activePage="Recommendations"
        pageContent={
          <RecommendationPage
            onBack={() => setScreen("dashboard")}
            onBookDate={(recommendation) => {
              setDateRecommendation(recommendation)
              setScreen("dates")
            }}
          />
        }
      />
    )
  }

  if (screen === "dates") {
    return (
      <DashboardScreen
        {...dashboardProps}
        activePage="Dates"
        pageContent={
          <DatesPage
            recommendation={dateRecommendation}
            onBack={() => setScreen("dashboard")}
            onOpenRecommendations={openRecommendations}
          />
        }
      />
    )
  }

  if (screen === "location") {
    return <DashboardScreen {...dashboardProps} activePage="Location" pageContent={<LocationPage onBack={() => setScreen("dashboard")} />} />
  }

  if (screen === "report-user") {
    return (
      <DashboardScreen
        {...dashboardProps}
        activePage="Report User"
        pageContent={<ReportUserPage onBack={() => setScreen("dashboard")} />}
      />
    )
  }

  if (screen === "dashboard") {
    return (
      <DashboardScreen
        {...dashboardProps}
      />
    )
  }

  if (screen === "signup") {
    return (
      <SignUpScreen
        onSignedIn={() => setRouting(true)}
        onSignIn={() => setScreen("signin")}
      />
    )
  }

  if (screen === "signin") {
    return (
      <LoginScreen
        onBack={() => setScreen("splash")}
        onSignedIn={() => setRouting(true)}
        onProceedToOverlay={(d) => setScreen(d as Screen)}
      />
    )
  }

  return (
    <>
      <SplashScreen
        onGetStarted={() => setTermsConsentOpen(true)}
        onSignIn={() => setScreen("signin")}
        onOpenTerms={() => setLegalDocument("terms")}
        onOpenPrivacy={() => setLegalDocument("privacy")}
        onOpenRefund={() => setLegalDocument("refund")}
      />
      {termsConsentOpen && (
        <TermsConsentOverlay
          onCancel={() => setTermsConsentOpen(false)}
          onConsent={() => {
            setTermsConsentOpen(false)
            window.sessionStorage.setItem("courtium_terms_privacy_confirmed", "true")
            setScreen("checkfit")
          }}
          onOpenTerms={() => setLegalDocument("terms")}
          onOpenPrivacy={() => setLegalDocument("privacy")}
        />
      )}
      {legalDocument && (
        <LegalDocumentOverlay document={legalDocument} onClose={() => setLegalDocument(null)} />
      )}
    </>
  )
}
class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, message: "" }
  }

  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, message: String(error ?? "Unknown error") }
  }

  componentDidCatch(error: unknown, info: unknown) {
    console.error("App crash:", error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24 }}>
          <h2>Something went wrong.</h2>
          <p>{this.state.message}</p>
          <button onClick={() => window.location.reload()}>Reload</button>
        </div>
      )
    }
    return this.props.children
  }
}

function SignOutConfirm({ perform, onClose }: { perform: (() => Promise<void>) | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!perform) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose() }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [perform, busy, onClose])
  if (!perform) return null
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#173744]/45 px-4">
      <div role="alertdialog" aria-modal="true" aria-labelledby="signout-title" className="w-full max-w-sm rounded-[18px] bg-white p-6 shadow-xl">
        <h2 id="signout-title" className="text-lg font-bold text-[#183d4d]">Are you sure you want to sign out?</h2>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" disabled={busy} autoFocus onClick={onClose} className="h-10 rounded-[9px] border border-[#147b86] px-5 text-[13px] font-bold text-[#147b86] hover:bg-[#eefafa]">
            No
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try { await perform() } finally { setBusy(false); onClose() }
            }}
            className="h-10 rounded-[9px] bg-[#147b86] px-5 text-[13px] font-bold text-white hover:bg-[#106b73]"
          >
            Yes
          </button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [pendingSignOut, setPendingSignOut] = useState<(() => Promise<void>) | null>(null)
  const [recovering, setRecovering] = useState(
    () => typeof window !== "undefined" && /type=recovery/.test(window.location.hash),
  )
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (recovering) {
    return (
      <AppErrorBoundary>
        <ResetPasswordScreen
          onDone={() => {
            window.history.replaceState(null, "", window.location.pathname)
            window.location.reload()
          }}
        />
      </AppErrorBoundary>
    )
  }

  return (
    <AppErrorBoundary>
      <ProgressProvider>
        <AppRouter requestSignOut={(perform) => setPendingSignOut(() => perform)} />
        <SignOutConfirm perform={pendingSignOut} onClose={() => setPendingSignOut(null)} />
      </ProgressProvider>
    </AppErrorBoundary>
  )
}