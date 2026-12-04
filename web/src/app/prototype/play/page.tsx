"use client";

import { useState } from "react";
import Link from "next/link";
import { FutureBadge } from "@/components/prototype/ui";
import { demoPlayer, homeTurns, laterModes } from "@/lib/prototype-data";

function ClassicEmblem({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <polygon points="12,7 15.8,9.8 14.3,14.2 9.7,14.2 8.2,9.8" fill="currentColor" />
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
  const [tab, setTab] = useState<"solo" | "duel">("solo");
  const [duelSub, setDuelSub] = useState<"yourTurn" | "waiting" | "completed">("yourTurn");
  const yourTurnCount = homeTurns.filter((d) => d.status === "yourTurn").length;

  return (
    <div className="space-y-4">
      {/* Arena gate */}
      <section className="hero-matchday-card relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -left-10 -top-8 h-36 w-36 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-8 bottom-0 h-28 w-28 rounded-full bg-rating/15 blur-3xl" />
        <div className="relative z-10">
          <div className="angled-tag mb-2 rounded-md border border-primary/50 bg-primary/20 px-2.5 py-0.5">
            <span className="text-[10px] font-black text-primary">ARENA · انتخاب میدان</span>
          </div>
          <h1 className="text-xl font-black text-text">وارد زمین شو</h1>
          <p className="mt-1 text-xs font-bold text-secondary">
            Ship فقط Classic · بقیه مودها قفل Vision
          </p>
        </div>

        <div className="relative z-10 mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab("solo")}
            className={`rounded-2xl border px-3 py-3 text-center transition-all active:scale-[0.98] ${
              tab === "solo"
                ? "border-primary/60 bg-gradient-to-b from-primary/25 to-primary/5 shadow-[0_0_24px_rgba(105,221,160,0.2)]"
                : "border-border/70 bg-bg/50"
            }`}
          >
            <div className="text-2xl">🎯</div>
            <div className={`mt-1 text-sm font-black ${tab === "solo" ? "text-primary" : "text-text"}`}>
              سولو
            </div>
            <div className="text-[10px] font-bold text-secondary">رکورد شخصی</div>
          </button>
          <button
            type="button"
            onClick={() => setTab("duel")}
            className={`relative rounded-2xl border px-3 py-3 text-center transition-all active:scale-[0.98] ${
              tab === "duel"
                ? "border-rating/60 bg-gradient-to-b from-rating/25 to-rating/5 shadow-[0_0_24px_rgba(145,183,237,0.2)]"
                : "border-border/70 bg-bg/50"
            }`}
          >
            {yourTurnCount > 0 ? (
              <span className="absolute -top-1.5 -left-1.5 rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-black text-bg shadow-[0_0_10px_rgba(237,139,145,0.5)]">
                {yourTurnCount.toLocaleString("fa-IR")}
              </span>
            ) : null}
            <div className="text-2xl">⚔️</div>
            <div className={`mt-1 text-sm font-black ${tab === "duel" ? "text-rating" : "text-text"}`}>
              دوئل
            </div>
            <div className="text-[10px] font-bold text-secondary">نوبتی ۱v۱</div>
          </button>
        </div>
      </section>

      {tab === "solo" ? (
        <>
          {/* Featured Classic pitch */}
          <section className="relative overflow-hidden rounded-[24px] border-2 border-primary/45 bg-gradient-to-b from-[#1E334A] to-[#121C2A] p-4 shadow-[0_12px_30px_rgba(0,0,0,0.4),0_0_28px_rgba(105,221,160,0.12)]">
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  "linear-gradient(#69DDA0 1px, transparent 1px), linear-gradient(90deg, #69DDA0 1px, transparent 1px)",
                backgroundSize: "22px 22px",
              }}
            />
            <div className="relative z-10 mb-3 flex items-center justify-between">
              <div className="angled-tag rounded-md border border-primary/50 bg-primary/20 px-2.5 py-0.5">
                <span className="text-[10px] font-black text-primary">PLAYABLE · Ship</span>
              </div>
              <span className="rounded-lg border border-coin/35 bg-coin/10 px-2 py-1 text-[11px] font-black text-coin">
                رکورد ۷۰۰
              </span>
            </div>

            <div className="relative z-10 mb-4 flex items-center gap-3.5">
              <div className="flex h-16 w-16 items-center justify-center rounded-3xl border-2 border-primary/55 bg-gradient-to-b from-[#2A425D] to-[#132030] text-primary shadow-[0_0_22px_rgba(105,221,160,0.3)]">
                <ClassicEmblem className="h-9 w-9" />
              </div>
              <div>
                <div className="text-xl font-black text-text">
                  Classic <span className="text-sm text-primary">(کلاسیک)</span>
                </div>
                <div className="mt-1 text-xs font-bold text-secondary">
                  ۱۰ سؤال · ۱۵ ثانیه · امتیاز رسمی
                </div>
                <div className="mt-1 text-[11px] font-bold text-xp">
                  Level {demoPlayer.level.toLocaleString("fa-IR")} آماده چالش
                </div>
              </div>
            </div>

            <Link
              href="/prototype/arena?mode=solo"
              className="game-btn-emerald relative z-10 flex w-full items-center justify-center gap-2 text-sm"
            >
              سوت شروع سولو
              <span aria-hidden>←</span>
            </Link>
          </section>

          <section>
            <div className="mb-2.5 flex items-center gap-2">
              <h2 className="text-sm font-black text-text">میدان‌های قفل‌شده</h2>
              <FutureBadge />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {laterModes.map((mode) => (
                <div
                  key={mode.id}
                  className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-b from-[#1A2738] to-[#121A26] p-3 opacity-70"
                >
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(255,255,255,0.04),transparent_45%)]" />
                  <div className="relative z-10 mb-2 flex items-center justify-between">
                    <span className="text-xl">{laterIcons[mode.id] ?? "🔒"}</span>
                    <FutureBadge />
                  </div>
                  <div className="relative z-10 text-sm font-black text-secondary">{mode.title}</div>
                  <div className="relative z-10 mt-0.5 text-[11px] font-bold text-secondary/80">
                    {mode.subtitle}
                  </div>
                  <div className="relative z-10 mt-2 text-[10px] font-black text-border">قفل Vision</div>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          {/* Duel gates */}
          <section className="grid grid-cols-2 gap-2.5">
            <Link
              href="/prototype/arena?mode=ranked"
              className="relative overflow-hidden rounded-[22px] border-2 border-rating/45 bg-gradient-to-b from-[#243B58] to-[#152234] p-3.5 active:scale-[0.98]"
            >
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-rating/50 bg-rating/15 text-xl text-rating shadow-[0_0_18px_rgba(145,183,237,0.25)]">
                🏆
              </div>
              <div className="text-base font-black text-text">رنکد</div>
              <div className="mt-1 text-[11px] font-bold text-secondary">Elo · بدون بات</div>
              <div className="mt-3 inline-flex rounded-lg bg-rating/15 px-2 py-1 text-[10px] font-black text-rating">
                Rating {demoPlayer.rating.toLocaleString("fa-IR")}
              </div>
            </Link>

            <Link
              href="/prototype/arena?mode=friendly"
              className="relative overflow-hidden rounded-[22px] border-2 border-primary/35 bg-gradient-to-b from-[#1F3A34] to-[#15241F] p-3.5 active:scale-[0.98]"
            >
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/45 bg-primary/15 text-xl text-primary shadow-[0_0_18px_rgba(105,221,160,0.25)]">
                🤝
              </div>
              <div className="text-base font-black text-text">دوستانه</div>
              <div className="mt-1 text-[11px] font-bold text-secondary">بات نامحسوس مجاز</div>
              <div className="mt-3 inline-flex rounded-lg bg-primary/15 px-2 py-1 text-[10px] font-black text-primary">
                بدون تغییر Elo
              </div>
            </Link>
          </section>

          <section>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-black text-text">دوئل‌های فعال</h2>
              <span className="text-[11px] font-bold text-secondary">
                {demoPlayer.activeDuels.toLocaleString("fa-IR")} /{" "}
                {demoPlayer.maxDuels.toLocaleString("fa-IR")} ظرفیت
              </span>
            </div>

            <div className="mb-3 grid grid-cols-3 gap-1 rounded-2xl border border-border/70 bg-surface/70 p-1">
              {(
                [
                  ["yourTurn", "نوبت تو"],
                  ["waiting", "انتظار"],
                  ["completed", "تمام"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDuelSub(key)}
                  className={`h-9 rounded-xl text-[11px] font-black ${
                    duelSub === key ? "bg-primary text-bg" : "text-secondary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {duelSub === "completed" ? (
              <div className="overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-l from-primary/15 to-surface p-4">
                <div className="mb-1 text-[10px] font-black text-primary">آخرین نتیجه</div>
                <div className="text-sm font-black text-text">برد ۸۰۰–۶۰۰ مقابل مهرداد</div>
                <div className="mt-1 text-xs font-bold text-rating">Rating +۱۶</div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {homeTurns
                  .filter((d) =>
                    duelSub === "yourTurn" ? d.status === "yourTurn" : d.status === "waiting",
                  )
                  .map((d) => {
                    const ranked = d.type === "Ranked";
                    return (
                      <div
                        key={d.id}
                        className={`rounded-2xl border p-3.5 ${
                          ranked ? "border-rating/40 bg-rating/5" : "border-border/70 bg-surface/80"
                        }`}
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs font-black text-text">Classic · {d.type}</span>
                          <span className="rounded-lg border border-fan/30 bg-fan/10 px-2 py-0.5 text-[10px] font-bold text-fan">
                            ⏳ {d.timeLeft}
                          </span>
                        </div>
                        <div className="mb-3 flex items-center justify-between rounded-xl border border-border/60 bg-bg/70 p-2.5">
                          <div className="flex-1 text-center">
                            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border-2 border-primary bg-elevated">
                              ⚽
                            </div>
                            <div className="mt-1 text-[10px] font-black">شما</div>
                          </div>
                          <div className="flex h-8 w-8 rotate-3 items-center justify-center rounded-lg bg-gradient-to-br from-fan to-danger text-[10px] font-black text-bg">
                            VS
                          </div>
                          <div className="flex-1 text-center">
                            <div
                              className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full border-2 bg-elevated ${
                                ranked ? "border-rating/60" : "border-coin/60"
                              }`}
                            >
                              {ranked ? "❓" : "👤"}
                            </div>
                            <div className="mt-1 truncate text-[10px] font-bold text-secondary">
                              {d.opponent}
                            </div>
                          </div>
                        </div>
                        {d.status === "yourTurn" ? (
                          <Link
                            href={`/prototype/arena?mode=${ranked ? "ranked" : "friendly"}`}
                            className="game-btn-blue flex h-10 w-full items-center justify-center text-xs"
                          >
                            وارد زمین شو
                          </Link>
                        ) : (
                          <Link
                            href="/prototype/waiting"
                            className="game-btn-dark flex h-10 w-full items-center justify-center text-xs"
                          >
                            وضعیت انتظار
                          </Link>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </section>

          <div className="rounded-2xl border border-dashed border-border/70 bg-bg/40 px-3.5 py-3 text-[11px] font-bold text-secondary">
            مهلت نفر دوم ۲۴س · ظرفیت همزمان پایه ۳ · Ranked بدون بات
          </div>
        </>
      )}
    </div>
  );
}
