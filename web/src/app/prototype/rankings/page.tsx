"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { demoPlayer, leaderboard } from "@/lib/prototype-data";

/**
 * Rankings — competitive chase first, podium fantasy, then rest of board.
 * No duplicated top-3 in the list. CTA full-width under chase (readable contrast).
 */

type Board = "rating" | "xp";

type BoardRow = (typeof leaderboard)[number] & { displayRank: number };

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

function RankMark({ rank, me, size = "md" }: { rank: number; me?: boolean; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "h-11 w-11 text-sm" : size === "sm" ? "h-8 w-8 text-[11px]" : "h-9 w-9 text-xs";
  if (rank <= 3) {
    const styles =
      rank === 1
        ? "bg-gradient-to-b from-[#F5D77F] to-[#D9AD3E] text-[#1A1405] shadow-[0_0_14px_rgba(232,196,95,0.4)]"
        : rank === 2
          ? "bg-gradient-to-b from-[#D7E3F4] to-[#9BB0C9] text-[#152033]"
          : "bg-gradient-to-b from-[#E8A57A] to-[#C67A43] text-[#1A120C]";
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-xl font-black tabular-nums ${box} ${styles}`}
        aria-label={`رتبه ${rank}`}
      >
        {rank.toLocaleString("fa-IR")}
      </span>
    );
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl border font-black tabular-nums ${box} ${
        me ? "border-primary/50 bg-primary/15 text-primary" : "border-border bg-elevated text-secondary"
      }`}
      aria-label={`رتبه ${rank}`}
    >
      {rank.toLocaleString("fa-IR")}
    </span>
  );
}

function DeltaChip({ delta }: { delta: string }) {
  const neutral = delta === "0";
  const up = delta.startsWith("+");
  const label = neutral ? "بدون تغییر" : up ? `صعود ${delta}` : `نزول ${delta}`;

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-black tabular-nums ${
        neutral
          ? "bg-elevated text-secondary"
          : up
            ? "bg-primary/15 text-primary"
            : "bg-danger/15 text-danger"
      }`}
      title={label}
      aria-label={label}
    >
      <TrendIcon delta={delta} />
      {delta}
    </span>
  );
}

function gapChaseCopy(rank: number, gap: number, board: Board, aboveName?: string) {
  if (rank <= 1) return "نفر اولی — جایگاهت را نگه دار";
  if (!aboveName || gap <= 0) return "";
  const unit = board === "rating" ? "امتیاز" : "XP";
  return `${gap.toLocaleString("fa-IR")} ${unit} تا عبور از ${aboveName}`;
}

function PodiumCard({
  player,
  board,
  featured,
}: {
  player: BoardRow;
  board: Board;
  featured?: boolean;
}) {
  const value = board === "rating" ? player.rating : player.xp;
  const ring =
    player.displayRank === 1
      ? "border-coin/60 bg-gradient-to-b from-coin/20 to-bg/40"
      : player.displayRank === 2
        ? "border-secondary/35 bg-gradient-to-b from-secondary/10 to-bg/40"
        : "border-fan/45 bg-gradient-to-b from-fan/15 to-bg/40";

  return (
    <div
      className={`flex flex-col items-center rounded-2xl border px-2 py-3 text-center ${ring} ${
        featured ? "pb-4 pt-3.5 shadow-[0_8px_20px_rgba(232,196,95,0.18)]" : "opacity-95"
      } ${player.me ? "ring-2 ring-primary/55" : ""}`}
    >
      <RankMark rank={player.displayRank} me={player.me} size={featured ? "lg" : "md"} />
      <div
        className={`mt-2 flex items-center justify-center rounded-full border bg-elevated font-black ${
          featured ? "h-10 w-10 text-sm" : "h-8 w-8 text-xs"
        } ${player.me ? "border-primary/50 text-primary" : "border-border text-text"}`}
        aria-hidden
      >
        {player.name.charAt(0)}
      </div>
      <div className={`mt-1.5 w-full truncate font-black text-text ${featured ? "text-sm" : "text-xs"}`}>
        {player.me ? "تو" : player.name}
      </div>
      <div
        className={`mt-0.5 font-black tabular-nums ${featured ? "text-sm" : "text-xs"} ${
          board === "rating" ? "text-rating" : "text-xp"
        }`}
      >
        {value.toLocaleString("fa-IR")}
      </div>
    </div>
  );
}

export default function RankingsPage() {
  const [board, setBoard] = useState<Board>("rating");

  const rows = useMemo(() => {
    const sorted = [...leaderboard].sort((a, b) =>
      board === "rating" ? b.rating - a.rating : b.xp - a.xp,
    );
    return sorted.map((row, index) => ({ ...row, displayRank: index + 1 }));
  }, [board]);

  const me = rows.find((r) => r.me) ?? rows[2];
  const podium = rows.slice(0, 3);
  const meValue = board === "rating" ? me.rating : me.xp;
  const nearAbove = rows.find((r) => r.displayRank === me.displayRank - 1);
  const gapToNext =
    nearAbove && board === "rating"
      ? nearAbove.rating - me.rating
      : nearAbove
        ? nearAbove.xp - me.xp
        : 0;
  const chase = gapChaseCopy(me.displayRank, gapToNext, board, nearAbove?.name);
  const playHref = board === "rating" ? "/prototype/arena?mode=ranked" : "/prototype/arena?mode=solo";
  const playLabel = board === "rating" ? "دوئل رتبه‌ای" : "سولو کلاسیک";
  const restRows = rows.filter((r) => r.displayRank > 3);
  const meOutsidePodium = me.displayRank > 3;

  // Visual podium order: 2 · 1 · 3 (center = champion). In RTL grid, first cell is rightmost.
  const podiumVisual = [podium[1], podium[0], podium[2]].filter(Boolean) as BoardRow[];

  return (
    <div className="space-y-3.5 pb-2">
      {/* Chase card — info then full-width CTA (no side competition) */}
      <section
        className="game-card relative overflow-hidden border-rating/40 p-3.5"
        aria-labelledby="rankings-title"
      >
        <div className="pointer-events-none absolute -left-8 top-0 h-24 w-24 rounded-full bg-rating/15 blur-2xl" />
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-rating">جدول کلاسیک · فصل جاری</p>
              <h1 id="rankings-title" className="mt-0.5 text-xl font-black text-text">
                جایگاه تو #{me.displayRank.toLocaleString("fa-IR")}
              </h1>
            </div>
            <RankMark rank={me.displayRank} me size="lg" />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold text-secondary">
            <span>{demoPlayer.league}</span>
            <span className="text-border">·</span>
            <span className={`tabular-nums ${board === "rating" ? "text-rating" : "text-xp"}`}>
              {meValue.toLocaleString("fa-IR")} {board === "rating" ? "امتیاز" : "XP"}
            </span>
            <DeltaChip delta={me.delta} />
          </div>

          {chase ? (
            <p className="mt-2 rounded-xl border border-border/60 bg-bg/60 px-2.5 py-2 text-sm font-black text-text">
              {chase}
            </p>
          ) : null}

          <Link
            href={playHref}
            className="game-btn-emerald mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 text-sm"
          >
            {playLabel}
            <span className="text-xs font-extrabold opacity-80">← صعود کن</span>
          </Link>
        </div>
      </section>

      {/* Board tabs */}
      <div
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-border/70 bg-surface/50 p-1.5"
        role="tablist"
        aria-label="نوع جدول"
      >
        <button
          type="button"
          role="tab"
          aria-selected={board === "rating"}
          onClick={() => setBoard("rating")}
          className={`inline-flex min-h-11 items-center justify-center rounded-xl text-sm font-black transition-all ${
            board === "rating"
              ? "bg-gradient-to-b from-[#A9C9F5] to-[#6D9EE0] text-[#0D1726] shadow-[0_3px_0_#3E6AA6]"
              : "text-secondary"
          }`}
        >
          امتیاز
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={board === "xp"}
          onClick={() => setBoard("xp")}
          className={`inline-flex min-h-11 items-center justify-center rounded-xl text-sm font-black transition-all ${
            board === "xp"
              ? "bg-gradient-to-b from-[#D4C0F8] to-[#A988E8] text-bg shadow-[0_3px_0_#6E4FB0]"
              : "text-secondary"
          }`}
        >
          تجربه
        </button>
      </div>

      {/* Classic podium: 2 · 1 · 3 with champion featured */}
      <section aria-label="سه نفر برتر">
        <div className="mb-2 flex items-center justify-between px-0.5">
          <h2 className="text-sm font-black text-secondary">سکو برتر</h2>
          <span className="text-[11px] font-bold text-border">نفرات ۱ تا ۳</span>
        </div>
        <div className="grid grid-cols-3 items-end gap-2.5">
          {podiumVisual.map((player) => (
            <PodiumCard
              key={player.name}
              player={player}
              board={board}
              featured={player.displayRank === 1}
            />
          ))}
        </div>
      </section>

      {meOutsidePodium ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-primary/45 bg-primary/10 px-3 py-2.5">
          <RankMark rank={me.displayRank} me />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black text-primary">تو · {me.name}</p>
            <p className="text-[11px] font-bold text-secondary">{chase || me.league}</p>
          </div>
          <p
            className={`text-sm font-black tabular-nums ${
              board === "rating" ? "text-rating" : "text-xp"
            }`}
          >
            {meValue.toLocaleString("fa-IR")}
          </p>
        </div>
      ) : null}

      {/* Rest of board from #4 */}
      <section aria-labelledby="board-list-title" className="space-y-2">
        <h2 id="board-list-title" className="px-0.5 text-sm font-black text-secondary">
          ادامه جدول
          <span className="mr-1 font-bold text-border">
            · از #{Math.min(4, rows.length).toLocaleString("fa-IR")}
          </span>
        </h2>

        {restRows.length === 0 ? (
          <p className="rounded-2xl border border-border/60 bg-surface/50 px-3 py-3 text-sm font-bold text-secondary">
            فعلاً نفر بیشتری در این بورد نیست.
          </p>
        ) : (
          <ul className="space-y-2">
            {restRows.map((row) => {
              const value = board === "rating" ? row.rating : row.xp;
              return (
                <li key={`${row.name}-${row.displayRank}`}>
                  <article
                    className={`flex min-h-[58px] items-center gap-3 rounded-2xl border px-3 py-2.5 ${
                      row.me
                        ? "border-primary/50 bg-primary/10 shadow-[0_0_16px_rgba(105,221,160,0.12)]"
                        : "border-border/60 bg-surface/60"
                    }`}
                  >
                    {/* Single identity mark: rank badge doubles as avatar frame */}
                    <div className="relative shrink-0">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border text-sm font-black ${
                          row.me
                            ? "border-primary/50 bg-primary/15 text-primary"
                            : "border-border bg-elevated text-text"
                        }`}
                        aria-hidden
                      >
                        {row.name.charAt(0)}
                      </div>
                      <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-md bg-bg px-1 text-[10px] font-black tabular-nums text-secondary ring-1 ring-border">
                        {row.displayRank.toLocaleString("fa-IR")}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black text-text">
                        {row.name}
                        {row.me ? (
                          <span className="mr-1 text-xs font-bold text-primary"> (تو)</span>
                        ) : null}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="truncate text-[11px] font-bold text-secondary">
                          {row.league}
                        </span>
                        <DeltaChip delta={row.delta} />
                      </div>
                    </div>
                    <p
                      className={`shrink-0 text-base font-black tabular-nums ${
                        board === "rating" ? "text-rating" : "text-xp"
                      }`}
                    >
                      {value.toLocaleString("fa-IR")}
                    </p>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
