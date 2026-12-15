import { timingSafeEqual } from "crypto";

/**
 * Shared secret for machine callers (Vercel Cron / GitHub Actions / curl).
 * Header: Authorization: Bearer <CRON_SECRET>  OR  x-cron-secret: <CRON_SECRET>
 */
export function assertCronAuth(req: Request) {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    throw Object.assign(new Error("CRON_SECRET تنظیم نشده"), { status: 503 });
  }

  const header =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    req.headers.get("x-cron-secret")?.trim() ||
    "";

  if (!header || header.length !== expected.length) {
    throw Object.assign(new Error("غیرمجاز"), { status: 401 });
  }

  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (!timingSafeEqual(a, b)) {
    throw Object.assign(new Error("غیرمجاز"), { status: 401 });
  }
}
