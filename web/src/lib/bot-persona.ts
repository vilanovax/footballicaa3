import { prisma } from "@/lib/db";
import { isValidAvatarKey, pickSampleAvatarKey } from "@/lib/avatars";
import {
  botDisplayName,
  isBotTierId,
  type BotTierId,
} from "@/lib/bot-tiers";

export type BotPersonaPick = {
  id: string;
  slug: string;
  displayName: string;
  avatarKey: string;
  avatarUrl: string | null;
  tier: BotTierId;
  accuracyPct: number | null;
  weight: number;
};

/** Sample pack keys only — never emoji (PlayerAvatar needs /avatars/NN.png). */
const SEED_PERSONAS: Array<{
  slug: string;
  displayName: string;
  avatarKey: string;
  tier: BotTierId;
  accuracyPct?: number | null;
  weight: number;
  notes?: string;
}> = [
  // EASY
  { slug: "rookie-reza", displayName: "رضا محمدی", avatarKey: "20", tier: "EASY", weight: 100, notes: "seed" },
  { slug: "fan-sara", displayName: "سارا احمدی", avatarKey: "19", tier: "EASY", weight: 100, notes: "seed" },
  { slug: "easy-omid", displayName: "امید جعفری", avatarKey: "07", tier: "EASY", weight: 100, notes: "seed" },
  { slug: "easy-negah", displayName: "نگاه کاظمی", avatarKey: "15", tier: "EASY", weight: 100, notes: "seed" },
  // FAIR
  { slug: "mid-nima", displayName: "نیما کریمی", avatarKey: "02", tier: "FAIR", weight: 100, notes: "seed" },
  { slug: "analyst-mina", displayName: "مینا حسینی", avatarKey: "21", tier: "FAIR", weight: 100, notes: "seed" },
  { slug: "fair-pouya", displayName: "پویا رضایی", avatarKey: "08", tier: "FAIR", weight: 100, notes: "seed" },
  { slug: "fair-hana", displayName: "هانا موسوی", avatarKey: "14", tier: "FAIR", weight: 100, notes: "seed" },
  { slug: "fair-arash", displayName: "آرش قاسمی", avatarKey: "03", tier: "FAIR", weight: 100, notes: "seed" },
  // HARD
  { slug: "coach-karim", displayName: "کریم نوری", avatarKey: "11", tier: "HARD", weight: 100, notes: "seed" },
  { slug: "legend-ali", displayName: "علی مرادی", avatarKey: "04", tier: "HARD", weight: 100, notes: "seed", accuracyPct: 90 },
  { slug: "hard-dorsa", displayName: "درسا اکبری", avatarKey: "22", tier: "HARD", weight: 100, notes: "seed" },
  { slug: "hard-behnam", displayName: "بهنام شریفی", avatarKey: "12", tier: "HARD", weight: 100, notes: "seed" },
];

export function seedBotPersonaDefs() {
  return SEED_PERSONAS;
}

function weightedPick<T extends { weight: number }>(
  rows: T[],
  rng: () => number,
): T | null {
  if (!rows.length) return null;
  const total = rows.reduce((s, r) => s + Math.max(1, r.weight), 0);
  let roll = rng() * total;
  for (const row of rows) {
    roll -= Math.max(1, row.weight);
    if (roll <= 0) return row;
  }
  return rows[rows.length - 1] ?? null;
}

function adjacentTiers(tier: BotTierId): BotTierId[] {
  if (tier === "FAIR") return ["EASY", "HARD"];
  if (tier === "EASY") return ["FAIR"];
  return ["FAIR"];
}

function toPick(row: {
  id: string;
  slug: string;
  displayName: string;
  avatarKey: string;
  avatarUrl: string | null;
  tier: string;
  accuracyPct: number | null;
  weight: number;
}): BotPersonaPick | null {
  if (!isBotTierId(row.tier)) return null;
  const avatarKey = isValidAvatarKey(row.avatarKey)
    ? row.avatarKey
    : pickSampleAvatarKey(row.slug || row.displayName || row.id);
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.displayName,
    avatarKey,
    avatarUrl: row.avatarUrl,
    tier: row.tier,
    accuracyPct: row.accuracyPct,
    weight: row.weight,
  };
}

const PERSONA_SELECT = {
  id: true,
  slug: true,
  displayName: true,
  avatarKey: true,
  avatarUrl: true,
  tier: true,
  accuracyPct: true,
  weight: true,
} as const;

/**
 * Weighted pick among active personas.
 * Soft matchmaking: mostly same tier, sometimes adjacent — feels less scripted.
 */
export async function pickActiveBotPersona(
  tier: BotTierId,
  rng: () => number = Math.random,
  opts?: { excludePersonaId?: string | null },
): Promise<BotPersonaPick | null> {
  await ensureSeedBotPersonas();

  const roll = rng();
  const wantTiers: BotTierId[] =
    roll < 0.62
      ? [tier]
      : roll < 0.88
        ? [tier, ...adjacentTiers(tier)]
        : ["EASY", "FAIR", "HARD"];

  let pool = await prisma.botPersona.findMany({
    where: { isActive: true, tier: { in: wantTiers } },
    select: PERSONA_SELECT,
  });

  if (opts?.excludePersonaId) {
    const filtered = pool.filter((p) => p.id !== opts.excludePersonaId);
    if (filtered.length) pool = filtered;
  }

  if (!pool.length) {
    pool = await prisma.botPersona.findMany({
      where: { isActive: true },
      select: PERSONA_SELECT,
    });
  }

  // Prefer requested tier inside mixed pools (still random among that tier).
  const preferred = pool.filter((p) => p.tier === tier);
  const chosen = weightedPick(preferred.length ? preferred : pool, rng);
  if (!chosen) return null;
  const pick = toPick(chosen);
  if (!pick) return null;
  return { ...pick, tier };
}

export function resolveBotLabel(opts: {
  botTier: string | null | undefined;
  personaName?: string | null;
}): string {
  if (opts.personaName?.trim()) return opts.personaName.trim();
  return botDisplayName(isBotTierId(opts.botTier) ? opts.botTier : null);
}

export async function ensureSeedBotPersonas() {
  for (const p of SEED_PERSONAS) {
    await prisma.botPersona.upsert({
      where: { slug: p.slug },
      create: {
        slug: p.slug,
        displayName: p.displayName,
        avatarKey: p.avatarKey,
        tier: p.tier,
        accuracyPct: p.accuracyPct ?? null,
        weight: p.weight,
        isActive: true,
        notes: p.notes ?? null,
      },
      update: {
        displayName: p.displayName,
        avatarKey: p.avatarKey,
        tier: p.tier,
        weight: p.weight,
        isActive: true,
        ...(p.accuracyPct != null ? { accuracyPct: p.accuracyPct } : {}),
      },
    });
  }

  // Repair any active personas still on emoji / invalid keys.
  const broken = await prisma.botPersona.findMany({
    where: { isActive: true },
  });
  for (const row of broken) {
    if (isValidAvatarKey(row.avatarKey)) continue;
    await prisma.botPersona.update({
      where: { id: row.id },
      data: {
        avatarKey: pickSampleAvatarKey(row.slug || row.displayName || row.id),
      },
    });
  }
}
