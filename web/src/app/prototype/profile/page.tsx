"use client";

/**
 * Ship profile — holographic player card + compact career strip.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DarkButton } from "@/components/prototype/ui";
import { VaultPanel } from "@/components/prototype/VaultPanel";
import {
  ProfileEditSheet,
  type ProfileEditValues,
} from "@/components/prototype/ProfileEditSheet";
import ProfileCard from "@/components/farsify/profile-card";
import { demoPlayer } from "@/lib/prototype-data";
import { avatarSrcResolved } from "@/lib/avatars";
import { sampleShowcaseBadges } from "@/lib/badges";
import { leagueFromRating, leagueLabelFa } from "@/lib/league";
import { faNum, faPercent, faRatio } from "@/lib/fa-num";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";
import { BadgeMedal } from "@/components/prototype/BadgeMedal";

type ProfileUser = {
  displayName: string;
  username: string | null;
  avatarKey: string | null;
  level: number;
  xp: number;
  xpNext: number;
  ratingClassic: number;
  soloBestScore: number;
  league: string;
  coin: number;
  fan: number;
  money: number;
};

type CategoryStat = {
  categoryId: string;
  slug: string;
  titleFa: string;
  correctCount: number;
  attemptCount: number;
  roundsPlayed: number;
  roundsWon: number;
  accuracyPct: number;
};

type ClubBadge = {
  tierCode: string;
  titleFa: string;
  khan?: number | null;
  badgeKey?: string;
  clubSlug: string;
  clubTitleFa: string;
  unlockedAt: string;
};

function fallbackUser(): ProfileUser {
  return {
    displayName: demoPlayer.displayName,
    username: demoPlayer.username.replace(/^@/, ""),
    avatarKey: null,
    level: demoPlayer.level,
    xp: demoPlayer.xp,
    xpNext: demoPlayer.xpNext,
    ratingClassic: demoPlayer.rating,
    soloBestScore: demoPlayer.classicRecord,
    league: demoPlayer.league,
    coin: demoPlayer.coin,
    fan: demoPlayer.fan,
    money: demoPlayer.money,
  };
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [categoryStats, setCategoryStats] = useState<CategoryStat[]>([]);
  const [clubBadges, setClubBadges] = useState<ClubBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [catsOpen, setCatsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/profile");
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        user?: {
          displayName: string;
          username: string | null;
          avatarKey: string | null;
          level: number;
          xp: number;
          xpNext?: number;
          ratingClassic: number;
          soloBestScore: number;
          league?: string;
          coin: number;
          fan: number;
          money: number;
        };
        categoryStats?: CategoryStat[];
        clubBadges?: ClubBadge[];
      };
      if (res.status === 401) {
        router.replace("/prototype/login?next=/prototype/profile");
        return;
      }
      if (!res.ok || !data.ok || !data.user) {
        setError(data.error || "بارگذاری پروفایل ناموفق");
        setUser(fallbackUser());
        setCategoryStats([]);
        setClubBadges([]);
        return;
      }
      const u = data.user;
      setUser({
        displayName: u.displayName,
        username: u.username,
        avatarKey: u.avatarKey,
        level: u.level,
        xp: u.xp,
        xpNext: u.xpNext ?? xpToNextLevel(u.xp, DEFAULT_XP_PER_LEVEL),
        ratingClassic: u.ratingClassic,
        soloBestScore: u.soloBestScore,
        league: u.league ?? leagueFromRating(u.ratingClassic),
        coin: u.coin,
        fan: u.fan,
        money: u.money,
      });
      setCategoryStats(Array.isArray(data.categoryStats) ? data.categoryStats : []);
      setClubBadges(Array.isArray(data.clubBadges) ? data.clubBadges : []);
      setError("");
    } catch {
      setError("اتصال برقرار نشد");
      setUser(fallbackUser());
      setCategoryStats([]);
      setClubBadges([]);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const view = user;
  const xpPct = view
    ? Math.min(100, Math.round((view.xp / Math.max(view.xpNext, 1)) * 100))
    : 0;
  const xpLeft = view ? Math.max(0, view.xpNext - view.xp) : 0;
  const nextLevel = view ? view.level + 1 : 1;
  const winRate = Math.round(
    (demoPlayer.wins / Math.max(demoPlayer.wins + demoPlayer.losses, 1)) * 100,
  );
  const handleClean = view?.username?.replace(/^@/, "") || "player";
  const avatarUrl = view
    ? avatarSrcResolved(view.avatarKey, view.displayName || handleClean)
    : "";
  const cardTitle = view
    ? `${leagueLabelFa(view.league)} · سطح ${view.level.toLocaleString("fa-IR")}`
    : "";

  const rankedCats = useMemo(() => {
    return [...categoryStats].sort((a, b) => {
      const scoreA = a.roundsWon * 3 + a.accuracyPct + a.attemptCount;
      const scoreB = b.roundsWon * 3 + b.accuracyPct + b.attemptCount;
      return scoreB - scoreA;
    });
  }, [categoryStats]);

  const visibleCats = catsOpen ? rankedCats : rankedCats.slice(0, 3);

  const editInitial = useMemo<ProfileEditValues>(
    () => ({
      displayName: view?.displayName ?? "",
      username: view?.username?.replace(/^@/, "") ?? "",
      avatarKey: view?.avatarKey ?? null,
    }),
    [view?.displayName, view?.username, view?.avatarKey],
  );

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    router.push("/prototype/login");
  }

  async function saveProfile(values: ProfileEditValues) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: values.displayName,
          username: values.username,
          avatarKey: values.avatarKey,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        user?: {
          displayName: string;
          username: string | null;
          avatarKey: string | null;
          level: number;
          xp: number;
          ratingClassic: number;
          soloBestScore: number;
          league?: string;
          coin?: number;
          fan?: number;
          money?: number;
        };
      };
      if (!res.ok || !data.ok || !data.user) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      setUser((prev) => ({
        displayName: data.user!.displayName,
        username: data.user!.username,
        avatarKey: data.user!.avatarKey,
        level: data.user!.level,
        xp: data.user!.xp,
        xpNext: prev?.xpNext ?? xpToNextLevel(data.user!.xp, DEFAULT_XP_PER_LEVEL),
        ratingClassic: data.user!.ratingClassic,
        soloBestScore: data.user!.soloBestScore,
        league: data.user!.league ?? leagueFromRating(data.user!.ratingClassic),
        coin: data.user!.coin ?? prev?.coin ?? 0,
        fan: data.user!.fan ?? prev?.fan ?? 0,
        money: data.user!.money ?? prev?.money ?? 0,
      }));
      setEditOpen(false);
      setToast("پروفایل ذخیره شد");
      window.dispatchEvent(new Event("footballica-profile-updated"));
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  if (!view) {
    return (
      <div className="space-y-3 pb-2" aria-busy="true">
        <div className="mx-auto h-72 w-full max-w-88 animate-pulse rounded-[28px] border border-border/40 bg-elevated/40" />
        <div className="h-20 animate-pulse rounded-2xl border border-border/40 bg-elevated/30" />
      </div>
    );
  }

  return (
    <div className="profile-ship space-y-2.5 pb-2">
      {toast ? (
        <div className="rounded-xl border border-primary/40 bg-primary/15 px-3 py-2 text-center text-[11px] font-black text-primary">
          {toast}
        </div>
      ) : null}

      <section className="profile2-card-stage" aria-labelledby="profile-name">
        <h1 id="profile-name" className="sr-only">
          {view.displayName}
        </h1>
        <ProfileCard
          className="profile2-player-card mx-auto"
          avatarUrl={avatarUrl}
          miniAvatarUrl={avatarUrl}
          name={view.displayName}
          title={cardTitle}
          handle={handleClean}
          status={`رتبه ${view.ratingClassic.toLocaleString("fa-IR")} · آنلاین`}
          statusColor="#69dda0"
          contactText="ویرایش"
          onContactClick={() => {
            setError("");
            setEditOpen(true);
          }}
          theme="dark"
          backdropColor="#1a5c40"
          radius={18}
          holo={0.8}
          glare={0.55}
          enableTilt
          tiltStrength={12}
          parallax={8}
          enableMobileTilt
          autoPreview={false}
          intro
        />
      </section>

      <section
        aria-label="کارنامه و سطح"
        className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-2.5"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-black text-xp">
            {xpLeft > 0
              ? `تا سطح ${nextLevel.toLocaleString("fa-IR")}`
              : "آماده ارتقا سطح"}
          </span>
          <div className="flex items-center gap-2">
            <span className="num-fa text-[10px] font-bold text-secondary">
              {xpPct.toLocaleString("fa-IR")}٪
            </span>
            <Link href="/prototype/rankings2" className="text-[10px] font-black text-rating">
              رتبه
            </Link>
          </div>
        </div>
        <div
          className="mb-2.5 h-1.5 overflow-hidden rounded-full bg-bg"
          aria-label={`پیشرفت سطح ${xpPct} درصد`}
        >
          <div
            className="h-full rounded-full bg-linear-to-l from-xp to-[#9F82E8]"
            style={{ width: `${xpPct}%` }}
          />
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            {
              label: "نتیجه",
              value: `${demoPlayer.wins.toLocaleString("fa-IR")}–${demoPlayer.losses.toLocaleString("fa-IR")}`,
              color: "text-text",
            },
            {
              label: "برد",
              value: `${winRate.toLocaleString("fa-IR")}٪`,
              color: "text-primary",
            },
            {
              label: "رکورد",
              value: view.soloBestScore.toLocaleString("fa-IR"),
              color: "text-coin",
            },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-bg/50 px-1 py-1.5 text-center">
              <div className={`text-[13px] font-black tabular-nums leading-none ${stat.color}`}>
                {stat.value}
              </div>
              <div className="mt-1 text-[9px] font-bold text-secondary">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-label="ویترین بج باشگاه"
        className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-2.5"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-black text-text">ویترین بج</h2>
          <Link href="/prototype/clubs" className="text-[11px] font-black text-coin">
            مسیر باشگاه
          </Link>
        </div>
        {clubBadges.length === 0 ? (
          <>
            <p className="profile-vitrin-empty-hint">
              نمونه بج‌ها — با رد کردن خان‌های مسیر باشگاه آنلاک می‌شن
            </p>
            <div className="badge-vitrin" role="list">
              {sampleShowcaseBadges().map((b) => (
                <div key={b.key} role="listitem">
                  <BadgeMedal
                    badgeKey={b.key}
                    titleFa={b.titleFa}
                    subtitleFa={b.rarityFa}
                    locked
                    size="sm"
                  />
                </div>
              ))}
            </div>
            <Link
              href="/prototype/clubs"
              className="mt-2.5 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-coin/40 bg-coin/12 px-3 text-[11px] font-black text-coin"
            >
              شروع مسیر باشگاه
            </Link>
          </>
        ) : (
          <div className="badge-vitrin" role="list">
            {clubBadges.map((b) => (
              <div key={`${b.clubSlug}-${b.tierCode}-${b.unlockedAt}`} role="listitem">
                <BadgeMedal
                  badgeKey={b.badgeKey}
                  tierCode={b.tierCode}
                  khan={b.khan}
                  titleFa={b.titleFa}
                  subtitleFa={b.clubTitleFa}
                  size="md"
                />
              </div>
            ))}
            {sampleShowcaseBadges()
              .filter((s) => !clubBadges.some((u) => u.badgeKey === s.key))
              .slice(0, 6)
              .map((b) => (
                <div key={`sample-${b.key}`} role="listitem">
                  <BadgeMedal
                    badgeKey={b.key}
                    titleFa={b.titleFa}
                    subtitleFa="قفل"
                    locked
                    size="sm"
                  />
                </div>
              ))}
          </div>
        )}
      </section>

      <section aria-label="آمار دسته‌ها" className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-2.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-black text-text">قدرت دسته‌ها</h2>
          <Link href="/prototype/arena?mode=tactical" className="text-[11px] font-black text-primary">
            تاکتیک
          </Link>
        </div>

        {loading ? (
          <div className="space-y-1.5" aria-hidden>
            <div className="h-10 animate-pulse rounded-xl bg-elevated/40" />
            <div className="h-10 animate-pulse rounded-xl bg-elevated/30" />
          </div>
        ) : rankedCats.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/55 bg-bg/30 px-3 py-3 text-center">
            <p className="text-[12px] font-black text-text">هنوز آمار دسته‌ای نداری</p>
            <Link
              href="/prototype/arena?mode=tactical"
              className="mt-2 inline-flex min-h-10 items-center rounded-xl border border-primary/40 bg-primary/12 px-3 text-[11px] font-black text-primary"
            >
              شروع تاکتیک
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-1">
              {visibleCats.map((stat) => {
                const hot = stat.roundsWon > 0 || stat.accuracyPct >= 60;
                return (
                  <div
                    key={stat.categoryId}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                      hot
                        ? "border-primary/30 bg-primary/8"
                        : "border-border/40 bg-bg/30"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-black text-text">
                        {stat.titleFa}
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold text-secondary">
                        <span className="num-fa text-text">
                          {stat.attemptCount > 0
                            ? faRatio(stat.correctCount, stat.attemptCount)
                            : faNum(stat.correctCount)}
                        </span>
                        {" درست · "}
                        <span className="num-fa text-primary">{faNum(stat.roundsWon)}</span>
                        {" برد"}
                      </div>
                    </div>
                    <div className="shrink-0 text-end">
                      <div className="num-fa text-[12px] font-black text-coin">
                        {faPercent(stat.accuracyPct)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {rankedCats.length > 3 ? (
              <button
                type="button"
                onClick={() => setCatsOpen((v) => !v)}
                className="mt-1.5 w-full py-1.5 text-[11px] font-black text-secondary"
              >
                {catsOpen
                  ? "بستن"
                  : `همه · ${faNum(rankedCats.length)} دسته`}
              </button>
            ) : null}
          </>
        )}
      </section>

      <VaultPanel startCollapsed />

      <Link
        href="/prototype/roadmap"
        className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-border/55 bg-bg/40 px-3.5 py-2.5"
      >
        <div className="min-w-0">
          <div className="text-[13px] font-black text-text">نقشه راه</div>
          <div className="mt-0.5 text-[10px] font-bold text-secondary">
            نسخه فعلی در برابر ایده‌های بعدی · مسیر محصول
          </div>
        </div>
        <span className="shrink-0 text-[12px] font-black text-primary" aria-hidden>
          ←
        </span>
      </Link>

      <DarkButton
        onClick={logout}
        className="h-9 w-full border-danger/25 text-xs text-danger/80"
      >
        خروج از حساب
      </DarkButton>

      <ProfileEditSheet
        open={editOpen}
        initial={editInitial}
        busy={busy}
        error={error}
        onClose={() => {
          if (!busy) setEditOpen(false);
        }}
        onSave={(values) => void saveProfile(values)}
      />
    </div>
  );
}
