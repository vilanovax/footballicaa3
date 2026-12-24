import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import {
  createSession,
  defaultDisplayName,
  isValidIranMobile,
  normalizePhone,
  setSessionCookie,
} from "@/lib/auth";
import { isValidAvatarKey, pickSampleAvatarKey } from "@/lib/avatars";
import { getGameConfig } from "@/lib/game-config";
import { allowDevOtp, isProductionRuntime } from "@/lib/env";
import { consumeOtpChallenge } from "@/lib/otp-challenge";
import { claimWelcomeReward } from "@/lib/onboarding";
import { ENTRY_AB_COOKIE, isEntryAbVariant } from "@/lib/entry-ab";
import {
  isPlaceholderDisplayName,
  maskPhone,
  ONBOARDING_SKIP_COOKIE,
} from "@/lib/phone-mask";
import { recordProductEvent } from "@/lib/product-events";
import { clientIp, takeRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    const limited = takeRateLimit(`otp-verify:${ip}`, 20, 60_000);
    if (!limited.ok) {
      return NextResponse.json(
        { ok: false, error: "تلاش زیاد — کمی صبر کن" },
        { status: 429 },
      );
    }

    const body = (await req.json()) as {
      phone?: string;
      otp?: string;
      demoId?: string;
    };
    const phone = normalizePhone(body.phone ?? "");
    const otp = (body.otp ?? "").trim();
    const demoId =
      typeof body.demoId === "string" && body.demoId.trim().length >= 8
        ? body.demoId.trim().slice(0, 64)
        : null;

    if (!isValidIranMobile(phone)) {
      return NextResponse.json({ ok: false, error: "شماره نامعتبر" }, { status: 400 });
    }
    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json({ ok: false, error: "کد ۶ رقمی لازم است" }, { status: 400 });
    }

    const phoneLimited = takeRateLimit(`otp-verify-phone:${phone}`, 10, 60_000);
    if (!phoneLimited.ok) {
      return NextResponse.json(
        { ok: false, error: "برای این شماره تلاش زیاد شده" },
        { status: 429 },
      );
    }

    const config = await getGameConfig();

    if (!allowDevOtp()) {
      return NextResponse.json(
        { ok: false, error: "ارسال پیامک هنوز فعال نیست" },
        { status: 503 },
      );
    }

    const issuedOk = await consumeOtpChallenge(phone, otp);
    // Local smoke scripts still post the shared test code without reading the hint.
    const sharedTestOk = !isProductionRuntime() && otp === config.otpDevCode;
    if (!issuedOk && !sharedTestOk) {
      return NextResponse.json({ ok: false, error: "کد نادرست است" }, { status: 401 });
    }

    const starterSkip = Math.max(0, Math.min(20, config.shopStarterSkip ?? 1));
    const starterEliminate = Math.max(0, Math.min(20, config.shopStarterEliminate ?? 1));
    const starterExtraLife = Math.max(0, Math.min(20, config.shopStarterExtraLife ?? 0));

    const existing = await prisma.user.findUnique({ where: { phone } });
    const isNewUser = !existing;

    let user = await prisma.user.upsert({
      where: { phone },
      create: {
        phone,
        displayName: defaultDisplayName(phone),
        avatarKey: pickSampleAvatarKey(phone),
        cardSkip: starterSkip,
        cardEliminate: starterEliminate,
        cardExtraLife: starterExtraLife,
      },
      update: {},
    });

    // Only block when explicitly deactivated (avoid stale client/undefined lockouts).
    if (user.isActive === false) {
      return NextResponse.json(
        { ok: false, error: "حساب غیرفعال است — با پشتیبانی تماس بگیر" },
        { status: 403 },
      );
    }

    if (!isValidAvatarKey(user.avatarKey)) {
      const avatarKey = pickSampleAvatarKey(user.id || phone);
      user = await prisma.user.update({
        where: { id: user.id },
        data: { avatarKey },
      });
    }

    const { token, expiresAt } = await createSession(user.id);
    await setSessionCookie(token, expiresAt);

    const jarEarly = await cookies();
    const entryCookie = jarEarly.get(ENTRY_AB_COOKIE)?.value;
    if (isNewUser && isEntryAbVariant(entryCookie) && !user.entryVariant) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { entryVariant: entryCookie },
      });
    }

    let welcomeReward: { xp: number; money: number; coin: number } | null = null;
    let welcomeRewardClaimed = false;
    if (demoId) {
      const claim = await claimWelcomeReward({ userId: user.id, demoId });
      welcomeRewardClaimed = claim.claimed;
      welcomeReward = claim.reward;
      if (claim.claimed) {
        user = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      }
    }

    const needsOnboarding =
      isNewUser || isPlaceholderDisplayName(user.displayName);

    // Fresh login: never inherit another account's "skip onboarding" cookie.
    if (needsOnboarding) {
      const jar = await cookies();
      jar.delete(ONBOARDING_SKIP_COOKIE);
    }

    await recordProductEvent({
      name: "otp_success",
      userId: user.id,
      props: {
        isNewUser,
        source: demoId ? "demo" : "login",
        ...(demoId ? { demoId: demoId.slice(0, 80) } : {}),
        ...(isEntryAbVariant(entryCookie) ? { variant: entryCookie } : {}),
      },
    });

    return NextResponse.json({
      ok: true,
      isNewUser,
      needsOnboarding,
      welcomeRewardClaimed,
      welcomeReward,
      user: {
        id: user.id,
        phoneMasked: maskPhone(user.phone),
        displayName: user.displayName,
        avatarKey: user.avatarKey,
        level: user.level,
        xp: user.xp,
        coin: user.coin,
        fan: user.fan,
        money: user.money,
        vaultStored: user.vaultStored,
        vaultLevel: user.vaultLevel,
        ratingClassic: user.ratingClassic,
        soloBestScore: user.soloBestScore,
        higherBestStreak: user.higherBestStreak,
        needsOnboarding,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
