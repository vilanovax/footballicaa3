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
        <p className="mt-2 text-sm font-bold text-secondary">کوییز فوتبال نوبتی · ورود با موبایل</p>
        <div className="mt-3 inline-flex rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[11px] font-black text-primary">
          بدون مهمان · فقط OTP
        </div>
      </div>

      <div className="game-card space-y-4 p-4">
        {step === "phone" ? (
          <>
            <label className="block text-sm font-bold text-secondary">
              شماره موبایل
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                className="mt-2 min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-base font-bold text-text outline-none focus:border-primary"
                dir="ltr"
              />
            </label>
            <EmeraldButton onClick={() => setStep("otp")}>دریافت کد</EmeraldButton>
          </>
        ) : (
          <>
            <label className="block text-sm font-bold text-secondary">
              کد ۶ رقمی
              <input
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                className="mt-2 min-h-12 w-full rounded-xl border border-border bg-bg px-3 text-center text-xl font-black tracking-[0.4em] text-text outline-none focus:border-primary"
                dir="ltr"
              />
            </label>
            {error ? <p className="text-sm font-bold text-danger">{error}</p> : null}
            <p className="text-xs font-bold text-secondary">کد توسعه: ۱۲۳۴۵۶</p>
            <EmeraldButton onClick={verify}>ورود به فوتبالیکا</EmeraldButton>
            <DarkButton onClick={() => setStep("phone")}>تغییر شماره</DarkButton>
          </>
        )}
      </div>
    </div>
  );
}
