/** HttpOnly cookie: player dismissed first-run onboarding without renaming. */
export const ONBOARDING_SKIP_COOKIE = "footballica_onboard_skip";

/** Mask Iran mobile for client payloads — never ship full MSISDN to the browser. */
export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  if (digits.length < 7) return `***${digits.slice(-2)}`;
  return `${digits.slice(0, 4)}***${digits.slice(-2)}`;
}

export function isPlaceholderDisplayName(name: string | null | undefined) {
  if (!name) return true;
  return /^بازیکن\s*\d{3,4}$/u.test(name.trim());
}

/** Names that should not appear on public leaderboards. */
export function isTestDisplayName(name: string | null | undefined) {
  if (!name) return true;
  const n = name.trim();
  if (isPlaceholderDisplayName(n)) return true;
  if (/اسموک|smoke\s*test|test\s*user|کاربر\s*تست/iu.test(n)) return true;
  if (/تست/u.test(n)) return true;
  if (/^کیوای(\s|$)/u.test(n)) return true;
  if (/\bqa\b/i.test(n)) return true;
  if (/^بازیکن\s*0+\d*$/u.test(n)) return true;
  return false;
}
