import { createHash, randomInt, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/db";

const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 8;

function hashOtp(phone: string, code: string) {
  return createHash("sha256").update(`${phone}:${code}`).digest("hex");
}

function safeEqualHex(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function newOtpCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export async function issueOtpChallenge(phone: string, code: string) {
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  await prisma.otpChallenge.upsert({
    where: { phone },
    create: {
      phone,
      codeHash: hashOtp(phone, code),
      expiresAt,
      attempts: 0,
    },
    update: {
      codeHash: hashOtp(phone, code),
      expiresAt,
      attempts: 0,
    },
  });
}

export async function consumeOtpChallenge(phone: string, code: string) {
  const row = await prisma.otpChallenge.findUnique({ where: { phone } });
  if (!row) return false;
  if (row.expiresAt.getTime() < Date.now() || row.attempts >= MAX_ATTEMPTS) {
    await prisma.otpChallenge.delete({ where: { phone } }).catch(() => null);
    return false;
  }
  const ok = safeEqualHex(row.codeHash, hashOtp(phone, code));
  if (!ok) {
    await prisma.otpChallenge.update({
      where: { phone },
      data: { attempts: { increment: 1 } },
    });
    return false;
  }
  await prisma.otpChallenge.delete({ where: { phone } }).catch(() => null);
  return true;
}
