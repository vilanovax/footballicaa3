"use client";

/**
 * First-run identity — pick a display name (and optional @handle) before lobby.
 */

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/prototype/BrandLogo";
import { EmeraldButton, DarkButton } from "@/components/prototype/ui";
import {
  useLivePlayer,
  type LivePlayer,
} from "@/components/prototype/LivePlayerContext";
import { leagueFromRating, leagueLabelFa } from "@/lib/league";
import { isPlaceholderDisplayName } from "@/lib/phone-mask";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";

export const ONBOARDING_SKIP_KEY = "footballica.onboarding.skip";

function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/prototype/home2";
  if (raw.startsWith("/prototype/onboarding")) return "/prototype/home2";
  return raw;
}

function OnboardingForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNext(params.get("next"));
  const { player, ready, refresh, applyPlayer } = useLivePlayer();

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!ready || done) return;
    if (!player) {
      router.replace(`/prototype/login?next=${encodeURIComponent("/prototype/onboarding")}`);
      return;
    }
    if (!player.needsOnboarding) {
      router.replace(nextPath);
    }
  }, [ready, player, router, nextPath, done]);

  async function save() {
    setError("");
    const name = displayName.trim();
    if (name.length < 2) {
      setError("نام باید حداقل ۲ کاراکتر باشد");
      return;
    }
    if (isPlaceholderDisplayName(name)) {
      setError("یک نام واقعی‌تر بگذار — نه همان «بازیکن ####»");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: name,
          username: username.trim() || "",
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        user?: {
          displayName: string;
          username?: string | null;
          avatarKey?: string | null;
          level: number;
          xp: number;
          coin: number;
          money: number;
          fan: number;
          ratingClassic: number;
          soloBestScore?: number;
          needsOnboarding?: boolean;
        };
      };
      if (!res.ok || !data.ok || !data.user) {
        setError(data.error || "ذخیره نشد");
        return;
      }
      const u = data.user;
      const league = leagueFromRating(u.ratingClassic);
      const next: LivePlayer = {
        id: player?.id ?? "me",
        displayName: u.displayName,
        avatarKey: u.avatarKey ?? null,
        level: u.level,
        xp: u.xp,
        xpNext: xpToNextLevel(u.xp, DEFAULT_XP_PER_LEVEL),
        league,
        leagueFa: leagueLabelFa(league),
        ratingClassic: u.ratingClassic,
        soloBestScore: u.soloBestScore ?? player?.soloBestScore ?? 0,
        higherBestStreak: player?.higherBestStreak ?? 0,
        coin: u.coin,
        money: u.money,
        fan: u.fan,
        needsOnboarding: false,
      };
      applyPlayer(next);
      try {
        sessionStorage.removeItem(ONBOARDING_SKIP_KEY);
      } catch {
        /* ignore */
      }
      setDone(true);
      await refresh();
      window.dispatchEvent(new Event("footballica-profile-updated"));
      window.location.assign(nextPath);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  async function skip() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/profile/onboarding-skip", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "رد کردن ناموفق");
        return;
      }
      try {
        sessionStorage.setItem(ONBOARDING_SKIP_KEY, "1");
      } catch {
        /* ignore */
      }
      if (player) {
        applyPlayer({ ...player, needsOnboarding: false });
      }
      setDone(true);
      window.dispatchEvent(new Event("footballica-profile-updated"));
      window.location.assign(nextPath);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  if (!ready || (!player?.needsOnboarding && !done)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm font-bold text-secondary">
        …
      </div>
    );
  }

  return (
    <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col px-4 pb-8 pt-6">
      <div className="mb-6 flex justify-center">
        <BrandLogo href="/prototype/home2" height={36} />
      </div>

      <section className="rounded-[22px] border border-border/55 bg-linear-to-b from-[#1c2a3c]/95 to-[#121c28] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
        <p className="text-[11px] font-black text-primary">خوش اومدی به فوتبالیکا</p>
        <h1 className="mt-1 font-display text-2xl font-black text-text">اسمتو بذار روی زمین</h1>
        <p className="mt-2 text-[12px] font-bold leading-relaxed text-secondary">
          قبل از سوت اول یک نام نمایشی تازه بنویس تا توی رتبه و نتیجه خام «بازیکن»
          نباشی.
        </p>

        <label className="mt-5 block">
          <span className="mb-1.5 block text-[11px] font-black text-secondary">نام نمایشی</span>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value.slice(0, 24))}
            className="min-h-12 w-full rounded-xl border border-border/70 bg-bg/70 px-3 text-sm font-black text-text outline-none focus:border-primary/60"
            placeholder="مثلاً امیررامتین"
            autoComplete="nickname"
            maxLength={24}
            autoFocus
          />
        </label>

        <label className="mt-3 block">
          <span className="mb-1.5 block text-[11px] font-black text-secondary">
            نام کاربری (اختیاری)
          </span>
          <div className="flex min-h-12 items-center gap-1 rounded-xl border border-border/70 bg-bg/70 px-3">
            <span className="text-sm font-black text-secondary">@</span>
            <input
              value={username}
              onChange={(e) =>
                setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 20))
              }
              className="min-w-0 flex-1 bg-transparent text-sm font-black text-text outline-none"
              placeholder="handle"
              autoComplete="username"
              maxLength={20}
              dir="ltr"
            />
          </div>
        </label>

        {error ? (
          <p className="mt-3 text-[12px] font-bold text-danger" role="alert">
            {error}
          </p>
        ) : null}

        <EmeraldButton
          className="mt-5 min-h-12 w-full"
          disabled={busy || displayName.trim().length < 2}
          onClick={() => void save()}
        >
          {busy ? "در حال ذخیره…" : "ادامه · برو خانه"}
        </EmeraldButton>
        <DarkButton className="mt-2 min-h-11 w-full text-xs" disabled={busy} onClick={() => void skip()}>
          بعداً · فعلاً رد شو
        </DarkButton>
      </section>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm font-bold text-secondary">
          …
        </div>
      }
    >
      <OnboardingForm />
    </Suspense>
  );
}
