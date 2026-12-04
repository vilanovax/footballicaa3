"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { QUESTIONS } from "@/lib/prototype-data";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";

const Q_COUNT = 5;
const TIME_PER_Q = 15;
const LETTERS = ["الف", "ب", "ج", "د"];

type Phase = "rules" | "playing" | "exit";

export function ArenaClient() {
  const router = useRouter();
  const params = useSearchParams();
  const mode = params.get("mode") ?? "solo";
  const isDuel = mode === "ranked" || mode === "friendly";

  const modeTitle = useMemo(() => {
    if (mode === "ranked") return "RANKED CLASSIC";
    if (mode === "friendly") return "FRIENDLY CLASSIC";
    if (mode === "daily") return "DAILY CLASSIC";
    return "SOLO CLASSIC";
  }, [mode]);

  const badge = useMemo(() => {
    if (mode === "ranked") return "دوئل Ranked · بدون بات";
    if (mode === "friendly") return "دوئل Friendly · بات نامحسوس مجاز";
    if (mode === "daily") return "چالش روزانه · ۱ تلاش";
    return "سولو رسمی · رکورد شخصی";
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
  const [answers, setAnswers] = useState<{ isCorrect: boolean }[]>([]);
  const [floatText, setFloatText] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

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
    setPhase("playing");
    setIndex(0);
    setTimeLeft(TIME_PER_Q);
    setScore(0);
    setCorrectCount(0);
    setAnswers([]);
    setSelected(null);
    setLocked(false);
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

    if (isCorrect) {
      nextScore += 100;
      nextCorrect += 1;
      setScore(nextScore);
      setCorrectCount(nextCorrect);
      if (!isDuel) {
        setFloatText("+100");
        window.setTimeout(() => setFloatText(null), 900);
      }
    } else if (!isDuel) {
      setShake(true);
      window.setTimeout(() => setShake(false), 360);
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
      <div className="flex min-h-[80vh] flex-col justify-end p-4">
        <div className="game-card animate-slide-up space-y-4 border-primary/40 p-5">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-border" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-lg font-black text-text">Classic (کلاسیک)</div>
              <div className="angled-tag mt-1 rounded border border-primary/40 bg-primary/15 px-2 py-0.5">
                <span className="text-[10px] font-black text-primary">{badge}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.push("/prototype/play")}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-elevated font-bold text-secondary"
            >
              ✕
            </button>
          </div>
          <p className="rounded-2xl border border-border bg-bg/80 p-3.5 text-xs font-bold leading-relaxed text-secondary">
            هر پاسخ صحیح ۱۰۰ امتیاز. غلط منفی ندارد. در دوئل تا پایان، رنگ/صدا افشاکننده نیست.
            {mode === "friendly" ? " اگر حریف نباشد، بات نامحسوس جایگزین می‌شود." : null}
            {mode === "ranked" ? " Ranked بدون بات و با تأثیر Elo." : null}
          </p>
          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="game-card p-2.5">
              <div className="text-[10px] text-secondary">تعداد سؤال</div>
              <div className="mt-0.5 text-sm font-black">{Q_COUNT} سؤال</div>
            </div>
            <div className="game-card p-2.5">
              <div className="text-[10px] text-secondary">زمان هر سؤال</div>
              <div className="mt-0.5 text-sm font-black text-primary">{TIME_PER_Q} ثانیه</div>
            </div>
          </div>
          <EmeraldButton onClick={startMatch}>🎺 سوت شروع مسابقه!</EmeraldButton>
        </div>
      </div>
    );
  }

  if (phase === "exit") {
    return (
      <div className="flex min-h-[80vh] items-center justify-center p-5">
        <div className="game-card w-full space-y-3 p-5 text-center">
          <div className="text-lg font-black">خروج از مسابقه؟</div>
          <p className="text-xs font-bold text-secondary">بدون پاداش متوقف می‌شود.</p>
          <EmeraldButton onClick={() => setPhase("playing")}>ادامه بازی</EmeraldButton>
          <DarkButton
            className="border-danger/60 text-danger"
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

  return (
    <div className={`relative flex min-h-[100dvh] flex-col justify-between p-4 ${shake ? "animate-shake" : ""}`}>
      {floatText ? (
        <div className="animate-float-score pointer-events-none absolute left-1/2 top-40 z-30 text-2xl font-black text-primary">
          {floatText}
        </div>
      ) : null}

      <div>
        <div className="game-card mb-4 border-border/90 p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPhase("exit")}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-bg/80 font-black text-secondary"
            >
              ✕
            </button>
            <div className="text-center">
              <div className="text-xs font-black tracking-wide text-text">{modeTitle}</div>
              <div className="mt-0.5 text-[10px] font-bold text-primary">{q.category}</div>
            </div>
            <div className="min-w-[62px] rounded-xl border border-border bg-bg px-3 py-1 text-center shadow-inner">
              <div
                className={`text-3xl font-black leading-none tabular-nums ${
                  urgent ? "text-danger" : "text-primary"
                }`}
              >
                {String(timeLeft).padStart(2, "0")}
              </div>
            </div>
          </div>

          <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-bg">
            <div
              className={`h-full transition-all duration-1000 linear ${
                urgent
                  ? "bg-gradient-to-l from-danger to-[#C84B55]"
                  : "bg-gradient-to-l from-primary to-[#3CB878]"
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>

          <div className="mb-1.5 flex items-center justify-between text-[11px] font-extrabold">
            <span className="text-secondary">
              سؤال {(index + 1).toLocaleString("fa-IR")} از {Q_COUNT.toLocaleString("fa-IR")}
            </span>
            <span className="text-text">
              {isDuel ? (
                "🔒 رقابت محرمانه"
              ) : (
                <>
                  امتیاز:{" "}
                  <strong className="tabular-nums text-primary">
                    {score.toLocaleString("fa-IR")}
                  </strong>
                </>
              )}
            </span>
          </div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Q_COUNT}, minmax(0,1fr))` }}>
            {Array.from({ length: Q_COUNT }).map((_, i) => {
              const ans = answers[i];
              let cls = "bg-bg border border-border/70";
              if (ans) {
                cls = isDuel
                  ? "bg-rating shadow-[0_0_6px_#91B7ED]"
                  : ans.isCorrect
                    ? "bg-primary shadow-[0_0_6px_#69DDA0]"
                    : "bg-danger";
              } else if (i === index) {
                cls = "bg-text/60 animate-pulse";
              }
              return <div key={i} className={`h-2 rounded-full ${cls}`} />;
            })}
          </div>
        </div>

        <div className="relative mb-5 flex min-h-[148px] flex-col items-center justify-center rounded-3xl border-2 border-[#3C526D] bg-gradient-to-b from-[#23344A] to-[#172434] p-5 text-center shadow-[0_12px_28px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]">
          <div className="absolute -top-2.5 rounded-full border border-border bg-elevated px-3 py-0.5 text-[10px] font-black text-secondary">
            سؤال {(index + 1).toLocaleString("fa-IR")}
          </div>
          <p className="text-[18px] font-extrabold leading-relaxed text-text">{q.q}</p>
        </div>

        <div className="space-y-3">
          {q.options.map((opt, idx) => {
            let cls = "arena-option";
            if (locked && selected !== null) {
              if (isDuel) {
                if (idx === selected) cls += " opt-locked animate-radar";
              } else if (idx === q.correct) {
                cls += " opt-correct";
              } else if (idx === selected) {
                cls += " opt-wrong";
              }
            }
            return (
              <button
                key={opt}
                type="button"
                disabled={locked}
                onClick={() => resolveAnswer(idx)}
                className={`${cls} flex w-full items-center gap-3 px-3.5 py-2.5 text-right`}
              >
                <span className="hex-badge border border-primary/30">{LETTERS[idx]}</span>
                <span className="flex-1 text-[16px] font-bold text-text">{opt}</span>
                {locked && isDuel && idx === selected ? (
                  <span className="text-[11px] font-black text-rating">ثبت شد 🔒</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-4 text-center text-[11px] font-bold text-secondary">
        پروتوتایپ Classic · در نسخه واقعی کلید فقط سمت سرور است
      </p>
    </div>
  );
}
