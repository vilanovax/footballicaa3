/** Browser helpers for admin panel fetches (abort + soft loading). */

export class AdminFetchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function adminJson<T>(
  input: string,
  init?: RequestInit & { signal?: AbortSignal },
): Promise<T> {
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
  return data;
}

/** Keep previous list visible while refreshing; only skeleton on first load. */
export function softLoading(hasData: boolean, setLoading: (v: boolean) => void) {
  if (!hasData) setLoading(true);
}
