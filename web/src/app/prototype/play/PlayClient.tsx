"use client";

/**
 * Play hub — matchday lobby.
 * Fold: your-turn OR ranked climb → cup strip → 3 one-tap lanes →
 * collapsed challenges → capacity. Extras stay as text links.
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
    blurb: "۶۰ث · هرچه بیشتر",
    tone: "play-spot-danger",
    icon: "bolt",
  },
  {
    href: "/prototype/arena?mode=streak",
    title: "استریک",
    blurb: "یک غلط = تمام",
    tone: "play-spot-money",
    icon: "heart",
  },
  {
    href: "/prototype/arena?mode=penalty",
    title: "پنالتی",
    blurb: "۵ ضربه · ۸۰ث",
    tone: "play-spot-fan",
    icon: "scale",
  },
];

const MORE_MODES: SpecialMode[] = [
  { href: "/prototype/arena?mode=higher", title: "بیشتر/کمتر", blurb: "سولو · یک غلط = تمام", tone: "play-gate-fan", icon: "scale" },
  { href: "/prototype/arena?mode=higher-duel", title: "بیشتر · حریف", blurb: "زنجیره مشترک", tone: "play-gate-money", icon: "scale" },
  { href: "/prototype/mystery?duel=1", title: "من کی‌ام؟ · حریف", blurb: "۵ معما · صندلی مستقل", tone: "play-gate-primary", icon: "shadow" },
  { href: "/prototype/mystery?ranked=1", title: "من کی‌ام؟ · رنکد", blurb: "Elo · بدون بات مگر فعال", tone: "play-gate-rating", icon: "shadow" },
  { href: "/prototype/arena?mode=practice", title: "تمرین", blurb: "بدون جایزه", tone: "play-gate-primary", icon: "path" },
  { href: "/prototype/arena?mode=survival", title: "بقا", blurb: "۳ جان", tone: "play-gate-fan", icon: "heart" },
  { href: "/prototype/arena?mode=marathon", title: "ماراتن", blurb: "تا ۹۰ سؤال", tone: "play-gate-rating", icon: "path" },
  { href: "/prototype/arena?mode=missing", title: "ترکیب ناقص", blurb: "جای خالی", tone: "play-gate-money", icon: "xi" },
  { href: "/prototype/arena?mode=career", title: "مسیر باشگاهی", blurb: "Career Path", tone: "play-gate-xp", icon: "path" },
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
  if (d.ruleVersion?.startsWith("higher")) {
    return `/prototype/arena?mode=higher-duel&matchId=${d.matchId}`;
  }
  if (d.ruleVersion?.startsWith("mystery")) {
    return `/prototype/mystery?matchId=${d.matchId}`;
  }
  const mode = d.kind === "RANKED_DUEL" ? "ranked" : "friendly";
  return `/prototype/arena?mode=${mode}&matchId=${d.matchId}`;
}

function waitingHref(d: DuelItem) {
  return `/prototype/waiting?matchId=${d.matchId}`;
}

function duelModeLabel(d: DuelItem) {
  const ranked = d.kind === "RANKED_DUEL";
  const tactical = d.ruleVersion?.startsWith("tactical");
  const rival = d.ruleVersion?.startsWith("category-rival");
  const higher = d.ruleVersion?.startsWith("higher");
  const mystery = d.ruleVersion?.startsWith("mystery");
  if (tactical && ranked) return "تاکتیک رتبه‌ای";
  if (tactical) return "تاکتیک";
  if (rival) return "دربی دسته";
  if (higher) return "بیشتر/کمتر";
  if (mystery) return "من کی هستم؟";
  if (ranked) return "رتبه‌ای";
  return "کلاسیک";
}

type InviteRule = "classic" | "tactical" | "category-rival" | "higher-duel" | "mystery-duel";

const INVITE_RULES: { id: InviteRule; title: string; blurb: string; href: string }[] = [
  {
    id: "classic",
    title: "کلاسیک",
    blurb: "۱۰ سؤال مشترک",
    href: "/prototype/arena?mode=friendly&private=1",
  },
  {
    id: "tactical",
    title: "تاکتیک",
    blurb: "دسته · گل هر راند",
    href: "/prototype/arena?mode=tactical&private=1",
  },
  {
    id: "category-rival",
    title: "دربی",
    blurb: "یک دسته قفل",
    href: "/prototype/arena?mode=category-rival&private=1",
  },
  {
    id: "higher-duel",
    title: "بیشتر/کمتر",
    blurb: "زنجیره مشترک",
    href: "/prototype/arena?mode=higher-duel&private=1",
  },
  {
    id: "mystery-duel",
    title: "من کی هستم؟",
    blurb: "۵ معما · صندلی مستقل",
    href: "/prototype/mystery?duel=1&private=1",
  },
];

function ObligationHero({ turns }: { turns: DuelItem[] }) {
  const { player: livePlayer } = useLivePlayer();
  const primary = turns[0]!;
  const ranked = primary.kind === "RANKED_DUEL";
  const tactical = primary.ruleVersion?.startsWith("tactical");
  const rival = primary.ruleVersion?.startsWith("category-rival");
  const higher = primary.ruleVersion?.startsWith("higher");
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
                  : higher
                    ? "بیشتر/کمتر"
                    : ranked
                      ? "رتبه‌ای"
                      : "دوستانه"}{" "}
            · {tactical || rival ? "دسته" : higher ? "زنجیره" : "کلاسیک"}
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
            در برابر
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
    </section>
  );
}

/** All open matches: your-turn leftovers + waiting — always visible, not collapsed. */
function ActiveMatchesInbox({
  yourTurns,
  waiting,
}: {
  yourTurns: DuelItem[];
  waiting: DuelItem[];
}) {
  const extras = yourTurns.slice(1);
  // When no your-turn hero, list waiting; when hero shows primary, list extras + waiting.
  const list: { d: DuelItem; status: "turn" | "wait" }[] =
    yourTurns.length === 0
      ? waiting.map((d) => ({ d, status: "wait" as const }))
      : [
          ...extras.map((d) => ({ d, status: "turn" as const })),
          ...waiting.map((d) => ({ d, status: "wait" as const })),
        ];

  if (list.length === 0) return null;

  return (
    <section aria-label="بازی‌های فعال" className="play-inbox space-y-2">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-display text-sm font-black text-text">بازی‌های باز</h2>
        <p className="text-[10px] font-bold text-secondary">
          {list.length.toLocaleString("fa-IR")} فعال
        </p>
      </div>
      <ul className="space-y-1.5">
        {list.map(({ d, status }) => {
          const ranked = d.kind === "RANKED_DUEL";
          const href = status === "turn" ? arenaHref(d) : waitingHref(d);
          return (
            <li key={`${status}-${d.matchId}`}>
              <Link
                href={href}
                className={`play-inbox-row ${status === "turn" ? "is-turn" : "is-wait"}`}
              >
                <PlayerAvatar
                  name={d.opponentName}
                  avatarKey={d.opponentAvatarKey}
                  size="sm"
                  className={`shrink-0 !rounded-full ${
                    ranked ? "!border-rating/55" : "!border-coin/55"
                  }`}
                  ring={false}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-black ${
                        status === "turn"
                          ? "bg-danger/20 text-danger"
                          : "bg-rating/15 text-rating"
                      }`}
                    >
                      {status === "turn" ? "نوبت تو" : "منتظر"}
                    </span>
                    <span className="truncate text-[12px] font-black text-text">
                      {duelModeLabel(d)}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[10px] font-bold text-secondary">
                    {isWaitingOpponent(d.opponentName) ? "در صف حریف" : d.opponentName}
                    <span className="mx-1 text-border">·</span>
                    {d.timeLeftLabel}
                  </div>
                </div>
                <span className="play-inbox-cta">
                  {status === "turn" ? "ادامه" : "وضعیت"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RankedClimbHero() {
  const { player: livePlayer } = useLivePlayer();
  const rating = livePlayer?.ratingClassic ?? demoPlayer.rating;
  const league = livePlayer?.leagueFa ?? livePlayer?.league ?? "—";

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
              کلاسیک · تأثیر روی رتبه{" "}
              <strong className="tabular-nums text-rating">
                {rating.toLocaleString("fa-IR")}
              </strong>
            </p>
          </div>
          <div className="shrink-0 rounded-2xl border border-rating/40 bg-rating/10 px-2.5 py-2 text-center">
            <div className="text-[9px] font-bold text-rating/80">لیگ</div>
            <div className="text-[11px] font-black text-rating">{league}</div>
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

/** Core paths: one tap each. Cup is an event strip; invite locks host-picked rule. */
function KickoffLanes({
  freeSlots,
  higherLowerEnabled,
  mysteryPlayerDuelEnabled,
}: {
  freeSlots: number;
  higherLowerEnabled: boolean;
  mysteryPlayerDuelEnabled: boolean;
}) {
  const duelLocked = freeSlots <= 0;
  const [inviteOpen, setInviteOpen] = useState(false);
  const inviteRules = INVITE_RULES.filter((r) => {
    if (r.id === "higher-duel" && !higherLowerEnabled) return false;
    if (r.id === "mystery-duel" && !mysteryPlayerDuelEnabled) return false;
    return true;
  });

  return (
    <section aria-label="بازی جدید" className="space-y-2.5">
      <Link href="/prototype/weekly-cup" className="play-cup-strip">
        <span className="play-cup-strip-badge inline-flex items-center gap-1">
          <TrophyIcon className="h-3.5 w-3.5" />
          هفته
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-black text-text">کاپ هفته</span>
          <span className="block text-[10px] font-bold text-secondary">جدول دسته داغ · یک ورود</span>
        </span>
        <span className="text-[11px] font-black text-coin">ورود</span>
      </Link>

      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-display text-sm font-black text-text">مسیر اصلی</h2>
        <p className="text-[10px] font-bold text-secondary">
          {duelLocked ? "ظرفیت دوئل پر" : "یک ضربه تا شروع"}
        </p>
      </div>

      <div className="space-y-2">
        <Link href="/prototype/solo" className="play-lane play-lane-solo">
          <div className="play-lane-orb text-primary">
            <ClassicEmblem className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">سولو</div>
            <div className="text-[11px] font-bold text-secondary">بدون حریف · رکورد شخصی</div>
          </div>
          <span className="play-lane-go">برو</span>
        </Link>

        <Link
          href="/prototype/arena?mode=friendly"
          className={`play-lane play-lane-friendly ${duelLocked ? "pointer-events-none opacity-45" : ""}`}
        >
          <div className="play-lane-orb text-coin">
            <HandshakeIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">با حریف</div>
            <div className="text-[11px] font-bold text-secondary">
              {duelLocked ? "ظرفیت پر" : "۱۰ سؤال · صف عمومی"}
            </div>
          </div>
          {!duelLocked ? <span className="play-lane-go">برو</span> : null}
        </Link>

        <Link
          href="/prototype/arena?mode=tactical"
          className={`play-lane play-lane-tactic ${duelLocked ? "pointer-events-none opacity-45" : ""}`}
        >
          <div className="play-lane-orb text-[#91b7ed]">
            <SwordsIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">تاکتیک</div>
            <div className="text-[11px] font-bold text-secondary">
              {duelLocked ? "ظرفیت پر" : "انتخاب دسته · گل هر راند"}
            </div>
          </div>
          {!duelLocked ? <span className="play-lane-go">برو</span> : null}
        </Link>
      </div>

      {!duelLocked ? (
        <div className="space-y-2">
          <div className="play-invite-panel">
            <button
              type="button"
              className="play-invite-toggle"
              aria-expanded={inviteOpen}
              onClick={() => setInviteOpen((v) => !v)}
            >
              <span>
                <span className="block text-[12px] font-black text-text">دعوت دوست</span>
                <span className="block text-[10px] font-bold text-secondary">
                  {inviteOpen ? "مود را قفل کن · مهمان فقط join" : "میزبان مود را انتخاب می‌کند"}
                </span>
              </span>
              <span className="text-[10px] font-black text-primary">
                {inviteOpen ? "بستن" : "انتخاب"}
              </span>
            </button>
            {inviteOpen ? (
              <div className="play-invite-grid" role="list">
                {inviteRules.map((rule) => (
                  <Link key={rule.id} href={rule.href} className="play-invite-chip" role="listitem">
                    <span className="text-[12px] font-black text-text">{rule.title}</span>
                    <span className="text-[10px] font-bold text-secondary">{rule.blurb}</span>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          <nav className="play-more-links" aria-label="حالت‌های بیشتر">
            <Link href="/prototype/arena?mode=category-rival">دربی دسته</Link>
            <span aria-hidden>·</span>
            <Link href="/prototype/arena?mode=tactical-ranked">تاکتیک رنکد</Link>
          </nav>
        </div>
      ) : null}
    </section>
  );
}

function SpotlightModes({
  higherLowerEnabled,
  mysteryPlayerDuelEnabled,
}: {
  higherLowerEnabled: boolean;
  mysteryPlayerDuelEnabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const moreModes = MORE_MODES.filter((m) => {
    if (!higherLowerEnabled && (m.href.includes("mode=higher") || m.href.includes("mode=higher-duel"))) {
      return false;
    }
    if (
      !mysteryPlayerDuelEnabled &&
      (m.href.includes("mystery?duel=1") || m.href.includes("mystery?ranked=1"))
    ) {
      return false;
    }
    return true;
  });

  return (
    <section aria-label="چالش‌های سریع" className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="play-more-modes"
        aria-expanded={open}
      >
        <span className="text-[12px] font-black text-text">
          {open ? "بستن چالش‌ها" : "چالش‌های سریع"}
        </span>
        <span className="text-[10px] font-bold text-secondary">
          {open ? "۳ حالت فشرده" : "سرعت · استریک · پنالتی"}
        </span>
      </button>

      {open ? (
        <>
          <div className="play-challenge-grid">
            {SPOTLIGHT_MODES.map((m) => (
              <Link key={m.href} href={m.href} className={`play-challenge-tile ${m.tone}`}>
                <span className="play-challenge-glyph" aria-hidden>
                  <ModeGlyph id={m.icon} className="h-5 w-5" />
                </span>
                <span className="mt-1.5 text-[12px] font-black text-text">{m.title}</span>
                <span className="text-[10px] font-bold leading-tight text-secondary">{m.blurb}</span>
              </Link>
            ))}
          </div>

          <details className="play-all-modes" open>
            <summary>
              <span>همه مودها</span>
              <span className="text-secondary">
                {moreModes.length.toLocaleString("fa-IR")} حالت
              </span>
            </summary>
            <div className="play-all-modes-grid mt-2">
              {moreModes.map((m) => (
                <Link key={m.href} href={m.href} className={`play-gate ${m.tone}`}>
                  <span className="play-gate-glyph" aria-hidden>
                    <ModeGlyph id={m.icon} className="h-4 w-4" />
                  </span>
                  <span className="mt-2 text-[12px] font-black text-text">{m.title}</span>
                  <span className="text-[10px] font-bold text-secondary">{m.blurb}</span>
                </Link>
              ))}
            </div>
          </details>
        </>
      ) : null}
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
  return (
    <section className="play-footer space-y-2" aria-label="ظرفیت">
      <div className="play-capacity-bar">
        <span className="text-[11px] font-black text-text">ظرفیت دوئل</span>
        <span className="tabular-nums text-[11px] font-bold text-secondary">
          {activeDuels.toLocaleString("fa-IR")}/{maxDuels.toLocaleString("fa-IR")}
          {freeSlots > 0 ? (
            <span className="text-primary">
              {" "}
              · {freeSlots.toLocaleString("fa-IR")} آزاد
            </span>
          ) : (
            <span className="text-fan"> · پر</span>
          )}
        </span>
      </div>

      {laterModes.length > 0 ? (
        <details className="play-all-modes">
          <summary>
            <span className="inline-flex items-center gap-1.5">
              به‌زودی
              <FutureBadge />
            </span>
            <span className="text-secondary">
              {laterModes.length.toLocaleString("fa-IR")} قفل
            </span>
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {laterModes.map((mode) => (
              <div key={mode.id} className="play-locked-tile">
                <div className="text-[11px] font-black text-secondary">{mode.title}</div>
                <div className="text-[10px] font-bold text-secondary/80">{mode.subtitle}</div>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}

function LobbySkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="play-skel h-48 rounded-[1.35rem]" />
      <div className="play-skel h-12 rounded-[1rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-11 rounded-[0.95rem]" />
      <div className="play-skel h-10 rounded-[0.9rem]" />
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
      {hasObligation ? (
        <ObligationHero turns={yourTurns} />
      ) : waitingTurns.length > 0 ? (
        <ActiveMatchesInbox yourTurns={[]} waiting={waitingTurns} />
      ) : (
        <RankedClimbHero />
      )}

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      {hasObligation ? (
        <ActiveMatchesInbox yourTurns={yourTurns} waiting={waitingTurns} />
      ) : waitingTurns.length > 0 ? (
        <RankedClimbHero />
      ) : null}

      <KickoffLanes
        freeSlots={freeSlots}
        higherLowerEnabled={initial.higherLowerEnabled}
        mysteryPlayerDuelEnabled={initial.mysteryPlayerDuelEnabled}
      />
      <SpotlightModes
        higherLowerEnabled={initial.higherLowerEnabled}
        mysteryPlayerDuelEnabled={initial.mysteryPlayerDuelEnabled}
      />
      <LobbyFooter activeDuels={activeDuels} maxDuels={maxDuels} freeSlots={freeSlots} />
    </div>
  );
}
