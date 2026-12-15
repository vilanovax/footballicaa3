/**
 * Browser helper: one in-flight /api/solo/complete per matchId.
 * Arena, Result, and early-exit paths used to fire overlapping POSTs;
 * server finish is idempotent, but dual requests still race and spam logs.
 */

export type SoloCompletePayload = {
  ok?: boolean;
  alreadyDone?: boolean;
  score?: number;
  correctCount?: number;
  wrongCount?: number;
  rewards?: { xp?: number; coin?: number; money?: number; fan?: number } | null;
  record?: unknown;
  missionsTouched?: string[];
  clubPath?: {
    khan: number;
    correctCount: number;
    attemptCount: number;
    wrongCount: number;
    maxWrongs?: number;
    livesLeft?: number;
    clearedKhans: number;
    currentKhan: number;
    completed: boolean;
    clearedThisRun: boolean;
    clubTitleFa?: string | null;
    newlyUnlocked: { code: string; titleFa: string; khan: number }[];
    prizeBadge?: { code: string; titleFa: string; khan: number } | null;
    nextBadge?: { code: string; titleFa: string; khan: number } | null;
  } | null;
  done?: boolean;
  error?: string;
};

type CompleteResult = {
  res: Response;
  data: SoloCompletePayload;
};

const inflight = new Map<string, Promise<CompleteResult>>();
const settled = new Map<string, CompleteResult>();

export function completeSoloMatchClient(matchId: string): Promise<CompleteResult> {
  const id = matchId.trim();
  if (!id) {
    return Promise.resolve({
      res: new Response(null, { status: 400 }),
      data: { ok: false, error: "پارامتر ناقص" },
    });
  }

  const cached = settled.get(id);
  if (cached) return Promise.resolve(cached);

  const pending = inflight.get(id);
  if (pending) return pending;

  const run = (async (): Promise<CompleteResult> => {
    try {
      const res = await fetch("/api/solo/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: id }),
      });
      const data = (await res.json().catch(() => ({}))) as SoloCompletePayload;
      const result = { res, data };
      if (res.ok && data.ok) {
        settled.set(id, result);
      }
      return result;
    } finally {
      inflight.delete(id);
    }
  })();

  inflight.set(id, run);
  return run;
}

/** Drop cache when starting a fresh match (same tab, new run). */
export function resetSoloCompleteClient(matchId?: string) {
  if (matchId) {
    settled.delete(matchId);
    inflight.delete(matchId);
    return;
  }
  settled.clear();
  inflight.clear();
}
