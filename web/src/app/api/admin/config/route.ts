import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { BALANCE_DEFAULTS } from "@/lib/balance";
import { getGameConfig, invalidateGameConfigCache } from "@/lib/game-config";
import { BOT_TIER_DEFAULTS } from "@/lib/bot-tiers";
import {
  DEFAULT_VAULT_TIERS,
  DEFAULT_XP_PER_LEVEL,
  VAULT_TIER_META,
  mergeVaultTiers,
  parseVaultTiersJson,
  type VaultTierNumbers,
} from "@/lib/vault";

const DEFAULTS = {
  secondPlayerDeadlineHours: 24,
  maxActiveDuelsBase: 3,
  maxActiveDuelsPer10Levels: 1,
  maxActiveDuelsCap: 10,
  friendlyBotAfterSeconds: 48,
  rankedBotEnabled: false,
  ticTacToeEnabled: false,
  higherLowerEnabled: true,
  mysteryPlayerSoloEnabled: true,
  mysteryPlayerDuelEnabled: false,
  mysteryWrongPenalty: 5,
  ...BOT_TIER_DEFAULTS,
  otpDevCode: "123456",
  xpPerLevel: DEFAULT_XP_PER_LEVEL,
  vaultTiers: DEFAULT_VAULT_TIERS,
  ...BALANCE_DEFAULTS,
} as const;

const INT_RULES: Record<string, { min: number; max: number }> = {
  secondPlayerDeadlineHours: { min: 1, max: 168 },
  maxActiveDuelsBase: { min: 1, max: 50 },
  maxActiveDuelsPer10Levels: { min: 0, max: 20 },
  maxActiveDuelsCap: { min: 1, max: 100 },
  friendlyBotAfterSeconds: { min: 5, max: 600 },
  botEasyAccuracyPct: { min: 20, max: 95 },
  botFairAccuracyPct: { min: 20, max: 95 },
  botHardAccuracyPct: { min: 20, max: 95 },
  botFairMinLevel: { min: 1, max: 100 },
  botHardMinLevel: { min: 1, max: 100 },
  botFairMinRating: { min: 0, max: 3000 },
  botHardMinRating: { min: 0, max: 3000 },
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
  friendlyDailyFullCoinMatches: { min: 0, max: 50 },
  soloRecordCoinBonus: { min: 0, max: 200 },
  visionXpBase: { min: 0, max: 500 },
  visionXpPerCorrect: { min: 0, max: 100 },
  visionCoinMinCorrect: { min: 1, max: 50 },
  visionCoinBase: { min: 0, max: 200 },
  visionCoinPerCorrect: { min: 0, max: 50 },
  weeklyPodiumCoin1: { min: 0, max: 5000 },
  weeklyPodiumCoin2: { min: 0, max: 5000 },
  weeklyPodiumCoin3: { min: 0, max: 5000 },
  xpPerLevel: { min: 1, max: 100_000 },
  mysteryWrongPenalty: { min: 0, max: 50 },
  clubMinPool: { min: 1, max: 50 },
  clubQuestionCount: { min: 5, max: 30 },
  clubMaxWrongs: { min: 1, max: 10 },
  shopSkipCoinCost: { min: 0, max: 500 },
  shopEliminateCoinCost: { min: 0, max: 500 },
  shopExtraLifeCoinCost: { min: 0, max: 500 },
  shopStarterSkip: { min: 0, max: 20 },
  shopStarterEliminate: { min: 0, max: 20 },
  shopStarterExtraLife: { min: 0, max: 20 },
};

const BALANCE_KEYS = Object.keys(BALANCE_DEFAULTS) as (keyof typeof BALANCE_DEFAULTS)[];

function normalizeVaultInput(raw: unknown): { ok: true; tiers: VaultTierNumbers[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: "vaultTiers باید آرایه باشد" };
  }
  const tiers: VaultTierNumbers[] = [];
  for (const meta of VAULT_TIER_META) {
    const row = raw.find(
      (r) =>
        r &&
        typeof r === "object" &&
        Number((r as { level?: unknown }).level) === meta.level,
    ) as { capacity?: unknown; upgradeCost?: unknown } | undefined;
    if (!row) {
      return { ok: false, error: `سطح گاوصندوق ${meta.level} ناقص است` };
    }
    const capacity = Number(row.capacity);
    const upgradeCost = Number(row.upgradeCost);
    if (!Number.isFinite(capacity) || capacity < 0 || capacity > 10_000_000) {
      return { ok: false, error: `ظرفیت سطح ${meta.level} نامعتبر است` };
    }
    if (!Number.isFinite(upgradeCost) || upgradeCost < 0 || upgradeCost > 10_000_000) {
      return { ok: false, error: `هزینه ارتقا سطح ${meta.level} نامعتبر است` };
    }
    if (meta.level === 1 && Math.floor(upgradeCost) !== 0) {
      return { ok: false, error: "هزینه ارتقا سطح ۱ باید ۰ باشد" };
    }
    tiers.push({
      level: meta.level,
      capacity: Math.floor(capacity),
      upgradeCost: Math.floor(upgradeCost),
    });
  }
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].capacity < tiers[i - 1].capacity) {
      return {
        ok: false,
        error: `ظرفیت سطح ${tiers[i].level} نباید کمتر از سطح قبلی باشد`,
      };
    }
  }
  return { ok: true, tiers };
}

function publicConfig<T extends Record<string, unknown>>(row: T, isProd: boolean) {
  const { otpDevCode, vaultTiers: rawVault, ...rest } = row as T & {
    otpDevCode?: string;
    vaultTiers?: unknown;
  };
  const vaultNumbers = parseVaultTiersJson(rawVault);
  return {
    ...rest,
    xpPerLevel:
      typeof rest.xpPerLevel === "number" && Number.isFinite(rest.xpPerLevel)
        ? Math.max(1, Math.floor(rest.xpPerLevel as number))
        : DEFAULT_XP_PER_LEVEL,
    vaultTiers: vaultNumbers,
    vaultTiersFull: mergeVaultTiers(vaultNumbers),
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
      ticTacToeEnabled: DEFAULTS.ticTacToeEnabled,
      higherLowerEnabled: DEFAULTS.higherLowerEnabled,
      mysteryPlayerSoloEnabled: DEFAULTS.mysteryPlayerSoloEnabled,
      mysteryPlayerDuelEnabled: DEFAULTS.mysteryPlayerDuelEnabled,
      mysteryWrongPenalty: DEFAULTS.mysteryWrongPenalty,
      botEasyAccuracyPct: DEFAULTS.botEasyAccuracyPct,
      botFairAccuracyPct: DEFAULTS.botFairAccuracyPct,
      botHardAccuracyPct: DEFAULTS.botHardAccuracyPct,
      botFairMinLevel: DEFAULTS.botFairMinLevel,
      botHardMinLevel: DEFAULTS.botHardMinLevel,
      botFairMinRating: DEFAULTS.botFairMinRating,
      botHardMinRating: DEFAULTS.botHardMinRating,
      xpPerLevel: DEFAULT_XP_PER_LEVEL,
      vaultTiers: DEFAULT_VAULT_TIERS,
      ...BALANCE_DEFAULTS,
    },
  };
}

export async function GET() {
  try {
    await requireAdmin();
    const row = await getGameConfig();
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
        create: {
          id: "default",
          ...BALANCE_DEFAULTS,
          secondPlayerDeadlineHours: DEFAULTS.secondPlayerDeadlineHours,
          maxActiveDuelsBase: DEFAULTS.maxActiveDuelsBase,
          maxActiveDuelsPer10Levels: DEFAULTS.maxActiveDuelsPer10Levels,
          maxActiveDuelsCap: DEFAULTS.maxActiveDuelsCap,
          friendlyBotAfterSeconds: DEFAULTS.friendlyBotAfterSeconds,
          rankedBotEnabled: DEFAULTS.rankedBotEnabled,
          ticTacToeEnabled: DEFAULTS.ticTacToeEnabled,
          higherLowerEnabled: DEFAULTS.higherLowerEnabled,
          mysteryPlayerSoloEnabled: DEFAULTS.mysteryPlayerSoloEnabled,
          mysteryPlayerDuelEnabled: DEFAULTS.mysteryPlayerDuelEnabled,
          mysteryWrongPenalty: DEFAULTS.mysteryWrongPenalty,
          botEasyAccuracyPct: DEFAULTS.botEasyAccuracyPct,
          botFairAccuracyPct: DEFAULTS.botFairAccuracyPct,
          botHardAccuracyPct: DEFAULTS.botHardAccuracyPct,
          botFairMinLevel: DEFAULTS.botFairMinLevel,
          botHardMinLevel: DEFAULTS.botHardMinLevel,
          botFairMinRating: DEFAULTS.botFairMinRating,
          botHardMinRating: DEFAULTS.botHardMinRating,
          xpPerLevel: DEFAULT_XP_PER_LEVEL,
          vaultTiers: DEFAULT_VAULT_TIERS,
          otpDevCode: DEFAULTS.otpDevCode,
        },
        update: {
          secondPlayerDeadlineHours: DEFAULTS.secondPlayerDeadlineHours,
          maxActiveDuelsBase: DEFAULTS.maxActiveDuelsBase,
          maxActiveDuelsPer10Levels: DEFAULTS.maxActiveDuelsPer10Levels,
          maxActiveDuelsCap: DEFAULTS.maxActiveDuelsCap,
          friendlyBotAfterSeconds: DEFAULTS.friendlyBotAfterSeconds,
          rankedBotEnabled: DEFAULTS.rankedBotEnabled,
          ticTacToeEnabled: DEFAULTS.ticTacToeEnabled,
          higherLowerEnabled: DEFAULTS.higherLowerEnabled,
          mysteryPlayerSoloEnabled: DEFAULTS.mysteryPlayerSoloEnabled,
          mysteryPlayerDuelEnabled: DEFAULTS.mysteryPlayerDuelEnabled,
          mysteryWrongPenalty: DEFAULTS.mysteryWrongPenalty,
          botEasyAccuracyPct: DEFAULTS.botEasyAccuracyPct,
          botFairAccuracyPct: DEFAULTS.botFairAccuracyPct,
          botHardAccuracyPct: DEFAULTS.botHardAccuracyPct,
          botFairMinLevel: DEFAULTS.botFairMinLevel,
          botHardMinLevel: DEFAULTS.botHardMinLevel,
          botFairMinRating: DEFAULTS.botFairMinRating,
          botHardMinRating: DEFAULTS.botHardMinRating,
          xpPerLevel: DEFAULT_XP_PER_LEVEL,
          vaultTiers: DEFAULT_VAULT_TIERS,
          ...BALANCE_DEFAULTS,
          ...(process.env.NODE_ENV !== "production"
            ? { otpDevCode: DEFAULTS.otpDevCode }
            : {}),
        },
      });
      invalidateGameConfigCache();
      const isProd = process.env.NODE_ENV === "production";
      return NextResponse.json({ ok: true, config: publicConfig(row, isProd) });
    }

    const data: Record<string, number | boolean | string | VaultTierNumbers[]> = {};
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
    if (typeof body.ticTacToeEnabled === "boolean") {
      data.ticTacToeEnabled = body.ticTacToeEnabled;
    }
    if (typeof body.higherLowerEnabled === "boolean") {
      data.higherLowerEnabled = body.higherLowerEnabled;
    }
    if (typeof body.mysteryPlayerSoloEnabled === "boolean") {
      data.mysteryPlayerSoloEnabled = body.mysteryPlayerSoloEnabled;
    }
    if (typeof body.mysteryPlayerDuelEnabled === "boolean") {
      data.mysteryPlayerDuelEnabled = body.mysteryPlayerDuelEnabled;
    }
    if (typeof body.clubPathEnabled === "boolean") {
      data.clubPathEnabled = body.clubPathEnabled;
    }

    if (body.vaultTiers !== undefined) {
      const parsed = normalizeVaultInput(body.vaultTiers);
      if (!parsed.ok) {
        errors.push(parsed.error);
      } else {
        data.vaultTiers = parsed.tiers;
      }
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

    const current = await getGameConfig();
    const fairLvl =
      typeof data.botFairMinLevel === "number" ? data.botFairMinLevel : current.botFairMinLevel;
    const hardLvl =
      typeof data.botHardMinLevel === "number" ? data.botHardMinLevel : current.botHardMinLevel;
    const fairRat =
      typeof data.botFairMinRating === "number" ? data.botFairMinRating : current.botFairMinRating;
    const hardRat =
      typeof data.botHardMinRating === "number" ? data.botHardMinRating : current.botHardMinRating;
    const easyAcc =
      typeof data.botEasyAccuracyPct === "number"
        ? data.botEasyAccuracyPct
        : current.botEasyAccuracyPct;
    const fairAcc =
      typeof data.botFairAccuracyPct === "number"
        ? data.botFairAccuracyPct
        : current.botFairAccuracyPct;
    const hardAcc =
      typeof data.botHardAccuracyPct === "number"
        ? data.botHardAccuracyPct
        : current.botHardAccuracyPct;
    if (hardLvl < fairLvl) {
      return NextResponse.json(
        { ok: false, error: "آستانه سطح HARD نباید کمتر از FAIR باشد" },
        { status: 400 },
      );
    }
    if (hardRat < fairRat) {
      return NextResponse.json(
        { ok: false, error: "آستانه ریتینگ HARD نباید کمتر از FAIR باشد" },
        { status: 400 },
      );
    }
    if (easyAcc > fairAcc || fairAcc > hardAcc) {
      return NextResponse.json(
        { ok: false, error: "دقت بات باید Easy ≤ Fair ≤ Hard باشد" },
        { status: 400 },
      );
    }

    const row = await prisma.gameConfig.upsert({
      where: { id: "default" },
      create: { id: "default", ...data },
      update: data,
    });
    invalidateGameConfigCache();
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
