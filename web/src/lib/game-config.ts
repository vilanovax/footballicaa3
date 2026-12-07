import type { GameConfig } from "@prisma/client";
import { prisma } from "@/lib/db";

const CACHE_TTL_MS = 60_000;

type CacheEntry = {
  value: GameConfig;
  expiresAt: number;
};

let cache: CacheEntry | null = null;
let inflight: Promise<GameConfig> | null = null;

/** Drop in-memory GameConfig after admin writes. */
export function invalidateGameConfigCache() {
  cache = null;
}

/**
 * Single source for GameConfig with a short process-local TTL.
 * Avoids repeated upserts on hot paths (mine, start, answer, OTP).
 */
export async function getGameConfig(): Promise<GameConfig> {
  const now = performance.now();
  if (cache && cache.expiresAt > now) return cache.value;

  if (!inflight) {
    inflight = prisma.gameConfig
      .upsert({
        where: { id: "default" },
        create: { id: "default", otpDevCode: "123456" },
        update: {},
      })
      .then((row) => {
        cache = { value: row, expiresAt: performance.now() + CACHE_TTL_MS };
        return row;
      })
      .finally(() => {
        inflight = null;
      });
  }

  return inflight;
}
