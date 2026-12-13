"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { leagueFromRating, leagueLabelFa } from "@/lib/league";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";

export type LivePlayer = {
  id: string;
  displayName: string;
  avatarKey: string | null;
  level: number;
  xp: number;
  xpNext: number;
  league: string;
  leagueFa: string;
  ratingClassic: number;
  soloBestScore: number;
  higherBestStreak: number;
  coin: number;
  money: number;
  fan: number;
  needsOnboarding: boolean;
};

type LivePlayerContextValue = {
  /** null until first successful /api/auth/me (avoids demo SSR flash). */
  player: LivePlayer | null;
  ready: boolean;
  refresh: () => Promise<void>;
  /** Optimistic / post-mutation apply (onboarding, vault, match end). */
  applyPlayer: (
    next: LivePlayer | null | ((prev: LivePlayer | null) => LivePlayer | null),
  ) => void;
};

const LivePlayerContext = createContext<LivePlayerContextValue | null>(null);

export function LivePlayerProvider({ children }: { children: ReactNode }) {
  const [player, setPlayer] = useState<LivePlayer | null>(null);
  const [ready, setReady] = useState(false);

  const applyPlayer = useCallback(
    (
      next: LivePlayer | null | ((prev: LivePlayer | null) => LivePlayer | null),
    ) => {
      setPlayer(next);
    },
    [],
  );

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: {
          id: string;
          displayName: string;
          avatarKey?: string | null;
          level: number;
          xp: number;
          coin: number;
          money: number;
          fan: number;
          ratingClassic: number;
          soloBestScore?: number;
          higherBestStreak?: number;
          needsOnboarding?: boolean;
        };
      };
      if (!data.ok || !data.user) {
        setPlayer(null);
        setReady(true);
        return;
      }
      const u = data.user;
      const league = leagueFromRating(u.ratingClassic);
      setPlayer({
        id: u.id,
        displayName: u.displayName,
        avatarKey: u.avatarKey ?? null,
        level: u.level,
        xp: u.xp,
        xpNext: xpToNextLevel(u.xp, DEFAULT_XP_PER_LEVEL),
        league,
        leagueFa: leagueLabelFa(league),
        ratingClassic: u.ratingClassic,
        soloBestScore: u.soloBestScore ?? 0,
        higherBestStreak: u.higherBestStreak ?? 0,
        coin: u.coin,
        money: u.money,
        fan: u.fan,
        needsOnboarding: Boolean(u.needsOnboarding),
      });
    } catch {
      /* keep prior player */
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onProfile = () => void refresh();
    window.addEventListener("footballica-profile-updated", onProfile);
    return () => window.removeEventListener("footballica-profile-updated", onProfile);
  }, [refresh]);

  const value = useMemo(
    () => ({ player, ready, refresh, applyPlayer }),
    [player, ready, refresh, applyPlayer],
  );

  return (
    <LivePlayerContext.Provider value={value}>{children}</LivePlayerContext.Provider>
  );
}

export function useLivePlayer() {
  const ctx = useContext(LivePlayerContext);
  if (!ctx) {
    throw new Error("useLivePlayer must be used within LivePlayerProvider");
  }
  return ctx;
}
