/** Preset player avatars shipped under /public/avatars. */

export type AvatarOption = {
  key: string;
  src: string;
  label: string;
};

const LABELS: Record<string, string> = {
  "01": "دزدان دریایی",
  "02": "شیر",
  "03": "کلاه",
  "04": "کاپ",
  "05": "زامبی",
  "06": "فضانورد",
  "07": "گربه مهمانی",
  "08": "گل",
  "09": "خفاش",
  "10": "ستاره",
  "11": "شوالیه",
  "12": "گیاه",
  "13": "پر",
  "14": "جادوگر",
  "15": "پرنده",
  "16": "روباه",
  "17": "کلاه سبز",
  "18": "عینک آفتابی",
  "19": "دختر مو کوتاه",
  "20": "پسربچه",
  "21": "دختر عینکی",
  "22": "کلاه قرمز",
  "23": "مو فرفری",
  "24": "کلاه آبی",
  "25": "پسربچه شاد",
  "26": "دختر مو بلند",
  "27": "پسر کلاه‌دار",
  "28": "دختر کلاه",
};

export const AVATAR_KEYS = Array.from({ length: 28 }, (_, i) =>
  String(i + 1).padStart(2, "0"),
);

export const AVATAR_OPTIONS: AvatarOption[] = AVATAR_KEYS.map((key) => ({
  key,
  src: `/avatars/${key}.png`,
  label: LABELS[key] ?? `آواتار ${key}`,
}));

export function isValidAvatarKey(key: string | null | undefined): key is string {
  return Boolean(key && AVATAR_KEYS.includes(key));
}

/** Stable pick from the shipped sample pack (01–28). */
export function pickSampleAvatarKey(seed: string): string {
  const raw = seed.trim() || "footballica";
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return AVATAR_KEYS[hash % AVATAR_KEYS.length]!;
}

/** Prefer a real pack key; otherwise assign a deterministic sample from `seed`. */
export function resolveAvatarKey(
  key: string | null | undefined,
  seed = "player",
): string {
  if (isValidAvatarKey(key)) return key;
  return pickSampleAvatarKey(seed);
}

export function avatarSrc(key: string | null | undefined): string | null {
  if (!isValidAvatarKey(key)) return null;
  return `/avatars/${key}.png`;
}

/** Always returns a `/avatars/NN.png` path (sample fallback when key is missing/invalid). */
export function avatarSrcResolved(
  key: string | null | undefined,
  seed = "player",
): string {
  return `/avatars/${resolveAvatarKey(key, seed)}.png`;
}

export function avatarLabel(key: string | null | undefined): string {
  if (!isValidAvatarKey(key)) return "سمپل";
  return LABELS[key] ?? `آواتار ${key}`;
}
