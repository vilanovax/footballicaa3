"use client";

/**
 * FINAL play hub (Ship) — matchday lobby, not a mode grid app.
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

type FeaturedMode = {
  href: string;
  title: string;
  blurb: string;
  tone: string;
  glyph: string;
};

const FEATURED_MODES: FeaturedMode[] = [
  { href: "/prototype/arena?mode=career", title: "مسیر", blurb: "باشگاهی", tone: "play-gate-xp", glyph: "CR" },
  { href: "/prototype/arena?mode=higher", title: "بیشتر/کمتر", blurb: "آمار", tone: "play-gate-fan", glyph: "H/L" },
  { href: "/prototype/arena?mode=missing", title: "ترکیب", blurb: "ناقص", tone: "play-gate-money", glyph: "XI" },
  { href: "/prototype/arena?mode=kit", title: "کیت", blurb: "پیراهن", tone: "play-gate-coin", glyph: "KIT" },
  { href: "/prototype/arena?mode=logo", title: "لوگو", blurb: "نشان", tone: "play-gate-rating", glyph: "LG" },
  { href: "/prototype/arena?mode=silhouette", title: "سایه", blurb: "بازیکن", tone: "play-gate-fan", glyph: "SIL" },
  { href: "/prototype/arena?mode=stadium", title: "استادیوم", blurb: "نمای هوایی", tone: "play-gate-primary", glyph: "STD" },
  { href: "/prototype/arena?mode=speed", title: "سرعت", blurb: "۶۰ ثانیه", tone: "play-gate-danger", glyph: "60" },
  { href: "/prototype/arena?mode=survival", title: "بقا", blurb: "۳ جان", tone: "play-gate-fan", glyph: "3L" },
];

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
    <section className="play-stage animate-fade-pop" aria-labelledby="play2-hook">
      <div className="play-stage-lights" aria-hidden />
      <div className="relative z-10 mb-3 flex items-end justify-between gap-2 px-0.5">
        <div>
          <p className="text-[10px] font-black tracking-wide text-danger">زنده روی زمین</p>
          <h1 id="play2-hook" className="mt-0.5 flex items-center gap-2 font-[family-name:var(--font-display)] text-2xl font-black text-text">
            نوبت تو
            <span className="play-live-pill">{turns.length.toLocaleString("fa-IR")}</span>
          </h1>
          <p className="mt-1 text-[11px] font-bold text-secondary">فقط این دوئل · بعد بقیه</p>
        </div>
        {urgent ? (
          <span className="rounded-xl border border-danger/50 bg-danger/20 px-2.5 py-1.5 text-[10px] font-black text-danger shadow-[0_0_16px_rgba(237,139,145,0.25)]">
            فوری
          </span>
        ) : null}
      </div>

      <div className="hero-matchday-card play-match-spotlight relative overflow-hidden p-4">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-[radial-gradient(ellipse_at_50%_0%,rgba(105,221,160,0.28),transparent_70%)]" />
        <div className="pointer-events-none absolute -left-12 top-8 h-40 w-40 rounded-full bg-danger/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 bottom-0 h-32 w-32 rounded-full bg-primary/15 blur-3xl" />

        <div className="relative z-10 mb-4 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/50 bg-bg/40 px-2 py-1 text-[11px] font-black text-text">
            <SwordsIcon className="h-3.5 w-3.5 text-danger" />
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

        <div className="play-vs-board relative z-10 mb-4">
          <div className="flex-1 text-center">
            <div className="play-avatar play-avatar-you mx-auto">
              {demoPlayer.displayName.charAt(0)}
            </div>
            <div className="mt-1.5 text-[11px] font-black text-text">تو</div>
          </div>
          <div className="play-vs-badge" aria-hidden>
            VS
          </div>
          <div className="flex-1 text-center">
            <div
              className={`play-avatar mx-auto ${
                ranked ? "play-avatar-ranked" : "play-avatar-friendly"
              }`}
            >
              {initial}
            </div>
            <div className="mx-auto mt-1.5 max-w-[88px] truncate text-[11px] font-bold text-secondary">
              {primary.opponentName}
            </div>
          </div>
        </div>

        <p className="relative z-10 mb-3 text-center text-[11px] font-bold text-secondary">
          ادامه تلاش · امتیاز تا پایان مخفی
        </p>

        <Link
          href={arenaHref(primary)}
          className="game-btn-emerald play-cta-pulse relative z-10 inline-flex min-h-[52px] w-full items-center justify-center gap-2 text-base"
        >
          <PlayIcon />
          ادامه · الان
        </Link>
      </div>

      {rest.length > 0 ? (
        <ul className="mt-2.5 space-y-1.5" aria-label="نوبت‌های بعدی">
          {rest.map((d) => {
            const isRanked = d.kind === "RANKED_DUEL";
            return (
              <li key={d.matchId}>
                <Link
                  href={arenaHref(d)}
                  className="play-queue-row flex items-center gap-2.5 px-3 py-2.5 transition active:scale-[0.99]"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 bg-elevated text-xs font-black ${
                      isRanked ? "border-rating/55 text-rating" : "border-coin/55 text-coin"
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
                  <span className="shrink-0 rounded-lg bg-primary/15 px-2 py-1 text-[11px] font-extrabold text-primary">
                    ادامه
                  </span>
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
      className="play-stage animate-fade-pop"
      aria-labelledby="play2-hook"
    >
      <div className="play-stage-lights play-stage-lights-ranked" aria-hidden />
      <div className="hero-matchday-card play-match-spotlight relative overflow-hidden border-rating/40 p-4">
        <div className="pointer-events-none absolute -left-10 -top-8 h-40 w-40 rounded-full bg-rating/25 blur-3xl" />
        <div className="pointer-events-none absolute -right-8 bottom-0 h-32 w-32 rounded-full bg-primary/12 blur-3xl" />

        <div className="relative z-10 mb-4 flex items-center gap-3">
          <div className="play-trophy-orb">
            <TrophyIcon className="h-8 w-8" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-rating">شب مسابقه · صعود</p>
            <h1
              id="play2-hook"
              className="font-[family-name:var(--font-display)] text-2xl font-black leading-tight text-text"
            >
              دوئل رنکد
            </h1>
            <p className="mt-1 text-xs font-bold text-secondary">
              کلاسیک · بدون بات · Elo{" "}
              <strong className="tabular-nums text-rating">
                {demoPlayer.rating.toLocaleString("fa-IR")}
              </strong>
            </p>
          </div>
          <div className="shrink-0 rounded-2xl border border-rating/40 bg-rating/10 px-2.5 py-2 text-center">
            <div className="text-[9px] font-bold text-rating/80">لیگ</div>
            <div className="text-[11px] font-black text-rating">{demoPlayer.league}</div>
          </div>
        </div>

        <Link
          href="/prototype/arena?mode=ranked"
          className="game-btn-emerald play-cta-pulse relative z-10 inline-flex min-h-[52px] w-full items-center justify-center gap-2 text-base"
        >
          <PlayIcon />
          سوت شروع · صعود
        </Link>
      </div>
    </section>
  );
}

function KickoffLanes({
  showRanked,
  freeSlots,
}: {
  showRanked: boolean;
  freeSlots: number;
}) {
  const rankedDisabled = freeSlots <= 0;

  return (
    <section aria-label="مسیر اصلی" className="space-y-2">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-[family-name:var(--font-display)] text-sm font-black text-text">
          ورودی زمین
        </h2>
        <p className="text-[10px] font-bold text-secondary">یک لمس · برو بازی</p>
      </div>

      <div className="space-y-2">
        {showRanked ? (
          rankedDisabled ? (
            <div className="play-lane play-lane-muted opacity-55">
              <div className="play-lane-orb text-secondary">
                <TrophyIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-secondary">رنکد</div>
                <div className="text-[11px] font-bold text-fan">ظرفیت دوئل پر است</div>
              </div>
            </div>
          ) : (
            <Link href="/prototype/arena?mode=ranked" className="play-lane play-lane-ranked">
              <div className="play-lane-orb text-rating">
                <TrophyIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-text">رنکد</div>
                <div className="text-[11px] font-bold tabular-nums text-secondary">
                  Elo {demoPlayer.rating.toLocaleString("fa-IR")} · تأثیر روی رتبه
                </div>
              </div>
              <span className="play-lane-go">برو</span>
            </Link>
          )
        ) : null}

        <Link href="/prototype/solo" className="play-lane play-lane-solo">
          <div className="play-lane-orb text-primary">
            <ClassicEmblem className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">سولو کلاسیک</div>
            <div className="text-[11px] font-bold text-secondary">فیلتر دسته · رکورد شخصی</div>
          </div>
          <span className="play-lane-go">برو</span>
        </Link>

        <Link
          href="/prototype/arena?mode=friendly"
          className={`play-lane play-lane-friendly ${
            freeSlots <= 0 ? "pointer-events-none opacity-45" : ""
          }`}
        >
          <div className="play-lane-orb text-coin">
            <HandshakeIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">دوستانه</div>
            <div className="text-[11px] font-bold text-secondary">
              {freeSlots <= 0 ? "ظرفیت پر" : "بدون Elo · با دوست یا بات"}
            </div>
          </div>
          {freeSlots > 0 ? <span className="play-lane-go">برو</span> : null}
        </Link>
      </div>
    </section>
  );
}

function FeaturedCarousel() {
  return (
    <section aria-label="مودهای ویژه" className="space-y-2">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-[family-name:var(--font-display)] text-sm font-black text-text">
          زمین‌های ویژه
        </h2>
        <p className="text-[10px] font-bold text-secondary">بکش و انتخاب کن</p>
      </div>
      <div className="play-carousel -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
        {FEATURED_MODES.map((m) => (
          <Link key={m.href} href={m.href} className={`play-gate ${m.tone}`}>
            <span className="play-gate-glyph" aria-hidden>
              {m.glyph}
            </span>
            <span className="mt-2 text-[12px] font-black text-text">{m.title}</span>
            <span className="text-[10px] font-bold text-secondary">{m.blurb}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function WaitingStrip({ waiting }: { waiting: DuelItem[] }) {
  if (waiting.length === 0) return null;
  return (
    <section aria-label="منتظر حریف" className="space-y-2">
      <h2 className="px-0.5 text-[11px] font-black text-secondary">
        منتظر جواب · {waiting.length.toLocaleString("fa-IR")}
      </h2>
      <ul className="space-y-1.5">
        {waiting.map((d) => (
          <li key={d.matchId}>
            <Link href={waitingHref(d)} className="play-waiting-row">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-border/60 bg-bg/40 text-[11px] font-black text-secondary">
                {opponentInitial(d.opponentName)}
              </span>
              <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-secondary">
                {d.opponentName}
              </span>
              <span className="shrink-0 text-[10px] font-bold text-secondary/80">
                {d.timeLeftLabel}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LobbyFooter({
  activeDuels,
  maxDuels,
  freeSlots,
}: {
  activeDuels: number;
  maxDuels: number;
  freeSlots: number;
}) {
  const [showLocked, setShowLocked] = useState(false);

  return (
    <section className="play-footer space-y-2" aria-label="بیشتر">
      <div className="play-capacity">
        <span className="text-[11px] font-black text-text">ظرفیت دوئل</span>
        <span className="tabular-nums text-[11px] font-bold text-secondary">
          {activeDuels.toLocaleString("fa-IR")}/{maxDuels.toLocaleString("fa-IR")}
          {freeSlots > 0 ? (
            <span className="text-primary">
              {" "}
              · {freeSlots.toLocaleString("fa-IR")} جا آزاد
            </span>
          ) : (
            <span className="text-fan"> · پر</span>
          )}
        </span>
      </div>

      <Link href="/prototype/waiting" className="play-invite-row">
        <div>
          <div className="text-[12px] font-black text-text">پیوستن با کد دعوت</div>
          <div className="text-[10px] font-bold text-secondary">دوستانه از لینک یا کد</div>
        </div>
        <span className="rounded-xl bg-primary/15 px-2.5 py-1.5 text-[11px] font-black text-primary">
          ورود
        </span>
      </Link>

      <button
        type="button"
        onClick={() => setShowLocked((v) => !v)}
        className="play-locked-toggle"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-black text-secondary">
          مودهای بعدی
          <FutureBadge />
        </span>
        <span className="text-[10px] font-bold text-secondary">
          {showLocked ? "بستن" : `${laterModes.length.toLocaleString("fa-IR")} قفل`}
        </span>
      </button>

      {showLocked ? (
        <div className="grid grid-cols-2 gap-2">
          {laterModes.map((mode) => (
            <div key={mode.id} className="play-locked-tile">
              <div className="text-[11px] font-black text-secondary">{mode.title}</div>
              <div className="text-[10px] font-bold text-secondary/80">{mode.subtitle}</div>
            </div>
          ))}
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
    <div className="play-lobby space-y-4 pb-3">
      {hasObligation ? <ObligationHero turns={yourTurns} /> : <RankedClimbHero />}

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      <KickoffLanes showRanked={hasObligation} freeSlots={freeSlots} />
      <FeaturedCarousel />
      <WaitingStrip waiting={waitingTurns} />
      <LobbyFooter activeDuels={activeDuels} maxDuels={maxDuels} freeSlots={freeSlots} />
    </div>
  );
}
