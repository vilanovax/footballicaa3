"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/prototype/BrandLogo";
import {
  useLivePlayer,
  type LivePlayer,
} from "@/components/prototype/LivePlayerContext";
import { APP_VERSION, faAppVersion } from "@/lib/app-build";
import { EmeraldButton } from "@/components/prototype/ui";
import { faNum, NUM_FA_CLASS } from "@/lib/fa-num";
import { leagueFromRating, leagueLabelFa } from "@/lib/league";
import { ENTRY_AB_COOKIE, isEntryAbVariant } from "@/lib/entry-ab";
import { DEMO_STORAGE_KEY } from "@/lib/onboarding-constants";
import { trackProductEvent } from "@/lib/track-event";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";

const IS_DEV = process.env.NODE_ENV !== "production";
const RESEND_SECONDS = 60;

function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/prototype/home2";
  return raw;
}

function maskPhoneFa(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return phone;
  const head = digits
    .slice(0, 4)
    .split("")
    .map((d) => faNum(Number(d)))
    .join("");
  const tail = digits
    .slice(-2)
    .split("")
    .map((d) => faNum(Number(d)))
    .join("");
  // bdi + LTR keeps 0912***89 from flipping in RTL Persian layout.
  return (
    <bdi dir="ltr" className="num-fa inline-block px-0.5 tabular-nums">
      {head}***{tail}
    </bdi>
  );
}

function readDemoId(fromQuery: string | null) {
  if (fromQuery && fromQuery.length >= 8) return fromQuery.slice(0, 64);
  try {
    const stored = sessionStorage.getItem(DEMO_STORAGE_KEY);
    if (stored && stored.length >= 8) return stored.slice(0, 64);
  } catch {
    /* ignore */
  }
  return null;
}

/** Local 10-digit mobile after +98 (9xxxxxxxxx). Accepts pasted 09… / 98… too. */
function sanitizeLocalMobile(raw: string) {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("98") && digits.length >= 12) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}

function toApiPhone(local: string) {
  const clean = sanitizeLocalMobile(local);
  if (/^9\d{9}$/.test(clean)) return `0${clean}`;
  return clean;
}

function isReadyLocal(local: string) {
  return /^9\d{9}$/.test(sanitizeLocalMobile(local));
}

/**
 * Login — phone → OTP → session cookie.
 * After play-first demo, `demo` query/session claims welcome reward once.
 */
function LoginForm() {
  const params = useSearchParams();
  const nextPath = safeNext(params.get("next"));
  const demoId = useMemo(() => readDemoId(params.get("demo")), [params]);
  const fromDemo = Boolean(demoId);
  const { applyPlayer, player, ready } = useLivePlayer();
  const phoneRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phoneLocal, setPhoneLocal] = useState("");
  const [otp, setOtp] = useState("");
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendLeft, setResendLeft] = useState(0);

  const apiPhone = toApiPhone(phoneLocal);
  const phoneReady = isReadyLocal(phoneLocal);

  // Logged-in user who landed here via otp_first `/` — bounce home (or onboarding).
  useEffect(() => {
    if (!ready || !player || fromDemo) return;
    const dest = player.needsOnboarding
      ? `/prototype/onboarding?next=${encodeURIComponent(nextPath)}`
      : nextPath;
    window.location.replace(dest);
  }, [ready, player, fromDemo, nextPath]);

  useEffect(() => {
    if (step !== "phone") return;
    if (player) return;
    const id = window.setTimeout(() => phoneRef.current?.focus(), 80);
    return () => window.clearTimeout(id);
  }, [step, player]);

  useEffect(() => {
    if (fromDemo) return;
    let variant = "otp_first";
    try {
      const raw = document.cookie
        .split("; ")
        .find((r) => r.startsWith(`${ENTRY_AB_COOKIE}=`))
        ?.split("=")[1];
      if (isEntryAbVariant(raw)) variant = raw;
    } catch {
      /* ignore */
    }
    try {
      if (sessionStorage.getItem("footballica.ab.logged") === "1") return;
      sessionStorage.setItem("footballica.ab.logged", "1");
    } catch {
      /* still fire once this mount */
    }
    trackProductEvent("entry_ab_assign", { variant, source: "login" });
  }, [fromDemo]);

  useEffect(() => {
    if (resendLeft <= 0) return;
    const id = window.setInterval(() => {
      setResendLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendLeft]);

  async function requestOtp() {
    if (!phoneReady || busy) return;
    setError("");
    setBusy(true);
    try {
      trackProductEvent("otp_request", {
        source: fromDemo ? "demo" : "login",
        ...(demoId ? { demoId } : {}),
      });
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: apiPhone }),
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
      setOtpHint(
        typeof data.otpHint === "string" && data.otpHint ? data.otpHint : null,
      );
      setOtp("");
      setStep("otp");
      setResendLeft(RESEND_SECONDS);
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
        body: JSON.stringify({
          phone: apiPhone,
          otp,
          ...(demoId ? { demoId } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        needsOnboarding?: boolean;
        welcomeRewardClaimed?: boolean;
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
        sessionStorage.removeItem(DEMO_STORAGE_KEY);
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
          <BrandLogo
            href="/prototype/welcome"
            height={48}
            className="login-brand-mark"
            showVersion={false}
          />
          <p className="login-brand-title">
            {step === "otp"
              ? "تأیید کد"
              : fromDemo
                ? "ذخیره پیشرفت"
                : "ورود به زمین"}
          </p>
          {step === "otp" ? (
            <p className="login-brand-otp-hint">
              کد برای {maskPhoneFa(apiPhone)}
            </p>
          ) : fromDemo ? (
            <p className="login-brand-otp-hint">پیشرفتت رو ذخیره کن</p>
          ) : (
            <p className="login-brand-otp-hint">
              شماره موبایل = حساب بازیکن
            </p>
          )}
          <h1 className="sr-only">
            {step === "phone" ? "ورود به زمین" : "تأیید کد"}
          </h1>
        </header>

        <section className="login-card" aria-label="ورود و ثبت‌نام">
          <div className="login-card-accent" aria-hidden />

          {step === "phone" ? (
            <div className="login-form">
              {fromDemo ? (
                <p className="login-lead">
                  شماره موبایلت رو وارد کن تا حساب بازیکنت ساخته بشه و پاداش شروع فعال بشه.
                </p>
              ) : (
                <p className="login-lead">
                  بازیکن قدیمی با همین شماره وارد شو. اولین بار؟ حسابت همین‌جا ساخته می‌شه.
                </p>
              )}
              <label className="login-label" htmlFor="login-phone">
                <span>شماره موبایل</span>
                <span className="login-label-hint">۱۰ رقم · بدون صفر اول</span>
              </label>
              <div className="login-phone-field" dir="ltr">
                <span className="login-phone-flag" aria-hidden>
                  +۹۸
                </span>
                <input
                  ref={phoneRef}
                  id="login-phone"
                  value={phoneLocal}
                  onChange={(e) => setPhoneLocal(sanitizeLocalMobile(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !busy && phoneReady) void requestOtp();
                  }}
                  inputMode="tel"
                  autoComplete="tel-national"
                  className="login-input login-input-phone"
                  dir="ltr"
                  placeholder="9123456789"
                  maxLength={10}
                  aria-describedby="login-phone-help"
                />
              </div>

              {error ? (
                <p className="login-error" role="alert">
                  {error}
                </p>
              ) : null}

              <EmeraldButton
                onClick={requestOtp}
                disabled={busy || !phoneReady}
                className="login-cta min-h-12"
              >
                {busy
                  ? "در حال ارسال…"
                  : fromDemo
                    ? "دریافت کد · ذخیره"
                    : "دریافت کد · ورود به بازی"}
              </EmeraldButton>

              <p id="login-phone-help" className="login-hint-quiet">
                کد یک‌بارمصرف به همین شماره پیامک می‌شود
              </p>

              {!fromDemo ? (
                <div className="login-path-split" role="presentation">
                  <span className="login-path-rule" aria-hidden />
                  <span className="login-path-or">یا</span>
                  <span className="login-path-rule" aria-hidden />
                </div>
              ) : null}

              {!fromDemo ? (
                <div className="login-signup-lane">
                  <div className="login-signup-copy">
                    <p className="login-signup-kicker">تازه‌وارد</p>
                    <p className="login-signup-title">ثبت‌نام از مسیر بازی</p>
                    <p className="login-signup-meta">
                      ۳ سؤال رایگان · بعد حساب بساز
                    </p>
                  </div>
                  <Link
                    href="/prototype/demo"
                    className="game-btn-dark login-signup-cta inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 text-sm"
                    onClick={() => {
                      trackProductEvent("welcome_view", {
                        cta: "signup_demo",
                        source: "login",
                      });
                    }}
                  >
                    ثبت‌نام · شروع آزمایشی
                  </Link>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="login-form login-form-otp">
              <label className="login-label" htmlFor="login-otp">
                <span>کد ۶ رقمی</span>
                <span className="login-label-hint">پیامک</span>
              </label>
              <input
                id="login-otp"
                value={otp}
                onChange={(e) => {
                  setError("");
                  const next = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setOtp(next);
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
                aria-describedby={
                  otpHint ? "login-otp-dev" : "login-otp-help"
                }
              />

              {error ? (
                <p className="login-error" role="alert">
                  {error}
                </p>
              ) : null}

              {otpHint ? (
                <button
                  type="button"
                  id="login-otp-dev"
                  className="login-dev-hint login-dev-hint-btn"
                  onClick={() => {
                    setError("");
                    setOtp(otpHint.replace(/\D/g, "").slice(0, 6));
                  }}
                  title="پر کردن کد تست"
                >
                  <span className="login-dev-badge">Dev</span>
                  <span>
                    کد تست{" "}
                    <span className={`${NUM_FA_CLASS} tracking-[0.18em]`}>
                      {otpHint
                        .split("")
                        .map((c) => faNum(Number(c) || 0))
                        .join(" ")}
                    </span>
                  </span>
                </button>
              ) : (
                <p id="login-otp-help" className="login-hint-quiet">
                  کد به شمارهٔ شما ارسال شد
                </p>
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

              <button
                type="button"
                className="login-resend"
                disabled={busy || resendLeft > 0}
                onClick={() => void requestOtp()}
              >
                {resendLeft > 0
                  ? `ارسال مجدد · ${faNum(resendLeft)} ثانیه`
                  : "ارسال مجدد کد"}
              </button>

              <button
                type="button"
                className="login-change-phone"
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setError("");
                  setOtpHint(null);
                  setResendLeft(0);
                }}
              >
                تغییر شماره
              </button>
            </div>
          )}
        </section>
      </div>

      <p className="login-foot">
        با ادامه،{" "}
        <Link href="/prototype/terms" className="underline decoration-primary/50 underline-offset-2">
          قوانین استفاده
        </Link>{" "}
        و{" "}
        <Link href="/prototype/privacy" className="underline decoration-primary/50 underline-offset-2">
          حریم خصوصی
        </Link>{" "}
        را می‌پذیری
        {IS_DEV ? (
          <span className="sr-only" title={APP_VERSION}>
            {" "}
            · {faAppVersion()}
          </span>
        ) : null}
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
