"use client";

/**
 * Ship profile — holographic player card + compact career strip.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { VaultPanel } from "@/components/prototype/VaultPanel";
import {
  ProfileEditSheet,
  type ProfileEditValues,
} from "@/components/prototype/ProfileEditSheet";
import ProfileCard from "@/components/farsify/profile-card";
import { avatarSrcResolved } from "@/lib/avatars";
import { sampleShowcaseBadges } from "@/lib/badges";
import { POPULAR_FAVORITE_TEAMS } from "@/lib/onboarding-constants";
import { leagueFromRating, leagueLabelFa } from "@/lib/league";
import { faNum, faPercent, faRatio } from "@/lib/fa-num";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";
import { BadgeMedal } from "@/components/prototype/BadgeMedal";
import { usePlayerPrefs } from "@/hooks/usePlayerPrefs";
import { shouldReduceMotion } from "@/lib/player-prefs";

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
  favoriteClubSlug: string | null;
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

export default function ProfilePage() {
  const router = useRouter();
  const { prefs } = usePlayerPrefs();
  const cardReduceMotion = shouldReduceMotion(prefs);
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [categoryStats, setCategoryStats] = useState<CategoryStat[]>([]);
  const [clubBadges, setClubBadges] = useState<ClubBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [catsOpen, setCatsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [favoriteClubTitle, setFavoriteClubTitle] = useState<string | null>(null);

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
          favoriteClubSlug?: string | null;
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
        setUser(null);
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
        favoriteClubSlug: u.favoriteClubSlug ?? null,
      });
      setCategoryStats(Array.isArray(data.categoryStats) ? data.categoryStats : []);
      setClubBadges(Array.isArray(data.clubBadges) ? data.clubBadges : []);
      const slug = u.favoriteClubSlug ?? null;
      const popular = slug
        ? POPULAR_FAVORITE_TEAMS.find((t) => t.slug === slug)?.titleFa
        : null;
      setFavoriteClubTitle(popular ?? null);
      if (slug && !popular) {
        void fetch("/api/clubs?market=IR&locale=fa", { cache: "no-store" })
          .then((clubRes) => clubRes.json())
          .then((clubData: { clubs?: Array<{ slug: string; titleFa: string }> }) => {
            const title = clubData.clubs?.find((c) => c.slug === slug)?.titleFa;
            if (title) setFavoriteClubTitle(title);
          })
          .catch(() => undefined);
      }
      setError("");
    } catch {
      setError("اتصال برقرار نشد");
      setUser(null);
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
  const handleClean = view?.username?.replace(/^@/, "") || "";
  const avatarUrl = view
    ? avatarSrcResolved(view.avatarKey, view.displayName || handleClean || "بازیکن")
    : "";
  const cardTitle = view
    ? `${leagueLabelFa(view.league)} · سطح ${view.level.toLocaleString("fa-IR")}`
    : "";

  /** Strongest categories for the showcase list. */
  const rankedCats = useMemo(() => {
    return [...categoryStats].sort((a, b) => {
      const scoreA = a.roundsWon * 3 + a.accuracyPct + a.attemptCount;
      const scoreB = b.roundsWon * 3 + b.accuracyPct + b.attemptCount;
      return scoreB - scoreA;
    });
  }, [categoryStats]);

  const visibleCats = catsOpen ? rankedCats : rankedCats.slice(0, 3);

  /** Weakest practiced category → next solo drill. */
  const practiceCat = useMemo(() => {
    const withAttempts = categoryStats.filter((c) => c.attemptCount > 0);
    if (withAttempts.length === 0) return null;
    const solid = withAttempts.filter((c) => c.attemptCount >= 5);
    const pool = solid.length > 0 ? solid : withAttempts;
    return [...pool].sort(
      (a, b) => a.accuracyPct - b.accuracyPct || b.attemptCount - a.attemptCount,
    )[0] ?? null;
  }, [categoryStats]);

  const editInitial = useMemo<ProfileEditValues>(
    () => ({
      displayName: view?.displayName ?? "",
      username: view?.username?.replace(/^@/, "") ?? "",
      avatarKey: view?.avatarKey ?? null,
    }),
    [view?.displayName, view?.username, view?.avatarKey],
  );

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
          favoriteClubSlug?: string | null;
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
        favoriteClubSlug: data.user!.favoriteClubSlug ?? prev?.favoriteClubSlug ?? null,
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
    if (!loading && error) {
      return (
        <div className="space-y-3 pb-2">
          <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-center text-[12px] font-bold text-danger">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="flex h-11 w-full items-center justify-center rounded-xl border border-border/50 bg-bg/40 text-[13px] font-black text-text"
          >
            تلاش دوباره
          </button>
        </div>
      );
    }
    return (
      <div className="space-y-3 pb-2" aria-busy="true">
        <div className="mx-auto h-44 w-full max-w-80 animate-pulse rounded-[28px] border border-border/40 bg-elevated/40" />
        <div className="h-20 animate-pulse rounded-2xl border border-border/40 bg-elevated/30" />
        <div className="h-24 animate-pulse rounded-2xl border border-border/40 bg-elevated/25" />
      </div>
    );
  }

  const practiceHref = practiceCat
    ? `/prototype/arena?mode=solo&cat=${encodeURIComponent(practiceCat.slug)}`
    : "/prototype/solo";

  return (
    <div className="profile-ship space-y-2.5 pb-2">
      {toast ? (
        <div className="rounded-xl border border-primary/40 bg-primary/15 px-3 py-2 text-center text-[11px] font-black text-primary">
          {toast}
        </div>
      ) : null}

      <section className="profile2-card-stage" aria-label="کارت بازیکن">
        <ProfileCard
          className="profile2-player-card mx-auto"
          avatarUrl={avatarUrl}
          name={view.displayName}
          title={cardTitle}
          handle={handleClean}
          status={`امتیاز ${faNum(view.ratingClassic)}`}
          statusColor="#69dda0"
          contactText="ویرایش"
          contactIconSrc="/icons/edit.png"
          onContactClick={() => {
            setError("");
            setEditOpen(true);
          }}
          theme="dark"
          backdropColor="#1a5c40"
          radius={18}
          holo={0.8}
          glare={0.55}
          enableTilt={!cardReduceMotion}
          tiltStrength={10}
          parallax={cardReduceMotion ? 0 : 6}
          enableMobileTilt={!cardReduceMotion}
          autoPreview={false}
          intro={!cardReduceMotion}
        />
      </section>

      {practiceCat ? (
        <section
          aria-label="تمرین پیشنهادی"
          className="rounded-2xl border border-primary/35 bg-primary/10 px-3 py-2.5"
        >
          <p className="text-[10px] font-black text-primary">تمرین پیشنهادی</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-black text-text">{practiceCat.titleFa}</p>
              <p className="text-[10px] font-bold text-secondary">
                دقت {faPercent(practiceCat.accuracyPct)} ·{" "}
                {faRatio(practiceCat.correctCount, practiceCat.attemptCount)} درست
              </p>
            </div>
            <Link
              href={practiceHref}
              className="shrink-0 rounded-full border border-primary/45 bg-primary/20 px-3 py-1.5 text-[11px] font-black text-primary"
            >
              تمرین موضوعی
            </Link>
          </div>
        </section>
      ) : null}

      <VaultPanel startCollapsed />

      <section
        aria-label="تیم محبوب"
        className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-black text-text">تیم محبوب</p>
            <p className="truncate text-[12px] font-bold text-secondary">
              {view.favoriteClubSlug
                ? (favoriteClubTitle ?? "تیم انتخاب‌شده")
                : "هنوز تیمی انتخاب نشده"}
            </p>
          </div>
          <Link
            href="/prototype/favorite-team?next=/prototype/profile"
            className="shrink-0 rounded-full border border-primary/45 bg-primary/20 px-3 py-1.5 text-[11px] font-black text-primary"
          >
            {view.favoriteClubSlug ? "تغییر" : "انتخاب تیم"}
          </Link>
        </div>
      </section>

      <section
        aria-label="کارنامه و سطح"
        className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-2.5"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-black text-xp">
            {xpLeft > 0 ? `تا سطح ${faNum(nextLevel)}` : "آماده ارتقا سطح"}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-secondary">
              {faNum(xpPct)}٪ تجربه
            </span>
            <Link href="/prototype/rankings2" className="text-[10px] font-black text-rating">
              جدول رتبه
            </Link>
          </div>
        </div>
        <div
          className="mb-2.5 h-1.5 overflow-hidden rounded-full bg-bg"
          aria-label={`پیشرفت تجربه تا سطح بعد ${xpPct} درصد`}
        >
          <div
            className="h-full rounded-full bg-linear-to-l from-xp to-[#9F82E8]"
            style={{ width: `${xpPct}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-xl bg-bg/50 px-1 py-1.5 text-center">
            <div className="text-[13px] font-black tabular-nums leading-none text-text">
              {categoryStats.length ? faNum(categoryStats.length) : "—"}
            </div>
            <div className="mt-1 text-[9px] font-bold text-secondary">دسته فعال</div>
          </div>
          <div className="rounded-xl bg-bg/50 px-1 py-1.5 text-center">
            <div className="text-[13px] font-black tabular-nums leading-none text-coin">
              {faNum(view.soloBestScore)}
            </div>
            <div className="mt-1 text-[9px] font-bold text-secondary">بهترین سولو</div>
          </div>
        </div>
      </section>

      <section
        aria-label="ویترین بج"
        className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-2.5"
      >
        <h2 className="mb-2 text-xs font-black text-text">ویترین بج</h2>
        {clubBadges.length === 0 ? (
          <>
            <p className="profile-vitrin-empty-hint">
              هنوز بج باشگاهی نداری — با خان‌های مسیر باشگاه آنلاک می‌شن
            </p>
            <div className="badge-vitrin" role="list">
              {sampleShowcaseBadges()
                .slice(0, 3)
                .map((b) => (
                  <div key={b.key} role="listitem">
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
              .slice(0, 3)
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
        <Link
          href="/prototype/clubs"
          className="mt-2.5 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-coin/40 bg-coin/12 px-3 text-[11px] font-black text-coin"
        >
          {clubBadges.length === 0 ? "شروع مسیر باشگاه" : "ادامه مسیر باشگاه"}
        </Link>
      </section>

      <section aria-label="دقت پاسخ در دسته‌ها" className="cat-power-panel">
        <span className="cat-power-pitch" aria-hidden />
        <div className="cat-power-head">
          <div className="min-w-0">
            <div className="cat-power-title">دقت پاسخ در دسته‌ها</div>
            <div className="cat-power-sub">
              {loading
                ? "در حال بارگذاری…"
                : rankedCats.length === 0
                  ? "هنوز آمار دسته‌ای نداری"
                  : `${faNum(rankedCats.length)} دسته · میانگین ${faPercent(
                      Math.round(
                        rankedCats.reduce((s, c) => s + c.accuracyPct, 0) /
                          Math.max(rankedCats.length, 1),
                      ),
                    )}`}
            </div>
          </div>
        </div>

        <div className="cat-power-body">
          {loading ? (
            <div className="space-y-1.5" aria-hidden>
              <div className="h-12 animate-pulse rounded-xl bg-elevated/40" />
              <div className="h-12 animate-pulse rounded-xl bg-elevated/30" />
            </div>
          ) : rankedCats.length === 0 ? (
            <div className="cat-power-empty">
              <p className="text-[12px] font-black text-text">هنوز آمار دسته‌ای نداری</p>
              <Link href="/prototype/solo" className="cat-power-tactic mt-2 inline-flex">
                شروع سولو موضوعی
              </Link>
            </div>
          ) : (
            <>
              {visibleCats.map((stat, idx) => {
                const hot = stat.roundsWon > 0 || stat.accuracyPct >= 60;
                const fill = Math.max(4, Math.min(100, stat.accuracyPct));
                return (
                  <div
                    key={stat.categoryId}
                    className={`cat-power-row${hot ? " is-hot" : ""}`}
                  >
                    <span className="cat-power-rank num-fa">{faNum(idx + 1)}</span>
                    <div className="min-w-0">
                      <div className="cat-power-name">{stat.titleFa}</div>
                      <div className="cat-power-meta">
                        <span className="num-fa">
                          {stat.attemptCount > 0
                            ? faRatio(stat.correctCount, stat.attemptCount)
                            : faNum(stat.correctCount)}
                        </span>
                        {" درست از سؤال · "}
                        <span className="num-fa">{faNum(stat.roundsWon)}</span>
                        {" برد"}
                      </div>
                    </div>
                    <div className="cat-power-pct num-fa">{faPercent(stat.accuracyPct)}</div>
                    <div className="cat-power-track" aria-hidden>
                      <div className="cat-power-fill" style={{ width: `${fill}%` }} />
                    </div>
                  </div>
                );
              })}
              <div className="cat-power-actions">
                {rankedCats.length > 3 ? (
                  <button
                    type="button"
                    onClick={() => setCatsOpen((v) => !v)}
                    className="cat-power-more"
                  >
                    {catsOpen ? "نمایش کمتر" : `همه · ${faNum(rankedCats.length)} دسته`}
                  </button>
                ) : (
                  <span className="flex-1" />
                )}
                <Link
                  href={
                    practiceCat
                      ? practiceHref
                      : "/prototype/arena?mode=tactical"
                  }
                  className="cat-power-tactic"
                >
                  {practiceCat ? "تمرین موضوعی" : "تاکتیک"}
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      <Link
        href="/prototype/settings"
        className="block text-center text-[11px] font-bold text-secondary"
      >
        تنظیمات حساب و خروج ←
      </Link>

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
