"use client";

/**
 * Anonymous 3-question demo — no economy, no timer pressure.
 */

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/prototype/BrandLogo";
import { EmeraldButton } from "@/components/prototype/ui";
import { DEMO_STORAGE_KEY } from "@/lib/onboarding-constants";
import { faNum } from "@/lib/fa-num";
import { trackProductEvent } from "@/lib/track-event";

type DemoOption = { key: string; text: string };
type DemoQuestion = {
  index: number;
  id: string;
  prompt: string;
  options: DemoOption[];
};

type GradeFlash = {
  isCorrect: boolean;
  correctKey: string | null;
  correctText: string | null;
};

function DemoQuiz() {
  const router = useRouter();
  const [demoId, setDemoId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<DemoQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState<GradeFlash | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const start = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/onboarding/demo/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        demoId?: string;
        questions?: DemoQuestion[];
      };
      if (!res.ok || !data.ok || !data.demoId || !data.questions?.length) {
        setError(data.error || "شروع چالش ناموفق بود");
        return;
      }
      setDemoId(data.demoId);
      setQuestions(data.questions);
      try {
        sessionStorage.setItem(DEMO_STORAGE_KEY, data.demoId);
      } catch {
        /* ignore */
      }
      trackProductEvent("demo_start", { demoId: data.demoId, source: "demo_page" });
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void start();
  }, [start]);

  async function answer(selectedKey: string) {
    if (!demoId || busy || flash) return;
    setBusy(true);
    setPicked(selectedKey);
    setError("");
    try {
      const res = await fetch("/api/onboarding/demo/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demoId, questionIndex: index, selectedKey }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        isCorrect?: boolean;
        correctKey?: string | null;
        correctText?: string | null;
        done?: boolean;
        correctCount?: number;
        total?: number;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "ثبت پاسخ ناموفق");
        setPicked(null);
        return;
      }
      setFlash({
        isCorrect: Boolean(data.isCorrect),
        correctKey: data.correctKey ?? null,
        correctText: data.correctText ?? null,
      });

      window.setTimeout(() => {
        if (data.done) {
          trackProductEvent("demo_complete", {
            demoId,
            score: data.correctCount ?? 0,
            total: data.total ?? questions.length,
          });
          router.replace(
            `/prototype/demo/result?demo=${encodeURIComponent(demoId)}`,
          );
          return;
        }
        setIndex((i) => i + 1);
        setFlash(null);
        setPicked(null);
        setBusy(false);
      }, 900);
    } catch {
      setError("اتصال برقرار نشد");
      setPicked(null);
      setBusy(false);
    }
  }

  const q = questions[index];

  if (loading) {
    return (
      <div className="login-stage">
        <p className="relative z-1 p-8 text-center text-sm font-bold text-secondary">
          آماده‌سازی چالش…
        </p>
      </div>
    );
  }

  if (error && !q) {
    return (
      <div className="login-stage">
        <div className="login-shell">
          <section className="login-card">
            <p className="login-error" role="alert">
              {error}
            </p>
            <EmeraldButton className="login-cta mt-3 min-h-12" onClick={() => void start()}>
              دوباره تلاش کن
            </EmeraldButton>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="login-stage">
      <div className="login-hero" aria-hidden>
        <picture>
          <source srcSet="/brand/login-hero.webp" type="image/webp" />
          <img
            src="/brand/login-hero.jpg"
            alt=""
            className="login-hero-img"
            width={1280}
            height={853}
            decoding="async"
          />
        </picture>
        <div className="login-hero-scrim" />
      </div>

      <div className="login-shell">
        <header className="login-brand">
          <BrandLogo href="/prototype/welcome" height={36} className="login-brand-mark" />
          <p className="login-brand-otp-hint">
            سؤال {faNum(index + 1)} از {faNum(questions.length)} · چالش شروع
          </p>
        </header>

        <section className="login-card" aria-label="سؤال چالش">
          <div className="login-card-accent" aria-hidden />
          <h1 className="font-display text-lg font-black leading-snug text-text">
            {q?.prompt}
          </h1>

          <div className="mt-4 flex flex-col gap-2">
            {q?.options.map((opt) => {
              const isPicked = picked === opt.key;
              const showCorrect = flash && flash.correctKey === opt.key;
              const showWrong = flash && isPicked && !flash.isCorrect;
              let edge =
                "border-border/70 bg-bg/55 hover:border-primary/45";
              if (showCorrect) edge = "border-primary/70 bg-primary/15";
              if (showWrong) edge = "border-danger/60 bg-danger/10";
              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={busy || Boolean(flash)}
                  onClick={() => void answer(opt.key)}
                  className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-start text-sm font-black text-text transition ${edge}`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-bg/80 text-[11px] text-primary">
                    {opt.key === "A" ? "الف" : opt.key === "B" ? "ب" : opt.key === "C" ? "ج" : "د"}
                  </span>
                  <span className="leading-snug">{opt.text}</span>
                </button>
              );
            })}
          </div>

          {flash ? (
            <p
              className={`mt-3 text-center text-[12px] font-black ${
                flash.isCorrect ? "text-primary" : "text-danger"
              }`}
              role="status"
            >
              {flash.isCorrect
                ? "درست!"
                : `درست: ${flash.correctText ?? flash.correctKey ?? "—"}`}
            </p>
          ) : null}

          {error ? (
            <p className="login-error mt-3" role="alert">
              {error}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}

export default function DemoPage() {
  return (
    <Suspense
      fallback={
        <div className="login-stage">
          <p className="p-8 text-center text-sm font-bold text-secondary">…</p>
        </div>
      }
    >
      <DemoQuiz />
    </Suspense>
  );
}
