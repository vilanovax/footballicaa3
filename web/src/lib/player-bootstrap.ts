import { getSessionUser } from "@/lib/auth";
import { getDailyStatus } from "@/lib/daily";
import { listMyDuels } from "@/lib/duel";
import { getLeaderboard, type LeaderboardBoard } from "@/lib/leaderboard";
import { listMissionsForUser } from "@/lib/missions";
import { getRetentionStatus, type RetentionStatus } from "@/lib/retention";

export type MineBootstrap = Awaited<ReturnType<typeof listMyDuels>> & { ok: true };

export type DailyBootstrap = Awaited<ReturnType<typeof getDailyStatus>> & { ok: true };

export type RetentionBootstrap = RetentionStatus & { ok: true };

export type HomeBootstrap = {
  authed: boolean;
  mine: MineBootstrap | null;
  daily: DailyBootstrap | null;
  retention: RetentionBootstrap | null;
};

export type PlayBootstrap = {
  authed: boolean;
  mine: MineBootstrap | null;
};

export type MissionsBootstrap = {
  authed: boolean;
  daily: Awaited<ReturnType<typeof listMissionsForUser>>["daily"];
  weekly: Awaited<ReturnType<typeof listMissionsForUser>>["weekly"];
};

export type RankingsBootstrap = {
  authed: boolean;
  board: LeaderboardBoard;
  data: Awaited<ReturnType<typeof getLeaderboard>> | null;
};

/** Server-side data for home2 first paint (no client waterfall). */
export async function loadHomeBootstrap(): Promise<HomeBootstrap> {
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return { authed: false, mine: null, daily: null, retention: null };
  }

  const [mine, daily, retention] = await Promise.all([
    listMyDuels(user.id),
    getDailyStatus(user.id),
    getRetentionStatus(user.id),
  ]);

  return {
    authed: true,
    mine: { ok: true, ...mine },
    daily: { ok: true, ...daily },
    retention: { ok: true, ...retention },
  };
}

/** Server-side data for play lobby first paint. */
export async function loadPlayBootstrap(): Promise<PlayBootstrap> {
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return { authed: false, mine: null };
  }

  const mine = await listMyDuels(user.id);
  return { authed: true, mine: { ok: true, ...mine } };
}

export async function loadMissionsBootstrap(): Promise<MissionsBootstrap> {
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return { authed: false, daily: [], weekly: [] };
  }
  const boards = await listMissionsForUser(user.id);
  return { authed: true, daily: boards.daily, weekly: boards.weekly };
}

export async function loadRankingsBootstrap(
  board: LeaderboardBoard = "rating",
): Promise<RankingsBootstrap> {
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return { authed: false, board, data: null };
  }
  const data = await getLeaderboard({ board, limit: 20, viewerId: user.id });
  return { authed: true, board, data };
}
