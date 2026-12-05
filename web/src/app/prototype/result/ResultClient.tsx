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

function Stars({ accuracy }: { accuracy: number }) {
  const filled = accuracy >= 80 ? 3 : accuracy >= 50 ? 2 : accuracy > 0 ? 1 : 0;
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`${filled} از ۳ ستاره`}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`text-xl leading-none transition-all ${
            i < filled
              ? "text-coin drop-shadow-[0_0_10px_rgba(232,196,95,0.7)] scale-110"
              : "text-border opacity-50"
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
      Array.from({ length: 18 }, (_, i) => ({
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
 * Result — FULL TIME board: score first, loot clear, one next action.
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

  useEffect(() => {
    if (!matchId) return;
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
  }, [matchId]);

  const ranked = mode === "ranked";
  const friendly = mode === "friendly";
  const daily = mode === "daily";
  const solo = mode === "solo" || (!ranked && !friendly && !daily);

  const score = typeof duel?.score === "number" ? duel.score : scoreParam;
  const correct =
    typeof duel?.correctCount === "number" ? duel.correctCount : correctParam;
  const duelCompleted = duel?.match?.status === "COMPLETED";
  const waitingFriendly =
    friendly && (duel?.waitingForOpponent || (!duelCompleted && !matchId));

  const opponent = duel?.players?.find((p) => !p.isYou);
  const myScore = score;
  const oppScore = opponent?.score;
  const rankedOutcome =
    ranked && typeof oppScore === "number"
      ? myScore > oppScore
        ? "win"
        : myScore < oppScore
          ? "loss"
          : "draw"
      : null;

  const eloBefore = duel?.elo?.before ?? (eloBeforeParam ? Number(eloBeforeParam) : null);
  const eloDelta = duel?.elo?.delta ?? (eloDeltaParam ? Number(eloDeltaParam) : null);
  const eloAfter = duel?.elo?.after ?? (eloAfterParam ? Number(eloAfterParam) : null);

  const statusLabel = ranked
    ? rankedOutcome === "win"
      ? "برد رنکد"
      : rankedOutcome === "loss"
        ? "باخت رنکد"
        : rankedOutcome === "draw"
          ? "مساوی رنکد"
          : "رنکد ثبت شد"
    : friendly
      ? duelCompleted
        ? duel?.match?.isBotMatch
          ? "دوئل با بات تمام شد"
          : "دوئل تمام شد"
        : "دوئل ثبت شد"
      : daily
        ? "چالش امروز ثبت شد"
        : "سوت پایان";
  const modeChip = daily
    ? "DAILY"
    : ranked
      ? "RANKED"
      : friendly
        ? "FRIENDLY"
        : "SOLO CLASSIC";

  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  const record = demoPlayer.classicRecord;
  const beatRecord = solo && score > record;
  const nearMiss = solo && !beatRecord && score >= record - 100;
  const delta = score - record;
  const boardPlace = Math.max(1, 12 - Math.floor(score / 100));
  const celebrate = correct > 0 || beatRecord || rankedOutcome === "win";

  const xpGain = daily ? 80 : ranked ? 65 : friendly && duelCompleted ? 40 : 50;
  const coinGain = daily ? 12 : ranked ? 12 : friendly && duelCompleted ? 8 : 7;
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
  const moneyGain = daily ? 200 : ranked ? 210 : friendly && duelCompleted ? 100 : 130;

  const shownScore = useCountUp(score, 780);
  const shownXp = useCountUp(xpGain, 650);
  const shownCoin = useCountUp(coinGain, 650);
  const shownMoney = useCountUp(moneyGain, 650);
  const shownFan = useCountUp(fanGain, 650);

  const recordPct = solo
    ? Math.min(100, Math.round((score / Math.max(record, 1)) * 100))
    : 0;

  const primaryHref = solo
    ? "/prototype/arena?mode=solo"
    : daily
      ? "/prototype/rankings2"
      : "/prototype/play";

  const primaryLabel = daily
    ? "جدول امروز"
    : solo
      ? nearMiss || beatRecord
        ? "دوباره برای رکورد"
        : "سولو دوباره"
      : "مرکز بازی";

  return (
    <div className="relative space-y-3.5 pb-2">
      {/* FULL TIME hero */}
      <section
        className={`result-ft-card relative overflow-hidden p-5 text-center ${
          daily ? "border-coin/45" : beatRecord ? "border-coin/55" : "border-primary/45"
        }`}
        aria-labelledby="result-score"
      >
        {celebrate ? <ConfettiBurst /> : null}
        <div
          className={`pointer-events-none absolute -left-12 -top-10 h-40 w-40 rounded-full blur-3xl ${
            daily || beatRecord ? "bg-coin/25" : "bg-primary/25"
          }`}
        />
        <div className="pointer-events-none absolute -bottom-12 -right-8 h-32 w-32 rounded-full bg-rating/15 blur-3xl" />

        <div className="relative z-10">
          <div className="mb-3 flex items-center justify-center gap-2">
            <span className="angled-tag rounded-md border border-border/70 bg-bg/70 px-2.5 py-0.5">
              <span className="text-[10px] font-black tracking-wide text-secondary">
                FULL TIME
              </span>
            </span>
            <span
              className={`angled-tag rounded-md border px-2.5 py-0.5 ${
                daily
                  ? "border-coin/50 bg-coin/15"
                  : "border-primary/50 bg-primary/15"
              }`}
            >
              <span
                className={`text-[10px] font-black ${daily ? "text-coin" : "text-primary"}`}
              >
                {modeChip}
              </span>
            </span>
          </div>

          <div className="mb-2 text-3xl" aria-hidden>
            {beatRecord ? "🏆" : ranked ? "⚔️" : daily ? "📅" : "🎺"}
          </div>

          <Stars accuracy={accuracy} />

          <div
            id="result-score"
            className={`mt-2 font-[family-name:var(--font-display)] text-[56px] leading-none tracking-tight ${
              daily || beatRecord ? "text-coin" : "text-primary"
            } drop-shadow-[0_0_28px_rgba(105,221,160,0.35)]`}
          >
            {shownScore.toLocaleString("fa-IR")}
          </div>
          <p className="mt-2 text-sm font-black text-text">{statusLabel}</p>

          {solo ? (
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
                <span className="tabular-nums text-text">
                  {record.toLocaleString("fa-IR")}
                </span>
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

          {daily ? (
            <p className="mt-3 text-xs font-black text-coin">
              جایگاه تخمینی #{boardPlace.toLocaleString("fa-IR")} · لیدربورد امروز
            </p>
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

      {waitingFriendly ? (
        <section className="game-card border-rating/40 p-4 text-center">
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-rating/50 bg-rating/15 text-2xl shadow-[0_0_24px_rgba(145,183,237,0.25)]">
            🔒
          </div>
          <p className="text-sm font-black text-rating">در انتظار نفر دوم</p>
          <p className="mt-1 text-xs font-bold leading-relaxed text-secondary">
            ۲۴ ساعت مهلت · یا بات خودکار اگر حریف پیدا نشود
          </p>
          <DarkButton
            href={matchId ? `/prototype/waiting?matchId=${matchId}` : "/prototype/waiting"}
            className="mt-3 h-10 text-xs"
          >
            وضعیت دوئل
          </DarkButton>
        </section>
      ) : null}

      {duelCompleted && typeof oppScore === "number" ? (
        <section className="game-card p-3">
          <div className="flex items-center justify-between gap-2 text-xs font-black">
            <span className="text-primary">تو · {myScore.toLocaleString("fa-IR")}</span>
            <span className="text-secondary">VS</span>
            <span className="text-rating">
              {opponent?.displayName ?? "حریف"} · {oppScore.toLocaleString("fa-IR")}
            </span>
          </div>
        </section>
      ) : null}

      {/* Loot board */}
      <section aria-labelledby="rewards-title">
        <div className="mb-2 flex items-center justify-between px-0.5">
          <h2 id="rewards-title" className="text-sm font-black text-text">
            غنایم مچ
          </h2>
          <span className="text-[10px] font-bold text-secondary">واریز خودکار</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {[
            {
              key: "xp",
              label: "XP",
              value: shownXp,
              tone: "text-xp",
              border: "border-xp/40",
              glow: "bg-xp/10",
              icon: "✦",
            },
            {
              key: "coin",
              label: "سکه",
              value: shownCoin,
              tone: "text-coin",
              border: "border-coin/40",
              glow: "bg-coin/10",
              icon: "●",
            },
            {
              key: "fan",
              label: "فن",
              value: shownFan,
              tone: "text-fan",
              border: "border-fan/40",
              glow: "bg-fan/10",
              icon: "★",
            },
            {
              key: "money",
              label: "پول",
              value: shownMoney,
              tone: "text-money",
              border: "border-money/45",
              glow: "bg-money/10",
              icon: "◆",
              href: "/prototype/profile",
              hint: "→ گاوصندوق",
            },
          ].map((loot) => {
            const inner = (
              <>
                <div className="flex items-center justify-between">
                  <span className={`text-sm ${loot.tone}`}>{loot.icon}</span>
                  {loot.hint ? (
                    <span className="text-[9px] font-bold text-money/80">{loot.hint}</span>
                  ) : null}
                </div>
                <div className={`mt-1 text-xl font-black tabular-nums ${loot.tone}`}>
                  +{loot.value.toLocaleString("fa-IR")}
                </div>
                <div className="mt-0.5 text-[10px] font-bold text-secondary">{loot.label}</div>
              </>
            );

            const cls = `rounded-2xl border ${loot.border} ${loot.glow} p-3 text-right shadow-[0_6px_16px_rgba(0,0,0,0.25)] animate-fade-pop`;

            if (loot.href) {
              return (
                <Link
                  key={loot.key}
                  href={loot.href}
                  className={`${cls} transition active:scale-[0.98]`}
                >
                  {inner}
                </Link>
              );
            }
            return (
              <div key={loot.key} className={cls}>
                {inner}
              </div>
            );
          })}
        </div>

        {ranked && eloBefore != null && eloDelta != null && eloAfter != null ? (
          <p className="mt-2.5 rounded-xl border border-rating/35 bg-rating/10 px-3 py-2 text-center text-xs font-black text-rating">
            Rating {eloBefore.toLocaleString("fa-IR")} → {eloAfter.toLocaleString("fa-IR")}{" "}
            ({eloDelta >= 0 ? "+" : ""}
            {eloDelta.toLocaleString("fa-IR")})
          </p>
        ) : ranked ? (
          <p className="mt-2.5 rounded-xl border border-rating/35 bg-rating/10 px-3 py-2 text-center text-xs font-black text-rating">
            Elo بعد از اتمام هر دو طرف اعمال می‌شود
          </p>
        ) : daily ? (
          <p className="mt-2.5 text-center text-[11px] font-bold text-coin">
            تلاش امروز مصرف شد · فردا دوباره
          </p>
        ) : solo ? (
          <p className="mt-2.5 text-center text-[11px] font-bold text-secondary">
            بدون تغییر Elo · پول قابل ذخیره در گاوصندوق
          </p>
        ) : friendly && duelCompleted ? (
          <p className="mt-2.5 text-center text-[11px] font-bold text-secondary">
            دوستانه · بدون Elo
            {duel?.match?.isBotMatch ? " · حریف بات" : ""}
          </p>
        ) : null}
      </section>

      {/* CTAs */}
      <div className="space-y-2 pt-0.5">
        {daily ? (
          <GoldButton href={primaryHref} className="min-h-12 text-sm">
            {primaryLabel}
          </GoldButton>
        ) : (
          <EmeraldButton href={primaryHref} className="min-h-12 text-sm">
            {primaryLabel}
          </EmeraldButton>
        )}
        <div className="grid grid-cols-2 gap-2">
          <DarkButton href="/prototype/play" className="h-11 text-xs">
            مرکز بازی
          </DarkButton>
          <DarkButton href="/prototype/home2" className="h-11 text-xs">
            خانه
          </DarkButton>
        </div>
      </div>
    </div>
  );
}
