import type { MatchKind, MatchStatus } from "@prisma/client";

/**
 * Classic Duel state machine (Ship phase 02).
 *
 * Friendly / Ranked share the same status graph; bot fill is Friendly-only
 * and enforced outside this table (see canUseBot).
 *
 * Flow (second-player 24h deadline):
 *   CREATED → WAITING (invite open)
 *   WAITING → PLAYING | YOUR_TURN (opponent accepted / first turn)
 *   PLAYING ↔ YOUR_TURN / WAITING (async seats)
 *   * → COMPLETED | DECLINED | EXPIRED | CANCELLED
 */

export const ACTIVE_DUEL_STATUSES: MatchStatus[] = [
  "CREATED",
  "WAITING",
  "PLAYING",
  "YOUR_TURN",
];

export const TERMINAL_DUEL_STATUSES: MatchStatus[] = [
  "COMPLETED",
  "DECLINED",
  "EXPIRED",
  "CANCELLED",
];

const TRANSITIONS: Record<MatchStatus, readonly MatchStatus[]> = {
  CREATED: ["WAITING", "PLAYING", "YOUR_TURN", "CANCELLED", "EXPIRED", "DECLINED"],
  WAITING: ["PLAYING", "YOUR_TURN", "DECLINED", "EXPIRED", "CANCELLED"],
  PLAYING: ["YOUR_TURN", "WAITING", "COMPLETED", "CANCELLED", "EXPIRED"],
  YOUR_TURN: ["PLAYING", "WAITING", "COMPLETED", "CANCELLED", "EXPIRED"],
  COMPLETED: [],
  DECLINED: [],
  EXPIRED: [],
  CANCELLED: [],
};

export function canTransition(from: MatchStatus, to: MatchStatus): boolean {
  if (from === to) return true;
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: MatchStatus, to: MatchStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`انتقال وضعیت نامعتبر: ${from} → ${to}`);
  }
}

export function isTerminal(status: MatchStatus): boolean {
  return TERMINAL_DUEL_STATUSES.includes(status);
}

export function isActiveDuel(status: MatchStatus): boolean {
  return ACTIVE_DUEL_STATUSES.includes(status);
}

export function isDuelKind(kind: MatchKind): boolean {
  return kind === "FRIENDLY_DUEL" || kind === "RANKED_DUEL";
}

/** Ranked never uses bots (GDD). Friendly may after timeout. */
export function canUseBot(kind: MatchKind, rankedBotEnabled: boolean): boolean {
  if (kind === "SOLO") return false;
  if (kind === "RANKED_DUEL") return rankedBotEnabled === true;
  return true; // FRIENDLY_DUEL
}

export function maxActiveDuelsForLevel(
  level: number,
  config: {
    maxActiveDuelsBase: number;
    maxActiveDuelsPer10Levels: number;
    maxActiveDuelsCap: number;
  },
): number {
  const bonus = Math.floor(Math.max(0, level - 1) / 10) * config.maxActiveDuelsPer10Levels;
  return Math.min(config.maxActiveDuelsCap, config.maxActiveDuelsBase + bonus);
}

export type DuelEvent =
  | { type: "OPEN_INVITE" }
  | { type: "ACCEPT" }
  | { type: "DECLINE" }
  | { type: "CANCEL" }
  | { type: "EXPIRE" }
  | { type: "START_PLAYING" }
  | { type: "PASS_TURN" }
  | { type: "WAIT_OPPONENT" }
  | { type: "COMPLETE" };

export function nextStatus(current: MatchStatus, event: DuelEvent): MatchStatus {
  const map: Record<DuelEvent["type"], MatchStatus | null> = {
    OPEN_INVITE: "WAITING",
    ACCEPT: "PLAYING",
    DECLINE: "DECLINED",
    CANCEL: "CANCELLED",
    EXPIRE: "EXPIRED",
    START_PLAYING: "PLAYING",
    PASS_TURN: "YOUR_TURN",
    WAIT_OPPONENT: "WAITING",
    COMPLETE: "COMPLETED",
  };
  const target = map[event.type];
  if (!target) throw new Error(`رویداد ناشناخته: ${event.type}`);
  assertTransition(current, target);
  return target;
}
