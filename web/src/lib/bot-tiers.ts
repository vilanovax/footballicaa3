/**
 * Friendly duel bot difficulty — seat-bot (no User row).
 * Tier from host level / ratingClassic; accuracy knobs live on GameConfig.
 */

export const BOT_TIER_IDS = ["EASY", "FAIR", "HARD"] as const;
export type BotTierId = (typeof BOT_TIER_IDS)[number];

export type BotTierKnobs = {
  botEasyAccuracyPct: number;
  botFairAccuracyPct: number;
  botHardAccuracyPct: number;
  botFairMinLevel: number;
  botHardMinLevel: number;
  botFairMinRating: number;
  botHardMinRating: number;
};

export const BOT_TIER_DEFAULTS: BotTierKnobs = {
  botEasyAccuracyPct: 55,
  botFairAccuracyPct: 70,
  botHardAccuracyPct: 85,
  botFairMinLevel: 5,
  botHardMinLevel: 15,
  botFairMinRating: 1050,
  botHardMinRating: 1250,
};

const OPTION_KEYS = ["A", "B", "C", "D"] as const;

const DISPLAY: Record<BotTierId, string> = {
  EASY: "آرش قاسمی",
  FAIR: "کیان رضایی",
  HARD: "پویا مرادی",
};

const TIME_MS: Record<BotTierId, { min: number; span: number }> = {
  EASY: { min: 4500, span: 9000 },
  FAIR: { min: 2500, span: 7000 },
  HARD: { min: 1200, span: 4500 },
};

export function isBotTierId(v: unknown): v is BotTierId {
  return typeof v === "string" && (BOT_TIER_IDS as readonly string[]).includes(v);
}

export function botDisplayName(tier: BotTierId | null | undefined): string {
  if (tier && isBotTierId(tier)) return DISPLAY[tier];
  return "حریف";
}

/** HARD if either gate clears; else FAIR; else EASY — with soft adjacent jitter. */
export function selectBotTier(
  host: { level: number; ratingClassic: number },
  knobs: BotTierKnobs,
  rng: () => number = Math.random,
): BotTierId {
  const level = Number.isFinite(host.level) ? Math.max(1, Math.floor(host.level)) : 1;
  const rating = Number.isFinite(host.ratingClassic)
    ? Math.floor(host.ratingClassic)
    : 1000;

  let base: BotTierId = "EASY";
  if (level >= knobs.botHardMinLevel || rating >= knobs.botHardMinRating) {
    base = "HARD";
  } else if (level >= knobs.botFairMinLevel || rating >= knobs.botFairMinRating) {
    base = "FAIR";
  }

  // ~28% chance of adjacent tier so mid-level hosts don't always meet the same band.
  if (rng() >= 0.28) return base;
  if (base === "FAIR") return rng() < 0.5 ? "EASY" : "HARD";
  if (base === "EASY") return "FAIR";
  return "FAIR";
}

export function accuracyPctForTier(tier: BotTierId, knobs: BotTierKnobs): number {
  const raw =
    tier === "HARD"
      ? knobs.botHardAccuracyPct
      : tier === "FAIR"
        ? knobs.botFairAccuracyPct
        : knobs.botEasyAccuracyPct;
  return Math.min(95, Math.max(20, Math.floor(raw)));
}

export function pickBotTierKnobs(
  row: Partial<BotTierKnobs> | null | undefined,
): BotTierKnobs {
  return {
    botEasyAccuracyPct: numOr(
      row?.botEasyAccuracyPct,
      BOT_TIER_DEFAULTS.botEasyAccuracyPct,
    ),
    botFairAccuracyPct: numOr(
      row?.botFairAccuracyPct,
      BOT_TIER_DEFAULTS.botFairAccuracyPct,
    ),
    botHardAccuracyPct: numOr(
      row?.botHardAccuracyPct,
      BOT_TIER_DEFAULTS.botHardAccuracyPct,
    ),
    botFairMinLevel: numOr(row?.botFairMinLevel, BOT_TIER_DEFAULTS.botFairMinLevel),
    botHardMinLevel: numOr(row?.botHardMinLevel, BOT_TIER_DEFAULTS.botHardMinLevel),
    botFairMinRating: numOr(row?.botFairMinRating, BOT_TIER_DEFAULTS.botFairMinRating),
    botHardMinRating: numOr(row?.botHardMinRating, BOT_TIER_DEFAULTS.botHardMinRating),
  };
}

function numOr(v: unknown, fallback: number) {
  return typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : fallback;
}

export type BotAnswerDraft = {
  questionIndex: number;
  questionId: string;
  selectedKey: string;
  isCorrect: boolean;
  timeMs: number;
};

/**
 * Simulate seat-1 answers for the same question order as the host.
 * `rng` injectable for tests (default Math.random).
 */
export function simulateBotAnswers(opts: {
  questionIds: string[];
  correctById: Map<string, string>;
  tier: BotTierId;
  knobs: BotTierKnobs;
  /** Persona override; clamped 20–95. */
  accuracyPctOverride?: number | null;
  rng?: () => number;
}): { answers: BotAnswerDraft[]; score: number; correctCount: number; accuracyPct: number } {
  const rng = opts.rng ?? Math.random;
  const accuracyPct =
    typeof opts.accuracyPctOverride === "number" && Number.isFinite(opts.accuracyPctOverride)
      ? Math.min(95, Math.max(20, Math.floor(opts.accuracyPctOverride)))
      : accuracyPctForTier(opts.tier, opts.knobs);
  const pHit = accuracyPct / 100;
  const time = TIME_MS[opts.tier];
  let score = 0;
  let correctCount = 0;

  const answers = opts.questionIds.map((questionId, questionIndex) => {
    const correct = opts.correctById.get(questionId) ?? "A";
    const hit = rng() < pHit;
    const wrongPool = OPTION_KEYS.filter((k) => k !== correct);
    const selectedKey = hit
      ? correct
      : wrongPool[Math.floor(rng() * wrongPool.length)]!;
    const isCorrect = selectedKey === correct;
    if (isCorrect) {
      score += 100;
      correctCount += 1;
    }
    const timeMs = time.min + Math.floor(rng() * time.span);
    return {
      questionIndex,
      questionId,
      selectedKey,
      isCorrect,
      timeMs,
    };
  });

  return { answers, score, correctCount, accuracyPct };
}
