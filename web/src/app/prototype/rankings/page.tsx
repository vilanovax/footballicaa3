"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FutureBadge } from "@/components/prototype/ui";
import { demoPlayer, leaderboard } from "@/lib/prototype-data";

/**
 * Rankings — game-ui-design:
 * - Glance: your place first, then podium, then full list
 * - Progressive disclosure: score label + value + delta icon
 * - Large touch tabs; readable type; you-row always obvious
 * - Color never the only signal for up/down
 */

type Board = "rating" | "xp";

function TrendIcon({ delta }: { delta: string }) {
  if (delta === "0") {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
        <path d="M5 12h14" />
      </svg>
    );
  }
  if (delta.startsWith("+")) {
    return (
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    );
  }
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
      <path d="M12 5v14M19 12l-7 7-7-7" />
    </svg>
  );
}

function RankBadge({ rank, me }: { rank: number; me?: boolean }) {
  if (rank <= 3) {
    const styles =
      rank === 1
        ? "bg-gradient-to-b from-[#F5D77F] to-[#D9AD3E] text-[#1A1405] shadow-[0_0_14px_rgba(232,196,95,0.4)]"
        : rank === 2
          ? "bg-gradient-to-b from-[#D7E3F4] to-[#9BB0C9] text-[#152033]"
          : "bg-gradient-to-b from-[#E8A57A] to-[#C67A43] text-[#1A120C]";
    return (
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-2xl text-sm font-black tabular-nums ${styles}`}
        aria-label={`رتبه ${rank}`}
      >
        {rank.toLocaleString("fa-IR")}
      </span>
    );
  }
  return (
    <span
      className={`flex h-11 w-11 items-center justify-center rounded-2xl text-sm font-black tabular-nums ${
        me ? "bg-primary/20 text-primary" : "bg-elevated text-secondary"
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
      className={`inline-flex min-h-8 items-center gap-1 rounded-xl px-2 py-1 text-sm font-black tabular-nums ${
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

  return (
    <div className="space-y-4 pb-2">
      {/* Glance: your standing */}
      <section
        className="hero-matchday-card relative overflow-hidden p-5"
        aria-labelledby="rankings-title"
      >
        <div className="pointer-events-none absolute -left-10 -top-8 h-36 w-36 rounded-full bg-rating/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-10 -right-6 h-28 w-28 rounded-full bg-primary/15 blur-3xl" />

        <div className="relative z-10">
          <p className="mb-1 text-sm font-bold text-rating">جدول Classic</p>
          <h1 id="rankings-title" className="text-2xl font-black text-text">
            جایگاه تو: #{me.displayRank.toLocaleString("fa-IR")}
          </h1>
          <p className="mt-2 text-sm font-bold leading-relaxed text-secondary">
            {demoPlayer.league}
            {gapToTopCopy(me.displayRank, gapToNext, board, nearAbove?.name)}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              {
                label: "رتبه",
                value: `#${me.displayRank.toLocaleString("fa-IR")}`,
                tone: "text-primary",
              },
              {
                label: board === "rating" ? "Rating" : "XP",
                value: meValue.toLocaleString("fa-IR"),
                tone: board === "rating" ? "text-rating" : "text-xp",
              },
              {
                label: "تغییر",
                value: me.delta,
                tone: me.delta.startsWith("+")
                  ? "text-primary"
                  : me.delta === "0"
                    ? "text-secondary"
                    : "text-danger",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-border/60 bg-bg/55 px-2 py-2.5 text-center"
              >
                <div className="text-sm font-bold text-secondary">{stat.label}</div>
                <div className={`mt-0.5 text-base font-black tabular-nums ${stat.tone}`}>
                  {stat.value}
                </div>
              </div>
            ))}
          </div>

          <Link
            href="/prototype/play"
            className="game-btn-blue mt-4 inline-flex min-h-12 w-full items-center justify-center text-sm"
          >
            برو بالاتر — بازی کن
          </Link>
        </div>
      </section>

      {/* Board switch */}
      <div
        className="game-card grid grid-cols-2 gap-1.5 p-1.5"
        role="tablist"
        aria-label="نوع جدول"
      >
        <button
          type="button"
          role="tab"
          aria-selected={board === "rating"}
          onClick={() => setBoard("rating")}
          className={`inline-flex min-h-12 items-center justify-center rounded-xl text-sm font-black transition-all ${
            board === "rating"
              ? "bg-gradient-to-b from-[#A9C9F5] to-[#6D9EE0] text-[#0D1726] shadow-[0_3px_0_#3E6AA6]"
              : "text-secondary"
          }`}
        >
          Rating
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={board === "xp"}
          onClick={() => setBoard("xp")}
          className={`inline-flex min-h-12 items-center justify-center rounded-xl text-sm font-black transition-all ${
            board === "xp"
              ? "bg-gradient-to-b from-[#D4C0F8] to-[#A988E8] text-bg shadow-[0_3px_0_#6E4FB0]"
              : "text-secondary"
          }`}
        >
          XP
        </button>
      </div>

      {/* Podium — top 3 glance */}
      <section className="game-card p-4" aria-label="سکو برتر">
        <h2 className="mb-3 text-center text-sm font-black text-secondary">سکو برتر</h2>
        <div className="flex items-end justify-center gap-2">
          {[podium[1], podium[0], podium[2]].map((player, visualIndex) => {
            if (!player) return null;
            const height = visualIndex === 1 ? "h-28" : visualIndex === 0 ? "h-24" : "h-20";
            const value = board === "rating" ? player.rating : player.xp;
            const medal =
              player.displayRank === 1 ? "۱ طلا" : player.displayRank === 2 ? "۲ نقره" : "۳ برنز";
            const accent =
              player.displayRank === 1
                ? "border-coin/50 from-coin/30"
                : player.displayRank === 2
                  ? "border-secondary/40 from-secondary/20"
                  : "border-fan/40 from-fan/25";

            return (
              <div key={player.name} className="flex w-[31%] flex-col items-center">
                <div
                  className={`mb-2 flex h-12 w-12 items-center justify-center rounded-2xl border-2 bg-elevated text-base font-black ${
                    player.me ? "border-primary text-primary" : "border-border text-text"
                  }`}
                  aria-hidden
                >
                  {player.name.charAt(0)}
                </div>
                <div className="mb-1 w-full truncate text-center text-sm font-black text-text">
                  {player.name}
                  {player.me ? " (تو)" : ""}
                </div>
                <div
                  className={`flex ${height} w-full flex-col items-center rounded-t-2xl border bg-gradient-to-b to-transparent pt-2.5 ${accent}`}
                  aria-label={`${medal}: ${player.name}`}
                >
                  <span className="text-sm font-black text-text">
                    #{player.displayRank.toLocaleString("fa-IR")}
                  </span>
                  <span
                    className={`mt-1 text-sm font-black tabular-nums ${
                      board === "rating" ? "text-rating" : "text-xp"
                    }`}
                  >
                    {value.toLocaleString("fa-IR")}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sticky you strip for mid-list context */}
      <section
        aria-label="خلاصه جایگاه تو"
        className="sticky top-0 z-10 -mx-0.5 rounded-2xl border border-primary/45 bg-[#132030]/95 px-3.5 py-3 shadow-[0_8px_20px_rgba(0,0,0,0.35)] backdrop-blur-md"
      >
        <div className="flex items-center gap-3">
          <RankBadge rank={me.displayRank} me />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-black text-primary">تو · {me.name}</p>
            <p className="mt-0.5 text-sm font-bold text-secondary">{me.league}</p>
          </div>
          <div className="text-left">
            <p
              className={`text-base font-black tabular-nums ${
                board === "rating" ? "text-rating" : "text-xp"
              }`}
            >
              {meValue.toLocaleString("fa-IR")}
            </p>
            <DeltaChip delta={me.delta} />
          </div>
        </div>
      </section>

      {/* Full list */}
      <section aria-labelledby="board-list-title" className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 id="board-list-title" className="text-base font-black text-text">
            {board === "rating" ? "جدول Rating" : "جدول XP"}
          </h2>
          <span className="text-sm font-bold text-secondary">فصل جاری</span>
        </div>

        <ul className="space-y-2">
          {rows.map((row) => {
            const value = board === "rating" ? row.rating : row.xp;
            return (
              <li key={`${row.name}-${row.displayRank}`}>
                <article
                  className={`flex min-h-[72px] items-center gap-3 rounded-2xl border px-3 py-3 ${
                    row.me
                      ? "border-primary/50 bg-primary/10 shadow-[0_0_18px_rgba(105,221,160,0.12)]"
                      : "border-border/70 bg-surface/70"
                  }`}
                >
                  <RankBadge rank={row.displayRank} me={row.me} />
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-base font-black ${
                      row.me
                        ? "border-primary/50 bg-primary/15 text-primary"
                        : "border-border bg-elevated text-text"
                    }`}
                    aria-hidden
                  >
                    {row.name.charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-black text-text">
                      {row.name}
                      {row.me ? (
                        <span className="mr-1 text-sm font-bold text-primary"> (تو)</span>
                      ) : null}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-secondary">{row.league}</span>
                      <DeltaChip delta={row.delta} />
                    </div>
                  </div>
                  <div className="shrink-0 text-left">
                    <p
                      className={`text-base font-black tabular-nums ${
                        board === "rating" ? "text-rating" : "text-xp"
                      }`}
                    >
                      {value.toLocaleString("fa-IR")}
                    </p>
                    <p className="text-sm font-bold text-secondary">
                      {board === "rating" ? "Rating" : "XP"}
                    </p>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex items-center justify-between rounded-2xl border border-dashed border-border/60 bg-surface/30 px-3.5 py-3 opacity-65">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-secondary">فن · ثروت · آرشیو فصل</span>
            <FutureBadge />
          </div>
          <p className="mt-0.5 text-sm font-bold text-secondary/80">بوردهای اضافه بعد از لانچ</p>
        </div>
      </section>
    </div>
  );
}

function gapToTopCopy(
  rank: number,
  gap: number,
  board: Board,
  aboveName?: string,
): string {
  if (rank <= 1) return " — نفر اولی.";
  if (!aboveName || gap <= 0) return "";
  const unit = board === "rating" ? "امتیاز" : "XP";
  return ` — ${gap.toLocaleString("fa-IR")} ${unit} تا ${aboveName}`;
}
