/**
 * Phase 0 product lock constants (no DB imports — safe for client + analytics).
 *
 * Activated Player = registered + ≥1 official match completed.
 */

export const ONBOARDING_VERSION = 1;

export const WELCOME_REWARD = {
  xp: 50,
  money: 100,
  coin: 0,
} as const;

export const DEMO_QUESTION_COUNT = 3;
export const DEMO_TTL_MS = 60 * 60 * 1000;

export const DEMO_STORAGE_KEY = "footballica.onboarding.demoId";

export const ONBOARDING_FUNNEL_EVENTS = [
  "welcome_view",
  "demo_start",
  "demo_complete",
  "otp_request",
  "otp_success",
  "welcome_reward_claimed",
  "identity_complete",
  "first_official_match",
  "entry_ab_assign",
  "week1_summary_view",
  "week1_summary_claim",
] as const;

export type OnboardingFunnelEvent = (typeof ONBOARDING_FUNNEL_EVENTS)[number];

export const ONBOARDING_PROP_KEYS = new Set([
  "source",
  "demoId",
  "score",
  "correct",
  "total",
  "step",
  "isNewUser",
  "rewardXp",
  "rewardMoney",
  "cta",
  "matchKind",
  "variant",
  "matches",
  "correctAnswers",
  "starterClaimed",
  "streakBest",
  "level",
]);

/** First-week celebration reward (claim once, days 6–14 after signup). */
export const WEEK1_SUMMARY_REWARD = {
  xp: 100,
  coin: 25,
  money: 150,
} as const;

/** Tehran calendar days after signup when week-1 card becomes eligible. */
export const WEEK1_ELIGIBLE_FROM_DAY = 6;
export const WEEK1_ELIGIBLE_UNTIL_DAY = 14;

/** Curated picker for identity onboarding (optional favorite team). */
export const POPULAR_FAVORITE_TEAMS = [
  { slug: "club-persepolis", titleFa: "پرسپولیس" },
  { slug: "club-esteghlal", titleFa: "استقلال" },
  { slug: "club-barcelona", titleFa: "بارسلونا" },
  { slug: "club-real-madrid", titleFa: "رئال مادرید" },
  { slug: "club-man-united", titleFa: "منچستر یونایتد" },
  { slug: "club-liverpool", titleFa: "لیورپول" },
  { slug: "club-ac-milan", titleFa: "میلان" },
] as const;

/** After identity — first official match (solo classic). */
export const FIRST_OFFICIAL_MATCH_HREF = "/prototype/arena?mode=solo&first=1";

/** Avatar keys shown in onboarding (subset for speed). */
export const ONBOARDING_AVATAR_KEYS = [
  "01",
  "02",
  "04",
  "08",
  "10",
  "16",
  "18",
  "20",
  "25",
  "26",
  "27",
  "28",
] as const;
