"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { QUESTIONS } from "@/lib/prototype-data";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";

/** هم‌راستا با کپی خانه/بازی: ۱۰ سؤال · ۱۵ ثانیه */
const Q_COUNT = 10;
const TIME_PER_Q = 15;
const LETTERS = ["الف", "ب", "ج", "د"];

type Phase = "rules" | "playing" | "exit";

function ClassicBall({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <polygon points="12,7 15.8,9.8 14.3,14.2 9.7,14.2 8.2,9.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5.14v13.72L19 12 8 5.14z" />
    </svg>
  );
}

export function ArenaClient() {
  const router = useRouter();
  const params = useSearchParams();
  const mode = params.get("mode") ?? "solo";
  const isDuel = mode === "ranked" || mode === "friendly";

  const modeMeta = useMemo(() => {
    if (mode === "ranked") {
      return {
        titleEn: "RANKED",
        titleFa: "دوئل رتبه‌ای",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "بدون بات · تأثیر روی Elo",
      };
    }
    if (mode === "friendly") {
      return {
        titleEn: "FRIENDLY",
        titleFa: "دوئل دوستانه",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "بدون Elo · بات نامحسوس مجاز",
      };
    }
    if (mode === "daily") {
      return {
        titleEn: "DAILY",
        titleFa: "چالش امروز",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "۱ تلاش رسمی · لیدربورد مستقل",
      };
    }
    return {
      titleEn: "SOLO",
      titleFa: "سولو کلاسیک",
      accent: "text-primary border-primary/50 bg-primary/15",
      badge: "رکورد شخصی رسمی",
    };
  }, [mode]);

  const deck = useMemo(
    () => [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, Q_COUNT),
    [],
  );

  const [phase, setPhase] = useState<Phase>("rules");
  const [index, setIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIME_PER_Q);
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answers, setAnswers] = useState<{ isCorrect: boolean }[]>([]);
  const [floatText, setFloatText] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [kickFlash, setKickFlash] = useState(false);

  useEffect(() => {
    if (phase !== "playing" || locked) return;
    if (timeLeft <= 0) {
      resolveAnswer(-1);
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, index, locked, timeLeft]);

  function startMatch() {
    setKickFlash(true);
    window.setTimeout(() => {
      setKickFlash(false);
      setPhase("playing");
      setIndex(0);
      setTimeLeft(TIME_PER_Q);
      setScore(0);
      setCorrectCount(0);
      setStreak(0);
      setAnswers([]);
      setSelected(null);
      setLocked(false);
    }, 280);
  }

  function finish(finalScore: number, finalCorrect: number) {
    const qs = new URLSearchParams({
      mode,
      score: String(finalScore),
      correct: String(finalCorrect),
      total: String(Q_COUNT),
    });
    router.push(`/prototype/result?${qs.toString()}`);
  }

  function resolveAnswer(selectedIdx: number) {
    if (locked) return;
    setLocked(true);
    setSelected(selectedIdx);

    const q = deck[index];
    const isCorrect = selectedIdx === q.correct;
    const nextAnswers = [...answers, { isCorrect }];
    let nextScore = score;
    let nextCorrect = correctCount;
    let nextStreak = streak;

    if (isCorrect) {
      nextScore += 100;
      nextCorrect += 1;
      nextStreak += 1;
      setScore(nextScore);
      setCorrectCount(nextCorrect);
      setStreak(nextStreak);
      if (!isDuel) {
        setFloatText(nextStreak >= 2 ? `+100 🔥×${nextStreak}` : "+100");
        window.setTimeout(() => setFloatText(null), 900);
      }
    } else {
      nextStreak = 0;
      setStreak(0);
      if (!isDuel) {
        setShake(true);
        window.setTimeout(() => setShake(false), 360);
      }
    }

    setAnswers(nextAnswers);

    window.setTimeout(() => {
      if (index + 1 >= Q_COUNT) {
        finish(nextScore, nextCorrect);
      } else {
        setIndex((i) => i + 1);
        setTimeLeft(TIME_PER_Q);
        setSelected(null);
        setLocked(false);
      }
    }, isDuel ? 520 : 820);
  }

  if (phase === "rules") {
    return (
      <div className="relative flex min-h-[100dvh] flex-col justify-end overflow-hidden p-4">
        {kickFlash ? <div className="arena-kick-flash pointer-events-none absolute inset-0 z-40" /> : null}

        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage:
              "linear-gradient(#69DDA0 1px, transparent 1px), linear-gradient(90deg, #69DDA0 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="pointer-events-none absolute -left-16 top-10 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-12 bottom-32 h-40 w-40 rounded-full bg-rating/15 blur-3xl" />

        <div className="relative z-10 mb-auto pt-10 text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-[28px] border-2 border-primary/50 bg-gradient-to-b from-primary/25 to-primary/5 text-primary shadow-[0_0_40px_rgba(105,221,160,0.35)]">
            <ClassicBall className="h-10 w-10" />
          </div>
          <div className="font-[family-name:var(--font-display)] text-3xl tracking-[0.2em] text-primary">
            KICKOFF
          </div>
          <p className="mt-2 text-base font-bold text-secondary">آماده ورود به زمین</p>
        </div>

        <div className="game-card relative z-10 animate-slide-up space-y-4 border-primary/40 p-5">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-border" />

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className={`inline-flex rounded-xl border px-2.5 py-1 ${modeMeta.accent}`}>
                <span className="text-sm font-black">{modeMeta.titleEn}</span>
              </span>
              <h1 className="mt-2 text-xl font-black text-text">{modeMeta.titleFa}</h1>
              <p className="mt-1 text-sm font-bold text-secondary">{modeMeta.badge}</p>
            </div>
            <button
              type="button"
              onClick={() => router.push("/prototype/play")}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-elevated text-base font-black text-secondary active:scale-95"
              aria-label="بازگشت به مرکز بازی"
            >
              ✕
            </button>
          </div>

          <div className="rounded-2xl border border-border/80 bg-bg/70 p-4 text-sm font-bold leading-relaxed text-secondary">
            هر پاسخ درست{" "}
            <span className="text-primary">+۱۰۰ امتیاز</span>. غلط منفی ندارد.
            {isDuel ? " تا پایان، نتیجه برای حریف مخفی می‌ماند." : " رکورد رسمی فقط برای سولو."}
            {mode === "friendly" ? " اگر حریف پیدا نشود، بات نامحسوس جایگزین می‌شود." : null}
            {mode === "ranked" ? " رنکد بدون بات است." : null}
          </div>

          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: "سؤال", value: Q_COUNT.toLocaleString("fa-IR"), tone: "text-text" },
              { label: "ثانیه", value: TIME_PER_Q.toLocaleString("fa-IR"), tone: "text-primary" },
              { label: "درست", value: "+۱۰۰", tone: "text-coin" },
            ].map((cell) => (
              <div
                key={cell.label}
                className="rounded-2xl border border-border/70 bg-gradient-to-b from-elevated to-bg/80 px-2 py-3"
              >
                <dt className="text-sm font-bold text-secondary">{cell.label}</dt>
                <dd className={`mt-1 text-base font-black tabular-nums ${cell.tone}`}>{cell.value}</dd>
              </div>
            ))}
          </dl>

          <EmeraldButton onClick={startMatch} className="inline-flex min-h-14 w-full items-center justify-center gap-2 text-base">
            <PlayIcon />
            سوت شروع
          </EmeraldButton>
        </div>
      </div>
    );
  }

  if (phase === "exit") {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center p-5">
        <div className="game-card relative w-full overflow-hidden space-y-4 border-danger/40 p-5 text-center">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(237,139,145,0.18),transparent_60%)]" />
          <div className="relative z-10 text-4xl" aria-hidden>
            🟥
          </div>
          <h2 className="relative z-10 text-xl font-black text-text">خروج از بازی؟</h2>
          <p className="relative z-10 text-sm font-bold leading-relaxed text-secondary">
            خروج الان = بدون پاداش و بدون ثبت رکورد.
          </p>
          <EmeraldButton onClick={() => setPhase("playing")} className="min-h-12">
            ادامه بازی
          </EmeraldButton>
          <DarkButton
            className="min-h-12 border-danger/60 text-danger"
            onClick={() => router.push("/prototype/home")}
          >
            تأیید خروج
          </DarkButton>
        </div>
      </div>
    );
  }

  const q = deck[index];
  const timePct = Math.max(0, (timeLeft / TIME_PER_Q) * 100);
  const urgent = timeLeft <= 5;
  const critical = timeLeft <= 3;

  return (
    <div
      className={`relative flex min-h-[100dvh] flex-col overflow-hidden ${shake ? "animate-shake" : ""}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(#69DDA0 1px, transparent 1px), linear-gradient(90deg, #69DDA0 1px, transparent 1px)",
          backgroundSize: "26px 26px",
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_50%_0%,rgba(105,221,160,0.18),transparent_70%)]" />
      {urgent ? (
        <div className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(ellipse_at_50%_0%,rgba(237,139,145,0.16),transparent_55%)]" />
      ) : null}

      {floatText ? (
        <div className="animate-float-score pointer-events-none absolute left-1/2 top-44 z-30 -translate-x-1/2 whitespace-nowrap text-3xl font-black text-primary drop-shadow-[0_0_18px_rgba(105,221,160,0.8)]">
          {floatText}
        </div>
      ) : null}

      <div className="relative z-10 flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="arena-broadcast-hud mb-4 overflow-hidden p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPhase("exit")}
                className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border/80 bg-bg/80 text-base font-black text-secondary shadow-inner active:scale-95"
                aria-label="خروج"
              >
                ✕
              </button>

              <div className="min-w-0 flex-1 text-center">
                <div className="mb-1 flex items-center justify-center gap-1.5">
                  <span className="arena-live-dot" aria-hidden />
                  <span className="text-sm font-black tracking-wide text-danger">LIVE</span>
                  <span className={`rounded-lg border px-2 py-0.5 ${modeMeta.accent}`}>
                    <span className="text-[11px] font-black">{modeMeta.titleEn}</span>
                  </span>
                </div>
                <div className="truncate text-sm font-black text-text">{modeMeta.titleFa}</div>
                <div className="mt-0.5 truncate text-sm font-bold text-primary">{q.category}</div>
              </div>

              <div
                className={`arena-timer-ring min-w-[76px] rounded-2xl border px-2.5 py-1.5 text-center ${
                  urgent
                    ? "border-danger/70 bg-danger/10 shadow-[0_0_24px_rgba(237,139,145,0.35)]"
                    : "border-primary/40 bg-bg shadow-[0_0_20px_rgba(105,221,160,0.2)]"
                } ${critical ? "animate-timer-critical" : urgent ? "animate-timer-urgent" : ""}`}
                aria-live="polite"
                aria-label={`${timeLeft} ثانیه مانده`}
              >
                <div className="text-[11px] font-black tracking-wider text-secondary">ثانیه</div>
                <div
                  className={`font-[family-name:var(--font-display)] text-[34px] leading-none tabular-nums ${
                    urgent ? "text-danger" : "text-primary"
                  }`}
                >
                  {String(timeLeft).padStart(2, "0")}
                </div>
              </div>
            </div>

            <div className="mb-3 h-2.5 w-full overflow-hidden rounded-full bg-bg/90 shadow-inner">
              <div
                className={`h-full rounded-full transition-all duration-1000 linear ${
                  urgent
                    ? "bg-gradient-to-l from-danger via-[#ED8B91] to-[#C84B55]"
                    : "bg-gradient-to-l from-primary via-[#7EF0B5] to-[#3CB878]"
                }`}
                style={{ width: `${timePct}%` }}
              />
            </div>

            <div className="mb-2 flex items-center justify-between text-sm font-extrabold">
              <span className="text-secondary">
                سؤال {(index + 1).toLocaleString("fa-IR")} از {Q_COUNT.toLocaleString("fa-IR")}
              </span>
              {isDuel ? (
                <span className="rounded-full border border-rating/40 bg-rating/10 px-2.5 py-0.5 text-rating">
                  محرمانه
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  {streak >= 2 ? (
                    <span className="rounded-full border border-fan/40 bg-fan/15 px-2.5 py-0.5 text-fan">
                      🔥 {streak.toLocaleString("fa-IR")}
                    </span>
                  ) : null}
                  <span className="text-text">
                    امتیاز{" "}
                    <strong className="tabular-nums text-primary">
                      {score.toLocaleString("fa-IR")}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            <div
              className="grid gap-1"
              style={{ gridTemplateColumns: `repeat(${Q_COUNT}, minmax(0,1fr))` }}
              aria-hidden
            >
              {Array.from({ length: Q_COUNT }).map((_, i) => {
                const ans = answers[i];
                let cls = "bg-bg/80 border border-border/60";
                if (ans) {
                  cls = isDuel
                    ? "bg-rating shadow-[0_0_8px_#91B7ED] border-rating/50"
                    : ans.isCorrect
                      ? "bg-primary shadow-[0_0_8px_#69DDA0] border-primary/50"
                      : "bg-danger border-danger/50";
                } else if (i === index) {
                  cls = "bg-text/70 border-text/40 arena-seg-pulse";
                }
                return <div key={i} className={`h-2 rounded-full ${cls}`} />;
              })}
            </div>
          </div>

          <div key={index} className="arena-jumbotron animate-q-in relative mb-5 min-h-[160px] p-5 text-center">
            <div className="absolute -top-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
              <span className="rounded-full border border-primary/40 bg-elevated px-3 py-1 text-sm font-black text-primary shadow-[0_4px_12px_rgba(0,0,0,0.35)]">
                سؤال {(index + 1).toLocaleString("fa-IR")}
              </span>
            </div>
            <div className="pointer-events-none absolute inset-x-8 top-3 h-px bg-gradient-to-l from-transparent via-primary/40 to-transparent" />
            <p className="mt-2 text-base font-extrabold leading-[1.75] text-text">{q.q}</p>
          </div>

          <div key={`opts-${index}`} className="animate-q-in space-y-2.5" style={{ animationDelay: "40ms" }}>
            {q.options.map((opt, idx) => {
              let cls = "arena-option";
              if (locked && selected !== null) {
                if (isDuel) {
                  if (idx === selected) cls += " opt-locked animate-radar";
                } else if (idx === q.correct) {
                  cls += " opt-correct";
                } else if (idx === selected) {
                  cls += " opt-wrong";
                } else {
                  cls += " opt-dim";
                }
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={locked}
                  onClick={() => resolveAnswer(idx)}
                  className={`${cls} flex min-h-[60px] w-full items-center gap-3 px-3.5 py-3 text-right`}
                >
                  <span
                    className={`hex-badge border ${
                      locked && !isDuel && idx === q.correct
                        ? "border-primary/60 text-primary"
                        : locked && !isDuel && idx === selected
                          ? "border-danger/60 text-danger"
                          : "border-primary/35"
                    }`}
                  >
                    {LETTERS[idx]}
                  </span>
                  <span className="flex-1 text-base font-bold leading-snug text-text">{opt}</span>
                  {locked && isDuel && idx === selected ? (
                    <span className="rounded-lg bg-rating/20 px-2 py-1 text-sm font-black text-rating">
                      ثبت
                    </span>
                  ) : null}
                  {locked && !isDuel && idx === q.correct ? (
                    <span className="text-base font-black text-primary" aria-hidden>
                      ✓
                    </span>
                  ) : null}
                  {locked && !isDuel && idx === selected && idx !== q.correct ? (
                    <span className="text-base font-black text-danger" aria-hidden>
                      ✕
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2 pb-1 text-sm font-bold text-secondary/70">
          <span className="h-px w-8 bg-border/60" />
          <span>پروتوتایپ · کلید فقط سرور</span>
          <span className="h-px w-8 bg-border/60" />
        </div>
      </div>
    </div>
  );
}
