/** Vault tier economy — capacity & upgrade costs (admin-editable via GameConfig). */

export type VaultTierNumbers = {
  level: number;
  capacity: number;
  upgradeCost: number;
};

export type VaultTierMeta = {
  level: number;
  id: string;
  nameEn: string;
  nameFa: string;
  accent: string;
};

export type VaultTier = VaultTierMeta & VaultTierNumbers;

export const VAULT_TIER_META: VaultTierMeta[] = [
  {
    level: 1,
    id: "iron",
    nameEn: "Iron Safe",
    nameFa: "آهنین",
    accent: "#8FA3B8",
  },
  {
    level: 2,
    id: "steel",
    nameEn: "Steel Safe",
    nameFa: "فولادی",
    accent: "#69DDA0",
  },
  {
    level: 3,
    id: "titanium",
    nameEn: "Titanium Safe",
    nameFa: "تیتانیوم",
    accent: "#91B7ED",
  },
  {
    level: 4,
    id: "platinum",
    nameEn: "Platinum Vault",
    nameFa: "پلاتینیوم",
    accent: "#C4ADF2",
  },
  {
    level: 5,
    id: "legendary",
    nameEn: "Legendary Vault",
    nameFa: "افسانه‌ای",
    accent: "#E8C45F",
  },
];

export const DEFAULT_VAULT_TIERS: VaultTierNumbers[] = [
  { level: 1, capacity: 2_000, upgradeCost: 0 },
  { level: 2, capacity: 5_000, upgradeCost: 5_000 },
  { level: 3, capacity: 15_000, upgradeCost: 15_000 },
  { level: 4, capacity: 40_000, upgradeCost: 40_000 },
  { level: 5, capacity: 100_000, upgradeCost: 100_000 },
];

export const DEFAULT_XP_PER_LEVEL = 500;

export function mergeVaultTiers(numbers?: VaultTierNumbers[] | null): VaultTier[] {
  const byLevel = new Map((numbers ?? DEFAULT_VAULT_TIERS).map((t) => [t.level, t]));
  return VAULT_TIER_META.map((meta) => {
    const n = byLevel.get(meta.level) ?? DEFAULT_VAULT_TIERS.find((d) => d.level === meta.level)!;
    return {
      ...meta,
      capacity: Math.max(0, Math.floor(n.capacity)),
      upgradeCost: Math.max(0, Math.floor(n.upgradeCost)),
    };
  });
}

export function parseVaultTiersJson(raw: unknown): VaultTierNumbers[] {
  if (!Array.isArray(raw)) return DEFAULT_VAULT_TIERS.map((t) => ({ ...t }));
  const out: VaultTierNumbers[] = [];
  for (const meta of VAULT_TIER_META) {
    const row = raw.find(
      (r) =>
        r &&
        typeof r === "object" &&
        "level" in r &&
        Number((r as { level: unknown }).level) === meta.level,
    ) as { capacity?: unknown; upgradeCost?: unknown } | undefined;
    const fallback = DEFAULT_VAULT_TIERS.find((d) => d.level === meta.level)!;
    const capacity = Number(row?.capacity);
    const upgradeCost = Number(row?.upgradeCost);
    out.push({
      level: meta.level,
      capacity: Number.isFinite(capacity) && capacity >= 0 ? Math.floor(capacity) : fallback.capacity,
      upgradeCost:
        Number.isFinite(upgradeCost) && upgradeCost >= 0
          ? Math.floor(upgradeCost)
          : fallback.upgradeCost,
    });
  }
  // Enforce non-decreasing capacity
  for (let i = 1; i < out.length; i++) {
    if (out[i].capacity < out[i - 1].capacity) {
      out[i].capacity = out[i - 1].capacity;
    }
  }
  return out;
}

export function getVaultTierFromList(tiers: VaultTier[], level: number): VaultTier {
  return tiers.find((t) => t.level === level) ?? tiers[0];
}

export function levelFromXp(xp: number, xpPerLevel = DEFAULT_XP_PER_LEVEL) {
  const step = Math.max(1, Math.floor(xpPerLevel));
  return Math.max(1, 1 + Math.floor(Math.max(0, xp) / step));
}

export function xpToNextLevel(xp: number, xpPerLevel = DEFAULT_XP_PER_LEVEL) {
  const step = Math.max(1, Math.floor(xpPerLevel));
  const level = levelFromXp(xp, step);
  return level * step;
}
