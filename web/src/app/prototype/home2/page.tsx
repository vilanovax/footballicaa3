"use client";

/**
 * home2 vs home:
 * - home = dense dashboard (many CTAs)
 * - home2 = one next-action lobby; secondary lanes stay quiet
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmeraldButton } from "@/components/prototype/ui";
import {
  dailyMissions,
  demoPlayer,
  homeTurns,
  type MissionItem,
} from "@/lib/prototype-data";

const VIP_RESET_MS = 6 * 3600_000 + 42 * 60_000 + 10_000;
const CLAIM_STORAGE_KEY = "footballica.prototype.claimedMissions";

function ClassicEmblem({ className = "h-6 w-6" }: { className?: string }) {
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

function ClaimRow({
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
      window.setTimeout(() => onClaim(mission.id), 650);
    }, 150);
  }

  if (done) {
    return (
      <div className="border-t border-border/40 px-3 py-2 text-center text-[11px] font-black text-primary">
        جایزه ثبت شد ✓
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 border-t border-border/40 px-3 py-2">
      <span className="text-coin">★</span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[11px] font-black text-text">جایزه آماده</div>
        <div className="text-[10px] font-bold text-secondary">
          +{mission.xp.toLocaleString("fa-IR")} XP · +{mission.coin.toLocaleString("fa-IR")} سکه
        </div>
      </div>
      <button
        type="button"
        onClick={handleClaim}
        disabled={busy}
        className="rounded-lg border border-coin/45 bg-coin/15 px-2.5 py-1.5 text-[11px] font-black text-coin disabled:opacity-70"
      >
        {busy ? "…" : "ثبت"}
      </button>
    </div>
  );
}

function SoloHero({ pulse }: { pulse?: boolean }) {
  return (
    <section className="hero-matchday-card relative overflow-hidden p-4">
      <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative z-10 mb-3">
        <span className="angled-tag rounded-md border border-primary/50 bg-primary/20 px-2.5 py-0.5">
          <span className="text-[10px] font-black tracking-wide text-primary">NEXT MATCH</span>
        </span>
      </div>
      <div className="relative z-10 mb-4 flex items-center gap-3.5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-primary/55 bg-gradient-to-b from-[#2A425D] to-[#172638] text-primary shadow-[0_0_22px_rgba(105,221,160,0.28)]">
          <ClassicEmblem className="h-7 w-7" />
        </div>
        <div className="min-w-0">
          <div className="text-lg font-black text-text">کلاسیک سولو</div>
          <div className="mt-0.5 text-xs font-bold text-secondary">
            ۱۰ سؤال · ۱۵ث · رکورد{" "}
            <span className="tabular-nums text-coin">
              {demoPlayer.classicRecord.toLocaleString("fa-IR")}
            </span>
          </div>
        </div>
      </div>
      <EmeraldButton
        href="/prototype/arena?mode=solo"
        className={`relative z-10 ${pulse ? "home-cta-pulse" : ""}`}
      >
        شروع سولو
        <span aria-hidden>←</span>
      </EmeraldButton>
    </section>
  );
}

function CapacityDots() {
  const slots = Array.from({ length: demoPlayer.maxDuels }, (_, i) => i < demoPlayer.activeDuels);
  return (
    <div className="flex items-center gap-1" aria-hidden>
      {slots.map((filled, i) => (
        <span
          key={i}
          className={`flex h-5 w-5 items-center justify-center rounded-md border ${
            filled
              ? "border-primary/50 bg-primary/20 text-primary"
              : "border-border/70 bg-bg/50 text-secondary/35"
          }`}
        >
          {filled ? <SwordsIcon className="h-2.5 w-2.5" /> : <span className="h-1 w-1 rounded-full bg-current" />}
        </span>
      ))}
    </div>
  );
}

function DuelHero({ yourTurn }: { yourTurn: typeof homeTurns }) {
  const sorted = useMemo(
    () => yourTurn.slice().sort((a, b) => a.hoursLeft - b.hoursLeft),
    [yourTurn],
  );

  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-rating/40 bg-rating/20 text-rating">
            <SwordsIcon />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-black text-text">نوبت تو</span>
              <span className="home-badge-pulse rounded-full bg-danger px-2 py-0.5 text-[10px] font-black text-bg">
                {sorted.length.toLocaleString("fa-IR")}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <CapacityDots />
              <span className="text-[10px] font-bold text-secondary">
                {demoPlayer.activeDuels.toLocaleString("fa-IR")}/
                {demoPlayer.maxDuels.toLocaleString("fa-IR")}
              </span>
            </div>
          </div>
        </div>
        <Link href="/prototype/play" className="text-[11px] font-extrabold text-primary">
          مرکز دوئل ←
        </Link>
      </div>

      <div className="relative -mx-0.5">
        <div className="flex gap-2 overflow-x-auto px-0.5 pb-1 pe-5 no-scrollbar">
          {sorted.map((d, i) => {
            const isRanked = d.type === "Ranked";
            const urgent = d.hoursLeft <= 6;
            const primary = i === 0;
            const initial = opponentInitial(d.opponent);

            return (
              <Link
                key={d.id}
                href={`/prototype/arena?mode=${isRanked ? "ranked" : "friendly"}`}
                className={`relative shrink-0 overflow-hidden rounded-[24px] border-2 p-4 transition-transform active:scale-[0.98] ${
                  primary ? "w-[90%] max-w-[330px]" : "w-[70%] max-w-[250px] opacity-80"
                } ${
                  primary
                    ? "border-primary/55 bg-gradient-to-b from-[#27405a] to-[#142232] shadow-[0_14px_32px_rgba(0,0,0,0.5),0_0_28px_rgba(105,221,160,0.22)]"
                    : "border-border/60 bg-[#182433]"
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-text">
                    {isRanked ? "رتبه‌ای" : "دوستانه"} · کلاسیک
                  </span>
                  {urgent && primary ? (
                    <span className="rounded-md bg-danger/20 px-1.5 py-0.5 text-[10px] font-black text-danger">
                      فوری
                    </span>
                  ) : null}
                </div>

                <div className="mb-3 flex items-center justify-between rounded-2xl border border-border/45 bg-bg/50 p-2.5">
                  <div className="flex-1 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border-2 border-primary bg-primary/15 text-sm font-black text-primary">
                      {demoPlayer.displayName.charAt(0)}
                    </div>
                    <div className="mt-1 text-[10px] font-black text-text">شما</div>
                  </div>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-fan to-danger text-[10px] font-black text-bg shadow-lg">
                    VS
                  </div>
                  <div className="flex-1 text-center">
                    <div
                      className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full border-2 bg-elevated text-sm font-black ${
                        isRanked ? "border-rating/55 text-rating" : "border-coin/55 text-coin"
                      }`}
                    >
                      {initial}
                    </div>
                    <div className="mx-auto mt-1 max-w-[72px] truncate text-[10px] font-bold text-secondary">
                      {d.opponent}
                    </div>
                  </div>
                </div>

                <div className="mb-2 text-center text-[11px] font-bold text-secondary">
                  {d.matchStatus}
                </div>

                <div
                  className={`mb-3 flex items-center justify-center gap-1 text-[11px] font-bold ${
                    urgent ? "text-danger" : "text-secondary"
                  }`}
                >
                  <ClockIcon />
                  {d.timeLeft}
                </div>

                {primary ? (
                  <span className="game-btn-emerald home-cta-pulse flex h-12 w-full items-center justify-center text-sm">
                    ادامه دوئل
                  </span>
                ) : (
                  <span className="flex h-10 w-full items-center justify-center rounded-xl border border-border/60 bg-elevated text-xs font-black text-secondary">
                    باز کردن
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {sorted.length > 1 ? (
          <div className="mt-2 flex justify-center gap-1.5" aria-hidden>
            {sorted.map((d, i) => (
              <span
                key={d.id}
                className={`h-1.5 rounded-full ${i === 0 ? "w-5 bg-primary" : "w-1.5 bg-border"}`}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Secondary panel: modes + optional claim — one card, no green CTAs */
function LobbyExtras({
  showSolo,
  mission,
  claimable,
  onClaim,
}: {
  showSolo: boolean;
  mission: MissionItem | null;
  claimable: MissionItem | null;
  onClaim: (id: string) => void;
}) {
  const [remaining, setRemaining] = useState(VIP_RESET_MS);

  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => {
      setRemaining(VIP_RESET_MS - ((Date.now() - started) % VIP_RESET_MS));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const clock = formatCountdown(remaining);
  const pct = mission
    ? Math.min(100, Math.round((mission.progress / Math.max(mission.target, 1)) * 100))
    : 0;

  return (
    <section className="overflow-hidden rounded-[20px] border border-border/55 bg-gradient-to-b from-[#1c2a3c]/90 to-[#121c28]/95 shadow-[0_8px_20px_rgba(0,0,0,0.3)]">
      <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
        <span className="text-[10px] font-black tracking-wide text-secondary">LOBBY</span>
        <Link href="/prototype/rankings2" className="text-[10px] font-extrabold text-rating">
          Rating {demoPlayer.rating.toLocaleString("fa-IR")} · {demoPlayer.league}
        </Link>
      </div>

      <div className={`grid gap-0 ${showSolo ? "grid-cols-3" : "grid-cols-2"}`}>
        {showSolo ? (
          <Link
            href="/prototype/arena?mode=solo"
            className="border-l border-border/35 px-2 py-3 text-center transition active:bg-primary/5"
          >
            <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-xl border border-primary/35 bg-primary/10 text-primary">
              <ClassicEmblem className="h-4 w-4" />
            </div>
            <div className="text-[11px] font-black text-text">سولو</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">
              رکورد{" "}
              <span className="tabular-nums text-coin">
                {demoPlayer.classicRecord.toLocaleString("fa-IR")}
              </span>
            </div>
          </Link>
        ) : null}

        <Link
          href="/prototype/arena?mode=daily"
          className="border-l border-border/35 px-2 py-3 text-center transition active:bg-coin/5"
        >
          <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-xl border border-coin/35 bg-coin/10 text-[10px] font-black tabular-nums text-coin" dir="ltr">
            {clock.slice(0, 5)}
          </div>
          <div className="text-[11px] font-black text-text">چالش</div>
          <div className="mt-0.5 text-[9px] font-bold text-secondary">۱ تلاش امروز</div>
        </Link>

        <Link
          href="/prototype/missions2"
          className="px-2 py-3 text-center transition active:bg-xp/5"
        >
          <div className="mx-auto mb-1.5 flex h-8 w-8 flex-col items-center justify-center rounded-xl border border-xp/30 bg-xp/10 px-1.5">
            <div className="h-1 w-full overflow-hidden rounded-full bg-bg">
              <div className="h-full rounded-full bg-xp" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="text-[11px] font-black text-text">مأموریت</div>
          <div className="mt-0.5 text-[9px] font-bold tabular-nums text-secondary">
            {mission
              ? `${mission.progress.toLocaleString("fa-IR")}/${mission.target.toLocaleString("fa-IR")}`
              : "—"}
          </div>
        </Link>
      </div>

      {claimable ? <ClaimRow mission={claimable} onClaim={onClaim} /> : null}
    </section>
  );
}

function EmptyDuelsChip() {
  return (
    <Link
      href="/prototype/play"
      className="flex items-center gap-2 rounded-xl border border-border/50 bg-bg/35 px-3 py-2"
    >
      <span className="text-rating">
        <SwordsIcon className="h-3.5 w-3.5" />
      </span>
      <span className="flex-1 text-[11px] font-black text-text">ساخت دوئل جدید</span>
      <span className="text-[11px] font-extrabold text-primary">←</span>
    </Link>
  );
}

export default function Home2Page() {
  const yourTurn = useMemo(
    () =>
      homeTurns
        .filter((d) => d.status === "yourTurn")
        .slice()
        .sort((a, b) => a.hoursLeft - b.hoursLeft),
    [],
  );
  const hasDuels = yourTurn.length > 0;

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

  const activeMission = useMemo(
    () => dailyMissions.find((m) => !m.done) ?? dailyMissions[0] ?? null,
    [],
  );

  function handleClaim(id: string) {
    setClaimedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      writeClaimedIds(next);
      return next;
    });
  }

  return (
    <div className="space-y-3">
      {/* Hero only — never share the fold with claim/gold */}
      {hasDuels ? <DuelHero yourTurn={yourTurn} /> : <SoloHero pulse />}

      <LobbyExtras
        showSolo={hasDuels}
        mission={activeMission}
        claimable={claimable}
        onClaim={handleClaim}
      />

      {!hasDuels ? <EmptyDuelsChip /> : null}
    </div>
  );
}
