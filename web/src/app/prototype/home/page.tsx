"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  EmeraldButton,
  GoldButton,
} from "@/components/prototype/ui";
import {
  dailyMissions,
  demoPlayer,
  homeTurns,
  type MissionItem,
} from "@/lib/prototype-data";

const VIP_RESET_MS = 6 * 3600_000 + 42 * 60_000 + 10_000;
const CLAIM_STORAGE_KEY = "footballica.prototype.claimedMissions";

function ClassicEmblem({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <polygon points="12,7 15.8,9.8 14.3,14.2 9.7,14.2 8.2,9.8" fill="currentColor" />
    </svg>
  );
}

function SwordsIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
      <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
      <path d="M13 19l6-6" />
      <path d="M9.5 17.5L21 6V3h-3L6.5 14.5" />
      <path d="M11 19l-6-6" />
    </svg>
  );
}

function RankedIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l2.4 7.2H22l-6 4.4 2.3 7.2L12 16.8 5.7 20.8 8 13.6 2 9.2h7.6z" />
    </svg>
  );
}

function FriendlyIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => n.toString().padStart(2, "0")).join(":");
}

function opponentInitial(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.includes("ناشناس")) return "?";
  return trimmed.charAt(0);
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
    /* ignore quota */
  }
}

function classicMissionNearComplete(missions: MissionItem[]) {
  return missions.find(
    (m) =>
      !m.done &&
      m.progress > 0 &&
      m.progress < m.target &&
      /classic/i.test(m.title + m.hint),
  );
}

function ClaimStrip({
  mission,
  onClaim,
}: {
  mission: MissionItem;
  onClaim: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function handleClaim() {
    if (busy || done) return;
    setBusy(true);
    window.setTimeout(() => {
      setDone(true);
      setBusy(false);
      // keep success visible briefly before parent removes the strip
      window.setTimeout(() => onClaim(mission.id), 900);
    }, 220);
  }

  if (done) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary/10 px-3.5 py-3">
        <span className="text-sm font-black text-primary">جایزه ثبت شد ✓</span>
        <span className="text-xs font-bold text-secondary">
          +{mission.xp.toLocaleString("fa-IR")} XP · +{mission.coin.toLocaleString("fa-IR")} سکه
        </span>
      </div>
    );
  }

  return (
    <div className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-coin/55 bg-gradient-to-l from-[#2B2A22] via-[#243044] to-[#1B2433] px-3.5 py-3 shadow-[0_0_20px_rgba(232,196,95,0.2)]">
      <div className="pointer-events-none absolute -left-6 top-0 h-20 w-20 rounded-full bg-coin/20 blur-2xl" />
      <span className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-coin/45 bg-coin/20 text-lg font-black text-coin">
        ★
      </span>
      <div className="relative z-10 min-w-0 flex-1">
        <div className="text-sm font-black text-coin">جایزه آماده</div>
        <div className="mt-0.5 truncate text-xs font-bold text-secondary">{mission.title}</div>
        <div className="mt-1 flex items-center gap-2 text-xs font-black">
          <span className="text-xp">+{mission.xp.toLocaleString("fa-IR")} XP</span>
          <span className="text-border">·</span>
          <span className="text-coin">+{mission.coin.toLocaleString("fa-IR")} سکه</span>
        </div>
      </div>
      <button
        type="button"
        onClick={handleClaim}
        disabled={busy}
        className="game-btn-gold relative z-10 inline-flex h-11 shrink-0 items-center px-3.5 text-sm disabled:opacity-70"
      >
        {busy ? "..." : "ثبت جایزه"}
      </button>
    </div>
  );
}

/** Full hero when no open duels; compact secondary when duels own the fold */
function HeroMatchday({
  invitePulse,
  compact,
  missionBoost,
}: {
  invitePulse: boolean;
  compact?: boolean;
  missionBoost?: MissionItem | null;
}) {
  const left = missionBoost
    ? Math.max(0, missionBoost.target - missionBoost.progress)
    : 0;
  const boostLabel =
    missionBoost && left > 0
      ? left === 1
        ? "این بازی جایزه را تمام می‌کند"
        : `+${left.toLocaleString("fa-IR")} میشن`
      : null;

  if (compact) {
    return (
      <Link
        href="/prototype/arena?mode=solo"
        className="game-card relative flex items-center gap-2.5 overflow-hidden p-3 transition-transform active:scale-[0.99]"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-elevated text-primary">
          <ClassicEmblem className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-black text-text">کلاسیک سولو</span>
            {boostLabel && left === 1 ? (
              <span className="rounded-md border border-primary/45 bg-primary/15 px-1.5 py-0.5 text-[10px] font-black text-primary">
                +۱ میشن
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-bold text-secondary">
            {boostLabel && left === 1
              ? boostLabel
              : `رکورد ${demoPlayer.classicRecord.toLocaleString("fa-IR")} · ۱۵ث`}
          </div>
        </div>
        <span className="shrink-0 rounded-lg border border-border/70 bg-elevated px-2.5 py-1.5 text-xs font-black text-secondary">
          شروع سولو
        </span>
      </Link>
    );
  }

  return (
    <section className="hero-matchday-card relative overflow-hidden p-4">
      <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-primary/15 blur-2xl" />
      <div className="pointer-events-none absolute -right-6 bottom-0 h-24 w-24 rounded-full bg-rating/10 blur-2xl" />

      <div className="relative z-10 mb-3 flex flex-wrap items-center gap-2">
        <div className="angled-tag rounded-md border border-primary/50 bg-primary/20 px-2.5 py-1">
          <span className="text-xs font-black tracking-wide text-primary">شروع سریع</span>
        </div>
        {boostLabel ? (
          <span className="rounded-md border border-primary/45 bg-primary/15 px-2 py-1 text-xs font-black text-primary">
            {boostLabel}
          </span>
        ) : null}
      </div>

      <div className="relative z-10 mb-4 flex items-center gap-3.5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-primary/50 bg-gradient-to-b from-[#2A425D] to-[#172638] text-primary shadow-[0_0_20px_rgba(105,221,160,0.22)]">
          <ClassicEmblem />
        </div>
        <div>
          <div className="text-lg font-black leading-tight text-text">کلاسیک</div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-secondary">
            <span>۱۰ سؤال · ۱۵ ثانیه</span>
            <span className="text-border">•</span>
            <span>
              رکورد:{" "}
              <strong className="text-coin">
                {demoPlayer.classicRecord.toLocaleString("fa-IR")}
              </strong>
            </span>
          </div>
        </div>
      </div>

      <EmeraldButton
        href="/prototype/arena?mode=solo"
        className={`relative z-10 ${invitePulse ? "home-cta-pulse" : ""}`}
      >
        شروع سولو
        <span aria-hidden>←</span>
      </EmeraldButton>
    </section>
  );
}

function DuelCapacitySlots() {
  const slots = Array.from({ length: demoPlayer.maxDuels }, (_, i) => i < demoPlayer.activeDuels);
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <div className="flex gap-1.5" aria-hidden>
        {slots.map((filled, i) => (
          <span
            key={i}
            className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
              filled
                ? "border-primary/60 bg-primary/20 text-primary shadow-[0_0_10px_rgba(105,221,160,0.35)]"
                : "border-border/80 bg-bg/60 text-secondary/40"
            }`}
          >
            {filled ? (
              <SwordsIcon className="h-3.5 w-3.5" />
            ) : (
              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />
            )}
          </span>
        ))}
      </div>
      <span className="text-sm font-bold text-secondary">
        {demoPlayer.activeDuels.toLocaleString("fa-IR")} از{" "}
        {demoPlayer.maxDuels.toLocaleString("fa-IR")} ظرفیت
      </span>
    </div>
  );
}

function DuelCards({ yourTurn }: { yourTurn: typeof homeTurns }) {
  const sorted = useMemo(
    () => yourTurn.slice().sort((a, b) => a.hoursLeft - b.hoursLeft),
    [yourTurn],
  );

  return (
    <div className="relative -mx-0.5">
      <div className="flex gap-2.5 overflow-x-auto px-0.5 pb-1 pe-8 no-scrollbar">
        {sorted.map((d, i) => {
          const isRanked = d.type === "Ranked";
          const initial = opponentInitial(d.opponent);
          const urgent = d.hoursLeft <= 6;
          const primary = i === 0;
          return (
            <Link
              key={d.id}
              href={`/prototype/arena?mode=${isRanked ? "ranked" : "friendly"}`}
              className={`game-card relative w-[78%] max-w-[280px] shrink-0 overflow-hidden p-3 transition-transform active:scale-[0.98] ${
                primary
                  ? "border-danger/40 shadow-[0_0_20px_rgba(237,139,145,0.16)]"
                  : isRanked
                    ? "border-rating/45"
                    : ""
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-black text-text">
                  <span className="text-primary">
                    <ClassicEmblem className="h-4 w-4" />
                  </span>
                  کلاسیک
                </span>
                <div className="flex items-center gap-1">
                  {urgent ? (
                    <span className="rounded-md bg-danger/20 px-1.5 py-0.5 text-[10px] font-black text-danger">
                      فوری
                    </span>
                  ) : null}
                  <span
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black ${
                      isRanked
                        ? "border border-rating/40 bg-rating/20 text-rating"
                        : "border border-border bg-elevated text-secondary"
                    }`}
                  >
                    {isRanked ? <RankedIcon /> : <FriendlyIcon />}
                    {isRanked ? "رتبه‌ای" : "دوستانه"}
                  </span>
                </div>
              </div>

              <div className="mb-2 truncate text-[11px] font-bold text-secondary">
                {d.matchStatus}
                <span className="mx-1 text-border">·</span>
                <span className={isRanked ? "text-rating" : "text-secondary"}>{d.stakeNote}</span>
              </div>

              <div className="mb-2.5 flex items-center justify-between rounded-xl border border-border/60 bg-bg/65 p-2">
                <div className="flex-1 text-center">
                  <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border-2 border-primary bg-gradient-to-b from-primary/25 to-primary/5 text-xs font-black text-primary">
                    {demoPlayer.displayName.charAt(0)}
                  </div>
                  <div className="mt-0.5 text-[10px] font-black text-text">شما</div>
                </div>
                <div className="px-1.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-fan to-danger text-[10px] font-black text-bg">
                    VS
                  </div>
                </div>
                <div className="flex-1 text-center">
                  <div
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full border-2 bg-elevated text-xs font-black ${
                      isRanked ? "border-rating/60 text-rating" : "border-coin/60 text-coin"
                    }`}
                  >
                    {initial}
                  </div>
                  <div className="mx-auto mt-0.5 max-w-[72px] truncate text-[10px] font-bold text-secondary">
                    {d.opponent}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold ${
                    urgent ? "text-danger" : "text-secondary"
                  }`}
                >
                  <ClockIcon />
                  {d.timeLeft}
                </span>
                <span
                  className={`inline-flex h-10 min-w-[7rem] items-center justify-center px-3 text-xs font-black ${
                    primary
                      ? "game-btn-emerald home-cta-pulse"
                      : "game-btn-blue"
                  }`}
                >
                  {primary ? "ادامه · الان" : "ادامه"}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {sorted.length > 1 ? (
        <div className="mt-2 flex items-center justify-center gap-1.5" aria-hidden>
          {sorted.map((d, i) => (
            <span
              key={d.id}
              className={`h-1.5 rounded-full transition-all ${
                i === 0 ? "w-4 bg-primary" : "w-1.5 bg-border"
              }`}
            />
          ))}
          <span className="ms-1 text-[10px] font-bold text-secondary">
            بکش برای بقیه
          </span>
        </div>
      ) : null}

      <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-bg via-bg/80 to-transparent" />
    </div>
  );
}

function DuelsSection({ yourTurn }: { yourTurn: typeof homeTurns }) {
  const hasTurns = yourTurn.length > 0;

  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rating/40 bg-rating/20 text-rating">
            <SwordsIcon />
          </span>
          <span className="text-sm font-black text-text">نوبت تو در دوئل‌ها</span>
          {hasTurns ? (
            <span className="home-badge-pulse rounded-full bg-danger px-2.5 py-1 text-xs font-black text-bg shadow-[0_0_10px_rgba(237,139,145,0.5)]">
              {yourTurn.length.toLocaleString("fa-IR")}
            </span>
          ) : null}
        </div>
        <Link
          href="/prototype/play"
          className="inline-flex min-h-11 items-center px-1 text-sm font-extrabold text-primary"
        >
          مرکز دوئل ←
        </Link>
      </div>

      <DuelCapacitySlots />

      {hasTurns ? (
        <DuelCards yourTurn={yourTurn} />
      ) : (
        <div className="game-card flex flex-col items-start gap-3 p-4">
          <div>
            <div className="text-sm font-black text-text">الان دوئل بازی‌نشده‌ای نداری</div>
            <p className="mt-1 text-sm font-bold text-secondary">
              یک رتبه‌ای یا دوستانه بساز و نوبت بعدی همین‌جا می‌آید.
            </p>
          </div>
          <div className="flex w-full gap-2">
            <Link
              href="/prototype/play"
              className="game-btn-blue inline-flex h-11 flex-1 items-center justify-center text-sm"
            >
              دوئل رتبه‌ای
            </Link>
            <Link
              href="/prototype/play"
              className="game-btn-dark inline-flex h-11 flex-1 items-center justify-center text-sm"
            >
              دوستانه
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

function VipDailyCard({ compact }: { compact?: boolean }) {
  const [remaining, setRemaining] = useState(VIP_RESET_MS);

  useEffect(() => {
    const started = Date.now();
    const tick = () => {
      const elapsed = Date.now() - started;
      const next = VIP_RESET_MS - (elapsed % VIP_RESET_MS);
      setRemaining(next);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const urgent = remaining < 3600_000;
  const clock = formatCountdown(remaining);

  if (compact) {
    return (
      <Link
        href="/prototype/arena?mode=daily"
        className="vip-ticket-card relative flex items-center gap-2.5 overflow-hidden p-3 transition-transform active:scale-[0.99]"
      >
        <div className="pointer-events-none absolute -right-4 -top-6 h-20 w-20 rounded-full bg-coin/15 blur-2xl" />
        <div className="relative z-10 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-black text-text">چالش امروز</span>
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                urgent
                  ? "border-danger/50 bg-danger/15 text-danger"
                  : "border-coin/40 bg-bg/80 text-coin"
              }`}
              dir="ltr"
            >
              {clock}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px] font-bold text-secondary">
            اسطوره‌ها · ۱ تلاش
          </div>
        </div>
        <span className="relative z-10 shrink-0 rounded-lg border border-coin/40 bg-coin/15 px-2.5 py-1.5 text-xs font-black text-coin">
          شروع چالش
        </span>
      </Link>
    );
  }

  return (
    <section className="vip-ticket-card relative overflow-hidden p-4">
      <div className="pointer-events-none absolute -right-4 -top-6 h-28 w-28 rounded-full bg-coin/20 blur-2xl" />
      <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
        <div className="angled-tag rounded-md border border-coin/50 bg-coin/20 px-2.5 py-1">
          <span className="text-xs font-black text-coin">چالش امروز</span>
        </div>
        <div
          className={`rounded-lg border px-2.5 py-1.5 text-sm font-black tabular-nums ${
            urgent
              ? "border-danger/50 bg-danger/15 text-danger animate-timer-urgent"
              : "border-coin/40 bg-bg/80 text-coin"
          }`}
          dir="ltr"
        >
          {clock}
        </div>
      </div>
      <div className="relative z-10 mb-1 text-sm font-black text-text">
        جام ویژه: اسطوره‌های جام جهانی
      </div>
      <div className="relative z-10 mb-3.5 text-sm font-bold text-secondary">
        ۱ تلاش رسمی رایگان · لیدربورد مستقل
      </div>
      <GoldButton href="/prototype/arena?mode=daily" className="relative z-10">
        شروع چالش امروز
        <span aria-hidden>←</span>
      </GoldButton>
    </section>
  );
}

function NearMissionCard() {
  const near = dailyMissions.find((m) => !m.done) ?? dailyMissions[0];
  const pct = Math.min(100, Math.round((near.progress / near.target) * 100));
  const left = Math.max(0, near.target - near.progress);
  const oneLeft = left === 1;

  return (
    <div className="game-card p-3.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black text-secondary">
          مأموریت فعال
        </div>
        <span className="rounded-md bg-elevated px-2 py-0.5 text-xs font-black text-text">
          {near.progress.toLocaleString("fa-IR")} از {near.target.toLocaleString("fa-IR")}
        </span>
      </div>
      <div className="mb-1 text-sm font-black text-text">{near.title}</div>
      {left > 0 ? (
        <p className="mb-2 text-xs font-bold text-primary">
          {oneLeft
            ? "۱ بازی = جایزه"
            : `${left.toLocaleString("fa-IR")} بازی تا جایزه`}
        </p>
      ) : null}
      <div className="mb-2.5 h-2 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
        <div
          className="h-full rounded-full bg-gradient-to-l from-primary to-[#3CB878]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black">
          <span className="rounded-md bg-xp/15 px-1.5 py-0.5 text-xp">
            +{near.xp.toLocaleString("fa-IR")} XP
          </span>
          <span className="rounded-md bg-coin/15 px-1.5 py-0.5 text-coin">
            +{near.coin.toLocaleString("fa-IR")} سکه
          </span>
        </div>
        {oneLeft ? (
          <Link
            href="/prototype/arena?mode=solo"
            className="game-btn-emerald inline-flex h-9 items-center px-3 text-xs"
          >
            شروع سولو
          </Link>
        ) : (
          <Link
            href="/prototype/missions"
            className="text-xs font-bold text-secondary"
          >
            همه ←
          </Link>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  const yourTurn = useMemo(
    () =>
      homeTurns
        .filter((d) => d.status === "yourTurn")
        .slice()
        .sort((a, b) => a.hoursLeft - b.hoursLeft),
    [],
  );
  const hasDuels = yourTurn.length > 0;
  const missionBoost = useMemo(() => classicMissionNearComplete(dailyMissions), []);

  const [claimedIds, setClaimedIds] = useState<string[]>([]);
  const [claimReady, setClaimReady] = useState(false);

  useEffect(() => {
    setClaimedIds(readClaimedIds());
    setClaimReady(true);
  }, []);

  const claimable = useMemo(() => {
    if (!claimReady) {
      return dailyMissions.find((m) => m.done && !m.claimed) ?? null;
    }
    return (
      dailyMissions.find((m) => m.done && !m.claimed && !claimedIds.includes(m.id)) ?? null
    );
  }, [claimedIds, claimReady]);

  function handleClaim(id: string) {
    setClaimedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      writeClaimedIds(next);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      {claimable ? <ClaimStrip mission={claimable} onClaim={handleClaim} /> : null}

      {hasDuels ? (
        <>
          <DuelsSection yourTurn={yourTurn} />
          <HeroMatchday invitePulse={false} compact missionBoost={missionBoost} />
          <VipDailyCard compact />
        </>
      ) : (
        <>
          <HeroMatchday invitePulse missionBoost={missionBoost} />
          <DuelsSection yourTurn={yourTurn} />
          <VipDailyCard />
        </>
      )}

      <NearMissionCard />
    </div>
  );
}
