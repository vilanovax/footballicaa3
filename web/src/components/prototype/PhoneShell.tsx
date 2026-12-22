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

type DockTabKey = "home" | "missions" | "rankings" | "profile";

const sideTabs: { href: string; label: string; key: DockTabKey }[] = [
  { href: "/prototype/home2", label: "خانه", key: "home" },
  { href: "/prototype/missions2", label: "مأموریت", key: "missions" },
  { href: "/prototype/rankings2", label: "رتبه", key: "rankings" },
  { href: "/prototype/profile", label: "پروفایل", key: "profile" },
];

function isTabActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function DockGlyph({ id }: { id: DockTabKey | "play" }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-[1.15rem] w-[1.15rem]",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.1,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  switch (id) {
    case "home":
      return (
        <svg {...common}>
          <path d="M4 10.5L12 4l8 6.5V20a1 1 0 01-1 1h-5v-6H10v6H5a1 1 0 01-1-1v-9.5z" />
        </svg>
      );
    case "missions":
      return (
        <svg {...common}>
          <rect x="5" y="3.5" width="14" height="17" rx="2.2" />
          <path d="M9 3.5V5a1.5 1.5 0 001.5 1.5h3A1.5 1.5 0 0015 5V3.5" />
          <path d="M8.5 11.2l1.6 1.6 3.4-3.6" />
          <path d="M8.5 16.2h7" />
        </svg>
      );
    case "rankings":
      return (
        <svg {...common}>
          <path d="M12 3l2.4 4.9L20 9.2l-4 3.9.9 5.4L12 15.9 7.1 18.5l.9-5.4-4-3.9 5.6-1.3L12 3z" />
        </svg>
      );
    case "profile":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5 19c1.5-3.4 4-5.1 7-5.1S17.5 15.6 19 19" />
        </svg>
      );
    case "play":
      return (
        <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M8 5.14v13.72L19 12 8 5.14z" />
        </svg>
      );
    default:
      return null;
  }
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
          className={`relative z-20 max-w-full shrink-0 overflow-x-hidden border-b border-border/50 bg-linear-to-b from-[#0E1722] via-[#132030]/92 to-transparent px-3 pt-3 ${
            isSettings ? "pb-2" : "pb-2.5"
          }`}
        >
          <div
            className={`flex min-w-0 items-center justify-between gap-2 ${
              showHudStrip ? "mb-2" : ""
            }`}
          >
            <div className="min-w-0 flex-1 overflow-visible">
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
                <ShopIcon className="h-8 w-8" />
              </Link>
            </div>
          </div>

          {showHudStrip ? (
            <div className="hud-identity-row flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <Link
                href="/prototype/profile"
                className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5"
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
        } ${showChrome ? "pb-28" : isArena || isLogin ? "pb-0" : "pb-4"} ${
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
        <nav className="dock-nav" aria-label="ناوبری اصلی">
          <ul className="dock-nav-row">
            {sideTabs.slice(0, 2).map((tab) => {
              const active = isTabActive(pathname, tab.href);
              return (
                <li key={tab.key} className="relative">
                  <Link
                    href={tab.href}
                    className={`dock-tab${active ? " is-on" : ""}`}
                    aria-label={tab.label}
                    aria-current={active ? "page" : undefined}
                  >
                    <span className="dock-tab-emblem">
                      <DockGlyph id={tab.key} />
                    </span>
                  </Link>
                  {tab.key === "missions" && missionDot ? (
                    <span className="dock-tab-dot" aria-hidden />
                  ) : null}
                </li>
              );
            })}

            <li className="dock-fab-slot">
              <Link
                href="/prototype/play"
                className={`dock-fab${isTabActive(pathname, "/prototype/play") ? " is-on" : ""}`}
                aria-label="بازی جدید"
                aria-current={
                  isTabActive(pathname, "/prototype/play") ? "page" : undefined
                }
              >
                <span className="dock-fab-btn">
                  <DockGlyph id="play" />
                </span>
              </Link>
            </li>

            {sideTabs.slice(2).map((tab) => {
              const active = isTabActive(pathname, tab.href);
              return (
                <li key={tab.key}>
                  <Link
                    href={tab.href}
                    className={`dock-tab${active ? " is-on" : ""}`}
                    aria-label={tab.label}
                    aria-current={active ? "page" : undefined}
                  >
                    <span className="dock-tab-emblem">
                      <DockGlyph id={tab.key} />
                    </span>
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
