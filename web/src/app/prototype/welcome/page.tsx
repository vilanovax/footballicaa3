"use client";

/**
 * Play-first entry — Welcome before OTP.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/prototype/BrandLogo";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";
import { ENTRY_AB_COOKIE, isEntryAbVariant } from "@/lib/entry-ab";
import { trackProductEvent } from "@/lib/track-event";

export default function WelcomePage() {
  const router = useRouter();
  const { player, ready } = useLivePlayer();

  useEffect(() => {
    let variant = "play_first";
    try {
      const raw = document.cookie
        .split("; ")
        .find((r) => r.startsWith(`${ENTRY_AB_COOKIE}=`))
        ?.split("=")[1];
      if (isEntryAbVariant(raw)) variant = raw;
    } catch {
      /* ignore */
    }
    trackProductEvent("welcome_view", { source: "root", variant });
    try {
      if (sessionStorage.getItem("footballica.ab.logged") !== "1") {
        sessionStorage.setItem("footballica.ab.logged", "1");
        trackProductEvent("entry_ab_assign", { variant, source: "welcome" });
      }
    } catch {
      trackProductEvent("entry_ab_assign", { variant, source: "welcome" });
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (player) {
      router.replace(
        player.needsOnboarding ? "/prototype/onboarding" : "/prototype/home2",
      );
    }
  }, [ready, player, router]);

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
        </header>

        <section className="login-card" aria-label="خوشامدگویی">
          <div className="login-card-accent" aria-hidden />
          <p className="text-center text-[11px] font-black text-primary">فوتبالیکا</p>
          <h1 className="mt-1 text-center font-display text-[1.65rem] font-black leading-snug text-text">
            چقدر فوتبال بلدی؟
          </h1>
          <p className="mt-2 text-center text-[12px] font-bold leading-relaxed text-secondary">
            دانش فوتبالی‌ات رو محک بزن، با بقیه رقابت کن و به صدر جدول برس.
          </p>

          <EmeraldButton
            className="login-cta mt-5 min-h-12"
            onClick={() => {
              trackProductEvent("welcome_view", { cta: "start_demo", source: "welcome" });
              router.push("/prototype/demo");
            }}
          >
            بزن بریم!
          </EmeraldButton>
          <p className="mt-2 text-center text-[11px] font-bold text-secondary">
            ۳ سؤال رایگان · بدون ثبت‌نام
          </p>

          <DarkButton
            className="mt-3 min-h-11 w-full text-xs"
            onClick={() => {
              trackProductEvent("welcome_view", { cta: "login", source: "welcome" });
              router.push("/prototype/login");
            }}
          >
            قبلاً بازی کردی؟ وارد حساب شو
          </DarkButton>
        </section>

        <p className="text-center text-[10px] font-bold text-secondary/80">
          دوئل · دانش فوتبال · رتبه‌بندی
        </p>
      </div>
    </div>
  );
}
