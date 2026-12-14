"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_PLAYER_PREFS,
  PLAYER_PREFS_EVENT,
  applyPlayerPrefsToDocument,
  patchPlayerPrefs,
  readPlayerPrefs,
  type PlayerPrefs,
} from "@/lib/player-prefs";

export function usePlayerPrefs() {
  const [prefs, setPrefs] = useState<PlayerPrefs>(DEFAULT_PLAYER_PREFS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const current = readPlayerPrefs();
    setPrefs(current);
    applyPlayerPrefsToDocument(current);
    setReady(true);

    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<PlayerPrefs>).detail;
      if (detail) setPrefs(detail);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "footballica.playerPrefs.v1") {
        setPrefs(readPlayerPrefs());
      }
    };
    window.addEventListener(PLAYER_PREFS_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PLAYER_PREFS_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const update = useCallback((partial: Partial<PlayerPrefs>) => {
    const next = patchPlayerPrefs(partial);
    setPrefs(next);
    return next;
  }, []);

  return { prefs, ready, update };
}
