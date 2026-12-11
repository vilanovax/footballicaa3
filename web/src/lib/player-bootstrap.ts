import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDailyStatus } from "@/lib/daily";
import { listMyDuels } from "@/lib/duel";
import { getLeaderboard, type LeaderboardBoard } from "@/lib/leaderboard";
import { listMissionsForUser } from "@/lib/missions";
import { getGameConfig } from "@/lib/game-config";
import { getRetentionStatus, type RetentionStatus } from "@/lib/retention";

/** Opt RSC bootstraps into request time before cookies / Date / session caches. */
async function requireRequest() {
  await connection();
}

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
  higherLowerEnabled: boolean;
  mysteryPlayerDuelEnabled: boolean;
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

/** Soft-fail DB blips so RSC pages still paint; clients refetch. */
function settled<T>(p: Promise<T>): Promise<T | null> {
  return p.then(
    (v) => v,
    () => null,
  );
}

/** Server-side data for home2 first paint (no client waterfall). */
export async function loadHomeBootstrap(): Promise<HomeBootstrap> {
  await requireRequest();
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return { authed: false, mine: null, daily: null, retention: null };
  }

  const [mine, daily, retention] = await Promise.all([
    settled(listMyDuels(user.id)),
    settled(getDailyStatus(user.id)),
    settled(getRetentionStatus(user.id)),
  ]);

  return {
    authed: true,
    mine: mine ? { ok: true, ...mine } : null,
    daily: daily ? { ok: true, ...daily } : null,
    retention: retention ? { ok: true, ...retention } : null,
  };
}

/** Server-side data for play lobby first paint. */
export async function loadPlayBootstrap(): Promise<PlayBootstrap> {
  await requireRequest();
  const user = await getSessionUser().catch(() => null);
  const flags = await getGameConfig()
    .then((cfg) => ({
      higherLowerEnabled: cfg.higherLowerEnabled,
      mysteryPlayerDuelEnabled: cfg.mysteryPlayerDuelEnabled,
    }))
    .catch(() => ({ higherLowerEnabled: true, mysteryPlayerDuelEnabled: false }));
  if (!user) {
    return { authed: false, mine: null, ...flags };
  }

  const mine = await settled(listMyDuels(user.id));
  return {
    authed: true,
    mine: mine ? { ok: true, ...mine } : null,
    ...flags,
  };
}

export async function loadMissionsBootstrap(): Promise<MissionsBootstrap> {
  await requireRequest();
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return { authed: false, daily: [], weekly: [] };
  }
  const boards = await settled(listMissionsForUser(user.id));
  return {
    authed: true,
    daily: boards?.daily ?? [],
    weekly: boards?.weekly ?? [],
  };
}

export async function loadRankingsBootstrap(
  board: LeaderboardBoard = "rating",
): Promise<RankingsBootstrap> {
  await requireRequest();
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return { authed: false, board, data: null };
  }
  const data = await settled(getLeaderboard({ board, limit: 20, viewerId: user.id }));
  return { authed: true, board, data };
}

export type { LeaderboardBoard };
