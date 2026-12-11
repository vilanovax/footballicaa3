/** Clue categories for Mystery Player — includes awards & nicknames. */
export const MYSTERY_CLUE_TYPES = [
  "nationality",
  "position",
  "clubs",
  "achievement",
  "award",
  "nickname",
  "teammate",
  "coach",
  "shirt_number",
  "era",
  "record",
  "transfer",
  "trait",
] as const;

export type MysteryClueType = (typeof MYSTERY_CLUE_TYPES)[number];

export const MYSTERY_CLUE_TYPE_LABELS: Record<MysteryClueType, string> = {
  nationality: "ملیت",
  position: "پست",
  clubs: "باشگاه‌ها",
  achievement: "افتخارات",
  award: "جوایز و القاب آماری",
  nickname: "لقب",
  teammate: "هم‌تیمی",
  coach: "مربی",
  shirt_number: "شماره پیراهن",
  era: "دوره فعالیت",
  record: "رکورد",
  transfer: "نقل‌وانتقال",
  trait: "ویژگی فردی",
};

export const MYSTERY_CATEGORIES = [
  { slug: "world_football", titleFa: "فوتبال جهان" },
  { slug: "iran_football", titleFa: "فوتبال ایران" },
  { slug: "world_cup", titleFa: "جام جهانی" },
  { slug: "legends", titleFa: "اسطوره‌ها" },
  { slug: "ucl", titleFa: "لیگ قهرمانان" },
  { slug: "nostalgia", titleFa: "فوتبال نوستالژیک" },
  { slug: "current_stars", titleFa: "ستارگان فعلی" },
  { slug: "iran_legionnaires", titleFa: "لژیونرهای ایرانی" },
  { slug: "mixed", titleFa: "ترکیبی" },
] as const;

export const BASE_SCORES = [100, 80, 60, 40, 20] as const;
export const MYSTERY_CLUE_COUNT = 5;
export const MYSTERY_PUZZLES_PER_MATCH = 5;
export const MYSTERY_PUZZLES_DAILY = 3;
export const MYSTERY_RULE = "mystery-v1";
export const MYSTERY_DAILY_RULE = "mystery-daily-v1";
export const DEFAULT_WRONG_PENALTY = 5;
export const DEFAULT_MIN_CORRECT_SCORE = 5;

/** True for mystery solo + duel rule versions (prefix match). */
export function isMysteryRule(ruleVersion: string | null | undefined): boolean {
  return typeof ruleVersion === "string" && ruleVersion.startsWith("mystery");
}

export function isMysteryDailyRule(ruleVersion: string | null | undefined): boolean {
  return typeof ruleVersion === "string" && ruleVersion.startsWith("mystery-daily");
}

export type MysteryClue = {
  order: number;
  type: MysteryClueType;
  textFa: string;
  baseScore: number;
};

export type MysteryPuzzleStateStatus = "ACTIVE" | "SOLVED" | "FAILED";

export type MysteryPuzzleState = {
  puzzleId: string;
  version: number;
  cluesRevealed: number;
  wrongGuesses: number;
  status: MysteryPuzzleStateStatus;
  score: number;
};

/** Per-seat progress stored inside MysteryHand.states for duel (v2). */
export type MysterySeatProgress = {
  currentIndex: number;
  totalScore: number;
  status: "PLAYING" | "COMPLETED";
  states: MysteryPuzzleState[];
};

export type MysteryHandStatesV2 = {
  v: 2;
  bySeat: Record<string, MysterySeatProgress>;
};

export type ClientMysteryClue = {
  order: number;
  type: MysteryClueType;
  typeLabelFa: string;
  textFa: string;
  baseScore: number;
};

export type ClientMysteryPuzzleView = {
  index: number;
  total: number;
  puzzleKey?: string;
  categorySlug: string;
  categoryTitleFa: string;
  difficulty: string;
  cluesRevealed: number;
  clueCount: number;
  wrongGuesses: number;
  potentialScore: number;
  wrongPenalty: number;
  clues: ClientMysteryClue[];
  locked: { order: number; baseScore: number }[];
  status: MysteryPuzzleStateStatus;
};

export type MysteryRevealPayload = {
  nameFa: string;
  nameEn: string | null;
  nationalityFa: string | null;
  positionFa: string | null;
  blurbFa: string | null;
  imageUrl: string | null;
  score: number;
  cluesUsed: number;
  wrongGuesses: number;
  solved: boolean;
};
