import type { MatchKind } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  duelSeatRewards,
  loadBalanceConfig,
  rankedFanForOutcome,
  soloRewards,
  type RewardBundle,
} from "@/lib/balance";
import {
  clubPathOutcomeSnapshot,
  isClubRule,
  parseClubKhan,
} from "@/lib/club-path";
import { isCategoryRivalRule } from "@/lib/duel/category-rival";
import { isTacticalRule } from "@/lib/duel/tactical";
import { isDuelKind } from "@/lib/duel/transitions";
import { getGameConfig } from "@/lib/game-config";
import { storedSeatRewards } from "@/lib/match-rewards";
import { isHigherSuddenRule } from "@/lib/modes";
import { readSeatProgress } from "@/lib/mystery/hand-state";
import { isMysteryDailyRule, isMysteryRule } from "@/lib/mystery/types";
import { resolveDuelEconomyFlags } from "@/lib/reward-policy";
import {
  computeSoloDisplayRewards,
  peekGrantedSoloRecord,
  peekGrantedSoloRewards,
} from "@/lib/solo-finish";
import { isWeeklyCupRule } from "@/lib/weekly-cup";

export type MatchResultMode =
  | "solo"
  | "daily"
  | "career"
  | "higher"
  | "higher-duel"
  | "missing"
  | "kit"
  | "logo"
  | "silhouette"
  | "stadium"
  | "speed"
  | "survival"
  | "streak"
  | "marathon"
  | "penalty"
  | "practice"
  | "weekly-cup"
  | "ranked"
  | "friendly"
  | "tactical"
  | "tactical-ranked"
  | "category-rival";

export type MatchResultPayload = {
  matchId: string;
  kind: MatchKind;
  status: string;
  mode: MatchResultMode;
  club: boolean;
  categorySlug: string | null;
  clubTitleFa: string | null;
  score: number;
  correctCount: number;
  total: number;
  rewards: RewardBundle | null;
  recordUpdated: boolean;
  best: number | null;
  elo: { before: number; delta: number; after: number } | null;
  clubPath: Awaited<ReturnType<typeof clubPathOutcomeSnapshot>>;
};

function modeForMatch(opts: {
  kind: MatchKind;
  rule: string;
  categorySlug: string | null;
}): MatchResultMode {
  const rule = opts.rule;
  if (opts.kind === "SOLO") {
    if (rule.startsWith("daily") || isMysteryDailyRule(rule)) return "daily";
    if (isWeeklyCupRule(rule)) return "weekly-cup";
    if (rule.includes("career")) return "career";
    if (isHigherSuddenRule(rule)) return "higher";
    if (rule.includes("missing")) return "missing";
    if (rule.includes("logo")) return "logo";
    if (rule.includes("kit")) return "kit";
    if (rule.includes("silhouette")) return "silhouette";
    if (rule.includes("stadium")) return "stadium";
    if (rule.startsWith("speed")) return "speed";
    if (rule.startsWith("survival")) return "survival";
    if (rule.startsWith("streak")) return "streak";
    if (rule.startsWith("marathon")) return "marathon";
    if (rule.startsWith("penalty")) return "penalty";
    if (rule.startsWith("practice")) return "practice";
    return "solo";
  }
  if (isTacticalRule(rule)) {
    return opts.kind === "RANKED_DUEL" ? "tactical-ranked" : "tactical";
  }
  if (isCategoryRivalRule(rule)) return "category-rival";
  if (isHigherSuddenRule(rule)) return "higher-duel";
  return opts.kind === "RANKED_DUEL" ? "ranked" : "friendly";
}

async function recomputeDuelRewards(opts: {
  userId: string;
  kind: MatchKind;
  isPrivate: boolean;
  correctCount: number;
  ratingDelta: number | null;
  completedAt: Date;
}): Promise<RewardBundle> {
  const balance = await loadBalanceConfig();
  const flags = await resolveDuelEconomyFlags({
    userId: opts.userId,
    kind: opts.kind === "RANKED_DUEL" ? "RANKED_DUEL" : "FRIENDLY_DUEL",
    isPrivate: opts.isPrivate,
    cfg: balance,
  });
  // Historical friendly caps use "now". A finished result is shown right after
  // the grant, so the live cap matches the payout the player just received.
  void opts.completedAt;
  const rewards = duelSeatRewards(opts.correctCount, balance, flags);
  if (opts.kind === "RANKED_DUEL" && opts.ratingDelta != null) {
    const outcome = opts.ratingDelta > 0 ? 1 : opts.ratingDelta < 0 ? 0 : 0.5;
    return { ...rewards, fan: rankedFanForOutcome(outcome, balance) };
  }
  return rewards;
}

async function recomputeMysteryRewards(opts: {
  rule: string;
  solvedCount: number;
  score: number;
}): Promise<RewardBundle> {
  if (isMysteryDailyRule(opts.rule)) {
    const { dailyRewardBundle } = await import("@/lib/daily");
    return dailyRewardBundle(opts.solvedCount);
  }
  const units = Math.max(opts.solvedCount, Math.round(opts.score / 100));
  return soloRewards(units, await loadBalanceConfig());
}

/** Canonical result for the signed-in participant. URL numbers are not an input. */
export async function loadMatchResult(opts: {
  userId: string;
  matchId: string;
}): Promise<MatchResultPayload> {
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: { where: { userId: opts.userId } },
      turns: {
        where: { answeredAt: { not: null } },
        select: { seat: true, isCorrect: true },
      },
      mysteryHand: true,
    },
  });
  const me = match?.players[0];
  if (!match || !me) {
    throw Object.assign(new Error("نتیجه پیدا نشد"), { status: 404 });
  }

  const rule = match.ruleVersion || "classic-v1";
  const mode = modeForMatch({
    kind: match.kind,
    rule,
    categorySlug: match.categorySlug,
  });
  const club = match.kind === "SOLO" && isClubRule(rule);
  const seatTurns = match.turns.filter((turn) => turn.seat === me.seat);
  const answeredCount = seatTurns.length;
  let correctCount = seatTurns.filter((turn) => turn.isCorrect).length;
  let total = match.questionCount;
  let solvedCount = correctCount;

  if (match.mysteryHand && isMysteryRule(rule)) {
    const progress = readSeatProgress(match.mysteryHand, me.seat);
    solvedCount = progress.states.filter((state) => state.status === "SOLVED").length;
    correctCount = solvedCount;
    total = Math.max(progress.states.length, match.mysteryHand.puzzleIds.length, 1);
  } else if (isHigherSuddenRule(rule) || rule.startsWith("speed") || rule.startsWith("survival") || rule.startsWith("streak") || rule.startsWith("marathon") || rule.startsWith("penalty") || rule.startsWith("practice")) {
    total = Math.max(answeredCount, match.questionCount > 0 && answeredCount === 0 ? match.questionCount : answeredCount, 1);
  }

  const completed = match.status === "COMPLETED";
  let rewards: RewardBundle | null = completed ? storedSeatRewards(me) : null;
  if (completed && !rewards) {
    rewards = peekGrantedSoloRewards(match.id);
  }
  if (completed && !rewards) {
    if (isMysteryRule(rule) && match.kind === "SOLO") {
      rewards = await recomputeMysteryRewards({
        rule,
        solvedCount,
        score: me.score,
      });
    } else if (match.kind === "SOLO") {
      rewards = await computeSoloDisplayRewards({
        rule,
        correctCount,
        categorySlug: match.categorySlug,
      });
    } else if (isDuelKind(match.kind)) {
      const units = isMysteryRule(rule)
        ? Math.max(1, Math.round(me.score / 100))
        : correctCount;
      rewards = await recomputeDuelRewards({
        userId: opts.userId,
        kind: match.kind,
        isPrivate: match.isPrivate,
        correctCount: units,
        ratingDelta: me.ratingDelta,
        completedAt: match.updatedAt,
      });
    }
  }

  const cachedRecord = peekGrantedSoloRecord(match.id);
  const user = await prisma.user.findUnique({
    where: { id: opts.userId },
    select: { soloBestScore: true, higherBestStreak: true },
  });
  const higher = isHigherSuddenRule(rule) && match.kind === "SOLO";
  const best = higher
    ? (user?.higherBestStreak ?? null)
    : match.kind === "SOLO"
      ? (user?.soloBestScore ?? null)
      : null;

  let clubPath: MatchResultPayload["clubPath"] = null;
  let clubTitleFa: string | null = null;
  if (club && completed && match.categorySlug) {
    const cfg = await getGameConfig();
    const maxWrongs = Math.max(1, Math.min(10, cfg.clubMaxWrongs || 3));
    const wrongCount = Math.max(0, answeredCount - correctCount);
    clubPath = await clubPathOutcomeSnapshot({
      userId: opts.userId,
      categorySlug: match.categorySlug,
      khan: parseClubKhan(rule) ?? 1,
      correctCount,
      attemptCount: answeredCount,
      wrongCount,
      maxWrongs,
    });
    clubTitleFa = clubPath?.clubTitleFa ?? null;
  }

  return {
    matchId: match.id,
    kind: match.kind,
    status: match.status,
    mode,
    club,
    categorySlug: match.categorySlug,
    clubTitleFa,
    score: me.score,
    correctCount,
    total,
    rewards: completed ? rewards : null,
    recordUpdated: Boolean(cachedRecord?.updated),
    best: cachedRecord?.best ?? best,
    elo:
      completed && me.ratingBefore != null && me.ratingDelta != null
        ? {
            before: me.ratingBefore,
            delta: me.ratingDelta,
            after: me.ratingBefore + me.ratingDelta,
          }
        : null,
    clubPath,
  };
}
