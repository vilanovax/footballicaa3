/** Persian digits — deterministic (no SSR/client ICU drift). */

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function toFaDigits(raw: string) {
  return raw.replace(/\d/g, (d) => FA_DIGITS[Number(d)]!).replace(/,/g, "٬");
}

export function faNum(n: number, opts?: Intl.NumberFormatOptions) {
  if (!Number.isFinite(n)) return "۰";
  return toFaDigits(n.toLocaleString("en-US", opts));
}

/** correct/total without RTL reversing the slash order. */
export function faRatio(correct: number, total: number) {
  return `${faNum(correct)} / ${faNum(total)}`;
}

export function faPercent(n: number) {
  return `${faNum(Math.round(n))}٪`;
}

export function faSigned(n: number) {
  const abs = faNum(Math.abs(n));
  if (n > 0) return `+${abs}`;
  if (n < 0) return `−${abs}`;
  return abs;
}

/** className for numeric runs: Vazir tabular + LTR isolate */
export const NUM_FA_CLASS =
  "num-fa font-[family-name:var(--font-dastkhat)] tabular-nums [font-variant-numeric:tabular-nums]";
