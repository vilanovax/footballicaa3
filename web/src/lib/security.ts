import { NextResponse } from "next/server";
import { clientIp, takeRateLimit } from "@/lib/rate-limit";
import { isProductionRuntime } from "@/lib/env";

/**
 * Block cross-site mutating requests (simple CSRF for cookie sessions).
 * Allows same-origin browser calls and tooling without Origin (curl/smoke).
 */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const host = req.headers.get("host");
  if (!host) return;

  const allowed = new Set<string>();
  allowed.add(`http://${host}`);
  allowed.add(`https://${host}`);

  const extra = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of extra) allowed.add(o);

  if (origin) {
    if (!allowed.has(origin)) {
      throw Object.assign(new Error("درخواست از مبدأ نامعتبر"), { status: 403 });
    }
    return;
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowed.has(refOrigin)) {
        throw Object.assign(new Error("درخواست از مبدأ نامعتبر"), { status: 403 });
      }
      return;
    } catch (e) {
      if (e && typeof e === "object" && "status" in e) throw e;
    }
  }

  // No Origin/Referer: allow in non-production (smoke/curl). Harden in prod.
  if (isProductionRuntime()) {
    throw Object.assign(new Error("مبدأ درخواست مشخص نیست"), { status: 403 });
  }
}

export function rateLimitOrThrow(key: string, limit: number, windowMs: number) {
  const hit = takeRateLimit(key, limit, windowMs);
  if (!hit.ok) {
    throw Object.assign(new Error("زیادی درخواست دادی — کمی صبر کن"), {
      status: 429,
      retryAfterMs: hit.retryAfterMs,
    });
  }
  return hit;
}

export function userOrIpKey(prefix: string, req: Request, userId?: string) {
  return `${prefix}:${userId || clientIp(req)}`;
}

export function securityErrorResponse(error: unknown) {
  const status =
    typeof error === "object" && error && "status" in error
      ? Number((error as { status: number }).status)
      : 500;
  const retryAfterMs =
    typeof error === "object" && error && "retryAfterMs" in error
      ? Number((error as { retryAfterMs: number }).retryAfterMs)
      : undefined;
  const res = NextResponse.json(
    {
      ok: false as const,
      error: error instanceof Error ? error.message : "unknown",
    },
    { status: Number.isFinite(status) ? status : 500 },
  );
  if (retryAfterMs && retryAfterMs > 0) {
    res.headers.set("Retry-After", String(Math.ceil(retryAfterMs / 1000)));
  }
  return res;
}
