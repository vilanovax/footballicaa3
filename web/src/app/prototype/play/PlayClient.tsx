"use client";

/**
 * FINAL play hub (Ship) — matchday lobby.
 * One CTA fold: your-turn OR ranked climb. No mode-grid duplication.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FutureBadge } from "@/components/prototype/ui";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { demoPlayer, laterModes } from "@/lib/prototype-data";
import type { PlayBootstrap } from "@/lib/player-bootstrap";

type DuelItem = {
  matchId: string;
  kind: string;
  status: string;
  yourTurn: boolean;
  waiting: boolean;
  opponentName: string;
  opponentAvatarKey?: string | null;
  hoursLeft: number;
  timeLeftLabel: string;
  ruleVersion?: string;
};

type MinePayload = {
  ok?: boolean;
  error?: string;
  activeDuels: number;
  maxDuels: number;
  freeSlots: number;
  items: DuelItem[];
};

type ModeIconId =
  | "path"
  | "scale"
  | "xi"
  | "kit"
  | "logo"
  | "shadow"
  | "stadium"
  | "bolt"
  | "heart";

type SpecialMode = {
  href: string;
  title: string;
  blurb: string;
  tone: string;
  icon: ModeIconId;
};

/** Spotlight: juice modes first. Rest behind «همه مودها». */
const SPOTLIGHT_MODES: SpecialMode[] = [
  {
    href: "/prototype/arena?mode=speed",
    title: "سرعت",
    blurb: "۶۰ ثانیه · هرچه بیشتر",
    tone: "play-spot-danger",
    icon: "bolt",
  },
  {
    href: "/prototype/arena?mode=streak",
    title: "استریک",
    blurb: "یک اشتباه = پایان",
    tone: "play-spot-danger",
    icon: "bolt",
  },
  {
    href: "/prototype/arena?mode=penalty",
    title: "پنالتی",
    blurb: "۵ ضربه · ۸ ثانیه",
    tone: "play-spot-fan",
    icon: "scale",
  },
];

const MORE_MODES: SpecialMode[] = [
  { href: "/prototype/arena?mode=practice", title: "تمرین", blurb: "بدون جایزه", tone: "play-gate-primary", icon: "path" },
  { href: "/prototype/arena?mode=survival", title: "بقا", blurb: "۳ جان", tone: "play-gate-fan", icon: "heart" },
  { href: "/prototype/arena?mode=marathon", title: "ماراتن", blurb: "تا ۹۰ سؤال", tone: "play-gate-rating", icon: "path" },
  { href: "/prototype/arena?mode=missing", title: "ترکیب ناقص", blurb: "جای خالی", tone: "play-gate-money", icon: "xi" },
  { href: "/prototype/arena?mode=career", title: "مسیر باشگاهی", blurb: "Career Path", tone: "play-gate-xp", icon: "path" },
  { href: "/prototype/arena?mode=higher", title: "بیشتر/کمتر", blurb: "آمار", tone: "play-gate-fan", icon: "scale" },
  { href: "/prototype/arena?mode=kit", title: "کیت", blurb: "پیراهن", tone: "play-gate-coin", icon: "kit" },
  { href: "/prototype/arena?mode=logo", title: "لوگو", blurb: "نشان", tone: "play-gate-rating", icon: "logo" },
  { href: "/prototype/arena?mode=silhouette", title: "سایه", blurb: "بازیکن", tone: "play-gate-fan", icon: "shadow" },
  { href: "/prototype/arena?mode=stadium", title: "استادیوم", blurb: "نمای هوایی", tone: "play-gate-primary", icon: "stadium" },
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

function ModeGlyph({ id, className = "h-5 w-5" }: { id: ModeIconId; className?: string }) {
  const common = { className, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.1, "aria-hidden": true as const };
  switch (id) {
    case "bolt":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M13 2L4 14h6l-1 8 10-14h-6l1-6z" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M12 21s-7-4.4-9.5-8.2C.6 9.6 2.2 6 5.5 6c1.8 0 3.1 1 3.9 2.1C10.2 7 11.5 6 13.3 6c3.3 0 4.9 3.6 3 6.8C19 16.6 12 21 12 21z" />
        </svg>
      );
    case "xi":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M8 9h.01M12 9h.01M16 9h.01M8 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01" strokeLinecap="round" />
          <circle cx="12" cy="13" r="1.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "path":
      return (
        <svg {...common}>
          <path d="M4 18c3-1 5-5 5-8s1-5 4-5 4 2 4 4-1 4-3 5" />
          <circle cx="18" cy="7" r="2" />
        </svg>
      );
    case "scale":
      return (
        <svg {...common}>
          <path d="M12 3v18M5 7h14" />
          <path d="M7 7l-3 6h6L7 7zM17 7l-3 6h6l-3-6z" />
        </svg>
      );
    case "kit":
      return (
        <svg {...common}>
          <path d="M8 5l-3 3v3l3-1v9h8V10l3 1V8l-3-3h-1.5L12 7l-2.5-2H8z" />
        </svg>
      );
    case "logo":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 6v6l4 2" />
        </svg>
      );
    case "shadow":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.2" />
          <path d="M6 19c1.5-3.5 3.5-5 6-5s4.5 1.5 6 5" />
        </svg>
      );
    case "stadium":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="12" rx="9" ry="5" />
          <path d="M3 12c2 3 5 5 9 5s7-2 9-5" />
          <path d="M12 7v10" />
        </svg>
      );
    default:
      return null;
  }
}

function isWaitingOpponent(name: string) {
  const trimmed = name.trim();
  return !trimmed || trimmed.includes("ناشناس") || trimmed.includes("انتظار");
}

function arenaHref(d: DuelItem) {
  if (d.ruleVersion?.startsWith("tactical")) {
    const ranked = d.kind === "RANKED_DUEL";
    return `/prototype/arena?mode=${ranked ? "tactical-ranked" : "tactical"}&matchId=${d.matchId}`;
  }
  if (d.ruleVersion?.startsWith("category-rival")) {
    return `/prototype/arena?mode=category-rival&matchId=${d.matchId}`;
  }
  const mode = d.kind === "RANKED_DUEL" ? "ranked" : "friendly";
  return `/prototype/arena?mode=${mode}&matchId=${d.matchId}`;
}

function waitingHref(d: DuelItem) {
  return `/prototype/waiting?matchId=${d.matchId}`;
}

function ObligationHero({ turns }: { turns: DuelItem[] }) {
  const [queueOpen, setQueueOpen] = useState(false);
  const { player: livePlayer } = useLivePlayer();
  const primary = turns[0]!;
  const rest = turns.slice(1);
  const ranked = primary.kind === "RANKED_DUEL";
  const tactical = primary.ruleVersion?.startsWith("tactical");
  const rival = primary.ruleVersion?.startsWith("category-rival");
  const urgent = primary.hoursLeft <= 6;
  const waitingOpp = isWaitingOpponent(primary.opponentName);

  return (
    <section className="play-stage animate-fade-pop" aria-labelledby="play2-hook">
      <div className="play-stage-lights" aria-hidden />
      <div className="relative z-10 mb-3 flex items-end justify-between gap-2 px-0.5">
        <div>
          <p className="text-[10px] font-black tracking-wide text-danger">زنده روی زمین</p>
          <h1
            id="play2-hook"
            className="mt-0.5 flex items-center gap-2 font-display text-2xl font-black text-text"
          >
            نوبت تو
            <span className="play-live-pill">{turns.length.toLocaleString("fa-IR")}</span>
          </h1>
          <p className="mt-1 text-[11px] font-bold text-secondary">اول این دوئل · بعد بقیه</p>
        </div>
        {urgent ? (
          <span className="rounded-xl border border-danger/50 bg-danger/20 px-2.5 py-1.5 text-[10px] font-black text-danger shadow-[0_0_16px_rgba(237,139,145,0.25)]">
            فوری
          </span>
        ) : null}
      </div>

      <div className="hero-matchday-card play-match-spotlight relative overflow-hidden p-4">
        <div className="play-pitch-wash" aria-hidden />
        <div className="pointer-events-none absolute -left-12 top-8 h-40 w-40 rounded-full bg-danger/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 bottom-0 h-32 w-32 rounded-full bg-primary/15 blur-3xl" />

        <div className="relative z-10 mb-4 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/50 bg-bg/40 px-2 py-1 text-[11px] font-black text-text">
            <SwordsIcon className="h-3.5 w-3.5 text-danger" />
            {tactical && ranked
              ? "تاکتیک رتبه‌ای"
              : tactical
                ? "تاکتیک"
                : rival
                  ? "دربی دسته"
                  : ranked
                    ? "رتبه‌ای"
                    : "دوستانه"}{" "}
            · {tactical || rival ? "دسته" : "کلاسیک"}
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

        <div className="play-vs-board play-vs-pitch relative z-10 mb-4">
          <div className="flex-1 text-center">
            <PlayerAvatar
              name={livePlayer?.displayName || demoPlayer.displayName}
              avatarKey={livePlayer?.avatarKey}
              size="md"
              className="play-avatar play-avatar-you mx-auto !rounded-full"
            />
            <div className="mt-1.5 text-[11px] font-black text-text">تو</div>
          </div>
          <div className="play-vs-badge" aria-hidden>
            VS
          </div>
          <div className="flex-1 text-center">
            {waitingOpp ? (
              <div className="play-avatar play-avatar-wait mx-auto">
                <span className="play-avatar-silhouette" aria-hidden />
              </div>
            ) : (
              <PlayerAvatar
                name={primary.opponentName}
                avatarKey={primary.opponentAvatarKey}
                size="md"
                className={`mx-auto !rounded-full ${
                  ranked
                    ? "!border-rating/60"
                    : "!border-coin/60"
                }`}
                ring={false}
              />
            )}
            <div className="mx-auto mt-1.5 max-w-24 truncate text-[11px] font-bold text-secondary">
              {waitingOpp ? "در صف حریف" : primary.opponentName}
            </div>
          </div>
        </div>

        <p className="relative z-10 mb-3 text-center text-[11px] font-bold text-secondary">
          ادامه تلاش · امتیاز تا پایان مخفی
        </p>

        <Link
          href={arenaHref(primary)}
          className="game-btn-emerald play-cta-pulse relative z-10 inline-flex min-h-13 w-full items-center justify-center gap-2 text-base"
        >
          <PlayIcon />
          ادامه · الان
        </Link>
      </div>

      {rest.length > 0 ? (
        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => setQueueOpen((v) => !v)}
            className="play-queue-toggle"
            aria-expanded={queueOpen}
          >
            <span className="text-[12px] font-black text-text">
              نوبت‌های باز · {rest.length.toLocaleString("fa-IR")}
            </span>
            <span className="text-[10px] font-bold text-primary">
              {queueOpen ? "بستن" : "مشاهده"}
            </span>
          </button>
          {queueOpen ? (
            <ul className="mt-1.5 space-y-1.5" aria-label="نوبت‌های بعدی">
              {rest.map((d) => {
                const isRanked = d.kind === "RANKED_DUEL";
                const isTactic = d.ruleVersion?.startsWith("tactical");
                const isRival = d.ruleVersion?.startsWith("category-rival");
                return (
                  <li key={d.matchId}>
                    <Link
                      href={arenaHref(d)}
                      className="play-queue-row flex items-center gap-2.5 px-3 py-2.5 transition active:scale-[0.99]"
                    >
                      <PlayerAvatar
                        name={d.opponentName}
                        avatarKey={d.opponentAvatarKey}
                        size="md"
                        className={`shrink-0 !rounded-full ${
                          isRanked ? "!border-rating/55" : "!border-coin/55"
                        }`}
                        ring={false}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-black text-text">
                          {isTactic && isRanked
                            ? "تاکتیک رتبه"
                            : isTactic
                              ? "تاکتیک"
                              : isRival
                                ? "دربی"
                                : isRanked
                                  ? "رتبه"
                                  : "دوستانه"}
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
        </div>
      ) : null}
    </section>
  );
}

function RankedClimbHero() {
  return (
    <section className="play-stage animate-fade-pop" aria-labelledby="play2-hook">
      <div className="play-stage-lights play-stage-lights-ranked" aria-hidden />
      <div className="hero-matchday-card play-match-spotlight relative overflow-hidden border-rating/40 p-4">
        <div className="play-pitch-wash play-pitch-wash-ranked" aria-hidden />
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
              className="font-display text-2xl font-black leading-tight text-text"
            >
              دوئل رنکد
            </h1>
            <p className="mt-1 text-xs font-bold text-secondary">
              کلاسیک · تأثیر روی Elo{" "}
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
          className="game-btn-emerald play-cta-pulse relative z-10 inline-flex min-h-13 w-full items-center justify-center gap-2 text-base"
        >
          <PlayIcon />
          سوت شروع · صعود
        </Link>
      </div>
    </section>
  );
}

/** New-match paths only — never duplicates the hero CTA. */
function KickoffLanes({
  hasObligation,
  freeSlots,
}: {
  hasObligation: boolean;
  freeSlots: number;
}) {
  return (
    <section aria-label="بازی جدید" className="space-y-2">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-display text-sm font-black text-text">
          بازی جدید
        </h2>
        <p className="text-[10px] font-bold text-secondary">سولو یا دوستانه</p>
      </div>

      <div className="space-y-2">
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
          href="/prototype/arena?mode=tactical"
          className={`play-lane play-lane-friendly ${
            freeSlots <= 0 ? "pointer-events-none opacity-45" : ""
          }`}
        >
          <div className="play-lane-orb text-primary">
            <HandshakeIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">تاکتیک</div>
            <div className="text-[11px] font-bold text-secondary">
              {freeSlots <= 0 ? "ظرفیت پر" : "انتخاب دسته · گل به‌ازای هر راند"}
            </div>
          </div>
          {freeSlots > 0 ? <span className="play-lane-go">برو</span> : null}
        </Link>

        <Link
          href="/prototype/arena?mode=category-rival"
          className={`play-lane play-lane-friendly ${
            freeSlots <= 0 ? "pointer-events-none opacity-45" : ""
          }`}
        >
          <div className="play-lane-orb text-coin">
            <HandshakeIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">دربی دسته</div>
            <div className="text-[11px] font-bold text-secondary">
              {freeSlots <= 0 ? "ظرفیت پر" : "یک دسته · ۱۰ سؤال مشترک"}
            </div>
          </div>
          {freeSlots > 0 ? <span className="play-lane-go">برو</span> : null}
        </Link>

        <Link href="/prototype/weekly-cup" className="play-lane play-lane-solo">
          <div className="play-lane-orb text-coin">
            <ClassicEmblem className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">کاپ هفتگی</div>
            <div className="text-[11px] font-bold text-secondary">دسته هفته · جدول ۷روزه</div>
          </div>
          <span className="play-lane-go">برو</span>
        </Link>

        <Link
          href="/prototype/arena?mode=tactical-ranked"
          className={`play-lane play-lane-friendly ${
            freeSlots <= 0 ? "pointer-events-none opacity-45" : ""
          }`}
        >
          <div className="play-lane-orb text-rating">
            <HandshakeIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">تاکتیک رتبه‌ای</div>
            <div className="text-[11px] font-bold text-secondary">
              {freeSlots <= 0
                ? "ظرفیت پر"
                : "صف رنکد · Elo با انسان · حریف جایگزین اگر خالی"}
            </div>
          </div>
          {freeSlots > 0 ? <span className="play-lane-go">برو</span> : null}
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
            <div className="text-sm font-black text-text">دوستانه سریع</div>
            <div className="text-[11px] font-bold text-secondary">
              {freeSlots <= 0 ? "ظرفیت پر" : "صف عمومی · جستجوی سریع"}
            </div>
          </div>
          {freeSlots > 0 ? <span className="play-lane-go">برو</span> : null}
        </Link>

        <Link
          href="/prototype/arena?mode=friendly&private=1"
          className={`play-lane play-lane-friendly ${
            freeSlots <= 0 ? "pointer-events-none opacity-45" : ""
          }`}
        >
          <div className="play-lane-orb text-primary">
            <HandshakeIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">دعوت دوست</div>
            <div className="text-[11px] font-bold text-secondary">
              {freeSlots <= 0 ? "ظرفیت پر" : "کد ۶رقمی · فقط دعوت"}
            </div>
          </div>
          {freeSlots > 0 ? <span className="play-lane-go">برو</span> : null}
        </Link>
      </div>

      {hasObligation && freeSlots > 0 ? (
        <Link href="/prototype/arena?mode=ranked" className="play-ranked-chip">
          <TrophyIcon className="h-3.5 w-3.5 text-rating" />
          <span>رنکد جدید</span>
          <span className="tabular-nums text-secondary">
            Elo {demoPlayer.rating.toLocaleString("fa-IR")}
          </span>
        </Link>
      ) : null}
    </section>
  );
}

function SpotlightModes() {
  const [showAll, setShowAll] = useState(false);

  return (
    <section aria-label="زمین‌های ویژه" className="space-y-2.5">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-display text-sm font-black text-text">
          زمین‌های ویژه
        </h2>
        <p className="text-[10px] font-bold text-secondary">Vision · ویژه</p>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {SPOTLIGHT_MODES.map((m, i) => (
          <Link
            key={m.href}
            href={m.href}
            className={`play-spotlight ${m.tone} ${i === 0 ? "play-spotlight-lead" : ""}`}
          >
            <span className="play-spotlight-orb" aria-hidden>
              <ModeGlyph id={m.icon} className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-black text-text">{m.title}</span>
              <span className="block text-[11px] font-bold text-secondary">{m.blurb}</span>
            </span>
            <span className="play-lane-go">برو</span>
          </Link>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setShowAll((v) => !v)}
        className="play-more-modes"
        aria-expanded={showAll}
      >
        <span className="text-[12px] font-black text-text">
          {showAll ? "بستن مودها" : "همه مودها"}
        </span>
        <span className="text-[10px] font-bold text-secondary">
          {MORE_MODES.length.toLocaleString("fa-IR")} حالت
        </span>
      </button>

      {showAll ? (
        <div className="play-carousel -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
          {MORE_MODES.map((m) => (
            <Link key={m.href} href={m.href} className={`play-gate ${m.tone}`}>
              <span className="play-gate-glyph" aria-hidden>
                <ModeGlyph id={m.icon} className="h-4 w-4" />
              </span>
              <span className="mt-2 text-[12px] font-black text-text">{m.title}</span>
              <span className="text-[10px] font-bold text-secondary">{m.blurb}</span>
            </Link>
          ))}
        </div>
      ) : null}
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
              <PlayerAvatar
                name={d.opponentName}
                avatarKey={d.opponentAvatarKey}
                size="sm"
                className="shrink-0 !rounded-full"
                ring={false}
              />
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
      <div className="play-social-bar">
        <div className="min-w-0">
          <div className="text-[12px] font-black text-text">دعوت و ظرفیت</div>
          <div className="mt-0.5 tabular-nums text-[10px] font-bold text-secondary">
            {activeDuels.toLocaleString("fa-IR")}/{maxDuels.toLocaleString("fa-IR")} دوئل
            {freeSlots > 0 ? (
              <span className="text-primary">
                {" "}
                · {freeSlots.toLocaleString("fa-IR")} جا آزاد
              </span>
            ) : (
              <span className="text-fan"> · پر</span>
            )}
          </div>
        </div>
        <Link
          href="/prototype/waiting"
          className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-primary/15 px-3 text-[11px] font-black text-primary transition active:scale-[0.98]"
        >
          کد دعوت
        </Link>
      </div>

      {laterModes.length > 0 ? (
        <>
          <button
            type="button"
            onClick={() => setShowLocked((v) => !v)}
            className="play-soon-link"
          >
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-secondary/90">
              به‌زودی
              <FutureBadge />
            </span>
            <span className="text-[10px] font-bold text-secondary/70">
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
        </>
      ) : null}
    </section>
  );
}

function LobbySkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="play-skel h-48 rounded-[1.35rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-28 rounded-[1.15rem]" />
    </div>
  );
}

export default function PlayClient({ initial }: { initial: PlayBootstrap }) {
  const router = useRouter();
  const seeded =
    initial.authed && initial.mine
      ? ({
          ok: true,
          activeDuels: initial.mine.activeDuels,
          maxDuels: initial.mine.maxDuels,
          freeSlots: initial.mine.freeSlots,
          items: initial.mine.items,
        } satisfies MinePayload)
      : null;
  const [mine, setMine] = useState<MinePayload | null>(seeded);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!seeded);

  useEffect(() => {
    if (!initial.authed) {
      router.replace("/prototype/login?next=/prototype/play");
    }
  }, [initial.authed, router]);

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
        setLoading(false);
        return;
      }
      setError("");
      setMine(data);
      setLoading(false);
    } catch {
      setError("اتصال برقرار نشد");
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    // SSR already painted — soft refresh later; otherwise fetch immediately.
    const delay = seeded ? 12_000 : 0;
    const id = window.setTimeout(() => {
      void refresh();
    }, delay);
    return () => window.clearTimeout(id);
  }, [refresh, seeded]);

  const yourTurns = (mine?.items ?? [])
    .filter((d) => d.yourTurn)
    .slice()
    .sort((a, b) => a.hoursLeft - b.hoursLeft);
  const waitingTurns = (mine?.items ?? []).filter((d) => d.waiting);
  const freeSlots = mine?.freeSlots ?? Math.max(0, demoPlayer.maxDuels - demoPlayer.activeDuels);
  const activeDuels = mine?.activeDuels ?? demoPlayer.activeDuels;
  const maxDuels = mine?.maxDuels ?? demoPlayer.maxDuels;
  const hasObligation = yourTurns.length > 0;

  if (loading && !mine) {
    return (
      <div className="play-lobby space-y-4 pb-3">
        <LobbySkeleton />
      </div>
    );
  }

  return (
    <div className="play-lobby space-y-4 pb-3">
      {hasObligation ? <ObligationHero turns={yourTurns} /> : <RankedClimbHero />}

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      <KickoffLanes hasObligation={hasObligation} freeSlots={freeSlots} />
      <SpotlightModes />
      <WaitingStrip waiting={waitingTurns} />
      <LobbyFooter activeDuels={activeDuels} maxDuels={maxDuels} freeSlots={freeSlots} />
    </div>
  );
}
