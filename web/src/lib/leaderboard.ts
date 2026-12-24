import { prisma } from "@/lib/db";
import { leagueFromRating } from "@/lib/league";
import { periodKeyFor } from "@/lib/missions";
import { isTestDisplayName } from "@/lib/phone-mask";

export type LeaderboardBoard =
  | "rating"
  | "xp"
  | "higher"
  | "higher-week"
  | "speed-week"
  | "streak-week"
  | "penalty-week";

export type VisionWeekBoard = "speed-week" | "streak-week" | "penalty-week";

export { leagueFromRating };

const VISION_WEEK_PREFIX: Record<VisionWeekBoard, string> = {
  "speed-week": "speed",
  "streak-week": "streak",
  "penalty-week": "penalty",
};

const BOARD_CACHE_TTL_MS = 30_000;
const TOTAL_CACHE_TTL_MS = 60_000;
const NEIGHBOR_RADIUS = 2;
const POPULATION_CAP = 500;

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
  me?: boolean;
};

export type LeaderboardNeighbor = {
  rank: number;
  name: string;
  avatarKey: string | null;
  rating: number;
  xp: number;
  streak: number;
  league: string;
  me: boolean;
};

export type LeaderboardAbove = {
  rank: number;
  name: string;
  value: number;
  gap: number;
};

type UserScoreRow = {
  id: string;
  displayName: string;
  avatarKey: string | null;
  ratingClassic: number;
  xp: number;
  level: number;
  fan: number;
  higherBestStreak: number;
};

type RankedEntry = {
  rank: number;
  score: number;
  user: UserScoreRow;
  streak: number;
};

type BoardCache = {
  ranked: RankedEntry[];
  expiresAt: number;
};

const boardCache = new Map<string, BoardCache>();
let totalCache: { value: number; expiresAt: number } | null = null;

const userSelect = {
  id: true,
  displayName: true,
  avatarKey: true,
  ratingClassic: true,
  xp: true,
  level: true,
  fan: true,
  higherBestStreak: true,
} as const;

export function parseLeaderboardBoard(raw: unknown): LeaderboardBoard {
  if (raw === "xp") return "xp";
  if (raw === "higher" || raw === "higher-all" || raw === "hl") return "higher";
  if (raw === "higher-week" || raw === "higher_week" || raw === "hl-week") return "higher-week";
  if (raw === "speed-week" || raw === "speed_week" || raw === "speed") return "speed-week";
  if (raw === "streak-week" || raw === "streak_week" || raw === "streak") return "streak-week";
  if (raw === "penalty-week" || raw === "penalty_week" || raw === "penalty") {
    return "penalty-week";
  }
  return "rating";
}

export function isHigherBoard(board: LeaderboardBoard) {
  return board === "higher" || board === "higher-week";
}

export function isVisionWeekBoard(board: LeaderboardBoard): board is VisionWeekBoard {
  return board === "speed-week" || board === "streak-week" || board === "penalty-week";
}

export function isWeeklyBoard(board: LeaderboardBoard) {
  return board === "higher-week" || isVisionWeekBoard(board);
}

export function isScoreBoard(board: LeaderboardBoard) {
  return isHigherBoard(board) || isVisionWeekBoard(board);
}

/** Monday 00:00 of the current Tehran week, as a UTC Date suitable for DB filters. */
export function tehranWeekStart(now = new Date()) {
  const key = periodKeyFor("weekly", now);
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

function publicOnly(u: { displayName: string }) {
  return !isTestDisplayName(u.displayName);
}

function toBoardRow(entry: RankedEntry, me = false): LeaderboardRow {
  const u = entry.user;
  return {
    rank: entry.rank,
    userId: u.id,
    name: u.displayName,
    avatarKey: u.avatarKey,
    rating: u.ratingClassic,
    xp: u.xp,
    streak: entry.streak,
    level: u.level,
    fan: u.fan,
    league: leagueFromRating(u.ratingClassic),
    delta: "0",
    me,
  };
}

function toNeighbor(row: LeaderboardRow): LeaderboardNeighbor {
  return {
    rank: row.rank,
    name: row.name,
    avatarKey: row.avatarKey,
    rating: row.rating,
    xp: row.xp,
    streak: row.streak,
    league: row.league,
    me: Boolean(row.me),
  };
}

/** Dense rank: equal scores share the same number (1,1,1,4…). */
function assignDenseRanks(
  sorted: { score: number; user: UserScoreRow; streak: number }[],
): RankedEntry[] {
  let lastScore: number | null = null;
  let lastRank = 0;
  return sorted.map((entry, index) => {
    if (lastScore === null || entry.score !== lastScore) {
      lastRank = index + 1;
      lastScore = entry.score;
    }
    return { rank: lastRank, score: entry.score, user: entry.user, streak: entry.streak };
  });
}

function denseRankAmong(score: number, publicScoresDesc: number[]) {
  let better = 0;
  for (const s of publicScoresDesc) {
    if (s > score) better += 1;
    else break;
  }
  return better + 1;
}

function closestAbove(
  rankedPublic: RankedEntry[],
  viewerScore: number,
): LeaderboardAbove | null {
  const better = rankedPublic
    .filter((e) => e.score > viewerScore)
    .sort((a, b) => a.score - b.score || a.user.id.localeCompare(b.user.id));
  const closest = better[0];
  if (!closest) return null;
  return {
    rank: closest.rank,
    name: closest.user.displayName,
    value: closest.score,
    gap: closest.score - viewerScore,
  };
}

/**
 * Window of ~5 rows around the viewer. If the viewer is a test account
 * (absent from the public list), splice them into the window by dense rank.
 */
function pickAround(
  rankedPublic: RankedEntry[],
  viewerId: string,
  viewerRank: number,
  viewerEntry: RankedEntry | null,
): LeaderboardNeighbor[] {
  if (viewerRank <= 3 || (!rankedPublic.length && !viewerEntry)) return [];

  const publicRows = rankedPublic.map((e) => toBoardRow(e, e.user.id === viewerId));
  let idx = publicRows.findIndex((r) => r.userId === viewerId);

  let list = publicRows;
  if (idx < 0 && viewerEntry) {
    const viewerRow = toBoardRow(viewerEntry, true);
    const merged = [...publicRows, viewerRow];
    merged.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.me !== b.me) return a.me ? 1 : -1;
      return a.userId.localeCompare(b.userId);
    });
    list = merged;
    idx = list.findIndex((r) => r.me);
  }

  if (idx < 0) return [];

  const want = NEIGHBOR_RADIUS * 2 + 1;
  let start = Math.max(0, idx - NEIGHBOR_RADIUS);
  let end = Math.min(list.length, idx + NEIGHBOR_RADIUS + 1);
  if (end - start < want) {
    start = Math.max(0, end - want);
    end = Math.min(list.length, start + want);
  }
  return list.slice(start, end).map(toNeighbor);
}

async function loadClassicPopulation(board: "rating" | "xp") {
  const orderBy =
    board === "xp"
      ? ([{ xp: "desc" as const }, { id: "asc" as const }] as const)
      : ([{ ratingClassic: "desc" as const }, { id: "asc" as const }] as const);

  return prisma.user.findMany({
    where: { isActive: true },
    orderBy: [...orderBy],
    take: POPULATION_CAP,
    select: userSelect,
  });
}

async function loadHigherPopulation() {
  return prisma.user.findMany({
    where: { isActive: true, higherBestStreak: { gt: 0 } },
    orderBy: [{ higherBestStreak: "desc" }, { id: "asc" }],
    take: POPULATION_CAP,
    select: userSelect,
  });
}

async function loadWeekScorePopulation(
  rulePrefix: string,
): Promise<{ user: UserScoreRow; streak: number }[]> {
  const weekStart = tehranWeekStart();
  const grouped = await prisma.matchPlayer.groupBy({
    by: ["userId"],
    where: {
      userId: { not: null },
      finished: true,
      score: { gt: 0 },
      match: {
        status: "COMPLETED",
        kind: "SOLO",
        ruleVersion: { startsWith: rulePrefix },
        updatedAt: { gte: weekStart },
      },
    },
    _max: { score: true },
  });

  const ranked = grouped
    .filter((g): g is typeof g & { userId: string } => Boolean(g.userId))
    .map((g) => ({ userId: g.userId, streak: g._max.score ?? 0 }))
    .filter((g) => g.streak > 0)
    .sort((a, b) => b.streak - a.streak || a.userId.localeCompare(b.userId));

  if (ranked.length === 0) return [];

  const users = await prisma.user.findMany({
    where: { id: { in: ranked.map((r) => r.userId) } },
    select: userSelect,
  });
  const byId = new Map(users.map((u) => [u.id, u]));

  return ranked.flatMap((r) => {
    const u = byId.get(r.userId);
    if (!u) return [];
    return [{ user: u, streak: r.streak }];
  });
}

async function loadHigherWeekPopulation() {
  // Higher can be solo or duel — keep prior behavior (any completed higher*).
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
    .map((g) => ({ userId: g.userId, streak: g._max.score ?? 0 }))
    .filter((g) => g.streak > 0)
    .sort((a, b) => b.streak - a.streak || a.userId.localeCompare(b.userId));

  if (ranked.length === 0) return [] as { user: UserScoreRow; streak: number }[];

  const users = await prisma.user.findMany({
    where: { id: { in: ranked.map((r) => r.userId) } },
    select: userSelect,
  });
  const byId = new Map(users.map((u) => [u.id, u]));

  return ranked.flatMap((r) => {
    const u = byId.get(r.userId);
    if (!u) return [];
    return [{ user: u, streak: r.streak }];
  });
}

async function loadRankedPublic(board: LeaderboardBoard): Promise<RankedEntry[]> {
  const key = `${board}:public`;
  const hit = boardCache.get(key);
  if (hit && hit.expiresAt > performance.now()) return hit.ranked;

  let ranked: RankedEntry[] = [];

  if (board === "higher-week") {
    const entries = await loadHigherWeekPopulation();
    ranked = assignDenseRanks(
      entries
        .filter((e) => publicOnly(e.user))
        .map((e) => ({ user: e.user, score: e.streak, streak: e.streak })),
    );
  } else if (isVisionWeekBoard(board)) {
    const entries = await loadWeekScorePopulation(VISION_WEEK_PREFIX[board]);
    ranked = assignDenseRanks(
      entries
        .filter((e) => publicOnly(e.user))
        .map((e) => ({ user: e.user, score: e.streak, streak: e.streak })),
    );
  } else if (board === "higher") {
    const users = await loadHigherPopulation();
    ranked = assignDenseRanks(
      users
        .filter(publicOnly)
        .map((user) => ({
          user,
          score: user.higherBestStreak,
          streak: user.higherBestStreak,
        })),
    );
  } else {
    const users = await loadClassicPopulation(board);
    ranked = assignDenseRanks(
      users
        .filter(publicOnly)
        .map((user) => ({
          user,
          score: board === "xp" ? user.xp : user.ratingClassic,
          streak: user.higherBestStreak,
        })),
    );
  }

  boardCache.set(key, { ranked, expiresAt: performance.now() + BOARD_CACHE_TTL_MS });
  return ranked;
}

async function loadUserTotal() {
  if (totalCache && totalCache.expiresAt > performance.now()) return totalCache.value;
  const total = await prisma.user.count({ where: { isActive: true } });
  totalCache = { value: total, expiresAt: performance.now() + TOTAL_CACHE_TTL_MS };
  return total;
}

async function loadViewer(viewerId: string): Promise<UserScoreRow | null> {
  return prisma.user.findUnique({
    where: { id: viewerId },
    select: userSelect,
  });
}

function viewerScore(viewer: UserScoreRow, board: LeaderboardBoard, weekStreak: number) {
  if (board === "xp") return viewer.xp;
  if (board === "higher") return viewer.higherBestStreak;
  if (isWeeklyBoard(board)) return weekStreak;
  return viewer.ratingClassic;
}

export async function getLeaderboard(opts: {
  board: LeaderboardBoard;
  limit?: number;
  viewerId?: string | null;
}) {
  const limit = Math.min(50, Math.max(5, opts.limit ?? 20));
  const viewerId = opts.viewerId ?? null;
  const rankedPublic = await loadRankedPublic(opts.board);
  const publicScores = rankedPublic.map((e) => e.score);
  const { loadBalanceConfig, weeklyPodiumCoins } = await import("@/lib/balance");
  const podiumCoins = weeklyPodiumCoins(await loadBalanceConfig());

  const rows = rankedPublic.slice(0, limit).map((e) =>
    toBoardRow(e, viewerId ? e.user.id === viewerId : false),
  );

  let me: {
    rank: number;
    rating: number;
    xp: number;
    streak: number;
    league: string;
    name: string;
    avatarKey: string | null;
    hiddenFromPublic?: boolean;
  } | null = null;
  let above: LeaderboardAbove | null = null;
  let around: LeaderboardNeighbor[] = [];

  if (viewerId) {
    let weekStreak = 0;
    if (opts.board === "higher-week") {
      const weekEntries = await loadHigherWeekPopulation();
      weekStreak = weekEntries.find((e) => e.user.id === viewerId)?.streak ?? 0;
    } else if (isVisionWeekBoard(opts.board)) {
      const weekEntries = await loadWeekScorePopulation(VISION_WEEK_PREFIX[opts.board]);
      weekStreak = weekEntries.find((e) => e.user.id === viewerId)?.streak ?? 0;
    }

    const onPublic = rankedPublic.find((e) => e.user.id === viewerId);
    const viewer = onPublic?.user ?? (await loadViewer(viewerId));

    if (viewer) {
      const score = onPublic
        ? onPublic.score
        : viewerScore(viewer, opts.board, weekStreak);
      const streak =
        isWeeklyBoard(opts.board)
          ? weekStreak
          : opts.board === "higher"
            ? viewer.higherBestStreak
            : viewer.higherBestStreak;

      const eligible =
        opts.board === "rating" ||
        opts.board === "xp" ||
        (opts.board === "higher" && viewer.higherBestStreak > 0) ||
        (isWeeklyBoard(opts.board) && weekStreak > 0);

      const rank = eligible ? denseRankAmong(score, publicScores) : 0;

      const hiddenFromPublic = isTestDisplayName(viewer.displayName);
      me = {
        rank: hiddenFromPublic ? 0 : rank,
        rating: viewer.ratingClassic,
        xp: viewer.xp,
        streak,
        league: leagueFromRating(viewer.ratingClassic),
        name: viewer.displayName,
        avatarKey: viewer.avatarKey,
        hiddenFromPublic,
      };

      if (!hiddenFromPublic && eligible && rank > 0) {
        above = closestAbove(rankedPublic, score);
        const viewerEntry: RankedEntry = onPublic ?? {
          rank,
          score,
          user: viewer,
          streak,
        };
        around = pickAround(rankedPublic, viewerId, rank, viewerEntry);
      }
    }
  }

  return {
    board: opts.board,
    weekKey: isWeeklyBoard(opts.board) ? periodKeyFor("weekly") : null,
    podiumCoins: [...podiumCoins],
    rows,
    me,
    above,
    around,
    total: await loadUserTotal(),
  };
}
