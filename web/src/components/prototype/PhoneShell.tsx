"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { faNum } from "@/lib/fa-num";
import { BrandLogo } from "./BrandLogo";
import { PlayerAvatar } from "./PlayerAvatar";
import { PlayerPrefsBoot } from "./PlayerPrefsBoot";
import { SettingsIcon } from "./SettingsIcon";
import { ShopIcon } from "./ShopIcon";
import { WalletPills } from "./ui";
import { LivePlayerProvider, useLivePlayer } from "./LivePlayerContext";

const sideTabs = [
  { href: "/prototype/home2", label: "خانه", icon: "⌂", key: "home" },
  { href: "/prototype/missions2", label: "مأموریت", icon: "⚑", key: "missions" },
  { href: "/prototype/rankings2", label: "رتبه", icon: "◆", key: "rankings" },
  { href: "/prototype/profile", label: "پروفایل", icon: "☺", key: "profile" },
];

function isTabActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function PhoneShellChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLogin =
    pathname.startsWith("/prototype/login") ||
    pathname.startsWith("/prototype/onboarding") ||
    pathname.startsWith("/prototype/welcome") ||
    pathname.startsWith("/prototype/demo");
  const isArena = pathname.startsWith("/prototype/arena");
  const isSettings = pathname.startsWith("/prototype/settings");
  const showChrome = !isLogin && !isArena;
  /** Settings reads like a pause menu — drop identity/wallet strip for vertical room. */
  const showHudStrip = showChrome && !isSettings;
  const { player, ready } = useLivePlayer();
  const [missionDot, setMissionDot] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const xpPct = player
    ? Math.min(100, Math.round((player.xp / Math.max(player.xpNext, 1)) * 100))
    : 0;

  useEffect(() => {
    let cancelled = false;

    async function syncFromServer() {
      // Skip on guest shells — no session, no mission badge.
      if (!player) {
        if (!cancelled) setMissionDot(false);
        return;
      }
      try {
        const res = await fetch("/api/missions", { cache: "no-store" });
        if (!res.ok) {
          if (!cancelled) setMissionDot(false);
          return;
        }
        const data = (await res.json()) as { ok?: boolean; claimable?: number };
        if (!cancelled) setMissionDot(Boolean(data.ok && (data.claimable ?? 0) > 0));
      } catch {
        /* keep last known */
      }
    }

    function onUpdated(event: Event) {
      const detail = (event as CustomEvent<{ claimable?: number }>).detail;
      if (typeof detail?.claimable === "number") {
        setMissionDot(detail.claimable > 0);
        return;
      }
      void syncFromServer();
    }

    if (!ready) return;
    void syncFromServer();
    window.addEventListener("focus", syncFromServer);
    window.addEventListener("footballica-missions-updated", onUpdated);
    window.addEventListener("footballica-missions-claimed", onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", syncFromServer);
      window.removeEventListener("footballica-missions-updated", onUpdated);
      window.removeEventListener("footballica-missions-claimed", onUpdated);
    };
  }, [pathname, player, ready]);

  const showIdentity = mounted && ready && player;

  return (
    <div className={`phone-shell${isLogin ? " is-login" : ""}`}>
      {!isLogin ? (
        <>
          <div className="stadium-bg" />
          <div className="pitch-lines" />
        </>
      ) : (
        <div className="login-shell-frame" aria-hidden />
      )}

      {showChrome ? (
        <header
          className={`relative z-20 max-w-full shrink-0 overflow-x-hidden border-b border-border/50 bg-linear-to-b from-[#0E1722] via-[#132030]/92 to-transparent px-3.5 pt-3 ${
            isSettings ? "pb-2" : "pb-2.5"
          }`}
        >
          <div
            className={`flex min-w-0 items-center justify-between gap-2 ${
              showHudStrip ? "mb-2" : ""
            }`}
          >
            <div className="min-w-0 flex-1 overflow-hidden">
              <BrandLogo href="/prototype/home2" height={30} />
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                href="/prototype/settings"
                className={`hud-pill settings-entry inline-flex h-11 w-11 items-center justify-center rounded-xl ${
                  pathname.startsWith("/prototype/settings") ? "is-on" : ""
                }`}
                aria-label="تنظیمات"
                title="تنظیمات"
                aria-current={pathname.startsWith("/prototype/settings") ? "page" : undefined}
              >
                <SettingsIcon className="h-5 w-5" />
              </Link>
              <Link
                href="/prototype/shop"
                className={`hud-pill shop-entry inline-flex h-11 w-11 items-center justify-center rounded-xl ${
                  pathname.startsWith("/prototype/shop") ? "is-on" : ""
                }`}
                aria-label="شاپ"
                title="شاپ"
                aria-current={pathname.startsWith("/prototype/shop") ? "page" : undefined}
              >
                <ShopIcon className="h-5.5 w-5.5" />
              </Link>
            </div>
          </div>

          {showHudStrip ? (
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <Link
                href="/prototype/profile"
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5"
                aria-label={
                  showIdentity
                    ? `پروفایل ${player.displayName} · سطح ${faNum(player.level)} · ${player.leagueFa}`
                    : "پروفایل"
                }
              >
                <div className="relative shrink-0" aria-hidden>
                  {showIdentity ? (
                    <>
                      <PlayerAvatar
                        name={player.displayName}
                        avatarKey={player.avatarKey}
                        size="md"
                      />
                      <span className="num-fa absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-md bg-xp px-1.5 py-0.5 text-[11px] font-black leading-none text-bg shadow">
                        {faNum(player.level)}
                      </span>
                    </>
                  ) : (
                    <div className="h-10 w-10 animate-pulse rounded-2xl border border-border/50 bg-elevated/60" />
                  )}
                </div>
                {/* Visual only — accessible name comes from the link aria-label. */}
                <div className="min-w-0" aria-hidden>
                  <div className="truncate text-sm font-black text-text">
                    {showIdentity ? player.displayName : "…"}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-1.5 w-10 shrink overflow-hidden rounded-full bg-bg/90">
                      <div
                        className="h-full rounded-full bg-linear-to-l from-xp to-[#9F82E8]"
                        style={{ width: `${xpPct}%` }}
                      />
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-xs font-bold text-secondary">
                      {showIdentity ? player.leagueFa : "—"}
                    </span>
                  </div>
                </div>
              </Link>

              {showIdentity ? (
                <WalletPills
                  coin={player.coin}
                  money={player.money}
                  fan={player.fan}
                />
              ) : (
                <div
                  className="h-9 w-36 animate-pulse rounded-xl border border-border/40 bg-elevated/50"
                  aria-hidden
                />
              )}
            </div>
          ) : null}
        </header>
      ) : null}

      <main
        className={`relative z-10 flex min-h-0 max-w-full flex-1 flex-col overflow-x-hidden ${
          isArena || isLogin ? "overflow-y-hidden" : "overflow-y-auto no-scrollbar"
        } ${showChrome ? "pb-24" : isArena || isLogin ? "pb-0" : "pb-4"} ${
          isLogin ? "px-3.5" : isArena ? "" : "px-3.5 py-3.5"
        }`}
      >
        <div
          className={`max-w-full min-w-0 animate-fade-pop ${
            isArena || isLogin ? "flex min-h-0 flex-1 flex-col" : ""
          }`}
        >
          {children}
        </div>
      </main>

      {showChrome ? (
        <nav className="absolute inset-x-0 bottom-0 z-20 border-t border-border/80 bg-linear-to-t from-[#0A111A] via-[#131F2E]/98 to-[#131F2E]/90 px-2 pb-2.5 pt-2 backdrop-blur-md">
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
                  className={`mb-1 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#C6F9DF] bg-linear-to-b from-[#7EF0B5] to-[#46B87D] text-bg shadow-[0_5px_0_#26784E,0_10px_24px_rgba(105,221,160,0.45)] ${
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

export function PhoneShell({ children }: { children: ReactNode }) {
  return (
    <LivePlayerProvider>
      <PlayerPrefsBoot />
      <PhoneShellChrome>{children}</PhoneShellChrome>
    </LivePlayerProvider>
  );
}
