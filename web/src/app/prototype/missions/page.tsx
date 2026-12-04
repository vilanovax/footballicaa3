"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FutureBadge } from "@/components/prototype/ui";
import {
  dailyMissions,
  weeklyMissions,
  type MissionItem,
} from "@/lib/prototype-data";

/**
 * Missions hub — game-ui-design:
 * - Claimables first (priority queue)
 * - Glance → detail → act
 * - Touch targets ≥ 48px
 * - Status via icon + label + progress (not color alone)
 */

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

function GiftIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M12 8v13M4 12h16v9H4zM4 8h16v4H4z" />
      <path d="M12 8c-2-3.5-6-3-6 0 0 2 2.5 3 6 3s6-1 6-3c0-3-4-3.5-6 0z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden>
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

function MissionCard({
  mission,
  onClaim,
}: {
  mission: MissionItem;
  onClaim: (id: string) => void;
}) {
  const state = getState(mission);
  const pct = Math.min(100, Math.round((mission.progress / Math.max(mission.target, 1)) * 100));

  return (
    <article
      className={`game-card overflow-hidden p-4 ${
        state === "claimable"
          ? "border-primary/55 shadow-[0_0_22px_rgba(105,221,160,0.18)]"
          : state === "claimed"
            ? "opacity-70"
            : ""
      }`}
    >
      <div className="mb-3 flex items-start gap-3">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-base font-black ${
            state === "claimable"
              ? "border-primary/50 bg-primary/20 text-primary"
              : state === "claimed"
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border bg-elevated text-secondary"
          }`}
          aria-hidden
        >
          {state === "claimed" ? <CheckIcon /> : state === "claimable" ? <GiftIcon /> : `${pct}٪`}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black leading-snug text-text">{mission.title}</h3>
            <span
              className={`rounded-lg px-2 py-0.5 text-sm font-black ${
                state === "claimable"
                  ? "bg-primary/20 text-primary"
                  : state === "claimed"
                    ? "bg-elevated text-secondary"
                    : "bg-elevated text-text"
              }`}
            >
              {state === "claimable"
                ? "آماده دریافت"
                : state === "claimed"
                  ? "تمام"
                  : `${mission.progress.toLocaleString("fa-IR")} از ${mission.target.toLocaleString("fa-IR")}`}
            </span>
          </div>
          <p className="mt-1 text-sm font-bold text-secondary">{mission.hint}</p>
        </div>
      </div>

      {state !== "claimed" ? (
        <div className="mb-3 h-3 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
          <div
            className={`h-full rounded-full transition-all ${
              state === "claimable"
                ? "bg-primary shadow-[0_0_10px_rgba(105,221,160,0.5)]"
                : "bg-gradient-to-l from-primary to-[#3CB878]"
            }`}
            style={{ width: `${pct}%` }}
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`پیشرفت ${pct} درصد`}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 text-sm font-black">
        <span className="rounded-xl bg-xp/15 px-2.5 py-1.5 text-xp">
          +{mission.xp.toLocaleString("fa-IR")} XP
        </span>
        {mission.coin > 0 ? (
          <span className="rounded-xl bg-coin/15 px-2.5 py-1.5 text-coin">
            +{mission.coin.toLocaleString("fa-IR")} سکه
          </span>
        ) : null}
        {mission.money > 0 ? (
          <span className="rounded-xl bg-money/15 px-2.5 py-1.5 text-money">
            +{mission.money.toLocaleString("fa-IR")} پول
          </span>
        ) : null}
      </div>

      <div className="mt-3.5">
        {state === "claimable" ? (
          <button
            type="button"
            onClick={() => onClaim(mission.id)}
            className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center gap-2 text-sm"
          >
            <GiftIcon className="h-5 w-5" />
            دریافت پاداش
          </button>
        ) : state === "active" ? (
          <Link
            href="/prototype/play"
            className="game-btn-blue inline-flex min-h-12 w-full items-center justify-center gap-2 text-sm"
          >
            <PlayMiniIcon />
            ادامه در بازی
          </Link>
        ) : (
          <p className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-primary/25 bg-primary/10 text-sm font-black text-primary">
            <CheckIcon />
            پاداش دریافت شد
          </p>
        )}
      </div>
    </article>
  );
}

export default function MissionsPage() {
  const [tab, setTab] = useState<"daily" | "weekly">("daily");
  const [claimedIds, setClaimedIds] = useState<Set<string>>(() => new Set());

  const source = tab === "daily" ? dailyMissions : weeklyMissions;

  const items = useMemo(() => {
    const patched = source.map((m) =>
      claimedIds.has(m.id) ? { ...m, claimed: true, done: true } : m,
    );
    return sortMissions(patched);
  }, [source, claimedIds]);

  const summary = useMemo(() => {
    const completed = items.filter((m) => getState(m) !== "active").length;
    const claimable = items.filter((m) => getState(m) === "claimable").length;
    const active = items.filter((m) => getState(m) === "active").length;
    const bonusDone = items.filter((m) => getState(m) !== "active").length;
    return {
      total: items.length,
      completed,
      claimable,
      active,
      bonusDone,
      bonusTarget: 3,
      bonusPct: Math.min(100, Math.round((bonusDone / 3) * 100)),
    };
  }, [items]);

  const claimAllReady = summary.claimable > 0;

  function claimOne(id: string) {
    setClaimedIds((prev) => new Set(prev).add(id));
  }

  function claimAll() {
    setClaimedIds((prev) => {
      const next = new Set(prev);
      items.filter((m) => getState(m) === "claimable").forEach((m) => next.add(m.id));
      return next;
    });
  }

  return (
    <div className="space-y-4 pb-2">
      {/* Glance header */}
      <section className="hero-matchday-card relative overflow-hidden p-5" aria-labelledby="missions-title">
        <div className="pointer-events-none absolute -left-10 -top-8 h-36 w-36 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-10 -right-6 h-28 w-28 rounded-full bg-coin/15 blur-3xl" />

        <div className="relative z-10">
          <p className="mb-1 text-sm font-bold text-primary">مأموریت‌ها</p>
          <h1 id="missions-title" className="text-2xl font-black text-text">
            {summary.claimable > 0 ? "پاداش منتظرته" : "پیشرفت امروزت"}
          </h1>
          <p className="mt-2 text-sm font-bold leading-relaxed text-secondary">
            {summary.claimable > 0
              ? `${summary.claimable.toLocaleString("fa-IR")} مأموریت آماده دریافت است.`
              : summary.active > 0
                ? `${summary.active.toLocaleString("fa-IR")} مأموریت باز داری — یکی را تمام کن.`
                : "همه مأموریت‌های این بخش تمام شده‌اند."}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { label: "آماده", value: summary.claimable, tone: "text-primary" },
              { label: "فعال", value: summary.active, tone: "text-rating" },
              {
                label: "تمام",
                value: `${summary.completed.toLocaleString("fa-IR")}/${summary.total.toLocaleString("fa-IR")}`,
                tone: "text-text",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-border/60 bg-bg/55 px-2 py-2.5 text-center"
              >
                <div className="text-sm font-bold text-secondary">{stat.label}</div>
                <div className={`mt-0.5 text-base font-black tabular-nums ${stat.tone}`}>
                  {typeof stat.value === "number" ? stat.value.toLocaleString("fa-IR") : stat.value}
                </div>
              </div>
            ))}
          </div>

          {claimAllReady ? (
            <button
              type="button"
              onClick={claimAll}
              className="game-btn-emerald relative z-10 mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 text-sm"
            >
              <GiftIcon />
              دریافت همه پاداش‌ها
            </button>
          ) : null}
        </div>
      </section>

      {/* Segmented control — large touch */}
      <div
        className="game-card grid grid-cols-2 gap-1.5 p-1.5"
        role="tablist"
        aria-label="نوع مأموریت"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "daily"}
          onClick={() => setTab("daily")}
          className={`inline-flex min-h-12 items-center justify-center rounded-xl text-sm font-black transition-all ${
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
          className={`inline-flex min-h-12 items-center justify-center rounded-xl text-sm font-black transition-all ${
            tab === "weekly"
              ? "bg-gradient-to-b from-[#F5D77F] to-[#D9AD3E] text-[#1A1405] shadow-[0_3px_0_#99741D]"
              : "text-secondary"
          }`}
        >
          هفتگی
        </button>
      </div>

      {/* Bonus meter — secondary, glanceable */}
      <section className="rounded-2xl border border-border/70 bg-bg/50 p-4" aria-label="پاداش بسته‌ای">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-text">
              {tab === "daily" ? "بسته روزانه" : "بسته هفتگی"}
            </h2>
            <p className="mt-0.5 text-sm font-bold text-secondary">
              {tab === "daily"
                ? "+۵۰ XP · +۱۵ سکه · +۱۲۵ پول"
                : "+۲۰۰ XP · +۶۰ سکه · +۵۰۰ پول"}
            </p>
          </div>
          <span className="rounded-xl bg-elevated px-2.5 py-1.5 text-sm font-black tabular-nums text-text">
            {summary.bonusDone.toLocaleString("fa-IR")} / ۳
          </span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
          <div
            className="h-full rounded-full bg-gradient-to-l from-coin to-[#E8C45F]"
            style={{ width: `${summary.bonusPct}%` }}
          />
        </div>
        <p className="mt-2 text-sm font-bold text-secondary">
          {tab === "daily" ? "ریست تا ۲۴:۰۰" : "تا پایان یکشنبه"}
        </p>
      </section>

      {/* Mission list */}
      <section aria-labelledby="mission-list-title" className="space-y-3">
        <h2 id="mission-list-title" className="px-0.5 text-base font-black text-text">
          {tab === "daily" ? "لیست امروز" : "لیست هفته"}
        </h2>
        {items.map((mission) => (
          <MissionCard key={mission.id} mission={mission} onClaim={claimOne} />
        ))}
      </section>

      <section className="flex items-center justify-between rounded-2xl border border-dashed border-border/60 bg-surface/30 px-3.5 py-3 opacity-65">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-secondary">Academy / Career</span>
            <FutureBadge />
          </div>
          <p className="mt-0.5 text-sm font-bold text-secondary/80">
            مسیر مرحله‌ای بعد از لانچ
          </p>
        </div>
      </section>
    </div>
  );
}
