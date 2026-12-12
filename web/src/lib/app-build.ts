import buildMeta from "./app-build.json";
import { faNum } from "./fa-num";

/** Monotonic build counter — bumped on every `next build` and git push. */
export const APP_BUILD = Number(buildMeta.build) || 0;

/**
 * Display label like `0.011` / `0.012`.
 * Pads to 3 digits until build ≥ 1000, then grows naturally.
 */
export function formatAppVersion(build: number = APP_BUILD): string {
  const n = Math.max(0, Math.floor(Number(build) || 0));
  const body = n < 1000 ? String(n).padStart(3, "0") : String(n);
  return `0.${body}`;
}

export const APP_VERSION = formatAppVersion(APP_BUILD);

/** Persian digits for HUD (۰.۰۱۱). */
export function faAppVersion(build: number = APP_BUILD): string {
  const latin = formatAppVersion(build);
  const [maj, minor = "0"] = latin.split(".");
  return `${faNum(Number(maj))}.${minor.replace(/\d/g, (d) => faNum(Number(d)))}`;
}
