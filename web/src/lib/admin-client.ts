/** Browser helpers for admin panel fetches (abort + soft loading + nav cache). */

export class AdminFetchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type CacheEntry = { at: number; data: unknown };

const memoryCache = new Map<string, CacheEntry>();

/** Default TTL so switching admin tabs feels instant. */
export const ADMIN_GET_TTL_MS = 30_000;

function cacheKey(input: string, init?: RequestInit) {
  const method = (init?.method ?? "GET").toUpperCase();
  return `${method}:${input}`;
}

export function peekAdminCache<T>(input: string, ttlMs = ADMIN_GET_TTL_MS): T | null {
  const hit = memoryCache.get(cacheKey(input));
  if (!hit) return null;
  if (Date.now() - hit.at > ttlMs) return null;
  return hit.data as T;
}

export function setAdminCache(input: string, data: unknown) {
  memoryCache.set(cacheKey(input), { at: Date.now(), data });
}

export function invalidateAdminCache(prefix?: string) {
  if (!prefix) {
    memoryCache.clear();
    return;
  }
  const needle = prefix.startsWith("GET:") ? prefix : `GET:${prefix}`;
  for (const key of memoryCache.keys()) {
    if (key === needle || key.startsWith(needle) || key.includes(prefix)) {
      memoryCache.delete(key);
    }
  }
}

export async function adminJson<T>(
  input: string,
  init?: RequestInit & { signal?: AbortSignal },
): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const res = await fetch(input, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  let data: T & { ok?: boolean; error?: string };
  try {
    data = (await res.json()) as T & { ok?: boolean; error?: string };
  } catch {
    throw new AdminFetchError("پاسخ نامعتبر", res.status);
  }
  if (!res.ok || (data && typeof data === "object" && "ok" in data && data.ok === false)) {
    throw new AdminFetchError(
      (data && typeof data === "object" && data.error) || "درخواست ناموفق",
      res.status,
    );
  }
  if (method === "GET") {
    setAdminCache(input, data);
  } else {
    // Mutations invalidate related list caches.
    const path = input.split("?")[0] ?? input;
    invalidateAdminCache(path);
  }
  return data;
}

/**
 * GET with memory cache across client navigations.
 * Returns fresh network data; use peekAdminCache for instant first paint.
 */
export async function adminGet<T>(
  input: string,
  opts?: {
    signal?: AbortSignal;
    ttlMs?: number;
    /** Skip cache and force network. */
    bust?: boolean;
  },
): Promise<T> {
  if (!opts?.bust) {
    const hit = peekAdminCache<T>(input, opts?.ttlMs);
    if (hit) return hit;
  }
  return adminJson<T>(input, { signal: opts?.signal });
}

/** Keep previous list visible while refreshing; only skeleton on first load. */
export function softLoading(hasData: boolean, setLoading: (v: boolean) => void) {
  if (!hasData) setLoading(true);
}

/** Prefetch a GET into memory so the next page open is instant. */
export function prefetchAdminGet(input: string) {
  if (typeof window === "undefined") return;
  if (peekAdminCache(input)) return;
  void adminGet(input).catch(() => undefined);
}
