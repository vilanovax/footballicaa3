"use client";

/**
 * First-run identity — pick a display name (and optional @handle) before lobby.
 */

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/prototype/BrandLogo";
import { EmeraldButton, DarkButton } from "@/components/prototype/ui";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";

function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/prototype/home2";
  if (raw.startsWith("/prototype/onboarding")) return "/prototype/home2";
  return raw;
}

function OnboardingForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNext(params.get("next"));
  const { player, ready, refresh } = useLivePlayer();

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!player) {
      router.replace(`/prototype/login?next=${encodeURIComponent("/prototype/onboarding")}`);
      return;
    }
    if (!player.needsOnboarding) {
      router.replace(nextPath);
      return;
    }
    if (!displayName && player.displayName) {
      setDisplayName(player.displayName.replace(/^بازیکن\s*/u, "").trim() || "");
    }
  }, [ready, player, router, nextPath, displayName]);

  async function save() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          username: username.trim() || "",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "ذخیره نشد");
        return;
      }
      await refresh();
      window.dispatchEvent(new Event("footballica-profile-updated"));
      router.replace(nextPath);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  function skip() {
    router.replace(nextPath);
  }

  if (!ready || !player?.needsOnboarding) {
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
          قبل از سوت اول، یک نام نمایشی انتخاب کن تا توی رتبه و نتیجه خام «بازیکن»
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
        <DarkButton className="mt-2 min-h-11 w-full text-xs" disabled={busy} onClick={skip}>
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
