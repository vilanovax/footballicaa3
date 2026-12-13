import { cache } from "react";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { isDbUnreachable, prisma } from "@/lib/db";
import { TtlCache } from "@/lib/ttl-cache";

export const SESSION_COOKIE = "footballica_session";
const SESSION_DAYS = 30;
const SESSION_CACHE_TTL_MS = 20_000;

export function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("98") && digits.length === 12) return `0${digits.slice(2)}`;
  if (digits.startsWith("9") && digits.length === 10) return `0${digits}`;
  return digits;
}

export function isValidIranMobile(phone: string) {
  return /^09\d{9}$/.test(phone);
}

export function newSessionToken() {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const token = newSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.authSession.create({
    data: { userId, token: tokenHash, expiresAt },
  });
  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

const SESSION_USER_SELECT = {
  id: true,
  phone: true,
  displayName: true,
  username: true,
  avatarKey: true,
  level: true,
  xp: true,
  coin: true,
  fan: true,
  money: true,
  vaultStored: true,
  vaultLevel: true,
  ratingClassic: true,
  soloBestScore: true,
  higherBestStreak: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type SessionUser = {
  id: string;
  phone: string;
  displayName: string;
  username: string | null;
  avatarKey: string | null;
  level: number;
  xp: number;
  coin: number;
  fan: number;
  money: number;
  vaultStored: number;
  vaultLevel: number;
  ratingClassic: number;
  soloBestScore: number;
  higherBestStreak: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/** Cache session→userId only. Wallet / name / records must stay fresh. */
type SessionMeta = { userId: string; expiresAtMs: number };
const sessionMetaByToken = new TtlCache<SessionMeta | null>(SESSION_CACHE_TTL_MS, 800);

export function invalidateSessionCache(tokenOrHash?: string) {
  if (!tokenOrHash) {
    sessionMetaByToken.clear();
    return;
  }
  sessionMetaByToken.delete(tokenOrHash);
  sessionMetaByToken.delete(hashToken(tokenOrHash));
}

async function loadSessionUserByToken(token: string): Promise<SessionUser | null> {
  const tokenHash = hashToken(token);
  try {
    const meta = await sessionMetaByToken.getOrLoad(tokenHash, async () => {
      const session = await prisma.authSession.findUnique({
        where: { token: tokenHash },
        select: {
          id: true,
          userId: true,
          expiresAt: true,
          user: { select: { isActive: true } },
        },
      });
      if (!session || session.expiresAt.getTime() < Date.now()) {
        if (session) {
          await prisma.authSession.delete({ where: { id: session.id } }).catch(() => null);
        }
        return null;
      }
      if (session.user.isActive === false) {
        await prisma.authSession.deleteMany({ where: { userId: session.userId } }).catch(() => null);
        return null;
      }
      return { userId: session.userId, expiresAtMs: session.expiresAt.getTime() };
    });
    if (!meta) return null;
    if (meta.expiresAtMs < Date.now()) {
      sessionMetaByToken.delete(tokenHash);
      return null;
    }
    // Always re-read user row — displayName / money / soloBestScore change mid-session.
    const user = await prisma.user.findUnique({
      where: { id: meta.userId },
      select: SESSION_USER_SELECT,
    });
    if (!user || user.isActive === false) {
      sessionMetaByToken.delete(tokenHash);
      return null;
    }
    return user;
  } catch (error) {
    // Don't cache "logged out" on a blip — only skip this request.
    if (isDbUnreachable(error)) return null;
    throw error;
  }
}

/** Request-deduped session lookup (one DB hit per RSC/API request tree when cold). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return loadSessionUserByToken(token);
});

export function defaultDisplayName(phone: string) {
  return `بازیکن ${phone.slice(-4)}`;
}
