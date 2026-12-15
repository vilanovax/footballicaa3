/** Tehran calendar day / week keys for missions. Safe for client bundles. */

const TEHRAN = "Asia/Tehran";
/** Iran standard time; no DST. */
const TEHRAN_OFFSET_MS = 3.5 * 3_600_000;

function tehranParts(now = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: TEHRAN,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(now).filter((p) => p.type !== "literal").map((p) => [p.type, p.value]),
  ) as { year: string; month: string; day: string };
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    d: Number(parts.day),
  };
}

/** Midnight at the start of a Tehran calendar day, as a UTC Date. */
function tehranMidnightUtc(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d) - TEHRAN_OFFSET_MS);
}

/** Start of the current Tehran calendar day (UTC Date). */
export function tehranDayStart(now = new Date()) {
  const { y, m, d } = tehranParts(now);
  return tehranMidnightUtc(y, m, d);
}

/** ISO-like week key in Tehran calendar day. Lifetime key for starter onboarding. */
export function periodKeyFor(period: string, now = new Date()) {
  if (period === "starter") return "starter";
  const { y, m, d } = tehranParts(now);
  if (period === "weekly") {
    const utc = Date.UTC(y, m - 1, d);
    const day = new Date(utc);
    const dow = day.getUTCDay() || 7; // Mon=1 … Sun=7
    day.setUTCDate(day.getUTCDate() + 4 - dow);
    const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((day.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
  }
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Instant when the current daily or weekly mission period ends. */
export function periodResetsAt(period: "daily" | "weekly", now = new Date()) {
  const { y, m, d } = tehranParts(now);
  if (period === "daily") {
    const tomorrow = new Date(Date.UTC(y, m - 1, d + 1));
    return tehranMidnightUtc(
      tomorrow.getUTCFullYear(),
      tomorrow.getUTCMonth() + 1,
      tomorrow.getUTCDate(),
    );
  }

  const utc = Date.UTC(y, m - 1, d);
  const day = new Date(utc);
  const dow = day.getUTCDay() || 7;
  const daysUntilNextMonday = dow === 1 ? 7 : 8 - dow;
  const next = new Date(Date.UTC(y, m - 1, d + daysUntilNextMonday));
  return tehranMidnightUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

/** Persian remaining-time line for the period reset clock. */
export function formatPeriodResetRemaining(
  period: "daily" | "weekly",
  now = new Date(),
  faNum: (n: number) => string,
) {
  const ms = Math.max(0, periodResetsAt(period, now).getTime() - now.getTime());
  const totalMin = Math.floor(ms / 60_000);
  if (totalMin < 1) return "به‌زودی تمدید";
  if (totalMin < 60) return `${faNum(totalMin)} دقیقه تا تمدید`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours < 48) {
    return mins > 0
      ? `${faNum(hours)} ساعت و ${faNum(mins)} دقیقه تا تمدید`
      : `${faNum(hours)} ساعت تا تمدید`;
  }
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return remH > 0
    ? `${faNum(days)} روز و ${faNum(remH)} ساعت تا تمدید`
    : `${faNum(days)} روز تا تمدید`;
}
