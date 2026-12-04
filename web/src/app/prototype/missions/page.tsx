"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  dailyMissions,
  weeklyMissions,
  type MissionItem,
} from "@/lib/prototype-data";

/**
 * Missions hub — shortened for mobile game glanceability:
 * claim queue first → pack meter → dense list
 * Gold = claim · Blue = go play · no future teasers on Ship surface
 */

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
    const pa = a.progress / Math.max(a.target, 1);
    const pb = b.progress / Math.max(b.target, 1);
    return pb - pa;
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

function GiftIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M12 8v13M4 12h16v9H4zM4 8h16v4H4z" />
      <path d="M12 8c-2-3.5-6-3-6 0 0 2 2.5 3 6 3s6-1 6-3c0-3-4-3.5-6 0z" />
    </svg>
  );
}

function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden>
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

function PlayMiniIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5.14v13.72L19 12 8 5.14z" />
    </svg>
  );
}

function RewardPills({ mission }: { mission: MissionItem }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs font-black">
      <span className="rounded-lg bg-xp/15 px-2 py-1 text-xp">
        +{mission.xp.toLocaleString("fa-IR")} XP
      </span>
      {mission.coin > 0 ? (
        <span className="rounded-lg bg-coin/15 px-2 py-1 text-coin">
          +{mission.coin.toLocaleString("fa-IR")} سکه
        </span>
      ) : null}
    </div>
  );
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
  if (kind === "ranked") return "دوئل رتبه‌ای";
  if (kind === "classic") return "سولو کلاسیک";
  return "برو بازی";
}

function showNearMiss(mission: MissionItem) {
  const left = mission.target - mission.progress;
  if (mission.progress <= 0 || left <= 0) return false;
  const pct = mission.progress / Math.max(mission.target, 1);
  return left === 1 || pct >= 0.5;
}

function MissionCard({
  mission,
  onClaim,
}: {
  mission: MissionItem;
  onClaim: (id: string) => void;
}) {
  const state = getState(mission);
  const pct = Math.min(100, Math.round((mission.progress / Math.max(mission.target, 1)) * 100));
  const left = Math.max(0, mission.target - mission.progress);
  const nearMiss = state === "active" && showNearMiss(mission);

  if (state === "claimed") {
    return (
      <article className="flex items-center gap-2.5 rounded-2xl border border-border/50 bg-surface/40 px-3 py-2.5 opacity-65">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
          <CheckIcon />
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-black text-secondary">{mission.title}</p>
        <span className="shrink-0 text-xs font-black text-primary">دریافت شد</span>
      </article>
    );
  }

  return (
    <article
      className={`game-card overflow-hidden p-3.5 ${
        state === "claimable" ? "border-coin/50 shadow-[0_0_18px_rgba(232,196,95,0.16)]" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-black leading-snug text-text">{mission.title}</h3>
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-black tabular-nums ${
                state === "claimable" ? "bg-coin/20 text-coin" : "bg-elevated text-text"
              }`}
            >
              {state === "claimable"
                ? "آماده"
                : `${mission.progress.toLocaleString("fa-IR")}/${mission.target.toLocaleString("fa-IR")}`}
            </span>
          </div>
          <p className="mt-0.5 text-xs font-bold text-secondary">{mission.hint}</p>
          {nearMiss ? (
            <p className="mt-1 text-xs font-black text-primary">
              {left === 1 ? "۱ تا جایزه" : `${left.toLocaleString("fa-IR")} تا جایزه`}
            </p>
          ) : null}
        </div>
        {state === "claimable" ? (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-coin/50 bg-coin/20 text-coin">
            <GiftIcon className="h-4 w-4" />
          </span>
        ) : null}
      </div>

      <div className="mt-2.5 h-2 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
        <div
          className={`h-full rounded-full ${
            state === "claimable"
              ? "bg-gradient-to-l from-coin to-[#C9A43A]"
              : "bg-gradient-to-l from-primary to-[#3CB878]"
          }`}
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <RewardPills mission={mission} />

        {state === "claimable" ? (
          <button
            type="button"
            onClick={() => onClaim(mission.id)}
            className="game-btn-gold inline-flex h-10 min-w-[7rem] items-center justify-center gap-1.5 px-3 text-xs"
          >
            <GiftIcon />
            ثبت جایزه
          </button>
        ) : (
          <Link
            href={playHrefFor(mission)}
            className="game-btn-blue inline-flex h-10 min-w-[7.5rem] items-center justify-center gap-1.5 px-3 text-xs"
          >
            <PlayMiniIcon />
            {playLabelFor(mission)}
          </Link>
        )}
      </div>
    </article>
  );
}

export default function MissionsPage() {
  const [tab, setTab] = useState<"daily" | "weekly">("daily");
  const [claimedIds, setClaimedIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setClaimedIds(readClaimedIds());
    setHydrated(true);
  }, []);

  const source = tab === "daily" ? dailyMissions : weeklyMissions;

  const items = useMemo(() => {
    const patched = source.map((m) =>
      claimedIds.includes(m.id) || m.claimed ? { ...m, claimed: true, done: true } : m,
    );
    return sortMissions(patched);
  }, [source, claimedIds]);

  const summary = useMemo(() => {
    const claimable = items.filter((m) => getState(m) === "claimable").length;
    const activeItems = items.filter((m) => getState(m) === "active");
    const doneOrClaimed = items.filter((m) => getState(m) !== "active").length;
    const nearest = activeItems[0] ?? null;
    const nearestLeft = nearest ? Math.max(0, nearest.target - nearest.progress) : 0;
    let nearestHint = "";
    if (nearest && nearest.progress > 0 && nearestLeft > 0) {
      nearestHint =
        nearestLeft === 1
          ? `نزدیک‌ترین: ۱ ${missionKind(nearest) === "classic" ? "بازی کلاسیک" : "قدم"} مانده`
          : `نزدیک‌ترین: ${nearestLeft.toLocaleString("fa-IR")} مانده`;
    }
    return {
      total: items.length,
      claimable,
      active: activeItems.length,
      nearestHint,
      packDone: doneOrClaimed,
      packTarget: Math.min(3, items.length),
      packPct: Math.min(100, Math.round((doneOrClaimed / Math.min(3, Math.max(items.length, 1))) * 100)),
    };
  }, [items]);

  function persist(next: string[]) {
    setClaimedIds(next);
    writeClaimedIds(next);
  }

  function claimOne(id: string) {
    persist(claimedIds.includes(id) ? claimedIds : [...claimedIds, id]);
  }

  function claimAll() {
    const ids = items.filter((m) => getState(m) === "claimable").map((m) => m.id);
    const merged = Array.from(new Set([...claimedIds, ...ids]));
    persist(merged);
  }

  return (
    <div className="space-y-3 pb-2">
      {/* Compact claim / status strip — not a full hero dashboard */}
      <section
        className={`relative overflow-hidden rounded-2xl border p-3.5 ${
          summary.claimable > 0
            ? "border-coin/50 bg-gradient-to-l from-[#2B2A22] via-[#243044] to-[#1B2433] shadow-[0_0_18px_rgba(232,196,95,0.14)]"
            : "border-border/70 bg-surface/60"
        }`}
        aria-labelledby="missions-title"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 id="missions-title" className="text-base font-black text-text">
              {summary.claimable > 0 ? "پاداش منتظرته" : "مأموریت‌ها"}
            </h1>
            <p className="mt-0.5 text-xs font-bold text-secondary">
              {summary.claimable > 0
                ? `${summary.claimable.toLocaleString("fa-IR")} آماده دریافت`
                : summary.nearestHint
                  ? summary.nearestHint
                  : summary.active > 0
                    ? `${summary.active.toLocaleString("fa-IR")} فعال`
                    : "همه این بخش تمام شد"}
            </p>
          </div>
          {summary.claimable > 0 ? (
            <button
              type="button"
              onClick={claimAll}
              className="game-btn-gold inline-flex h-11 shrink-0 items-center gap-1.5 px-3.5 text-xs"
            >
              <GiftIcon className="h-4 w-4" />
              دریافت همه
            </button>
          ) : null}
        </div>
      </section>

      {/* Tabs + pack meter fused to cut vertical stack */}
      <div className="game-card space-y-3 p-2">
        <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label="نوع مأموریت">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "daily"}
            onClick={() => setTab("daily")}
            className={`inline-flex min-h-11 items-center justify-center rounded-xl text-sm font-black transition-all ${
              tab === "daily"
                ? "bg-gradient-to-b from-[#7EF0B5] to-[#4CC588] text-bg shadow-[0_3px_0_#26784E]"
                : "text-secondary"
            }`}
          >
            روزانه
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "weekly"}
            onClick={() => setTab("weekly")}
            className={`inline-flex min-h-11 items-center justify-center rounded-xl text-sm font-black transition-all ${
              tab === "weekly"
                ? "bg-gradient-to-b from-[#F5D77F] to-[#D9AD3E] text-[#1A1405] shadow-[0_3px_0_#99741D]"
                : "text-secondary"
            }`}
          >
            هفتگی
          </button>
        </div>

        <div className="px-1.5 pb-1" aria-label="پاداش بسته‌ای">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-black text-secondary">
              {tab === "daily" ? "بسته روزانه" : "بسته هفتگی"}
              <span className="mx-1 text-border">·</span>
              <span className="text-coin">
                {tab === "daily" ? "+۵۰XP · ۱۵سکه" : "+۲۰۰XP · ۶۰سکه"}
              </span>
            </span>
            <span className="text-xs font-black tabular-nums text-text">
              {summary.packDone.toLocaleString("fa-IR")}/{summary.packTarget.toLocaleString("fa-IR")}
              <span className="mr-1 font-bold text-secondary">
                · {tab === "daily" ? "۲۴س" : "یکشنبه"}
              </span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-l from-coin to-[#E8C45F]"
              style={{ width: `${summary.packPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Dense mission list */}
      <section aria-labelledby="mission-list-title" className="space-y-2.5">
        <h2 id="mission-list-title" className="px-0.5 text-sm font-black text-secondary">
          {tab === "daily" ? "لیست امروز" : "لیست هفته"}
          {hydrated ? (
            <span className="mr-1 font-bold text-border">
              · {summary.active.toLocaleString("fa-IR")} فعال
              {summary.claimable > 0
                ? ` · ${summary.claimable.toLocaleString("fa-IR")} آماده`
                : ""}
            </span>
          ) : null}
        </h2>
        {items.map((mission) => (
          <MissionCard key={mission.id} mission={mission} onClaim={claimOne} />
        ))}
      </section>
    </div>
  );
}
