"use client";

/**
 * FINAL profile UI (Ship).
 * Wins vs legacy dashboard: compact player card → vault loop → quiet career.
 * Fold priority: identity glance + vault CTA. No twin power blocks. No loud rankings CTA.
 *
 * Note: `/prototype/profile2` redirects here (A/B closed).
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { DarkButton } from "@/components/prototype/ui";
import { VaultPanel } from "@/components/prototype/VaultPanel";
import { demoPlayer } from "@/lib/prototype-data";

const xpPct = Math.min(100, Math.round((demoPlayer.xp / demoPlayer.xpNext) * 100));
const xpLeft = Math.max(0, demoPlayer.xpNext - demoPlayer.xp);
const nextLevel = demoPlayer.level + 1;
const winRate = Math.round(
  (demoPlayer.wins / Math.max(demoPlayer.wins + demoPlayer.losses, 1)) * 100,
);
const initial = demoPlayer.displayName.trim().charAt(0) || "ف";
const duelSlotsLeft = Math.max(0, demoPlayer.maxDuels - demoPlayer.activeDuels);

const trophies = [
  { id: "classic", icon: "🏅", label: "کلاسیک" },
  { id: "speed", icon: "⚡", label: "سرعت" },
  { id: "streak", icon: "🔥", label: "زنجیره ۹" },
];

export default function ProfilePage() {
  const router = useRouter();

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    router.push("/prototype/login");
  }

  return (
    <div className="space-y-3 pb-2">
      {/* ── Beat 1: compact player card ── */}
      <section
        className="hero-matchday-card relative overflow-hidden p-3.5"
        aria-labelledby="profile-name"
      >
        <div className="pointer-events-none absolute -left-10 -top-8 h-32 w-32 rounded-full bg-primary/16 blur-3xl" />
        <div className="pointer-events-none absolute -right-8 bottom-0 h-28 w-28 rounded-full bg-rating/12 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="relative shrink-0">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-primary/60 bg-gradient-to-b from-[#2B435E] to-[#131E2D] text-2xl font-black text-primary shadow-[0_0_22px_rgba(105,221,160,0.28)]">
              {initial}
            </div>
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-md bg-xp px-1.5 py-0.5 text-[10px] font-black leading-none text-bg shadow">
              {demoPlayer.level.toLocaleString("fa-IR")}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h1 id="profile-name" className="truncate text-base font-black leading-tight text-text">
              {demoPlayer.displayName}
            </h1>
            <p className="mt-0.5 truncate text-[11px] font-extrabold text-primary">
              {demoPlayer.title}
            </p>
            <p className="mt-0.5 truncate text-[10px] font-bold text-secondary">
              {demoPlayer.username}
              <span className="mx-1 text-border">·</span>
              محبوب هوادار
            </p>
          </div>

          <div className="shrink-0 rounded-xl border border-rating/45 bg-rating/10 px-2.5 py-1.5 text-center shadow-[0_0_16px_rgba(110,168,254,0.2)]">
            <div className="text-base font-black tabular-nums leading-none text-rating">
              {demoPlayer.rating.toLocaleString("fa-IR")}
            </div>
            <div className="mt-0.5 text-[10px] font-black text-rating/80">
              {demoPlayer.league}
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-black tabular-nums text-xp">
              {xpLeft > 0
                ? `${xpLeft.toLocaleString("fa-IR")} XP تا Lv ${nextLevel.toLocaleString("fa-IR")}`
                : "آماده ارتقا سطح"}
            </span>
            <span className="text-[10px] font-bold tabular-nums text-secondary">
              {xpPct.toLocaleString("fa-IR")}٪
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-l from-xp to-[#9F82E8] shadow-[0_0_10px_rgba(196,173,242,0.45)]"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        <div className="relative z-10 mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/35 bg-primary/12 px-2 py-1 text-[10px] font-black text-primary">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
            دوئل {demoPlayer.activeDuels.toLocaleString("fa-IR")}/
            {demoPlayer.maxDuels.toLocaleString("fa-IR")}
            {duelSlotsLeft > 0 ? (
              <span className="font-bold text-primary/70">
                · {duelSlotsLeft.toLocaleString("fa-IR")} جا
              </span>
            ) : null}
          </span>
          {trophies.map((t) => (
            <span
              key={t.id}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-border/70 bg-bg/55 px-2 py-1 text-[10px] font-extrabold text-text"
            >
              <span aria-hidden>{t.icon}</span>
              {t.label}
            </span>
          ))}
        </div>
      </section>

      {/* ── Beat 2: Vault = the interactive loop ── */}
      <VaultPanel />

      {/* ── Beat 3: Quiet career ── */}
      <section
        aria-label="آمار حرفه"
        className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-2.5"
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-black text-text">کارنامه</h2>
          <Link
            href="/prototype/rankings2"
            className="text-[11px] font-black text-rating"
          >
            جایگاه تو در رتبه
          </Link>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: "برد", value: demoPlayer.wins, color: "text-primary", suffix: "" },
            { label: "باخت", value: demoPlayer.losses, color: "text-danger", suffix: "" },
            { label: "برد٪", value: winRate, color: "text-rating", suffix: "٪" },
            { label: "زنجیره", value: demoPlayer.streakBest, color: "text-fan", suffix: "" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-bg/50 px-1 py-2 text-center">
              <div className={`text-sm font-black tabular-nums leading-none ${stat.color}`}>
                {stat.value.toLocaleString("fa-IR")}
                {stat.suffix}
              </div>
              <div className="mt-1 text-[10px] font-bold text-secondary">{stat.label}</div>
            </div>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-between px-0.5">
          <span className="text-[10px] font-bold text-secondary">رکورد کلاسیک</span>
          <span className="text-xs font-black tabular-nums text-coin">
            {demoPlayer.classicRecord.toLocaleString("fa-IR")}
          </span>
        </div>
      </section>

      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[10px] font-bold text-secondary">
          {demoPlayer.maxDuels.toLocaleString("fa-IR")} دوئل · ۲۴س
        </span>
        <DarkButton
          onClick={logout}
          className="h-9 flex-1 border-danger/25 text-xs text-danger/80"
        >
          خروج از حساب
        </DarkButton>
      </div>
    </div>
  );
}
