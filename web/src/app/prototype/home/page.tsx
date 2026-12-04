"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmeraldButton, GoldButton } from "@/components/prototype/ui";
import { dailyMissions, demoPlayer, homeTurns } from "@/lib/prototype-data";

const VIP_RESET_MS = 6 * 3600_000 + 42 * 60_000 + 10_000;

function ClassicEmblem({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <polygon points="12,7 15.8,9.8 14.3,14.2 9.7,14.2 8.2,9.8" fill="currentColor" />
    </svg>
  );
}

function SwordsIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
      <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
      <path d="M13 19l6-6" />
      <path d="M9.5 17.5L21 6V3h-3L6.5 14.5" />
      <path d="M11 19l-6-6" />
    </svg>
  );
}

function RankedIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l2.4 7.2H22l-6 4.4 2.3 7.2L12 16.8 5.7 20.8 8 13.6 2 9.2h7.6z" />
    </svg>
  );
}

function FriendlyIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => n.toString().padStart(2, "0")).join(":");
}

function opponentInitial(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.includes("ناشناس")) return "?";
  return trimmed.charAt(0);
}

function HeroMatchday({ invitePulse }: { invitePulse: boolean }) {
  return (
    <section className="hero-matchday-card relative overflow-hidden p-4">
      <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-primary/15 blur-2xl" />
      <div className="pointer-events-none absolute -right-6 bottom-0 h-24 w-24 rounded-full bg-rating/10 blur-2xl" />

      <div className="relative z-10 mb-3 flex items-center justify-between">
        <div className="angled-tag rounded-md border border-primary/50 bg-primary/20 px-2.5 py-1">
          <span className="text-xs font-black tracking-wide text-primary">شروع سریع</span>
        </div>
        <span className="rounded-xl border border-border bg-bg/70 px-2.5 py-1 text-xs font-extrabold text-secondary">
          کلاسیک
        </span>
      </div>

      <div className="relative z-10 mb-4 flex items-center gap-3.5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-primary/50 bg-gradient-to-b from-[#2A425D] to-[#172638] text-primary shadow-[0_0_20px_rgba(105,221,160,0.22)]">
          <ClassicEmblem />
        </div>
        <div>
          <div className="text-lg font-black leading-tight text-text">کلاسیک</div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-secondary">
            <span>۱۰ سؤال · ۱۵ ثانیه</span>
            <span className="text-border">•</span>
            <span>
              رکورد: <strong className="text-coin">{demoPlayer.classicRecord.toLocaleString("fa-IR")}</strong>
            </span>
          </div>
        </div>
      </div>

      <EmeraldButton
        href="/prototype/arena?mode=solo"
        className={`relative z-10 ${invitePulse ? "home-cta-pulse" : ""}`}
      >
        شروع بازی
        <span aria-hidden>←</span>
      </EmeraldButton>
    </section>
  );
}

function DuelCapacitySlots() {
  const slots = Array.from({ length: demoPlayer.maxDuels }, (_, i) => i < demoPlayer.activeDuels);
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <div className="flex gap-1.5" aria-hidden>
        {slots.map((filled, i) => (
          <span
            key={i}
            className={`flex h-7 w-7 items-center justify-center rounded-lg border text-[11px] font-black ${
              filled
                ? "border-primary/60 bg-primary/20 text-primary shadow-[0_0_10px_rgba(105,221,160,0.35)]"
                : "border-border/80 bg-bg/60 text-secondary/50"
            }`}
          >
            {filled ? "⚔" : "·"}
          </span>
        ))}
      </div>
      <span className="text-sm font-bold text-secondary">
        {demoPlayer.activeDuels.toLocaleString("fa-IR")} از{" "}
        {demoPlayer.maxDuels.toLocaleString("fa-IR")} ظرفیت
      </span>
    </div>
  );
}

function DuelCards({ yourTurn }: { yourTurn: typeof homeTurns }) {
  return (
    <div className="-mx-0.5 flex gap-3 overflow-x-auto pb-1 no-scrollbar">
      {yourTurn.map((d) => {
        const isRanked = d.type === "Ranked";
        const initial = opponentInitial(d.opponent);
        return (
          <Link
            key={d.id}
            href={`/prototype/arena?mode=${isRanked ? "ranked" : "friendly"}`}
            className={`game-card relative min-w-[260px] shrink-0 overflow-hidden p-3.5 transition-transform active:scale-[0.98] ${
              isRanked ? "border-rating/50" : ""
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-black text-text">
                <span className="text-primary">
                  <ClassicEmblem className="h-5 w-5" />
                </span>
                کلاسیک
              </span>
              <span
                className={`angled-tag inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-black ${
                  isRanked
                    ? "border border-rating/40 bg-rating/25 text-rating"
                    : "border border-border bg-elevated text-secondary"
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  {isRanked ? <RankedIcon /> : <FriendlyIcon />}
                  {isRanked ? "رتبه‌ای" : "دوستانه"}
                </span>
              </span>
            </div>

            <div className="mb-3 flex items-center justify-between rounded-xl border border-border/70 bg-bg/70 p-2.5">
              <div className="flex-1 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border-2 border-primary bg-gradient-to-b from-primary/25 to-primary/5 text-sm font-black text-primary">
                  {demoPlayer.displayName.charAt(0)}
                </div>
                <div className="mt-1 text-xs font-black text-text">شما</div>
              </div>
              <div className="px-2">
                <div className="flex h-8 w-8 rotate-3 items-center justify-center rounded-lg bg-gradient-to-br from-fan to-danger text-xs font-black text-bg shadow-[0_0_12px_rgba(235,166,90,0.45)]">
                  VS
                </div>
              </div>
              <div className="flex-1 text-center">
                <div
                  className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full border-2 bg-elevated text-sm font-black ${
                    isRanked
                      ? "border-rating/60 text-rating"
                      : "border-coin/60 text-coin"
                  }`}
                >
                  {initial}
                </div>
                <div className="mx-auto mt-1 max-w-[80px] truncate text-xs font-bold text-secondary">
                  {d.opponent}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="rounded-lg border border-fan/30 bg-fan/10 px-2.5 py-1.5 text-sm font-bold text-fan">
                {d.timeLeft}
              </span>
              <span className="game-btn-blue inline-flex h-11 min-w-[7.5rem] items-center justify-center px-3.5 text-sm">
                وارد زمین شو
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function DuelsSection({ yourTurn }: { yourTurn: typeof homeTurns }) {
  const hasTurns = yourTurn.length > 0;

  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rating/40 bg-rating/20 text-rating">
            <SwordsIcon />
          </span>
          <span className="text-sm font-black text-text">نوبت تو در دوئل‌ها</span>
          {hasTurns ? (
            <span className="home-badge-pulse rounded-full bg-danger px-2.5 py-1 text-xs font-black text-bg shadow-[0_0_10px_rgba(237,139,145,0.5)]">
              {yourTurn.length.toLocaleString("fa-IR")}
            </span>
          ) : null}
        </div>
        <Link
          href="/prototype/play"
          className="inline-flex min-h-11 items-center px-1 text-sm font-extrabold text-primary"
        >
          مرکز دوئل ←
        </Link>
      </div>

      <DuelCapacitySlots />

      {hasTurns ? (
        <DuelCards yourTurn={yourTurn} />
      ) : (
        <div className="game-card flex flex-col items-start gap-3 p-4">
          <div>
            <div className="text-sm font-black text-text">الان دوئل بازی‌نشده‌ای نداری</div>
            <p className="mt-1 text-sm font-bold text-secondary">
              یک رتبه‌ای یا دوستانه بساز و نوبت بعدی همین‌جا می‌آید.
            </p>
          </div>
          <div className="flex w-full gap-2">
            <Link href="/prototype/play" className="game-btn-blue inline-flex h-11 flex-1 items-center justify-center text-sm">
              دوئل رتبه‌ای
            </Link>
            <Link href="/prototype/play" className="game-btn-dark inline-flex h-11 flex-1 items-center justify-center text-sm">
              دوستانه
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

function VipDailyCard() {
  const [remaining, setRemaining] = useState(VIP_RESET_MS);

  useEffect(() => {
    const started = Date.now();
    const tick = () => {
      const elapsed = Date.now() - started;
      const next = VIP_RESET_MS - (elapsed % VIP_RESET_MS);
      setRemaining(next);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const urgent = remaining < 3600_000;
  const clock = formatCountdown(remaining);

  return (
    <section className="vip-ticket-card relative overflow-hidden p-4">
      <div className="pointer-events-none absolute -right-4 -top-6 h-28 w-28 rounded-full bg-coin/20 blur-2xl" />
      <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
        <div className="angled-tag rounded-md border border-coin/50 bg-coin/20 px-2.5 py-1">
          <span className="text-xs font-black text-coin">چالش امروز</span>
        </div>
        <div
          className={`rounded-lg border px-2.5 py-1.5 text-sm font-black tabular-nums ${
            urgent
              ? "border-danger/50 bg-danger/15 text-danger animate-timer-urgent"
              : "border-coin/40 bg-bg/80 text-coin"
          }`}
          dir="ltr"
        >
          {clock}
        </div>
      </div>
      <div className="relative z-10 mb-1 text-sm font-black text-text">
        جام ویژه: اسطوره‌های جام جهانی
      </div>
      <div className="relative z-10 mb-3.5 text-sm font-bold text-secondary">
        ۱ تلاش رسمی رایگان · لیدربورد مستقل
      </div>
      <GoldButton href="/prototype/arena?mode=daily" className="relative z-10">
        ورود به چالش امروز
        <span aria-hidden>←</span>
      </GoldButton>
    </section>
  );
}

function MissionCard() {
  const claimable = dailyMissions.find((m) => m.done && !m.claimed);
  const near = dailyMissions.find((m) => !m.done) ?? dailyMissions[0];
  const focus = claimable ?? near;
  const isClaim = Boolean(claimable);
  const pct = Math.min(100, Math.round((focus.progress / focus.target) * 100));
  const left = Math.max(0, focus.target - focus.progress);

  return (
    <Link
      href="/prototype/missions"
      className={`game-card block p-4 transition-transform active:scale-[0.99] ${
        isClaim ? "border-coin/45 shadow-[0_0_18px_rgba(232,196,95,0.18)]" : ""
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-black text-secondary">
          <span className={isClaim ? "text-coin" : "text-primary"}>{isClaim ? "★" : "🎯"}</span>
          {isClaim ? "جایزه آماده" : "مأموریت فعال"}
        </div>
        <span className="rounded-lg bg-elevated px-2.5 py-1 text-sm font-black text-text">
          {isClaim
            ? "تکمیل شد"
            : `${focus.progress.toLocaleString("fa-IR")} از ${focus.target.toLocaleString("fa-IR")}`}
        </span>
      </div>
      <div className="mb-2.5 text-sm font-black text-text">{focus.title}</div>
      {!isClaim && left > 0 ? (
        <p className="mb-2 text-sm font-bold text-primary">
          {left.toLocaleString("fa-IR")} بازی تا جایزه
        </p>
      ) : null}
      <div className="mb-3 h-2.5 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
        <div
          className={`h-full rounded-full shadow-[0_0_10px_rgba(105,221,160,0.5)] ${
            isClaim
              ? "bg-gradient-to-l from-coin to-[#C9A43A]"
              : "bg-gradient-to-l from-primary to-[#3CB878]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-black">
          <span className="rounded-md bg-xp/15 px-2 py-1 text-xp">
            +{focus.xp.toLocaleString("fa-IR")} XP
          </span>
          <span className="rounded-md bg-coin/15 px-2 py-1 text-coin">
            +{focus.coin.toLocaleString("fa-IR")} سکه
          </span>
        </div>
        <span className={`inline-flex min-h-11 items-center text-sm font-bold ${isClaim ? "text-coin" : "text-primary"}`}>
          {isClaim ? "ثبت جایزه ←" : "همه مأموریت‌ها ←"}
        </span>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const yourTurn = useMemo(() => homeTurns.filter((d) => d.status === "yourTurn"), []);
  const hasDuels = yourTurn.length > 0;

  return (
    <div className="space-y-5">
      {/* P0: open duels first; otherwise Classic hero owns the fold */}
      {hasDuels ? (
        <>
          <DuelsSection yourTurn={yourTurn} />
          <HeroMatchday invitePulse={false} />
        </>
      ) : (
        <>
          <HeroMatchday invitePulse />
          <DuelsSection yourTurn={yourTurn} />
        </>
      )}

      <VipDailyCard />
      <MissionCard />
    </div>
  );
}
