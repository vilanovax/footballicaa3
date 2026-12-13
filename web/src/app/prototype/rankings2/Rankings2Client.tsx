"use client";

/**
 * FINAL rankings UI (Ship).
 * Podium + climb CTA + short "around me" window (no wall of 20 rows).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import type { LeaderboardBoard } from "@/lib/leaderboard";
import { leagueLabelFa } from "@/lib/league";
import type { RankingsBootstrap } from "@/lib/player-bootstrap";

type Board = LeaderboardBoard;
type BoardRow = {
  rank: number;
  name: string;
  avatarKey?: string | null;
  rating: number;
  xp: number;
  streak: number;
  league: string;
  delta: string;
  me?: boolean;
  displayRank: number;
};

function isHigherBoard(board: Board) {
  return board === "higher" || board === "higher-week";
}

function boardValue(row: { rating: number; xp: number; streak?: number }, board: Board) {
  if (isHigherBoard(board)) return row.streak ?? 0;
  return board === "rating" ? row.rating : row.xp;
}

function boardUnit(board: Board) {
  if (isHigherBoard(board)) return "زنجیره";
  return board === "rating" ? "امتیاز" : "تجربه";
}

const NEIGHBOR_RADIUS = 2;
const BOARD_PREVIEW = 5;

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
    <svg className="h-3.5 w-3.5 text-coin drop-shadow-[0_0_8px_rgba(232,196,95,0.75)]" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M3 17h18l-1.5-9-4.5 4L12 5l-3 7-4.5-4L3 17zm0 2h18v2H3v-2z" />
    </svg>
  );
}

function PodiumStep({
  player,
  board,
  stepH,
}: {
  player: BoardRow;
  board: Board;
  stepH: number;
}) {
  const value = boardValue(player, board);
  const isChamp = player.displayRank === 1;
  const stepBg =
    player.displayRank === 1
      ? "bg-linear-to-b from-[#F5D77F]/55 to-[#B8942E]/35 border-coin/50"
      : player.displayRank === 2
        ? "bg-linear-to-b from-[#C8D6E8]/35 to-[#6B7F99]/25 border-secondary/40"
        : "bg-linear-to-b from-[#E8A57A]/40 to-[#9A5A32]/30 border-fan/45";
  const valueTone = isHigherBoard(board)
    ? "text-fan"
    : board === "rating"
      ? "text-rating"
      : "text-xp";

  return (
    <div className="flex h-full flex-col items-center justify-end">
      <div className="mb-1.5 flex flex-col items-center">
        {isChamp ? <Crown /> : <div className="h-3.5" />}
        <PlayerAvatar
          name={player.name}
          avatarKey={player.avatarKey}
          size={isChamp ? "md" : "sm"}
          className={`mt-0.5 mx-auto !rounded-full ${
            player.me ? "!border-primary ring-2 ring-primary/40" : ""
          }`}
        />
        <div className={`mt-1 max-w-18 truncate text-center font-black text-text ${isChamp ? "text-[11px]" : "text-[10px]"}`}>
          {player.me ? "تو" : player.name}
        </div>
        <div className={`tabular-nums font-black text-[10px] ${valueTone}`}>
          {value.toLocaleString("fa-IR")}
        </div>
      </div>

      <div
        className={`flex w-full flex-col items-center justify-start rounded-t-xl border border-b-0 pt-1.5 ${stepBg}`}
        style={{ height: stepH }}
      >
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-black tabular-nums ${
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

function BoardList({
  rows,
  board,
}: {
  rows: BoardRow[];
  board: Board;
}) {
  if (rows.length === 0) return null;
  const valueTone = isHigherBoard(board)
    ? "text-fan"
    : board === "rating"
      ? "text-rating"
      : "text-xp";
  return (
    <ul className="rank-board-list overflow-hidden rounded-2xl border border-border/50">
      {rows.map((row, idx) => {
        const value = boardValue(row, board);
        return (
          <li
            key={`${row.name}-${row.displayRank}`}
            className={`flex items-center gap-2 px-2.5 py-2 ${
              idx > 0 ? "border-t border-border/35" : ""
            } ${row.me ? "bg-primary/12" : ""}`}
          >
            <span className="w-4 text-center text-[11px] font-black tabular-nums text-secondary">
              {row.displayRank.toLocaleString("fa-IR")}
            </span>
            <PlayerAvatar
              name={row.name}
              avatarKey={row.avatarKey}
              size="sm"
              className={`!rounded-full ${row.me ? "!border-primary" : ""}`}
              ring={Boolean(row.me)}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-black text-text">
                {row.me ? "تو" : row.name}
              </p>
              {row.delta !== "0" ? (
                <div className="mt-0.5">
                  <DeltaChip delta={row.delta} />
                </div>
              ) : null}
            </div>
            <p className={`shrink-0 text-[13px] font-black tabular-nums ${valueTone}`}>
              {value.toLocaleString("fa-IR")}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** Prefer ranks around the viewer; fall back to the top of the rest table. */
function pickFocusRows(rest: BoardRow[], meRank: number | null): BoardRow[] {
  if (rest.length === 0) return [];
  if (!meRank || meRank <= 3) {
    return rest.slice(0, BOARD_PREVIEW);
  }

  const idx = rest.findIndex((r) => r.displayRank === meRank);
  if (idx < 0) {
    return rest.slice(0, BOARD_PREVIEW);
  }

  const start = Math.max(0, idx - NEIGHBOR_RADIUS);
  const end = Math.min(rest.length, idx + NEIGHBOR_RADIUS + 1);
  let slice = rest.slice(start, end);

  // Keep a stable ~5-row window when near edges.
  if (slice.length < BOARD_PREVIEW) {
    const need = BOARD_PREVIEW - slice.length;
    const growStart = Math.max(0, start - need);
    const growEnd = Math.min(rest.length, end + need);
    slice = rest.slice(growStart, growEnd).slice(0, BOARD_PREVIEW);
  }
  return slice;
}

function rowsFromBootstrap(initial: RankingsBootstrap): BoardRow[] {
  return (initial.data?.rows ?? []).map((row) => ({
    rank: row.rank,
    name: row.name,
    avatarKey: "avatarKey" in row ? (row.avatarKey as string | null) : null,
    rating: row.rating,
    xp: row.xp,
    streak: "streak" in row ? Number(row.streak) || 0 : 0,
    league: leagueLabelFa(row.league),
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
    streak: number;
    league: string;
    name: string;
    avatarKey?: string | null;
  } | null>(() =>
    initial.data?.me
      ? {
          ...initial.data.me,
          streak: "streak" in initial.data.me ? Number(initial.data.me.streak) || 0 : 0,
        }
      : null,
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!seeded);
  const [showFullBoard, setShowFullBoard] = useState(false);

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
          streak?: number;
          league: string;
          name: string;
          avatarKey?: string | null;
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
          streak: row.streak ?? 0,
          displayRank: row.rank,
          delta: row.delta ?? "0",
        })),
      );
      setMeMeta(
        data.me
          ? { ...data.me, streak: data.me.streak ?? 0 }
          : null,
      );
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, [board, router]);

  useEffect(() => {
    setShowFullBoard(false);
  }, [board]);

  useEffect(() => {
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
        avatarKey: meMeta.avatarKey ?? null,
        rating: meMeta.rating,
        xp: meMeta.xp,
        streak: meMeta.streak,
        league: leagueLabelFa(meMeta.league),
        delta: "0",
        me: true,
      } satisfies BoardRow;
    }
    return rows[0] ?? null;
  }, [rows, meMeta]);

  const podium = rows.slice(0, 3);
  const meValue = me ? boardValue(me, board) : 0;
  const nearAbove = me
    ? rows.find((r) => r.displayRank === me.displayRank - 1)
    : undefined;
  const gapToNext =
    me && nearAbove ? boardValue(nearAbove, board) - boardValue(me, board) : 0;

  const gapPct =
    me && nearAbove && gapToNext > 0
      ? Math.min(
          96,
          Math.round((meValue / Math.max(1, boardValue(nearAbove, board))) * 100),
        )
      : 100;

  const playHref = isHigherBoard(board)
    ? board === "higher-week"
      ? "/prototype/arena?mode=higher-duel"
      : "/prototype/arena?mode=higher"
    : board === "rating"
      ? "/prototype/arena?mode=ranked"
      : "/prototype/arena?mode=solo";
  const playLabel = isHigherBoard(board)
    ? board === "higher-week"
      ? "دوئل بیشتر/کمتر"
      : "بیشتر/کمتر"
    : board === "rating"
      ? "دوئل رتبه‌ای"
      : "سولو کلاسیک";
  const restRows = rows.filter((r) => r.displayRank > 3);
  const meOnPodium = Boolean(me && me.displayRank <= 3);

  const focusRows = useMemo(
    () => pickFocusRows(restRows, me?.displayRank ?? null),
    [restRows, me?.displayRank],
  );
  const listRows = showFullBoard ? restRows : focusRows;
  const hiddenCount = Math.max(0, restRows.length - focusRows.length);

  const podiumVisual = [podium[1], podium[0], podium[2]].filter(Boolean) as BoardRow[];
  const stepHeights = [56, 84, 44];

  return (
    <div className="space-y-2.5 pb-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inset-0 animate-ping rounded-full bg-danger/70" />
            <span className="relative h-2 w-2 rounded-full bg-danger" />
          </span>
          <span className="text-[11px] font-black text-secondary">
            {loading ? "بارگذاری…" : "زنده"}
          </span>
        </div>
        <div
          className="grid grid-cols-4 gap-0.5 rounded-lg border border-border/50 bg-bg/50 p-0.5"
          role="tablist"
          aria-label="جدول‌ها"
        >
          {(
            [
              ["rating", "امتیاز", "bg-rating text-bg"],
              ["xp", "تجربه", "bg-xp text-bg"],
              ["higher", "زنجیره", "bg-fan text-bg"],
              ["higher-week", "هفته", "bg-fan text-bg"],
            ] as const
          ).map(([id, label, active]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={board === id}
              onClick={() => {
                setBoard(id);
                router.replace(`/prototype/rankings2?board=${id}`, { scroll: false });
              }}
              className={`min-h-8 rounded-md px-1.5 text-[10px] font-black ${
                board === id ? active : "text-secondary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      <section
        className="overflow-hidden rounded-[20px] border border-border/55 bg-linear-to-b from-[#2a3d55] to-[#101820]"
        aria-label="سکو برتر"
      >
        <div className="pointer-events-none h-10 bg-[radial-gradient(ellipse_at_50%_0%,rgba(232,196,95,0.22),transparent_70%)]" />
        <div className="-mt-6 grid grid-cols-3 items-end gap-2 px-3">
          {podiumVisual.length > 0 ? (
            podiumVisual.map((player, i) => (
              <PodiumStep
                key={`${player.name}-${player.displayRank}`}
                player={player}
                board={board}
                stepH={stepHeights[i] ?? 44}
              />
            ))
          ) : (
            <p className="col-span-3 mb-6 text-center text-xs font-bold text-secondary">
              هنوز بازیکنی در جدول نیست
            </p>
          )}
        </div>
        <div className="h-1.5 bg-linear-to-b from-border/40 to-transparent" />
      </section>

      <section className="rounded-2xl border border-primary/35 bg-primary/8 p-3">
        {me && meOnPodium && nearAbove && gapToNext > 0 ? (
          <>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px] font-black">
              <span className="text-text">تا رتبه بالاتر</span>
              <span className="tabular-nums text-fan">
                {gapToNext.toLocaleString("fa-IR")} {boardUnit(board)}
              </span>
            </div>
            <div className="mb-3 h-2.5 overflow-hidden rounded-full bg-bg/80">
              <div
                className="h-full rounded-full bg-linear-to-l from-primary to-[#3CB878] shadow-[0_0_12px_rgba(105,221,160,0.5)]"
                style={{ width: `${gapPct}%` }}
              />
            </div>
          </>
        ) : me && me.displayRank === 1 ? (
          <p className="mb-3 text-center text-xs font-black text-coin">تاج مال توست — نگهش دار</p>
        ) : me ? (
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="text-xs font-black text-primary">
              رتبه #{me.displayRank.toLocaleString("fa-IR")}
            </div>
            <div className="text-[12px] font-black tabular-nums text-rating">
              {meValue.toLocaleString("fa-IR")}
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

      <section className="space-y-1.5">
        <BoardList rows={listRows} board={board} />

        {hiddenCount > 0 || showFullBoard ? (
          <button
            type="button"
            onClick={() => setShowFullBoard((v) => !v)}
            className="flex w-full items-center justify-center rounded-xl border border-border/40 bg-bg/25 py-2 text-[11px] font-black text-secondary"
          >
            {showFullBoard ? "نمایش کمتر" : "نمایش بیشتر"}
          </button>
        ) : null}
      </section>
    </div>
  );
}
