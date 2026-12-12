/**
 * Game badge art pack (sample) — used by club-path unlocks + profile ویترین.
 * Assets live under /public/badges/{key}.png (+ -sm.png / .webp).
 */

export type BadgeOption = {
  key: string;
  src: string;
  srcSm: string;
  srcWebp: string;
  labelFa: string;
  /** Optional short rarity tag for HUD chips. */
  rarityFa: string;
};

const LABELS: Record<string, { labelFa: string; rarityFa: string }> = {
  "01": { labelFa: "ستاره بنفش", rarityFa: "افسانه" },
  "02": { labelFa: "شمشیر طلایی", rarityFa: "افسانه" },
  "03": { labelFa: "سپر شاخ‌دار", rarityFa: "حماسی" },
  "04": { labelFa: "جواهر صورتی", rarityFa: "افسانه" },
  "05": { labelFa: "سپر رزگلد", rarityFa: "کمیاب" },
  "06": { labelFa: "هگز کریستال", rarityFa: "حماسی" },
  "07": { labelFa: "مدال کهربایی", rarityFa: "کمیاب" },
  "08": { labelFa: "هگز نقره‌ای", rarityFa: "کمیاب" },
  "09": { labelFa: "سپر طلایی", rarityFa: "کمیاب" },
  "10": { labelFa: "فریم صنعتی", rarityFa: "معمولی" },
  "11": { labelFa: "مدال مسی", rarityFa: "معمولی" },
  "12": { labelFa: "الماس یخی", rarityFa: "حماسی" },
  "13": { labelFa: "هگز یاسی", rarityFa: "کمیاب" },
  "14": { labelFa: "نشان فیروزه‌ای", rarityFa: "معمولی" },
  "15": { labelFa: "قاب مکانیکی", rarityFa: "معمولی" },
  "16": { labelFa: "قاب قرمز طلایی", rarityFa: "معمولی" },
};

export const BADGE_KEYS = Array.from({ length: 16 }, (_, i) =>
  String(i + 1).padStart(2, "0"),
);

export const BADGE_OPTIONS: BadgeOption[] = BADGE_KEYS.map((key) => {
  const meta = LABELS[key] ?? { labelFa: `بج ${key}`, rarityFa: "نمونه" };
  return {
    key,
    src: `/badges/${key}.png`,
    srcSm: `/badges/${key}-sm.png`,
    srcWebp: `/badges/${key}.webp`,
    labelFa: meta.labelFa,
    rarityFa: meta.rarityFa,
  };
});

export function isValidBadgeKey(key: string | null | undefined): key is string {
  return Boolean(key && BADGE_KEYS.includes(key));
}

export function badgeByKey(key: string | null | undefined): BadgeOption | null {
  if (!isValidBadgeKey(key)) return null;
  return BADGE_OPTIONS.find((b) => b.key === key) ?? null;
}

/**
 * Map Seven Khans ladder → sample badge art.
 * Extra pack slots (08–16) stay available for showcase samples / future tiers.
 */
export const KHAN_BADGE_KEYS: Record<string, string> = {
  khan1: "16",
  khan2: "11",
  khan3: "10",
  khan4: "15",
  khan5: "09",
  khan6: "08",
  khan7: "01",
};

export function badgeKeyForTier(
  tierCode: string | null | undefined,
  khan?: number | null,
): string {
  const code = (tierCode || "").trim().toLowerCase();
  if (code && KHAN_BADGE_KEYS[code]) return KHAN_BADGE_KEYS[code]!;
  if (khan && khan >= 1 && khan <= 7) {
    const fallback = KHAN_BADGE_KEYS[`khan${khan}`];
    if (fallback) return fallback;
  }
  // Stable sample pick from code string
  const seed = code || `k${khan ?? 0}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return BADGE_KEYS[hash % BADGE_KEYS.length]!;
}

export function badgeSrcForTier(
  tierCode: string | null | undefined,
  khan?: number | null,
  size: "md" | "sm" = "md",
): string {
  const key = badgeKeyForTier(tierCode, khan);
  const b = badgeByKey(key)!;
  return size === "sm" ? b.srcSm : b.src;
}

/** Full sample shelf for ویترین when the player has few/no unlocks yet. */
export function sampleShowcaseBadges() {
  return BADGE_OPTIONS.map((b) => ({
    key: b.key,
    titleFa: b.labelFa,
    rarityFa: b.rarityFa,
    src: b.src,
    srcSm: b.srcSm,
    sample: true as const,
  }));
}
