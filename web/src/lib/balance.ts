import type { GameConfig } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { EloOutcome } from "@/lib/elo";

/** Subset of GameConfig used for Ship Classic rewards / Elo K. */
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
>;

export type RewardBundle = {
  xp: number;
  coin: number;
  money: number;
  fan: number;
};

export const BALANCE_DEFAULTS: BalanceConfig = {
  soloXpBase: 20,
  soloXpPerCorrect: 5,
  soloCoinBase: 5,
  soloCoinPerCorrect: 1,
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
  rankedXpBonus: 15,
  rankedCoinBonus: 5,
  eloK: 32,
  eloProvisionalK: 40,
  eloProvisionalGames: 20,
};

export async function loadBalanceConfig(): Promise<BalanceConfig> {
  const row = await prisma.gameConfig.upsert({
    where: { id: "default" },
    create: { id: "default", otpDevCode: "123456" },
    update: {},
  });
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
  };
}

function clampCorrect(n: number) {
  return Math.max(0, Math.min(10, Math.floor(n)));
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

export function duelSeatRewards(
  correctCount: number,
  cfg: BalanceConfig = BALANCE_DEFAULTS,
  opts?: { ranked?: boolean },
): RewardBundle {
  const c = clampCorrect(correctCount);
  const ranked = opts?.ranked === true;
  return {
    xp: cfg.duelXpBase + c * cfg.duelXpPerCorrect + (ranked ? cfg.rankedXpBonus : 0),
    coin: cfg.duelCoinBase + c * cfg.duelCoinPerCorrect + (ranked ? cfg.rankedCoinBonus : 0),
    money: cfg.duelMoneyBase + c * cfg.duelMoneyPerCorrect,
    fan: 0,
  };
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
