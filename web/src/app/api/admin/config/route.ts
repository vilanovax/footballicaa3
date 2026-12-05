import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { BALANCE_DEFAULTS } from "@/lib/balance";

const DEFAULTS = {
  secondPlayerDeadlineHours: 24,
  maxActiveDuelsBase: 3,
  maxActiveDuelsPer10Levels: 1,
  maxActiveDuelsCap: 10,
  friendlyBotAfterSeconds: 20,
  rankedBotEnabled: false,
  otpDevCode: "123456",
  ...BALANCE_DEFAULTS,
} as const;

const INT_RULES: Record<string, { min: number; max: number }> = {
  secondPlayerDeadlineHours: { min: 1, max: 168 },
  maxActiveDuelsBase: { min: 1, max: 50 },
  maxActiveDuelsPer10Levels: { min: 0, max: 20 },
  maxActiveDuelsCap: { min: 1, max: 100 },
  friendlyBotAfterSeconds: { min: 5, max: 600 },
  soloXpBase: { min: 0, max: 500 },
  soloXpPerCorrect: { min: 0, max: 100 },
  soloCoinBase: { min: 0, max: 200 },
  soloCoinPerCorrect: { min: 0, max: 50 },
  soloMoneyBase: { min: 0, max: 5000 },
  soloMoneyPerCorrect: { min: 0, max: 500 },
  duelXpBase: { min: 0, max: 500 },
  duelXpPerCorrect: { min: 0, max: 100 },
  duelCoinBase: { min: 0, max: 200 },
  duelCoinPerCorrect: { min: 0, max: 50 },
  duelMoneyBase: { min: 0, max: 5000 },
  duelMoneyPerCorrect: { min: 0, max: 500 },
  rankedFanWin: { min: 0, max: 500 },
  rankedFanDraw: { min: 0, max: 200 },
  rankedFanLoss: { min: 0, max: 100 },
  rankedXpBonus: { min: 0, max: 200 },
  rankedCoinBonus: { min: 0, max: 100 },
  eloK: { min: 8, max: 64 },
  eloProvisionalK: { min: 8, max: 80 },
  eloProvisionalGames: { min: 0, max: 100 },
};

const BALANCE_KEYS = Object.keys(BALANCE_DEFAULTS) as (keyof typeof BALANCE_DEFAULTS)[];

function publicConfig<T extends Record<string, unknown>>(row: T, isProd: boolean) {
  const { otpDevCode, ...rest } = row as T & { otpDevCode?: string };
  return {
    ...rest,
    otpDevCode: isProd ? undefined : otpDevCode,
    otpDevCodeSet: Boolean(otpDevCode),
    isProduction: isProd,
    defaults: {
      secondPlayerDeadlineHours: DEFAULTS.secondPlayerDeadlineHours,
      maxActiveDuelsBase: DEFAULTS.maxActiveDuelsBase,
      maxActiveDuelsPer10Levels: DEFAULTS.maxActiveDuelsPer10Levels,
      maxActiveDuelsCap: DEFAULTS.maxActiveDuelsCap,
      friendlyBotAfterSeconds: DEFAULTS.friendlyBotAfterSeconds,
      rankedBotEnabled: DEFAULTS.rankedBotEnabled,
      ...BALANCE_DEFAULTS,
    },
  };
}

export async function GET() {
  try {
    await requireAdmin();
    const row = await prisma.gameConfig.upsert({
      where: { id: "default" },
      create: { id: "default" },
      update: {},
    });
    const isProd = process.env.NODE_ENV === "production";
    return NextResponse.json({ ok: true, config: publicConfig(row, isProd) });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as Record<string, unknown>;

    if (body.resetDefaults === true) {
      const row = await prisma.gameConfig.upsert({
        where: { id: "default" },
        create: { id: "default", ...DEFAULTS },
        update: {
          secondPlayerDeadlineHours: DEFAULTS.secondPlayerDeadlineHours,
          maxActiveDuelsBase: DEFAULTS.maxActiveDuelsBase,
          maxActiveDuelsPer10Levels: DEFAULTS.maxActiveDuelsPer10Levels,
          maxActiveDuelsCap: DEFAULTS.maxActiveDuelsCap,
          friendlyBotAfterSeconds: DEFAULTS.friendlyBotAfterSeconds,
          rankedBotEnabled: DEFAULTS.rankedBotEnabled,
          ...BALANCE_DEFAULTS,
          ...(process.env.NODE_ENV !== "production"
            ? { otpDevCode: DEFAULTS.otpDevCode }
            : {}),
        },
      });
      const isProd = process.env.NODE_ENV === "production";
      return NextResponse.json({ ok: true, config: publicConfig(row, isProd) });
    }

    const data: Record<string, number | boolean | string> = {};
    const errors: string[] = [];

    for (const key of Object.keys(INT_RULES)) {
      const v = body[key];
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      const n = Math.floor(v);
      const { min, max } = INT_RULES[key]!;
      if (n < min || n > max) {
        errors.push(`${key} باید بین ${min} و ${max} باشد`);
        continue;
      }
      data[key] = n;
    }

    if (typeof body.rankedBotEnabled === "boolean") {
      data.rankedBotEnabled = body.rankedBotEnabled;
    }

    if (process.env.NODE_ENV !== "production" && typeof body.otpDevCode === "string") {
      const code = body.otpDevCode.trim();
      if (!/^\d{6}$/.test(code)) {
        errors.push("OTP dev باید دقیقاً ۶ رقم باشد");
      } else {
        data.otpDevCode = code;
      }
    }

    if (errors.length) {
      return NextResponse.json({ ok: false, error: errors.join(" · ") }, { status: 400 });
    }

    if (!Object.keys(data).length) {
      return NextResponse.json({ ok: false, error: "هیچ فیلدی برای ذخیره نیست" }, { status: 400 });
    }

    const nextBase =
      typeof data.maxActiveDuelsBase === "number" ? data.maxActiveDuelsBase : undefined;
    const nextCap =
      typeof data.maxActiveDuelsCap === "number" ? data.maxActiveDuelsCap : undefined;
    if (nextBase !== undefined && nextCap !== undefined && nextCap < nextBase) {
      return NextResponse.json(
        { ok: false, error: "سقف نهایی نباید کمتر از سقف پایه باشد" },
        { status: 400 },
      );
    }

    const row = await prisma.gameConfig.upsert({
      where: { id: "default" },
      create: { id: "default", ...data },
      update: data,
    });
    const isProd = process.env.NODE_ENV === "production";
    return NextResponse.json({
      ok: true,
      config: publicConfig(row, isProd),
      balanceKeys: BALANCE_KEYS,
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
