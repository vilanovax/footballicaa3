import Link from "next/link";
import { DarkButton } from "@/components/prototype/ui";
import { VaultPanel } from "@/components/prototype/VaultPanel";
import { demoPlayer } from "@/lib/prototype-data";

/**
 * Profile — identity glance + vault loop + career stats.
 * No wallet duplicate (header already shows currencies).
 * No future teasers on Ship surface.
 */

const xpPct = Math.min(100, Math.round((demoPlayer.xp / demoPlayer.xpNext) * 100));
const xpLeft = Math.max(0, demoPlayer.xpNext - demoPlayer.xp);
const winRate = Math.round(
  (demoPlayer.wins / Math.max(demoPlayer.wins + demoPlayer.losses, 1)) * 100,
);
const initial = demoPlayer.displayName.trim().charAt(0) || "ف";

const medals = [
  { id: "classic", label: "رکورددار کلاسیک" },
  { id: "speed", label: "سریع‌ترین پاسخ" },
  { id: "streak", label: "زنجیره ۹" },
];

export default function ProfilePage() {
  return (
    <div className="space-y-3.5 pb-2">
      {/* Compact identity */}
      <section
        className="hero-matchday-card relative overflow-hidden p-4"
        aria-labelledby="profile-name"
      >
        <div className="pointer-events-none absolute -left-10 top-0 h-32 w-32 rounded-full bg-primary/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-8 bottom-0 h-28 w-28 rounded-full bg-rating/12 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="relative shrink-0">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-primary/55 bg-gradient-to-b from-[#2B435E] to-[#131E2D] text-2xl font-black text-primary shadow-[0_0_22px_rgba(105,221,160,0.28)]">
              {initial}
            </div>
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-md bg-xp px-1.5 py-0.5 text-[11px] font-black leading-none text-bg shadow">
              {demoPlayer.level.toLocaleString("fa-IR")}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h1 id="profile-name" className="truncate text-lg font-black text-text">
              {demoPlayer.displayName}
            </h1>
            <p className="mt-0.5 truncate text-xs font-extrabold text-primary">
              {demoPlayer.title}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-bold text-secondary">
              {demoPlayer.username}
              <span className="mx-1 text-border">·</span>
              محبوب هوادار
            </p>
          </div>

          <div className="shrink-0 text-left">
            <div className="text-xl font-black tabular-nums leading-none text-rating">
              {demoPlayer.rating.toLocaleString("fa-IR")}
            </div>
            <div className="mt-1 text-[11px] font-black text-secondary">
              {demoPlayer.league}
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
            <span className="text-secondary">پیشرفت سطح</span>
            <span className="tabular-nums text-xp">
              {xpLeft > 0
                ? `${xpLeft.toLocaleString("fa-IR")} XP تا سطح بعد`
                : "آماده ارتقا سطح"}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-l from-xp to-[#9F82E8] shadow-[0_0_10px_rgba(196,173,242,0.45)]"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        <div className="relative z-10 mt-3 flex gap-1.5 overflow-x-auto no-scrollbar">
          {medals.map((medal) => (
            <span
              key={medal.id}
              className="shrink-0 rounded-lg border border-border/80 bg-bg/70 px-2.5 py-1 text-[11px] font-extrabold text-text"
            >
              {medal.label}
            </span>
          ))}
        </div>
      </section>

      {/* Career glance — before vault so identity stats aren't buried */}
      <section aria-label="آمار حرفه" className="grid grid-cols-4 gap-2">
        {[
          { label: "برد", value: demoPlayer.wins, color: "text-primary" },
          { label: "باخت", value: demoPlayer.losses, color: "text-danger" },
          { label: "برد٪", value: winRate, color: "text-rating" },
          { label: "زنجیره", value: demoPlayer.streakBest, color: "text-fan" },
        ].map((stat) => (
          <div key={stat.label} className="game-card px-2 py-2.5 text-center">
            <div className={`text-base font-black tabular-nums ${stat.color}`}>
              {stat.value.toLocaleString("fa-IR")}
              {stat.label === "برد٪" ? "٪" : ""}
            </div>
            <div className="mt-0.5 text-[11px] font-bold text-secondary">{stat.label}</div>
          </div>
        ))}
      </section>

      <Link
        href="/prototype/rankings"
        className="game-btn-blue flex min-h-11 w-full items-center justify-center gap-2 text-sm"
      >
        جدول رتبه
        <span className="text-xs font-bold opacity-80">جایگاه تو</span>
      </Link>

      {/* Economy loop */}
      <VaultPanel />

      {/* Quiet account strip — rules glance, logout muted */}
      <section className="rounded-xl border border-border/50 bg-bg/30 px-3 py-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[10px] font-black text-secondary">قوانین دوئل</span>
          <span className="text-[10px] font-bold tabular-nums text-text/80">
            {demoPlayer.maxDuels.toLocaleString("fa-IR")} دوئل · ۲۴س · رکورد{" "}
            {demoPlayer.classicRecord.toLocaleString("fa-IR")}
          </span>
        </div>
        <DarkButton
          href="/prototype/login"
          className="h-9 border-danger/30 text-xs text-danger/90"
        >
          خروج از حساب
        </DarkButton>
      </section>
    </div>
  );
}
