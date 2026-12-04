import Link from "next/link";
import {
  EmeraldButton,
  FutureBadge,
  GoldButton,
} from "@/components/prototype/ui";
import { dailyMissions, demoPlayer, homeTurns } from "@/lib/prototype-data";

function ClassicEmblem() {
  return (
    <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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

export default function HomePage() {
  const near = dailyMissions.find((m) => !m.done) ?? dailyMissions[0];
  const yourTurn = homeTurns.filter((d) => d.status === "yourTurn");
  const pct = Math.min(100, Math.round((near.progress / near.target) * 100));
  const slots = Array.from({ length: demoPlayer.maxDuels }, (_, i) => i < demoPlayer.activeDuels);

  return (
    <div className="space-y-5">
      {/* Hero Matchday */}
      <section className="hero-matchday-card relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-primary/15 blur-2xl" />
        <div className="pointer-events-none absolute -right-6 bottom-0 h-24 w-24 rounded-full bg-rating/10 blur-2xl" />

        <div className="relative z-10 mb-3 flex items-center justify-between">
          <div className="angled-tag rounded-md border border-primary/50 bg-primary/20 px-2.5 py-0.5">
            <span className="text-[10px] font-black tracking-wide text-primary">
              MATCHDAY · شروع سریع
            </span>
          </div>
          <span className="rounded-xl border border-border bg-bg/70 px-2.5 py-1 text-[11px] font-extrabold text-secondary">
            Classic
          </span>
        </div>

        <div className="relative z-10 mb-4 flex items-center gap-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-primary/50 bg-gradient-to-b from-[#2A425D] to-[#172638] text-primary shadow-[0_0_20px_rgba(105,221,160,0.22)]">
            <ClassicEmblem />
          </div>
          <div>
            <div className="text-lg font-black leading-tight text-text">
              Classic <span className="text-sm font-bold text-primary">(کلاسیک)</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-secondary">
              <span>۱۰ سؤال · ۱۵ ثانیه</span>
              <span className="text-border">•</span>
              <span>
                رکورد: <strong className="text-coin">۷۰۰</strong>
              </span>
            </div>
          </div>
        </div>

        <EmeraldButton href="/prototype/arena?mode=solo" className="relative z-10">
          شروع بازی
          <span aria-hidden>←</span>
        </EmeraldButton>
      </section>

      {/* Active duels */}
      <section>
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-rating/40 bg-rating/20 text-rating">
              <SwordsIcon />
            </span>
            <span className="text-sm font-black text-text">نوبت تو در دوئل‌ها</span>
            <span className="rounded-full bg-danger px-2 py-0.5 text-[10px] font-black text-bg shadow-[0_0_10px_rgba(237,139,145,0.5)]">
              {yourTurn.length.toLocaleString("fa-IR")}
            </span>
          </div>
          <Link href="/prototype/play" className="text-xs font-extrabold text-primary">
            مرکز دوئل ←
          </Link>
        </div>

        <div className="mb-3 flex items-center gap-2">
          <div className="flex gap-1">
            {slots.map((filled, i) => (
              <span
                key={i}
                className={`h-1.5 w-5 rounded-full ${filled ? "bg-primary shadow-[0_0_8px_rgba(105,221,160,0.55)]" : "bg-border/70"}`}
              />
            ))}
          </div>
          <span className="text-[11px] font-bold text-secondary">
            {demoPlayer.activeDuels.toLocaleString("fa-IR")} از{" "}
            {demoPlayer.maxDuels.toLocaleString("fa-IR")} ظرفیت همزمان
          </span>
        </div>

        <div className="-mx-0.5 flex gap-3 overflow-x-auto pb-1 no-scrollbar">
          {yourTurn.map((d) => {
            const isRanked = d.type === "Ranked";
            return (
              <div
                key={d.id}
                className={`game-card relative min-w-[255px] shrink-0 overflow-hidden p-3.5 ${
                  isRanked ? "border-rating/50" : ""
                }`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-black text-text">
                    <span className="text-primary">
                      <ClassicEmblem />
                    </span>
                    Classic
                  </span>
                  <span
                    className={`angled-tag rounded px-2 py-0.5 text-[10px] font-black ${
                      isRanked
                        ? "border border-rating/40 bg-rating/25 text-rating"
                        : "bg-elevated text-secondary"
                    }`}
                  >
                    <span>{d.type}</span>
                  </span>
                </div>

                <div className="mb-3 flex items-center justify-between rounded-xl border border-border/70 bg-bg/70 p-2.5">
                  <div className="flex-1 text-center">
                    <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border-2 border-primary bg-elevated text-sm">
                      ⚽
                    </div>
                    <div className="mt-1 text-[10px] font-black text-text">شما</div>
                  </div>
                  <div className="px-2">
                    <div className="flex h-8 w-8 rotate-3 items-center justify-center rounded-lg bg-gradient-to-br from-fan to-danger text-xs font-black text-bg shadow-[0_0_12px_rgba(235,166,90,0.45)]">
                      VS
                    </div>
                  </div>
                  <div className="flex-1 text-center">
                    <div
                      className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full border-2 bg-elevated text-sm ${
                        isRanked ? "border-rating/60" : "border-coin/60"
                      }`}
                    >
                      {isRanked ? "❓" : "👤"}
                    </div>
                    <div className="mx-auto mt-1 max-w-[75px] truncate text-[10px] font-bold text-secondary">
                      {d.opponent}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg border border-fan/30 bg-fan/10 px-2 py-1 text-[10px] font-bold text-fan">
                    ⏳ {d.timeLeft}
                  </span>
                  <Link
                    href={`/prototype/arena?mode=${isRanked ? "ranked" : "friendly"}`}
                    className="game-btn-blue h-9 px-3.5 text-xs"
                  >
                    وارد زمین شو
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily VIP */}
      <section className="vip-ticket-card relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -right-4 -top-6 h-28 w-28 rounded-full bg-coin/20 blur-2xl" />
        <div className="relative z-10 mb-2 flex items-center justify-between">
          <div className="angled-tag rounded-md border border-coin/50 bg-coin/20 px-2.5 py-0.5">
            <span className="text-[10px] font-black text-coin">VIP PASS · چالش امروز</span>
          </div>
          <div className="rounded-lg border border-coin/40 bg-bg/80 px-2.5 py-1 text-[11px] font-black tabular-nums text-coin">
            ۰۶:۴۲:۱۰
          </div>
        </div>
        <div className="relative z-10 mb-1 text-sm font-black text-text">
          جام ویژه: اسطوره‌های جام جهانی
        </div>
        <div className="relative z-10 mb-3.5 text-[11px] font-bold text-secondary">
          ۱ تلاش رسمی رایگان · لیدربورد مستقل
        </div>
        <GoldButton href="/prototype/arena?mode=daily" className="relative z-10">
          ورود به چالش امروز
          <span aria-hidden>←</span>
        </GoldButton>
      </section>

      {/* Near mission */}
      <Link
        href="/prototype/missions"
        className="game-card block p-4 transition-transform active:scale-[0.99]"
      >
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-black text-secondary">
            <span className="text-primary">🎯</span>
            مأموریت فعال
          </div>
          <span className="rounded-lg bg-elevated px-2 py-0.5 text-xs font-black text-text">
            {near.progress.toLocaleString("fa-IR")} از {near.target.toLocaleString("fa-IR")}
          </span>
        </div>
        <div className="mb-2.5 text-sm font-black text-text">{near.title}</div>
        <div className="mb-3 h-2.5 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
          <div
            className="h-full rounded-full bg-gradient-to-l from-primary to-[#3CB878] shadow-[0_0_10px_rgba(105,221,160,0.5)]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[11px] font-black">
            <span className="rounded-md bg-xp/15 px-2 py-0.5 text-xp">+۵۰ XP</span>
            <span className="rounded-md bg-coin/15 px-2 py-0.5 text-coin">+۱۵ سکه</span>
          </div>
          <span className="text-[11px] font-bold text-primary">همه مأموریت‌ها ←</span>
        </div>
      </Link>

      {/* Later teaser — quieter */}
      <section className="flex items-center justify-between rounded-2xl border border-dashed border-border/70 bg-surface/40 px-3.5 py-3 opacity-70">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-secondary">کلن و جنگ باشگاهی</span>
            <FutureBadge />
          </div>
          <p className="mt-0.5 text-[11px] font-bold text-secondary/80">خارج از Ship MVP</p>
        </div>
      </section>
    </div>
  );
}
