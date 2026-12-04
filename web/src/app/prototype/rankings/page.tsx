"use client";

import { useMemo, useState } from "react";
import { FutureBadge } from "@/components/prototype/ui";
import { demoPlayer, leaderboard } from "@/lib/prototype-data";

type Board = "rating" | "xp";

function RankBadge({ rank, me }: { rank: number; me?: boolean }) {
  if (rank <= 3) {
    const styles =
      rank === 1
        ? "bg-gradient-to-b from-[#F5D77F] to-[#D9AD3E] text-[#1A1405] shadow-[0_0_14px_rgba(232,196,95,0.4)]"
        : rank === 2
          ? "bg-gradient-to-b from-[#D7E3F4] to-[#9BB0C9] text-[#152033]"
          : "bg-gradient-to-b from-[#E8A57A] to-[#C67A43] text-[#1A120C]";
    return (
      <span className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-black ${styles}`}>
        {rank.toLocaleString("fa-IR")}
      </span>
    );
  }
  return (
    <span
      className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-black tabular-nums ${
        me ? "bg-primary/20 text-primary" : "bg-elevated text-secondary"
      }`}
    >
      {rank.toLocaleString("fa-IR")}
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

  return (
    <div className="space-y-4">
      <section className="hero-matchday-card relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-rating/15 blur-2xl" />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <div className="angled-tag mb-2 rounded-md border border-rating/45 bg-rating/15 px-2.5 py-0.5">
              <span className="text-[10px] font-black text-rating">LEADERBOARD · Classic</span>
            </div>
            <h1 className="text-xl font-black text-text">رتبه‌بندی</h1>
            <p className="mt-1 text-xs font-bold text-secondary">
              Ship: Rating و XP · بقیه بوردها بعداً
            </p>
          </div>
          <div className="rounded-2xl border border-primary/35 bg-bg/70 px-3 py-2 text-center">
            <div className="text-[10px] font-bold text-secondary">جایگاه تو</div>
            <div className="text-lg font-black tabular-nums text-primary">
              #{me.displayRank.toLocaleString("fa-IR")}
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-border/70 bg-bg/60 px-2 py-2">
            <div className="text-[10px] font-bold text-secondary">لیگ</div>
            <div className="text-xs font-black text-text">{demoPlayer.league}</div>
          </div>
          <div className="rounded-xl border border-border/70 bg-bg/60 px-2 py-2">
            <div className="text-[10px] font-bold text-secondary">Rating</div>
            <div className="text-xs font-black tabular-nums text-rating">
              {demoPlayer.rating.toLocaleString("fa-IR")}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-bg/60 px-2 py-2">
            <div className="text-[10px] font-bold text-secondary">XP</div>
            <div className="text-xs font-black tabular-nums text-xp">
              {demoPlayer.xp.toLocaleString("fa-IR")}
            </div>
          </div>
        </div>
      </section>

      <div className="game-card grid grid-cols-2 gap-1 p-1.5">
        <button
          type="button"
          onClick={() => setBoard("rating")}
          className={`h-11 rounded-xl text-sm font-black transition-all ${
            board === "rating"
              ? "bg-gradient-to-b from-[#A9C9F5] to-[#6D9EE0] text-bg shadow-[0_3px_0_#3E6AA6]"
              : "text-secondary"
          }`}
        >
          Rating
        </button>
        <button
          type="button"
          onClick={() => setBoard("xp")}
          className={`h-11 rounded-xl text-sm font-black transition-all ${
            board === "xp"
              ? "bg-gradient-to-b from-[#D4C0F8] to-[#A988E8] text-bg shadow-[0_3px_0_#6E4FB0]"
              : "text-secondary"
          }`}
        >
          XP
        </button>
      </div>

      {/* Podium */}
      <section className="game-card p-3">
        <div className="mb-3 text-center text-[11px] font-black text-secondary">سکو برتر</div>
        <div className="flex items-end justify-center gap-2">
          {[podium[1], podium[0], podium[2]].map((player, visualIndex) => {
            if (!player) return null;
            const height = visualIndex === 1 ? "h-24" : visualIndex === 0 ? "h-20" : "h-16";
            const accent =
              player.displayRank === 1
                ? "border-coin/50 from-coin/25"
                : player.displayRank === 2
                  ? "border-secondary/40 from-secondary/15"
                  : "border-fan/40 from-fan/20";
            return (
              <div key={player.name} className="flex w-[30%] flex-col items-center">
                <div
                  className={`mb-2 flex h-10 w-10 items-center justify-center rounded-full border-2 bg-elevated text-sm font-black ${
                    player.me ? "border-primary text-primary" : "border-border text-text"
                  }`}
                >
                  {player.name.charAt(0)}
                </div>
                <div className="mb-1 truncate text-[11px] font-black text-text">{player.name}</div>
                <div
                  className={`flex ${height} w-full flex-col items-center justify-start rounded-t-2xl border bg-gradient-to-b to-transparent pt-2 ${accent}`}
                >
                  <span className="text-xs font-black text-text">
                    #{player.displayRank.toLocaleString("fa-IR")}
                  </span>
                  <span
                    className={`mt-1 text-[11px] font-black tabular-nums ${
                      board === "rating" ? "text-rating" : "text-xp"
                    }`}
                  >
                    {board === "rating"
                      ? player.rating.toLocaleString("fa-IR")
                      : player.xp.toLocaleString("fa-IR")}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-black text-text">
            {board === "rating" ? "جدول Rating Classic" : "جدول XP"}
          </h2>
          <span className="text-[11px] font-bold text-secondary">فصل جاری</span>
        </div>

        {rows.map((row) => {
          const value = board === "rating" ? row.rating : row.xp;
          const deltaPositive = row.delta.startsWith("+");
          const deltaNeutral = row.delta === "0";
          return (
            <div
              key={`${row.name}-${row.displayRank}`}
              className={`flex items-center gap-3 rounded-2xl border px-3 py-3 ${
                row.me
                  ? "border-primary/45 bg-primary/10 shadow-[0_0_18px_rgba(105,221,160,0.12)]"
                  : "border-border/70 bg-surface/70"
              }`}
            >
              <RankBadge rank={row.displayRank} me={row.me} />
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-sm font-black ${
                  row.me
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-border bg-elevated text-text"
                }`}
              >
                {row.name.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-black text-text">
                  {row.name}
                  {row.me ? (
                    <span className="mr-1 text-[11px] font-bold text-primary"> (تو)</span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-[11px] font-bold text-secondary">
                  <span>{row.league}</span>
                  <span
                    className={
                      deltaNeutral
                        ? "text-secondary"
                        : deltaPositive
                          ? "text-primary"
                          : "text-danger"
                    }
                  >
                    {row.delta}
                  </span>
                </div>
              </div>
              <div className="text-left">
                <div
                  className={`text-sm font-black tabular-nums ${
                    board === "rating" ? "text-rating" : "text-xp"
                  }`}
                >
                  {value.toLocaleString("fa-IR")}
                </div>
                <div className="text-[10px] font-bold text-secondary">
                  {board === "rating" ? "Rating" : "XP"}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      <section className="flex items-center justify-between rounded-2xl border border-dashed border-border/70 bg-surface/40 px-3.5 py-3 opacity-70">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-secondary">فن · ثروت · آرشیو فصل</span>
            <FutureBadge />
          </div>
          <p className="mt-0.5 text-[11px] font-bold text-secondary/80">
            بوردهای اضافه بعد از لانچ Ship
          </p>
        </div>
      </section>
    </div>
  );
}
