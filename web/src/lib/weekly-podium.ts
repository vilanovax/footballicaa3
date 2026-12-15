import { prisma } from "@/lib/db";
import {
  loadBalanceConfig,
  weeklyPodiumCoins,
  type BalanceConfig,
} from "@/lib/balance";
import { periodKeyFor, periodResetsAt } from "@/lib/mission-period";
import { isTestDisplayName } from "@/lib/phone-mask";

/** Boards that receive weekly podium payouts. */
export const PODIUM_BOARDS = [
  "rating",
  "higher-week",
  "speed-week",
  "streak-week",
  "penalty-week",
] as const;

export type PodiumBoard = (typeof PODIUM_BOARDS)[number];

const VISION_PREFIX: Record<"speed-week" | "streak-week" | "penalty-week", string> = {
  "speed-week": "speed",
  "streak-week": "streak",
  "penalty-week": "penalty",
};

/** Fan for rating-league podium only (social prestige). */
const RATING_PODIUM_FAN = [50, 30, 15] as const;

export type WeekBounds = {
  weekKey: string;
  start: Date;
  endExclusive: Date;
};

export type PodiumWinner = {
  place: number;
  userId: string;
  displayName: string;
  score: number;
  coin: number;
  fan: number;
};

export type BoardSettleResult = {
  board: PodiumBoard;
  weekKey: string;
  skipped: boolean;
  reason?: string;
  winners: PodiumWinner[];
};

export type SettleResult = {
  weekKey: string;
  boards: BoardSettleResult[];
  paidCoin: number;
  paidFan: number;
};

/** Current Tehran ISO week [start, nextMonday). */
export function currentTehranWeekBounds(now = new Date()): WeekBounds {
  const endExclusive = periodResetsAt("weekly", now);
  const start = new Date(endExclusive.getTime() - 7 * 86_400_000);
  return {
    weekKey: periodKeyFor("weekly", now),
    start,
    endExclusive,
  };
}

/** The week that just ended — settlement target. */
export function previousTehranWeekBounds(now = new Date()): WeekBounds {
  const current = currentTehranWeekBounds(now);
  const endExclusive = current.start;
  const start = new Date(endExclusive.getTime() - 7 * 86_400_000);
  const probe = new Date(start.getTime() + 12 * 3_600_000);
  return {
    weekKey: periodKeyFor("weekly", probe),
    start,
    endExclusive,
  };
}

function coinsForPlace(place: number, cfg: BalanceConfig) {
  const [c1, c2, c3] = weeklyPodiumCoins(cfg);
  if (place === 1) return c1;
  if (place === 2) return c2;
  if (place === 3) return c3;
  return 0;
}

function fanForPlace(board: PodiumBoard, place: number) {
  if (board !== "rating") return 0;
  if (place < 1 || place > 3) return 0;
  return RATING_PODIUM_FAN[place - 1] ?? 0;
}

type RankedSeat = { userId: string; displayName: string; score: number };

async function topRatingSeats(limit = 3): Promise<RankedSeat[]> {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: [{ ratingClassic: "desc" }, { id: "asc" }],
    take: 80,
    select: { id: true, displayName: true, ratingClassic: true },
  });
  return users
    .filter((u) => !isTestDisplayName(u.displayName))
    .slice(0, limit)
    .map((u) => ({
      userId: u.id,
      displayName: u.displayName,
      score: u.ratingClassic,
    }));
}

async function topWeekScoreSeats(opts: {
  rulePrefix: string;
  start: Date;
  endExclusive: Date;
  soloOnly: boolean;
  limit?: number;
}): Promise<RankedSeat[]> {
  const limit = opts.limit ?? 3;
  const grouped = await prisma.matchPlayer.groupBy({
    by: ["userId"],
    where: {
      userId: { not: null },
      finished: true,
      score: { gt: 0 },
      match: {
        status: "COMPLETED",
        ...(opts.soloOnly ? { kind: "SOLO" as const } : {}),
        ruleVersion: { startsWith: opts.rulePrefix },
        updatedAt: { gte: opts.start, lt: opts.endExclusive },
      },
    },
    _max: { score: true },
  });

  const ranked = grouped
    .filter((g): g is typeof g & { userId: string } => Boolean(g.userId))
    .map((g) => ({ userId: g.userId, score: g._max.score ?? 0 }))
    .filter((g) => g.score > 0)
    .sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId))
    .slice(0, 40);

  if (ranked.length === 0) return [];

  const users = await prisma.user.findMany({
    where: { id: { in: ranked.map((r) => r.userId) }, isActive: true },
    select: { id: true, displayName: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));

  const seats: RankedSeat[] = [];
  for (const row of ranked) {
    const u = byId.get(row.userId);
    if (!u || isTestDisplayName(u.displayName)) continue;
    seats.push({ userId: u.id, displayName: u.displayName, score: row.score });
    if (seats.length >= limit) break;
  }
  return seats;
}

async function resolveBoardSeats(
  board: PodiumBoard,
  bounds: WeekBounds,
): Promise<RankedSeat[]> {
  if (board === "rating") {
    // Snapshot Elo ladder at settlement — standard "league end" payout.
    return topRatingSeats(3);
  }
  if (board === "higher-week") {
    return topWeekScoreSeats({
      rulePrefix: "higher",
      start: bounds.start,
      endExclusive: bounds.endExclusive,
      soloOnly: false,
    });
  }
  return topWeekScoreSeats({
    rulePrefix: VISION_PREFIX[board],
    start: bounds.start,
    endExclusive: bounds.endExclusive,
    soloOnly: true,
  });
}

async function settleOneBoard(opts: {
  board: PodiumBoard;
  bounds: WeekBounds;
  cfg: BalanceConfig;
}): Promise<BoardSettleResult> {
  const { board, bounds, cfg } = opts;
  const existing = await prisma.weeklyPodiumPayout.count({
    where: { weekKey: bounds.weekKey, board },
  });
  if (existing > 0) {
    const rows = await prisma.weeklyPodiumPayout.findMany({
      where: { weekKey: bounds.weekKey, board },
      orderBy: { place: "asc" },
      include: { user: { select: { displayName: true } } },
    });
    return {
      board,
      weekKey: bounds.weekKey,
      skipped: true,
      reason: "already_settled",
      winners: rows.map((r) => ({
        place: r.place,
        userId: r.userId,
        displayName: r.user.displayName,
        score: r.score,
        coin: r.coin,
        fan: r.fan,
      })),
    };
  }

  const seats = await resolveBoardSeats(board, bounds);
  if (seats.length === 0) {
    return {
      board,
      weekKey: bounds.weekKey,
      skipped: true,
      reason: "empty_board",
      winners: [],
    };
  }

  const winners: PodiumWinner[] = seats.map((seat, i) => {
    const place = i + 1;
    return {
      place,
      userId: seat.userId,
      displayName: seat.displayName,
      score: seat.score,
      coin: coinsForPlace(place, cfg),
      fan: fanForPlace(board, place),
    };
  });

  const paid: PodiumWinner[] = [];
  await prisma.$transaction(async (tx) => {
    for (const w of winners) {
      if (w.coin <= 0 && w.fan <= 0) continue;
      try {
        await tx.weeklyPodiumPayout.create({
          data: {
            weekKey: bounds.weekKey,
            board,
            place: w.place,
            userId: w.userId,
            coin: w.coin,
            fan: w.fan,
            score: w.score,
          },
        });
      } catch {
        // Unique race — another worker already paid this place.
        continue;
      }
      await tx.user.update({
        where: { id: w.userId },
        data: {
          ...(w.coin > 0 ? { coin: { increment: w.coin } } : {}),
          ...(w.fan > 0 ? { fan: { increment: w.fan } } : {}),
        },
      });
      paid.push(w);
    }
  });

  return {
    board,
    weekKey: bounds.weekKey,
    skipped: paid.length === 0,
    reason: paid.length === 0 ? "race_or_zero" : undefined,
    winners: paid.length ? paid : winners,
  };
}

/**
 * Settle podium payouts for the previous Tehran week (idempotent).
 * Safe to call from cron, admin, or lazy read paths.
 */
export async function settleWeeklyPodium(opts?: {
  now?: Date;
  boards?: PodiumBoard[];
}): Promise<SettleResult> {
  const now = opts?.now ?? new Date();
  const bounds = previousTehranWeekBounds(now);
  const cfg = await loadBalanceConfig();
  const boards = opts?.boards ?? [...PODIUM_BOARDS];
  const results: BoardSettleResult[] = [];

  for (const board of boards) {
    results.push(await settleOneBoard({ board, bounds, cfg }));
  }

  let paidCoin = 0;
  let paidFan = 0;
  for (const r of results) {
    if (r.skipped && r.reason === "already_settled") continue;
    for (const w of r.winners) {
      paidCoin += w.coin;
      paidFan += w.fan;
    }
  }

  return { weekKey: bounds.weekKey, boards: results, paidCoin, paidFan };
}

let settleInflight: Promise<SettleResult> | null = null;
let lastSettleAt = 0;
const SETTLE_THROTTLE_MS = 60_000;

/** Fire-and-forget settle with throttle (leaderboard / home warm path). */
export function scheduleWeeklyPodiumSettle(opts?: { force?: boolean }) {
  const now = Date.now();
  if (!opts?.force && (settleInflight || now - lastSettleAt < SETTLE_THROTTLE_MS)) {
    return;
  }
  lastSettleAt = now;
  settleInflight = settleWeeklyPodium()
    .catch(() => null)
    .then((r) => {
      settleInflight = null;
      return (
        r ?? {
          weekKey: "",
          boards: [],
          paidCoin: 0,
          paidFan: 0,
        }
      );
    }) as Promise<SettleResult>;
}

export async function listPayoutsForWeek(weekKey: string) {
  return prisma.weeklyPodiumPayout.findMany({
    where: { weekKey },
    orderBy: [{ board: "asc" }, { place: "asc" }],
    include: {
      user: { select: { id: true, displayName: true, avatarKey: true } },
    },
  });
}

export async function latestSettledWeekKey() {
  const row = await prisma.weeklyPodiumPayout.findFirst({
    orderBy: { createdAt: "desc" },
    select: { weekKey: true },
  });
  return row?.weekKey ?? null;
}
