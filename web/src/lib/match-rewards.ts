import type { Prisma } from "@prisma/client";
import type { RewardBundle } from "@/lib/balance";

type RewardWriter = {
  matchPlayer: {
    update: (args: {
      where: { id: string };
      data: {
        rewardXp: number;
        rewardCoin: number;
        rewardMoney: number;
        rewardFan: number;
      };
    }) => Promise<unknown>;
  };
};

export function storedSeatRewards(row: {
  rewardXp: number | null;
  rewardCoin: number | null;
  rewardMoney: number | null;
  rewardFan: number | null;
}): RewardBundle | null {
  if (
    row.rewardXp == null ||
    row.rewardCoin == null ||
    row.rewardMoney == null ||
    row.rewardFan == null
  ) {
    return null;
  }
  return {
    xp: row.rewardXp,
    coin: row.rewardCoin,
    money: row.rewardMoney,
    fan: row.rewardFan,
  };
}

/** Persist the loot that was just credited so a later result view cannot be rewritten from the URL. */
export async function storeSeatRewards(
  db: RewardWriter | Prisma.TransactionClient,
  playerId: string,
  rewards: RewardBundle,
) {
  await db.matchPlayer.update({
    where: { id: playerId },
    data: {
      rewardXp: rewards.xp,
      rewardCoin: rewards.coin,
      rewardMoney: rewards.money,
      rewardFan: rewards.fan,
    },
  });
}
