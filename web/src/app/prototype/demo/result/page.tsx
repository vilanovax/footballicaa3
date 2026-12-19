"use client";

/**
 * Demo result + register hook (welcome reward after OTP).
 */

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/prototype/BrandLogo";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";
import {
  DEMO_STORAGE_KEY,
  WELCOME_REWARD,
} from "@/lib/onboarding-constants";
import { faNum } from "@/lib/fa-num";
import { NUM_FA_CLASS } from "@/lib/fa-num";
import { MoneyIcon } from "@/components/prototype/CurrencyIcon";

function ResultBody() {
  const router = useRouter();
  const params = useSearchParams();
  const [correctCount, setCorrectCount] = useState<number | null>(null);
  const [total, setTotal] = useState(3);
  const [error, setError] = useState("");
  const [demoId, setDemoId] = useState<string | null>(null);

  useEffect(() => {
    let id = params.get("demo");
    if (!id) {
      try {
        id = sessionStorage.getItem(DEMO_STORAGE_KEY);
      } catch {
        id = null;
      }
    }
    if (!id) {
      setError("نتیجه چالش پیدا نشد");
      return;
    }
    setDemoId(id);
    try {
      sessionStorage.setItem(DEMO_STORAGE_KEY, id);
    } catch {
      /* ignore */
    }

    void (async () => {
      try {
        const res = await fetch(`/api/onboarding/demo/${encodeURIComponent(id!)}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          status?: string;
          correctCount?: number;
          total?: number;
        };
        if (!res.ok || !data.ok) {
          setError(data.error || "بارگذاری نتیجه ناموفق");
          return;
        }
        if (data.status === "PLAYING") {
          router.replace("/prototype/demo");
          return;
        }
        setCorrectCount(data.correctCount ?? 0);
        setTotal(data.total ?? 3);
      } catch {
        setError("اتصال برقرار نشد");
      }
    })();
  }, [params, router]);

  const headline =
    correctCount === null
      ? "…"
      : correctCount >= total
        ? "شروع فوق‌العاده‌ای بود!"
        : correctCount >= 2
          ? "شروع خوبی بود!"
          : "شروع کردی — ادامه بده!";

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
          <BrandLogo href="/prototype/welcome" height={40} className="login-brand-mark" />
        </header>

        <section className="login-card" aria-label="نتیجه چالش">
          <div className="login-card-accent" aria-hidden />
          <p className="text-center text-[11px] font-black text-primary">چالش اول</p>
          <h1 className="mt-1 text-center font-display text-2xl font-black text-text">
            {headline}
          </h1>

          {error ? (
            <p className="login-error mt-4" role="alert">
              {error}
            </p>
          ) : (
            <>
              <p className="mt-4 text-center font-display text-4xl font-black text-primary">
                <span className={NUM_FA_CLASS}>
                  {correctCount === null ? "—" : faNum(correctCount)}
                </span>
                <span className="text-xl text-secondary"> / </span>
                <span className={`${NUM_FA_CLASS} text-xl text-secondary`}>
                  {faNum(total)}
                </span>
              </p>
              <p className="mt-1 text-center text-[12px] font-bold text-secondary">
                پاسخ صحیح در چالش اول
              </p>

              <div className="mt-4 rounded-xl border border-primary/25 bg-primary/10 px-3 py-3">
                <p className="text-[11px] font-black text-primary">پاداش خوشامدگویی</p>
                <p className="mt-1 flex items-center justify-center gap-1 text-sm font-black text-text">
                  <span className={NUM_FA_CLASS}>{faNum(WELCOME_REWARD.xp)}</span> XP
                  {" · "}
                  <span className="inline-flex items-center gap-0.5 text-money">
                    <MoneyIcon />
                    <span className={NUM_FA_CLASS}>{faNum(WELCOME_REWARD.money)}</span>
                  </span>
                </p>
                <p className="mt-1 text-[11px] font-bold text-secondary">
                  با ساخت حساب، پاداش شروع را دریافت کن
                </p>
              </div>
            </>
          )}

          <EmeraldButton
            className="login-cta mt-5 min-h-12"
            disabled={!demoId}
            onClick={() => {
              const q = demoId ? `?demo=${encodeURIComponent(demoId)}` : "";
              router.push(`/prototype/login${q}`);
            }}
          >
            ساخت حساب و ادامه بازی
          </EmeraldButton>
          <p className="mt-2 text-center text-[11px] font-bold text-secondary">
            ورود فقط با شماره موبایل · بدون رمز عبور
          </p>

          <DarkButton
            className="mt-3 min-h-11 w-full text-xs"
            onClick={() => router.push("/prototype/welcome")}
          >
            برگشت به شروع
          </DarkButton>
        </section>
      </div>
    </div>
  );
}

export default function DemoResultPage() {
  return (
    <Suspense
      fallback={
        <div className="login-stage">
          <p className="p-8 text-center text-sm font-bold text-secondary">…</p>
        </div>
      }
    >
      <ResultBody />
    </Suspense>
  );
}
