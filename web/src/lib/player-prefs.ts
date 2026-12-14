/**
 * Player-facing preferences (device-local).
 * Kept separate from admin GameConfig.
 */

export type PlayerPrefs = {
  /** UI / answer SFX (WebAudio beeps until real assets ship). */
  sfx: boolean;
  /** Background music master — reserved until tracks exist. */
  music: boolean;
  /** navigator.vibrate on key actions. */
  haptic: boolean;
  /** Kill decorative motion (tilt, pulses). */
  reduceMotion: boolean;
  /** Show arena exit confirmation sheet before leaving a match. */
  confirmExit: boolean;
  /** Emphasize last seconds on timers. */
  timerUrgent: boolean;
};

export const DEFAULT_PLAYER_PREFS: PlayerPrefs = {
  sfx: true,
  music: false,
  haptic: true,
  reduceMotion: false,
  confirmExit: true,
  timerUrgent: true,
};

export const PLAYER_PREFS_KEY = "footballica.playerPrefs.v1";
export const PLAYER_PREFS_EVENT = "footballica-player-prefs";

function isBool(v: unknown): v is boolean {
  return typeof v === "boolean";
}

export function normalizePlayerPrefs(raw: unknown): PlayerPrefs {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    sfx: isBool(o.sfx) ? o.sfx : DEFAULT_PLAYER_PREFS.sfx,
    music: isBool(o.music) ? o.music : DEFAULT_PLAYER_PREFS.music,
    haptic: isBool(o.haptic) ? o.haptic : DEFAULT_PLAYER_PREFS.haptic,
    reduceMotion: isBool(o.reduceMotion)
      ? o.reduceMotion
      : DEFAULT_PLAYER_PREFS.reduceMotion,
    confirmExit: isBool(o.confirmExit)
      ? o.confirmExit
      : DEFAULT_PLAYER_PREFS.confirmExit,
    timerUrgent: isBool(o.timerUrgent)
      ? o.timerUrgent
      : DEFAULT_PLAYER_PREFS.timerUrgent,
  };
}

export function readPlayerPrefs(): PlayerPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_PLAYER_PREFS };
  try {
    const raw = window.localStorage.getItem(PLAYER_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PLAYER_PREFS };
    return normalizePlayerPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PLAYER_PREFS };
  }
}

export function writePlayerPrefs(next: PlayerPrefs): PlayerPrefs {
  const prefs = normalizePlayerPrefs(next);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PLAYER_PREFS_KEY, JSON.stringify(prefs));
    applyPlayerPrefsToDocument(prefs);
    window.dispatchEvent(new CustomEvent(PLAYER_PREFS_EVENT, { detail: prefs }));
  }
  return prefs;
}

export function patchPlayerPrefs(partial: Partial<PlayerPrefs>): PlayerPrefs {
  return writePlayerPrefs({ ...readPlayerPrefs(), ...partial });
}

/** Sync CSS hooks on <html>. */
export function applyPlayerPrefsToDocument(prefs: PlayerPrefs = readPlayerPrefs()) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("prefs-reduce-motion", prefs.reduceMotion);
  document.documentElement.dataset.prefsSfx = prefs.sfx ? "1" : "0";
  document.documentElement.dataset.prefsHaptic = prefs.haptic ? "1" : "0";
}

export function shouldReduceMotion(prefs?: PlayerPrefs): boolean {
  const p = prefs ?? (typeof window !== "undefined" ? readPlayerPrefs() : DEFAULT_PLAYER_PREFS);
  if (p.reduceMotion) return true;
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Short device vibration when haptic is on. */
export function triggerHaptic(pattern: number | number[] = 12) {
  if (typeof window === "undefined") return;
  const prefs = readPlayerPrefs();
  if (!prefs.haptic) return;
  try {
    window.navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}

let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  return audioCtx;
}

export type UiSoundKind = "tap" | "toggle" | "success" | "warn";

/** Lightweight UI beeps — no asset pack required. */
export function playUiSound(kind: UiSoundKind = "tap") {
  if (typeof window === "undefined") return;
  if (!readPlayerPrefs().sfx) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  void ctx.resume().catch(() => undefined);

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  const table: Record<UiSoundKind, { f: number; dur: number; type: OscillatorType; peak: number }> = {
    tap: { f: 520, dur: 0.05, type: "triangle", peak: 0.04 },
    toggle: { f: 660, dur: 0.07, type: "sine", peak: 0.05 },
    success: { f: 880, dur: 0.1, type: "sine", peak: 0.055 },
    warn: { f: 240, dur: 0.12, type: "square", peak: 0.035 },
  };
  const s = table[kind];
  osc.type = s.type;
  osc.frequency.setValueAtTime(s.f, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(s.peak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + s.dur);
  osc.start(now);
  osc.stop(now + s.dur + 0.02);
}
