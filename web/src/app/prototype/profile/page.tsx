"use client";

/**
 * FINAL profile UI (Ship) — live user + edit sheet (name / username / avatar).
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DarkButton } from "@/components/prototype/ui";
import { VaultPanel } from "@/components/prototype/VaultPanel";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import {
  ProfileEditSheet,
  type ProfileEditValues,
} from "@/components/prototype/ProfileEditSheet";
import { demoPlayer } from "@/lib/prototype-data";
import { leagueFromRating } from "@/lib/league";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";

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

const trophies = [
  { id: "classic", icon: "🏅", label: "کلاسیک" },
  { id: "speed", icon: "⚡", label: "سرعت" },
  { id: "streak", icon: "🔥", label: "زنجیره ۹" },
];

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
  const [loading, setLoading] = useState(true);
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
      };
      if (res.status === 401) {
        router.replace("/prototype/login?next=/prototype/profile");
        return;
      }
      if (!res.ok || !data.ok || !data.user) {
        setError(data.error || "بارگذاری پروفایل ناموفق");
        setUser(fallbackUser());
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
      setError("");
    } catch {
      setError("اتصال برقرار نشد");
      setUser(fallbackUser());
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
  const duelSlotsLeft = Math.max(0, demoPlayer.maxDuels - demoPlayer.activeDuels);
  const usernameLabel = view?.username
    ? view.username.startsWith("@")
      ? view.username
      : `@${view.username}`
    : null;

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
        <div className="h-36 animate-pulse rounded-[24px] border border-border/40 bg-elevated/40" />
        <div className="h-24 animate-pulse rounded-2xl border border-border/40 bg-elevated/30" />
        <div className="h-20 animate-pulse rounded-2xl border border-border/40 bg-elevated/30" />
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-2">
      {toast ? (
        <div className="rounded-xl border border-primary/40 bg-primary/15 px-3 py-2 text-center text-[11px] font-black text-primary">
          {toast}
        </div>
      ) : null}

      <section
        className="hero-matchday-card relative overflow-hidden p-3.5"
        aria-labelledby="profile-name"
      >
        <div className="pointer-events-none absolute -left-10 -top-8 h-32 w-32 rounded-full bg-primary/16 blur-3xl" />
        <div className="pointer-events-none absolute -right-8 bottom-0 h-28 w-28 rounded-full bg-rating/12 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="relative shrink-0">
            <PlayerAvatar
              name={view.displayName}
              avatarKey={view.avatarKey}
              size="lg"
            />
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-md bg-xp px-1.5 py-0.5 text-[10px] font-black leading-none text-bg shadow">
              {view.level.toLocaleString("fa-IR")}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h1 id="profile-name" className="truncate text-base font-black leading-tight text-text">
              {view.displayName}
            </h1>
            <p className="mt-0.5 truncate text-[11px] font-extrabold text-primary">
              {demoPlayer.title}
            </p>
            <p className="mt-0.5 truncate text-[10px] font-bold text-secondary">
              {usernameLabel ?? "بدون یوزرنیم"}
              <span className="mx-1 text-border">·</span>
              محبوب هوادار
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <div className="rounded-xl border border-rating/45 bg-rating/10 px-2.5 py-1.5 text-center shadow-[0_0_16px_rgba(110,168,254,0.2)]">
              <div className="text-base font-black tabular-nums leading-none text-rating">
                {view.ratingClassic.toLocaleString("fa-IR")}
              </div>
              <div className="mt-0.5 text-[10px] font-black text-rating/80">{view.league}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setError("");
                setEditOpen(true);
              }}
              className="inline-flex min-h-11 items-center rounded-lg border border-primary/40 bg-primary/12 px-3 text-[10px] font-black text-primary"
            >
              ویرایش
            </button>
          </div>
        </div>

        <div className="relative z-10 mt-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-black tabular-nums text-xp">
              {xpLeft > 0
                ? `${xpLeft.toLocaleString("fa-IR")} XP تا Lv ${nextLevel.toLocaleString("fa-IR")}`
                : "آماده ارتقا سطح"}
            </span>
            <span className="text-[10px] font-bold tabular-nums text-secondary">
              {xpPct.toLocaleString("fa-IR")}٪
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-l from-xp to-[#9F82E8] shadow-[0_0_10px_rgba(196,173,242,0.45)]"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        <div className="relative z-10 mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/35 bg-primary/12 px-2 py-1 text-[10px] font-black text-primary">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
            دوئل {demoPlayer.activeDuels.toLocaleString("fa-IR")}/
            {demoPlayer.maxDuels.toLocaleString("fa-IR")}
            {duelSlotsLeft > 0 ? (
              <span className="font-bold text-primary/70">
                · {duelSlotsLeft.toLocaleString("fa-IR")} جا
              </span>
            ) : null}
          </span>
          {trophies.map((t) => (
            <span
              key={t.id}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-border/70 bg-bg/55 px-2 py-1 text-[10px] font-extrabold text-text"
            >
              <span aria-hidden>{t.icon}</span>
              {t.label}
            </span>
          ))}
        </div>
      </section>

      <VaultPanel />

      <section
        aria-label="آمار حرفه"
        className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-2.5"
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-black text-text">کارنامه</h2>
          <Link
            href="/prototype/rankings2"
            className="inline-flex min-h-11 items-center rounded-lg px-1.5 text-[11px] font-black text-rating"
          >
            جایگاه تو در رتبه
          </Link>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: "برد", value: demoPlayer.wins, color: "text-primary", suffix: "" },
            { label: "باخت", value: demoPlayer.losses, color: "text-danger", suffix: "" },
            { label: "برد٪", value: winRate, color: "text-rating", suffix: "٪" },
            { label: "زنجیره", value: demoPlayer.streakBest, color: "text-fan", suffix: "" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-bg/50 px-1 py-2 text-center">
              <div className={`text-sm font-black tabular-nums leading-none ${stat.color}`}>
                {stat.value.toLocaleString("fa-IR")}
                {stat.suffix}
              </div>
              <div className="mt-1 text-[10px] font-bold text-secondary">{stat.label}</div>
            </div>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-between px-0.5">
          <span className="text-[10px] font-bold text-secondary">رکورد کلاسیک</span>
          <span className="text-xs font-black tabular-nums text-coin">
            {view.soloBestScore.toLocaleString("fa-IR")}
          </span>
        </div>
      </section>

      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[10px] font-bold text-secondary">
          {demoPlayer.maxDuels.toLocaleString("fa-IR")} دوئل · ۲۴س
        </span>
        <DarkButton
          onClick={logout}
          className="h-9 flex-1 border-danger/25 text-xs text-danger/80"
        >
          خروج از حساب
        </DarkButton>
      </div>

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
