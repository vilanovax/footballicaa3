"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  DarkButton,
  EmeraldButton,
  GoldButton,
} from "@/components/prototype/ui";
import { demoPlayer } from "@/lib/prototype-data";

function useCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

function Stars({ filled }: { filled: number }) {
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`${filled} از ۳ ستاره`}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`text-xl leading-none ${
            i < filled
              ? "scale-110 text-coin drop-shadow-[0_0_10px_rgba(232,196,95,0.7)]"
              : "text-border opacity-40"
          }`}
        >
          ★
        </span>
      ))}
    </div>
  );
}

function ConfettiBurst() {
  const bits = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        id: i,
        left: 8 + ((i * 17) % 84),
        delay: (i % 6) * 0.07,
        dur: 1.1 + (i % 5) * 0.15,
        color: ["#69DDA0", "#E8C45F", "#91B7ED", "#C4ADF2", "#EBA65A"][i % 5],
        size: 4 + (i % 4),
      })),
    [],
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {bits.map((b) => (
        <span
          key={b.id}
          className="result-confetti absolute top-0 rounded-sm"
          style={{
            left: `${b.left}%`,
            width: b.size,
            height: b.size * 1.4,
            background: b.color,
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.dur}s`,
          }}
        />
      ))}
    </div>
  );
}

type Outcome = "win" | "loss" | "draw" | "solo" | "pending";

type DuelResultState = {
  ok?: boolean;
  match?: { status: string; kind: string; isBotMatch: boolean };
  score?: number;
  correctCount?: number;
  finished?: boolean;
  waitingForOpponent?: boolean;
  elo?: { before: number; delta: number; after: number } | null;
  players?: {
    isYou: boolean;
    isBot: boolean;
    score: number | null;
    displayName: string;
  }[];
};

/**
 * Result — outcome-first board: win/loss tone, one primary next action.
 */
export function ResultClient() {
  const params = useSearchParams();
  const mode = params.get("mode") ?? "solo";
  const matchId = params.get("matchId");
  const scoreParam = Number(params.get("score") ?? "800");
  const correctParam = Number(params.get("correct") ?? "8");
  const total = Number(params.get("total") ?? "10");
  const eloBeforeParam = params.get("eloBefore");
  const eloDeltaParam = params.get("eloDelta");
  const eloAfterParam = params.get("eloAfter");

  const [duel, setDuel] = useState<DuelResultState | null>(null);

  const ranked = mode === "ranked";
  const friendly = mode === "friendly";

  // Solo / content / vision matches are MatchKind.SOLO — /api/duel/[id] 404s them.
  // Query params already carry score/correct/total for those modes.
  useEffect(() => {
    if (!matchId || (!ranked && !friendly)) return;
    const id = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(`/api/duel/${matchId}`);
          if (!res.ok) return;
          const data = (await res.json()) as DuelResultState;
          if (data.ok) setDuel(data);
        } catch {
          /* keep query params */
        }
      })();
    }, 0);
    return () => window.clearTimeout(id);
  }, [matchId, ranked, friendly]);

  const daily = mode === "daily";
  const career = mode === "career";
  const higher = mode === "higher";
  const missing = mode === "missing";
  const kit = mode === "kit";
  const logo = mode === "logo";
  const silhouette = mode === "silhouette";
  const stadium = mode === "stadium";
  const speed = mode === "speed";
  const survival = mode === "survival";
  const streak = mode === "streak";
  const marathon = mode === "marathon";
  const penalty = mode === "penalty";
  const practice = mode === "practice";
  const contentMode = career || higher || missing || kit || logo || silhouette || stadium;
  const visionMode = speed || survival || streak || marathon || penalty || practice;
  const solo =
    mode === "solo" || contentMode || visionMode || (!ranked && !friendly && !daily);

  const score = typeof duel?.score === "number" ? duel.score : scoreParam;
  const correct =
    typeof duel?.correctCount === "number" ? duel.correctCount : correctParam;
  const duelCompleted = duel?.match?.status === "COMPLETED";
  const waitingFriendly = friendly && !duelCompleted && Boolean(duel?.waitingForOpponent);

  const opponent = duel?.players?.find((p) => !p.isYou);
  const myScore = score;
  const oppScore = opponent?.score;

  const duelOutcome: Outcome | null =
    (ranked || friendly) && duelCompleted && typeof oppScore === "number"
      ? myScore > oppScore
        ? "win"
        : myScore < oppScore
          ? "loss"
          : "draw"
      : waitingFriendly
        ? "pending"
        : null;

  const outcome: Outcome = duelOutcome ?? (solo || daily ? "solo" : "pending");

  const eloBefore = duel?.elo?.before ?? (eloBeforeParam ? Number(eloBeforeParam) : null);
  const eloDelta = duel?.elo?.delta ?? (eloDeltaParam ? Number(eloDeltaParam) : null);
  const eloAfter = duel?.elo?.after ?? (eloAfterParam ? Number(eloAfterParam) : null);

  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  const starFill = accuracy >= 80 ? 3 : accuracy >= 50 ? 2 : accuracy > 0 ? 1 : 0;
  const record = demoPlayer.classicRecord;
  const beatRecord = mode === "solo" && score > record;
  const nearMiss = mode === "solo" && !beatRecord && score >= record - 100;
  const delta = score - record;

  const celebrate = outcome === "win" || beatRecord || (outcome === "solo" && accuracy >= 70);

  const statusLabel =
    outcome === "win"
      ? ranked
        ? "برد رنکد"
        : "برد دوستانه"
      : outcome === "loss"
        ? ranked
          ? "باخت رنکد"
          : duel?.match?.isBotMatch
            ? "باخت به بات"
            : "باخت دوستانه"
        : outcome === "draw"
          ? "مساوی"
          : waitingFriendly
            ? "منتظر حریف"
            : career
              ? "مسیر تمام شد"
              : higher
                ? "بیشتر/کمتر تمام شد"
                : missing
                  ? "ترکیب تمام شد"
                  : kit
                    ? "کیت تمام شد"
                    : logo
                      ? "لوگو تمام شد"
                      : silhouette
                        ? "سایه تمام شد"
                        : stadium
                          ? "استادیوم تمام شد"
                          : speed
                            ? "سرعت تمام شد"
                            : survival
                              ? "بقا تمام شد"
                              : streak
                                ? "استریک تمام شد"
                                : marathon
                                  ? "ماراتن تمام شد"
                                  : penalty
                                    ? "پنالتی تمام شد"
                                    : practice
                                      ? "تمرین تمام شد"
                              : daily
                                ? "چالش امروز ثبت شد"
                                : beatRecord
                                  ? "رکورد جدید"
                                  : "سوت پایان";

  const modeChip = daily
    ? "DAILY"
    : ranked
      ? "RANKED"
      : friendly
        ? "FRIENDLY"
        : career
          ? "CAREER"
          : higher
            ? "H/L"
            : missing
              ? "XI"
              : kit
                ? "KIT"
                : logo
                  ? "LOGO"
                  : silhouette
                    ? "SHADOW"
                    : stadium
                      ? "STADIUM"
                      : speed
                        ? "SPEED"
                        : survival
                          ? "SURVIVAL"
                          : streak
                            ? "STREAK"
                            : marathon
                              ? "MARATHON"
                              : penalty
                                ? "PENALTY"
                                : practice
                                  ? "PRACTICE"
                          : "SOLO";

  const xpGain = practice
    ? 0
    : daily
      ? 80
      : ranked
        ? 65
        : visionMode
          ? 70
          : contentMode
            ? 55
            : friendly && duelCompleted
              ? 40
              : 50;
  const coinGain = practice
    ? 0
    : daily
      ? 12
      : ranked
        ? 12
        : visionMode
          ? 14
          : contentMode
            ? 10
            : friendly && duelCompleted
              ? 8
              : 7;
  const fanGain =
    ranked && eloDelta != null
      ? eloDelta > 0
        ? 30
        : eloDelta === 0
          ? 12
          : 5
      : ranked
        ? 30
        : daily
          ? 10
          : 0;
  const moneyGain = practice
    ? 0
    : daily
      ? 200
      : ranked
        ? 210
        : visionMode
          ? 180
          : contentMode
            ? 140
            : friendly && duelCompleted
              ? 100
              : 130;

  const shownScore = useCountUp(score, 780);
  const shownXp = useCountUp(xpGain, 650);
  const shownCoin = useCountUp(coinGain, 650);
  const shownMoney = useCountUp(moneyGain, 650);
  const shownFan = useCountUp(fanGain, 650);

  const recordPct = mode === "solo" ? Math.min(100, Math.round((score / Math.max(record, 1)) * 100)) : 0;

  const primaryHref =
    mode === "solo"
      ? "/prototype/solo"
      : career
        ? "/prototype/arena?mode=career"
        : higher
          ? "/prototype/arena?mode=higher"
          : missing
            ? "/prototype/arena?mode=missing"
            : kit
              ? "/prototype/arena?mode=kit"
              : logo
                ? "/prototype/arena?mode=logo"
                : silhouette
                  ? "/prototype/arena?mode=silhouette"
                  : stadium
                    ? "/prototype/arena?mode=stadium"
                    : speed
                      ? "/prototype/arena?mode=speed"
                      : survival
                        ? "/prototype/arena?mode=survival"
                        : streak
                          ? "/prototype/arena?mode=streak"
                          : marathon
                            ? "/prototype/arena?mode=marathon"
                            : penalty
                              ? "/prototype/arena?mode=penalty"
                              : practice
                                ? "/prototype/arena?mode=practice"
                        : daily
                          ? "/prototype/rankings2"
                          : "/prototype/play";

  const primaryLabel =
    daily
      ? "جدول امروز"
      : mode === "solo"
        ? nearMiss || beatRecord
          ? "دوباره برای رکورد"
          : "سولو دوباره"
        : career
          ? "مسیر دوباره"
          : higher
            ? "بیشتر/کمتر دوباره"
            : missing
              ? "ترکیب دوباره"
              : kit
                ? "کیت دوباره"
                : logo
                  ? "لوگو دوباره"
                  : silhouette
                    ? "سایه دوباره"
                    : stadium
                      ? "استادیوم دوباره"
                      : speed
                        ? "سرعت دوباره"
                        : survival
                          ? "بقا دوباره"
                          : streak
                            ? "استریک دوباره"
                            : marathon
                              ? "ماراتن دوباره"
                              : penalty
                                ? "پنالتی دوباره"
                                : practice
                                  ? "تمرین دوباره"
                          : "مرکز بازی";

  const toneClass =
    outcome === "win" || beatRecord
      ? "result-ft-win"
      : outcome === "loss"
        ? "result-ft-loss"
        : outcome === "draw"
          ? "result-ft-draw"
          : daily
            ? "result-ft-daily"
            : "result-ft-card";

  const scoreColor =
    outcome === "win" || beatRecord
      ? "text-primary"
      : outcome === "loss"
        ? "text-danger"
        : outcome === "draw"
          ? "text-rating"
          : daily
            ? "text-coin"
            : "text-primary";

  return (
    <div className="relative space-y-3 pb-2">
      <section
        className={`result-ft-card relative overflow-hidden p-5 text-center ${toneClass}`}
        aria-labelledby="result-score"
      >
        {celebrate ? <ConfettiBurst /> : null}
        <div className="pointer-events-none absolute -left-12 -top-10 h-40 w-40 rounded-full bg-current/10 blur-3xl opacity-40" />

        <div className="relative z-10">
          <div className="mb-3 flex items-center justify-center gap-2">
            <span className="angled-tag rounded-md border border-border/70 bg-bg/70 px-2.5 py-0.5">
              <span className="text-[10px] font-black tracking-wide text-secondary">FULL TIME</span>
            </span>
            <span
              className={`angled-tag rounded-md border px-2.5 py-0.5 ${
                outcome === "loss"
                  ? "border-danger/45 bg-danger/15"
                  : outcome === "win" || beatRecord
                    ? "border-primary/50 bg-primary/15"
                    : daily
                      ? "border-coin/50 bg-coin/15"
                      : "border-border/60 bg-bg/60"
              }`}
            >
              <span
                className={`text-[10px] font-black ${
                  outcome === "loss"
                    ? "text-danger"
                    : outcome === "win" || beatRecord
                      ? "text-primary"
                      : daily
                        ? "text-coin"
                        : "text-secondary"
                }`}
              >
                {modeChip}
              </span>
            </span>
          </div>

          {/* Outcome badge — not misleading celebration */}
          <div
            className={`mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border-2 text-2xl ${
              outcome === "win" || beatRecord
                ? "border-primary/50 bg-primary/15 shadow-[0_0_24px_rgba(105,221,160,0.35)]"
                : outcome === "loss"
                  ? "border-danger/45 bg-danger/15"
                  : outcome === "draw"
                    ? "border-rating/45 bg-rating/15"
                    : "border-border/50 bg-bg/50"
            }`}
            aria-hidden
          >
            {outcome === "win" || beatRecord
              ? "🏆"
              : outcome === "loss"
                ? "✕"
                : outcome === "draw"
                  ? "="
                  : ranked
                    ? "⚔"
                    : daily
                      ? "📅"
                      : "●"}
          </div>

          {(outcome === "win" || beatRecord || (outcome === "solo" && starFill >= 2)) && (
            <Stars filled={starFill} />
          )}

          <div
            id="result-score"
            className={`mt-2 font-[family-name:var(--font-display)] text-[56px] leading-none tracking-tight ${scoreColor} drop-shadow-[0_0_28px_rgba(105,221,160,0.25)]`}
          >
            {shownScore.toLocaleString("fa-IR")}
          </div>
          <p className="mt-2 text-sm font-black text-text">{statusLabel}</p>

          {mode === "solo" ? (
            <div className="mx-auto mt-3 max-w-[280px]">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
                <span
                  className={
                    beatRecord ? "text-coin" : nearMiss ? "text-fan" : "text-secondary"
                  }
                >
                  {beatRecord
                    ? "رکورد جدید!"
                    : nearMiss
                      ? `${Math.abs(delta).toLocaleString("fa-IR")} تا رکورد`
                      : "رکورد شخصی"}
                </span>
                <span className="tabular-nums text-text">{record.toLocaleString("fa-IR")}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full border border-border/60 bg-bg/80 p-0.5">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    beatRecord
                      ? "bg-gradient-to-l from-coin to-[#B8942E]"
                      : nearMiss
                        ? "bg-gradient-to-l from-fan to-[#C47A3A]"
                        : "bg-gradient-to-l from-primary to-[#3CB878]"
                  }`}
                  style={{ width: `${Math.min(100, recordPct)}%` }}
                />
              </div>
            </div>
          ) : null}

          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-border/55 bg-bg/60 px-3 py-3">
              <div className="text-[10px] font-bold text-secondary">صحیح</div>
              <div className="mt-1 text-lg font-black tabular-nums text-text">
                {correct.toLocaleString("fa-IR")}
                <span className="text-sm text-secondary">
                  {" "}
                  / {total.toLocaleString("fa-IR")}
                </span>
              </div>
            </div>
            <div className="rounded-2xl border border-border/55 bg-bg/60 px-3 py-3">
              <div className="text-[10px] font-bold text-secondary">دقت</div>
              <div className="mt-1 text-lg font-black tabular-nums text-text">
                {accuracy.toLocaleString("fa-IR")}٪
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Duel scoreboard — outcome clarity */}
      {duelCompleted && typeof oppScore === "number" ? (
        <section
          className={`result-scoreboard grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl border px-3 py-3.5 ${
            outcome === "win"
              ? "border-primary/40 bg-primary/10"
              : outcome === "loss"
                ? "border-danger/40 bg-danger/10"
                : "border-rating/35 bg-rating/10"
          }`}
          aria-label="نتیجه دوئل"
        >
          <div className="text-center">
            <div className="text-[10px] font-bold text-secondary">تو</div>
            <div
              className={`mt-0.5 text-2xl font-black tabular-nums ${
                outcome === "win" ? "text-primary" : outcome === "loss" ? "text-danger" : "text-text"
              }`}
            >
              {myScore.toLocaleString("fa-IR")}
            </div>
          </div>
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-lg text-[10px] font-black ${
              outcome === "win"
                ? "bg-primary text-bg"
                : outcome === "loss"
                  ? "bg-danger text-bg"
                  : "bg-rating text-bg"
            }`}
          >
            {outcome === "win" ? "برد" : outcome === "loss" ? "باخت" : "مساوی"}
          </div>
          <div className="text-center">
            <div className="truncate text-[10px] font-bold text-secondary">
              {opponent?.displayName ?? (opponent?.isBot ? "بات" : "حریف")}
            </div>
            <div className="mt-0.5 text-2xl font-black tabular-nums text-text">
              {oppScore.toLocaleString("fa-IR")}
            </div>
          </div>
        </section>
      ) : null}

      {waitingFriendly ? (
        <section className="rounded-2xl border border-rating/40 bg-rating/10 p-4 text-center">
          <p className="text-sm font-black text-rating">هنوز تمام نشده</p>
          <p className="mt-1 text-[11px] font-bold text-secondary">
            منتظر نفر دوم باش یا از صفحه انتظار بات را بزن
          </p>
          <DarkButton
            href={matchId ? `/prototype/waiting?matchId=${matchId}` : "/prototype/waiting"}
            className="mt-3 h-10 text-xs"
          >
            وضعیت انتظار
          </DarkButton>
        </section>
      ) : null}

      {/* Loot — secondary strip (hidden economy for Practice) */}
      {!waitingFriendly && practice ? (
        <section className="rounded-2xl border border-dashed border-border/55 bg-bg/30 px-3 py-3 text-center">
          <div className="text-sm font-black text-text">تمرین · بدون جایزه</div>
          <p className="mt-1 text-[11px] font-bold text-secondary">
            XP / سکه / میشن واریز نمی‌شود
          </p>
        </section>
      ) : null}
      {!waitingFriendly && !practice ? (
        <section aria-labelledby="rewards-title">
          <div className="mb-2 flex items-center justify-between px-0.5">
            <h2 id="rewards-title" className="text-sm font-black text-text">
              غنایم
            </h2>
            <span className="text-[10px] font-bold text-secondary">واریز خودکار</span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {[
              { key: "xp", label: "XP", value: shownXp, tone: "text-xp", border: "border-xp/35", glow: "bg-xp/10" },
              { key: "coin", label: "سکه", value: shownCoin, tone: "text-coin", border: "border-coin/35", glow: "bg-coin/10" },
              { key: "fan", label: "فن", value: shownFan, tone: "text-fan", border: "border-fan/35", glow: "bg-fan/10" },
              {
                key: "money",
                label: "پول",
                value: shownMoney,
                tone: "text-money",
                border: "border-money/40",
                glow: "bg-money/10",
                href: "/prototype/profile",
              },
            ].map((loot) => {
              const body = (
                <>
                  <div className={`text-base font-black tabular-nums ${loot.tone}`}>
                    +{loot.value.toLocaleString("fa-IR")}
                  </div>
                  <div className="mt-0.5 text-[9px] font-bold text-secondary">{loot.label}</div>
                </>
              );
              const cls = `rounded-xl border ${loot.border} ${loot.glow} px-2 py-2.5 text-center animate-fade-pop`;
              if (loot.href) {
                return (
                  <Link key={loot.key} href={loot.href} className={`${cls} active:scale-[0.98]`}>
                    {body}
                  </Link>
                );
              }
              return (
                <div key={loot.key} className={cls}>
                  {body}
                </div>
              );
            })}
          </div>

          {ranked && eloBefore != null && eloDelta != null && eloAfter != null ? (
            <p className="mt-2.5 rounded-xl border border-rating/35 bg-rating/10 px-3 py-2 text-center text-xs font-black text-rating">
              Elo {eloBefore.toLocaleString("fa-IR")} → {eloAfter.toLocaleString("fa-IR")} (
              {eloDelta >= 0 ? "+" : ""}
              {eloDelta.toLocaleString("fa-IR")})
            </p>
          ) : friendly && duelCompleted ? (
            <p className="mt-2 text-center text-[10px] font-bold text-secondary">
              دوستانه · بدون Elo
              {duel?.match?.isBotMatch ? " · حریف بات" : ""}
            </p>
          ) : solo && mode === "solo" ? (
            <p className="mt-2 text-center text-[10px] font-bold text-secondary">
              بدون Elo · پول قابل ذخیره در گاوصندوق
            </p>
          ) : null}
        </section>
      ) : null}

      {/* One primary CTA + quiet secondary */}
      <div className="space-y-2 pt-1">
        {daily ? (
          <GoldButton href={primaryHref} className="min-h-12 text-sm">
            {primaryLabel}
          </GoldButton>
        ) : (
          <EmeraldButton href={primaryHref} className="min-h-12 text-sm">
            {primaryLabel}
          </EmeraldButton>
        )}
        <div className="flex items-center justify-center gap-4">
          {primaryHref !== "/prototype/play" ? (
            <Link href="/prototype/play" className="text-[12px] font-bold text-secondary">
              مرکز بازی
            </Link>
          ) : null}
          <Link href="/prototype/home2" className="text-[12px] font-bold text-secondary">
            خانه
          </Link>
        </div>
      </div>
    </div>
  );
}
