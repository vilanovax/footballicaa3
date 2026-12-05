"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  dailyMissions,
  demoPlayer,
  weeklyMissions,
} from "@/lib/prototype-data";
import { leagueFromRating } from "@/lib/league";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";
import { PlayerAvatar } from "./PlayerAvatar";
import { WalletPills } from "./ui";

const CLAIM_STORAGE_KEY = "footballica.prototype.claimedMissions";

const sideTabs = [
  { href: "/prototype/home2", label: "خانه", icon: "⌂", key: "home" },
  { href: "/prototype/missions2", label: "مأموریت", icon: "⚑", key: "missions" },
  { href: "/prototype/rankings2", label: "رتبه", icon: "◆", key: "rankings" },
  { href: "/prototype/profile", label: "پروفایل", icon: "☺", key: "profile" },
];

type HeaderUser = {
  displayName: string;
  avatarKey: string | null;
  level: number;
  xp: number;
  xpNext: number;
  league: string;
  coin: number;
  money: number;
  fan: number;
};

function isTabActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function readClaimedIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(CLAIM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function hasUnclaimedMissionReward() {
  const claimed = readClaimedIds();
  return [...dailyMissions, ...weeklyMissions].some((m) => {
    const done = Boolean(m.done || m.progress >= m.target);
    const isClaimed = Boolean(m.claimed) || claimed.includes(m.id);
    return done && !isClaimed;
  });
}

function demoHeaderUser(): HeaderUser {
  return {
    displayName: demoPlayer.displayName,
    avatarKey: null,
    level: demoPlayer.level,
    xp: demoPlayer.xp,
    xpNext: demoPlayer.xpNext,
    league: demoPlayer.league,
    coin: demoPlayer.coin,
    money: demoPlayer.money,
    fan: demoPlayer.fan,
  };
}

export function PhoneShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname.startsWith("/prototype/login");
  const isArena = pathname.startsWith("/prototype/arena");
  const showChrome = !isLogin && !isArena;
  const [headerUser, setHeaderUser] = useState<HeaderUser>(demoHeaderUser);
  const [missionDot, setMissionDot] = useState(false);

  const xpPct = Math.min(
    100,
    Math.round((headerUser.xp / Math.max(headerUser.xpNext, 1)) * 100),
  );

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      const data = (await res.json()) as {
        ok?: boolean;
        user?: {
          displayName: string;
          avatarKey?: string | null;
          level: number;
          xp: number;
          coin: number;
          money: number;
          fan: number;
          ratingClassic: number;
        };
      };
      if (!res.ok || !data.ok || !data.user) return;
      const u = data.user;
      setHeaderUser({
        displayName: u.displayName,
        avatarKey: u.avatarKey ?? null,
        level: u.level,
        xp: u.xp,
        xpNext: xpToNextLevel(u.xp, DEFAULT_XP_PER_LEVEL),
        league: leagueFromRating(u.ratingClassic),
        coin: u.coin,
        money: u.money,
        fan: u.fan,
      });
    } catch {
      /* keep demo fallback */
    }
  }, []);

  useEffect(() => {
    if (!showChrome) return;
    void loadMe();
  }, [showChrome, loadMe, pathname]);

  useEffect(() => {
    const onProfile = () => void loadMe();
    window.addEventListener("footballica-profile-updated", onProfile);
    return () => window.removeEventListener("footballica-profile-updated", onProfile);
  }, [loadMe]);

  useEffect(() => {
    const sync = () => setMissionDot(hasUnclaimedMissionReward());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("footballica-missions-claimed", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("footballica-missions-claimed", sync);
    };
  }, [pathname]);

  return (
    <div className="phone-shell">
      <div className="stadium-bg" />
      <div className="pitch-lines" />

      {showChrome ? (
        <header className="relative z-20 shrink-0 border-b border-border/50 bg-gradient-to-b from-[#0E1722] via-[#132030]/92 to-transparent px-3.5 pb-2.5 pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <Link
              href="/prototype/home2"
              className="font-[family-name:var(--font-display)] text-[15px] tracking-[0.18em] text-primary"
            >
              FOOTBALLICA
            </Link>
            <Link
              href="/prototype/roadmap"
              className="hud-pill inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-bold text-secondary"
            >
              نقشه راه
            </Link>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Link href="/prototype/profile" className="flex min-w-0 items-center gap-2.5">
              <div className="relative shrink-0">
                <PlayerAvatar
                  name={headerUser.displayName}
                  avatarKey={headerUser.avatarKey}
                  size="md"
                />
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-md bg-xp px-1.5 py-0.5 text-[11px] font-black leading-none text-bg shadow">
                  {headerUser.level.toLocaleString("fa-IR")}
                </span>
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-black text-text">
                  {headerUser.displayName}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-bg/90">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-xp to-[#9F82E8]"
                      style={{ width: `${xpPct}%` }}
                    />
                  </div>
                  <span className="truncate text-xs font-bold text-secondary">
                    {headerUser.league}
                  </span>
                </div>
              </div>
            </Link>

            <WalletPills
              coin={headerUser.coin}
              money={headerUser.money}
              fan={headerUser.fan}
            />
          </div>
        </header>
      ) : null}

      <main
        className={`relative z-10 flex min-h-0 flex-1 flex-col ${
          isArena ? "overflow-hidden" : "overflow-y-auto no-scrollbar"
        } ${showChrome ? "pb-24" : isArena ? "pb-0" : "pb-4"} ${
          isLogin ? "px-4 py-4" : isArena ? "" : "px-3.5 py-3.5"
        }`}
      >
        <div
          className={`animate-fade-pop ${isArena ? "flex min-h-0 flex-1 flex-col" : ""}`}
        >
          {children}
        </div>
      </main>

      {showChrome ? (
        <nav className="absolute inset-x-0 bottom-0 z-20 border-t border-border/80 bg-gradient-to-t from-[#0A111A] via-[#131F2E]/98 to-[#131F2E]/90 px-2 pb-2.5 pt-2 backdrop-blur-md">
          <ul className="grid grid-cols-5 items-end gap-1">
            {sideTabs.slice(0, 2).map((tab) => {
              const active = isTabActive(pathname, tab.href);
              return (
                <li key={tab.key} className="relative">
                  <Link
                    href={tab.href}
                    className={`flex min-h-12 flex-col items-center justify-center rounded-2xl py-1.5 text-xs ${
                      active ? "bg-primary/10 text-primary" : "text-secondary"
                    }`}
                  >
                    <span className="text-base leading-none">{tab.icon}</span>
                    <span className="mt-1 font-extrabold">{tab.label}</span>
                  </Link>
                  {tab.key === "missions" && missionDot ? (
                    <span className="absolute top-1 right-4 h-2 w-2 rounded-full bg-coin shadow-[0_0_8px_rgba(232,196,95,0.8)]" />
                  ) : null}
                </li>
              );
            })}

            <li className="-mt-5">
              <Link
                href="/prototype/play"
                className="flex flex-col items-center justify-center active:scale-95"
              >
                <div
                  className={`mb-1 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#C6F9DF] bg-gradient-to-b from-[#7EF0B5] to-[#46B87D] text-bg shadow-[0_5px_0_#26784E,0_10px_24px_rgba(105,221,160,0.45)] ${
                    isTabActive(pathname, "/prototype/play") ? "ring-2 ring-primary/50" : ""
                  }`}
                >
                  <span className="text-2xl font-black">▶</span>
                </div>
                <span className="text-xs font-extrabold text-primary">بازی جدید</span>
              </Link>
            </li>

            {sideTabs.slice(2).map((tab) => {
              const active = isTabActive(pathname, tab.href);
              return (
                <li key={tab.key}>
                  <Link
                    href={tab.href}
                    className={`flex min-h-12 flex-col items-center justify-center rounded-2xl py-1.5 text-xs ${
                      active ? "bg-primary/10 text-primary" : "text-secondary"
                    }`}
                  >
                    <span className="text-base leading-none">{tab.icon}</span>
                    <span className="mt-1 font-extrabold">{tab.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
