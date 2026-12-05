"use client";

/**
 * FINAL rankings UI (Ship).
 * Live board from /api/leaderboard; podium-first chase CTA.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RankingsBootstrap } from "@/lib/player-bootstrap";

type Board = "rating" | "xp";
type BoardRow = {
  rank: number;
  name: string;
  rating: number;
  xp: number;
  league: string;
  delta: string;
  me?: boolean;
  displayRank: number;
};

function TrendIcon({ delta }: { delta: string }) {
  if (delta === "0") {
    return (
      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
        <path d="M5 12h14" />
      </svg>
    );
  }
  if (delta.startsWith("+")) {
    return (
      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    );
  }
  return (
    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
      <path d="M12 5v14M19 12l-7 7-7-7" />
    </svg>
  );
}

function DeltaChip({ delta }: { delta: string }) {
  const neutral = delta === "0";
  const up = delta.startsWith("+");
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
        neutral
          ? "bg-elevated text-secondary"
          : up
            ? "bg-primary/15 text-primary"
            : "bg-danger/15 text-danger"
      }`}
    >
      <TrendIcon delta={delta} />
      {delta}
    </span>
  );
}

function Crown() {
  return (
    <svg className="h-4 w-4 text-coin drop-shadow-[0_0_8px_rgba(232,196,95,0.75)]" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M3 17h18l-1.5-9-4.5 4L12 5l-3 7-4.5-4L3 17zm0 2h18v2H3v-2z" />
    </svg>
  );
}

/** One podium column: player chip on top of a solid step */
function PodiumStep({
  player,
  board,
  stepH,
}: {
  player: BoardRow;
  board: Board;
  stepH: number;
}) {
  const value = board === "rating" ? player.rating : player.xp;
  const isChamp = player.displayRank === 1;
  const stepBg =
    player.displayRank === 1
      ? "bg-gradient-to-b from-[#F5D77F]/55 to-[#B8942E]/35 border-coin/50"
      : player.displayRank === 2
        ? "bg-gradient-to-b from-[#C8D6E8]/35 to-[#6B7F99]/25 border-secondary/40"
        : "bg-gradient-to-b from-[#E8A57A]/40 to-[#9A5A32]/30 border-fan/45";

  return (
    <div className="flex h-full flex-col items-center justify-end">
      <div className={`mb-2 flex flex-col items-center ${player.me ? "" : ""}`}>
        {isChamp ? <Crown /> : <div className="h-4" />}
        <div
          className={`mt-1 flex items-center justify-center rounded-full border-2 bg-[#152232] font-black shadow-lg ${
            isChamp ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs"
          } ${player.me ? "border-primary text-primary ring-2 ring-primary/40" : "border-border text-text"}`}
        >
          {player.name.charAt(0)}
        </div>
        <div className={`mt-1.5 max-w-[72px] truncate text-center font-black text-text ${isChamp ? "text-xs" : "text-[11px]"}`}>
          {player.me ? "تو" : player.name}
        </div>
        <div
          className={`tabular-nums font-black ${isChamp ? "text-xs" : "text-[10px]"} ${
            board === "rating" ? "text-rating" : "text-xp"
          }`}
        >
          {value.toLocaleString("fa-IR")}
        </div>
      </div>

      <div
        className={`flex w-full flex-col items-center justify-start rounded-t-xl border border-b-0 pt-2 ${stepBg}`}
        style={{ height: stepH }}
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-black tabular-nums ${
            isChamp
              ? "bg-coin text-[#1A1405]"
              : player.displayRank === 2
                ? "bg-bg/50 text-text"
                : "bg-bg/50 text-fan"
          }`}
        >
          {player.displayRank.toLocaleString("fa-IR")}
        </span>
      </div>
    </div>
  );
}

function rowsFromBootstrap(initial: RankingsBootstrap): BoardRow[] {
  return (initial.data?.rows ?? []).map((row) => ({
    rank: row.rank,
    name: row.name,
    rating: row.rating,
    xp: row.xp,
    league: row.league,
    delta: row.delta ?? "0",
    me: row.me,
    displayRank: row.rank,
  }));
}

export default function Rankings2Client({ initial }: { initial: RankingsBootstrap }) {
  const router = useRouter();
  const seeded = Boolean(initial.authed && initial.data);
  const [board, setBoard] = useState<Board>(initial.board);
  const [rows, setRows] = useState<BoardRow[]>(() => rowsFromBootstrap(initial));
  const [meMeta, setMeMeta] = useState<{
    rank: number;
    rating: number;
    xp: number;
    league: string;
    name: string;
  } | null>(() => initial.data?.me ?? null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!seeded);

  useEffect(() => {
    if (!initial.authed) {
      router.replace("/prototype/login?next=/prototype/rankings2");
    }
  }, [initial.authed, router]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/leaderboard?board=${board}&limit=20`);
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        rows?: Omit<BoardRow, "displayRank">[];
        me?: {
          rank: number;
          rating: number;
          xp: number;
          league: string;
          name: string;
        } | null;
      };
      if (res.status === 401) {
        router.push("/prototype/login");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "بارگذاری جدول ناموفق");
        return;
      }
      setError("");
      setRows(
        (data.rows ?? []).map((row) => ({
          ...row,
          displayRank: row.rank,
          delta: row.delta ?? "0",
        })),
      );
      setMeMeta(data.me ?? null);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, [board, router]);

  useEffect(() => {
    // First paint from SSR for default board; refetch on board switch or soft refresh.
    if (seeded && board === initial.board && rows.length > 0) {
      const id = window.setTimeout(() => {
        void refresh();
      }, 30_000);
      return () => window.clearTimeout(id);
    }
    void refresh();
    return undefined;
  }, [board, initial.board, refresh, rows.length, seeded]);

  const me = useMemo(() => {
    const onBoard = rows.find((r) => r.me);
    if (onBoard) return onBoard;
    if (meMeta) {
      return {
        rank: meMeta.rank,
        displayRank: meMeta.rank,
        name: meMeta.name,
        rating: meMeta.rating,
        xp: meMeta.xp,
        league: meMeta.league,
        delta: "0",
        me: true,
      } satisfies BoardRow;
    }
    return rows[0] ?? null;
  }, [rows, meMeta]);

  const podium = rows.slice(0, 3);
  const meValue = me ? (board === "rating" ? me.rating : me.xp) : 0;
  const nearAbove = me
    ? rows.find((r) => r.displayRank === me.displayRank - 1)
    : undefined;
  const gapToNext =
    me && nearAbove && board === "rating"
      ? nearAbove.rating - me.rating
      : me && nearAbove
        ? nearAbove.xp - me.xp
        : 0;

  const gapPct =
    me && nearAbove && gapToNext > 0
      ? Math.min(
          96,
          Math.round(
            (meValue / (board === "rating" ? nearAbove.rating : nearAbove.xp)) * 100,
          ),
        )
      : 100;

  const playHref = board === "rating" ? "/prototype/arena?mode=ranked" : "/prototype/arena?mode=solo";
  const playLabel = board === "rating" ? "دوئل رتبه‌ای" : "سولو کلاسیک";
  const restRows = rows.filter((r) => r.displayRank > 3);
  const meOutsidePodium = Boolean(me && me.displayRank > 3);
  const meOnPodium = Boolean(me && me.displayRank <= 3);

  // Visual 2 · 1 · 3 — step heights in px
  const podiumVisual = [podium[1], podium[0], podium[2]].filter(Boolean) as BoardRow[];
  const stepHeights = [72, 108, 56];

  return (
    <div className="space-y-2.5 pb-2">
      {/* LIVE + tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inset-0 animate-ping rounded-full bg-danger/70" />
            <span className="relative h-2 w-2 rounded-full bg-danger" />
          </span>
          <span className="text-[11px] font-black text-secondary">
            {loading ? "بارگذاری…" : "LIVE · فصل جاری"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-border/50 bg-bg/50 p-0.5" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={board === "rating"}
            onClick={() => setBoard("rating")}
            className={`min-h-8 rounded-md px-2.5 text-[11px] font-black ${
              board === "rating" ? "bg-rating text-bg" : "text-secondary"
            }`}
          >
            امتیاز
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={board === "xp"}
            onClick={() => setBoard("xp")}
            className={`min-h-8 rounded-md px-2.5 text-[11px] font-black ${
              board === "xp" ? "bg-xp text-bg" : "text-secondary"
            }`}
          >
            تجربه
          </button>
        </div>
      </div>

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      {/* Stadium podium */}
      <section
        className="overflow-hidden rounded-[22px] border border-border/55 bg-gradient-to-b from-[#2a3d55] to-[#101820]"
        aria-label="سکو برتر"
      >
        <div className="pointer-events-none h-16 bg-[radial-gradient(ellipse_at_50%_0%,rgba(232,196,95,0.22),transparent_70%)]" />
        <div className="-mt-10 grid grid-cols-3 items-end gap-2 px-3">
          {podiumVisual.length > 0 ? (
            podiumVisual.map((player, i) => (
              <PodiumStep
                key={`${player.name}-${player.displayRank}`}
                player={player}
                board={board}
                stepH={stepHeights[i] ?? 56}
              />
            ))
          ) : (
            <p className="col-span-3 mb-8 text-center text-xs font-bold text-secondary">
              هنوز بازیکنی در جدول نیست
            </p>
          )}
        </div>
        <div className="h-2 bg-gradient-to-b from-border/40 to-transparent" />
      </section>

      {/* Climb strip — no duplicate rank card when already on podium */}
      <section className="rounded-2xl border border-primary/35 bg-primary/8 p-3">
        {me && meOnPodium && nearAbove && gapToNext > 0 ? (
          <>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px] font-black">
              <span className="text-text">
                تا <span className="text-primary">{nearAbove.name}</span>
              </span>
              <span className="tabular-nums text-fan">
                {gapToNext.toLocaleString("fa-IR")} {board === "rating" ? "امتیاز" : "XP"}
              </span>
            </div>
            <div className="mb-3 h-2.5 overflow-hidden rounded-full bg-bg/80">
              <div
                className="h-full rounded-full bg-gradient-to-l from-primary to-[#3CB878] shadow-[0_0_12px_rgba(105,221,160,0.5)]"
                style={{ width: `${gapPct}%` }}
              />
            </div>
          </>
        ) : me && me.displayRank === 1 ? (
          <p className="mb-3 text-center text-xs font-black text-coin">تاج مال توست — نگهش دار</p>
        ) : me ? (
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black text-primary">
                جایگاه #{me.displayRank.toLocaleString("fa-IR")}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-secondary">
                <span>{me.league}</span>
                <span className="tabular-nums text-rating">{meValue.toLocaleString("fa-IR")}</span>
                <DeltaChip delta={me.delta} />
              </div>
            </div>
          </div>
        ) : (
          <p className="mb-3 text-center text-[11px] font-bold text-secondary">
            وارد شو تا جایگاهت را ببینی
          </p>
        )}

        <Link
          href={playHref}
          className="game-btn-emerald flex min-h-11 w-full items-center justify-center gap-2 text-sm"
        >
          {playLabel}
          <span className="text-xs opacity-85">← صعود</span>
        </Link>
      </section>

      {meOutsidePodium && me ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-xs font-black text-primary">
          <span>#{me.displayRank.toLocaleString("fa-IR")}</span>
          <span className="flex-1">تو خارج از سکو هستی</span>
          <span className="tabular-nums text-rating">{meValue.toLocaleString("fa-IR")}</span>
        </div>
      ) : null}

      {/* Board list */}
      <section>
        <h2 className="mb-1.5 px-0.5 text-[11px] font-black text-secondary">
          ادامه جدول · از #{Math.min(4, rows.length).toLocaleString("fa-IR")}
        </h2>
        <ul className="overflow-hidden rounded-2xl border border-border/50 bg-bg/35">
          {restRows.map((row, idx) => {
            const value = board === "rating" ? row.rating : row.xp;
            return (
              <li
                key={`${row.name}-${row.displayRank}`}
                className={`flex items-center gap-2.5 px-3 py-2.5 ${
                  idx > 0 ? "border-t border-border/35" : ""
                } ${row.me ? "bg-primary/10" : ""}`}
              >
                <span className="w-4 text-center text-[11px] font-black tabular-nums text-secondary">
                  {row.displayRank.toLocaleString("fa-IR")}
                </span>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-black ${
                    row.me
                      ? "border-primary/50 bg-primary/15 text-primary"
                      : "border-border bg-elevated text-text"
                  }`}
                >
                  {row.name.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-black text-text">
                    {row.name}
                    {row.me ? <span className="text-primary"> · تو</span> : null}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="truncate text-[10px] font-bold text-secondary">{row.league}</span>
                    <DeltaChip delta={row.delta} />
                  </div>
                </div>
                <p
                  className={`shrink-0 text-sm font-black tabular-nums ${
                    board === "rating" ? "text-rating" : "text-xp"
                  }`}
                >
                  {value.toLocaleString("fa-IR")}
                </p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
