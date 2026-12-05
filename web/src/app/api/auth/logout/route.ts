import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, clearSessionCookie, hashToken } from "@/lib/auth";

export async function POST() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.authSession.deleteMany({ where: { token: hashToken(token) } }).catch(() => null);
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
