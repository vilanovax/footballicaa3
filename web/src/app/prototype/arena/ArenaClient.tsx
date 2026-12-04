"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { QUESTIONS, demoPlayer } from "@/lib/prototype-data";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";

/** هم‌راستا با کپی خانه/بازی: ۱۰ سؤال · ۱۵ ثانیه */
const Q_COUNT = 10;
const TIME_PER_Q = 15;
const LETTERS = ["الف", "ب", "ج", "د"];

type Phase = "rules" | "playing" | "exit";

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
  const isDaily = mode === "daily";

  const modeMeta = useMemo(() => {
    if (mode === "ranked") {
      return {
        titleEn: "RANKED",
        titleFa: "دوئل رتبه‌ای",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "بدون بات · تأثیر روی Elo",
        kickCta: "سوت شروع · برو سؤال ۱",
        exitNote: "خروج الان = بدون پاداش و بدون ثبت Elo",
      };
    }
    if (mode === "friendly") {
      return {
        titleEn: "FRIENDLY",
        titleFa: "دوئل دوستانه",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "بدون Elo · بات نامحسوس مجاز",
        kickCta: "سوت شروع · برو سؤال ۱",
        exitNote: "خروج الان = دوئل ثبت نمی‌شود",
      };
    }
    if (mode === "daily") {
      return {
        titleEn: "DAILY",
        titleFa: "چالش امروز",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "اسطوره‌های جام جهانی · ۱ تلاش",
        kickCta: "سوت شروع · چالش امروز",
        exitNote: "خروج الان = تلاش امروز می‌سوزد",
      };
    }
    return {
      titleEn: "SOLO",
      titleFa: "سولو کلاسیک",
      accent: "text-primary border-primary/50 bg-primary/15",
      badge: "رکورد شخصی رسمی",
      kickCta: "سوت شروع · برو سؤال ۱",
      exitNote: "خروج الان = بدون پاداش و بدون ثبت رکورد",
    };
  }, [mode]);

  // Stable on SSR; shuffle only after mount to avoid hydration mismatch
  const [deck, setDeck] = useState(() => QUESTIONS.slice(0, Q_COUNT));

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
    const shuffled = [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, Q_COUNT);
    setDeck(shuffled);
  }, []);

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
      setFloatText(
        isDuel
          ? "ثبت شد"
          : nextStreak >= 2
            ? `+100 🔥×${nextStreak}`
            : "+100",
      );
      window.setTimeout(() => setFloatText(null), 900);
    } else {
      nextStreak = 0;
      setStreak(0);
      setShake(true);
      window.setTimeout(() => setShake(false), 360);
      if (isDuel) {
        setFloatText("ثبت شد");
        window.setTimeout(() => setFloatText(null), 700);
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
    const meInitial = demoPlayer.displayName.trim().charAt(0) || "ف";
    const opponentLabel = isDuel
      ? mode === "ranked"
        ? "حریف ناشناس"
        : "دوست"
      : isDaily
        ? "جدول امروز"
        : "رکورد";
    const opponentGlyph = isDuel ? (mode === "ranked" ? "?" : "👤") : isDaily ? "★" : "🏆";
    const opponentSub = isDuel ? "مخفی" : isDaily ? "۱ تلاش" : "هدف";
    const meSub = isDuel
      ? demoPlayer.rating.toLocaleString("fa-IR")
      : isDaily
        ? "تلاش آزاد"
        : demoPlayer.classicRecord.toLocaleString("fa-IR");
    const preview = deck[0];
    const timerBorder = isDaily
      ? "border-coin/50 shadow-[0_0_18px_rgba(232,196,95,0.22)]"
      : "border-primary/45 shadow-[0_0_18px_rgba(105,221,160,0.22)]";
    const timerColor = isDaily ? "text-coin" : "text-primary";

    return (
      <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        {kickFlash ? <div className="arena-kick-flash pointer-events-none absolute inset-0 z-40" /> : null}

        <div
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(#69DDA0 1px, transparent 1px), linear-gradient(90deg, #69DDA0 1px, transparent 1px)",
            backgroundSize: "26px 26px",
          }}
        />
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-36 ${
            isDaily
              ? "bg-[radial-gradient(ellipse_at_50%_0%,rgba(232,196,95,0.22),transparent_70%)]"
              : "bg-[radial-gradient(ellipse_at_50%_0%,rgba(105,221,160,0.2),transparent_70%)]"
          }`}
        />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <div
            className={`arena-broadcast-hud mb-2 shrink-0 overflow-hidden px-2.5 py-2 ${
              isDaily ? "border-coin/35" : ""
            }`}
          >
            <div className="mb-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => router.push(isDaily ? "/prototype/home" : "/prototype/play")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-bg/80 text-sm font-black text-secondary active:scale-95"
                aria-label="بازگشت"
              >
                ✕
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="arena-live-dot" aria-hidden />
                  <span className="text-[10px] font-black tracking-wide text-danger">KICKOFF</span>
                  <span className={`rounded-md border px-1.5 py-0.5 ${modeMeta.accent}`}>
                    <span className="text-[9px] font-black">{modeMeta.titleEn}</span>
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-[11px] font-extrabold">
                  <span className="truncate text-text">{modeMeta.titleFa}</span>
                  <span className="shrink-0 text-secondary">·</span>
                  <span className={`shrink-0 tabular-nums ${isDaily ? "text-coin" : "text-primary"}`}>
                    ۰/{Q_COUNT.toLocaleString("fa-IR")}
                  </span>
                </div>
              </div>

              <div
                className={`arena-timer-ring flex h-[52px] min-w-[58px] shrink-0 flex-col items-center justify-center rounded-2xl border bg-bg ${timerBorder}`}
              >
                <div
                  className={`font-[family-name:var(--font-display)] text-[30px] leading-none tabular-nums ${timerColor}`}
                >
                  {String(TIME_PER_Q).padStart(2, "0")}
                </div>
              </div>
            </div>

            <div
              className={`mb-1.5 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
                isDaily ? "border-coin/35 bg-coin/5" : "border-border/45 bg-bg/45"
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border text-sm font-black ${
                    isDaily
                      ? "border-coin/50 bg-coin/15 text-coin"
                      : "border-primary/50 bg-primary/15 text-primary"
                  }`}
                >
                  {meInitial}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-black text-text">{demoPlayer.displayName}</div>
                  <div
                    className={`text-[10px] font-bold tabular-nums ${
                      isDaily ? "text-coin" : "text-primary"
                    }`}
                  >
                    {meSub}
                  </div>
                </div>
              </div>
              <div className="arena-vs-badge flex h-7 w-7 items-center justify-center rounded-full border border-text/20 bg-bg text-[10px] font-black text-text">
                VS
              </div>
              <div className="flex min-w-0 items-center gap-1.5">
                <div className="min-w-0 text-left">
                  <div className="truncate text-[11px] font-black text-text">{opponentLabel}</div>
                  <div
                    className={`text-[10px] font-bold ${
                      isDuel ? "text-rating" : isDaily ? "text-coin" : "text-secondary"
                    }`}
                  >
                    {opponentSub}
                  </div>
                </div>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border text-sm font-black ${
                    isDuel
                      ? "border-rating/50 bg-rating/15 text-rating"
                      : "border-coin/50 bg-coin/15 text-coin"
                  }`}
                >
                  {opponentGlyph}
                </div>
              </div>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg/90">
              <div
                className={`h-full w-full rounded-full opacity-40 ${
                  isDaily
                    ? "bg-gradient-to-l from-coin via-[#E8C45F] to-[#B8942E]"
                    : "bg-gradient-to-l from-primary/80 via-[#7EF0B5] to-[#3CB878]"
                }`}
              />
            </div>
          </div>

          <div className="arena-jumbotron relative mb-2 shrink-0 px-4 py-3.5 text-center">
            <div className="mb-1.5 flex items-center justify-center gap-2">
              <span
                className={`rounded-full border bg-elevated/90 px-2.5 py-0.5 text-[11px] font-black ${
                  isDaily
                    ? "border-coin/45 text-coin"
                    : "border-primary/40 text-primary"
                }`}
              >
                سؤال ۱ از {Q_COUNT.toLocaleString("fa-IR")}
              </span>
              <span className="rounded-full border border-border/50 bg-bg/70 px-2 py-0.5 text-[10px] font-bold text-secondary">
                {isDaily ? "جام جهانی" : preview.category}
              </span>
            </div>
            <p className="text-[15px] font-black leading-[1.7] text-text">{preview.q}</p>
            <div className="pointer-events-none absolute inset-0 rounded-[22px] bg-bg/25 backdrop-blur-[1px]" />
            <div
              className={`absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-bg/90 px-3 py-1 text-[11px] font-black shadow-lg ${
                isDaily ? "border-coin/50 text-coin" : "border-primary/50 text-primary"
              }`}
            >
              🔒 قفل تا سوت
            </div>
          </div>

          <div className="relative mb-2 flex min-h-0 flex-1 flex-col gap-2">
            {preview.options.map((opt, idx) => (
              <div
                key={opt}
                className={`arena-option arena-option-fill flex w-full flex-1 items-center gap-3 px-3.5 py-3 opacity-55 ${
                  idx === 0 ? "arena-option-preview-pulse" : ""
                }`}
                aria-hidden
              >
                <span
                  className={`hex-badge hex-badge-lg border ${
                    isDaily ? "border-coin/40 text-coin" : "border-primary/35"
                  }`}
                >
                  {LETTERS[idx]}
                </span>
                <span className="flex-1 text-[15px] font-black leading-snug text-text">{opt}</span>
              </div>
            ))}
            <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-t from-[#0E1620]/92 via-[#0E1620]/35 to-transparent" />
          </div>

          <div className="shrink-0 space-y-2">
            <div className="flex flex-wrap justify-center gap-1.5">
              <span className="rounded-md border border-coin/30 bg-coin/10 px-2 py-0.5 text-[10px] font-black text-coin">
                درست +۱۰۰
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${
                  isDaily
                    ? "border-coin/30 bg-coin/10 text-coin"
                    : "border-primary/30 bg-primary/10 text-primary"
                }`}
              >
                {TIME_PER_Q.toLocaleString("fa-IR")}ث
              </span>
              {isDuel ? (
                <span className="rounded-md border border-rating/30 bg-rating/10 px-2 py-0.5 text-[10px] font-black text-rating">
                  نتیجه مخفی
                </span>
              ) : isDaily ? (
                <span className="rounded-md border border-coin/30 bg-coin/10 px-2 py-0.5 text-[10px] font-black text-coin">
                  لیدربورد مستقل
                </span>
              ) : (
                <span className="rounded-md border border-border/50 bg-bg/50 px-2 py-0.5 text-[10px] font-black text-secondary">
                  رکورد رسمی
                </span>
              )}
            </div>
            {isDaily ? (
              <button
                type="button"
                onClick={startMatch}
                className="game-btn-gold home-cta-pulse inline-flex min-h-12 w-full items-center justify-center gap-2 text-base"
              >
                <PlayIcon />
                {modeMeta.kickCta}
              </button>
            ) : (
              <EmeraldButton
                onClick={startMatch}
                className="home-cta-pulse inline-flex min-h-12 w-full items-center justify-center gap-2 text-base"
              >
                <PlayIcon />
                {modeMeta.kickCta}
              </EmeraldButton>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (phase === "exit") {
    return (
      <div className="flex h-full min-h-0 flex-1 items-center justify-center p-5">
        <div className="game-card relative w-full overflow-hidden space-y-4 border-danger/40 p-5 text-center">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(237,139,145,0.18),transparent_60%)]" />
          <div className="relative z-10 text-4xl" aria-hidden>
            🟥
          </div>
          <h2 className="relative z-10 text-xl font-black text-text">خروج از بازی؟</h2>
          <p className="relative z-10 text-sm font-bold leading-relaxed text-secondary">
            {modeMeta.exitNote}
          </p>
          <EmeraldButton onClick={() => setPhase("playing")} className="min-h-12">
            ادامه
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
      className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden ${shake ? "animate-shake" : ""}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(#69DDA0 1px, transparent 1px), linear-gradient(90deg, #69DDA0 1px, transparent 1px)",
            backgroundSize: "26px 26px",
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-[radial-gradient(ellipse_at_50%_0%,rgba(105,221,160,0.2),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-[radial-gradient(ellipse_at_50%_100%,rgba(145,183,237,0.1),transparent_70%)]" />
      {urgent ? (
        <div className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(ellipse_at_50%_0%,rgba(237,139,145,0.18),transparent_55%)]" />
      ) : null}

      {floatText ? (
        <div className="animate-float-score pointer-events-none absolute left-1/2 top-[28%] z-30 -translate-x-1/2 whitespace-nowrap text-3xl font-black text-primary drop-shadow-[0_0_18px_rgba(105,221,160,0.8)]">
          {floatText}
        </div>
      ) : null}

      {/* Full-bleed quiz stage */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="arena-broadcast-hud mb-2 shrink-0 overflow-hidden px-2.5 py-2">
          <div className="mb-1.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPhase("exit")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-bg/80 text-sm font-black text-secondary active:scale-95"
              aria-label="خروج"
            >
              ✕
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="arena-live-dot" aria-hidden />
                <span className="text-[10px] font-black tracking-wide text-danger">LIVE</span>
                <span className={`rounded-md border px-1.5 py-0.5 ${modeMeta.accent}`}>
                  <span className="text-[9px] font-black">{modeMeta.titleEn}</span>
                </span>
                {isDuel ? (
                  <span className="rounded-md border border-rating/35 bg-rating/10 px-1.5 py-0.5 text-[9px] font-black text-rating">
                    محرمانه
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] font-extrabold">
                <span className="truncate text-primary">{q.category}</span>
                <span className="shrink-0 tabular-nums text-secondary">
                  {(index + 1).toLocaleString("fa-IR")}/{Q_COUNT.toLocaleString("fa-IR")}
                </span>
              </div>
            </div>

            {/* Score / streak chip — always on for game juice */}
            <div className="flex h-[52px] min-w-[54px] shrink-0 flex-col items-center justify-center rounded-2xl border border-coin/35 bg-coin/10 px-1.5">
              {isDuel ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">ثبت</span>
                  <span className="font-[family-name:var(--font-display)] text-xl leading-none tabular-nums text-rating">
                    {answers.length.toLocaleString("fa-IR")}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[9px] font-bold text-secondary">
                    {streak >= 2 ? `🔥${streak.toLocaleString("fa-IR")}` : "امتیاز"}
                  </span>
                  <span className="font-[family-name:var(--font-display)] text-xl leading-none tabular-nums text-coin">
                    {score.toLocaleString("fa-IR")}
                  </span>
                </>
              )}
            </div>

            <div
              className={`arena-timer-ring flex h-[52px] min-w-[58px] shrink-0 flex-col items-center justify-center rounded-2xl border ${
                urgent
                  ? "border-danger/70 bg-danger/10 shadow-[0_0_22px_rgba(237,139,145,0.35)]"
                  : "border-primary/45 bg-bg shadow-[0_0_18px_rgba(105,221,160,0.22)]"
              } ${critical ? "animate-timer-critical" : urgent ? "animate-timer-urgent" : ""}`}
              aria-live="polite"
              aria-label={`${timeLeft} ثانیه مانده`}
            >
              <div
                className={`font-[family-name:var(--font-display)] text-[30px] leading-none tabular-nums ${
                  urgent ? "text-danger" : "text-primary"
                }`}
              >
                {String(timeLeft).padStart(2, "0")}
              </div>
            </div>
          </div>

          <div className="mb-1.5 h-2 w-full overflow-hidden rounded-full bg-bg/90 shadow-inner">
            <div
              className={`h-full rounded-full transition-all duration-1000 linear ${
                urgent
                  ? "bg-gradient-to-l from-danger via-[#ED8B91] to-[#C84B55]"
                  : "bg-gradient-to-l from-primary via-[#7EF0B5] to-[#3CB878]"
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>

          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${Q_COUNT}, minmax(0,1fr))` }}
            aria-hidden
          >
            {Array.from({ length: Q_COUNT }).map((_, i) => {
              const ans = answers[i];
              let cls = "bg-bg/80 border border-border/50";
              if (ans) {
                cls = isDuel
                  ? "bg-rating shadow-[0_0_8px_#91B7ED] border-rating/50"
                  : ans.isCorrect
                    ? "bg-primary shadow-[0_0_8px_#69DDA0] border-primary/50"
                    : "bg-danger border-danger/50";
              } else if (i === index) {
                cls = "bg-text/75 border-text/40 arena-seg-pulse";
              }
              return <div key={i} className={`h-1.5 rounded-full ${cls}`} />;
            })}
          </div>
        </div>

        {/* Question — bigger type, stadium feel */}
        <div
          key={index}
          className="arena-jumbotron animate-q-in relative mb-2 shrink-0 px-3.5 py-3.5 text-center"
        >
          <div className="mb-2 flex items-center justify-center gap-2">
            <span className="rounded-full border border-primary/45 bg-elevated/95 px-2.5 py-0.5 text-[11px] font-black text-primary shadow-[0_0_12px_rgba(105,221,160,0.25)]">
              سؤال {(index + 1).toLocaleString("fa-IR")} از {Q_COUNT.toLocaleString("fa-IR")}
            </span>
          </div>
          <p className="text-[17px] font-black leading-[1.7] text-text drop-shadow-sm">{q.q}</p>
          {!locked ? (
            <p className="mt-2 text-[10px] font-bold text-secondary/90">
              لمس کن · یک پاسخ · {timeLeft.toLocaleString("fa-IR")}ث مانده
            </p>
          ) : null}
        </div>

        {/* Answer pad */}
        <div
          key={`opts-${index}`}
          className="animate-q-in flex min-h-0 flex-1 flex-col gap-2"
          style={{ animationDelay: "40ms" }}
        >
          {q.options.map((opt, idx) => {
            let cls = "arena-option arena-option-fill arena-option-playable";
            if (locked && selected !== null) {
              if (isDuel) {
                if (idx === selected) cls += " opt-locked animate-radar";
                else cls += " opt-dim";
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
                className={`${cls} flex w-full flex-1 items-center gap-3 px-3.5 py-3 text-right`}
                style={
                  !locked
                    ? { animationDelay: `${idx * 60}ms` }
                    : undefined
                }
              >
                <span
                  className={`hex-badge hex-badge-lg border ${
                    locked && !isDuel && idx === q.correct
                      ? "border-primary/60 text-primary"
                      : locked && !isDuel && idx === selected
                        ? "border-danger/60 text-danger"
                        : locked && isDuel && idx === selected
                          ? "border-rating/60 text-rating"
                          : "border-primary/45 text-primary"
                  }`}
                >
                  {LETTERS[idx]}
                </span>
                <span className="flex-1 text-[16px] font-black leading-snug text-text">{opt}</span>
                {!locked ? (
                  <span className="rounded-md border border-border/40 bg-bg/40 px-1.5 py-0.5 text-[10px] font-black text-secondary/70">
                    انتخاب
                  </span>
                ) : null}
                {locked && isDuel && idx === selected ? (
                  <span className="rounded-lg bg-rating/30 px-2 py-1 text-xs font-black text-rating">
                    ثبت ✓
                  </span>
                ) : null}
                {locked && !isDuel && idx === q.correct ? (
                  <span className="text-lg font-black text-primary" aria-hidden>
                    ✓
                  </span>
                ) : null}
                {locked && !isDuel && idx === selected && idx !== q.correct ? (
                  <span className="text-lg font-black text-danger" aria-hidden>
                    ✕
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
