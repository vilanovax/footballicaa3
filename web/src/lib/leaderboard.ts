import { prisma } from "@/lib/db";
import { leagueFromRating } from "@/lib/league";
import { periodKeyFor } from "@/lib/missions";
import { isTestDisplayName } from "@/lib/phone-mask";

export type LeaderboardBoard = "rating" | "xp" | "higher" | "higher-week";
export { leagueFromRating };

const BOARD_CACHE_TTL_MS = 30_000;
const TOTAL_CACHE_TTL_MS = 60_000;

export type LeaderboardRow = {
  rank: number;
  userId: string;
  name: string;
  avatarKey: string | null;
  rating: number;
  xp: number;
  /** Higher boards: streak length. Classic boards mirror rating/xp. */
  streak: number;
  level: number;
  fan: number;
  league: string;
  delta: string;
};

type BoardCache = {
  rows: LeaderboardRow[];
  expiresAt: number;
};

const boardCache = new Map<string, BoardCache>();
let totalCache: { value: number; expiresAt: number } | null = null;

export function parseLeaderboardBoard(raw: unknown): LeaderboardBoard {
  if (raw === "xp") return "xp";
  if (raw === "higher" || raw === "higher-all" || raw === "hl") return "higher";
  if (raw === "higher-week" || raw === "higher_week" || raw === "hl-week") return "higher-week";
  return "rating";
}

export function isHigherBoard(board: LeaderboardBoard) {
  return board === "higher" || board === "higher-week";
}

/** Monday 00:00 of the current Tehran week, as a UTC Date suitable for DB filters. */
export function tehranWeekStart(now = new Date()) {
  const key = periodKeyFor("weekly", now);
  // Walk backward until week key changes, then step forward one day.
  for (let i = 0; i <= 8; i++) {
    const probe = new Date(now.getTime() - i * 86_400_000);
    if (periodKeyFor("weekly", probe) !== key) {
      const start = new Date(probe.getTime() + 86_400_000);
      start.setUTCHours(0, 0, 0, 0);
      return start;
    }
  }
  const fallback = new Date(now);
  fallback.setUTCHours(0, 0, 0, 0);
  return fallback;
}

function toBoardRow(
  u: {
    id: string;
    displayName: string;
    avatarKey: string | null;
    ratingClassic: number;
    xp: number;
    level: number;
    fan: number;
    higherBestStreak: number;
  },
  rank: number,
  streak?: number,
): LeaderboardRow {
  return {
    rank,
    userId: u.id,
    name: u.displayName,
    avatarKey: u.avatarKey,
    rating: u.ratingClassic,
    xp: u.xp,
    streak: streak ?? u.higherBestStreak,
    level: u.level,
    fan: u.fan,
    league: leagueFromRating(u.ratingClassic),
    delta: "0",
  };
}

async function loadClassicBoardRows(board: "rating" | "xp", limit: number) {
  const orderBy =
    board === "xp" ? ({ xp: "desc" as const }) : ({ ratingClassic: "desc" as const });

  // Over-fetch then drop placeholder / smoke accounts so the public board stays clean.
  const users = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: [orderBy, { id: "asc" }],
    take: Math.min(500, Math.max(limit * 4, limit + 40)),
    select: {
      id: true,
      displayName: true,
      avatarKey: true,
      ratingClassic: true,
      xp: true,
      level: true,
      fan: true,
      higherBestStreak: true,
    },
  });

  return users
    .filter((u) => !isTestDisplayName(u.displayName))
    .slice(0, limit)
    .map((u, index) => toBoardRow(u, index + 1));
}

async function loadHigherAllTimeRows(limit: number) {
  const users = await prisma.user.findMany({
    where: { isActive: true, higherBestStreak: { gt: 0 } },
    orderBy: [{ higherBestStreak: "desc" }, { id: "asc" }],
    take: Math.min(500, Math.max(limit * 4, limit + 40)),
    select: {
      id: true,
      displayName: true,
      avatarKey: true,
      ratingClassic: true,
      xp: true,
      level: true,
      fan: true,
      higherBestStreak: true,
    },
  });

  return users
    .filter((u) => !isTestDisplayName(u.displayName))
    .slice(0, limit)
    .map((u, index) => toBoardRow(u, index + 1));
}

async function loadHigherWeekRows(limit: number) {
  const weekStart = tehranWeekStart();

  const grouped = await prisma.matchPlayer.groupBy({
    by: ["userId"],
    where: {
      userId: { not: null },
      finished: true,
      score: { gt: 0 },
      match: {
        status: "COMPLETED",
        ruleVersion: { startsWith: "higher" },
        updatedAt: { gte: weekStart },
      },
    },
    _max: { score: true },
  });

  const ranked = grouped
    .filter((g): g is typeof g & { userId: string } => Boolean(g.userId))
    .map((g) => ({
      userId: g.userId,
      streak: g._max.score ?? 0,
    }))
    .filter((g) => g.streak > 0)
    .sort((a, b) => b.streak - a.streak || a.userId.localeCompare(b.userId))
    .slice(0, limit);

  if (ranked.length === 0) return [] as LeaderboardRow[];

  const users = await prisma.user.findMany({
    where: { id: { in: ranked.map((r) => r.userId) } },
    select: {
      id: true,
      displayName: true,
      avatarKey: true,
      ratingClassic: true,
      xp: true,
      level: true,
      fan: true,
      higherBestStreak: true,
    },
  });
  const byId = new Map(users.map((u) => [u.id, u]));

  return ranked
    .flatMap((r) => {
      const u = byId.get(r.userId);
      if (!u || isTestDisplayName(u.displayName)) return [];
      return [{ u, streak: r.streak }];
    })
    .slice(0, limit)
    .map((row, index) => toBoardRow(row.u, index + 1, row.streak));
}

async function loadBoardRows(board: LeaderboardBoard, limit: number) {
  const key = `${board}:${limit}`;
  const hit = boardCache.get(key);
  if (hit && hit.expiresAt > performance.now()) return hit.rows;

  const rows =
    board === "higher"
      ? await loadHigherAllTimeRows(limit)
      : board === "higher-week"
        ? await loadHigherWeekRows(limit)
        : await loadClassicBoardRows(board, limit);

  boardCache.set(key, { rows, expiresAt: performance.now() + BOARD_CACHE_TTL_MS });
  return rows;
}

async function loadUserTotal() {
  if (totalCache && totalCache.expiresAt > performance.now()) return totalCache.value;
  const total = await prisma.user.count();
  totalCache = { value: total, expiresAt: performance.now() + TOTAL_CACHE_TTL_MS };
  return total;
}

async function viewerRankForHigherWeek(viewerId: string, streak: number) {
  if (streak <= 0) return { rank: 0, streak: 0 };
  const weekStart = tehranWeekStart();
  const grouped = await prisma.matchPlayer.groupBy({
    by: ["userId"],
    where: {
      userId: { not: null },
      finished: true,
      score: { gt: 0 },
      match: {
        status: "COMPLETED",
        ruleVersion: { startsWith: "higher" },
        updatedAt: { gte: weekStart },
      },
    },
    _max: { score: true },
  });
  const better = grouped.filter((g) => (g._max.score ?? 0) > streak).length;
  return { rank: better + 1, streak };
}

export async function getLeaderboard(opts: {
  board: LeaderboardBoard;
  limit?: number;
  viewerId?: string | null;
}) {
  const limit = Math.min(50, Math.max(5, opts.limit ?? 20));
  const baseRows = await loadBoardRows(opts.board, limit);

  const rows = baseRows.map((r) => ({
    ...r,
    me: opts.viewerId ? r.userId === opts.viewerId : false,
  }));

  let me:
    | {
        rank: number;
        rating: number;
        xp: number;
        streak: number;
        league: string;
        name: string;
        avatarKey: string | null;
      }
    | null = null;

  if (opts.viewerId) {
    const onBoard = rows.find((r) => r.me);
    if (onBoard) {
      me = {
        rank: onBoard.rank,
        rating: onBoard.rating,
        xp: onBoard.xp,
        streak: onBoard.streak,
        league: onBoard.league,
        name: onBoard.name,
        avatarKey: onBoard.avatarKey,
      };
    } else {
      const viewer = await prisma.user.findUnique({
        where: { id: opts.viewerId },
        select: {
          displayName: true,
          avatarKey: true,
          ratingClassic: true,
          xp: true,
          higherBestStreak: true,
        },
      });
      if (viewer) {
        if (opts.board === "higher") {
          const streak = viewer.higherBestStreak;
          const better =
            streak > 0
              ? await prisma.user.count({ where: { higherBestStreak: { gt: streak } } })
              : await prisma.user.count({ where: { higherBestStreak: { gt: 0 } } });
          me = {
            rank: streak > 0 ? better + 1 : 0,
            rating: viewer.ratingClassic,
            xp: viewer.xp,
            streak,
            league: leagueFromRating(viewer.ratingClassic),
            name: viewer.displayName,
            avatarKey: viewer.avatarKey,
          };
        } else if (opts.board === "higher-week") {
          const weekStart = tehranWeekStart();
          const mine = await prisma.matchPlayer.aggregate({
            where: {
              userId: opts.viewerId,
              finished: true,
              match: {
                status: "COMPLETED",
                ruleVersion: { startsWith: "higher" },
                updatedAt: { gte: weekStart },
              },
            },
            _max: { score: true },
          });
          const streak = mine._max.score ?? 0;
          const placed = await viewerRankForHigherWeek(opts.viewerId, streak);
          me = {
            rank: placed.rank,
            rating: viewer.ratingClassic,
            xp: viewer.xp,
            streak,
            league: leagueFromRating(viewer.ratingClassic),
            name: viewer.displayName,
            avatarKey: viewer.avatarKey,
          };
        } else {
          const better =
            opts.board === "xp"
              ? await prisma.user.count({ where: { xp: { gt: viewer.xp } } })
              : await prisma.user.count({
                  where: { ratingClassic: { gt: viewer.ratingClassic } },
                });
          me = {
            rank: better + 1,
            rating: viewer.ratingClassic,
            xp: viewer.xp,
            streak: viewer.higherBestStreak,
            league: leagueFromRating(viewer.ratingClassic),
            name: viewer.displayName,
            avatarKey: viewer.avatarKey,
          };
        }
      }
    }
  }

  return {
    board: opts.board,
    weekKey: opts.board === "higher-week" ? periodKeyFor("weekly") : null,
    rows,
    me,
    total: await loadUserTotal(),
  };
}
