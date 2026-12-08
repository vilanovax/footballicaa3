import { prisma } from "@/lib/db";
import { leagueFromRating } from "@/lib/league";

export type LeaderboardBoard = "rating" | "xp";
export { leagueFromRating };

const BOARD_CACHE_TTL_MS = 30_000;
const TOTAL_CACHE_TTL_MS = 60_000;

type BoardCache = {
  rows: {
    rank: number;
    userId: string;
    name: string;
    avatarKey: string | null;
    rating: number;
    xp: number;
    level: number;
    fan: number;
    league: string;
    delta: string;
  }[];
  expiresAt: number;
};

const boardCache = new Map<string, BoardCache>();
let totalCache: { value: number; expiresAt: number } | null = null;

async function loadBoardRows(board: LeaderboardBoard, limit: number) {
  const key = `${board}:${limit}`;
  const hit = boardCache.get(key);
  if (hit && hit.expiresAt > performance.now()) return hit.rows;

  const orderBy =
    board === "xp" ? ({ xp: "desc" as const }) : ({ ratingClassic: "desc" as const });

  const users = await prisma.user.findMany({
    orderBy: [orderBy, { id: "asc" }],
    take: limit,
    select: {
      id: true,
      displayName: true,
      avatarKey: true,
      ratingClassic: true,
      xp: true,
      level: true,
      fan: true,
    },
  });

  const rows = users.map((u, index) => ({
    rank: index + 1,
    userId: u.id,
    name: u.displayName,
    avatarKey: u.avatarKey,
    rating: u.ratingClassic,
    xp: u.xp,
    level: u.level,
    fan: u.fan,
    league: leagueFromRating(u.ratingClassic),
    delta: "0",
  }));

  boardCache.set(key, { rows, expiresAt: performance.now() + BOARD_CACHE_TTL_MS });
  return rows;
}

async function loadUserTotal() {
  if (totalCache && totalCache.expiresAt > performance.now()) return totalCache.value;
  const total = await prisma.user.count();
  totalCache = { value: total, expiresAt: performance.now() + TOTAL_CACHE_TTL_MS };
  return total;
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
        league: onBoard.league,
        name: onBoard.name,
        avatarKey: onBoard.avatarKey,
      };
    } else {
      const viewer = await prisma.user.findUnique({
        where: { id: opts.viewerId },
        select: { displayName: true, avatarKey: true, ratingClassic: true, xp: true },
      });
      if (viewer) {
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
          league: leagueFromRating(viewer.ratingClassic),
          name: viewer.displayName,
          avatarKey: viewer.avatarKey,
        };
      }
    }
  }

  return { board: opts.board, rows, me, total: await loadUserTotal() };
}
