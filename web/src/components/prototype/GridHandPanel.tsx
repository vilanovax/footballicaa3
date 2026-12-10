"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { faNum } from "@/lib/fa-num";

export type GridCellView = {
  index: number;
  row: string;
  col: string;
  owner: number;
  name: string;
};

export type GridView = {
  status: "OPEN" | "SCORED";
  yourSeat: number;
  yourTurn: boolean;
  dryStreak: number;
  dryLimit: number;
  goalSeat: number | null;
  rows: string[];
  cols: string[];
  cells: GridCellView[];
};

export function GridHandPanel({
  matchId,
  mode,
  initial,
}: {
  matchId: string;
  mode: string;
  initial: GridView;
}) {
  const router = useRouter();
  const [grid, setGrid] = useState(initial);
  const [cell, setCell] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [call, setCall] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const youMark = grid.yourSeat === 0 ? "X" : "O";

  async function submit() {
    if (cell === null || busy || !grid.yourTurn) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/duel/grid-move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, cellIndex: cell, name }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        call?: string;
        completed?: boolean;
        score?: number;
        yourTurn?: boolean;
        grid?: GridView | null;
      };
      if (res.status === 401) {
        router.push("/prototype/login");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "ثبت حرکت ناموفق");
        return;
      }
      setCall(data.call ?? "");
      setName("");
      setCell(null);
      if (data.grid) setGrid(data.grid);
      if (data.completed) {
        router.push(
          `/prototype/result?mode=${mode}&matchId=${matchId}&score=${data.score ?? 0}&total=10`,
        );
        return;
      }
      if (!data.yourTurn) {
        router.push(`/prototype/waiting?matchId=${matchId}`);
      }
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-3 py-4">
      <div className="text-center">
        <div className="text-[10px] font-black tracking-wide text-secondary">TicTacToe · همان مسابقه</div>
        <h1 className="mt-1 text-lg font-black text-text">
          نوبت تو · {youMark}
        </h1>
        <p className="mt-1 text-[11px] font-bold text-secondary">
          نامی بنویس که برای هر دو باشگاه این خانه بازی کرده باشد. بدون تصاحب: {faNum(grid.dryStreak)} از{" "}
          {faNum(grid.dryLimit)}
        </p>
      </div>

      <div className="grid grid-cols-[64px_1fr_1fr_1fr] gap-1.5">
        <div />
        {grid.cols.map((col) => (
          <div key={col} className="truncate text-center text-[10px] font-black text-secondary">
            {col}
          </div>
        ))}
        {grid.rows.map((row, r) => (
          <div key={row} className="contents">
            <div className="flex items-center text-[10px] font-black text-secondary">{row}</div>
            {[0, 1, 2].map((c) => {
              const item = grid.cells[r * 3 + c];
              if (!item) return null;
              const mine = item.owner === grid.yourSeat;
              const taken = item.owner === 0 || item.owner === 1;
              const selected = cell === item.index;
              return (
                <button
                  key={item.index}
                  type="button"
                  disabled={!grid.yourTurn || taken || busy}
                  onClick={() => setCell(item.index)}
                  className={`flex min-h-20 flex-col items-center justify-center rounded-2xl border px-1 text-center ${
                    selected
                      ? "border-primary bg-primary/15"
                      : mine
                        ? "border-primary/40 bg-primary/10"
                        : taken
                          ? "border-rose-400/40 bg-rose-500/10"
                          : "border-border/50 bg-[#101820]"
                  }`}
                >
                  <span className="text-lg font-black text-text">
                    {item.owner === 0 ? "X" : item.owner === 1 ? "O" : "؟"}
                  </span>
                  {item.name ? (
                    <span className="mt-1 line-clamp-2 text-[10px] font-bold text-secondary">{item.name}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <label className="block space-y-1">
        <span className="text-[11px] font-black text-secondary">نام فوتبالیست</span>
        <input
          value={name}
          disabled={!grid.yourTurn || busy}
          onChange={(e) => setName(e.target.value)}
          className="min-h-12 w-full rounded-2xl border border-border/50 bg-[#0f1824] px-3 text-sm font-bold text-text"
          placeholder="بدون گزینهٔ آماده"
        />
      </label>
      {error ? <p className="text-xs font-bold text-rose-300">{error}</p> : null}
      {call ? <p className="text-xs font-black text-text">{call}</p> : null}
      <button
        type="button"
        disabled={busy || cell === null || !name.trim() || !grid.yourTurn}
        onClick={() => void submit()}
        className="min-h-12 rounded-2xl bg-primary text-sm font-black text-bg disabled:opacity-40"
      >
        {busy ? "در حال ثبت" : "ثبت پاسخ"}
      </button>
    </div>
  );
}
