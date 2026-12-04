"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FutureBadge } from "@/components/prototype/ui";
import {
  dailyMissions,
  weeklyMissions,
  type MissionItem,
} from "@/lib/prototype-data";

function MissionCard({ mission }: { mission: MissionItem }) {
  const done = mission.done || mission.progress >= mission.target;
  const pct = Math.min(100, Math.round((mission.progress / Math.max(mission.target, 1)) * 100));
  const claimable = done && !mission.claimed;

  return (
    <article
      className={`rounded-2xl border p-3.5 ${
        claimable
          ? "border-primary/45 bg-gradient-to-b from-primary/15 to-[#182433]"
          : done
            ? "border-primary/25 bg-primary/5"
            : "border-border/80 bg-bg/55"
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-black leading-snug text-text">{mission.title}</div>
          <div className="mt-0.5 text-[11px] font-bold text-secondary">{mission.hint}</div>
        </div>
        <span
          className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-black tabular-nums ${
            done ? "bg-primary/20 text-primary" : "bg-elevated text-text"
          }`}
        >
          {done
            ? "✓"
            : `${mission.progress.toLocaleString("fa-IR")} / ${mission.target.toLocaleString("fa-IR")}`}
        </span>
      </div>

      <div className="mb-3 h-2.5 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
        <div
          className={`h-full rounded-full transition-all ${
            done
              ? "bg-primary shadow-[0_0_10px_rgba(105,221,160,0.45)]"
              : "bg-gradient-to-l from-primary to-[#3CB878] shadow-[0_0_10px_rgba(105,221,160,0.35)]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
          <span className="rounded-md bg-xp/15 px-2 py-0.5 text-xp">
            +{mission.xp.toLocaleString("fa-IR")} XP
          </span>
          {mission.coin > 0 ? (
            <span className="rounded-md bg-coin/15 px-2 py-0.5 text-coin">
              +{mission.coin.toLocaleString("fa-IR")} سکه
            </span>
          ) : null}
          {mission.money > 0 ? (
            <span className="rounded-md bg-money/15 px-2 py-0.5 text-money">
              +{mission.money.toLocaleString("fa-IR")}
            </span>
          ) : null}
        </div>

        {claimable ? (
          <button type="button" className="game-btn-emerald h-9 shrink-0 px-3 text-xs">
            دریافت
          </button>
        ) : mission.claimed ? (
          <span className="shrink-0 text-[11px] font-black text-primary">دریافت شد</span>
        ) : (
          <Link href="/prototype/play" className="shrink-0 text-[11px] font-black text-rating">
            برو بازی ←
          </Link>
        )}
      </div>
    </article>
  );
}

export default function MissionsPage() {
  const [tab, setTab] = useState<"daily" | "weekly">("daily");
  const items = tab === "daily" ? dailyMissions : weeklyMissions;

  const summary = useMemo(() => {
    const list = tab === "daily" ? dailyMissions : weeklyMissions;
    const completed = list.filter((m) => m.done || m.progress >= m.target).length;
    const claimable = list.filter((m) => (m.done || m.progress >= m.target) && !m.claimed).length;
    return { total: list.length, completed, claimable };
  }, [tab]);

  return (
    <div className="space-y-4">
      <section className="hero-matchday-card relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -left-6 -top-8 h-28 w-28 rounded-full bg-primary/15 blur-2xl" />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <div className="angled-tag mb-2 rounded-md border border-primary/50 bg-primary/20 px-2.5 py-0.5">
              <span className="text-[10px] font-black text-primary">QUESTS · مأموریت‌ها</span>
            </div>
            <h1 className="text-xl font-black text-text">پیشرفت امروزت</h1>
            <p className="mt-1 text-xs font-bold text-secondary">
              روزانه و هفتگی · پاداش خودکار بعد از Claim
            </p>
          </div>
          <div className="rounded-2xl border border-primary/35 bg-bg/70 px-3 py-2 text-center">
            <div className="text-[10px] font-bold text-secondary">تکمیل</div>
            <div className="text-lg font-black tabular-nums text-primary">
              {summary.completed.toLocaleString("fa-IR")}/
              {summary.total.toLocaleString("fa-IR")}
            </div>
          </div>
        </div>

        {summary.claimable > 0 ? (
          <div className="relative z-10 mt-3 rounded-xl border border-coin/35 bg-coin/10 px-3 py-2 text-[11px] font-black text-coin">
            {summary.claimable.toLocaleString("fa-IR")} پاداش آماده دریافت است
          </div>
        ) : null}
      </section>

      <div className="game-card grid grid-cols-2 gap-1 p-1.5">
        <button
          type="button"
          onClick={() => setTab("daily")}
          className={`h-11 rounded-xl text-sm font-black transition-all ${
            tab === "daily"
              ? "bg-gradient-to-b from-[#7EF0B5] to-[#4CC588] text-bg shadow-[0_3px_0_#26784E]"
              : "text-secondary"
          }`}
        >
          روزانه
        </button>
        <button
          type="button"
          onClick={() => setTab("weekly")}
          className={`h-11 rounded-xl text-sm font-black transition-all ${
            tab === "weekly"
              ? "bg-gradient-to-b from-[#F5D77F] to-[#D9AD3E] text-[#1A1405] shadow-[0_3px_0_#99741D]"
              : "text-secondary"
          }`}
        >
          هفتگی
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-black text-text">
            {tab === "daily" ? "مأموریت‌های امروز" : "مأموریت‌های هفته"}
          </h2>
          <span className="text-[11px] font-bold text-secondary">
            {tab === "daily" ? "ریست تا ۲۴:۰۰" : "تا یکشنبه"}
          </span>
        </div>
        {items.map((mission) => (
          <MissionCard key={mission.id} mission={mission} />
        ))}
      </div>

      {tab === "daily" ? (
        <div className="game-card flex items-center justify-between p-3.5">
          <div>
            <div className="text-sm font-black text-text">پاداش تکمیل هر ۳ تای روزانه</div>
            <div className="mt-0.5 text-[11px] font-bold text-secondary">+۵۰ XP · +۱۵ سکه · +۱۲۵ پول</div>
          </div>
          <span className="rounded-lg bg-elevated px-2 py-1 text-[11px] font-black text-secondary">
            ۱ / ۳
          </span>
        </div>
      ) : (
        <div className="game-card flex items-center justify-between p-3.5">
          <div>
            <div className="text-sm font-black text-text">پاداش تکمیل هر ۳ تای هفتگی</div>
            <div className="mt-0.5 text-[11px] font-bold text-secondary">+۲۰۰ XP · +۶۰ سکه · +۵۰۰ پول</div>
          </div>
          <span className="rounded-lg bg-elevated px-2 py-1 text-[11px] font-black text-secondary">
            ۱ / ۳
          </span>
        </div>
      )}

      <section className="flex items-center justify-between rounded-2xl border border-dashed border-border/70 bg-surface/40 px-3.5 py-3 opacity-70">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-secondary">Academy / Career</span>
            <FutureBadge />
          </div>
          <p className="mt-0.5 text-[11px] font-bold text-secondary/80">
            مسیر مرحله‌ای و Excellence بعد از لانچ
          </p>
        </div>
      </section>
    </div>
  );
}
