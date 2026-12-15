"use client";

/**
 * Identity onboarding — name + avatar, then optional favorite team.
 * Continues into first official solo match.
 */

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/prototype/BrandLogo";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import { EmeraldButton, DarkButton } from "@/components/prototype/ui";
import {
  useLivePlayer,
  type LivePlayer,
} from "@/components/prototype/LivePlayerContext";
import { AVATAR_OPTIONS } from "@/lib/avatars";
import { leagueFromRating, leagueLabelFa } from "@/lib/league";
import {
  FIRST_OFFICIAL_MATCH_HREF,
  ONBOARDING_AVATAR_KEYS,
  POPULAR_FAVORITE_TEAMS,
} from "@/lib/onboarding-constants";
import { isPlaceholderDisplayName } from "@/lib/phone-mask";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";
import { faNum } from "@/lib/fa-num";

export const ONBOARDING_SKIP_KEY = "footballica.onboarding.skip";

function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return FIRST_OFFICIAL_MATCH_HREF;
  }
  if (raw.startsWith("/prototype/onboarding")) return FIRST_OFFICIAL_MATCH_HREF;
  if (raw === "/prototype/home2") return FIRST_OFFICIAL_MATCH_HREF;
  return raw;
}

const AVATAR_PICKS = AVATAR_OPTIONS.filter((o) =>
  (ONBOARDING_AVATAR_KEYS as readonly string[]).includes(o.key),
);

function OnboardingForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNext(params.get("next"));
  const { player, ready, refresh, applyPlayer } = useLivePlayer();

  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarKey, setAvatarKey] = useState<string | null>(null);
  const [favoriteClubSlug, setFavoriteClubSlug] = useState<string | null>(null);
  const [clubOptions, setClubOptions] = useState<
    Array<{ slug: string; titleFa: string }>
  >(() => POPULAR_FAVORITE_TEAMS.map((t) => ({ ...t })));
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
      return;
    }
    if (player.avatarKey) setAvatarKey(player.avatarKey);
  }, [ready, player, router, nextPath, done]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/clubs?market=IR&locale=fa", { cache: "no-store" });
        const data = (await res.json()) as {
          ok?: boolean;
          clubs?: Array<{ slug: string; titleFa: string }>;
        };
        if (cancelled || !res.ok || !data.ok || !data.clubs?.length) return;
        const bySlug = new Map(data.clubs.map((c) => [c.slug, c.titleFa]));
        const merged: Array<{ slug: string; titleFa: string }> = [];
        for (const pop of POPULAR_FAVORITE_TEAMS) {
          merged.push({
            slug: pop.slug,
            titleFa: bySlug.get(pop.slug) ?? pop.titleFa,
          });
        }
        for (const c of data.clubs) {
          if (merged.some((m) => m.slug === c.slug)) continue;
          if (merged.length >= 12) break;
          merged.push({ slug: c.slug, titleFa: c.titleFa });
        }
        setClubOptions(merged);
      } catch {
        /* keep curated list */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const previewName = displayName.trim() || "بازیکن";

  const stepLabel = useMemo(
    () => `مرحله ${faNum(step)} از ${faNum(2)}`,
    [step],
  );

  async function persistAndGo(opts: {
    name: string;
    username: string;
    avatarKey: string | null;
    favoriteClubSlug: string | null;
  }) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: opts.name,
          username: opts.username,
          avatarKey: opts.avatarKey,
          favoriteClubSlug: opts.favoriteClubSlug,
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

  function goStep2() {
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
    setStep(2);
  }

  async function finish(skipTeam: boolean) {
    const name = displayName.trim();
    await persistAndGo({
      name,
      username: username.trim(),
      avatarKey,
      favoriteClubSlug: skipTeam ? null : favoriteClubSlug,
    });
  }

  async function skipAll() {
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
      window.location.assign("/prototype/home2");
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
      <div className="mb-5 flex justify-center">
        <BrandLogo href="/prototype/home2" height={36} />
      </div>

      <section className="rounded-[22px] border border-border/55 bg-linear-to-b from-[#1c2a3c]/95 to-[#121c28] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
        <p className="text-[11px] font-black text-primary">{stepLabel}</p>

        {step === 1 ? (
          <>
            <h1 className="mt-1 font-display text-2xl font-black text-text">
              بازیکنت رو بساز
            </h1>
            <p className="mt-2 text-[12px] font-bold leading-relaxed text-secondary">
              نام و آواتار را برای رتبه و دوئل تنظیم کن.
            </p>

            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-border/45 bg-bg/35 p-3">
              <PlayerAvatar name={previewName} avatarKey={avatarKey} size="lg" />
              <div className="min-w-0">
                <div className="truncate text-sm font-black text-text">{previewName}</div>
                <div className="truncate text-[11px] font-bold text-secondary">
                  {username.trim() ? `@${username.trim()}` : "پیش‌نمایش پروفایل"}
                </div>
              </div>
            </div>

            <label className="mt-4 block">
              <span className="mb-1.5 block text-[11px] font-black text-secondary">
                نام نمایشی
              </span>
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
                    setUsername(
                      e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 20),
                    )
                  }
                  className="min-w-0 flex-1 bg-transparent text-sm font-black text-text outline-none"
                  placeholder="مثلاً ramtin_fc"
                  autoComplete="username"
                  maxLength={20}
                  dir="ltr"
                />
              </div>
            </label>

            <div className="mt-4">
              <span className="mb-1.5 block text-[11px] font-black text-secondary">آواتار</span>
              <div className="grid grid-cols-4 gap-2">
                {AVATAR_PICKS.map((opt) => {
                  const selected = avatarKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      title={opt.label}
                      onClick={() => setAvatarKey(opt.key)}
                      className={`relative overflow-hidden rounded-2xl border-2 transition active:scale-[0.97] ${
                        selected
                          ? "border-primary shadow-[0_0_14px_rgba(105,221,160,0.35)]"
                          : "border-border/45 opacity-90"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={opt.src}
                        alt={opt.label}
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {error ? (
              <p className="mt-3 text-[12px] font-bold text-danger" role="alert">
                {error}
              </p>
            ) : null}

            <EmeraldButton
              className="mt-5 min-h-12 w-full"
              disabled={busy || displayName.trim().length < 2}
              onClick={goStep2}
            >
              ادامه
            </EmeraldButton>
            <DarkButton
              className="mt-2 min-h-11 w-full text-xs"
              disabled={busy}
              onClick={() => void skipAll()}
            >
              بعداً · فعلاً رد شو
            </DarkButton>
          </>
        ) : (
          <>
            <h1 className="mt-1 font-display text-2xl font-black text-text">
              طرفدار کدوم تیمی؟
            </h1>
            <p className="mt-2 text-[12px] font-bold leading-relaxed text-secondary">
              اختیاریه — بعداً برای مسیر باشگاه و چالش‌های هواداری استفاده می‌شه.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {clubOptions.map((club) => {
                const selected = favoriteClubSlug === club.slug;
                return (
                  <button
                    key={club.slug}
                    type="button"
                    onClick={() =>
                      setFavoriteClubSlug((prev) =>
                        prev === club.slug ? null : club.slug,
                      )
                    }
                    className={`min-h-12 rounded-xl border px-3 text-sm font-black transition ${
                      selected
                        ? "border-primary/70 bg-primary/15 text-primary"
                        : "border-border/60 bg-bg/50 text-text"
                    }`}
                  >
                    {club.titleFa}
                  </button>
                );
              })}
            </div>

            {error ? (
              <p className="mt-3 text-[12px] font-bold text-danger" role="alert">
                {error}
              </p>
            ) : null}

            <EmeraldButton
              className="mt-5 min-h-12 w-full"
              disabled={busy}
              onClick={() => void finish(false)}
            >
              {busy ? "در حال ذخیره…" : "شروع فوتبالیکا"}
            </EmeraldButton>
            <DarkButton
              className="mt-2 min-h-11 w-full text-xs"
              disabled={busy}
              onClick={() => void finish(true)}
            >
              بعداً انتخاب می‌کنم
            </DarkButton>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError("");
                setStep(1);
              }}
              className="mt-3 w-full text-center text-[11px] font-bold text-secondary"
            >
              بازگشت به نام و آواتار
            </button>
          </>
        )}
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
