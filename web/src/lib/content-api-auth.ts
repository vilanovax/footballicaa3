import { timingSafeEqual } from "crypto";
import { adminErrorResponse } from "@/lib/admin";

export type ContentApiActor = {
  id: string;
  kind: "content_token";
};

type TokenEntry = { id: string; secret: string };

/**
 * CONTENT_API_TOKENS formats:
 * - `quizica:secretOne,editor:secretTwo`
 * - bare secrets `secretOne,secretTwo` → ids token1, token2
 * Also accepts single env CONTENT_API_TOKEN as one bare secret (id=default).
 */
export function parseContentApiTokens(): TokenEntry[] {
  const entries: TokenEntry[] = [];
  const multi = (process.env.CONTENT_API_TOKENS ?? "").trim();
  if (multi) {
    let i = 0;
    for (const part of multi.split(",")) {
      const raw = part.trim();
      if (!raw) continue;
      const colon = raw.indexOf(":");
      if (colon > 0) {
        const id = raw.slice(0, colon).trim();
        const secret = raw.slice(colon + 1).trim();
        if (id && secret) entries.push({ id, secret });
      } else {
        i += 1;
        entries.push({ id: `token${i}`, secret: raw });
      }
    }
  }
  const single = (process.env.CONTENT_API_TOKEN ?? "").trim();
  if (single && !entries.some((e) => e.secret === single)) {
    entries.push({ id: "default", secret: single });
  }
  return entries;
}

function safeEqualString(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function extractContentBearer(req: Request): string | null {
  const auth = req.headers.get("authorization") ?? "";
  const m = auth.match(/^Bearer\s+(\S+)/i);
  if (m?.[1]) return m[1].trim();
  const key = req.headers.get("x-content-api-key")?.trim();
  return key || null;
}

/** Authenticate content-team API (Bearer or x-content-api-key). No cookie/admin session. */
export function requireContentApiAuth(req: Request): ContentApiActor {
  const tokens = parseContentApiTokens();
  if (!tokens.length) {
    throw Object.assign(
      new Error("Content API پیکربندی نشده (CONTENT_API_TOKENS)"),
      { status: 503 },
    );
  }
  const presented = extractContentBearer(req);
  if (!presented) {
    throw Object.assign(new Error("توکن Content API لازم است"), { status: 401 });
  }
  for (const entry of tokens) {
    if (safeEqualString(entry.secret, presented)) {
      return { id: entry.id, kind: "content_token" };
    }
  }
  throw Object.assign(new Error("توکن نامعتبر"), { status: 403 });
}

export function contentApiErrorResponse(error: unknown) {
  return adminErrorResponse(error);
}
