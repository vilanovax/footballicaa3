"use client";

/**
 * FINAL rankings UI (Ship).
 * Podium + climb CTA + around-me window from the same public population.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import type { LeaderboardBoard } from "@/lib/leaderboard";
import { leagueLabelFa, nextLeagueGap } from "@/lib/league";
import { formatPeriodResetRemaining } from "@/lib/mission-period";
import { faNum } from "@/lib/fa-num";
import { CoinIcon } from "@/components/prototype/CurrencyIcon";
import type { RankingsBootstrap } from "@/lib/player-bootstrap";

const DEFAULT_PODIUM_COINS = [100, 60, 40];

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

type AboveMeta = {
  rank: number;
  name: string;
  value: number;
  gap: number;
};

type MainTab = "rating" | "special" | "xp";

function isScoreBoard(board: Board) {
  return (
    board === "higher" ||
    board === "higher-week" ||
    board === "speed-week" ||
    board === "streak-week" ||
    board === "penalty-week"
  );
}

function isWeeklyBoard(board: Board) {
  return (
    board === "higher-week" ||
    board === "speed-week" ||
    board === "streak-week" ||
    board === "penalty-week"
  );
}

function mainTabOf(board: Board): MainTab {
  if (board === "xp") return "xp";
  if (isScoreBoard(board)) return "special";
  return "rating";
}

function boardValue(row: { rating: number; xp: number; streak?: number }, board: Board) {
  if (isScoreBoard(board)) return row.streak ?? 0;
  return board === "rating" ? row.rating : row.xp;
}

function boardUnit(board: Board) {
  if (board === "speed-week") return "امتیاز سرعت";
  if (board === "streak-week") return "استریک";
  if (board === "penalty-week") return "پنالتی";
  if (board === "higher" || board === "higher-week") return "زنجیره";
  return board === "rating" ? "امتیاز" : "تجربه";
}

function playTarget(board: Board): { href: string; label: string } {
  if (board === "speed-week") return { href: "/prototype/arena?mode=speed", label: "سرعت" };
  if (board === "streak-week") return { href: "/prototype/arena?mode=streak", label: "استریک" };
  if (board === "penalty-week") {
    return { href: "/prototype/arena?mode=penalty", label: "پنالتی" };
  }
  if (board === "higher-week") {
    return { href: "/prototype/arena?mode=higher-duel", label: "دوئل بیشتر/کمتر" };
  }
  if (board === "higher") return { href: "/prototype/arena?mode=higher", label: "بیشتر/کمتر" };
  if (board === "rating") return { href: "/prototype/arena?mode=ranked", label: "دوئل رتبه‌ای" };
  return { href: "/prototype/arena?mode=solo", label: "سولو کلاسیک" };
}

const SPECIAL_FILTERS: { id: Board; label: string }[] = [
  { id: "speed-week", label: "سرعت" },
  { id: "streak-week", label: "استریک" },
  { id: "penalty-week", label: "پنالتی" },
  { id: "higher-week", label: "زنجیره هفته" },
  { id: "higher", label: "زنجیره کل" },
];

const BOARD_PREVIEW = 5;

function Crown() {
  return (
    <svg
      className="h-3.5 w-3.5 text-coin drop-shadow-[0_0_8px_rgba(232,196,95,0.75)]"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M3 17h18l-1.5-9-4.5 4L12 5l-3 7-4.5-4L3 17zm0 2h18v2H3v-2z" />
    </svg>
  );
}

function stepHeightForRank(rank: number) {
  if (rank === 1) return 84;
  if (rank === 2) return 56;
  return 44;
}

function EmptyPodiumStep({ rank, stepH }: { rank: number; stepH: number }) {
  return (
    <div className="flex h-full flex-col items-center justify-end opacity-60">
      <div className="mb-1.5 flex flex-col items-center">
        <div className="h-3.5" />
        <div className="mt-0.5 h-10 w-10 rounded-full border border-dashed border-border/70 bg-bg/35" />
        <div className="mt-1 text-[12px] font-black text-secondary">خالی</div>
        <div className="h-[14px]" />
      </div>
      <div
        className="flex w-full flex-col items-center justify-start rounded-t-xl border border-b-0 border-dashed border-border/60 bg-bg/25 pt-1.5"
        style={{ height: stepH }}
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-bg/50 text-[10px] font-black tabular-nums text-secondary">
          {faNum(rank)}
        </span>
      </div>
    </div>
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
  const valueTone = isScoreBoard(board)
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
          className={`mt-0.5 mx-auto rounded-full! ${
            player.me ? "border-primary! ring-2 ring-primary/40" : ""
          }`}
        />
        <div
          className={`mt-1 max-w-20 truncate text-center font-black text-text ${
            isChamp ? "text-[13px]" : "text-[12px]"
          }`}
        >
          {player.me ? "تو" : player.name}
        </div>
        <div className={`tabular-nums font-black text-[12px] ${valueTone}`}>
          {faNum(value)}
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
          {faNum(player.displayRank)}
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
  const valueTone = isScoreBoard(board)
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
            key={`${row.name}-${row.displayRank}-${row.me ? "me" : idx}`}
            className={`flex items-center gap-2 px-2.5 py-2 ${
              idx > 0 ? "border-t border-border/35" : ""
            } ${row.me ? "bg-primary/12" : ""}`}
          >
            <span className="w-4 text-center text-[11px] font-black tabular-nums text-secondary">
              {faNum(row.displayRank)}
            </span>
            <PlayerAvatar
              name={row.name}
              avatarKey={row.avatarKey}
              size="sm"
              className={`rounded-full! ${row.me ? "border-primary!" : ""}`}
              ring={Boolean(row.me)}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-black text-text">
                {row.me ? "تو" : row.name}
              </p>
            </div>
            <p className={`shrink-0 text-[13px] font-black tabular-nums ${valueTone}`}>
              {faNum(value)}
            </p>
          </li>
        );
      })}
    </ul>
  );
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

function neighborsFromBootstrap(initial: RankingsBootstrap): BoardRow[] {
  const around = initial.data?.around ?? [];
  return around.map((row) => ({
    rank: row.rank,
    name: row.name,
    avatarKey: row.avatarKey,
    rating: row.rating,
    xp: row.xp,
    streak: row.streak,
    league: leagueLabelFa(row.league),
    delta: "0",
    me: row.me,
    displayRank: row.rank,
  }));
}

export default function Rankings2Client({ initial }: { initial: RankingsBootstrap }) {
  const router = useRouter();
  const seeded = Boolean(initial.authed && initial.data);
  const [board, setBoard] = useState<Board>(initial.board);
  const [rows, setRows] = useState<BoardRow[]>(() => rowsFromBootstrap(initial));
  const [aroundRows, setAroundRows] = useState<BoardRow[]>(() =>
    neighborsFromBootstrap(initial),
  );
  const [above, setAbove] = useState<AboveMeta | null>(
    () => initial.data?.above ?? null,
  );
  const [meMeta, setMeMeta] = useState<{
    rank: number;
    rating: number;
    xp: number;
    streak: number;
    league: string;
    name: string;
    avatarKey?: string | null;
    hiddenFromPublic?: boolean;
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
  const [podiumCoins, setPodiumCoins] = useState<number[]>(
    () => initial.data?.podiumCoins ?? DEFAULT_PODIUM_COINS,
  );
  const [resetHint, setResetHint] = useState(() =>
    formatPeriodResetRemaining("weekly", new Date(), faNum),
  );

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
        podiumCoins?: number[];
        rows?: Omit<BoardRow, "displayRank">[];
        around?: {
          rank: number;
          name: string;
          avatarKey?: string | null;
          rating: number;
          xp: number;
          streak: number;
          league: string;
          me: boolean;
        }[];
        above?: AboveMeta | null;
        me?: {
          rank: number;
          rating: number;
          xp: number;
          streak?: number;
          league: string;
          name: string;
          avatarKey?: string | null;
          hiddenFromPublic?: boolean;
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
      if (data.podiumCoins?.length) setPodiumCoins(data.podiumCoins);
      setRows(
        (data.rows ?? []).map((row) => ({
          ...row,
          streak: row.streak ?? 0,
          displayRank: row.rank,
          delta: row.delta ?? "0",
        })),
      );
      setAroundRows(
        (data.around ?? []).map((row) => ({
          ...row,
          streak: row.streak ?? 0,
          displayRank: row.rank,
          delta: "0",
          league: leagueLabelFa(row.league),
        })),
      );
      setAbove(data.above ?? null);
      setMeMeta(
        data.me ? { ...data.me, streak: data.me.streak ?? 0 } : null,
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
      return undefined;
    }
    void refresh();
    return undefined;
  }, [board, initial.board, refresh, rows.length, seeded]);

  useEffect(() => {
    const tick = () => setResetHint(formatPeriodResetRemaining("weekly", new Date(), faNum));
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, []);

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
    return null;
  }, [rows, meMeta]);

  const podium = rows.slice(0, 3);
  const meValue = me ? boardValue(me, board) : 0;
  const gapToNext = above?.gap ?? 0;
  const publicTopValue = podium[0] ? boardValue(podium[0], board) : null;
  /** Rank 1 with nobody above — either tied with the public podium or alone at the top. */
  const soleAtTop = Boolean(me && me.displayRank === 1 && gapToNext <= 0 && !above);
  const hiddenFromPublic = Boolean(meMeta?.hiddenFromPublic);
  const uniqueLead = Boolean(
    !hiddenFromPublic &&
      soleAtTop &&
      publicTopValue !== null &&
      meValue > publicTopValue,
  );
  const tiedAtTop = Boolean(
    soleAtTop && publicTopValue !== null && meValue === publicTopValue,
  );
  const tiedWithAbove = Boolean(me && me.displayRank > 1 && gapToNext <= 0);

  const gapPct =
    me && above && gapToNext > 0
      ? Math.min(96, Math.round((meValue / Math.max(1, above.value)) * 100))
      : 100;

  const { href: playHref, label: playLabel } = playTarget(board);
  const mainTab = mainTabOf(board);

  // Seat order, not dense rank — ties can leave many players on rank 1.
  // Drop podium seats from the list so "me" is not shown twice (podium + table).
  const restRows = rows.slice(3).filter((r) => !r.me || !podium.some((p) => p.me));
  const meInTopThree = podium.some((r) => r.me);
  const useAround = Boolean(
    me &&
      !meInTopThree &&
      me.displayRank > 3 &&
      aroundRows.length > 0 &&
      !showFullBoard,
  );
  const listRowsRaw = showFullBoard
    ? restRows
    : useAround
      ? aroundRows
      : restRows.slice(0, BOARD_PREVIEW);
  // Around-me lists can still include a top-3 seat; never duplicate podium players.
  const podiumKeys = new Set(
    podium.map((p) => `${p.displayRank}:${p.name}:${p.me ? "me" : ""}`),
  );
  const listRows = listRowsRaw.filter(
    (r) => !podiumKeys.has(`${r.displayRank}:${r.name}:${r.me ? "me" : ""}`),
  );
  const hiddenCount = showFullBoard
    ? 0
    : Math.max(0, restRows.length - (useAround ? 0 : listRows.length));
  const listTitle =
    useAround && !showFullBoard ? "اطراف رتبه تو" : meInTopThree ? null : "جدول";

  const leagueGap =
    board === "rating" && meMeta ? nextLeagueGap(meMeta.rating) : null;
  const leaguePct = leagueGap?.pct ?? 100;

  const podiumSlots: Array<BoardRow | null> = [
    podium[1] ?? null,
    podium[0] ?? null,
    podium[2] ?? null,
  ];
  const podiumSlotRanks = [2, 1, 3] as const;
  const showPodiumPrizes = board === "rating" || isWeeklyBoard(board);

  const selectBoard = (id: Board) => {
    if (id === board) return;
    // Drop the previous board immediately so units/ranks do not flicker.
    setBoard(id);
    setRows([]);
    setAroundRows([]);
    setAbove(null);
    setMeMeta(null);
    setError("");
    setLoading(true);
    setShowFullBoard(false);
    router.replace(`/prototype/rankings2?board=${id}`, { scroll: false });
  };

  return (
    <div className="relative space-y-2.5 pb-20">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-secondary">
          {loading ? "بارگذاری…" : boardUnit(board)}
        </span>
        <div
          className="grid grid-cols-3 gap-0.5 rounded-lg border border-border/50 bg-bg/50 p-0.5"
          role="tablist"
          aria-label="جدول‌ها"
        >
          {(
            [
              ["rating", "لیگ رنکد", "/icons/ranked.png"],
              ["special", "زمین ویژه", "/icons/field.png"],
              ["xp", "تجربه", "/icons/xp-board.png"],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-label={label}
              aria-selected={mainTab === id}
              onClick={() => {
                if (id === "rating") selectBoard("rating");
                else if (id === "xp") selectBoard("xp");
                else selectBoard(isScoreBoard(board) ? board : "speed-week");
              }}
              className={`rank-board-tab${mainTab === id ? " is-on" : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={icon} alt="" aria-hidden className="rank-board-tab-icon" />
              <span className="rank-board-tab-label">
                {id === "rating" ? "رنکد" : id === "special" ? "ویژه" : "تجربه"}
              </span>
            </button>
          ))}
        </div>
      </div>

      {mainTab === "special" ? (
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="فیلتر ویژه">
          {SPECIAL_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={board === f.id}
              onClick={() => selectBoard(f.id)}
              className={`min-h-8 rounded-full border px-2.5 text-[10px] font-black ${
                board === f.id
                  ? "border-fan/55 bg-fan/20 text-fan"
                  : "border-border/45 bg-bg/40 text-secondary"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      ) : null}

      {isWeeklyBoard(board) ? (
        <p className="text-center text-[12px] font-bold text-secondary">{resetHint}</p>
      ) : null}

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      {showPodiumPrizes ? (
        <div className="rounded-xl border border-coin/35 bg-coin/10 px-3 py-2 text-center">
          <p className="text-[12px] font-black text-coin">جایزه پایان هفته · سکو ۱ تا ۳</p>
          <p
            className="mt-0.5 inline-flex items-center justify-center gap-1 text-[11px] font-bold tabular-nums text-text"
            aria-label={`سکه ${faNum(podiumCoins[0] ?? 100)}، ${faNum(podiumCoins[1] ?? 60)}، ${faNum(podiumCoins[2] ?? 40)}`}
          >
            {faNum(podiumCoins[0] ?? 100)} · {faNum(podiumCoins[1] ?? 60)} ·{" "}
            {faNum(podiumCoins[2] ?? 40)}
            <CoinIcon />
          </p>
          <p className="mt-1 text-[11px] font-bold text-secondary">
            دوشنبه نیمه‌شب تهران خودکار واریز می‌شود
          </p>
        </div>
      ) : null}

      <section
        className="overflow-hidden rounded-[20px] border border-border/55 bg-linear-to-b from-[#2a3d55] to-[#101820]"
        aria-label="سکو برتر"
      >
        <div className="pointer-events-none h-10 bg-[radial-gradient(ellipse_at_50%_0%,rgba(232,196,95,0.22),transparent_70%)]" />
        <div className="-mt-6 grid grid-cols-3 items-end gap-2 px-3">
          {podium[0] ? (
            podiumSlots.map((player, i) => {
              const slotRank = podiumSlotRanks[i] ?? 3;
              const stepH = stepHeightForRank(player?.displayRank ?? slotRank);
              return player ? (
                <PodiumStep
                  key={`${player.name}-${player.displayRank}-${i}`}
                  player={player}
                  board={board}
                  stepH={stepH}
                />
              ) : (
                <EmptyPodiumStep key={`empty-${slotRank}`} rank={slotRank} stepH={stepH} />
              );
            })
          ) : (
            <p className="col-span-3 mb-6 text-center text-xs font-bold text-secondary">
              هنوز بازیکنی در جدول نیست
            </p>
          )}
        </div>
        <div className="h-1.5 bg-linear-to-b from-border/40 to-transparent" />
      </section>

      <section className="rounded-2xl border border-primary/35 bg-primary/8 p-3">
        {loading && !me ? (
          <p className="mb-3 text-center text-[11px] font-bold text-secondary">بارگذاری جایگاه…</p>
        ) : me && uniqueLead ? (
          <p className="mb-3 text-center text-xs font-black text-coin">
            تاج مال توست — نگهش دار
          </p>
        ) : me && tiedAtTop ? (
          <p className="mb-3 text-center text-xs font-black text-coin">
            برابر با صدر — نگهش دار
          </p>
        ) : me && gapToNext > 0 && above ? (
          <>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px] font-black">
              <span className="text-text">تا رتبه بالاتر</span>
              <span className="tabular-nums text-fan">
                {faNum(gapToNext)} {boardUnit(board)}
              </span>
            </div>
            <div className="mb-3 h-2.5 overflow-hidden rounded-full bg-bg/80">
              <div
                className="h-full rounded-full bg-linear-to-l from-primary to-[#3CB878] shadow-[0_0_12px_rgba(105,221,160,0.5)]"
                style={{ width: `${gapPct}%` }}
              />
            </div>
          </>
        ) : me && tiedWithAbove ? (
          <p className="mb-3 text-center text-xs font-black text-primary">
            برابر با نفر بالاتر
          </p>
        ) : hiddenFromPublic ? (
          <p className="mb-3 text-center text-[11px] font-bold text-secondary">
            این حساب در جدول عمومی نیست. عدد خانه امتیاز لیگ است، نه جایگاه جدول.
          </p>
        ) : me && me.displayRank > 0 ? (
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="text-xs font-black text-primary">
              رتبه {faNum(me.displayRank)}
            </div>
            <div className="text-[12px] font-black tabular-nums text-rating">
              {faNum(meValue)} {boardUnit(board)}
            </div>
          </div>
        ) : me ? (
          <p className="mb-3 text-center text-[11px] font-bold text-secondary">
            هنوز در این جدول نیستی
          </p>
        ) : (
          <p className="mb-3 text-center text-[11px] font-bold text-secondary">
            وارد شو تا جایگاهت را ببینی
          </p>
        )}

        {leagueGap ? (
          <div className="mb-3">
            <div className="mb-1 flex items-center justify-between text-[10px] font-black">
              <span className="text-secondary">{leagueLabelFa(leagueGap.current)}</span>
              <span className="text-rating">
                {leagueGap.need > 0
                  ? `${faNum(leagueGap.need)} تا ${leagueLabelFa(leagueGap.next)}`
                  : leagueLabelFa(leagueGap.next)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-bg/80">
              <div
                className="h-full rounded-full bg-linear-to-l from-rating to-coin"
                style={{ width: `${leaguePct}%` }}
              />
            </div>
          </div>
        ) : null}

        <Link
          href={playHref}
          className="game-btn-emerald flex min-h-11 w-full items-center justify-center gap-2 text-sm"
        >
          {playLabel}
        </Link>
      </section>

      <section className="space-y-1.5">
        {listTitle ? (
          <p className="px-0.5 text-[11px] font-black text-secondary">{listTitle}</p>
        ) : null}
        <BoardList rows={listRows} board={board} />

        {hiddenCount > 0 || showFullBoard || (useAround && restRows.length > 0) ? (
          <button
            type="button"
            onClick={() => setShowFullBoard((v) => !v)}
            className="flex w-full items-center justify-center rounded-xl border border-border/40 bg-bg/25 py-2 text-[11px] font-black text-secondary"
          >
            {showFullBoard ? "نمایش کمتر" : useAround ? "جدول برترها" : "نمایش بیشتر"}
          </button>
        ) : null}
      </section>

      {me ? (
        <div className="sticky bottom-2 z-10 rounded-2xl border border-primary/45 bg-[#121c2a]/95 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur">
          <div className="flex items-center gap-2">
            <span className="w-5 text-center text-[11px] font-black tabular-nums text-primary">
              {me.displayRank > 0 ? faNum(me.displayRank) : "—"}
            </span>
            <PlayerAvatar
              name={me.name}
              avatarKey={me.avatarKey}
              size="sm"
              className="rounded-full! border-primary!"
              ring
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-black text-text">تو</p>
              {gapToNext > 0 ? (
                <p className="text-[12px] font-bold text-secondary">
                  {faNum(gapToNext)} تا نفر بالاتر
                </p>
              ) : (
                <p className="text-[12px] font-bold text-secondary">{me.league}</p>
              )}
            </div>
            <p className="shrink-0 text-[13px] font-black tabular-nums text-primary">
              {faNum(meValue)}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
