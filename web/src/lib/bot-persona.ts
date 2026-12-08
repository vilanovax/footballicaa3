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
  {
    slug: "rookie-reza",
    displayName: "رضا تازه‌کار",
    avatarKey: "20",
    tier: "EASY",
    weight: 100,
    notes: "seed",
  },
  {
    slug: "fan-sara",
    displayName: "سارا هوادار",
    avatarKey: "19",
    tier: "EASY",
    weight: 80,
    notes: "seed",
  },
  {
    slug: "mid-nima",
    displayName: "نیما هم‌سطح",
    avatarKey: "02",
    tier: "FAIR",
    weight: 100,
    notes: "seed",
  },
  {
    slug: "analyst-mina",
    displayName: "مینا آنالیزور",
    avatarKey: "21",
    tier: "FAIR",
    weight: 90,
    notes: "seed",
  },
  {
    slug: "coach-karim",
    displayName: "کریم سرسخت",
    avatarKey: "11",
    tier: "HARD",
    weight: 100,
    notes: "seed",
  },
  {
    slug: "legend-ali",
    displayName: "علی افسانه",
    avatarKey: "04",
    tier: "HARD",
    accuracyPct: 90,
    weight: 70,
    notes: "seed · دقت سفارشی",
  },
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

/**
 * Weighted pick among active personas for tier.
 * Falls back to any active persona (keeps requested tier for sim).
 */
export async function pickActiveBotPersona(
  tier: BotTierId,
  rng: () => number = Math.random,
): Promise<BotPersonaPick | null> {
  const sameTier = await prisma.botPersona.findMany({
    where: { isActive: true, tier },
    select: {
      id: true,
      slug: true,
      displayName: true,
      avatarKey: true,
      avatarUrl: true,
      tier: true,
      accuracyPct: true,
      weight: true,
    },
  });
  const pool =
    sameTier.length > 0
      ? sameTier
      : await prisma.botPersona.findMany({
          where: { isActive: true },
          select: {
            id: true,
            slug: true,
            displayName: true,
            avatarKey: true,
            avatarUrl: true,
            tier: true,
            accuracyPct: true,
            weight: true,
          },
        });

  const chosen = weightedPick(pool, rng);
  if (!chosen) return null;
  const pick = toPick(chosen);
  if (!pick) return null;
  // Keep matchmaking tier even if fallback persona had another tier label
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
        // keep admin edits for accuracy/weight/active — only refresh names/avatar on seed
      },
    });
  }

  // Repair any active personas still on emoji / invalid keys.
  const broken = await prisma.botPersona.findMany({
    where: { isActive: true },
    select: { id: true, slug: true, displayName: true, avatarKey: true },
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
