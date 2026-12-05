"use client";

/**
 * FINAL missions UI — short first screen: claim vault + capped active list.
 * Mode missions collapse so 16 dailies don't force a long page scroll.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MissionsBootstrap } from "@/lib/player-bootstrap";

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

const PRIMARY_PREVIEW = 4;
const MODE_PREVIEW = 0;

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

/** Core loop missions stay visible; one-off modes go in a collapsible bucket. */
function isModeMission(mission: MissionItem) {
  const blob = `${mission.code} ${mission.title} ${mission.hint}`.toLowerCase();
  return /career|higher|missing|kit|logo|silhouette|stadium|speed|survival|streak|marathon|penalty|vision|باشگاه|بیشتر|ناقص|کیت|لوگو|سایه|استادیوم|سرعت|بقا|استریک|ماراتن|پنالتی|مسیر/.test(
    blob,
  );
}

function playHrefFor(mission: MissionItem) {
  const kind = missionKind(mission);
  if (kind === "ranked") return "/prototype/arena?mode=ranked";
  if (kind === "classic") return "/prototype/arena?mode=solo";
  return "/prototype/play";
}

function playLabelFor(mission: MissionItem) {
  const kind = missionKind(mission);
  if (kind === "ranked") return "دوئل";
  if (kind === "classic") return "سولو";
  return "برو";
}

function rewardLine(m: MissionItem) {
  const parts = [`+${m.xp.toLocaleString("fa-IR")} XP`];
  if (m.coin > 0) parts.push(`+${m.coin.toLocaleString("fa-IR")} سکه`);
  return parts.join(" · ");
}

function ClaimChipRow({
  mission,
  busy,
  onClaim,
}: {
  mission: MissionItem;
  busy: boolean;
  onClaim: (id: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-coin/15 py-1.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] font-black leading-tight text-text">
          {mission.title}
        </div>
        <div className="truncate text-[10px] font-bold text-coin">{rewardLine(mission)}</div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => onClaim(mission.id)}
        className="shrink-0 rounded-lg border border-coin/45 bg-coin/20 px-2.5 py-1 text-[10px] font-black text-coin disabled:opacity-50"
      >
        ثبت
      </button>
    </div>
  );
}

function ClaimVault({
  items,
  busy,
  onClaimOne,
  onClaimAll,
}: {
  items: MissionItem[];
  busy: boolean;
  onClaimOne: (id: string) => void;
  onClaimAll: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const totals = useMemo(
    () =>
      items.reduce(
        (acc, m) => {
          acc.xp += m.xp;
          acc.coin += m.coin;
          return acc;
        },
        { xp: 0, coin: 0 },
      ),
    [items],
  );

  if (items.length === 0) return null;

  const preview = expanded ? items : items.slice(0, 3);
  const hidden = Math.max(0, items.length - preview.length);

  return (
    <section
      className="overflow-hidden rounded-2xl border border-coin/45 bg-gradient-to-b from-coin/18 to-coin/[0.04] shadow-[0_0_20px_rgba(232,196,95,0.12)]"
      aria-label="جایزه‌های آماده"
    >
      <div className="flex items-center gap-2 border-b border-coin/25 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-black tracking-wide text-coin">
            {items.length.toLocaleString("fa-IR")} جایزه آماده
          </div>
          <div className="mt-0.5 text-[10px] font-bold text-secondary">
            مجموع +{totals.xp.toLocaleString("fa-IR")} XP
            {totals.coin > 0 ? ` · +${totals.coin.toLocaleString("fa-IR")} سکه` : ""}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClaimAll}
          className="game-btn-gold h-9 shrink-0 px-3 text-[11px] disabled:opacity-60"
        >
          {items.length > 1 ? "دریافت همه" : "ثبت جایزه"}
        </button>
      </div>

      <div className="max-h-[7.5rem] overflow-y-auto px-3 py-1">
        {preview.map((m) => (
          <ClaimChipRow key={m.id} mission={m} busy={busy} onClaim={onClaimOne} />
        ))}
      </div>

      {items.length > 3 ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-center border-t border-coin/20 py-1.5 text-[10px] font-black text-coin/90"
        >
          {expanded
            ? "بستن لیست"
            : `+${hidden.toLocaleString("fa-IR")} جایزه دیگر`}
        </button>
      ) : null}
    </section>
  );
}

function ActiveRow({
  mission,
  loudPlay,
}: {
  mission: MissionItem;
  loudPlay: boolean;
}) {
  const pct = Math.min(100, Math.round((mission.progress / Math.max(mission.target, 1)) * 100));
  const left = Math.max(0, mission.target - mission.progress);

  return (
    <Link
      href={playHrefFor(mission)}
      className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition active:scale-[0.99] ${
        loudPlay ? "border-primary/40 bg-primary/8" : "border-border/45 bg-bg/30"
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate text-[12px] font-black text-text">
            {mission.title}
          </h3>
          <span className="shrink-0 text-[10px] font-black tabular-nums text-secondary">
            {mission.progress.toLocaleString("fa-IR")}/{mission.target.toLocaleString("fa-IR")}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-bg">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 text-[9px] font-bold text-xp">
            +{mission.xp.toLocaleString("fa-IR")} XP
          </span>
          <span
            className={`shrink-0 text-[10px] font-extrabold ${
              loudPlay ? "text-primary" : "text-secondary"
            }`}
          >
            {loudPlay ? `${playLabelFor(mission)} ←` : "برو ←"}
          </span>
        </div>
        {left > 0 ? (
          <span className="sr-only">{left.toLocaleString("fa-IR")} مانده</span>
        ) : null}
      </div>
    </Link>
  );
}

function ExpandToggle({
  open,
  hidden,
  openLabel,
  onToggle,
}: {
  open: boolean;
  hidden: number;
  openLabel: string;
  onToggle: () => void;
}) {
  if (hidden <= 0 && !open) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-center rounded-xl border border-border/40 bg-bg/25 py-2 text-[11px] font-black text-secondary"
    >
      {open ? "جمع کردن" : `${openLabel} · +${hidden.toLocaleString("fa-IR")}`}
    </button>
  );
}

export default function Missions2Client({ initial }: { initial: MissionsBootstrap }) {
  const router = useRouter();
  const seeded = initial.authed;
  const [tab, setTab] = useState<"daily" | "weekly">("daily");
  const [daily, setDaily] = useState<MissionItem[]>(() => initial.daily as MissionItem[]);
  const [weekly, setWeekly] = useState<MissionItem[]>(() => initial.weekly as MissionItem[]);
  const [showClaimed, setShowClaimed] = useState(false);
  const [showAllPrimary, setShowAllPrimary] = useState(false);
  const [showModes, setShowModes] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!seeded);

  useEffect(() => {
    if (!initial.authed) {
      router.replace("/prototype/login?next=/prototype/missions2");
    }
  }, [initial.authed, router]);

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
    const delay = seeded ? 20_000 : 0;
    const id = window.setTimeout(() => {
      void refresh();
    }, delay);
    return () => window.clearTimeout(id);
  }, [refresh, seeded]);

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

  const { primary, modes } = useMemo(() => {
    const p: MissionItem[] = [];
    const m: MissionItem[] = [];
    for (const item of active) {
      if (isModeMission(item)) m.push(item);
      else p.push(item);
    }
    // If almost everything is "mode", keep a short primary stack so the page isn't empty.
    if (p.length === 0 && m.length > 0) {
      return { primary: m.slice(0, PRIMARY_PREVIEW), modes: m.slice(PRIMARY_PREVIEW) };
    }
    return { primary: p, modes: m };
  }, [active]);

  const visiblePrimary = showAllPrimary ? primary : primary.slice(0, PRIMARY_PREVIEW);
  const hiddenPrimary = Math.max(0, primary.length - visiblePrimary.length);
  const visibleModes = showModes ? modes : modes.slice(0, MODE_PREVIEW);
  const hiddenModes = Math.max(0, modes.length - visibleModes.length);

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
                ? "اول جوایز · بعد بازی"
                : active.length > 0
                  ? `${active.length.toLocaleString("fa-IR")} فعال`
                  : "تمام شد"}
          </p>
        </div>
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
            setShowAllPrimary(false);
            setShowModes(false);
          }}
          className={`min-h-9 rounded-lg text-sm font-black ${
            tab === "daily" ? "bg-primary text-bg" : "text-secondary"
          }`}
        >
          روزانه
          {daily.filter((m) => getState(m) === "claimable").length > 0 ? (
            <span className="ms-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-bg/25 px-1 text-[9px]">
              {daily.filter((m) => getState(m) === "claimable").length.toLocaleString("fa-IR")}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "weekly"}
          onClick={() => {
            setTab("weekly");
            setShowClaimed(false);
            setShowAllPrimary(false);
            setShowModes(false);
          }}
          className={`min-h-9 rounded-lg text-sm font-black ${
            tab === "weekly" ? "bg-coin text-[#1A1405]" : "text-secondary"
          }`}
        >
          هفتگی
          {weekly.filter((m) => getState(m) === "claimable").length > 0 ? (
            <span className="ms-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-bg/20 px-1 text-[9px]">
              {weekly.filter((m) => getState(m) === "claimable").length.toLocaleString("fa-IR")}
            </span>
          ) : null}
        </button>
      </div>

      <ClaimVault
        items={claimable}
        busy={busy}
        onClaimOne={(id) => void claimOne(id)}
        onClaimAll={() => void claimAll()}
      />

      <section className="space-y-1.5" aria-label="مأموریت‌های فعال">
        {primary.length > 0 ? (
          <h2 className="px-0.5 text-[10px] font-black tracking-wide text-secondary">
            اصلی · {primary.length.toLocaleString("fa-IR")}
          </h2>
        ) : null}

        {visiblePrimary.map((m) => (
          <ActiveRow key={m.id} mission={m} loudPlay={m.id === nearestId} />
        ))}

        <ExpandToggle
          open={showAllPrimary}
          hidden={hiddenPrimary}
          openLabel="بقیه اصلی"
          onToggle={() => setShowAllPrimary((v) => !v)}
        />

        {modes.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            <button
              type="button"
              onClick={() => setShowModes((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl border border-border/45 bg-bg/30 px-3 py-2"
            >
              <span className="text-[11px] font-black text-text">
                مودها · {modes.length.toLocaleString("fa-IR")}
              </span>
              <span className="text-[10px] font-bold text-secondary">
                {showModes ? "بستن" : "باز کردن"}
              </span>
            </button>

            {showModes || visibleModes.length > 0 ? (
              <div className="space-y-1.5">
                {(showModes ? modes : visibleModes).map((m) => (
                  <ActiveRow key={m.id} mission={m} loudPlay={m.id === nearestId} />
                ))}
                {!showModes && hiddenModes > 0 ? (
                  <ExpandToggle
                    open={false}
                    hidden={hiddenModes}
                    openLabel="همه مودها"
                    onToggle={() => setShowModes(true)}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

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
            className="flex w-full items-center justify-between px-0.5 py-1 text-[10px] font-black text-secondary/80"
          >
            <span>دریافت‌شده ({claimed.length.toLocaleString("fa-IR")})</span>
            <span>{showClaimed ? "بستن" : "نمایش"}</span>
          </button>
          {showClaimed ? (
            <div className="max-h-28 overflow-y-auto rounded-xl border border-border/40 bg-bg/25 px-2.5 py-1">
              {claimed.map((m) => (
                <div key={m.id} className="flex items-center gap-2 py-1 opacity-55">
                  <span className="text-[10px] font-black text-primary">✓</span>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-secondary">
                    {m.title}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
