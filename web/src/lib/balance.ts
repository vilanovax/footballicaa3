import type { GameConfig } from "@prisma/client";
import type { EloOutcome } from "@/lib/elo";
import { getGameConfig } from "@/lib/game-config";

/** Subset of GameConfig used for Ship Classic rewards / Elo K / anti-farm. */
export type BalanceConfig = Pick<
  GameConfig,
  | "soloXpBase"
  | "soloXpPerCorrect"
  | "soloCoinBase"
  | "soloCoinPerCorrect"
  | "soloMoneyBase"
  | "soloMoneyPerCorrect"
  | "duelXpBase"
  | "duelXpPerCorrect"
  | "duelCoinBase"
  | "duelCoinPerCorrect"
  | "duelMoneyBase"
  | "duelMoneyPerCorrect"
  | "rankedFanWin"
  | "rankedFanDraw"
  | "rankedFanLoss"
  | "rankedXpBonus"
  | "rankedCoinBonus"
  | "eloK"
  | "eloProvisionalK"
  | "eloProvisionalGames"
  | "friendlyDailyFullCoinMatches"
  | "soloRecordCoinBonus"
  | "visionXpBase"
  | "visionXpPerCorrect"
  | "visionCoinMinCorrect"
  | "visionCoinBase"
  | "visionCoinPerCorrect"
  | "weeklyPodiumCoin1"
  | "weeklyPodiumCoin2"
  | "weeklyPodiumCoin3"
>;

export type RewardBundle = {
  xp: number;
  coin: number;
  money: number;
  fan: number;
};

export type DuelRewardOpts = {
  ranked?: boolean;
  /** Private 6-digit invite — never grants coin/money (anti-collusion). */
  privateInvite?: boolean;
  /** False when public friendly already hit the daily coin cap. */
  coinEligible?: boolean;
};

/** Round to nearest 5 for clean UI numbers (consultant integer rule). */
export function roundReward(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n / 5) * 5;
}

export const BALANCE_DEFAULTS: BalanceConfig = {
  soloXpBase: 20,
  soloXpPerCorrect: 5,
  soloCoinBase: 2,
  soloCoinPerCorrect: 0,
  soloMoneyBase: 50,
  soloMoneyPerCorrect: 10,
  duelXpBase: 30,
  duelXpPerCorrect: 5,
  duelCoinBase: 8,
  duelCoinPerCorrect: 1,
  duelMoneyBase: 80,
  duelMoneyPerCorrect: 10,
  rankedFanWin: 30,
  rankedFanDraw: 12,
  rankedFanLoss: 5,
  rankedXpBonus: 20,
  rankedCoinBonus: 10,
  eloK: 32,
  eloProvisionalK: 40,
  eloProvisionalGames: 20,
  friendlyDailyFullCoinMatches: 5,
  soloRecordCoinBonus: 10,
  visionXpBase: 25,
  visionXpPerCorrect: 3,
  visionCoinMinCorrect: 5,
  visionCoinBase: 10,
  visionCoinPerCorrect: 2,
  weeklyPodiumCoin1: 100,
  weeklyPodiumCoin2: 60,
  weeklyPodiumCoin3: 40,
};

export async function loadBalanceConfig(): Promise<BalanceConfig> {
  const row = await getGameConfig();
  return {
    soloXpBase: row.soloXpBase,
    soloXpPerCorrect: row.soloXpPerCorrect,
    soloCoinBase: row.soloCoinBase,
    soloCoinPerCorrect: row.soloCoinPerCorrect,
    soloMoneyBase: row.soloMoneyBase,
    soloMoneyPerCorrect: row.soloMoneyPerCorrect,
    duelXpBase: row.duelXpBase,
    duelXpPerCorrect: row.duelXpPerCorrect,
    duelCoinBase: row.duelCoinBase,
    duelCoinPerCorrect: row.duelCoinPerCorrect,
    duelMoneyBase: row.duelMoneyBase,
    duelMoneyPerCorrect: row.duelMoneyPerCorrect,
    rankedFanWin: row.rankedFanWin,
    rankedFanDraw: row.rankedFanDraw,
    rankedFanLoss: row.rankedFanLoss,
    rankedXpBonus: row.rankedXpBonus,
    rankedCoinBonus: row.rankedCoinBonus,
    eloK: row.eloK,
    eloProvisionalK: row.eloProvisionalK,
    eloProvisionalGames: row.eloProvisionalGames,
    friendlyDailyFullCoinMatches: row.friendlyDailyFullCoinMatches,
    soloRecordCoinBonus: row.soloRecordCoinBonus,
    visionXpBase: row.visionXpBase,
    visionXpPerCorrect: row.visionXpPerCorrect,
    visionCoinMinCorrect: row.visionCoinMinCorrect,
    visionCoinBase: row.visionCoinBase,
    visionCoinPerCorrect: row.visionCoinPerCorrect,
    weeklyPodiumCoin1: row.weeklyPodiumCoin1,
    weeklyPodiumCoin2: row.weeklyPodiumCoin2,
    weeklyPodiumCoin3: row.weeklyPodiumCoin3,
  };
}

function clampCorrect(n: number) {
  return Math.max(0, Math.min(10, Math.floor(n)));
}

function clampVisionCorrect(n: number) {
  return Math.max(0, Math.min(90, Math.floor(n)));
}

export function soloRewards(correctCount: number, cfg: BalanceConfig = BALANCE_DEFAULTS): RewardBundle {
  const c = clampCorrect(correctCount);
  return {
    xp: cfg.soloXpBase + c * cfg.soloXpPerCorrect,
    coin: cfg.soloCoinBase + c * cfg.soloCoinPerCorrect,
    money: cfg.soloMoneyBase + c * cfg.soloMoneyPerCorrect,
    fan: 0,
  };
}

/**
 * Classic / tactical / mystery duel seat rewards.
 * Private invite → 0 coin & money. Over daily friendly cap → 0 coin.
 */
export function duelSeatRewards(
  correctCount: number,
  cfg: BalanceConfig = BALANCE_DEFAULTS,
  opts?: DuelRewardOpts,
): RewardBundle {
  const c = clampCorrect(correctCount);
  const ranked = opts?.ranked === true;
  const privateInvite = opts?.privateInvite === true;
  const coinEligible = opts?.coinEligible !== false;

  let xp = cfg.duelXpBase + c * cfg.duelXpPerCorrect + (ranked ? cfg.rankedXpBonus : 0);
  let coin = cfg.duelCoinBase + c * cfg.duelCoinPerCorrect + (ranked ? cfg.rankedCoinBonus : 0);
  let money = cfg.duelMoneyBase + c * cfg.duelMoneyPerCorrect;

  if (privateInvite) {
    // Anti-collusion: invite codes never mint spendable currency.
    coin = 0;
    money = 0;
    xp = Math.max(cfg.duelXpBase, Math.floor(xp * 0.5));
  } else if (!ranked && !coinEligible) {
    coin = 0;
  }

  return { xp, coin, money, fan: 0 };
}

/**
 * Vision timed modes: XP always; coin only after threshold (skill gate).
 * `minCorrect` override for short modes like Penalty (e.g. 3 of 5).
 */
export function visionRewards(
  correctCount: number,
  cfg: BalanceConfig = BALANCE_DEFAULTS,
  opts?: { minCorrect?: number },
): RewardBundle {
  const c = clampVisionCorrect(correctCount);
  const min = Math.max(1, opts?.minCorrect ?? cfg.visionCoinMinCorrect);
  const xp = cfg.visionXpBase + c * cfg.visionXpPerCorrect;
  const coin =
    c >= min
      ? roundReward(cfg.visionCoinBase + (c - min) * cfg.visionCoinPerCorrect)
      : 0;
  const money = c >= min ? roundReward(40 + (c - min) * 8) : roundReward(15 + c * 5);
  return { xp, coin, money, fan: 0 };
}

export function rankedFanForOutcome(
  outcome: EloOutcome,
  cfg: BalanceConfig = BALANCE_DEFAULTS,
): number {
  if (outcome === 1) return cfg.rankedFanWin;
  if (outcome === 0.5) return cfg.rankedFanDraw;
  return cfg.rankedFanLoss;
}

/** Higher K while under provisional game count (new accounts). */
export function eloKForGamesPlayed(gamesPlayed: number, cfg: BalanceConfig = BALANCE_DEFAULTS) {
  if (gamesPlayed < cfg.eloProvisionalGames) return cfg.eloProvisionalK;
  return cfg.eloK;
}

export function pairEloK(gamesA: number, gamesB: number, cfg: BalanceConfig = BALANCE_DEFAULTS) {
  return Math.max(eloKForGamesPlayed(gamesA, cfg), eloKForGamesPlayed(gamesB, cfg));
}

export function weeklyPodiumCoins(cfg: BalanceConfig = BALANCE_DEFAULTS) {
  return [cfg.weeklyPodiumCoin1, cfg.weeklyPodiumCoin2, cfg.weeklyPodiumCoin3] as const;
}
