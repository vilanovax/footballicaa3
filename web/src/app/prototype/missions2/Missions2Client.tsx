"use client";

/**
 * Missions board. Cap the first screen at 3 active rows.
 * Claimables first, then least remaining work.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MissionsBootstrap } from "@/lib/player-bootstrap";
import { faNum, NUM_FA_CLASS } from "@/lib/fa-num";
import { CoinIcon, MoneyIcon, XpIcon } from "@/components/prototype/CurrencyIcon";
import { formatPeriodResetRemaining } from "@/lib/mission-period";

type MissionItem = {
  id: string;
  code: string;
  title: string;
  hint: string;
  period: "daily" | "weekly" | "starter";
  metric?: string;
  progress: number;
  target: number;
  xp: number;
  coin: number;
  money: number;
  done: boolean;
  claimed: boolean;
};

type MissionState = "claimable" | "active" | "claimed";
type MissionKind = "ranked" | "classic" | "tactical" | "category" | "play";

const ACTIVE_VISIBLE = 3;

function getState(m: MissionItem): MissionState {
  const done = Boolean(m.done || m.progress >= m.target);
  if (done && !m.claimed) return "claimable";
  if (done && m.claimed) return "claimed";
  return "active";
}

function remainingWork(m: MissionItem) {
  return Math.max(0, m.target - m.progress);
}

function sortMissions(list: MissionItem[]) {
  const rank: Record<MissionState, number> = { claimable: 0, active: 1, claimed: 2 };
  return [...list].sort((a, b) => {
    const diff = rank[getState(a)] - rank[getState(b)];
    if (diff !== 0) return diff;
    const rem = remainingWork(a) - remainingWork(b);
    if (rem !== 0) return rem;
    return a.target - b.target;
  });
}

const METRIC_PLAY: Record<string, { href: string; label: string }> = {
  ranked_match: { href: "/prototype/arena?mode=ranked", label: "دوئل رتبه‌ای" },
  ranked_win: { href: "/prototype/arena?mode=ranked", label: "دوئل رتبه‌ای" },
  classic_match: { href: "/prototype/arena?mode=solo", label: "سولو" },
  solo_score_ge: { href: "/prototype/arena?mode=solo", label: "سولو" },
  tactical_match: { href: "/prototype/arena?mode=tactical", label: "دوئل تاکتیک" },
  mystery_match: { href: "/prototype/mystery", label: "من کی‌ام؟" },
  daily_challenge: { href: "/prototype/arena?mode=daily", label: "چالش امروز" },
  higher_match: { href: "/prototype/arena?mode=higher", label: "بیشتر کمتر" },
  speed_match: { href: "/prototype/arena?mode=speed", label: "سرعت" },
  survival_match: { href: "/prototype/arena?mode=survival", label: "بقا" },
  streak_match: { href: "/prototype/arena?mode=streak", label: "استریک" },
  marathon_match: { href: "/prototype/arena?mode=marathon", label: "ماراتن" },
  penalty_match: { href: "/prototype/arena?mode=penalty", label: "پنالتی" },
  missing_match: { href: "/prototype/arena?mode=missing", label: "جاافتاده" },
  kit_match: { href: "/prototype/arena?mode=kit", label: "کیت" },
  logo_match: { href: "/prototype/arena?mode=logo", label: "لوگو" },
  silhouette_match: { href: "/prototype/arena?mode=silhouette", label: "سیلوئت" },
  stadium_match: { href: "/prototype/arena?mode=stadium", label: "ورزشگاه" },
  career_match: { href: "/prototype/arena?mode=career", label: "کارنامه" },
  vision_match: { href: "/prototype/arena?mode=vision", label: "دید" },
  content_mode_match: { href: "/prototype/play", label: "بازی جدید" },
  correct_answers: { href: "/prototype/play", label: "بازی جدید" },
  category_correct: { href: "/prototype/arena?mode=solo", label: "سولو" },
  category_round_win: { href: "/prototype/arena?mode=tactical", label: "دوئل تاکتیک" },
  duel_match: { href: "/prototype/play", label: "دوئل" },
  favorite_club: {
    href: "/prototype/favorite-team?next=/prototype/missions2",
    label: "انتخاب تیم",
  },
  return_day: { href: "/prototype/home2", label: "خانه" },
};

function missionKind(mission: MissionItem): MissionKind {
  const metric = mission.metric ?? "";
  if (
    metric === "tactical_match" ||
    metric === "category_round_win" ||
    metric.startsWith("category_round_win:") ||
    /tactical|تاکتیک/i.test(`${mission.code} ${mission.title}`)
  ) {
    return "tactical";
  }
  if (
    metric === "category_correct" ||
    metric.startsWith("category_correct:") ||
    /category|دسته|جام جهانی|فوتبال ایران/i.test(`${mission.code} ${mission.title} ${mission.hint}`)
  ) {
    return "category";
  }
  const blob = `${mission.code} ${mission.title} ${mission.hint}`;
  if (/ranked|رتبه/i.test(blob)) return "ranked";
  if (/classic|solo|سولو|کلاسیک/i.test(blob)) return "classic";
  return "play";
}

function isCategoryRoundWin(mission: MissionItem) {
  const metric = mission.metric ?? "";
  return metric === "category_round_win" || metric.startsWith("category_round_win:");
}

function categorySlugFromMetric(metric: string, prefix: string) {
  if (!metric.startsWith(prefix)) return "";
  return metric.slice(prefix.length).trim();
}

/** Deep-link into the matching mode — skip the generic play hub when we can. */
function playRouteFor(mission: MissionItem) {
  const metric = mission.metric ?? "";
  const correctSlug = categorySlugFromMetric(metric, "category_correct:");
  if (correctSlug) {
    return {
      href: `/prototype/arena?mode=solo&cat=${encodeURIComponent(correctSlug)}`,
      label: "سولو",
    };
  }
  const roundSlug = categorySlugFromMetric(metric, "category_round_win:");
  if (roundSlug) {
    return {
      href: `/prototype/arena?mode=tactical&cat=${encodeURIComponent(roundSlug)}`,
      label: "دوئل تاکتیک",
    };
  }
  const fromMetric = METRIC_PLAY[metric];
  if (fromMetric) return fromMetric;

  const kind = missionKind(mission);
  if (kind === "ranked") return METRIC_PLAY.ranked_match!;
  if (kind === "classic") return METRIC_PLAY.classic_match!;
  if (kind === "tactical") return METRIC_PLAY.tactical_match!;
  if (kind === "category") {
    return isCategoryRoundWin(mission)
      ? METRIC_PLAY.category_round_win!
      : METRIC_PLAY.category_correct!;
  }
  return { href: "/prototype/play", label: "بازی جدید" };
}

function playHrefFor(mission: MissionItem) {
  return playRouteFor(mission).href;
}

function playLabelFor(mission: MissionItem) {
  return playRouteFor(mission).label;
}

function kindBadge(mission: MissionItem) {
  const kind = missionKind(mission);
  if (kind === "tactical") return { label: "تاکتیک", className: "border-primary/40 bg-primary/15 text-primary" };
  if (kind === "category") {
    return isCategoryRoundWin(mission)
      ? { label: "تاکتیک", className: "border-primary/40 bg-primary/15 text-primary" }
      : { label: "موضوع", className: "border-coin/40 bg-coin/15 text-coin" };
  }
  if (kind === "ranked") return { label: "رتبه‌ای", className: "border-rating/40 bg-rating/15 text-rating" };
  return null;
}

function FaAmount({ value }: { value: string }) {
  return (
    <span dir="ltr" className={`${NUM_FA_CLASS} inline-block px-0.5`}>
      {value}
    </span>
  );
}

function rewardLine(m: MissionItem) {
  return (
    <span
      className="inline-flex flex-wrap items-center gap-x-1.5"
      aria-label={[
        `${faNum(m.xp)} تجربه`,
        m.coin > 0 ? `${faNum(m.coin)} سکه` : "",
        m.money > 0 ? `${faNum(m.money)} پول` : "",
      ]
        .filter(Boolean)
        .join("، ")}
    >
      <span className="reward-mark">
        <XpIcon />
        <FaAmount value={faNum(m.xp)} />
      </span>
      {m.coin > 0 ? (
        <span className="reward-mark">
          <CoinIcon />
          <FaAmount value={faNum(m.coin)} />
        </span>
      ) : null}
      {m.money > 0 ? (
        <span className="reward-mark">
          <MoneyIcon />
          <FaAmount value={faNum(m.money)} />
        </span>
      ) : null}
    </span>
  );
}

function hintIsUseful(title: string, hint: string) {
  if (!hint.trim()) return false;
  if (hint === "سولو یا دوئل دوستانه") return false;
  const t = title.replace(/\s+/g, "");
  const h = hint.replace(/\s+/g, "");
  if (!h) return false;
  if (t.includes(h) || h.includes(t)) return false;
  const bare = h.replace(/^[۰-۹0-9]+/, "");
  if (bare.length >= 5 && t.includes(bare.slice(0, Math.min(8, bare.length)))) return false;
  if (bare && t.includes(bare)) return false;
  return true;
}

/** Titles in DB still mix English mode names. */
function displayTitle(title: string) {
  return title
    .replace(/\bClassic\b/gi, "کلاسیک")
    .replace(/\bVision\b/gi, "دید")
    .replace(/\bRanked\b/gi, "رتبه‌ای")
    .replace(/\bSolo\b/gi, "سولو")
    .replace(/\bTactical\b/gi, "تاکتیک");
}

function publishClaimable(count: number) {
  try {
    window.dispatchEvent(
      new CustomEvent("footballica-missions-updated", { detail: { claimable: count } }),
    );
  } catch {
    /* ignore */
  }
}

function ClaimListRow({ mission }: { mission: MissionItem }) {
  return (
    <div className="border-b border-coin/15 py-1.5 last:border-b-0">
      <div className="truncate text-[12px] font-black leading-tight text-text">
        {mission.title}
      </div>
      <div className="truncate text-[12px] font-bold text-coin">{rewardLine(mission)}</div>
    </div>
  );
}

function ClaimVault({
  items,
  busy,
  onClaimOne,
  onClaimAll,
}: {
  items: MissionItem[];
  busy: boolean;
  onClaimOne: (id: string) => void;
  onClaimAll: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const totals = useMemo(
    () =>
      items.reduce(
        (acc, m) => {
          acc.xp += m.xp;
          acc.coin += m.coin;
          acc.money += m.money;
          return acc;
        },
        { xp: 0, coin: 0, money: 0 },
      ),
    [items],
  );

  if (items.length === 0) return null;

  // One ready reward: single CTA, no competing row buttons.
  if (items.length === 1) {
    const only = items[0]!;
    return (
      <section
        className="flex items-center gap-2 overflow-hidden rounded-2xl border border-coin/45 bg-gradient-to-b from-coin/18 to-coin/[0.04] px-3 py-2.5 shadow-[0_0_20px_rgba(232,196,95,0.12)]"
        aria-label="جایزه‌های آماده"
      >
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12px] font-black leading-tight text-text">
            {only.title}
          </div>
          <div className="mt-0.5 truncate text-[12px] font-bold text-coin">
            {rewardLine(only)}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => onClaimOne(only.id)}
          className="game-btn-gold h-9 shrink-0 px-3 text-[11px] disabled:opacity-60"
        >
          دریافت
        </button>
      </section>
    );
  }

  // Several ready rewards: one «دریافت همه» — list is read-only.
  const preview = expanded ? items : items.slice(0, 2);
  const hidden = Math.max(0, items.length - preview.length);

  return (
    <section
      className="overflow-hidden rounded-2xl border border-coin/45 bg-gradient-to-b from-coin/18 to-coin/[0.04] shadow-[0_0_20px_rgba(232,196,95,0.12)]"
      aria-label="جایزه‌های آماده"
    >
      <div className="flex items-center gap-2 border-b border-coin/25 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-black tracking-wide text-coin">
            <FaAmount value={faNum(items.length)} />
            <span className="ms-1">جایزه آماده</span>
          </div>
          <div
            className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] font-bold text-secondary"
            aria-label={
              totals.coin > 0
                ? `مجموع ${faNum(totals.xp)} تجربه و ${faNum(totals.coin)} سکه`
                : `مجموع ${faNum(totals.xp)} تجربه`
            }
          >
            <span>مجموع</span>
            <span className="reward-mark">
              <XpIcon />
              <FaAmount value={faNum(totals.xp)} />
            </span>
            {totals.coin > 0 ? (
              <span className="reward-mark">
                <CoinIcon />
                <FaAmount value={faNum(totals.coin)} />
              </span>
            ) : null}
            {totals.money > 0 ? (
              <span className="reward-mark">
                <MoneyIcon />
                <FaAmount value={faNum(totals.money)} />
              </span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClaimAll}
          className="game-btn-gold h-9 shrink-0 px-3 text-[11px] disabled:opacity-60"
        >
          دریافت همه
        </button>
      </div>
      <p className="px-3 pt-1.5 text-[10px] font-bold text-secondary">
        جایزه‌های آمادهٔ شروع، روزانه و هفتگی با هم دریافت می‌شوند.
      </p>

      <div className="px-3 py-1">
        {preview.map((m) => (
          <ClaimListRow key={m.id} mission={m} />
        ))}
      </div>

      {items.length > 2 ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-center border-t border-coin/20 py-1.5 text-[10px] font-black text-coin/90"
        >
          {expanded ? (
            "بستن"
          ) : (
            <>
              +
              <FaAmount value={faNum(hidden)} />
              <span className="ms-1">جایزه دیگر</span>
            </>
          )}
        </button>
      ) : null}
    </section>
  );
}

function ActiveRow({
  mission,
  loudPlay,
}: {
  mission: MissionItem;
  loudPlay: boolean;
}) {
  const pct = Math.min(100, Math.round((mission.progress / Math.max(mission.target, 1)) * 100));
  const badge = kindBadge(mission);
  const title = displayTitle(mission.title);
  const showHint = hintIsUseful(title, mission.hint);
  const rem = remainingWork(mission);
  const label = playLabelFor(mission);
  const showBadge = Boolean(badge) && !title.includes(badge!.label);

  return (
    <Link
      href={playHrefFor(mission)}
      className={`block rounded-xl border px-3 py-2.5 transition active:scale-[0.99] ${
        loudPlay ? "border-primary/45 bg-primary/10" : "border-border/45 bg-bg/30"
      }`}
    >
      <div className="flex items-start gap-2">
        <h3 className="min-w-0 flex-1 text-[12px] font-black leading-snug text-text">{title}</h3>
        {showBadge ? (
          <span
            className={`mt-0.5 shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-black ${badge!.className}`}
          >
            {badge!.label}
          </span>
        ) : null}
        <span className="mt-0.5 shrink-0 rounded-md bg-bg/70 px-2 py-1 text-[13px] font-black text-text">
          <FaAmount value={faNum(mission.progress)} />
          <span className="mx-0.5">از</span>
          <FaAmount value={faNum(mission.target)} />
        </span>
      </div>

      {showHint ? (
        <p className="mt-1 truncate text-[12px] font-bold text-secondary">{mission.hint}</p>
      ) : rem > 0 && rem <= 3 && mission.progress > 0 ? (
        <p className="mt-1 truncate text-[12px] font-bold text-primary">
          فقط <FaAmount value={faNum(rem)} /> تا تکمیل
        </p>
      ) : null}

      {mission.progress > 0 ? (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-bg">
          <div
            className={`h-full rounded-full ${
              missionKind(mission) === "category" && !isCategoryRoundWin(mission)
                ? "bg-coin"
                : "bg-primary"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[12px] font-bold text-secondary">
          {rewardLine(mission)}
        </span>
        <span
          className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-[12px] font-black ${
            loudPlay
              ? "bg-primary/20 text-primary"
              : "border border-border/55 bg-elevated/50 text-text"
          }`}
        >
          {label} ←
        </span>
      </div>
    </Link>
  );
}

export default function Missions2Client({ initial }: { initial: MissionsBootstrap }) {
  const router = useRouter();
  const seeded = initial.authed;
  const [tab, setTab] = useState<"starter" | "daily" | "weekly">("daily");
  const [daily, setDaily] = useState<MissionItem[]>(() => initial.daily as MissionItem[]);
  const [weekly, setWeekly] = useState<MissionItem[]>(() => initial.weekly as MissionItem[]);
  const [starter, setStarter] = useState<MissionItem[]>(
    () => (initial.starter as MissionItem[]) ?? [],
  );
  const [showClaimed, setShowClaimed] = useState(false);
  const [showAllActive, setShowAllActive] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!seeded);
  const [resetLabel, setResetLabel] = useState("");

  useEffect(() => {
    if (!initial.authed) {
      router.replace("/prototype/login?next=/prototype/missions2");
    }
  }, [initial.authed, router]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/missions");
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        claimable?: number;
        daily?: MissionItem[];
        weekly?: MissionItem[];
        starter?: MissionItem[];
      };
      if (res.status === 401) {
        router.push("/prototype/login");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "بارگذاری مأموریت ناموفق");
        return;
      }
      setError("");
      setDaily(data.daily ?? []);
      setWeekly(data.weekly ?? []);
      setStarter(data.starter ?? []);
      const claimable =
        typeof data.claimable === "number"
          ? data.claimable
          : [
              ...(data.daily ?? []),
              ...(data.weekly ?? []),
              ...(data.starter ?? []),
            ].filter((m) => m.done && !m.claimed).length;
      publishClaimable(claimable);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const delay = seeded ? 20_000 : 0;
    const id = window.setTimeout(() => {
      void refresh();
    }, delay);
    return () => window.clearTimeout(id);
  }, [refresh, seeded]);

  useEffect(() => {
    const seedClaimable = [
      ...(initial.daily as MissionItem[]),
      ...(initial.weekly as MissionItem[]),
      ...((initial.starter as MissionItem[]) ?? []),
    ].filter((m) => getState(m) === "claimable").length;
    if (seeded) publishClaimable(seedClaimable);
  }, [initial.daily, initial.weekly, initial.starter, seeded]);

  useEffect(() => {
    if (tab === "starter") {
      setResetLabel("مادام‌العمر · یک‌بار");
      return;
    }
    const tick = () => setResetLabel(formatPeriodResetRemaining(tab, new Date(), faNum));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [tab]);

  const [starterTabSeeded, setStarterTabSeeded] = useState(false);
  useEffect(() => {
    if (starterTabSeeded || starter.length === 0) return;
    if (starter.some((m) => getState(m) !== "claimed")) setTab("starter");
    setStarterTabSeeded(true);
  }, [starter, starterTabSeeded]);

  const source = tab === "starter" ? starter : tab === "daily" ? daily : weekly;
  const items = useMemo(() => sortMissions(source), [source]);
  // Claim vault spans all tabs — «دریافت همه» credits starter+daily+weekly.
  const claimable = useMemo(
    () =>
      [...starter, ...daily, ...weekly].filter((m) => getState(m) === "claimable"),
    [starter, daily, weekly],
  );
  const active = useMemo(() => items.filter((m) => getState(m) === "active"), [items]);
  const claimed = useMemo(
    () => items.filter((m) => getState(m) === "claimed"),
    [items],
  );

  const visibleActive = showAllActive ? active : active.slice(0, ACTIVE_VISIBLE);
  const hiddenActive = Math.max(0, active.length - visibleActive.length);

  const hasClaim = claimable.length > 0;
  const nearestId = !hasClaim ? active[0]?.id ?? null : null;

  async function claimOne(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/missions/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missionId: id }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "دریافت جایزه ناموفق");
        return;
      }
      await refresh();
      window.dispatchEvent(new Event("footballica-profile-updated"));
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  async function claimAll() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/missions/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "دریافت همه ناموفق");
        return;
      }
      await refresh();
      // Header wallet + mission dot — claim credits XP/coin/money immediately.
      window.dispatchEvent(new Event("footballica-profile-updated"));
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2.5 pb-2">
      <div className="px-0.5">
        <h1 className="text-base font-black text-text">مأموریت‌ها</h1>
        <p className="text-[11px] font-bold text-secondary">
          {loading
            ? "بارگذاری…"
            : hasClaim
              ? "اول جوایز، بعد بازی"
              : active.length > 0
                ? "یک بازی دیگر تا جایزه بعدی"
                : "تمام شد"}
        </p>
      </div>

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      <div
        className={`grid gap-1 rounded-xl border border-border/50 bg-bg/40 p-1 ${
          starter.length > 0 ? "grid-cols-3" : "grid-cols-2"
        }`}
        role="tablist"
      >
        {starter.length > 0 ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "starter"}
            onClick={() => {
              setTab("starter");
              setShowClaimed(false);
              setShowAllActive(false);
            }}
            className={`min-h-11 rounded-lg text-sm font-black ${
              tab === "starter" ? "bg-primary text-bg" : "text-secondary"
            }`}
          >
            شروع
            {starter.filter((m) => getState(m) === "claimable").length > 0 ? (
              <span className="ms-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-bg/25 px-1 text-[9px]">
                {faNum(starter.filter((m) => getState(m) === "claimable").length)}
              </span>
            ) : null}
          </button>
        ) : null}
        <button
          type="button"
          role="tab"
          aria-selected={tab === "daily"}
          onClick={() => {
            setTab("daily");
            setShowClaimed(false);
            setShowAllActive(false);
          }}
          className={`min-h-11 rounded-lg text-sm font-black ${
            tab === "daily" ? "bg-primary text-bg" : "text-secondary"
          }`}
        >
          روزانه
          {daily.filter((m) => getState(m) === "claimable").length > 0 ? (
            <span className="ms-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-bg/25 px-1 text-[9px]">
              {faNum(daily.filter((m) => getState(m) === "claimable").length)}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "weekly"}
          onClick={() => {
            setTab("weekly");
            setShowClaimed(false);
            setShowAllActive(false);
          }}
          className={`min-h-11 rounded-lg text-sm font-black ${
            tab === "weekly" ? "bg-coin text-[#1A1405]" : "text-secondary"
          }`}
        >
          هفتگی
          {weekly.filter((m) => getState(m) === "claimable").length > 0 ? (
            <span className="ms-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-bg/20 px-1 text-[9px]">
              {faNum(weekly.filter((m) => getState(m) === "claimable").length)}
            </span>
          ) : null}
        </button>
      </div>

      {resetLabel ? (
        <p className="px-0.5 text-[12px] font-bold text-secondary">{resetLabel}</p>
      ) : null}

      <ClaimVault
        items={claimable}
        busy={busy}
        onClaimOne={(id) => void claimOne(id)}
        onClaimAll={() => void claimAll()}
      />

      <section className="space-y-1.5" aria-label="مأموریت‌های فعال">
        {active.length > 0 ? (
          <h2 className="px-0.5 text-[12px] font-black tracking-wide text-secondary">
            نزدیک‌ترین‌ها
          </h2>
        ) : null}

        {visibleActive.map((m) => (
          <ActiveRow key={m.id} mission={m} loudPlay={m.id === nearestId} />
        ))}

        {active.length > ACTIVE_VISIBLE ? (
          <button
            type="button"
            onClick={() => setShowAllActive((v) => !v)}
            className="flex w-full items-center justify-center rounded-xl border border-border/45 bg-bg/30 py-2.5 text-[12px] font-black text-text"
          >
            {showAllActive ? (
              "جمع کردن لیست"
            ) : (
              <>
                نمایش بقیه
                <span className="mx-1 text-border" aria-hidden>
                  |
                </span>
                +
                <FaAmount value={faNum(hiddenActive)} />
              </>
            )}
          </button>
        ) : null}

        {!loading && claimable.length === 0 && active.length === 0 ? (
          <div className="rounded-2xl border border-border/45 bg-bg/30 px-4 py-5 text-center text-sm font-bold text-secondary">
            مأموریت بازی‌ای نمانده
          </div>
        ) : null}
      </section>

      {claimed.length > 0 ? (
        <div>
          <button
            type="button"
            onClick={() => setShowClaimed((v) => !v)}
            className="flex w-full items-center justify-between px-0.5 py-1 text-[10px] font-black text-secondary/80"
          >
            <span>
              دریافت‌شده (
              <FaAmount value={faNum(claimed.length)} />)
            </span>
            <span>{showClaimed ? "بستن" : "نمایش"}</span>
          </button>
          {showClaimed ? (
            <div className="max-h-28 overflow-y-auto rounded-xl border border-border/40 bg-bg/25 px-2.5 py-1">
              {claimed.map((m) => (
                <div key={m.id} className="flex items-center gap-2 py-1 opacity-55">
                  <span className="text-[10px] font-black text-primary">✓</span>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-secondary">
                    {m.title}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
