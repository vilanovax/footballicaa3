"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/prototype/BrandLogo";
import {
  useLivePlayer,
  type LivePlayer,
} from "@/components/prototype/LivePlayerContext";
import { APP_VERSION, faAppVersion } from "@/lib/app-build";
import { NUM_FA_CLASS } from "@/lib/fa-num";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";
import { faNum } from "@/lib/fa-num";
import { leagueFromRating, leagueLabelFa } from "@/lib/league";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";

function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/prototype/home2";
  return raw;
}

function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return phone;
  return `${digits.slice(0, 4)}***${digits.slice(-2)}`;
}

/**
 * Login — phone → OTP → session cookie.
 * OTP from GameConfig.otpDevCode until SMS is wired.
 */
function LoginForm() {
  const params = useSearchParams();
  const nextPath = safeNext(params.get("next"));
  const { applyPlayer } = useLivePlayer();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("09123456789");
  const [otp, setOtp] = useState("");
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestOtp() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        otpHint?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "ارسال کد ناموفق");
        return;
      }
      setOtpHint(typeof data.otpHint === "string" && data.otpHint ? data.otpHint : null);
      setOtp("");
      setStep("otp");
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        needsOnboarding?: boolean;
        user?: {
          id: string;
          displayName: string;
          avatarKey?: string | null;
          level: number;
          xp: number;
          coin: number;
          money: number;
          fan: number;
          ratingClassic: number;
          soloBestScore?: number;
          higherBestStreak?: number;
          needsOnboarding?: boolean;
        };
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "کد نادرست است");
        return;
      }
      try {
        sessionStorage.removeItem("footballica.onboarding.skip");
      } catch {
        /* ignore */
      }
      // Wipe previous account HUD immediately — soft nav used to keep stale pills.
      if (data.user) {
        const u = data.user;
        const league = leagueFromRating(u.ratingClassic);
        const next: LivePlayer = {
          id: u.id,
          displayName: u.displayName,
          avatarKey: u.avatarKey ?? null,
          level: u.level,
          xp: u.xp,
          xpNext: xpToNextLevel(u.xp, DEFAULT_XP_PER_LEVEL),
          league,
          leagueFa: leagueLabelFa(league),
          ratingClassic: u.ratingClassic,
          soloBestScore: u.soloBestScore ?? 0,
          higherBestStreak: u.higherBestStreak ?? 0,
          coin: u.coin,
          money: u.money,
          fan: u.fan,
          needsOnboarding: Boolean(data.needsOnboarding ?? u.needsOnboarding),
        };
        applyPlayer(next);
      } else {
        applyPlayer(null);
      }
      window.dispatchEvent(new Event("footballica-profile-updated"));
      const dest = data.needsOnboarding
        ? `/prototype/onboarding?next=${encodeURIComponent(nextPath)}`
        : nextPath;
      // Full reload so RSC home bootstrap cannot paint the previous account.
      window.location.assign(dest);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  const isAdminNext = nextPath.startsWith("/admin");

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
            fetchPriority="high"
          />
        </picture>
        <div className="login-hero-scrim" />
      </div>

      <div className="login-shell">
        <header className="login-brand">
          <BrandLogo href={null} height={48} className="login-brand-mark" />
          {step === "otp" ? (
            <p className="login-brand-otp-hint">کد برای {maskPhone(phone)}</p>
          ) : null}
          <h1 className="sr-only">
            {step === "phone" ? "ورود با موبایل" : "تأیید کد"}
          </h1>
        </header>

        <section className="login-card" aria-label="فرم ورود">
          <div className="login-card-accent" aria-hidden />

          {step === "phone" ? (
            <div className="login-form">
              <label className="login-label">
                <span>شماره موبایل</span>
                <span className="login-label-hint">ایران · ۱۱ رقم</span>
              </label>
              <div className="login-phone-field">
                <span className="login-phone-flag" aria-hidden>
                  +۹۸
                </span>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !busy) void requestOtp();
                  }}
                  inputMode="tel"
                  autoComplete="tel"
                  className="login-input"
                  dir="ltr"
                  placeholder="0912…"
                />
              </div>

              {error ? (
                <p className="login-error" role="alert">
                  {error}
                </p>
              ) : null}

              <EmeraldButton
                onClick={requestOtp}
                disabled={busy || phone.replace(/\D/g, "").length < 10}
                className="login-cta min-h-12"
              >
                {busy ? "در حال ارسال…" : "دریافت کد"}
              </EmeraldButton>

              <ul className="login-trust">
                <li>بدون مهمان</li>
                <li>فقط OTP</li>
                <li>سشن امن روی سرور</li>
              </ul>
            </div>
          ) : (
            <div className="login-form">
              <label className="login-label">
                <span>کد ۶ رقمی</span>
                <span className="login-label-hint">SMS / Dev</span>
              </label>
              <input
                value={otp}
                onChange={(e) => {
                  setError("");
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && otp.length >= 6 && !busy) void verify();
                }}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="------"
                className="login-input login-input-otp"
                dir="ltr"
                autoFocus
              />

              <div className="login-otp-dots" aria-hidden>
                {Array.from({ length: 6 }).map((_, i) => (
                  <span
                    key={i}
                    className={`login-otp-dot${otp.length > i ? " is-on" : ""}`}
                  />
                ))}
              </div>

              {error ? (
                <p className="login-error" role="alert">
                  {error}
                </p>
              ) : null}

              {otpHint ? (
                <p className="login-dev-hint">
                  کد تست Dev:{" "}
                  <span className="num-fa tracking-[0.2em]">
                    {otpHint.split("").map((c) => faNum(Number(c) || 0)).join(" ")}
                  </span>
                </p>
              ) : (
                <p className="login-hint-quiet">کد به شمارهٔ شما ارسال شد</p>
              )}

              <EmeraldButton
                onClick={verify}
                disabled={busy || otp.length < 6}
                className="login-cta min-h-12"
              >
                {busy
                  ? "در حال ورود…"
                  : isAdminNext
                    ? "ورود به ادمین"
                    : "ورود به بازی"}
              </EmeraldButton>

              <DarkButton
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setError("");
                  setOtpHint(null);
                }}
                className="h-10 text-sm"
              >
                تغییر شماره
              </DarkButton>
            </div>
          )}
        </section>

      </div>

      <p className="login-foot">
        فوتبالیکا ·{" "}
        <span className={NUM_FA_CLASS} title={APP_VERSION}>
          {faAppVersion()}
        </span>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="login-stage">
          <p className="p-8 text-center text-sm font-bold text-secondary">بارگذاری…</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
