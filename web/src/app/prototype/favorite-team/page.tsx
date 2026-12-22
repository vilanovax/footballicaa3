"use client";

/**
 * Favorite-team picker for players who already finished identity onboarding.
 * Saves one or more clubs, completes the favorite-club mission, then returns.
 */

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { EmeraldButton, DarkButton } from "@/components/prototype/ui";
import { FavoriteTeamPicker } from "@/components/prototype/FavoriteTeamPicker";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { POPULAR_FAVORITE_TEAMS } from "@/lib/onboarding-constants";

function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/prototype/missions2";
  }
  if (raw.startsWith("/prototype/favorite-team") || raw.startsWith("/prototype/login")) {
    return "/prototype/missions2";
  }
  return raw;
}

function FavoriteTeamForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNext(params.get("next"));
  const { player, ready } = useLivePlayer();

  const [favoriteClubSlugs, setFavoriteClubSlugs] = useState<string[]>([]);
  const [clubOptions, setClubOptions] = useState<
    Array<{ slug: string; titleFa: string }>
  >(() => POPULAR_FAVORITE_TEAMS.map((t) => ({ ...t })));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!player) {
      router.replace(
        `/prototype/login?next=${encodeURIComponent(`/prototype/favorite-team?next=${nextPath}`)}`,
      );
      return;
    }
    if (player.needsOnboarding) {
      router.replace(
        `/prototype/onboarding?next=${encodeURIComponent(`/prototype/favorite-team?next=${nextPath}`)}`,
      );
    }
  }, [ready, player, router, nextPath]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/profile", { cache: "no-store" });
        if (res.status === 401) return;
        const data = (await res.json()) as {
          ok?: boolean;
          user?: {
            favoriteClubSlug?: string | null;
            favoriteClubSlugs?: string[];
            favoriteTeams?: Array<{ slug: string; titleFa: string }>;
          };
        };
        if (!cancelled && res.ok && data.ok) {
          const slugs =
            data.user?.favoriteClubSlugs?.length
              ? data.user.favoriteClubSlugs
              : data.user?.favoriteClubSlug
                ? [data.user.favoriteClubSlug]
                : [];
          setFavoriteClubSlugs(slugs);
          if (data.user?.favoriteTeams?.length) {
            setClubOptions((prev) => {
              const next = [...prev];
              for (const team of data.user!.favoriteTeams!) {
                if (!next.some((item) => item.slug === team.slug)) next.push(team);
              }
              return next;
            });
          }
        }
      } catch {
        /* picker still works with an empty selection */
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/favorite-teams", { cache: "no-store" });
        const data = (await res.json()) as {
          ok?: boolean;
          teams?: Array<{ slug: string; titleFa: string }>;
        };
        if (cancelled || !res.ok || !data.ok || !data.teams?.length) return;
        setClubOptions((prev) => {
          const next = [...data.teams!];
          for (const team of prev) {
            if (!next.some((item) => item.slug === team.slug)) next.push(team);
          }
          return next;
        });
      } catch {
        /* keep curated list */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveTeam() {
    if (favoriteClubSlugs.length === 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favoriteClubSlugs }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "ذخیره نشد");
        return;
      }
      window.dispatchEvent(new Event("footballica-profile-updated"));
      window.location.assign(nextPath);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  if (!ready || !player || player.needsOnboarding || !loaded) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm font-bold text-secondary">
        …
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-4 pb-8 pt-4">
      <section className="rounded-[22px] border border-border/55 bg-linear-to-b from-[#1c2a3c]/95 to-[#121c28] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
        <p className="text-[11px] font-black text-primary">تیم محبوب</p>
        <h1 className="mt-1 font-display text-2xl font-black text-text">
          طرفدار کدوم تیم‌هایی؟
        </h1>
        <p className="mt-2 text-[12px] font-bold leading-relaxed text-secondary">
          می‌تونی چند تیم انتخاب کنی. برای مأموریت تیم محبوب و مسیر باشگاه استفاده می‌شه.
        </p>

        <FavoriteTeamPicker
          options={clubOptions}
          selected={favoriteClubSlugs}
          onToggle={(slug) =>
            setFavoriteClubSlugs((prev) =>
              prev.includes(slug)
                ? prev.filter((item) => item !== slug)
                : prev.length >= 10
                  ? prev
                  : [...prev, slug],
            )
          }
        />

        {error ? (
          <p className="mt-3 text-[12px] font-bold text-danger" role="alert">
            {error}
          </p>
        ) : null}

        <EmeraldButton
          className="mt-5 min-h-12 w-full"
          disabled={busy || favoriteClubSlugs.length === 0}
          onClick={() => void saveTeam()}
        >
          {busy
            ? "در حال ذخیره…"
            : favoriteClubSlugs.length > 0
              ? "ذخیره تیم‌ها"
              : "حداقل یک تیم انتخاب کن"}
        </EmeraldButton>
        <DarkButton
          className="mt-2 min-h-11 w-full text-xs"
          disabled={busy}
          href={nextPath}
        >
          برگشت
        </DarkButton>
      </section>
    </div>
  );
}

export default function FavoriteTeamPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm font-bold text-secondary">
          …
        </div>
      }
    >
      <FavoriteTeamForm />
    </Suspense>
  );
}
