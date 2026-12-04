"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("09123456789");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");

  function verify() {
    if (otp.trim() !== "123456") {
      setError("کد تست پروتوتایپ: ۱۲۳۴۵۶");
      return;
    }
    router.push("/prototype/home");
  }

  return (
    <div className="flex min-h-[75vh] flex-col justify-center">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl border-2 border-primary/40 bg-primary/15 font-[family-name:var(--font-display)] text-3xl text-primary shadow-[0_0_30px_rgba(105,221,160,0.25)]">
          F
        </div>
        <h1 className="font-[family-name:var(--font-display)] text-5xl tracking-[0.12em] text-text">
          FOOTBALLICA
        </h1>
        <p className="mt-2 text-base font-bold text-secondary">کوییز فوتبال نوبتی · ورود با موبایل</p>
        <div className="mt-3 inline-flex rounded-2xl border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-sm font-black text-primary">
          بدون مهمان · فقط OTP
        </div>
      </div>

      <div className="game-card space-y-4 p-5">
        {step === "phone" ? (
          <>
            <label className="block text-base font-bold text-secondary">
              شماره موبایل
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                className="mt-2 min-h-14 w-full rounded-2xl border border-border bg-bg px-4 text-base font-bold text-text outline-none focus:border-primary"
                dir="ltr"
              />
            </label>
            <EmeraldButton onClick={() => setStep("otp")} className="min-h-12">
              دریافت کد
            </EmeraldButton>
          </>
        ) : (
          <>
            <label className="block text-base font-bold text-secondary">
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
                placeholder="123456"
                className="mt-2 min-h-14 w-full rounded-2xl border border-border bg-bg px-4 text-center text-2xl font-black tracking-[0.35em] text-text outline-none focus:border-primary"
                dir="ltr"
              />
            </label>
            {error ? <p className="text-sm font-bold text-danger">{error}</p> : null}
            <p className="text-sm font-bold text-secondary">کد توسعه: ۱۲۳۴۵۶</p>
            <EmeraldButton onClick={verify} className="min-h-12">
              ورود به فوتبالیکا
            </EmeraldButton>
            <DarkButton onClick={() => setStep("phone")} className="min-h-12">
              تغییر شماره
            </DarkButton>
          </>
        )}
      </div>
    </div>
  );
}
