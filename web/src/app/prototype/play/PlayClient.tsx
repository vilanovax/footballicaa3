"use client";

/**
 * Play hub — pick a mode fast.
 * Fold: compact resume → cup → 4 paths → specials → open challenges.
 */

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FutureBadge } from "@/components/prototype/ui";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import { demoPlayer, laterModes } from "@/lib/prototype-data";
import type { PlayBootstrap } from "@/lib/player-bootstrap";
import { DuelIcon, RankIcon, SoloIcon, TacticIcon } from "@/components/prototype/ModeIcon";
import { InviteIcon } from "@/components/prototype/GameMarks";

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
    blurb: "۵ ضربه · ۸ث هر شوت",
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

function TrophyIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M8 4h8v3a4 4 0 01-8 0V4z" />
      <path d="M6 5H4a3 3 0 003 3M18 5h2a3 3 0 01-3 3" />
      <path d="M12 11v3M9 20h6M10 17h4v3h-4z" />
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
  if (mystery) return "من کی‌ام؟";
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
    title: "من کی‌ام؟",
    blurb: "۵ معما · صندلی مستقل",
    href: "/prototype/mystery?duel=1&private=1",
  },
];

/** Compact unfinished-match strip — hub stays for picking a mode. */
function ResumeStrip({ turns }: { turns: DuelItem[] }) {
  const primary = turns[0]!;
  const waitingOpp = isWaitingOpponent(primary.opponentName);
  const urgent = primary.hoursLeft <= 6;
  const mode = duelModeLabel(primary);

  return (
    <Link
      href={arenaHref(primary)}
      className={`play-resume-strip${urgent ? " is-urgent" : ""}`}
      aria-label={`ادامه · ${mode}`}
    >
      <span className="play-resume-badge">
        نوبت تو
        {turns.length > 1 ? (
          <span className="play-live-pill ms-1">{turns.length.toLocaleString("fa-IR")}</span>
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-black text-text">{mode}</span>
        <span className="mt-0.5 block truncate text-[12px] font-bold text-secondary">
          {waitingOpp ? "در انتظار پیدا شدن حریف" : primary.opponentName}
          <span className="mx-1 text-border">·</span>
          <span className={`inline-flex items-center gap-1 ${urgent ? "text-danger" : ""}`}>
            <ClockIcon />
            {primary.timeLeftLabel}
          </span>
        </span>
      </span>
      <span className="play-resume-cta">
        <PlayIcon className="h-3.5 w-3.5" />
        ادامه
      </span>
    </Link>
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
        <p className="text-[12px] font-bold text-secondary">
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
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-black ${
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
                  <div className="mt-0.5 truncate text-[12px] font-bold text-secondary">
                    {isWaitingOpponent(d.opponentName)
                      ? "در انتظار پیدا شدن حریف"
                      : d.opponentName}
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

/** Core paths: one tap each. Cup + specials; capacity sits on duel lanes. */
function KickoffLanes({
  activeDuels,
  maxDuels,
  freeSlots,
  higherLowerEnabled,
  mysteryPlayerDuelEnabled,
}: {
  activeDuels: number;
  maxDuels: number;
  freeSlots: number;
  higherLowerEnabled: boolean;
  mysteryPlayerDuelEnabled: boolean;
}) {
  const duelLocked = freeSlots <= 0;
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteMounted, setInviteMounted] = useState(false);

  useEffect(() => {
    setInviteMounted(true);
  }, []);

  useEffect(() => {
    if (!inviteOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setInviteOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [inviteOpen]);
  const inviteRules = INVITE_RULES.filter((r) => {
    if (r.id === "higher-duel" && !higherLowerEnabled) return false;
    if (r.id === "mystery-duel" && !mysteryPlayerDuelEnabled) return false;
    return true;
  });
  const capacityChip = duelLocked
    ? `دوئل پر · ${activeDuels.toLocaleString("fa-IR")} از ${maxDuels.toLocaleString("fa-IR")}`
    : `دوئل ${activeDuels.toLocaleString("fa-IR")} از ${maxDuels.toLocaleString("fa-IR")}`;

  return (
    <section aria-label="بازی جدید" className="space-y-2.5">
      <Link href="/prototype/weekly-cup" className="play-cup-strip">
        <span className="play-cup-strip-badge inline-flex items-center gap-1">
          <TrophyIcon className="h-3.5 w-3.5" />
          هفته
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-black text-text">کاپ هفته</span>
          <span className="block text-[12px] font-bold text-secondary">
            جدول هفته · بهترین تلاشت می‌ماند
          </span>
        </span>
        <span className="text-[11px] font-black text-coin">ورود</span>
      </Link>

      <div className="flex items-baseline justify-between gap-2 px-0.5">
        <h2 className="font-display text-sm font-black text-text">مسیر اصلی</h2>
        <p
          className={`play-capacity-chip${duelLocked ? " is-full" : ""}`}
          aria-live="polite"
        >
          {capacityChip}
        </p>
      </div>

      <div className="space-y-1.5">
        <Link href="/prototype/solo" className="play-lane play-lane-solo">
          <div className="play-lane-orb">
            <SoloIcon />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">سولو</div>
            <div className="text-[13px] font-bold text-secondary">بدون حریف · رکورد شخصی</div>
          </div>
          <span className="play-lane-chevron" aria-hidden>
            ←
          </span>
        </Link>

        <Link
          href="/prototype/arena?mode=friendly"
          className={`play-lane play-lane-friendly ${duelLocked ? "is-locked" : ""}`}
          aria-disabled={duelLocked}
          onClick={(e) => {
            if (duelLocked) e.preventDefault();
          }}
        >
          <div className="play-lane-orb">
            <DuelIcon />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">با حریف</div>
            <div className="text-[13px] font-bold text-secondary">
              {duelLocked ? "ظرفیت پر · اول یک دوئل ببند" : "۱۰ سؤال · صف عمومی"}
            </div>
          </div>
          {!duelLocked ? (
            <span className="play-lane-chevron" aria-hidden>
              ←
            </span>
          ) : null}
        </Link>

        <Link
          href="/prototype/arena?mode=tactical"
          className={`play-lane play-lane-tactic ${duelLocked ? "is-locked" : ""}`}
          aria-disabled={duelLocked}
          onClick={(e) => {
            if (duelLocked) e.preventDefault();
          }}
        >
          <div className="play-lane-orb">
            <TacticIcon />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">تاکتیک</div>
            <div className="text-[13px] font-bold text-secondary">
              {duelLocked ? "ظرفیت پر" : "انتخاب دسته · گل هر راند"}
            </div>
          </div>
          {!duelLocked ? (
            <span className="play-lane-chevron" aria-hidden>
              ←
            </span>
          ) : null}
        </Link>

        <Link
          href="/prototype/arena?mode=ranked"
          className={`play-lane play-lane-ranked ${duelLocked ? "is-locked" : ""}`}
          aria-disabled={duelLocked}
          onClick={(e) => {
            if (duelLocked) e.preventDefault();
          }}
        >
          <div className="play-lane-orb">
            <RankIcon />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-text">رتبه‌ای</div>
            <div className="text-[13px] font-bold text-secondary">
              {duelLocked ? "ظرفیت پر" : "کلاسیک · تأثیر روی رتبه"}
            </div>
          </div>
          {!duelLocked ? (
            <span className="play-lane-chevron" aria-hidden>
              ←
            </span>
          ) : null}
        </Link>
      </div>

      <div className="space-y-1.5">
        <h2 className="px-0.5 font-display text-sm font-black text-text">رقابت‌های ویژه</h2>
        <div className="play-special-grid">
          <Link
            href="/prototype/arena?mode=category-rival"
            className={`play-special-tile ${duelLocked ? "is-locked" : ""}`}
            aria-disabled={duelLocked}
            onClick={(e) => {
              if (duelLocked) e.preventDefault();
            }}
          >
            <span className="play-special-icon" aria-hidden>
              <DuelIcon />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] font-black text-text">دربی دسته</span>
              <span className="block text-[12px] font-bold text-secondary">یک دسته قفل</span>
            </span>
          </Link>
          <Link
            href="/prototype/arena?mode=tactical-ranked"
            className={`play-special-tile is-ranked ${duelLocked ? "is-locked" : ""}`}
            aria-disabled={duelLocked}
            onClick={(e) => {
              if (duelLocked) e.preventDefault();
            }}
          >
            <span className="play-special-icon" aria-hidden>
              <TacticIcon />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] font-black text-text">تاکتیک رنکد</span>
              <span className="block text-[12px] font-bold text-secondary">رتبه · گل هر راند</span>
            </span>
          </Link>
        </div>

        {!duelLocked ? (
          <div className="play-invite-panel">
            <button
              type="button"
              className="play-invite-toggle"
              aria-expanded={inviteOpen}
              onClick={() => setInviteOpen((v) => !v)}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="play-special-icon text-rating" aria-hidden>
                  <InviteIcon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-black text-text">دعوت دوست</span>
                  <span className="block text-[12px] font-bold text-secondary">
                    {inviteOpen ? "مود را قفل کن · مهمان فقط join" : "میزبان مود را انتخاب می‌کند"}
                  </span>
                </span>
              </span>
              <span className="text-[10px] font-black text-primary">باز کن</span>
            </button>
            {inviteOpen && inviteMounted
              ? createPortal(
                  <div className="play-invite-sheet">
                    <button
                      type="button"
                      className="play-invite-backdrop"
                      aria-label="بستن دعوت"
                      onClick={() => setInviteOpen(false)}
                    />
                    <div
                      className="play-invite-panel-sheet"
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="play-invite-title"
                    >
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <div>
                          <h2 id="play-invite-title" className="text-base font-black text-text">
                            دعوت دوست
                          </h2>
                          <p className="mt-1 text-[12px] font-bold text-secondary">
                            مود را قفل کن · مهمان فقط وارد می‌شود
                          </p>
                        </div>
                        <button
                          type="button"
                          className="rounded-xl border border-border/50 px-2.5 py-1.5 text-[12px] font-black text-secondary"
                          onClick={() => setInviteOpen(false)}
                        >
                          بستن
                        </button>
                      </div>
                      <div className="play-invite-grid" role="list">
                        {inviteRules.map((rule) => (
                          <Link
                            key={rule.id}
                            href={rule.href}
                            className="play-invite-chip"
                            role="listitem"
                          >
                            <span className="text-[13px] font-black text-text">{rule.title}</span>
                            <span className="text-[12px] font-bold text-secondary">{rule.blurb}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>,
                  document.body,
                )
              : null}
          </div>
        ) : null}
      </div>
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
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-display text-sm font-black text-text">چالش‌های سریع</h2>
        <p className="text-[12px] font-bold text-secondary">یک ضربه · بدون دوئل</p>
      </div>

      <div className="play-challenge-grid">
        {SPOTLIGHT_MODES.map((m) => (
          <Link key={m.href} href={m.href} className={`play-challenge-tile ${m.tone}`}>
            <span className="play-challenge-glyph" aria-hidden>
              <ModeGlyph id={m.icon} className="h-5 w-5" />
            </span>
            <span className="mt-1.5 text-[12px] font-black text-text">{m.title}</span>
            <span className="text-[12px] font-bold leading-tight text-secondary">{m.blurb}</span>
          </Link>
        ))}
      </div>

      <details className="play-all-modes">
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
              <span className="text-[12px] font-bold text-secondary">{m.blurb}</span>
            </Link>
          ))}
        </div>
      </details>
    </section>
  );
}

function LobbyFooter() {
  if (laterModes.length === 0) return null;
  return (
    <section className="play-footer space-y-2" aria-label="به‌زودی">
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
              <div className="text-[12px] font-bold text-secondary">{mode.subtitle}</div>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}

function LobbySkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="play-skel h-14 rounded-[1rem]" />
      <div className="play-skel h-12 rounded-[1rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-24 rounded-[1rem]" />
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
      const res = await fetch("/api/duel/mine", { cache: "no-store" });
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
    // SSR can be older than the last move. Refresh immediately and on return.
    void refresh();
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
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

  if (loading && !mine) {
    return (
      <div className="play-lobby space-y-4 pb-3">
        <LobbySkeleton />
      </div>
    );
  }

  return (
    <div className="play-lobby space-y-3.5 pb-3">
      {hasObligation ? <ResumeStrip turns={yourTurns} /> : null}

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      <ActiveMatchesInbox yourTurns={yourTurns} waiting={waitingTurns} />

      <KickoffLanes
        activeDuels={activeDuels}
        maxDuels={maxDuels}
        freeSlots={freeSlots}
        higherLowerEnabled={initial.higherLowerEnabled}
        mysteryPlayerDuelEnabled={initial.mysteryPlayerDuelEnabled}
      />
      <SpotlightModes
        higherLowerEnabled={initial.higherLowerEnabled}
        mysteryPlayerDuelEnabled={initial.mysteryPlayerDuelEnabled}
      />
      <LobbyFooter />
    </div>
  );
}
