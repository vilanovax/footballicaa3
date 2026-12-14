"use client";

import { useEffect } from "react";
import { applyPlayerPrefsToDocument, readPlayerPrefs } from "@/lib/player-prefs";

/** Apply saved prefs as soon as the shell mounts. */
export function PlayerPrefsBoot() {
  useEffect(() => {
    applyPlayerPrefsToDocument(readPlayerPrefs());
  }, []);
  return null;
}
