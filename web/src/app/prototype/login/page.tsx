"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";

function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/prototype/home2";
  return raw;
}

/**
 * Login — phone → OTP → session cookie (Phase 01).
 * OTP still from GameConfig.otpDevCode until SMS is wired.
 */
function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNext(params.get("next"));
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("09123456789");
  const [otp, setOtp] = useState("");
  /** Only set when server returns otpHint (dev / ALLOW_OTP_HINT). */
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
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "کد نادرست است");
        return;
      }
      router.push(nextPath);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-[78vh] flex-col justify-center overflow-hidden">
      <div className="pointer-events-none absolute -left-16 top-8 h-40 w-40 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-12 bottom-20 h-36 w-36 rounded-full bg-rating/15 blur-3xl" />

      <div className="relative z-10 mb-7 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-[22px] border-2 border-primary/50 bg-gradient-to-b from-primary/25 to-primary/5 font-[family-name:var(--font-display)] text-2xl text-primary shadow-[0_0_28px_rgba(105,221,160,0.3)]">
          F
        </div>
        <h1 className="font-[family-name:var(--font-display)] text-4xl tracking-[0.14em] text-text">
          FOOTBALLICA
        </h1>
        <p className="mt-1.5 text-sm font-bold text-secondary">
          کوییز فوتبال نوبتی · ورود با موبایل
        </p>
      </div>

      <div className="game-card relative z-10 space-y-3.5 p-4">
        {step === "phone" ? (
          <>
            <label className="block text-sm font-bold text-secondary">
              شماره موبایل
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                className="mt-2 min-h-12 w-full rounded-xl border border-border bg-bg px-3.5 text-base font-bold text-text outline-none focus:border-primary"
                dir="ltr"
              />
            </label>
            {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}
            <EmeraldButton onClick={requestOtp} disabled={busy} className="min-h-12">
              {busy ? "…" : "دریافت کد"}
            </EmeraldButton>
            <p className="text-center text-[11px] font-bold text-secondary">
              بدون مهمان · فقط OTP · سشن روی سرور
            </p>
          </>
        ) : (
          <>
            <label className="block text-sm font-bold text-secondary">
              کد ۶ رقمی
              <input
                value={otp}
                onChange={(e) => {
                  setError("");
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                }}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder={otpHint ?? "------"}
                className="mt-2 min-h-12 w-full rounded-xl border border-border bg-bg px-3.5 text-center text-2xl font-black tracking-[0.35em] text-text outline-none focus:border-primary"
                dir="ltr"
              />
            </label>
            {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}
            {otpHint ? (
              <p className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-center text-xs font-black text-primary">
                کد تست Dev: {otpHint.split("").join(" ")}
              </p>
            ) : (
              <p className="text-center text-[11px] font-bold text-secondary">
                کد به شمارهٔ شما ارسال شد
              </p>
            )}
            <EmeraldButton onClick={verify} disabled={busy || otp.length < 6} className="min-h-12">
              {busy ? "…" : nextPath.startsWith("/admin") ? "ورود · ادمین" : "ورود · برو خانه"}
            </EmeraldButton>
            <DarkButton
              onClick={() => {
                setStep("phone");
                setOtp("");
                setError("");
              }}
              className="h-10 text-sm"
            >
              تغییر شماره
            </DarkButton>
          </>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-sm font-bold text-secondary">…</div>}>
      <LoginForm />
    </Suspense>
  );
}
