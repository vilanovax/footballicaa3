/** Preset player avatars shipped under /public/avatars. */

export type AvatarOption = {
  key: string;
  src: string;
  label: string;
};

const LABELS: Record<string, string> = {
  "01": "فضانورد",
  "02": "زامبی",
  "03": "پیرمرد کلاه‌دار",
  "04": "زن با گردنبند طلایی",
  "05": "دزد دریایی",
  "06": "شیر",
  "07": "گربه مهمانی",
  "08": "ربات",
  "09": "شوالیه",
  "10": "پسر با گوش گربه",
  "11": "هیولای بنفش",
  "12": "گل خندان",
  "13": "مرد عینکی",
  "14": "زن تاج‌دار",
  "15": "جوانه روی سر",
  "16": "مرد باندپیچی",
  "17": "غواص",
  "18": "دختر کلاه‌دار",
  "19": "موجود فضایی",
  "20": "پسربچه پاندا",
  "21": "پیرمرد کلاه ستاره‌دار",
  "22": "موجود آتشین",
  "23": "قورباغه",
  "24": "دختر با نقاب روباه",
  "25": "موجود پشمالو",
  "26": "پسر عینکی",
  "27": "پرنده آبی",
  "28": "دختر عینک خلبانی",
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
