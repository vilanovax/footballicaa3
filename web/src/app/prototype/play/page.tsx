"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FutureBadge } from "@/components/prototype/ui";
import { demoPlayer, homeTurns, laterModes } from "@/lib/prototype-data";

/**
 * Play hub — game-ui-design:
 * - One primary path (Classic Solo) earns the hero
 * - Urgent duels surface first when it's your turn
 * - Glance → choose mode → act
 * - Touch targets ≥ 48px; status with icon + label (not color alone)
 * - Locked Vision modes stay quiet
 */

function PlayIcon() {
  return (
    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5.14v13.72L19 12 8 5.14z" />
    </svg>
  );
}

function ClassicEmblem({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <polygon points="12,7 15.8,9.8 14.3,14.2 9.7,14.2 8.2,9.8" fill="currentColor" />
    </svg>
  );
}

function SwordsIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
      <path d="M13 19l6-6" />
      <path d="M9.5 17.5L21 6V3h-3L6.5 14.5" />
      <path d="M11 19l-6-6" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M8 4h8v3a4 4 0 01-8 0V4z" />
      <path d="M6 5H4a3 3 0 003 3M18 5h2a3 3 0 01-3 3" />
      <path d="M12 11v3M9 20h6M10 17h4v3h-4z" />
    </svg>
  );
}

function HandshakeIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M8 13l3 3 7-7" />
      <path d="M3 12l4-4 3 2 2-2 4 3" />
      <path d="M14 7l2-2 3 3-2 2" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

const laterIcons: Record<string, string> = {
  speed: "⚡",
  penalty: "🥅",
  survival: "❤️",
  streak: "🔥",
  marathon: "⏱️",
};

export default function PlayPage() {
  const yourTurns = useMemo(() => homeTurns.filter((d) => d.status === "yourTurn"), []);
  const waitingTurns = useMemo(() => homeTurns.filter((d) => d.status === "waiting"), []);
  const freeSlots = Math.max(0, demoPlayer.maxDuels - demoPlayer.activeDuels);

  const [tab, setTab] = useState<"solo" | "duel">(yourTurns.length > 0 ? "duel" : "solo");
  const [duelSub, setDuelSub] = useState<"yourTurn" | "waiting" | "completed">(
    yourTurns.length > 0 ? "yourTurn" : "waiting",
  );

  const duelList =
    duelSub === "yourTurn" ? yourTurns : duelSub === "waiting" ? waitingTurns : [];

  return (
    <div className="space-y-4 pb-2">
      {/* Glance — what needs me now */}
      <section
        aria-label="وضعیت زمین"
        className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-bg/55 px-3.5 py-3"
      >
        <div className="min-w-0">
          <p className="text-base font-black text-text">مرکز بازی</p>
          <p className="mt-0.5 text-sm font-bold text-secondary">
            ظرفیت{" "}
            <span className="tabular-nums text-text">
              {demoPlayer.activeDuels.toLocaleString("fa-IR")}/
              {demoPlayer.maxDuels.toLocaleString("fa-IR")}
            </span>
            {freeSlots > 0 ? (
              <span className="text-primary">
                {" "}
                · {freeSlots.toLocaleString("fa-IR")} جای خالی
              </span>
            ) : (
              <span className="text-fan"> · پر</span>
            )}
          </p>
        </div>

        {yourTurns.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setTab("duel");
              setDuelSub("yourTurn");
            }}
            className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-2xl border border-danger/45 bg-danger/15 px-3.5 text-sm font-black text-danger"
          >
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-danger text-xs font-black text-bg">
              {yourTurns.length.toLocaleString("fa-IR")}
            </span>
            نوبت تو
          </button>
        ) : (
          <span className="inline-flex min-h-12 items-center rounded-2xl border border-primary/30 bg-primary/10 px-3.5 text-sm font-bold text-primary">
            آماده
          </span>
        )}
      </section>

      {/* Mode picker — large touch, redundant encoding */}
      <div
        className="game-card grid grid-cols-2 gap-1.5 p-1.5"
        role="tablist"
        aria-label="نوع بازی"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "solo"}
          onClick={() => setTab("solo")}
          className={`inline-flex min-h-14 flex-col items-center justify-center rounded-xl text-sm font-black transition-all ${
            tab === "solo"
              ? "bg-gradient-to-b from-[#7EF0B5] to-[#4CC588] text-bg shadow-[0_3px_0_#26784E]"
              : "text-secondary"
          }`}
        >
          <span>سولو</span>
          <span className={`mt-0.5 text-[11px] font-bold ${tab === "solo" ? "opacity-80" : ""}`}>
            رکورد شخصی
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "duel"}
          onClick={() => setTab("duel")}
          className={`relative inline-flex min-h-14 flex-col items-center justify-center rounded-xl text-sm font-black transition-all ${
            tab === "duel"
              ? "bg-gradient-to-b from-[#A9C9F5] to-[#6D9EE0] text-[#0D1726] shadow-[0_3px_0_#3E6AA6]"
              : "text-secondary"
          }`}
        >
          {yourTurns.length > 0 ? (
            <span className="absolute top-1.5 left-2 rounded-full bg-danger px-1.5 py-0.5 text-[11px] font-black text-bg">
              {yourTurns.length.toLocaleString("fa-IR")}
            </span>
          ) : null}
          <span>دوئل</span>
          <span className={`mt-0.5 text-[11px] font-bold ${tab === "duel" ? "opacity-80" : ""}`}>
            نوبتی ۱v۱
          </span>
        </button>
      </div>

      {tab === "solo" ? (
        <>
          {/* Primary action — Classic Solo */}
          <section
            className="hero-matchday-card relative overflow-hidden p-5"
            aria-labelledby="solo-heading"
          >
            <div className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-primary/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-8 -right-6 h-32 w-32 rounded-full bg-rating/15 blur-3xl" />

            <div className="relative z-10">
              <div className="mb-4 flex items-center gap-3.5">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border-2 border-primary/55 bg-gradient-to-b from-[#2A425D] to-[#132030] text-primary shadow-[0_0_22px_rgba(105,221,160,0.28)]">
                  <ClassicEmblem className="h-9 w-9" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-primary">کوییز رسمی</p>
                  <h1 id="solo-heading" className="text-2xl font-black text-text">
                    Classic سولو
                  </h1>
                </div>
              </div>

              <p className="text-sm font-bold leading-relaxed text-secondary">
                ۱۰ سؤال، ۱۵ ثانیه. رکوردت{" "}
                <strong className="tabular-nums text-coin">
                  {demoPlayer.classicRecord.toLocaleString("fa-IR")}
                </strong>{" "}
                است.
              </p>

              <dl className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { label: "سؤال", value: "۱۰" },
                  { label: "زمان", value: "۱۵ث" },
                  {
                    label: "برد",
                    value: demoPlayer.wins.toLocaleString("fa-IR"),
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-border/60 bg-bg/55 px-2 py-2.5 text-center"
                  >
                    <dt className="text-sm font-bold text-secondary">{stat.label}</dt>
                    <dd className="mt-0.5 text-base font-black tabular-nums text-text">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <Link
                href="/prototype/arena?mode=solo"
                className="game-btn-emerald mt-5 inline-flex min-h-14 w-full items-center justify-center gap-2.5 text-base"
              >
                <PlayIcon />
                شروع سولو
              </Link>
            </div>
          </section>

          {/* Locked modes — quiet, no competition with CTA */}
          <section aria-labelledby="locked-modes">
            <div className="mb-2.5 flex items-center gap-2 px-0.5">
              <h2 id="locked-modes" className="text-base font-black text-secondary">
                مودهای بعدی
              </h2>
              <FutureBadge />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {laterModes.map((mode) => (
                <div
                  key={mode.id}
                  className="rounded-2xl border border-dashed border-border/60 bg-surface/30 p-3.5 opacity-65"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-lg" aria-hidden>
                      {laterIcons[mode.id] ?? "🔒"}
                    </span>
                    <span className="text-sm font-black text-secondary/70">قفل</span>
                  </div>
                  <div className="text-sm font-black text-secondary">{mode.title}</div>
                  <div className="mt-0.5 text-sm font-bold text-secondary/80">{mode.subtitle}</div>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          {/* New duel gates */}
          <section aria-label="شروع دوئل جدید" className="grid grid-cols-2 gap-2.5">
            <Link
              href="/prototype/arena?mode=ranked"
              className="game-card flex min-h-[148px] flex-col justify-between border-rating/45 p-4 transition-transform active:scale-[0.99]"
            >
              <div>
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-rating/50 bg-rating/15 text-rating">
                  <TrophyIcon />
                </div>
                <div className="text-base font-black text-text">رنکد</div>
                <p className="mt-1 text-sm font-bold text-secondary">Elo · بدون بات</p>
              </div>
              <span className="mt-3 inline-flex min-h-9 items-center rounded-xl bg-rating/15 px-2.5 text-sm font-black tabular-nums text-rating">
                {demoPlayer.rating.toLocaleString("fa-IR")}
              </span>
            </Link>

            <Link
              href="/prototype/arena?mode=friendly"
              className="game-card flex min-h-[148px] flex-col justify-between border-primary/40 p-4 transition-transform active:scale-[0.99]"
            >
              <div>
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/45 bg-primary/15 text-primary">
                  <HandshakeIcon />
                </div>
                <div className="text-base font-black text-text">دوستانه</div>
                <p className="mt-1 text-sm font-bold text-secondary">بدون تغییر Elo</p>
              </div>
              <span className="mt-3 inline-flex min-h-9 items-center rounded-xl bg-primary/15 px-2.5 text-sm font-black text-primary">
                تمرین / دوست
              </span>
            </Link>
          </section>

          {/* Active duels */}
          <section aria-labelledby="active-duels-title">
            <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-rating/40 bg-rating/20 text-rating">
                  <SwordsIcon />
                </span>
                <div>
                  <h2 id="active-duels-title" className="text-base font-black text-text">
                    دوئل‌های فعال
                  </h2>
                  <p className="text-sm font-bold text-secondary">
                    {demoPlayer.activeDuels.toLocaleString("fa-IR")} از{" "}
                    {demoPlayer.maxDuels.toLocaleString("fa-IR")} ظرفیت
                  </p>
                </div>
              </div>
            </div>

            <div
              className="mb-3 grid grid-cols-3 gap-1 rounded-2xl border border-border/70 bg-surface/70 p-1.5"
              role="tablist"
              aria-label="فیلتر دوئل"
            >
              {(
                [
                  ["yourTurn", "نوبت تو", yourTurns.length],
                  ["waiting", "انتظار", waitingTurns.length],
                  ["completed", "تمام", null],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={duelSub === key}
                  onClick={() => setDuelSub(key)}
                  className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl text-sm font-black ${
                    duelSub === key ? "bg-primary text-bg" : "text-secondary"
                  }`}
                >
                  {label}
                  {typeof count === "number" && count > 0 ? (
                    <span
                      className={`rounded-md px-1.5 text-[11px] ${
                        duelSub === key ? "bg-bg/20" : "bg-elevated"
                      }`}
                    >
                      {count.toLocaleString("fa-IR")}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            {duelSub === "completed" ? (
              <div className="game-card border-primary/35 p-4">
                <p className="text-sm font-bold text-primary">آخرین نتیجه</p>
                <p className="mt-1 text-base font-black text-text">برد ۸۰۰–۶۰۰ مقابل مهرداد</p>
                <p className="mt-1 text-sm font-black text-rating">Rating +۱۶</p>
                <Link
                  href="/prototype/result"
                  className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-black text-primary"
                >
                  جزئیات نتیجه
                  <ChevronIcon />
                </Link>
              </div>
            ) : duelList.length === 0 ? (
              <div className="game-card flex flex-col items-center gap-3 p-5 text-center">
                <p className="text-base font-black text-text">
                  {duelSub === "yourTurn" ? "نوبتی نداری" : "در انتظار کسی نیستی"}
                </p>
                <p className="text-sm font-bold text-secondary">
                  یک دوئل رنکد یا دوستانه شروع کن.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {duelList.map((d) => {
                  const ranked = d.type === "Ranked";
                  const isYours = d.status === "yourTurn";
                  return (
                    <li key={d.id}>
                      <div
                        className={`game-card p-3.5 ${ranked ? "border-rating/45" : ""}`}
                      >
                        <div className="mb-3 flex items-center gap-3">
                          <div className="relative shrink-0">
                            <div
                              className={`flex h-14 w-14 items-center justify-center rounded-2xl border-2 bg-elevated text-xl ${
                                ranked ? "border-rating/70" : "border-coin/60"
                              }`}
                              aria-hidden
                            >
                              {ranked ? "❓" : "👤"}
                            </div>
                            <span className="absolute -bottom-1 -right-1 rounded-md border border-border bg-bg px-1.5 py-0.5 text-[11px] font-black text-secondary">
                              VS
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-base font-black text-text">
                                {d.opponent}
                              </span>
                              <span
                                className={`rounded-lg px-2 py-0.5 text-sm font-black ${
                                  ranked
                                    ? "border border-rating/40 bg-rating/20 text-rating"
                                    : "bg-elevated text-secondary"
                                }`}
                              >
                                {ranked ? "رتبه‌ای" : "دوستانه"}
                              </span>
                            </div>
                            <p className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-fan">
                              <ClockIcon />
                              <span>{d.timeLeft}</span>
                            </p>
                          </div>
                        </div>

                        {isYours ? (
                          <Link
                            href={`/prototype/arena?mode=${ranked ? "ranked" : "friendly"}`}
                            className="game-btn-blue inline-flex min-h-12 w-full items-center justify-center gap-2 text-sm"
                          >
                            <PlayIcon />
                            پاسخ بده
                          </Link>
                        ) : (
                          <Link
                            href="/prototype/waiting"
                            className="game-btn-dark inline-flex min-h-12 w-full items-center justify-center text-sm"
                          >
                            وضعیت انتظار
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <p className="rounded-2xl border border-dashed border-border/60 bg-bg/40 px-3.5 py-3 text-sm font-bold text-secondary">
            مهلت نفر دوم ۲۴ ساعت · ظرفیت پایه ۳ · رنکد بدون بات
          </p>
        </>
      )}
    </div>
  );
}
