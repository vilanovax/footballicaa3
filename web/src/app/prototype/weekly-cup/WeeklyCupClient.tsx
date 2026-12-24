"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import { faNum } from "@/lib/fa-num";

type BoardRow = {
  rank: number;
  name: string;
  avatarKey?: string | null;
  correctCount: number;
  bestCorrect: number;
  attemptCount: number;
  me?: boolean;
};

type CupPayload = {
  ok?: boolean;
  error?: string;
  weekKey?: string;
  categorySlug?: string;
  titleFa?: string;
  resetsAt?: string;
  questionCount?: number;
  totalPlayers?: number;
  me?: {
    correctCount: number;
    attemptCount: number;
    bestCorrect: number;
    rank: number | null;
  } | null;
  board?: BoardRow[];
};

export function WeeklyCupClient() {
  const router = useRouter();
  const [data, setData] = useState<CupPayload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/weekly-cup");
      const json = (await res.json()) as CupPayload;
      if (res.status === 401) {
        router.push("/prototype/login?next=/prototype/weekly-cup");
        return;
      }
      if (!res.ok || !json.ok) {
        setError(json.error || "بارگذاری کاپ ناموفق");
        return;
      }
      setData(json);
      setError("");
    } catch {
      setError("خطای شبکه");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const board = data?.board ?? [];

  return (
    <div className="cup-stage mx-auto flex min-h-full w-full max-w-md flex-col gap-3 px-3 pb-24 pt-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-xl font-black text-text">کاپ هفته</h1>
        <Link href="/prototype/play" className="text-[11px] font-extrabold text-primary">
          مرکز بازی
        </Link>
      </div>

      {loading ? (
        <p className="text-sm font-bold text-secondary">در حال بارگذاری…</p>
      ) : error ? (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-bold text-danger">
          {error}
        </p>
      ) : (
        <>
          <section className="cup-hero">
            <h2 className="cup-hero-title">{data?.titleFa ?? "—"}</h2>
            {data?.me ? (
              <p className="cup-hero-standing">
                رتبه {data.me.rank != null ? faNum(data.me.rank) : "—"}
                <span aria-hidden> · </span>
                بهترین {faNum(data.me.bestCorrect)} درست
              </p>
            ) : null}
            <Link href="/prototype/arena?mode=weekly-cup" className="cup-hero-cta">
              بازی
            </Link>
          </section>

          <section>
            <div className="mb-2 flex items-end justify-between">
              <h3 className="text-sm font-black text-text">جدول هفته</h3>
              <button
                type="button"
                onClick={() => void load()}
                className="text-[10px] font-bold text-primary"
              >
                تازه‌سازی
              </button>
            </div>
            {board.length === 0 ? (
              <p className="rounded-xl border border-border/40 bg-elevated/40 px-3 py-4 text-center text-xs font-bold text-secondary">
                هنوز کسی روی جدول نیست — اول باش
              </p>
            ) : (
              <ul className="space-y-1.5">
                {board.map((row) => (
                  <li
                    key={`${row.rank}-${row.name}`}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                      row.me
                        ? "border-coin/50 bg-coin/10"
                        : "border-border/40 bg-elevated/35"
                    }`}
                  >
                    <span className="num-fa w-6 text-center text-xs font-black text-secondary">
                      {faNum(row.rank)}
                    </span>
                    <PlayerAvatar
                      name={row.name}
                      avatarKey={row.avatarKey}
                      size="md"
                      className="shrink-0 !rounded-full"
                      ring={false}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-black text-text">
                        {row.name}
                        {row.me ? " · تو" : ""}
                      </div>
                      <div className="text-[10px] font-bold text-secondary">
                        بهترین {faNum(row.bestCorrect)} درست · {faNum(row.attemptCount)} تلاش
                      </div>
                    </div>
                    <span className="num-fa text-sm font-black text-coin">
                      {faNum(row.correctCount)} درست
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
