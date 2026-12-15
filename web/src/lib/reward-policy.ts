import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { BalanceConfig } from "@/lib/balance";
import { tehranDayStart } from "@/lib/mission-period";

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * How many public (non-private) friendly duels this user already finished today
 * (Tehran day). Used to enforce the daily full-coin cap.
 */
export async function countFriendlyPublicCompletedToday(
  userId: string,
  db: Db = prisma,
  now = new Date(),
) {
  const since = tehranDayStart(now);
  return db.matchPlayer.count({
    where: {
      userId,
      isBot: false,
      finished: true,
      match: {
        kind: "FRIENDLY_DUEL",
        isPrivate: false,
        status: "COMPLETED",
        updatedAt: { gte: since },
      },
    },
  });
}

/**
 * True if this seat still gets full friendly coin.
 * Call AFTER the match is marked COMPLETED — count includes the current match,
 * so eligible while count <= cap.
 */
export async function isFriendlyCoinEligible(
  userId: string,
  cfg: Pick<BalanceConfig, "friendlyDailyFullCoinMatches">,
  db: Db = prisma,
  now = new Date(),
) {
  const cap = Math.max(0, cfg.friendlyDailyFullCoinMatches);
  if (cap <= 0) return false;
  const n = await countFriendlyPublicCompletedToday(userId, db, now);
  return n <= cap;
}

export type DuelEconomyFlags = {
  ranked: boolean;
  privateInvite: boolean;
  coinEligible: boolean;
};

/** Resolve anti-farm flags for a duel seat reward grant. */
export async function resolveDuelEconomyFlags(opts: {
  userId: string;
  kind: "FRIENDLY_DUEL" | "RANKED_DUEL" | "SOLO";
  isPrivate: boolean;
  cfg: Pick<BalanceConfig, "friendlyDailyFullCoinMatches">;
  db?: Db;
}): Promise<DuelEconomyFlags> {
  const ranked = opts.kind === "RANKED_DUEL";
  const privateInvite = !ranked && opts.isPrivate === true;
  if (ranked) {
    return { ranked: true, privateInvite: false, coinEligible: true };
  }
  if (privateInvite) {
    return { ranked: false, privateInvite: true, coinEligible: false };
  }
  if (opts.kind !== "FRIENDLY_DUEL") {
    return { ranked: false, privateInvite: false, coinEligible: true };
  }
  const coinEligible = await isFriendlyCoinEligible(
    opts.userId,
    opts.cfg,
    opts.db ?? prisma,
  );
  return { ranked: false, privateInvite: false, coinEligible };
}
