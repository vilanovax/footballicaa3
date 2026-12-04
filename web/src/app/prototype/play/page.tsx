"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FutureBadge } from "@/components/prototype/ui";
import { demoPlayer, homeTurns, laterModes } from "@/lib/prototype-data";

/**
 * Play hub — obligation first when it's your turn,
 * one clear solo path, quiet Vision locks.
 */

function PlayIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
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

function TrophyIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M8 4h8v3a4 4 0 01-8 0V4z" />
      <path d="M6 5H4a3 3 0 003 3M18 5h2a3 3 0 01-3 3" />
      <path d="M12 11v3M9 20h6M10 17h4v3h-4z" />
    </svg>
  );
}

function HandshakeIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M8 13l3 3 7-7" />
      <path d="M3 12l4-4 3 2 2-2 4 3" />
      <path d="M14 7l2-2 3 3-2 2" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

export default function PlayPage() {
  const yourTurns = useMemo(
    () =>
      homeTurns
        .filter((d) => d.status === "yourTurn")
        .slice()
        .sort((a, b) => a.hoursLeft - b.hoursLeft),
    [],
  );
  const waitingTurns = useMemo(() => homeTurns.filter((d) => d.status === "waiting"), []);
  const freeSlots = Math.max(0, demoPlayer.maxDuels - demoPlayer.activeDuels);
  const hasObligation = yourTurns.length > 0;

  const [tab, setTab] = useState<"solo" | "duel">(hasObligation ? "duel" : "solo");
  const [duelSub, setDuelSub] = useState<"yourTurn" | "waiting" | "completed">(
    hasObligation ? "yourTurn" : "waiting",
  );
  const [showLocked, setShowLocked] = useState(false);

  const duelList =
    duelSub === "yourTurn" ? yourTurns : duelSub === "waiting" ? waitingTurns : [];

  return (
    <div className="space-y-3.5 pb-2">
      {/* Glance */}
      <section
        aria-label="وضعیت زمین"
        className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-bg/55 px-3.5 py-2.5"
      >
        <div className="min-w-0">
          <p className="text-sm font-black text-text">مرکز بازی</p>
          <p className="mt-0.5 text-xs font-bold text-secondary">
            ظرفیت{" "}
            <span className="tabular-nums text-text">
              {demoPlayer.activeDuels.toLocaleString("fa-IR")}/
              {demoPlayer.maxDuels.toLocaleString("fa-IR")}
            </span>
            {freeSlots > 0 ? (
              <span className="text-primary">
                {" "}
                · {freeSlots.toLocaleString("fa-IR")} جا
              </span>
            ) : (
              <span className="text-fan"> · پر</span>
            )}
          </p>
        </div>

        {hasObligation ? (
          <button
            type="button"
            onClick={() => {
              setTab("duel");
              setDuelSub("yourTurn");
            }}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-danger/45 bg-danger/15 px-3 text-sm font-black text-danger"
          >
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger text-[11px] font-black text-bg">
              {yourTurns.length.toLocaleString("fa-IR")}
            </span>
            نوبت تو
          </button>
        ) : (
          <span className="inline-flex min-h-11 items-center rounded-xl border border-primary/30 bg-primary/10 px-3 text-sm font-bold text-primary">
            آماده
          </span>
        )}
      </section>

      {/* Mode tabs */}
      <div
        className="game-card grid grid-cols-2 gap-1 p-1"
        role="tablist"
        aria-label="نوع بازی"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "solo"}
          onClick={() => setTab("solo")}
          className={`inline-flex min-h-12 flex-col items-center justify-center rounded-xl text-sm font-black transition-all ${
            tab === "solo"
              ? "bg-gradient-to-b from-[#7EF0B5] to-[#4CC588] text-bg shadow-[0_3px_0_#26784E]"
              : "text-secondary"
          }`}
        >
          <span>سولو</span>
          <span className={`text-[10px] font-bold ${tab === "solo" ? "opacity-80" : ""}`}>
            رکورد
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "duel"}
          onClick={() => setTab("duel")}
          className={`relative inline-flex min-h-12 flex-col items-center justify-center rounded-xl text-sm font-black transition-all ${
            tab === "duel"
              ? "bg-gradient-to-b from-[#A9C9F5] to-[#6D9EE0] text-[#0D1726] shadow-[0_3px_0_#3E6AA6]"
              : "text-secondary"
          }`}
        >
          {hasObligation ? (
            <span className="absolute top-1 left-2 rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-black text-bg">
              {yourTurns.length.toLocaleString("fa-IR")}
            </span>
          ) : null}
          <span>دوئل</span>
          <span className={`text-[10px] font-bold ${tab === "duel" ? "opacity-80" : ""}`}>
            ۱v۱
          </span>
        </button>
      </div>

      {tab === "solo" ? (
        <>
          <section
            className="hero-matchday-card relative overflow-hidden p-4"
            aria-labelledby="solo-heading"
          >
            <div className="pointer-events-none absolute -left-10 -top-10 h-36 w-36 rounded-full bg-primary/20 blur-3xl" />
            <div className="relative z-10">
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-primary/55 bg-gradient-to-b from-[#2A425D] to-[#132030] text-primary shadow-[0_0_18px_rgba(105,221,160,0.25)]">
                  <ClassicEmblem className="h-8 w-8" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-primary">کوییز رسمی</p>
                  <h1 id="solo-heading" className="text-xl font-black text-text">
                    Classic سولو
                  </h1>
                  <p className="mt-0.5 text-xs font-bold text-secondary">
                    ۱۰ سؤال · ۱۵ث · رکورد{" "}
                    <strong className="tabular-nums text-coin">
                      {demoPlayer.classicRecord.toLocaleString("fa-IR")}
                    </strong>
                  </p>
                </div>
              </div>

              <Link
                href="/prototype/arena?mode=solo"
                className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center gap-2 text-base"
              >
                <PlayIcon />
                شروع سولو
              </Link>
            </div>
          </section>

          <section aria-labelledby="locked-modes">
            <button
              type="button"
              onClick={() => setShowLocked((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl border border-dashed border-border/55 bg-bg/35 px-3 py-2.5"
            >
              <div className="flex items-center gap-2">
                <h2 id="locked-modes" className="text-sm font-black text-secondary">
                  مودهای بعدی
                </h2>
                <FutureBadge />
              </div>
              <span className="text-[11px] font-bold text-secondary">
                {showLocked ? "بستن" : `${laterModes.length.toLocaleString("fa-IR")} قفل · باز`}
              </span>
            </button>
            {showLocked ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {laterModes.map((mode) => (
                  <div
                    key={mode.id}
                    className="rounded-xl border border-dashed border-border/55 bg-surface/25 px-3 py-2.5 opacity-60"
                  >
                    <div className="text-xs font-black text-secondary">{mode.title}</div>
                    <div className="mt-0.5 text-[11px] font-bold text-secondary/80">
                      {mode.subtitle}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        </>
      ) : (
        <>
          {/* Obligation first when you have turns */}
          {hasObligation && duelSub === "yourTurn" ? (
            <section aria-labelledby="obligation-title" className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 id="obligation-title" className="text-sm font-black text-text">
                  نوبت تو — فوری‌تر اول
                </h2>
                <span className="text-[11px] font-bold text-danger">
                  {yourTurns.length.toLocaleString("fa-IR")} دوئل
                </span>
              </div>
              <ul className="space-y-2">
                {yourTurns.map((d, i) => {
                  const ranked = d.type === "Ranked";
                  const urgent = d.hoursLeft <= 6;
                  return (
                    <li key={d.id}>
                      <div
                        className={`game-card p-3 ${
                          ranked ? "border-rating/40" : ""
                        } ${i === 0 ? "border-danger/35 shadow-[0_0_18px_rgba(237,139,145,0.12)]" : ""}`}
                      >
                        <div className="mb-2.5 flex items-center gap-2.5">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 bg-elevated text-lg ${
                              ranked ? "border-rating/60" : "border-coin/50"
                            }`}
                            aria-hidden
                          >
                            {ranked ? "❓" : "👤"}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-black text-text">
                                {d.opponent}
                              </span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                                  ranked
                                    ? "bg-rating/20 text-rating"
                                    : "bg-elevated text-secondary"
                                }`}
                              >
                                {ranked ? "رتبه‌ای" : "دوستانه"}
                              </span>
                              {urgent ? (
                                <span className="rounded-md bg-danger/20 px-1.5 py-0.5 text-[10px] font-black text-danger">
                                  فوری
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-1 flex items-center gap-1 text-xs font-bold text-fan">
                              <ClockIcon />
                              {d.timeLeft}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] font-bold text-secondary">
                              {d.matchStatus}
                            </p>
                          </div>
                        </div>
                        <Link
                          href={`/prototype/arena?mode=${ranked ? "ranked" : "friendly"}`}
                          className={`inline-flex min-h-11 w-full items-center justify-center gap-2 text-sm ${
                            i === 0 ? "game-btn-emerald" : "game-btn-blue"
                          }`}
                        >
                          <PlayIcon />
                          {i === 0 ? "ادامه · الان" : "ادامه"}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {/* New duel — slim when obligation exists */}
          <section aria-label="شروع دوئل جدید">
            <p className="mb-1.5 px-0.5 text-[11px] font-bold text-secondary">
              {hasObligation ? "یا دوئل جدید" : "شروع دوئل"}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/prototype/arena?mode=ranked"
                className={`game-card flex items-center gap-2.5 border-rating/40 p-3 transition-transform active:scale-[0.99] ${
                  hasObligation ? "min-h-0" : "min-h-[88px] flex-col items-stretch justify-between"
                }`}
              >
                {hasObligation ? (
                  <>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rating/15 text-rating">
                      <TrophyIcon />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-black text-text">رنکد</div>
                      <div className="text-[11px] font-bold tabular-nums text-rating">
                        {demoPlayer.rating.toLocaleString("fa-IR")}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rating/45 bg-rating/15 text-rating">
                      <TrophyIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-black text-text">رنکد</div>
                      <p className="text-[11px] font-bold text-secondary">Elo · بدون بات</p>
                    </div>
                    <span className="text-xs font-black tabular-nums text-rating">
                      {demoPlayer.rating.toLocaleString("fa-IR")}
                    </span>
                  </>
                )}
              </Link>
              <Link
                href="/prototype/arena?mode=friendly"
                className={`game-card flex items-center gap-2.5 border-primary/35 p-3 transition-transform active:scale-[0.99] ${
                  hasObligation ? "min-w-0" : "min-h-[88px] flex-col items-stretch justify-between"
                }`}
              >
                {hasObligation ? (
                  <>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                      <HandshakeIcon />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-black text-text">دوستانه</div>
                      <div className="text-[11px] font-bold text-primary">بدون Elo</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary">
                      <HandshakeIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-black text-text">دوستانه</div>
                      <p className="text-[11px] font-bold text-secondary">بدون تغییر Elo</p>
                    </div>
                    <span className="text-xs font-black text-primary">تمرین</span>
                  </>
                )}
              </Link>
            </div>
          </section>

          {/* Filters for waiting / completed (and yourTurn when not already shown as obligation) */}
          <section aria-labelledby="active-duels-title">
            <div
              className="mb-2 grid grid-cols-3 gap-1 rounded-xl border border-border/60 bg-surface/60 p-1"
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
                  className={`inline-flex min-h-10 items-center justify-center gap-1 rounded-lg text-xs font-black ${
                    duelSub === key ? "bg-primary text-bg" : "text-secondary"
                  }`}
                >
                  {label}
                  {typeof count === "number" && count > 0 ? (
                    <span
                      className={`rounded px-1 text-[10px] ${
                        duelSub === key ? "bg-bg/20" : "bg-elevated"
                      }`}
                    >
                      {count.toLocaleString("fa-IR")}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            {/* Skip duplicate list when obligation block already shows yourTurn */}
            {hasObligation && duelSub === "yourTurn" ? (
              <p className="rounded-xl border border-border/40 bg-bg/30 px-3 py-2 text-center text-[11px] font-bold text-secondary">
                لیست نوبت‌ها بالا · مهلت ۲۴س · رنکد بدون بات
              </p>
            ) : duelSub === "completed" ? (
              <div className="game-card border-primary/30 p-3.5">
                <p className="text-xs font-bold text-primary">آخرین نتیجه</p>
                <p className="mt-1 text-sm font-black text-text">برد ۸۰۰–۶۰۰ مقابل مهرداد</p>
                <p className="mt-0.5 text-xs font-black text-rating">Rating +۱۶</p>
                <Link
                  href="/prototype/result?mode=ranked&score=800&correct=8&total=10"
                  className="mt-2 inline-flex min-h-10 items-center gap-1 text-xs font-black text-primary"
                >
                  جزئیات نتیجه
                  <ChevronIcon />
                </Link>
              </div>
            ) : duelList.length === 0 ? (
              <div className="game-card p-4 text-center">
                <p className="text-sm font-black text-text">
                  {duelSub === "yourTurn" ? "نوبتی نداری" : "در انتظار کسی نیستی"}
                </p>
                <p className="mt-1 text-xs font-bold text-secondary">
                  یک دوئل رنکد یا دوستانه شروع کن.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {duelList.map((d) => {
                  const ranked = d.type === "Ranked";
                  return (
                    <li key={d.id}>
                      <div className={`game-card p-3 ${ranked ? "border-rating/40" : ""}`}>
                        <div className="mb-2.5 flex items-center gap-2.5">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 bg-elevated text-lg ${
                              ranked ? "border-rating/60" : "border-coin/50"
                            }`}
                            aria-hidden
                          >
                            {ranked ? "❓" : "👤"}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-black text-text">
                                {d.opponent}
                              </span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                                  ranked
                                    ? "bg-rating/20 text-rating"
                                    : "bg-elevated text-secondary"
                                }`}
                              >
                                {ranked ? "رتبه‌ای" : "دوستانه"}
                              </span>
                            </div>
                            <p className="mt-1 flex items-center gap-1 text-xs font-bold text-fan">
                              <ClockIcon />
                              {d.timeLeft}
                            </p>
                          </div>
                        </div>
                        <Link
                          href="/prototype/waiting"
                          className="game-btn-dark inline-flex min-h-11 w-full items-center justify-center text-sm"
                        >
                          وضعیت انتظار
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
