import type { MysteryHand, Prisma } from "@prisma/client";
import { mysteryTables } from "./db";
import type {
  MysteryHandStatesV2,
  MysteryPuzzleState,
  MysterySeatProgress,
} from "./types";

export function asPuzzleStates(raw: unknown): MysteryPuzzleState[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is MysteryPuzzleState => {
    if (!s || typeof s !== "object") return false;
    const o = s as MysteryPuzzleState;
    return (
      typeof o.puzzleId === "string" &&
      typeof o.version === "number" &&
      typeof o.cluesRevealed === "number" &&
      typeof o.wrongGuesses === "number" &&
      (o.status === "ACTIVE" || o.status === "SOLVED" || o.status === "FAILED") &&
      typeof o.score === "number"
    );
  });
}

export function isHandStatesV2(raw: unknown): raw is MysteryHandStatesV2 {
  if (!raw || typeof raw !== "object") return false;
  const o = raw as MysteryHandStatesV2;
  return o.v === 2 && !!o.bySeat && typeof o.bySeat === "object";
}

export function freshSeatProgress(
  puzzles: { id: string; version: number }[],
): MysterySeatProgress {
  return {
    currentIndex: 0,
    totalScore: 0,
    status: "PLAYING",
    states: puzzles.map((p) => ({
      puzzleId: p.id,
      version: p.version,
      cluesRevealed: 1,
      wrongGuesses: 0,
      status: "ACTIVE" as const,
      score: 0,
    })),
  };
}

export function readSeatProgress(hand: MysteryHand, seat: number): MysterySeatProgress {
  if (isHandStatesV2(hand.states)) {
    const seatKey = String(seat);
    const progress = hand.states.bySeat[seatKey];
    if (!progress) {
      throw Object.assign(new Error("پیشرفت این صندلی نیست"), { status: 404 });
    }
    return {
      currentIndex: progress.currentIndex,
      totalScore: progress.totalScore,
      status: progress.status === "COMPLETED" ? "COMPLETED" : "PLAYING",
      states: asPuzzleStates(progress.states),
    };
  }
  // Solo / legacy: flat array on seat 0 only
  if (seat !== 0) {
    throw Object.assign(new Error("پیشرفت این صندلی نیست"), { status: 404 });
  }
  return {
    currentIndex: hand.currentIndex,
    totalScore: hand.totalScore,
    status: hand.status === "COMPLETED" ? "COMPLETED" : "PLAYING",
    states: asPuzzleStates(hand.states),
  };
}

export function writeSeatProgressPayload(
  hand: MysteryHand,
  seat: number,
  progress: MysterySeatProgress,
  duel: boolean,
): Prisma.MysteryHandUpdateInput {
  if (!duel) {
    return {
      states: progress.states as unknown as Prisma.InputJsonValue,
      currentIndex: progress.currentIndex,
      totalScore: progress.totalScore,
      status: progress.status === "COMPLETED" ? "COMPLETED" : "PLAYING",
    };
  }

  const existing = isHandStatesV2(hand.states)
    ? hand.states
    : ({ v: 2, bySeat: {} } satisfies MysteryHandStatesV2);

  const next: MysteryHandStatesV2 = {
    v: 2,
    bySeat: {
      ...existing.bySeat,
      [String(seat)]: progress,
    },
  };

  // Mirror host (seat 0) onto top-level columns for admin/list sanity.
  const mirror = next.bySeat["0"] ?? progress;
  const bothDone = Object.values(next.bySeat).every((s) => s.status === "COMPLETED");

  return {
    states: next as unknown as Prisma.InputJsonValue,
    currentIndex: mirror.currentIndex,
    totalScore: mirror.totalScore,
    status: bothDone ? "COMPLETED" : "PLAYING",
  };
}

export async function persistSeatProgress(opts: {
  hand: MysteryHand;
  seat: number;
  progress: MysterySeatProgress;
  duel: boolean;
}) {
  const { mysteryHand } = mysteryTables();
  if (!mysteryHand || typeof mysteryHand.update !== "function") {
    throw Object.assign(
      new Error("کلاینت دیتابیس قدیمی است — سرور را ری‌استارت کن"),
      { status: 503 },
    );
  }
  const data = writeSeatProgressPayload(
    opts.hand,
    opts.seat,
    opts.progress,
    opts.duel,
  );
  return mysteryHand.update({
    where: { id: opts.hand.id },
    data,
  });
}
