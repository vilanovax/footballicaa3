import { TtlCache } from "@/lib/ttl-cache";

/** Shared so tactical writes can drop lobby cache without importing duel/service. */
export const myDuelsCache = new TtlCache<unknown>(8_000, 400);

export function invalidateMyDuelsCache(userId?: string) {
  if (!userId) {
    myDuelsCache.clear();
    return;
  }
  myDuelsCache.delete(userId);
}
