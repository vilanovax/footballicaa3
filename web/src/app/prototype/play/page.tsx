"use client";

/**
 * FINAL play hub (Ship).
 * Live duel list from /api/duel/mine; fold hook = your-turn OR ranked climb.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FutureBadge } from "@/components/prototype/ui";
import { demoPlayer, laterModes } from "@/lib/prototype-data";

type DuelItem = {
  matchId: string;
  kind: string;
  status: string;
  yourTurn: boolean;
  waiting: boolean;
  opponentName: string;
  hoursLeft: number;
  timeLeftLabel: string;
};

type MinePayload = {
  ok?: boolean;
  error?: string;
  activeDuels: number;
  maxDuels: number;
  freeSlots: number;
  items: DuelItem[];
};

function PlayIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5.14v13.72L19 12 8 5.14z" />
    </svg>
  );
}

function ClassicEmblem({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <polygon points="12,7 15.8,9.8 14.3,14.2 9.7,14.2 8.2,9.8" fill="currentColor" />
    </svg>
  );
}

function TrophyIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M8 4h8v3a4 4 0 01-8 0V4z" />
      <path d="M6 5H4a3 3 0 003 3M18 5h2a3 3 0 01-3 3" />
      <path d="M12 11v3M9 20h6M10 17h4v3h-4z" />
    </svg>
  );
}

function HandshakeIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M8 13l3 3 7-7" />
      <path d="M3 12l4-4 3 2 2-2 4 3" />
      <path d="M14 7l2-2 3 3-2 2" />
    </svg>
  );
}

function SwordsIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden>
      <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
      <path d="M13 19l6-6" />
      <path d="M9.5 17.5L21 6V3h-3L6.5 14.5" />
      <path d="M11 19l-6-6" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function opponentInitial(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.includes("ناشناس") || trimmed.includes("انتظار")) return "?";
  return trimmed.charAt(0);
}

function arenaHref(d: DuelItem) {
  const mode = d.kind === "RANKED_DUEL" ? "ranked" : "friendly";
  return `/prototype/arena?mode=${mode}&matchId=${d.matchId}`;
}

function waitingHref(d: DuelItem) {
  return `/prototype/waiting?matchId=${d.matchId}`;
}

function ObligationHero({ turns }: { turns: DuelItem[] }) {
  const primary = turns[0]!;
  const rest = turns.slice(1);
  const ranked = primary.kind === "RANKED_DUEL";
  const urgent = primary.hoursLeft <= 6;
  const initial = opponentInitial(primary.opponentName);

  return (
    <section aria-labelledby="play2-hook">
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-danger/40 bg-danger/15 text-danger">
            <SwordsIcon />
          </span>
          <div>
            <h1 id="play2-hook" className="flex items-center gap-1.5 text-sm font-black text-text">
              نوبت تو
              <span className="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-black text-bg">
                {turns.length.toLocaleString("fa-IR")}
              </span>
            </h1>
            <p className="text-[10px] font-bold text-secondary">فقط همین · بعد بقیه</p>
          </div>
        </div>
        {urgent ? (
          <span className="rounded-md bg-danger/20 px-2 py-1 text-[10px] font-black text-danger">
            فوری
          </span>
        ) : null}
      </div>

      <div className="hero-matchday-card relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -left-10 -top-8 h-36 w-36 rounded-full bg-danger/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-8 bottom-0 h-28 w-28 rounded-full bg-primary/12 blur-3xl" />

        <div className="relative z-10 mb-3 flex items-center justify-between gap-2">
          <span className="text-xs font-black text-text">
            {ranked ? "رتبه‌ای" : "دوستانه"} · کلاسیک
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-bold ${
              urgent ? "text-danger" : "text-fan"
            }`}
          >
            <ClockIcon />
            {primary.timeLeftLabel}
          </span>
        </div>

        <div className="relative z-10 mb-3 flex items-center justify-between rounded-2xl border border-border/45 bg-bg/50 p-2.5">
          <div className="flex-1 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border-2 border-primary bg-primary/15 text-sm font-black text-primary">
              {demoPlayer.displayName.charAt(0)}
            </div>
            <div className="mt-1 text-[10px] font-black text-text">تو</div>
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-fan to-danger text-[10px] font-black text-bg shadow-lg">
            VS
          </div>
          <div className="flex-1 text-center">
            <div
              className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full border-2 bg-elevated text-sm font-black ${
                ranked ? "border-rating/55 text-rating" : "border-coin/55 text-coin"
              }`}
            >
              {initial}
            </div>
            <div className="mx-auto mt-1 max-w-[80px] truncate text-[10px] font-bold text-secondary">
              {primary.opponentName}
            </div>
          </div>
        </div>

        <p className="relative z-10 mb-3 text-center text-[11px] font-bold text-secondary">
          ادامه تلاش · امتیاز تا پایان مخفی
        </p>

        <Link
          href={arenaHref(primary)}
          className="game-btn-emerald relative z-10 inline-flex min-h-12 w-full items-center justify-center gap-2 text-base"
        >
          <PlayIcon />
          ادامه · الان
        </Link>
      </div>

      {rest.length > 0 ? (
        <ul className="mt-2 space-y-1.5" aria-label="نوبت‌های بعدی">
          {rest.map((d) => {
            const isRanked = d.kind === "RANKED_DUEL";
            return (
              <li key={d.matchId}>
                <Link
                  href={arenaHref(d)}
                  className="flex items-center gap-2.5 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 transition active:scale-[0.99]"
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-elevated text-xs font-black ${
                      isRanked ? "border-rating/50 text-rating" : "border-coin/45 text-coin"
                    }`}
                  >
                    {opponentInitial(d.opponentName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-black text-text">
                      نوبت تو · {isRanked ? "رتبه" : "دوستانه"}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] font-bold text-secondary">
                      {d.opponentName}
                      <span className="mx-1 text-border">·</span>
                      {d.timeLeftLabel}
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] font-extrabold text-primary">ادامه</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function RankedClimbHero() {
  return (
    <section
      className="hero-matchday-card relative overflow-hidden p-4"
      aria-labelledby="play2-hook"
    >
      <div className="pointer-events-none absolute -left-10 -top-8 h-36 w-36 rounded-full bg-rating/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-8 bottom-0 h-28 w-28 rounded-full bg-primary/12 blur-3xl" />

      <div className="relative z-10 mb-3 flex items-center gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-rating/55 bg-gradient-to-b from-[#2A3F5C] to-[#121C2A] text-rating shadow-[0_0_22px_rgba(110,168,254,0.3)]">
          <TrophyIcon className="h-7 w-7" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-rating">صعود رتبه</p>
          <h1 id="play2-hook" className="text-xl font-black text-text">
            دوئل رنکد
          </h1>
          <p className="mt-0.5 text-xs font-bold text-secondary">
            کلاسیک · بدون بات · Elo{" "}
            <strong className="tabular-nums text-rating">
              {demoPlayer.rating.toLocaleString("fa-IR")}
            </strong>
          </p>
        </div>
        <div className="shrink-0 rounded-xl border border-rating/40 bg-rating/10 px-2 py-1.5 text-center">
          <div className="text-[10px] font-bold text-rating/80">{demoPlayer.league}</div>
        </div>
      </div>

      <Link
        href="/prototype/arena?mode=ranked"
        className="game-btn-emerald relative z-10 inline-flex min-h-12 w-full items-center justify-center gap-2 text-base"
      >
        <PlayIcon />
        شروع رنکد · صعود
      </Link>
    </section>
  );
}

function ModeLinks({
  showRanked,
  freeSlots,
}: {
  showRanked: boolean;
  freeSlots: number;
}) {
  const rankedDisabled = freeSlots <= 0;

  return (
    <div className={`grid gap-1.5 ${showRanked ? "grid-cols-3" : "grid-cols-2"}`}>
      {showRanked ? (
        rankedDisabled ? (
          <div className="rounded-xl border border-border/40 bg-bg/25 px-2 py-2 text-center opacity-50">
            <div className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-lg text-secondary">
              <TrophyIcon className="h-3.5 w-3.5" />
            </div>
            <div className="text-[10px] font-black text-secondary">رنکد</div>
            <div className="text-[9px] font-bold text-fan">پر</div>
          </div>
        ) : (
          <Link
            href="/prototype/arena?mode=ranked"
            className="rounded-xl border border-border/45 bg-bg/30 px-2 py-2 text-center transition active:scale-[0.98]"
          >
            <div className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-lg text-rating">
              <TrophyIcon className="h-3.5 w-3.5" />
            </div>
            <div className="text-[10px] font-black text-text">رنکد</div>
            <div className="text-[9px] font-bold tabular-nums text-secondary">
              {demoPlayer.rating.toLocaleString("fa-IR")}
            </div>
          </Link>
        )
      ) : null}

      <Link
        href="/prototype/solo"
        className="rounded-xl border border-border/45 bg-bg/30 px-2 py-2 text-center transition active:scale-[0.98]"
      >
        <div className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-lg text-secondary">
          <ClassicEmblem className="h-3.5 w-3.5" />
        </div>
        <div className="text-[10px] font-black text-text">سولو</div>
        <div className="text-[9px] font-bold tabular-nums text-secondary">
          فیلتر · مود
        </div>
      </Link>

      <Link
        href="/prototype/arena?mode=friendly"
        className={`rounded-xl border border-border/45 bg-bg/30 px-2 py-2 text-center transition active:scale-[0.98] ${
          freeSlots <= 0 ? "pointer-events-none opacity-45" : ""
        }`}
      >
        <div className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-lg text-secondary">
          <HandshakeIcon className="h-3.5 w-3.5" />
        </div>
        <div className="text-[10px] font-black text-text">دوستانه</div>
        <div className="text-[9px] font-bold text-secondary">
          {freeSlots <= 0 ? "پر" : "بدون Elo"}
        </div>
      </Link>
    </div>
  );
}

function MoreGamesPanel({
  collapsedByDefault,
  showRanked,
  freeSlots,
  waiting,
  activeDuels,
  maxDuels,
}: {
  collapsedByDefault: boolean;
  showRanked: boolean;
  freeSlots: number;
  waiting: DuelItem[];
  activeDuels: number;
  maxDuels: number;
}) {
  const [open, setOpen] = useState(!collapsedByDefault);
  const [showLocked, setShowLocked] = useState(false);

  return (
    <section
      className="overflow-hidden rounded-2xl border border-border/50 bg-bg/30"
      aria-label="بیشتر"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-right"
      >
        <div className="min-w-0">
          <div className="text-[11px] font-black text-text">
            {collapsedByDefault ? "بازی جدید و وضعیت" : "مسیرهای دیگر"}
          </div>
          <div className="mt-0.5 text-[10px] font-bold tabular-nums text-secondary">
            ظرفیت {activeDuels.toLocaleString("fa-IR")}/{maxDuels.toLocaleString("fa-IR")}
            {freeSlots > 0 ? (
              <span className="text-primary">
                {" "}
                · {freeSlots.toLocaleString("fa-IR")} جا
              </span>
            ) : (
              <span className="text-fan"> · پر</span>
            )}
            {waiting.length > 0 ? (
              <span>
                {" "}
                · انتظار {waiting.length.toLocaleString("fa-IR")}
              </span>
            ) : null}
          </div>
        </div>
        <span className="shrink-0 text-[10px] font-extrabold text-secondary">
          {open ? "بستن" : "باز"}
        </span>
      </button>

      {open ? (
        <div className="space-y-2.5 border-t border-border/40 px-3 py-2.5">
          <ModeLinks showRanked={showRanked} freeSlots={freeSlots} />

          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
            <Link
              href="/prototype/arena?mode=career"
              className="rounded-xl border border-xp/35 bg-xp/10 px-2 py-2 transition active:scale-[0.98]"
            >
              <div className="text-[10px] font-black text-text">مسیر</div>
              <div className="text-[9px] font-bold text-secondary">باشگاهی</div>
            </Link>
            <Link
              href="/prototype/arena?mode=higher"
              className="rounded-xl border border-fan/35 bg-fan/10 px-2 py-2 transition active:scale-[0.98]"
            >
              <div className="text-[10px] font-black text-text">بیشتر</div>
              <div className="text-[9px] font-bold text-secondary">کمتر</div>
            </Link>
            <Link
              href="/prototype/arena?mode=missing"
              className="rounded-xl border border-money/35 bg-money/10 px-2 py-2 transition active:scale-[0.98]"
            >
              <div className="text-[10px] font-black text-text">ترکیب</div>
              <div className="text-[9px] font-bold text-secondary">ناقص</div>
            </Link>
            <Link
              href="/prototype/arena?mode=kit"
              className="rounded-xl border border-coin/35 bg-coin/10 px-2 py-2 transition active:scale-[0.98]"
            >
              <div className="text-[10px] font-black text-text">کیت</div>
              <div className="text-[9px] font-bold text-secondary">پیراهن</div>
            </Link>
            <Link
              href="/prototype/arena?mode=logo"
              className="rounded-xl border border-rating/35 bg-rating/10 px-2 py-2 transition active:scale-[0.98]"
            >
              <div className="text-[10px] font-black text-text">لوگو</div>
              <div className="text-[9px] font-bold text-secondary">نشان</div>
            </Link>
            <Link
              href="/prototype/arena?mode=silhouette"
              className="rounded-xl border border-fan/35 bg-fan/10 px-2 py-2 transition active:scale-[0.98]"
            >
              <div className="text-[10px] font-black text-text">سایه</div>
              <div className="text-[9px] font-bold text-secondary">بازیکن</div>
            </Link>
            <Link
              href="/prototype/arena?mode=stadium"
              className="rounded-xl border border-primary/35 bg-primary/10 px-2 py-2 transition active:scale-[0.98]"
            >
              <div className="text-[10px] font-black text-text">استاد</div>
              <div className="text-[9px] font-bold text-secondary">یوم</div>
            </Link>
          </div>

          {waiting.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[10px] font-black text-secondary">منتظر جواب حریف</p>
              <ul className="space-y-1">
                {waiting.map((d) => (
                  <li key={d.matchId}>
                    <Link
                      href={waitingHref(d)}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-border/40 bg-bg/20 px-2.5 py-1.5"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-elevated text-[10px] font-black text-secondary">
                        {opponentInitial(d.opponentName)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-secondary">
                        {d.opponentName}
                      </span>
                      <span className="shrink-0 text-[10px] font-bold text-secondary/80">
                        {d.timeLeftLabel}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <Link
            href="/prototype/waiting"
            className="flex items-center justify-between rounded-lg px-0.5 py-1"
          >
            <span className="text-[10px] font-bold text-secondary">پیوستن با کد دعوت</span>
            <span className="text-[11px] font-black text-primary">ورود</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowLocked((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg border border-dashed border-border/35 px-2.5 py-1.5"
          >
            <span className="flex items-center gap-1.5 text-[10px] font-black text-secondary">
              مودهای بعدی
              <FutureBadge />
            </span>
            <span className="text-[10px] font-bold text-secondary">
              {showLocked ? "بستن" : `${laterModes.length.toLocaleString("fa-IR")} قفل`}
            </span>
          </button>

          {showLocked ? (
            <div className="grid grid-cols-2 gap-1.5">
              {laterModes.map((mode) => (
                <div
                  key={mode.id}
                  className="rounded-lg border border-dashed border-border/40 px-2 py-1.5 opacity-50"
                >
                  <div className="text-[10px] font-black text-secondary">{mode.title}</div>
                  <div className="text-[9px] font-bold text-secondary/80">{mode.subtitle}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export default function PlayPage() {
  const router = useRouter();
  const [mine, setMine] = useState<MinePayload | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/duel/mine");
      const data = (await res.json()) as MinePayload;
      if (res.status === 401) {
        router.push("/prototype/login");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "بارگذاری دوئل‌ها ناموفق");
        return;
      }
      setError("");
      setMine(data);
    } catch {
      setError("اتصال برقرار نشد");
    }
  }, [router]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(id);
  }, [refresh]);

  const yourTurns = (mine?.items ?? [])
    .filter((d) => d.yourTurn)
    .slice()
    .sort((a, b) => a.hoursLeft - b.hoursLeft);
  const waitingTurns = (mine?.items ?? []).filter((d) => d.waiting);
  const freeSlots = mine?.freeSlots ?? Math.max(0, demoPlayer.maxDuels - demoPlayer.activeDuels);
  const activeDuels = mine?.activeDuels ?? demoPlayer.activeDuels;
  const maxDuels = mine?.maxDuels ?? demoPlayer.maxDuels;
  const hasObligation = yourTurns.length > 0;

  return (
    <div className="space-y-3 pb-2">
      {hasObligation ? <ObligationHero turns={yourTurns} /> : <RankedClimbHero />}

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      <MoreGamesPanel
        collapsedByDefault={hasObligation}
        showRanked={hasObligation}
        freeSlots={freeSlots}
        waiting={waitingTurns}
        activeDuels={activeDuels}
        maxDuels={maxDuels}
      />
    </div>
  );
}
