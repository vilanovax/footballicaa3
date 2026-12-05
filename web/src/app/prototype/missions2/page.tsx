"use client";

/**
 * FINAL missions UI (Ship) — live /api/missions + claim.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type MissionItem = {
  id: string;
  code: string;
  title: string;
  hint: string;
  period: "daily" | "weekly";
  progress: number;
  target: number;
  xp: number;
  coin: number;
  money: number;
  done: boolean;
  claimed: boolean;
};

type MissionState = "claimable" | "active" | "claimed";

function getState(m: MissionItem): MissionState {
  const done = Boolean(m.done || m.progress >= m.target);
  if (done && !m.claimed) return "claimable";
  if (done && m.claimed) return "claimed";
  return "active";
}

function sortMissions(list: MissionItem[]) {
  const rank: Record<MissionState, number> = { claimable: 0, active: 1, claimed: 2 };
  return [...list].sort((a, b) => {
    const diff = rank[getState(a)] - rank[getState(b)];
    if (diff !== 0) return diff;
    return b.progress / Math.max(b.target, 1) - a.progress / Math.max(a.target, 1);
  });
}

function missionKind(mission: MissionItem): "ranked" | "classic" | "play" {
  const blob = `${mission.code} ${mission.title} ${mission.hint}`;
  if (/ranked|رتبه/i.test(blob)) return "ranked";
  if (/classic|solo|سولو|کلاسیک/i.test(blob)) return "classic";
  return "play";
}

function playHrefFor(mission: MissionItem) {
  const kind = missionKind(mission);
  if (kind === "ranked") return "/prototype/arena?mode=ranked";
  if (kind === "classic") return "/prototype/arena?mode=solo";
  return "/prototype/play";
}

function playLabelFor(mission: MissionItem) {
  const kind = missionKind(mission);
  if (kind === "ranked") return "شروع دوئل";
  if (kind === "classic") return "شروع سولو";
  return "برو بازی";
}

function MissionRow({
  mission,
  loudPlay,
  busy,
  onClaim,
}: {
  mission: MissionItem;
  loudPlay: boolean;
  busy: boolean;
  onClaim: (id: string) => void;
}) {
  const state = getState(mission);
  const pct = Math.min(100, Math.round((mission.progress / Math.max(mission.target, 1)) * 100));
  const left = Math.max(0, mission.target - mission.progress);

  if (state === "claimed") {
    return (
      <div className="flex items-center gap-2 py-1.5 opacity-50">
        <span className="text-[11px] font-black text-primary">✓</span>
        <span className="min-w-0 flex-1 truncate text-xs font-bold text-secondary">
          {mission.title}
        </span>
      </div>
    );
  }

  if (state === "claimable") {
    return (
      <article className="flex items-center gap-2.5 rounded-2xl border border-coin/50 bg-gradient-to-l from-coin/15 to-transparent px-3 py-2.5 shadow-[0_0_18px_rgba(232,196,95,0.14)]">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-black text-text">{mission.title}</div>
          <div className="mt-0.5 text-[11px] font-black text-coin">
            +{mission.xp.toLocaleString("fa-IR")} XP
            {mission.coin > 0 ? ` · +${mission.coin.toLocaleString("fa-IR")} سکه` : ""}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => onClaim(mission.id)}
          className="game-btn-gold h-10 shrink-0 px-3.5 text-xs disabled:opacity-60"
        >
          ثبت جایزه
        </button>
      </article>
    );
  }

  return (
    <Link
      href={playHrefFor(mission)}
      className={`block rounded-2xl border px-3 py-2.5 transition active:scale-[0.99] ${
        loudPlay ? "border-primary/40 bg-primary/8" : "border-border/50 bg-bg/35"
      }`}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-[13px] font-black text-text">{mission.title}</h3>
            <span className="shrink-0 text-[11px] font-black tabular-nums text-secondary">
              {mission.progress.toLocaleString("fa-IR")}/{mission.target.toLocaleString("fa-IR")}
            </span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-bg">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-secondary">
              {left > 0 ? `${left.toLocaleString("fa-IR")} مانده` : ""}
              <span className="text-xp">
                {left > 0 ? " · " : ""}+{mission.xp.toLocaleString("fa-IR")} XP
              </span>
            </span>
            <span
              className={`text-[11px] font-extrabold ${
                loudPlay ? "text-primary" : "text-secondary"
              }`}
            >
              {loudPlay ? `${playLabelFor(mission)} ←` : "برو ←"}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export default function Missions2Page() {
  const router = useRouter();
  const [tab, setTab] = useState<"daily" | "weekly">("daily");
  const [daily, setDaily] = useState<MissionItem[]>([]);
  const [weekly, setWeekly] = useState<MissionItem[]>([]);
  const [showClaimed, setShowClaimed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/missions");
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        daily?: MissionItem[];
        weekly?: MissionItem[];
      };
      if (res.status === 401) {
        router.push("/prototype/login");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "بارگذاری مأموریت ناموفق");
        return;
      }
      setError("");
      setDaily(data.daily ?? []);
      setWeekly(data.weekly ?? []);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const source = tab === "daily" ? daily : weekly;
  const items = useMemo(() => sortMissions(source), [source]);
  const claimable = useMemo(
    () => items.filter((m) => getState(m) === "claimable"),
    [items],
  );
  const active = useMemo(() => items.filter((m) => getState(m) === "active"), [items]);
  const claimed = useMemo(
    () => items.filter((m) => getState(m) === "claimed"),
    [items],
  );

  const hasClaim = claimable.length > 0;
  const nearestId = !hasClaim ? active[0]?.id ?? null : null;

  async function claimOne(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/missions/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missionId: id }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "دریافت جایزه ناموفق");
        return;
      }
      await refresh();
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  async function claimAll() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/missions/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "دریافت همه ناموفق");
        return;
      }
      await refresh();
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2.5 pb-2">
      <div className="flex items-end justify-between gap-2 px-0.5">
        <div>
          <h1 className="text-base font-black text-text">مأموریت‌ها</h1>
          <p className="text-[11px] font-bold text-secondary">
            {loading
              ? "بارگذاری…"
              : hasClaim
                ? `${claimable.length.toLocaleString("fa-IR")} جایزه آماده`
                : active.length > 0
                  ? `${active.length.toLocaleString("fa-IR")} فعال`
                  : "تمام شد"}
          </p>
        </div>
        {claimable.length > 1 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void claimAll()}
            className="text-[11px] font-extrabold text-coin disabled:opacity-50"
          >
            دریافت همه
          </button>
        ) : null}
      </div>

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      <div
        className="grid grid-cols-2 gap-1 rounded-xl border border-border/50 bg-bg/40 p-1"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "daily"}
          onClick={() => {
            setTab("daily");
            setShowClaimed(false);
          }}
          className={`min-h-9 rounded-lg text-sm font-black ${
            tab === "daily" ? "bg-primary text-bg" : "text-secondary"
          }`}
        >
          روزانه
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "weekly"}
          onClick={() => {
            setTab("weekly");
            setShowClaimed(false);
          }}
          className={`min-h-9 rounded-lg text-sm font-black ${
            tab === "weekly" ? "bg-coin text-[#1A1405]" : "text-secondary"
          }`}
        >
          هفتگی
        </button>
      </div>

      <section className="space-y-2" aria-label="مأموریت‌ها">
        {claimable.map((m) => (
          <MissionRow
            key={m.id}
            mission={m}
            loudPlay={false}
            busy={busy}
            onClaim={(id) => void claimOne(id)}
          />
        ))}

        {active.map((m) => (
          <MissionRow
            key={m.id}
            mission={m}
            loudPlay={m.id === nearestId}
            busy={busy}
            onClaim={(id) => void claimOne(id)}
          />
        ))}

        {!loading && claimable.length === 0 && active.length === 0 ? (
          <div className="rounded-2xl border border-border/45 bg-bg/30 px-4 py-5 text-center text-sm font-bold text-secondary">
            مأموریت بازی‌ای نمانده
          </div>
        ) : null}
      </section>

      {claimed.length > 0 ? (
        <div>
          <button
            type="button"
            onClick={() => setShowClaimed((v) => !v)}
            className="flex w-full items-center justify-between px-0.5 py-1.5 text-[11px] font-black text-secondary"
          >
            <span>دریافت‌شده ({claimed.length.toLocaleString("fa-IR")})</span>
            <span>{showClaimed ? "بستن" : "نمایش"}</span>
          </button>
          {showClaimed ? (
            <div className="rounded-xl border border-border/40 bg-bg/25 px-3 py-1">
              {claimed.map((m) => (
                <MissionRow
                  key={m.id}
                  mission={m}
                  loudPlay={false}
                  busy={busy}
                  onClaim={(id) => void claimOne(id)}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
