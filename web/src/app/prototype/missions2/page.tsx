"use client";

/**
 * FINAL missions UI (Ship).
 * Wins vs `/prototype/missions` (legacy): one loud CTA, denser rows, collapsed claimed.
 * Claim ready → only claim is loud. Else nearest quest gets play emphasis.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  dailyMissions,
  weeklyMissions,
  type MissionItem,
} from "@/lib/prototype-data";

const CLAIM_STORAGE_KEY = "footballica.prototype.claimedMissions";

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
    return (
      b.progress / Math.max(b.target, 1) - a.progress / Math.max(a.target, 1)
    );
  });
}

function readClaimedIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(CLAIM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeClaimedIds(ids: string[]) {
  try {
    window.sessionStorage.setItem(CLAIM_STORAGE_KEY, JSON.stringify(ids));
    window.dispatchEvent(new Event("footballica-missions-claimed"));
  } catch {
    /* ignore */
  }
}

function missionKind(mission: MissionItem): "ranked" | "classic" | "play" {
  const blob = mission.title + mission.hint;
  if (/ranked|رتبه/i.test(blob)) return "ranked";
  if (/classic|کلاسیک/i.test(blob)) return "classic";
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
  onClaim,
}: {
  mission: MissionItem;
  loudPlay: boolean;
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
          onClick={() => onClaim(mission.id)}
          className="game-btn-gold h-10 shrink-0 px-3.5 text-xs"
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
        loudPlay
          ? "border-primary/40 bg-primary/8"
          : "border-border/50 bg-bg/35"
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
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${pct}%` }}
            />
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
  const [tab, setTab] = useState<"daily" | "weekly">("daily");
  const [claimedIds, setClaimedIds] = useState<string[]>([]);
  const [showClaimed, setShowClaimed] = useState(false);

  useEffect(() => {
    setClaimedIds(readClaimedIds());
  }, []);

  const source = tab === "daily" ? dailyMissions : weeklyMissions;

  const items = useMemo(() => {
    const patched = source.map((m) =>
      claimedIds.includes(m.id) || m.claimed ? { ...m, claimed: true, done: true } : m,
    );
    return sortMissions(patched);
  }, [source, claimedIds]);

  const claimable = useMemo(
    () => items.filter((m) => getState(m) === "claimable"),
    [items],
  );
  const active = useMemo(
    () => items.filter((m) => getState(m) === "active"),
    [items],
  );
  const claimed = useMemo(
    () => items.filter((m) => getState(m) === "claimed"),
    [items],
  );

  const hasClaim = claimable.length > 0;
  const nearestId = !hasClaim ? active[0]?.id ?? null : null;

  function persist(next: string[]) {
    setClaimedIds(next);
    writeClaimedIds(next);
  }

  function claimOne(id: string) {
    persist(claimedIds.includes(id) ? claimedIds : [...claimedIds, id]);
  }

  function claimAll() {
    persist(Array.from(new Set([...claimedIds, ...claimable.map((m) => m.id)])));
  }

  return (
    <div className="space-y-2.5 pb-2">
      {/* Slim title + segment */}
      <div className="flex items-end justify-between gap-2 px-0.5">
        <div>
          <h1 className="text-base font-black text-text">مأموریت‌ها</h1>
          <p className="text-[11px] font-bold text-secondary">
            {hasClaim
              ? `${claimable.length.toLocaleString("fa-IR")} جایزه آماده`
              : active.length > 0
                ? `${active.length.toLocaleString("fa-IR")} فعال`
                : "تمام شد"}
          </p>
        </div>
        {claimable.length > 1 ? (
          <button
            type="button"
            onClick={claimAll}
            className="text-[11px] font-extrabold text-coin"
          >
            دریافت همه
          </button>
        ) : null}
      </div>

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
          <MissionRow key={m.id} mission={m} loudPlay={false} onClaim={claimOne} />
        ))}

        {active.map((m) => (
          <MissionRow
            key={m.id}
            mission={m}
            loudPlay={m.id === nearestId}
            onClaim={claimOne}
          />
        ))}

        {claimable.length === 0 && active.length === 0 ? (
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
                <MissionRow key={m.id} mission={m} loudPlay={false} onClaim={claimOne} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
