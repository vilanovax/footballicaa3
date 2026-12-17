"use client";

/**
 * Ship home. One next action: a your-turn duel, otherwise the daily challenge.
 * Daily stays compact while a duel is on screen.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { GoldButton } from "@/components/prototype/ui";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import type { HomeBootstrap, MineBootstrap } from "@/lib/player-bootstrap";
import type { RetentionStatus } from "@/lib/retention";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { faNum, faSigned, NUM_FA_CLASS } from "@/lib/fa-num";
import { trackProductEvent } from "@/lib/track-event";

type HomeMission = {
  id: string;
  title: string;
  progress: number;
  target: number;
  xp: number;
  coin: number;
  done: boolean;
  claimed: boolean;
  period: "daily" | "weekly";
};

type DailyPayload = {
  ok?: boolean;
  completed?: boolean;
  canStart?: boolean;
  resetsAt?: string;
  rotation?: {
    mode: string;
    titleFa: string;
    titleEn: string;
    blurbFa: string;
    questionCount: number;
    playPath?: string | null;
  };
  attempt?: { status: string; score: number; matchId?: string | null } | null;
};

type RetentionPayload = RetentionStatus & { ok?: boolean };

type LiveTurn = {
  id: string;
  type: "Ranked" | "Friendly" | "Tactic" | "TacticRanked" | "CategoryRival" | "Mystery";
  /** closed = deadline passed and the server will reject play or a new join. */
  phase: "turn" | "wait" | "closed";
  /** True when the other seat has no player yet. */
  openSeat: boolean;
  opponent: string;
  opponentAvatarKey: string | null;
  /** Null when no time remains. Playable turns omit it; closed uses matchStatus. */
  timeLeft: string | null;
  hoursLeft: number;
  matchStatus: string;
  arenaHref: string;
};

type MinePayload = {
  ok?: boolean;
  activeDuels?: number;
  maxDuels?: number;
  items?: {
    matchId: string;
    kind: string;
    ruleVersion?: string;
    yourTurn: boolean;
    waiting: boolean;
    status?: string;
    opponentName: string;
    opponentAvatarKey?: string | null;
    deadlineAt?: string | Date | null;
    hoursLeft: number;
    timeLeftLabel: string;
  }[];
};

function seatIsOpen(name: string) {
  const trimmed = name.trim();
  return !trimmed || trimmed.includes("انتظار") || trimmed.includes("ناشناس");
}

function remainingHours(deadlineAt?: string | Date | null, fallback = 24) {
  if (!deadlineAt) return fallback;
  const ms = new Date(deadlineAt).getTime() - Date.now();
  if (!Number.isFinite(ms)) return fallback;
  return Math.max(0, ms / 3_600_000);
}

/** Persian words. The shared API label stays on the frozen home. */
function liveTimeLabel(hours: number): string | null {
  if (hours <= 0) return null;
  if (hours < 1) {
    const minutes = Math.max(1, Math.round(hours * 60));
    return `${faNum(minutes)} دقیقه`;
  }
  if (hours < 24) return `${faNum(Math.floor(hours))} ساعت`;
  const days = Math.floor(hours / 24);
  const rest = Math.floor(hours % 24);
  if (rest > 0) return `${faNum(days)} روز و ${faNum(rest)} ساعت`;
  return `${faNum(days)} روز`;
}

/**
 * Same gates as accept/expire: a waiting invite is over, and a tactical
 * YOUR_TURN past the deadline is expired on open. A PLAYING turn is still yours.
 */
function inviteClosed(status: string | undefined, ruleVersion: string | undefined, hours: number) {
  if (hours > 0) return false;
  if (status === "CREATED" || status === "WAITING") return true;
  return Boolean(ruleVersion?.startsWith("tactical") && status === "YOUR_TURN");
}

function phaseRank(phase: LiveTurn["phase"]) {
  if (phase === "turn") return 0;
  if (phase === "wait") return 1;
  return 2;
}

function duelModeTitle(type: LiveTurn["type"], rankedMystery: boolean) {
  if (type === "Mystery") return rankedMystery ? "من کی‌ام؟ رتبه‌ای" : "من کی‌ام؟";
  if (type === "TacticRanked") return "تاکتیک رتبه‌ای";
  if (type === "Tactic") return "تاکتیک";
  if (type === "CategoryRival") return "دربی دسته";
  if (type === "Ranked") return "رتبه‌ای";
  return "دوستانه";
}

function turnsFromMine(data: Pick<MinePayload, "items"> | null | undefined): LiveTurn[] {
  return (data?.items ?? [])
    .filter((d) => d.yourTurn || d.waiting)
    .map((d) => {
      const ranked = d.kind === "RANKED_DUEL";
      const tactical = d.ruleVersion?.startsWith("tactical");
      const rival = d.ruleVersion?.startsWith("category-rival");
      const mystery = d.ruleVersion?.startsWith("mystery");
      const type: LiveTurn["type"] = mystery
        ? "Mystery"
        : tactical && ranked
          ? "TacticRanked"
          : tactical
            ? "Tactic"
            : rival
              ? "CategoryRival"
              : ranked
                ? "Ranked"
                : "Friendly";
      const hours = remainingHours(d.deadlineAt, d.hoursLeft);
      const closed = inviteClosed(d.status, d.ruleVersion, hours);
      const phase: LiveTurn["phase"] = closed ? "closed" : d.yourTurn ? "turn" : "wait";
      const title = duelModeTitle(type, ranked);
      const playHref =
        type === "Mystery"
          ? `/prototype/mystery?matchId=${d.matchId}`
          : `/prototype/arena?mode=${
              type === "TacticRanked"
                ? "tactical-ranked"
                : type === "Tactic"
                  ? "tactical"
                  : type === "CategoryRival"
                    ? "category-rival"
                    : type === "Ranked"
                      ? "ranked"
                      : "friendly"
            }&matchId=${d.matchId}`;
      return {
        id: d.matchId,
        type,
        phase,
        openSeat: seatIsOpen(d.opponentName),
        opponent: d.opponentName,
        opponentAvatarKey: d.opponentAvatarKey ?? null,
        timeLeft: phase === "closed" ? null : liveTimeLabel(hours),
        hoursLeft: hours,
        matchStatus:
          phase === "closed"
            ? "مهلت به پایان رسید"
            : phase === "turn"
              ? `نوبت تو، ${title}`
              : `نوبت حریف، ${title}`,
        arenaHref: phase === "turn" ? playHref : `/prototype/waiting?matchId=${d.matchId}`,
      };
    })
    .sort((a, b) => {
      const rank = phaseRank(a.phase) - phaseRank(b.phase);
      if (rank !== 0) return rank;
      return a.hoursLeft - b.hoursLeft;
    });
}

function dailyFromBootstrap(daily: HomeBootstrap["daily"]): DailyPayload | null {
  if (!daily) return null;
  return {
    ok: true,
    completed: daily.completed,
    canStart: daily.canStart,
    resetsAt: daily.resetsAt,
    rotation: {
      mode: daily.rotation.mode,
      titleFa: daily.rotation.titleFa,
      titleEn: daily.rotation.titleEn,
      blurbFa: daily.rotation.blurbFa,
      questionCount: daily.rotation.questionCount,
      playPath: daily.rotation.playPath ?? null,
    },
    attempt: daily.attempt
      ? {
          status: daily.attempt.status,
          score: daily.attempt.score,
          matchId: daily.attempt.matchId,
        }
      : null,
  };
}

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

function publishMissionClaimable(count: number) {
  try {
    window.dispatchEvent(
      new CustomEvent("footballica-missions-updated", { detail: { claimable: count } }),
    );
  } catch {
    /* ignore */
  }
}

function asHomeMissions(
  daily: HomeMission[] | undefined,
  weekly: HomeMission[] | undefined,
): HomeMission[] {
  return [...(daily ?? []), ...(weekly ?? [])];
}

function pickClaimableMission(items: HomeMission[]): HomeMission | null {
  return items.find((m) => m.done && !m.claimed) ?? null;
}

/** Nearest unfinished mission for the home tile; fall back to a claimable one. */
function pickFocusMission(items: HomeMission[]): HomeMission | null {
  const active = items
    .filter((m) => !m.done && !m.claimed)
    .sort(
      (a, b) =>
        a.target - a.progress - (b.target - b.progress) || a.target - b.target,
    );
  if (active[0]) return active[0];
  return pickClaimableMission(items);
}

function FaAmount({ value }: { value: string }) {
  return (
    <span dir="ltr" className={`${NUM_FA_CLASS} inline-block px-0.5`}>
      {value}
    </span>
  );
}

function RewardLine({ xp, coin }: { xp: number; coin: number }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      <FaAmount value={faSigned(xp)} />
      <span>تجربه</span>
      <span className="text-border" aria-hidden>
        |
      </span>
      <FaAmount value={faSigned(coin)} />
      <span>سکه</span>
    </span>
  );
}

function ClaimRow({
  mission,
  onClaim,
}: {
  mission: HomeMission;
  onClaim: (id: string) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleClaim() {
    if (busy || done) return;
    setBusy(true);
    setError("");
    try {
      const ok = await onClaim(mission.id);
      if (!ok) {
        setError("دریافت نشد");
        return;
      }
      setDone(true);
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="border-t border-border/40 px-3 py-2 text-center text-[11px] font-black text-primary">
        جایزه دریافت شد ✓
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 border-t border-border/40 px-3 py-2">
      <span className="text-coin">★</span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[11px] font-black text-text">جایزه آماده</div>
        <div className="text-[10px] font-bold text-secondary">
          {error ? (
            <span className="text-danger">{error}</span>
          ) : (
            <RewardLine xp={mission.xp} coin={mission.coin} />
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => void handleClaim()}
        disabled={busy}
        className="rounded-full border border-coin/45 bg-coin/15 px-3 py-1.5 text-[11px] font-black text-coin disabled:opacity-70"
      >
        {busy ? "…" : "دریافت"}
      </button>
    </div>
  );
}

function formatResetClock(resetsAt?: string) {
  if (!resetsAt) return "—:—:—";
  const ms = Math.max(0, new Date(resetsAt).getTime() - Date.now());
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => n.toString().padStart(2, "0")).join(":");
}

function hoursLeftLabel(resetsAt?: string) {
  if (!resetsAt) return null;
  const hours = Math.max(0, Math.ceil((new Date(resetsAt).getTime() - Date.now()) / 3_600_000));
  if (hours <= 0) return "به‌زودی ریست";
  if (hours <= 6) return `${faNum(hours)} ساعت تا ریست`;
  return null;
}

function modeChip(mode?: string) {
  switch (mode) {
    case "career":
      return "مسیر";
    case "higher":
      return "بیشتر/کمتر";
    case "higher-duel":
      return "بیشتر/کمتر · حریف";
    case "missing":
      return "ترکیب";
    case "kit":
      return "کیت";
    case "logo":
      return "لوگو";
    case "silhouette":
      return "سایه";
    case "stadium":
      return "استادیوم";
    case "classic":
      return "کلاسیک";
    case "mystery":
      return "من کی‌ام؟";
    default:
      return "چالش";
  }
}

function dailyPlayHref(daily: DailyPayload | null) {
  const mode = daily?.rotation?.mode;
  const playPath = daily?.rotation?.playPath;
  if (typeof playPath === "string" && playPath.length > 0) return playPath;
  if (mode === "mystery") {
    const matchId = daily?.attempt?.matchId;
    return matchId
      ? `/prototype/mystery?matchId=${matchId}&daily=1`
      : "/prototype/mystery?daily=1";
  }
  return "/prototype/arena?mode=daily";
}

function LootMark({ kind }: { kind: "xp" | "coin" | "money" | "fan" }) {
  const common = {
    viewBox: "0 0 16 16",
    className: "comeback-loot-icon",
    "aria-hidden": true as const,
  };
  if (kind === "coin") {
    return (
      <svg {...common}>
        <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="8" cy="8" r="2.2" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "money") {
    return (
      <svg {...common}>
        <rect x="1.5" y="4" width="13" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="8" cy="8" r="1.7" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "fan") {
    return (
      <svg {...common}>
        <path
          d="M8 13.2s-4.6-2.7-4.6-6A2.6 2.6 0 0 1 8 5.2a2.6 2.6 0 0 1 4.6 2c0 3.3-4.6 6-4.6 6z"
          fill="currentColor"
        />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path
        d="M8 1.6l1.55 3.35 3.65.45-2.7 2.5.7 3.6L8 9.7l-3.2 1.8.7-3.6-2.7-2.5 3.65-.45L8 1.6z"
        fill="currentColor"
      />
    </svg>
  );
}

function ComebackModal({
  gapDays,
  reward,
  busy,
  flash,
  onClaim,
}: {
  gapDays: number;
  reward: { xp: number; coin: number; money: number; fan: number };
  busy: boolean;
  flash: string | null;
  onClaim: () => void;
}) {
  const claimRef = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    claimRef.current?.focus();
  }, [mounted]);

  const loot = [
    { kind: "xp" as const, value: reward.xp, label: "تجربه" },
    { kind: "coin" as const, value: reward.coin, label: "سکه" },
    { kind: "money" as const, value: reward.money, label: "پول" },
    { kind: "fan" as const, value: reward.fan, label: "هوادار" },
  ].filter((item) => item.value > 0);

  if (!mounted) return null;

  return createPortal(
    <div className="comeback-modal">
      <div className="comeback-scrim" />
      <div
        className="comeback-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="comeback-title"
      >
        <p className="comeback-kicker">خوش برگشتی</p>
        <h2 id="comeback-title" className="comeback-title">
          <FaAmount value={faNum(gapDays)} />
          <span className="comeback-title-rest">روز نبودی</span>
        </h2>
        <p className="comeback-lead">جایزهٔ برگشت آماده‌ست</p>
        <ul className="comeback-loot">
          {loot.map((item) => (
            <li key={item.kind} className={`is-${item.kind}`}>
              <LootMark kind={item.kind} />
              <span className="comeback-loot-value">
                <FaAmount value={faSigned(item.value)} />
              </span>
              <span className="comeback-loot-label">{item.label}</span>
            </li>
          ))}
        </ul>
        {flash && !flash.includes("دریافت شد") ? (
          <p className="comeback-flash" role="alert">
            {flash}
          </p>
        ) : null}
        <button
          ref={claimRef}
          type="button"
          className="game-btn-gold comeback-cta"
          disabled={busy}
          onClick={onClaim}
        >
          {busy ? "در حال دریافت…" : "دریافت و ادامه"}
        </button>
      </div>
    </div>,
    document.body,
  );
}

type StreakCelebrate = {
  streak: number;
  streakBest: number;
  reward: { xp: number; coin: number; money?: number; fan?: number };
};

/** Post-claim celebration — mirrors comeback energy for daily login streak. */
function StreakCheckInModal({
  streak,
  streakBest,
  reward,
  onDismiss,
}: StreakCelebrate & { onDismiss: () => void }) {
  const dismissRef = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);
  const weekDay = Math.max(1, Math.min(7, streak || 1));

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    dismissRef.current?.focus();
  }, [mounted]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  const loot = [
    { kind: "xp" as const, value: reward.xp, label: "تجربه" },
    { kind: "coin" as const, value: reward.coin, label: "سکه" },
    { kind: "money" as const, value: reward.money ?? 0, label: "پول" },
    { kind: "fan" as const, value: reward.fan ?? 0, label: "هوادار" },
  ].filter((item) => item.value > 0);

  if (!mounted) return null;

  return createPortal(
    <div className="streak-modal">
      <button
        type="button"
        className="streak-scrim"
        aria-label="بستن"
        onClick={onDismiss}
      />
      <div
        className="streak-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="streak-title"
      >
        <div className="streak-flame" aria-hidden>
          🔥
        </div>
        <p className="streak-kicker">استریک ورود</p>
        <h2 id="streak-title" className="streak-title">
          <span className="streak-day-num">
            <FaAmount value={faNum(streak)} />
          </span>
          <span className="streak-title-rest">روز پشت‌سرهم</span>
        </h2>
        <p className="streak-lead">جایزهٔ امروز ثبت شد</p>

        <ol className="streak-week" aria-label={`روز ${faNum(weekDay)} از ۷`}>
          {Array.from({ length: 7 }, (_, i) => {
            const day = i + 1;
            const lit = day <= weekDay;
            const current = day === weekDay;
            return (
              <li
                key={day}
                className={`streak-week-day${lit ? " is-lit" : ""}${
                  current ? " is-current" : ""
                }`}
              >
                <span className="streak-week-orb" aria-hidden />
                <span className="streak-week-label num-fa">{faNum(day)}</span>
              </li>
            );
          })}
        </ol>

        <ul className="streak-loot">
          {loot.map((item, idx) => (
            <li
              key={item.kind}
              className={`is-${item.kind}`}
              style={{ animationDelay: `${120 + idx * 70}ms` }}
            >
              <LootMark kind={item.kind} />
              <span className="streak-loot-value">
                <FaAmount value={faSigned(item.value)} />
              </span>
              <span className="streak-loot-label">{item.label}</span>
            </li>
          ))}
        </ul>

        {streakBest > 0 ? (
          <p className="streak-best">
            {streak >= streakBest && streak > 1 ? "رکورد جدید · " : "رکورد "}
            <FaAmount value={faNum(streakBest)} /> روز
          </p>
        ) : null}

        <button
          ref={dismissRef}
          type="button"
          className="game-btn-emerald streak-cta"
          onClick={onDismiss}
        >
          عالی · ادامه
        </button>
      </div>
    </div>,
    document.body,
  );
}

function RetentionStrip({
  retention,
  busy,
  flash,
  quietCheckIn,
  onCheckIn,
}: {
  retention: RetentionPayload | null;
  busy: boolean;
  flash: string | null;
  /** A live your-turn duel is the only filled button. Check-in stays outline. */
  quietCheckIn: boolean;
  onCheckIn: () => void;
}) {
  if (!retention) return null;
  const streak = retention.streak;
  const canCheckIn = retention.canCheckIn;

  if (!canCheckIn) {
    return (
      <section className="space-y-1.5" aria-label="ورود روزانه">
        <div className="flex items-center gap-2 rounded-xl border border-border/45 bg-bg/35 px-3 py-1.5">
          <span className="text-sm" aria-hidden>
            🔥
          </span>
          <span className="text-[12px] font-black text-text">استریک ورود</span>
          <FaAmount value={faNum(streak)} />
          <span className="text-[11px] font-bold text-secondary">روز</span>
          <span className="ms-auto text-[10px] font-black text-primary">✓ امروز</span>
        </div>
        {flash ? (
          <p className="px-0.5 text-center text-[11px] font-black text-primary">{flash}</p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="space-y-1.5" aria-label="ورود روزانه">
      <div className="flex items-center gap-2 rounded-2xl border border-border/55 bg-linear-to-l from-elevated/80 to-bg/40 px-3 py-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-fan/40 bg-fan/10 text-sm font-black text-fan">
          🔥
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1 text-[12px] font-black text-text">
            <span>استریک ورود</span>
            <FaAmount value={faNum(streak)} />
            <span>روز</span>
          </div>
          <div className="text-[10px] font-bold text-secondary">
            {canCheckIn ? (
              <span className="inline-flex flex-wrap items-center gap-x-1">
                <span>جایزه امروز</span>
                <RewardLine
                  xp={retention.checkInReward.xp}
                  coin={retention.checkInReward.coin}
                />
              </span>
            ) : (
              <span className="inline-flex flex-wrap items-center gap-x-1">
                <span>رکورد</span>
                <FaAmount value={faNum(retention.streakBest)} />
                <span>روز. فردا ادامه بده</span>
              </span>
            )}
          </div>
        </div>
        {canCheckIn ? (
          <button
            type="button"
            disabled={busy}
            onClick={onCheckIn}
            className={
              quietCheckIn
                ? "h-9 shrink-0 rounded-xl border border-coin/40 px-3 text-[11px] font-black text-coin disabled:opacity-50"
                : "game-btn-gold h-9 shrink-0 px-3 text-[11px] disabled:opacity-50"
            }
          >
            دریافت
          </button>
        ) : (
          <span className="shrink-0 rounded-lg border border-primary/35 bg-primary/10 px-2 py-1 text-[10px] font-black text-primary">
            ✓ امروز
          </span>
        )}
      </div>

      {flash ? (
        <p className="px-0.5 text-center text-[11px] font-black text-primary">{flash}</p>
      ) : null}
    </section>
  );
}

function DailyHero({
  daily,
  pulse,
  onPlay,
}: {
  daily: DailyPayload | null;
  pulse?: boolean;
  onPlay?: () => void;
}) {
  const done = Boolean(daily?.completed);
  const playing = daily?.attempt?.status === "PLAYING";
  const title = daily?.rotation?.titleFa ?? "چالش امروز";
  const blurb = daily?.rotation?.blurbFa ?? "۱ تلاش در روز · قالب چرخشی";
  const count = daily?.rotation?.questionCount ?? 8;
  const mode = daily?.rotation?.mode;
  const playHref = dailyPlayHref(daily);
  const countLabel = mode === "mystery" ? "معما" : "سؤال";
  const urgent = hoursLeftLabel(daily?.resetsAt);
  const [clock, setClock] = useState(() => formatResetClock(daily?.resetsAt));

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(formatResetClock(daily?.resetsAt));
    }, 1000);
    return () => window.clearInterval(id);
  }, [daily?.resetsAt]);

  return (
    <section className="hero-matchday-card relative overflow-hidden border-coin/40 p-4">
      <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-coin/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-6 bottom-0 h-28 w-28 rounded-full bg-primary/12 blur-3xl" />
      <div className="relative z-10 mb-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="angled-tag rounded-md border border-coin/50 bg-coin/20 px-2.5 py-0.5">
            <span className="text-[10px] font-black tracking-wide text-coin">چالش روزانه</span>
          </span>
          <span className="rounded-md border border-border/50 bg-bg/40 px-2 py-0.5 text-[10px] font-black text-text">
            {modeChip(mode)}
          </span>
          {!done ? (
            <span className="rounded-md border border-danger/35 bg-danger/15 px-2 py-0.5 text-[10px] font-black text-danger">
              {playing ? "نیمه‌کاره" : "۱ تلاش امروز"}
            </span>
          ) : (
            <span className="rounded-md border border-primary/35 bg-primary/15 px-2 py-0.5 text-[10px] font-black text-primary">
              انجام شد
            </span>
          )}
        </div>
        <span
          className="rounded-lg border border-border/50 bg-bg/50 px-2 py-1 font-mono text-[10px] font-black tabular-nums text-secondary"
          dir="ltr"
        >
          {clock}
        </span>
      </div>
      <div className="relative z-10 mb-3 flex items-center gap-3.5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-coin/55 bg-linear-to-b from-[#3d3420] to-[#1a2230] text-2xl shadow-[0_0_22px_rgba(232,196,95,0.28)]">
          ★
        </div>
        <div className="min-w-0">
          <div className="text-lg font-black leading-tight text-text">{title}</div>
          <div className="mt-0.5 text-xs font-bold text-secondary">{blurb}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold text-coin">
            <span>
              {count.toLocaleString("fa-IR")} {countLabel}
            </span>
            <span className="text-border">·</span>
            <span>پاداش روزانه</span>
            {urgent && !done ? (
              <>
                <span className="text-border">·</span>
                <span className="text-danger">{urgent}</span>
              </>
            ) : null}
          </div>
        </div>
      </div>
      {!done && !playing ? (
        <p className="relative z-10 mb-2.5 text-center text-[11px] font-bold text-secondary">
          یادآوری · تا ریست فقط یک شانس داری
        </p>
      ) : null}
      {done ? (
        <div className="relative z-10 space-y-2">
          <div className="rounded-xl border border-primary/35 bg-primary/10 px-3 py-2.5 text-center text-xs font-black text-primary">
            چالش امروز انجام شد
            {typeof daily?.attempt?.score === "number" ? (
              <>
                <span className="mx-1 text-primary/40" aria-hidden>
                  |
                </span>
                <span>امتیاز</span>
                <FaAmount value={faNum(daily.attempt.score)} />
              </>
            ) : null}
          </div>
          <Link
            href="/prototype/rankings2"
            className="block text-center text-[12px] font-bold text-secondary"
          >
            جدول امروز
          </Link>
        </div>
      ) : (
        <GoldButton
          href={playHref}
          onClick={onPlay}
          className={`relative z-10 ${pulse ? "home-cta-pulse" : ""}`}
        >
          {playing ? "ادامه چالش · الان" : "شروع چالش امروز"}
          <span aria-hidden>←</span>
        </GoldButton>
      )}
    </section>
  );
}

function duelTone(type: LiveTurn["type"]) {
  if (type === "TacticRanked") return "is-tactic-ranked";
  if (type === "Ranked") return "is-ranked";
  if (type === "Tactic") return "is-tactic";
  if (type === "CategoryRival") return "is-rival";
  return "is-friendly";
}

function duelModeLabel(d: LiveTurn) {
  return duelModeTitle(d.type, d.matchStatus.includes("رتبه‌ای"));
}

function fighterLabelOf(d: LiveTurn) {
  if (!d.openSeat) return d.opponent;
  return d.phase === "turn" ? "جای حریف خالی" : "حریف ننشسته";
}

function DuelFeatured({
  duel,
  meName,
  meAvatarKey,
}: {
  duel: LiveTurn;
  meName: string;
  meAvatarKey: string | null;
}) {
  const yours = duel.phase === "turn";
  const urgent = yours && duel.hoursLeft > 0 && duel.hoursLeft <= 6;
  const ranked = duel.type === "Ranked" || duel.type === "TacticRanked";
  const label = fighterLabelOf(duel);

  return (
    <Link
      href={duel.arenaHref}
      onClick={() => {
        const props = { cta: yours ? "continue_duel" : "view_duel", hadYourTurn: yours, mode: duel.type };
        trackProductEvent("home_primary_click", props);
        if (yours) trackProductEvent("home_play_start", props);
      }}
      className={`home-duel-card is-stacked ${yours ? "is-primary" : "is-secondary"} ${duelTone(duel.type)} ${
        urgent ? "is-urgent" : ""
      }`}
    >
      <div className="home-duel-pitch" aria-hidden />
      <div className="relative z-10 mb-1.5 flex items-center justify-between gap-2">
        <span className="home-duel-mode">{duelModeLabel(duel)}</span>
        {urgent ? (
          <span className="rounded-md bg-danger/25 px-1.5 py-0.5 text-[10px] font-black text-danger">
            فوری
          </span>
        ) : (
          <span className="text-[10px] font-bold text-secondary/80">
            {duel.phase === "closed" ? "مهلت تمام" : yours ? "نوبت تو" : "نوبت حریف"}
          </span>
        )}
      </div>

      <div className="home-duel-vs relative z-10">
        <div className="home-duel-fighter">
          <PlayerAvatar
            name={meName}
            avatarKey={meAvatarKey}
            size="sm"
            className="mx-auto rounded-full!"
          />
          <div className="mt-1 text-[10px] font-black text-text">تو</div>
        </div>
        <div className="home-duel-fighter">
          {duel.openSeat ? (
            <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-secondary/45 text-xs font-black text-secondary">
              ?
            </div>
          ) : (
            <PlayerAvatar
              name={duel.opponent}
              avatarKey={duel.opponentAvatarKey}
              size="sm"
              className={`mx-auto rounded-full! ${
                ranked
                  ? "border-rating/60! shadow-[0_0_18px_rgba(145,183,237,0.28)]"
                  : "border-coin/60! shadow-[0_0_18px_rgba(232,196,95,0.28)]"
              }`}
              ring={false}
            />
          )}
          <div
            className={`mx-auto mt-1 max-w-24 text-center text-[10px] font-bold text-secondary ${
              duel.openSeat ? "leading-tight" : "truncate"
            }`}
          >
            {label}
          </div>
        </div>
      </div>

      {duel.phase === "closed" || duel.timeLeft ? (
        <div className="relative z-10 mt-1.5 flex items-center justify-center gap-2 text-[11px] font-bold">
          {duel.phase === "closed" ? (
            <span className="text-text/90">{duel.matchStatus}</span>
          ) : null}
          {duel.timeLeft ? (
            <span className={`inline-flex items-center gap-1 ${urgent ? "text-danger" : "text-secondary"}`}>
              <ClockIcon />
              {duel.timeLeft}
            </span>
          ) : null}
        </div>
      ) : null}

      {yours ? (
        <span className="game-btn-emerald home-cta-pulse relative z-10 mt-2 flex h-11 w-full items-center justify-center text-sm">
          {duel.openSeat ? "بزن نوبت خودت" : "ادامه دوئل"}
        </span>
      ) : duel.openSeat ? (
        <span className="relative z-10 mt-2 flex h-10 w-full items-center justify-center rounded-xl border border-border/60 bg-elevated/80 text-xs font-black text-secondary">
          منتظر حریف
        </span>
      ) : (
        <span className="relative z-10 mt-2 flex h-10 w-full items-center justify-center rounded-xl border border-border/60 bg-elevated/80 text-xs font-black text-secondary">
          مشاهده
        </span>
      )}
    </Link>
  );
}

function DuelRow({ duel }: { duel: LiveTurn }) {
  const yours = duel.phase === "turn";
  const urgent = yours && duel.hoursLeft > 0 && duel.hoursLeft <= 6;
  return (
    <Link
      href={duel.arenaHref}
      onClick={() => {
        if (!yours) return;
        trackProductEvent("home_play_start", {
          cta: "duel_row",
          hadYourTurn: true,
          mode: duel.type,
        });
      }}
      className="flex min-h-11 items-center gap-2 rounded-xl border border-border/55 bg-elevated/35 px-2.5 py-2"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-black text-text">{duelModeLabel(duel)}</span>
        <span className="block truncate text-[10px] font-bold text-secondary">
          {duel.phase === "closed" ? (
            "مهلت به پایان رسید"
          ) : (
            <>
              {yours ? "نوبت تو" : "نوبت حریف"}
              <span className="px-1 text-border">|</span>
              {fighterLabelOf(duel)}
            </>
          )}
        </span>
      </span>
      {duel.timeLeft ? (
        <span
          className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-black ${
            urgent ? "text-danger" : "text-secondary"
          }`}
        >
          <ClockIcon />
          {duel.timeLeft}
        </span>
      ) : null}
      <span
        className={`shrink-0 text-[11px] font-black ${yours ? "text-primary" : "text-secondary"}`}
      >
        {yours ? (duel.openSeat ? "نوبت تو" : "ادامه") : duel.openSeat ? "منتظر" : "مشاهده"}
      </span>
    </Link>
  );
}

function DuelHero({
  yourTurn,
  meName,
  meAvatarKey,
}: {
  yourTurn: LiveTurn[];
  meName: string;
  meAvatarKey: string | null;
}) {
  const sorted = useMemo(
    () =>
      yourTurn.slice().sort((a, b) => {
        const rank = phaseRank(a.phase) - phaseRank(b.phase);
        if (rank !== 0) return rank;
        return a.hoursLeft - b.hoursLeft;
      }),
    [yourTurn],
  );
  const turnCount = sorted.filter((d) => d.phase === "turn").length;
  const waitCount = sorted.filter((d) => d.phase === "wait").length;
  const heading = turnCount > 0 ? "نوبت تو" : waitCount > 0 ? "نوبت حریف" : "مهلت تمام";
  const badgeCount = turnCount > 0 ? turnCount : waitCount > 0 ? waitCount : sorted.length;

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-sm font-black text-text">{heading}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
              turnCount > 0 ? "home-badge-pulse bg-danger text-bg" : "bg-elevated text-secondary"
            }`}
          >
            {faNum(badgeCount)}
          </span>
        </div>
        <Link
          href="/prototype/play"
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-[11px] font-extrabold text-primary"
        >
          مرکز دوئل ←
        </Link>
      </div>

      {sorted[0] ? (
        <DuelFeatured
          duel={sorted[0]}
          meName={meName}
          meAvatarKey={meAvatarKey}
        />
      ) : null}

      {sorted.length > 1 ? (
        <div className="mt-2 space-y-1.5">
          <div className="px-0.5 text-[10px] font-black text-secondary">بقیه مسابقات</div>
          {sorted.slice(1, 3).map((d) => (
            <DuelRow key={d.id} duel={d} />
          ))}
          {sorted.length > 3 ? (
            <Link
              href="/prototype/play"
              className="flex min-h-11 items-center justify-center text-[11px] font-black text-primary"
            >
              {faNum(sorted.length - 3)} مسابقهٔ دیگر در مرکز دوئل
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Secondary panel: modes + optional claim — one card, no green CTAs */
function LobbyExtras({
  showDailyCompact,
  dailyDone,
  dailyMode,
  dailyHref,
  dailyUrgent,
  mission,
  claimable,
  onClaim,
  rating,
  league,
}: {
  showDailyCompact: boolean;
  dailyDone: boolean;
  dailyMode?: string;
  dailyHref: string;
  dailyUrgent?: string | null;
  mission: HomeMission | null;
  claimable: HomeMission | null;
  onClaim: (id: string) => Promise<boolean>;
  rating: number;
  league: string;
}) {
  const pct = mission
    ? Math.min(100, Math.round((mission.progress / Math.max(mission.target, 1)) * 100))
    : 0;

  return (
    <section className="overflow-hidden rounded-[20px] border border-border/55 bg-linear-to-b from-[#1c2a3c]/90 to-[#121c28]/95 shadow-[0_8px_20px_rgba(0,0,0,0.3)]">
      <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
        <span className="text-[10px] font-black tracking-wide text-secondary">بازی‌ها</span>
        <Link
          href="/prototype/rankings2"
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1.5 text-[10px] font-extrabold text-rating"
        >
          <span>رتبه</span>
          <FaAmount value={faNum(rating)} />
          <span>{league}</span>
        </Link>
      </div>

      <div className={`grid gap-0 ${showDailyCompact ? "grid-cols-3" : "grid-cols-3"}`}>
        <Link
          href="/prototype/solo"
          className="border-l border-border/35 px-2 py-3 text-center transition active:bg-primary/5"
        >
          <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-xl border border-primary/35 bg-primary/10 text-primary">
            <ClassicEmblem className="h-4 w-4" />
          </div>
          <div className="text-[11px] font-black text-text">سولو</div>
          <div className="mt-0.5 text-[9px] font-bold text-secondary">تمرین موضوعی</div>
        </Link>

        {showDailyCompact ? (
          <Link
            href={dailyHref}
            className={`border-l border-border/35 px-2 py-3 text-center transition ${
              dailyDone ? "active:bg-coin/5" : "bg-coin/4 active:bg-coin/10"
            }`}
          >
            <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-xl border border-coin/35 bg-coin/10 text-coin">
              ★
            </div>
            <div className="text-[11px] font-black text-text">
              {dailyDone ? "چالش" : modeChip(dailyMode)}
            </div>
            <div
              className={`mt-0.5 text-[9px] font-bold ${
                dailyDone ? "text-secondary" : dailyUrgent ? "text-danger" : "text-coin"
              }`}
            >
              {dailyDone ? "تمام" : dailyUrgent ?? "فقط یک تلاش"}
            </div>
          </Link>
        ) : (
          <Link
            href="/prototype/mystery"
            className="border-l border-border/35 px-2 py-3 text-center transition active:bg-primary/5"
          >
            <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-xl border border-primary/35 bg-primary/10 text-primary">
              ?
            </div>
            <div className="text-[11px] font-black text-text">من کی‌ام؟</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">معما با سرنخ</div>
          </Link>
        )}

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
            {mission ? `${faNum(mission.progress)} از ${faNum(mission.target)}` : "—"}
          </div>
        </Link>
      </div>

      {showDailyCompact && dailyMode !== "mystery" ? (
        <Link
          href="/prototype/mystery"
          className="flex items-center gap-2 border-t border-border/40 px-3 py-2.5 transition active:bg-primary/5"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/35 bg-primary/10 text-[12px] font-black text-primary">
            ?
          </span>
          <span className="flex-1 text-[11px] font-black text-text">من کی‌ام؟</span>
          <span className="text-[10px] font-bold text-secondary">معما با سرنخ ←</span>
        </Link>
      ) : null}

      {claimable ? <ClaimRow mission={claimable} onClaim={onClaim} /> : null}
    </section>
  );
}

function EmptyDuelsInvite({ emphasize }: { emphasize: boolean }) {
  return (
    <Link
      href="/prototype/play"
      onClick={() => {
        const props = { cta: "start_duel", hadYourTurn: false };
        if (emphasize) trackProductEvent("home_primary_click", props);
        trackProductEvent("home_play_start", props);
      }}
      className="block rounded-2xl border border-rating/35 bg-linear-to-b from-[#1c2c3e] to-[#121c28] px-3.5 py-3"
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-rating/40 bg-rating/15 text-rating">
          <SwordsIcon />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-black text-text">دوئل بازی نداری</span>
          <span className="block text-[11px] font-bold text-secondary">یک حریف پیدا کن و مسابقه را شروع کن</span>
        </span>
      </div>
      <span
        className={
          emphasize
            ? "game-btn-emerald flex h-11 w-full items-center justify-center text-sm"
            : "flex h-11 w-full items-center justify-center rounded-xl border border-primary/40 text-sm font-black text-primary"
        }
      >
        شروع دوئل
      </span>
    </Link>
  );
}

type StarterMissionRow = {
  id: string;
  code: string;
  title: string;
  done: boolean;
  claimed: boolean;
  progress: number;
  target: number;
};

type Week1Payload = {
  eligible: boolean;
  claimed: boolean;
  daysSinceSignup: number;
  reward: { xp: number; coin: number; money: number };
  stats: {
    matches: number;
    correctAnswers: number;
    starterClaimed: number;
    starterTotal: number;
    streakBest: number;
    level: number;
    xp: number;
  };
};

/** Compact teaser — details live in the celebrate modal after claim. */
function Week1SummaryCard({
  summary,
  busy,
  onClaim,
}: {
  summary: Week1Payload;
  busy: boolean;
  onClaim: () => void;
}) {
  const { stats, reward } = summary;
  const heroStat =
    stats.matches > 0
      ? { value: faNum(stats.matches), label: "مسابقه" }
      : stats.streakBest > 0
        ? { value: faNum(stats.streakBest), label: "استریک" }
        : { value: faNum(summary.daysSinceSignup), label: "روز" };

  const lootPreview = [
    { kind: "xp" as const, value: reward.xp },
    { kind: "coin" as const, value: reward.coin },
    { kind: "money" as const, value: reward.money },
  ].filter((item) => item.value > 0);

  return (
    <section className="week1-teaser" aria-label="پاداش هفته اول">
      <div className="week1-teaser-emblem" aria-hidden>
        ★
      </div>
      <div className="week1-teaser-body">
        <p className="week1-teaser-kicker">جشن هفته اول</p>
        <p className="week1-teaser-title">پاداش آماده‌ست</p>
        <div className="week1-teaser-loot" aria-label="جایزه‌ها">
          {lootPreview.map((item) => (
            <span key={item.kind} className={`week1-chip is-${item.kind}`}>
              <LootMark kind={item.kind} />
              <FaAmount value={faNum(item.value)} />
            </span>
          ))}
        </div>
        <p className="week1-teaser-stat">
          <FaAmount value={heroStat.value} />
          <span>{heroStat.label}</span>
        </p>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onClaim}
        className="game-btn-gold week1-teaser-cta"
      >
        {busy ? "…" : "دریافت"}
      </button>
    </section>
  );
}

function Week1CelebrateModal({
  summary,
  onDismiss,
}: {
  summary: Week1Payload;
  onDismiss: () => void;
}) {
  const dismissRef = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);
  const { stats, reward } = summary;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    dismissRef.current?.focus();
  }, [mounted]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  const loot = [
    { kind: "xp" as const, value: reward.xp, label: "تجربه" },
    { kind: "coin" as const, value: reward.coin, label: "سکه" },
    { kind: "money" as const, value: reward.money, label: "بودجه" },
  ].filter((item) => item.value > 0);

  const statTiles = [
    { value: stats.matches, label: "مسابقه" },
    { value: stats.correctAnswers, label: "درست" },
    { value: stats.streakBest, label: "استریک" },
    { value: summary.daysSinceSignup, label: "روز" },
  ].filter((s) => s.value > 0);

  if (!mounted) return null;

  return createPortal(
    <div className="week1-modal">
      <button
        type="button"
        className="week1-scrim"
        aria-label="بستن"
        onClick={onDismiss}
      />
      <div
        className="week1-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="week1-title"
      >
        <div className="week1-badge" aria-hidden>
          ★
        </div>
        <p className="week1-kicker">جشن هفته اول</p>
        <h2 id="week1-title" className="week1-title">
          پاداش هفته ثبت شد
        </h2>
        <p className="week1-lead">مسیر شروعت بسته شد · غنیمتت اینه</p>

        {statTiles.length > 0 ? (
          <ul className="week1-stats" aria-label="خلاصه هفته">
            {statTiles.slice(0, 4).map((tile, idx) => (
              <li key={tile.label} style={{ animationDelay: `${80 + idx * 60}ms` }}>
                <span className="week1-stat-value">
                  <FaAmount value={faNum(tile.value)} />
                </span>
                <span className="week1-stat-label">{tile.label}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <ul className="week1-loot">
          {loot.map((item, idx) => (
            <li
              key={item.kind}
              className={`is-${item.kind}`}
              style={{ animationDelay: `${160 + idx * 80}ms` }}
            >
              <LootMark kind={item.kind} />
              <span className="week1-loot-value">
                <FaAmount value={faSigned(item.value)} />
              </span>
              <span className="week1-loot-label">{item.label}</span>
            </li>
          ))}
        </ul>

        <button
          ref={dismissRef}
          type="button"
          className="game-btn-gold week1-cta"
          onClick={onDismiss}
        >
          عالی · بریم بازی
        </button>
      </div>
    </div>,
    document.body,
  );
}

function StarterHome({
  displayName,
  hasProfile,
  hasFavoriteClub,
  favoriteClubSlug,
  starterMissions,
}: {
  displayName: string;
  hasProfile: boolean;
  hasFavoriteClub: boolean;
  favoriteClubSlug: string | null;
  starterMissions: StarterMissionRow[];
}) {
  const steps = [
    { id: "account", label: "ساخت حساب بازیکن", done: true },
    { id: "profile", label: "ساخت پروفایل", done: hasProfile },
    {
      id: "match",
      label: "انجام اولین مسابقه رسمی",
      done: starterMissions.some((m) => m.code === "starter_first_match" && m.done),
    },
    {
      id: "reward",
      label: "دریافت اولین پاداش مسابقه",
      done: starterMissions.some(
        (m) => m.code === "starter_first_match" && m.claimed,
      ),
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const openStarter = starterMissions.filter((m) => !m.claimed).slice(0, 3);
  const firstMatchDone = steps.some((s) => s.id === "match" && s.done);
  const firstRewardReady = starterMissions.some(
    (m) => m.code === "starter_first_match" && m.done && !m.claimed,
  );
  const clubHref = favoriteClubSlug
    ? `/prototype/clubs#${encodeURIComponent(favoriteClubSlug)}`
    : "/prototype/clubs";
  const primaryHref = firstMatchDone
    ? firstRewardReady
      ? "/prototype/missions2"
      : "/prototype/play"
    : "/prototype/arena?mode=solo&first=1";
  const primaryLabel = firstMatchDone
    ? firstRewardReady
      ? "دریافت پاداش اولین مسابقه"
      : "ادامه مسیر شروع"
    : "شروع اولین مسابقه";

  return (
    <section className="relative overflow-hidden rounded-[24px] border border-primary/40 bg-linear-to-b from-[#1a2f28] to-[#121c28] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
      <div className="pointer-events-none absolute -left-10 top-0 h-36 w-36 rounded-full bg-primary/20 blur-3xl" />
      <p className="relative z-10 text-[11px] font-black text-primary">
        {displayName.trim() || "بازیکن"}، خوش اومدی!
      </p>
      <h2 className="relative z-10 mt-1 font-display text-xl font-black text-text">
        {firstMatchDone ? "مسیر شروعت ادامه داره" : "وقت اولین مسابقه‌ست!"}
      </h2>
      <p className="relative z-10 mt-1 text-[12px] font-bold leading-relaxed text-secondary">
        {firstMatchDone
          ? "مأموریت‌های شروع رو تموم کن تا خانهٔ کامل باز بشه."
          : "دانش فوتبالی‌ات رو بسنج و اولین پاداشت رو بگیر."}
      </p>

      <Link
        href={primaryHref}
        onClick={() => {
          const props = {
            cta: firstMatchDone ? "starter_continue" : "first_official",
            hadYourTurn: false,
            source: "starter_home",
          };
          trackProductEvent("home_primary_click", props);
          trackProductEvent("home_play_start", props);
        }}
        className="game-btn-emerald relative z-10 mt-4 flex min-h-12 w-full items-center justify-center text-sm"
      >
        {primaryLabel}
      </Link>

      <div className="relative z-10 mt-4 rounded-2xl border border-border/45 bg-bg/35 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-black text-secondary">مسیر شروع</span>
          <span className="text-[11px] font-black text-primary">
            {faNum(doneCount)} از {faNum(steps.length)}
          </span>
        </div>
        <ul className="space-y-2">
          {steps.map((step) => (
            <li key={step.id} className="flex items-center gap-2 text-[12px] font-bold">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black ${
                  step.done
                    ? "bg-primary text-bg"
                    : "border border-border/60 text-secondary"
                }`}
              >
                {step.done ? "✓" : "·"}
              </span>
              <span className={step.done ? "text-secondary line-through" : "text-text"}>
                {step.label}
              </span>
            </li>
          ))}
        </ul>
        {!hasProfile ? (
          <Link
            href="/prototype/onboarding?next=/prototype/home2"
            className="mt-3 block text-center text-[11px] font-black text-primary"
          >
            تکمیل پروفایل
          </Link>
        ) : hasFavoriteClub ? (
          <Link
            href={clubHref}
            className="mt-3 block text-center text-[11px] font-black text-primary"
          >
            مسیر باشگاه محبوبت
          </Link>
        ) : (
          <Link
            href="/prototype/onboarding?next=/prototype/home2"
            className="mt-3 block text-center text-[11px] font-bold text-secondary"
          >
            انتخاب تیم محبوب (اختیاری)
          </Link>
        )}
      </div>

      {openStarter.length > 0 ? (
        <div className="relative z-10 mt-3 rounded-2xl border border-coin/30 bg-coin/10 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-black text-coin">مأموریت‌های شروع</span>
            <Link href="/prototype/missions2" className="text-[10px] font-bold text-secondary">
              همه
            </Link>
          </div>
          <ul className="space-y-1.5">
            {openStarter.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className={m.done ? "text-primary" : "text-text"}>{m.title}</span>
                <span className="tabular-nums text-secondary">
                  {faNum(m.progress)}/{faNum(m.target)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export default function Home2Client({ initial }: { initial: HomeBootstrap }) {
  const router = useRouter();
  const { player: livePlayer, refresh: refreshLivePlayer } = useLivePlayer();
  const hasServerMine = Boolean(initial.authed && initial.mine);
  const [missions, setMissions] = useState<HomeMission[]>([]);
  const [missionsReady, setMissionsReady] = useState(false);
  const [starterMissions, setStarterMissions] = useState<StarterMissionRow[]>([]);
  const [week1, setWeek1] = useState<Week1Payload | null>(null);
  const [week1Busy, setWeek1Busy] = useState(false);
  const [week1Celebrate, setWeek1Celebrate] = useState<Week1Payload | null>(null);
  const [daily, setDaily] = useState<DailyPayload | null>(() =>
    dailyFromBootstrap(initial.daily),
  );
  const [retention, setRetention] = useState<RetentionPayload | null>(() =>
    initial.retention ? { ...initial.retention } : null,
  );
  const [retentionBusy, setRetentionBusy] = useState(false);
  const [retentionFlash, setRetentionFlash] = useState<string | null>(null);
  const [streakCelebrate, setStreakCelebrate] = useState<StreakCelebrate | null>(
    null,
  );
  const [yourTurn, setYourTurn] = useState<LiveTurn[]>(() =>
    turnsFromMine(initial.mine as MineBootstrap | null),
  );
  const [mineReady, setMineReady] = useState(hasServerMine);
  const [preview, setPreview] = useState<"empty" | "wait" | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const value = new URLSearchParams(window.location.search).get("preview");
    if (value === "empty" || value === "wait") setPreview(value);
  }, []);

  useEffect(() => {
    if (!initial.authed) {
      router.replace("/prototype/login?next=/prototype/home2");
    }
  }, [initial.authed, router]);

  useEffect(() => {
    if (!livePlayer?.needsOnboarding) return;
    try {
      if (sessionStorage.getItem("footballica.onboarding.skip") === "1") return;
    } catch {
      /* ignore */
    }
    router.replace("/prototype/onboarding?next=/prototype/home2");
  }, [livePlayer?.needsOnboarding, router]);

  const applyMine = useCallback((data: MinePayload) => {
    setYourTurn(turnsFromMine(data));
    setMineReady(true);
  }, []);

  const refreshMine = useCallback(async () => {
    try {
      const res = await fetch("/api/duel/mine", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/prototype/login?next=/prototype/home2");
        return;
      }
      const data = (await res.json()) as MinePayload;
      if (!res.ok || !data.ok) {
        setMineReady(true);
        return;
      }
      applyMine(data);
    } catch {
      setMineReady(true);
    }
  }, [applyMine, router]);

  const refreshRetention = useCallback(async () => {
    try {
      const res = await fetch("/api/retention");
      if (res.status === 401) return;
      const data = (await res.json()) as RetentionPayload;
      if (res.ok && data.ok !== false) setRetention(data);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshWeek1 = useCallback(async () => {
    try {
      const res = await fetch("/api/onboarding/week1", { cache: "no-store" });
      if (res.status === 401) {
        setWeek1(null);
        return;
      }
      const data = (await res.json()) as Week1Payload & { ok?: boolean };
      if (!res.ok || !data.ok) {
        setWeek1(null);
        return;
      }
      setWeek1(data.eligible && !data.claimed ? data : null);
    } catch {
      setWeek1(null);
    }
  }, []);

  async function claimWeek1() {
    if (week1Busy || !week1) return;
    setWeek1Busy(true);
    const snapshot = week1;
    try {
      const res = await fetch("/api/onboarding/week1", { method: "POST" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) return;
      setWeek1(null);
      setWeek1Celebrate(snapshot);
      window.dispatchEvent(new Event("footballica-profile-updated"));
      await refreshLivePlayer();
    } finally {
      setWeek1Busy(false);
    }
  }

  const refreshMissions = useCallback(async (opts?: { announce?: boolean }) => {
    const announce = opts?.announce !== false;
    try {
      const res = await fetch("/api/missions", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        claimable?: number;
        daily?: HomeMission[];
        weekly?: HomeMission[];
        starter?: StarterMissionRow[];
      };
      if (!res.ok || !data.ok) {
        setMissions([]);
        setStarterMissions([]);
        setMissionsReady(true);
        if (announce) publishMissionClaimable(0);
        return;
      }
      const items = asHomeMissions(data.daily, data.weekly);
      setMissions(items);
      setStarterMissions(
        (data.starter ?? []).map((m) => ({
          id: m.id,
          code: m.code,
          title: m.title,
          done: Boolean(m.done),
          claimed: Boolean(m.claimed),
          progress: m.progress,
          target: m.target,
        })),
      );
      setMissionsReady(true);
      const claimableCount =
        typeof data.claimable === "number"
          ? data.claimable
          : items.filter((m) => m.done && !m.claimed).length;
      if (announce) publishMissionClaimable(claimableCount);
    } catch {
      setMissionsReady(true);
    }
  }, []);

  // After account switch in the same browser, refetch mine for the new user id.
  useEffect(() => {
    if (!livePlayer?.id) return;
    void refreshMine();
    void refreshRetention();
    void refreshMissions();
    void refreshWeek1();
  }, [livePlayer?.id, refreshMine, refreshRetention, refreshMissions, refreshWeek1]);

  useEffect(() => {
    const onUpdated = () => {
      // Quiet refresh — avoid re-emitting and looping with PhoneShell / missions page.
      void refreshMissions({ announce: false });
    };
    window.addEventListener("footballica-missions-updated", onUpdated);
    window.addEventListener("footballica-missions-claimed", onUpdated);
    return () => {
      window.removeEventListener("footballica-missions-updated", onUpdated);
      window.removeEventListener("footballica-missions-claimed", onUpdated);
    };
  }, [refreshMissions]);

  useEffect(() => {
    // Soft refresh after SSR paint; immediate fetch when no server data.
    const id = window.setTimeout(() => {
      void refreshMine();
      if (!initial.retention) void refreshRetention();
      if (!initial.daily) {
        void (async () => {
          try {
            const res = await fetch("/api/daily");
            if (res.status === 401) return;
            const data = (await res.json()) as DailyPayload;
            if (res.ok && data.ok) setDaily(data);
          } catch {
            /* offline */
          }
        })();
      }
    }, hasServerMine ? 12_000 : 0);
    return () => window.clearTimeout(id);
  }, [hasServerMine, initial.daily, initial.retention, refreshMine, refreshRetention]);

  async function postRetention(action: "checkin" | "comeback") {
    if (retentionBusy) return;
    setRetentionBusy(true);
    setRetentionFlash(null);
    try {
      const res = await fetch("/api/retention", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reward?: { xp: number; coin: number; money?: number; fan?: number };
        streak?: number;
        streakBest?: number;
      };
      if (!res.ok || !data.ok) {
        setRetentionFlash(data.error || "ناموفق");
        return;
      }
      const xp = data.reward?.xp ?? 0;
      const coin = data.reward?.coin ?? 0;
      if (action === "checkin") {
        setStreakCelebrate({
          streak: data.streak ?? retention?.streak ?? 1,
          streakBest: data.streakBest ?? retention?.streakBest ?? data.streak ?? 1,
          reward: {
            xp,
            coin,
            money: data.reward?.money ?? 0,
            fan: data.reward?.fan ?? 0,
          },
        });
        setRetentionFlash(null);
      } else {
        setRetentionFlash(`جایزه برگشت دریافت شد، ${faNum(xp)} تجربه`);
      }
      window.dispatchEvent(new Event("footballica-profile-updated"));
      await Promise.all([refreshRetention(), refreshLivePlayer()]);
    } catch {
      setRetentionFlash("خطای شبکه");
    } finally {
      setRetentionBusy(false);
    }
  }

  const comeback = retention?.comeback?.available ? retention.comeback : null;
  const showComeback = Boolean(comeback) && preview == null;

  const shownDuels =
    preview === "empty"
      ? []
      : preview === "wait"
        ? yourTurn.map((d) =>
            d.phase === "closed"
              ? d
              : {
                  ...d,
                  phase: "wait" as const,
                  matchStatus: d.matchStatus.replace("نوبت تو", "نوبت حریف"),
                  arenaHref: `/prototype/waiting?matchId=${d.id}`,
                },
          )
        : yourTurn;
  const hasDuels = shownDuels.length > 0;
  const showStarter = Boolean(initial.starter && !hasDuels && preview !== "wait");

  const claimable = useMemo(
    () => (missionsReady ? pickClaimableMission(missions) : null),
    [missions, missionsReady],
  );

  const activeMission = useMemo(
    () => (missionsReady ? pickFocusMission(missions) : null),
    [missions, missionsReady],
  );

  async function handleClaim(id: string) {
    const res = await fetch("/api/missions/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ missionId: id }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) return false;
    await Promise.all([refreshMissions({ announce: true }), refreshLivePlayer()]);
    window.dispatchEvent(new Event("footballica-profile-updated"));
    return true;
  }

  return (
    <div className="space-y-3">
      {preview ? (
        <p className="rounded-lg border border-coin/30 bg-coin/10 px-2 py-1 text-center text-[10px] font-black text-coin">
          پیش‌نمایش {preview === "empty" ? "بدون دوئل" : "نوبت حریف"}
        </p>
      ) : null}
      <RetentionStrip
        retention={retention}
        busy={retentionBusy}
        flash={showComeback || streakCelebrate ? null : retentionFlash}
        quietCheckIn={shownDuels.some((d) => d.phase === "turn")}
        onCheckIn={() => void postRetention("checkin")}
      />
      {showComeback && comeback ? (
        <ComebackModal
          gapDays={comeback.gapDays}
          reward={comeback.reward}
          busy={retentionBusy}
          flash={retentionFlash}
          onClaim={() => void postRetention("comeback")}
        />
      ) : null}
      {streakCelebrate && !showComeback ? (
        <StreakCheckInModal
          streak={streakCelebrate.streak}
          streakBest={streakCelebrate.streakBest}
          reward={streakCelebrate.reward}
          onDismiss={() => setStreakCelebrate(null)}
        />
      ) : null}

      {!mineReady ? (
        <div className="h-44 animate-pulse rounded-3xl border border-border/40 bg-elevated/40" aria-hidden />
      ) : hasDuels ? (
        <DuelHero
          yourTurn={shownDuels}
          meName={livePlayer?.displayName?.trim() || "بازیکن"}
          meAvatarKey={livePlayer?.avatarKey ?? null}
        />
      ) : showStarter ? (
        <StarterHome
          displayName={livePlayer?.displayName?.trim() || "بازیکن"}
          hasProfile={initial.hasProfile || !livePlayer?.needsOnboarding}
          hasFavoriteClub={Boolean(initial.favoriteClubSlug)}
          favoriteClubSlug={initial.favoriteClubSlug}
          starterMissions={starterMissions}
        />
      ) : (
        <DailyHero
          daily={daily}
          pulse
          onPlay={() => {
            const props = { cta: "daily", hadYourTurn: false };
            trackProductEvent("home_primary_click", props);
            trackProductEvent("home_play_start", props);
          }}
        />
      )}

      {!showStarter ? (
        <LobbyExtras
          showDailyCompact={hasDuels}
          dailyDone={Boolean(daily?.completed)}
          dailyMode={daily?.rotation?.mode}
          dailyHref={dailyPlayHref(daily)}
          dailyUrgent={daily?.completed ? null : hoursLeftLabel(daily?.resetsAt)}
          mission={activeMission}
          claimable={claimable}
          onClaim={handleClaim}
          rating={livePlayer?.ratingClassic ?? 1000}
          league={livePlayer?.leagueFa ?? livePlayer?.league ?? "—"}
        />
      ) : null}

      {week1 ? (
        <Week1SummaryCard
          summary={week1}
          busy={week1Busy}
          onClaim={() => void claimWeek1()}
        />
      ) : null}
      {week1Celebrate ? (
        <Week1CelebrateModal
          summary={week1Celebrate}
          onDismiss={() => setWeek1Celebrate(null)}
        />
      ) : null}

      {!hasDuels && mineReady && !showStarter ? (
        <EmptyDuelsInvite
          emphasize={Boolean(daily?.completed) && !week1 && !week1Celebrate}
        />
      ) : null}
    </div>
  );
}
