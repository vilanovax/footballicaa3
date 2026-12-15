/**
 * Entry funnel A/B — sticky browser assignment.
 * play_first: Welcome → demo → OTP
 * otp_first:  direct Login (legacy control)
 */

export const ENTRY_AB_COOKIE = "footballica_entry_ab";
export const ENTRY_AB_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export const ENTRY_AB_VARIANTS = ["play_first", "otp_first"] as const;
export type EntryAbVariant = (typeof ENTRY_AB_VARIANTS)[number];

export function isEntryAbVariant(raw: unknown): raw is EntryAbVariant {
  return raw === "play_first" || raw === "otp_first";
}

/** 50/50 — call once when assigning a new visitor. */
export function pickEntryAbVariant(rand = Math.random()): EntryAbVariant {
  return rand < 0.5 ? "play_first" : "otp_first";
}

export function entryPathForVariant(variant: EntryAbVariant): string {
  return variant === "otp_first" ? "/prototype/login" : "/prototype/welcome";
}
