"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  DarkButton,
  EmeraldButton,
  GoldButton,
} from "@/components/prototype/ui";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import { BadgeMedal } from "@/components/prototype/BadgeMedal";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { faNum, faPercent, faRatio, faSigned } from "@/lib/fa-num";
import { CoinIcon, FanIcon, MoneyIcon, XpIcon } from "@/components/prototype/CurrencyIcon";
import { completeSoloMatchClient } from "@/lib/solo-complete-client";

function shortBadgeTitle(titleFa: string) {
  return titleFa.split("·").pop()?.trim() || titleFa;
}

function useCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

function Stars({ filled }: { filled: number }) {
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`${filled} از ۳ ستاره`}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`text-xl leading-none ${
            i < filled
              ? "scale-110 text-coin drop-shadow-[0_0_10px_rgba(232,196,95,0.7)]"
              : "text-border opacity-40"
          }`}
        >
          ★
        </span>
      ))}
    </div>
  );
}

function ConfettiBurst() {
  const bits = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        id: i,
        left: 8 + ((i * 17) % 84),
        delay: (i % 6) * 0.07,
        dur: 1.1 + (i % 5) * 0.15,
        color: ["#69DDA0", "#E8C45F", "#91B7ED", "#C4ADF2", "#EBA65A"][i % 5],
        size: 4 + (i % 4),
      })),
    [],
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {bits.map((b) => (
        <span
          key={b.id}
          className="result-confetti absolute top-0 rounded-sm"
          style={{
            left: `${b.left}%`,
            width: b.size,
            height: b.size * 1.4,
            background: b.color,
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.dur}s`,
          }}
        />
      ))}
    </div>
  );
}

type Outcome = "win" | "loss" | "draw" | "solo" | "pending";

type TacticRoundRow = {
  index: number;
  categoryTitle: string;
  categorySlug?: string;
  correct0: number;
  correct1: number;
  correctYou?: number;
  correctOpp?: number;
  goalSeat: number | null;
  youWon?: boolean;
  draw?: boolean;
};

type MissionChip = {
  code: string;
  title: string;
  progress: number;
  target: number;
  done: boolean;
  claimed: boolean;
};

type ServerMatchResult = {
  ok?: boolean;
  error?: string;
  matchId?: string;
  kind?: string;
  status?: string;
  mode?: string;
  club?: boolean;
  categorySlug?: string | null;
  clubTitleFa?: string | null;
  score?: number;
  correctCount?: number;
  total?: number;
  rewards?: { xp?: number; coin?: number; money?: number; fan?: number } | null;
  recordUpdated?: boolean;
  best?: number | null;
  elo?: { before: number; delta: number; after: number } | null;
  clubPath?: {
    khan: number;
    correctCount: number;
    attemptCount: number;
    wrongCount: number;
    maxWrongs?: number;
    livesLeft?: number;
    clearedKhans: number;
    currentKhan: number;
    completed: boolean;
    clearedThisRun: boolean;
    clubTitleFa?: string | null;
    newlyUnlocked: { code: string; titleFa: string; khan: number }[];
    prizeBadge?: { code: string; titleFa: string; khan: number } | null;
    nextBadge?: { code: string; titleFa: string; khan: number } | null;
  } | null;
};

type DuelResultState = {
  ok?: boolean;
  match?: { status: string; kind: string; isBotMatch: boolean; ruleVersion?: string };
  score?: number;
  correctCount?: number;
  finished?: boolean;
  waitingForOpponent?: boolean;
  elo?: { before: number; delta: number; after: number } | null;
  rounds?: TacticRoundRow[];
  tactical?: { rounds?: TacticRoundRow[]; goalsYou?: number; goalsOpp?: number };
  players?: {
    isYou: boolean;
    isBot: boolean;
    score: number | null;
    displayName: string;
    avatarKey?: string | null;
  }[];
};

/**
 * Result — outcome-first board: win/loss tone, one primary next action.
 */
export function ResultClient() {
  const params = useSearchParams();
  const { player: livePlayer, refresh: refreshLivePlayer } = useLivePlayer();
  const matchId = params.get("matchId");
  // Score, accuracy, and loot come from the finished match, never from the URL.
  const orphanResult = !matchId;

  const [board, setBoard] = useState<ServerMatchResult | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const mode = board?.mode ?? params.get("mode") ?? "solo";
  const clubMode = Boolean(board?.club);
  const clubSlug = board?.categorySlug ?? null;
  const clubTitleParam = board?.clubTitleFa ?? null;
  const bestParam = board?.best != null ? String(board.best) : null;
  const newRecordParam = Boolean(board?.recordUpdated);
  const total = typeof board?.total === "number" ? board.total : 0;

  const [duel, setDuel] = useState<DuelResultState | null>(null);
  const [missionChips, setMissionChips] = useState<MissionChip[]>([]);
  const [serverRewards, setServerRewards] = useState<{
    xp: number;
    coin: number;
    money: number;
    fan: number;
  } | null>(null);
  const [clubUnlocks, setClubUnlocks] = useState<
    { code: string; titleFa: string; khan: number }[]
  >([]);
  const [clubLifetime, setClubLifetime] = useState<{
    correct: number;
    attempt: number;
    wrong: number;
    maxWrongs: number;
    livesLeft: number;
    clearedKhans: number;
    currentKhan: number;
    completed: boolean;
    clearedThisRun: boolean;
    khan: number;
    clubTitleFa: string | null;
    prizeBadge: { code: string; titleFa: string; khan: number } | null;
    nextBadge: { code: string; titleFa: string; khan: number } | null;
  } | null>(null);

  const ranked = mode === "ranked" || mode === "tactical-ranked";
  const tactical = mode === "tactical" || mode === "tactical-ranked";
  const categoryRival = mode === "category-rival";
  const weeklyCup = mode === "weekly-cup";
  const friendly =
    mode === "friendly" ||
    mode === "higher-duel" ||
    categoryRival ||
    (tactical && mode !== "tactical-ranked");

  useEffect(() => {
    // A new match must not inherit the previous duel board, rewards, or club strip.
    setBoard(null);
    setDuel(null);
    setResultError(null);
    setMissionChips([]);
    setServerRewards(null);
    setClubUnlocks([]);
    setClubLifetime(null);
  }, [matchId]);

  useEffect(() => {
    // Pull fresh wallet / soloBestScore after finishSoloMatch writes.
    void refreshLivePlayer();
  }, [refreshLivePlayer, matchId]);

  useEffect(() => {
    if (!matchId) return;
    let cancelled = false;
    const applyClub = (cp: NonNullable<ServerMatchResult["clubPath"]>) => {
      const maxWrongs = Math.max(1, cp.maxWrongs ?? 3);
      const wrong = cp.wrongCount;
      setClubLifetime({
        correct: cp.correctCount,
        attempt: cp.attemptCount,
        wrong,
        maxWrongs,
        livesLeft:
          typeof cp.livesLeft === "number"
            ? cp.livesLeft
            : Math.max(0, maxWrongs - wrong),
        clearedKhans: cp.clearedKhans,
        currentKhan: cp.currentKhan,
        completed: cp.completed,
        clearedThisRun: cp.clearedThisRun,
        khan: cp.khan,
        clubTitleFa: cp.clubTitleFa ?? null,
        prizeBadge: cp.prizeBadge ?? null,
        nextBadge: cp.nextBadge ?? null,
      });
      setClubUnlocks(cp.newlyUnlocked ?? []);
    };
    void (async () => {
      try {
        const read = async () => {
          const res = await fetch(
            `/api/match/result?matchId=${encodeURIComponent(matchId)}`,
          );
          const data = (await res.json().catch(() => ({}))) as ServerMatchResult;
          return { res, data };
        };
        let { res, data } = await read();
        if (res.ok && data.ok && data.kind === "SOLO" && data.status === "PLAYING") {
          await completeSoloMatchClient(matchId);
          ({ res, data } = await read());
        }
        if (cancelled) return;
        if (!res.ok || !data.ok) {
          setResultError(data.error || "نتیجه خوانده نشد");
          return;
        }
        setBoard(data);
        setResultError(null);
        if (data.rewards && typeof data.rewards === "object") {
          setServerRewards({
            xp: Number(data.rewards.xp) || 0,
            coin: Number(data.rewards.coin) || 0,
            money: Number(data.rewards.money) || 0,
            fan: Number(data.rewards.fan) || 0,
          });
        } else {
          setServerRewards({ xp: 0, coin: 0, money: 0, fan: 0 });
        }
        if (data.clubPath) applyClub(data.clubPath);
      } catch {
        if (!cancelled) setResultError("اتصال به سرور برقرار نشد");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  // Opponent, waiting state, and tactical rounds still come from the duel snapshot.
  useEffect(() => {
    if (!matchId || !board) return;
    if (board.kind === "SOLO") {
      setDuel(null);
      return;
    }
    const id = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(`/api/duel/${matchId}`);
          const data = (await res.json().catch(() => ({}))) as DuelResultState;
          if (!res.ok || !data.ok) {
            setDuel(null);
            return;
          }
          setDuel(data);
        } catch {
          /* result numbers already come from /api/match/result */
        }
      })();
    }, 0);
    return () => window.clearTimeout(id);
  }, [matchId, board]);

  useEffect(() => {
    if (!tactical || !matchId) return;
    const id = window.setTimeout(() => {
      void (async () => {
        let touched: string[] = [];
        try {
          const raw = sessionStorage.getItem(`footballica:missionsTouched:${matchId}`);
          if (raw) touched = JSON.parse(raw) as string[];
        } catch {
          touched = [];
        }
        try {
          const res = await fetch("/api/missions");
          if (!res.ok) return;
          const data = (await res.json()) as {
            ok?: boolean;
            daily?: MissionChip[];
            weekly?: MissionChip[];
          };
          if (!data.ok) return;
          const all = [...(data.daily ?? []), ...(data.weekly ?? [])];
          const preferred = touched.length
            ? all.filter((m) => touched.includes(m.code))
            : all.filter((m) =>
                /tactical|category|تاکتیک|دسته|جام جهانی|ایران/i.test(
                  `${m.code} ${m.title}`,
                ),
              );
          setMissionChips(
            (preferred.length ? preferred : all.slice(0, 4)).slice(0, 6).map((m) => ({
              code: m.code,
              title: m.title,
              progress: m.progress,
              target: m.target,
              done: m.done,
              claimed: m.claimed,
            })),
          );
        } catch {
          /* ignore */
        }
      })();
    }, 0);
    return () => window.clearTimeout(id);
  }, [tactical, matchId]);

  const daily = mode === "daily";
  const career = mode === "career";
  const higher = mode === "higher" || mode === "higher-duel";
  const higherDuel = mode === "higher-duel";
  const missing = mode === "missing";
  const kit = mode === "kit";
  const logo = mode === "logo";
  const silhouette = mode === "silhouette";
  const stadium = mode === "stadium";
  const speed = mode === "speed";
  const survival = mode === "survival";
  const streak = mode === "streak";
  const marathon = mode === "marathon";
  const penalty = mode === "penalty";
  const practice = mode === "practice";
  const contentMode =
    career ||
    (higher && !higherDuel) ||
    missing ||
    kit ||
    logo ||
    silhouette ||
    stadium;
  const visionMode = speed || survival || streak || marathon || penalty || practice;
  const solo =
    mode === "solo" || contentMode || visionMode || (!ranked && !friendly && !daily);

  const score = typeof board?.score === "number" ? board.score : 0;
  const correct = typeof board?.correctCount === "number" ? board.correctCount : 0;
  const duelCompleted = duel?.match?.status === "COMPLETED";
  const waitingFriendly =
    !duelCompleted &&
    Boolean(duel?.waitingForOpponent) &&
    (friendly || ranked || tactical);

  const opponent = duel?.players?.find((p) => !p.isYou);
  const myScore = score;
  const oppScore = opponent?.score;

  const duelOutcome: Outcome | null =
    (ranked || friendly) && duelCompleted && typeof oppScore === "number"
      ? myScore > oppScore
        ? "win"
        : myScore < oppScore
          ? "loss"
          : "draw"
      : waitingFriendly
        ? "pending"
        : null;

  const outcome: Outcome = duelOutcome ?? (solo || daily ? "solo" : "pending");

  const eloBefore = board?.elo?.before ?? duel?.elo?.before ?? null;
  const eloDelta = board?.elo?.delta ?? duel?.elo?.delta ?? null;
  const eloAfter = board?.elo?.after ?? duel?.elo?.after ?? null;

  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  const starFill = accuracy >= 80 ? 3 : accuracy >= 50 ? 2 : accuracy > 0 ? 1 : 0;
  const liveBest = livePlayer?.soloBestScore ?? 0;
  const priorBest =
    bestParam != null && Number.isFinite(Number(bestParam))
      ? Number(bestParam)
      : 0;
  const beatRecord = mode === "solo" && !clubMode && newRecordParam;
  // Banner number = new personal best when celebrating; else current stored best.
  const record = beatRecord
    ? Math.max(score, liveBest)
    : Math.max(liveBest, priorBest, score > 0 ? 0 : 0);
  const nearMiss =
    mode === "solo" && !clubMode && !beatRecord && record > 0 && score >= record - 100;
  const delta = score - record;
  const clubCleared = Boolean(clubMode && clubLifetime?.clearedThisRun);
  const clubFailed = Boolean(clubMode && clubLifetime && !clubLifetime.clearedThisRun);

  const celebrate =
    outcome === "win" ||
    beatRecord ||
    clubCleared ||
    (outcome === "solo" && !clubMode && accuracy >= 70);

  const statusLabel = clubMode
    ? clubLifetime?.completed
      ? "مسیر کامل شد"
      : clubCleared
        ? `خان ${faNum(clubLifetime?.khan ?? 1)} رد شد`
        : clubFailed
          ? clubLifetime && clubLifetime.livesLeft <= 0
            ? "جان‌ها تمام شد"
            : `خان ${faNum(clubLifetime?.khan ?? 1)} رد نشد`
          : clubLifetime?.clubTitleFa || clubTitleParam || "مسیر باشگاه"
    : outcome === "win"
      ? ranked
        ? "برد رنکد"
        : tactical
          ? "برد تاکتیک"
          : categoryRival
            ? "برد دربی"
            : higherDuel
              ? "برد بیشتر/کمتر"
              : "برد دوستانه"
      : outcome === "loss"
        ? ranked
          ? "باخت رنکد"
          : tactical
            ? "باخت تاکتیک"
            : categoryRival
              ? "باخت دربی"
              : higherDuel
                ? "باخت بیشتر/کمتر"
                : "باخت دوستانه"
        : outcome === "draw"
          ? "مساوی"
          : waitingFriendly
            ? "منتظر حریف"
            : career
              ? "مسیر تمام شد"
              : higher
                ? newRecordParam
                  ? "رکورد جدید"
                  : "زنجیره تمام شد"
                : missing
                  ? "ترکیب تمام شد"
                  : kit
                    ? "کیت تمام شد"
                    : logo
                      ? "لوگو تمام شد"
                      : silhouette
                        ? "سایه تمام شد"
                        : stadium
                          ? "استادیوم تمام شد"
                          : speed
                            ? "سرعت تمام شد"
                            : survival
                              ? "بقا تمام شد"
                              : streak
                                ? "استریک تمام شد"
                                : marathon
                                  ? "ماراتن تمام شد"
                                  : penalty
                                    ? "پنالتی تمام شد"
                                    : practice
                                      ? "تمرین تمام شد"
                              : daily
                                ? "چالش امروز ثبت شد"
                                : beatRecord
                                  ? "رکورد جدید"
                                  : "سوت پایان";

  const modeChip = clubMode
    ? "مسیر باشگاه"
    : daily
    ? "چالش روزانه"
    : mode === "tactical-ranked"
      ? "تاکتیک رنکد"
      : tactical
        ? "تاکتیک"
        : ranked
          ? "رنکد"
          : weeklyCup
            ? "کاپ هفتگی"
            : categoryRival
              ? "دربی دسته"
              : higherDuel
                ? "بیشتر/کمتر"
                : friendly
                  ? "دوستانه"
        : career
          ? "مسیر باشگاهی"
          : higher
            ? "بیشتر/کمتر"
            : missing
              ? "ترکیب ناقص"
              : kit
                ? "کیت"
                : logo
                  ? "لوگو"
                  : silhouette
                    ? "سیلوئت"
                    : stadium
                      ? "ورزشگاه"
                      : speed
                        ? "سرعت"
                        : survival
                          ? "بقا"
                          : streak
                            ? "استریک"
                            : marathon
                              ? "ماراتن"
                              : penalty
                                ? "پنالتی"
                                : practice
                                  ? "تمرین"
                          : "سولو";

  const xpGain = serverRewards
    ? serverRewards.xp
    : practice
      ? 0
      : ranked
        ? 65
        : friendly && duelCompleted
          ? 40
          : 0;
  const coinGain = serverRewards
    ? serverRewards.coin
    : practice
      ? 0
      : ranked
        ? 12
        : friendly && duelCompleted
          ? 8
          : 0;
  const fanGain = serverRewards
    ? serverRewards.fan
    : ranked && eloDelta != null
      ? eloDelta > 0
        ? 30
        : eloDelta === 0
          ? 12
          : 5
      : ranked
        ? 30
        : 0;
  const moneyGain = serverRewards
    ? serverRewards.money
    : practice
      ? 0
      : ranked
        ? 210
        : friendly && duelCompleted
          ? 100
          : 0;

  const shownScore = useCountUp(score, 780);
  const shownXp = useCountUp(xpGain, 650);
  const shownCoin = useCountUp(coinGain, 650);
  const shownMoney = useCountUp(moneyGain, 650);
  const shownFan = useCountUp(fanGain, 650);

  const recordPct = mode === "solo" ? Math.min(100, Math.round((score / Math.max(record, 1)) * 100)) : 0;

  const clubArenaHref = clubSlug
    ? `/prototype/arena?mode=solo&cat=${encodeURIComponent(clubSlug)}`
    : "/prototype/clubs";

  const primaryHref = clubMode
    ? clubLifetime?.completed
      ? "/prototype/clubs"
      : clubCleared || clubFailed
        ? clubArenaHref
        : "/prototype/clubs"
    : mode === "solo"
      ? "/prototype/solo"
      : mode === "tactical-ranked"
        ? "/prototype/arena?mode=tactical-ranked"
        : categoryRival
          ? "/prototype/arena?mode=category-rival"
          : weeklyCup
            ? "/prototype/weekly-cup"
            : tactical
              ? "/prototype/arena?mode=tactical"
              : career
          ? "/prototype/arena?mode=career"
          : higherDuel
            ? "/prototype/arena?mode=higher-duel"
            : higher
            ? "/prototype/arena?mode=higher"
            : missing
              ? "/prototype/arena?mode=missing"
              : kit
                ? "/prototype/arena?mode=kit"
                : logo
                  ? "/prototype/arena?mode=logo"
                  : silhouette
                    ? "/prototype/arena?mode=silhouette"
                    : stadium
                      ? "/prototype/arena?mode=stadium"
                      : speed
                        ? "/prototype/arena?mode=speed"
                        : survival
                          ? "/prototype/arena?mode=survival"
                          : streak
                            ? "/prototype/arena?mode=streak"
                            : marathon
                              ? "/prototype/arena?mode=marathon"
                              : penalty
                                ? "/prototype/arena?mode=penalty"
                                : practice
                                  ? "/prototype/arena?mode=practice"
                                  : daily
                                    ? "/prototype/rankings2"
                                    : ranked
                                      ? "/prototype/arena?mode=ranked"
                                      : friendly
                                        ? "/prototype/play"
                                        : "/prototype/play";

  const primaryLabel = clubMode
    ? clubLifetime?.completed
      ? "ویترین باشگاه‌ها"
      : clubCleared
        ? `خان ${faNum(clubLifetime?.currentKhan ?? 2)} · ادامه`
        : clubFailed
          ? `دوباره خان ${faNum(clubLifetime?.khan ?? 1)}`
          : "ادامه مسیر"
    : daily
      ? "جدول امروز"
      : mode === "tactical-ranked"
        ? "تاکتیک رتبه‌ای دوباره"
        : categoryRival
          ? "دربی دوباره"
          : weeklyCup
            ? "جدول کاپ هفته"
            : tactical
              ? "تاکتیک دوباره"
              : mode === "solo"
          ? nearMiss || beatRecord
            ? "دوباره برای رکورد"
            : "سولو دوباره"
          : career
            ? "مسیر دوباره"
            : higherDuel
              ? "دوئل بیشتر/کمتر دوباره"
              : higher
              ? "بیشتر/کمتر دوباره"
              : missing
                ? "ترکیب دوباره"
                : kit
                  ? "کیت دوباره"
                  : logo
                    ? "لوگو دوباره"
                    : silhouette
                      ? "سایه دوباره"
                      : stadium
                        ? "استادیوم دوباره"
                        : speed
                          ? "سرعت دوباره"
                          : survival
                            ? "بقا دوباره"
                            : streak
                              ? "استریک دوباره"
                              : marathon
                                ? "ماراتن دوباره"
                                : penalty
                                  ? "پنالتی دوباره"
                                  : practice
                                    ? "تمرین دوباره"
                                    : ranked
                                      ? "رنکد دوباره"
                                      : "مرکز بازی";

  const tacticRounds = duel?.rounds?.length
    ? duel.rounds
    : duel?.tactical?.rounds?.length
      ? duel.tactical.rounds
      : [];

  const toneClass = clubCleared
    ? "result-ft-win"
    : clubFailed
      ? "result-ft-loss"
      : outcome === "win" || beatRecord
        ? "result-ft-win"
        : outcome === "loss"
          ? "result-ft-loss"
          : outcome === "draw"
            ? "result-ft-draw"
            : daily
              ? "result-ft-daily"
              : "result-ft-card";

  const scoreColor = clubCleared
    ? "text-coin"
    : clubFailed
      ? "text-danger"
      : outcome === "win" || beatRecord
        ? "text-primary"
        : outcome === "loss"
          ? "text-danger"
          : outcome === "draw"
            ? "text-rating"
            : daily
              ? "text-coin"
              : "text-primary";

  const showDuelBoard =
    board?.kind !== "SOLO" &&
    Boolean(duel) &&
    duelCompleted &&
    typeof oppScore === "number";
  const stampClass = clubCleared
    ? "result-stamp result-stamp-win"
    : clubFailed
      ? "result-stamp result-stamp-loss"
      : outcome === "win" || beatRecord
        ? "result-stamp result-stamp-win"
        : outcome === "loss"
          ? "result-stamp result-stamp-loss"
          : outcome === "draw"
            ? "result-stamp result-stamp-draw"
            : "result-stamp result-stamp-draw";
  const stampText = clubCleared
    ? "رد شد"
    : clubFailed
      ? "جان تمام"
      : outcome === "win" || beatRecord
        ? "برد"
        : outcome === "loss"
          ? "باخت"
          : outcome === "draw"
            ? "مساوی"
            : "پایان";

  const clubPrize =
    clubUnlocks[0] ?? clubLifetime?.prizeBadge ?? clubLifetime?.nextBadge ?? null;
  const clubPrizeLabel = clubPrize ? shortBadgeTitle(clubPrize.titleFa) : null;
  const clubDrama =
    clubLifetime && clubCleared
      ? clubLifetime.livesLeft <= 1
        ? `با ${faNum(clubLifetime.livesLeft)} جان باقی‌مانده رد شدی`
        : `با ${faNum(clubLifetime.livesLeft)} جان از ${faNum(clubLifetime.maxWrongs)} رد شدی`
      : clubLifetime && clubFailed
        ? clubPrizeLabel
          ? `بج «${clubPrizeLabel}» هنوز مال تو نیست`
          : "جان‌ها تمام شد — سیو روی همین خان می‌ماند"
        : null;

  if (matchId && !board && !resultError) {
    return (
      <div className="rounded-2xl border border-border/60 bg-bg/50 px-4 py-6 text-center text-sm font-bold text-secondary">
        در حال آماده‌سازی نتیجه…
      </div>
    );
  }

  if (board && board.kind === "SOLO" && board.status !== "COMPLETED") {
    return (
      <div className="space-y-3 pb-2 text-center">
        <section className="rounded-2xl border border-border/55 bg-bg/40 px-4 py-8">
          <p className="text-[11px] font-black text-secondary">سوت پایان</p>
          <h2 className="mt-2 font-display text-xl font-black text-text">بازی هنوز تمام نشده</h2>
          <p className="mt-2 text-[12px] font-bold leading-relaxed text-secondary">
            نتیجه بعد از پایان مسابقه از روی سرور خوانده می‌شود.
          </p>
        </section>
      </div>
    );
  }

  if (matchId && resultError) {
    return (
      <div className="space-y-3 pb-2 text-center">
        <section className="rounded-2xl border border-border/55 bg-bg/40 px-4 py-8">
          <p className="text-[11px] font-black text-secondary">سوت پایان</p>
          <h2 className="mt-2 font-display text-xl font-black text-text">نتیجه پیدا نشد</h2>
          <p className="mt-2 text-[12px] font-bold leading-relaxed text-secondary">{resultError}</p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href="/prototype/play"
              className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center"
            >
              مرکز بازی
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (orphanResult) {
    return (
      <div className="space-y-3 pb-2 text-center">
        <section className="rounded-2xl border border-border/55 bg-bg/40 px-4 py-8">
          <p className="text-[11px] font-black text-secondary">سوت پایان</p>
          <h2 className="mt-2 font-display text-xl font-black text-text">
            نتیجه‌ای برای نمایش نیست
          </h2>
          <p className="mt-2 text-[12px] font-bold leading-relaxed text-secondary">
            این صفحه بعد از اتمام بازی باز می‌شود. از مرکز بازی یک مود را شروع کن.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link
              href="/prototype/play"
              className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center"
            >
              مرکز بازی
            </Link>
            <Link
              href="/prototype/home2"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-border/55 text-[12px] font-black text-secondary"
            >
              خانه
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="relative space-y-2.5 pb-2">
      <section
        className={`result-board ${toneClass}`}
        aria-labelledby="result-score"
      >
        <div className="result-board-grid" aria-hidden />
        {celebrate ? <ConfettiBurst /> : null}

        <div className="relative z-10">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="arena-live-dot" aria-hidden />
              <span className="text-[10px] font-black tracking-[0.12em] text-secondary">
                سوت پایان
              </span>
            </div>
            <span
              className={`angled-tag rounded-md border px-2 py-0.5 ${
                clubFailed
                  ? "border-danger/45 bg-danger/15 text-danger"
                  : clubCleared
                    ? "border-coin/50 bg-coin/15 text-coin"
                    : outcome === "loss"
                      ? "border-danger/45 bg-danger/15 text-danger"
                      : outcome === "win" || beatRecord
                        ? "border-primary/50 bg-primary/15 text-primary"
                        : daily
                          ? "border-coin/50 bg-coin/15 text-coin"
                          : "border-border/60 bg-bg/60 text-secondary"
              }`}
            >
              <span className="text-[10px] font-black">{modeChip}</span>
            </span>
          </div>

          {clubMode ? (
            <div className="text-center">
              <div className={`mb-2 ${stampClass}`}>{stampText}</div>
              {clubCleared ? <Stars filled={3} /> : null}
              <p
                className={`mt-2 text-[11px] font-black ${
                  clubFailed ? "text-danger" : "text-coin"
                }`}
              >
                {clubLifetime?.clubTitleFa || clubTitleParam || (clubSlug && !clubSlug.startsWith("club-") ? clubSlug : null) || "مسیر باشگاه"}
              </p>
              <h2
                id="result-score"
                className={`mt-1 font-display text-[26px] font-black leading-tight ${scoreColor}`}
              >
                {clubPrizeLabel
                  ? clubPrizeLabel
                  : clubLifetime
                    ? `خان ${faNum(clubLifetime.khan)}`
                    : "مسیر باشگاه"}
              </h2>
              {clubLifetime ? (
                <p className="mt-0.5 text-[11px] font-bold text-secondary">
                  خان {faNum(clubLifetime.khan)} از ۷
                  {clubCleared
                    ? ` · پیشرفت ${faNum(clubLifetime.clearedKhans)}/۷`
                    : " · سیو حفظ شد"}
                </p>
              ) : null}
              {clubDrama ? (
                <p className="mt-1.5 text-[12px] font-bold text-secondary">{clubDrama}</p>
              ) : (
                <p className="mt-1.5 text-[12px] font-bold text-secondary">در حال ثبت نتیجه…</p>
              )}

              {clubPrize ? (
                <div className="mt-3 flex flex-col items-center gap-1">
                  <BadgeMedal
                    tierCode={clubPrize.code}
                    khan={clubPrize.khan}
                    titleFa={clubPrizeLabel || shortBadgeTitle(clubPrize.titleFa)}
                    subtitleFa={
                      clubCleared
                        ? "بج باز شد"
                        : "هنوز قفل — برای گرفتنش برگرد"
                    }
                    locked={!clubCleared}
                    size="lg"
                  />
                </div>
              ) : null}

              {clubFailed && clubLifetime ? (
                <div className="mt-3 flex justify-center gap-1.5" aria-label="جان‌ها">
                  {Array.from({ length: clubLifetime.maxWrongs }, (_, i) => (
                    <span
                      key={i}
                      className={`inline-block h-2.5 w-2.5 rounded-full border ${
                        i < clubLifetime.livesLeft
                          ? "border-primary/60 bg-primary"
                          : "border-danger/50 bg-danger/25"
                      }`}
                    />
                  ))}
                </div>
              ) : null}

              {clubLifetime ? (
                <div className="mx-auto mt-3 max-w-70">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
                    <span className="text-secondary">پیشرفت هفت خان</span>
                    <span className="num-fa text-text">
                      {faNum(clubLifetime.clearedKhans)}/۷
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full border border-border/60 bg-bg/80 p-0.5">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        clubCleared
                          ? "bg-linear-to-l from-coin to-[#B8942E]"
                          : "bg-linear-to-l from-danger/80 to-[#8B3A3A]"
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((clubLifetime.clearedKhans / 7) * 100),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <div className="rounded-xl border border-border/50 bg-bg/45 px-2 py-2 text-center">
                  <div className="text-[9px] font-bold text-secondary">جان باقی</div>
                  <div className={`num-fa mt-0.5 text-base font-black ${scoreColor}`}>
                    {clubLifetime
                      ? faRatio(clubLifetime.livesLeft, clubLifetime.maxWrongs)
                      : "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-border/50 bg-bg/45 px-2 py-2 text-center">
                  <div className="text-[9px] font-bold text-secondary">غلط</div>
                  <div className="num-fa mt-0.5 text-base font-black text-text">
                    {clubLifetime ? faNum(clubLifetime.wrong) : "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-border/50 bg-bg/45 px-2 py-2 text-center">
                  <div className="text-[9px] font-bold text-secondary">صحیح</div>
                  <div className="num-fa mt-0.5 text-base font-black text-text">
                    {clubLifetime
                      ? faRatio(
                          clubLifetime.correct,
                          Math.max(clubLifetime.attempt, total),
                        )
                      : faRatio(correct, total)}
                  </div>
                </div>
              </div>

              {clubFailed ? (
                <Link
                  href="/prototype/shop"
                  className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-coin/35 bg-coin/10 px-3 py-2.5 text-right transition active:scale-[0.99]"
                >
                  <span className="min-w-0">
                    <span className="block text-[11px] font-black text-coin">
                      جان اضافه از شاپ
                    </span>
                    <span className="mt-0.5 block text-[10px] font-bold text-secondary">
                      شانس بیشتر برای باز کردن این بج
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] font-black text-coin">شاپ ←</span>
                </Link>
              ) : null}

              {clubCleared && clubLifetime?.nextBadge && !clubLifetime.completed ? (
                <div className="mt-3 rounded-2xl border border-border/50 bg-bg/40 px-3 py-2.5">
                  <p className="mb-1.5 text-[10px] font-black text-secondary">
                    بعدی روی نردبان
                  </p>
                  <div className="flex justify-center">
                    <BadgeMedal
                      tierCode={clubLifetime.nextBadge.code}
                      khan={clubLifetime.nextBadge.khan}
                      titleFa={shortBadgeTitle(clubLifetime.nextBadge.titleFa)}
                      subtitleFa={`خان ${faNum(clubLifetime.nextBadge.khan)}`}
                      locked
                      size="sm"
                    />
                  </div>
                </div>
              ) : clubLifetime?.completed ? (
                <p className="mt-3 text-[12px] font-black text-coin">
                  هر ۷ خان این باشگاه را فتح کردی
                </p>
              ) : null}
            </div>
          ) : showDuelBoard ? (
            <div className="text-center" aria-label="نتیجه دوئل">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="min-w-0 rounded-2xl border border-primary/35 bg-primary/10 px-2 py-3">
                  <PlayerAvatar
                    name={livePlayer?.displayName || "تو"}
                    avatarKey={livePlayer?.avatarKey}
                    size="sm"
                    className="mx-auto rounded-full!"
                  />
                  <div className="mt-1 text-[10px] font-bold text-secondary">تو</div>
                  <div
                    id="result-score"
                    className={`result-duel-score mt-1 ${
                      outcome === "win"
                        ? "text-primary"
                        : outcome === "loss"
                          ? "text-danger"
                          : "text-text"
                    }`}
                  >
                    {faNum(myScore)}
                  </div>
                </div>

                <div className={stampClass}>{stampText}</div>

                <div className="min-w-0 rounded-2xl border border-border/55 bg-bg/40 px-2 py-3">
                  <PlayerAvatar
                    name={opponent?.displayName ?? "حریف"}
                    avatarKey={opponent?.avatarKey}
                    size="sm"
                    className="mx-auto rounded-full!"
                    ring={false}
                  />
                  <div className="mt-1 truncate text-[10px] font-bold text-secondary">
                    {opponent?.displayName ?? "حریف"}
                    {duel?.match?.isBotMatch ? " · تمرینی" : ""}
                  </div>
                  <div className="result-duel-score mt-1 text-text">{faNum(oppScore)}</div>
                </div>
              </div>
              <p className="mt-3 text-sm font-black text-text">{statusLabel}</p>
            </div>
          ) : (
            <div className="text-center">
              <div className={`mb-2 ${stampClass}`}>{stampText}</div>
              {(outcome === "win" || beatRecord || (outcome === "solo" && starFill >= 2)) && (
                <Stars filled={starFill} />
              )}
              <div
                id="result-score"
                className={`num-fa-hero mt-2 text-[56px] ${scoreColor} drop-shadow-[0_0_28px_rgba(105,221,160,0.25)]`}
              >
                {faNum(shownScore)}
              </div>
              <p className="mt-2 text-sm font-black text-text">{statusLabel}</p>
              {higher ? (
                <p className="mt-1 text-[11px] font-bold text-secondary">پاسخ درست پشت‌سرهم</p>
              ) : null}

              {mode === "solo" && !clubMode ? (
                <div className="mx-auto mt-3 max-w-70">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
                    <span
                      className={
                        beatRecord ? "text-coin" : nearMiss ? "text-fan" : "text-secondary"
                      }
                    >
                      {beatRecord
                        ? "رکورد جدید!"
                        : nearMiss
                          ? `${faNum(Math.abs(delta))} تا رکورد`
                          : "رکورد شخصی"}
                    </span>
                    <span className="num-fa text-text">{faNum(record)}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full border border-border/60 bg-bg/80 p-0.5">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        beatRecord
                          ? "bg-linear-to-l from-coin to-[#B8942E]"
                          : nearMiss
                            ? "bg-linear-to-l from-fan to-[#C47A3A]"
                            : "bg-linear-to-l from-primary to-[#3CB878]"
                      }`}
                      style={{ width: `${Math.min(100, recordPct)}%` }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {!clubMode ? (
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            <div className="rounded-xl border border-border/50 bg-bg/45 px-3 py-2 text-center">
              <div className="text-[9px] font-bold text-secondary">
                {higher ? "زنجیره" : tactical ? "درست" : "صحیح"}
              </div>
              <div className="num-fa mt-0.5 text-base font-black text-text">
                {higher ? faNum(correct) : faRatio(correct, total)}
              </div>
            </div>
            <div className="rounded-xl border border-border/50 bg-bg/45 px-3 py-2 text-center">
              <div className="text-[9px] font-bold text-secondary">
                {higher ? "بهترین" : tactical ? "گل" : "دقت"}
              </div>
              <div className="num-fa mt-0.5 text-base font-black text-text">
                {higher
                  ? faNum(bestParam != null ? Number(bestParam) : correct)
                  : tactical
                  ? `${faNum(myScore)}–${faNum(typeof oppScore === "number" ? oppScore : 0)}`
                  : faPercent(accuracy)}
              </div>
            </div>
          </div>
          ) : null}
        </div>
      </section>

      {tactical && duelCompleted && tacticRounds.length > 0 ? (
        <section
          className="rounded-2xl border border-border/50 bg-bg/35 px-3 py-3"
          aria-label="خلاصه راندها"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-text">راندها</h2>
            <span className="text-[10px] font-bold text-secondary">
              {faNum(tacticRounds.length)} از ۶
            </span>
          </div>
          <div className="space-y-1.5">
            {tacticRounds.map((row) => {
              const mine = row.correctYou ?? row.correct0;
              const theirs = row.correctOpp ?? row.correct1;
              const label = row.draw
                ? "مساوی"
                : row.youWon
                  ? "گل تو"
                  : "گل حریف";
              const tone = row.draw
                ? "border-border/50 text-secondary"
                : row.youWon
                  ? "border-primary/40 text-primary"
                  : "border-danger/40 text-danger";
              return (
                <div
                  key={row.index}
                  className={`flex items-center gap-2 rounded-xl border bg-bg/40 px-2.5 py-2 ${tone}`}
                >
                  <span className="num-fa shrink-0 text-[11px] font-black text-secondary">
                    {faNum(row.index + 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-black text-text">
                      {row.categoryTitle}
                    </div>
                    <div className="num-fa text-[10px] font-bold text-secondary">
                      {faNum(mine)}–{faNum(theirs)}
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] font-black">{label}</span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {tactical && duelCompleted && missionChips.length > 0 ? (
        <section
          className="rounded-2xl border border-primary/30 bg-primary/8 px-3 py-3"
          aria-label="پیشرفت مأموریت"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-text">مأموریت‌ها</h2>
            <Link
              href="/prototype/missions2"
              className="text-[10px] font-black text-primary"
            >
              همه ←
            </Link>
          </div>
          <div className="space-y-1.5">
            {missionChips.map((m) => {
              const pct = Math.min(
                100,
                Math.round((m.progress / Math.max(m.target, 1)) * 100),
              );
              return (
                <div
                  key={m.code}
                  className="rounded-xl border border-border/45 bg-bg/40 px-2.5 py-2"
                >
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 truncate text-[12px] font-black text-text">
                      {m.title}
                    </div>
                    <span className="num-fa shrink-0 text-[10px] font-black text-secondary">
                      {faNum(m.progress)}/{faNum(m.target)}
                    </span>
                    {m.done && !m.claimed ? (
                      <span className="shrink-0 rounded-md bg-coin/20 px-1.5 py-0.5 text-[9px] font-black text-coin">
                        آماده
                      </span>
                    ) : m.done ? (
                      <span className="shrink-0 text-[10px] font-black text-primary">✓</span>
                    ) : null}
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-bg">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {waitingFriendly ? (
        <section className="rounded-2xl border border-rating/40 bg-rating/10 p-4 text-center">
          <p className="text-sm font-black text-rating">هنوز تمام نشده</p>
          <p className="mt-1 text-[11px] font-bold text-secondary">
            منتظر نفر دوم باش یا از صفحه انتظار جستجوی سریع بزن
          </p>
          <DarkButton
            href={matchId ? `/prototype/waiting?matchId=${matchId}` : "/prototype/waiting"}
            className="mt-3 h-10 text-xs"
          >
            وضعیت انتظار
          </DarkButton>
        </section>
      ) : null}

      {!waitingFriendly && practice ? (
        <section className="rounded-2xl border border-dashed border-border/55 bg-bg/30 px-3 py-3 text-center">
          <div className="text-sm font-black text-text">تمرین · بدون جایزه</div>
          <p className="mt-1 text-[11px] font-bold text-secondary">
            تجربه / سکه / میشن واریز نمی‌شود
          </p>
        </section>
      ) : null}

      {!waitingFriendly && !practice ? (
        <section className="result-loot" aria-labelledby="rewards-title">
          <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
            <h2 id="rewards-title" className="text-sm font-black text-text">
              غنایم
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/15 px-2 py-0.5 text-[10px] font-black text-primary">
              <span aria-hidden>✓</span>
              واریز شد
            </span>
          </div>

          <div className="result-loot-grid">
            {(
              [
                {
                  key: "xp",
                  label: "تجربه",
                  icon: "xp" as const,
                  value: shownXp,
                  tone: "text-xp",
                  border: "border-xp/45",
                  glow: "bg-xp/12",
                },
                {
                  key: "coin",
                  label: "سکه",
                  icon: "coin" as const,
                  value: shownCoin,
                  tone: "text-coin",
                  border: "border-coin/45",
                  glow: "bg-coin/12",
                },
                {
                  key: "fan",
                  label: "فن",
                  icon: "fan",
                  value: shownFan,
                  tone: "text-fan",
                  border: "border-fan/45",
                  glow: "bg-fan/12",
                },
                {
                  key: "money",
                  label: "پول",
                  icon: "money",
                  value: shownMoney,
                  tone: "text-money",
                  border: "border-money/50",
                  glow: "bg-money/12",
                  href: "/prototype/profile",
                  hint: "گاوصندوق",
                },
              ] as const
            ).map((loot) => {
              const empty = loot.value <= 0;
              const hot = loot.value > 0;
              const body = (
                <>
                  <span
                    className={`result-loot-icon ${loot.tone}${
                      loot.key === "xp" ||
                      loot.key === "coin" ||
                      loot.key === "money" ||
                      loot.key === "fan"
                        ? " is-art"
                        : ""
                    }`}
                    aria-hidden
                  >
                    {loot.key === "xp" ? (
                      <XpIcon />
                    ) : loot.key === "coin" ? (
                      <CoinIcon />
                    ) : loot.key === "money" ? (
                      <MoneyIcon />
                    ) : (
                      <FanIcon />
                    )}
                  </span>
                  <div className={`result-loot-value ${loot.tone}`}>
                    {empty ? faNum(0) : faNum(loot.value)}
                  </div>
                  {loot.key === "xp" || loot.key === "coin" ? null : (
                    <div className="text-[9px] font-bold text-secondary">{loot.label}</div>
                  )}
                  {"hint" in loot && loot.hint && hot ? (
                    <div className="text-[8px] font-bold text-money/80">{loot.hint}</div>
                  ) : null}
                </>
              );
              const cls = [
                "result-loot-tile",
                loot.border,
                loot.glow,
                loot.tone,
                empty ? "is-empty" : "",
                hot ? "is-hot" : "",
              ]
                .filter(Boolean)
                .join(" ");
              if ("href" in loot && loot.href) {
                return (
                  <Link
                    key={loot.key}
                    href={loot.href}
                    className={`${cls} active:scale-[0.98]`}
                    aria-label={`${loot.label} ${faNum(loot.value)}`}
                  >
                    {body}
                  </Link>
                );
              }
              return (
                <div
                  key={loot.key}
                  className={cls}
                  aria-label={`${loot.label} ${faNum(loot.value)}`}
                >
                  {body}
                </div>
              );
            })}
          </div>

          {ranked && eloBefore != null && eloDelta != null && eloAfter != null ? (
            <p className="mt-2.5 rounded-xl border border-rating/35 bg-rating/10 px-3 py-2 text-center text-xs font-black text-rating">
              <span className="num-fa">
                رتبه {faNum(eloBefore)} → {faNum(eloAfter)} ({faSigned(eloDelta)})
              </span>
            </p>
          ) : mode === "tactical-ranked" && duelCompleted ? (
            <p className="mt-2 text-center text-[10px] font-bold text-secondary">
              تاکتیک رتبه‌ای ·{" "}
              {duel?.match?.isBotMatch
                ? "بدون تغییر رتبه"
                : "بدون رتبه ثبت‌شده"}
            </p>
          ) : tactical && duelCompleted ? (
            <p className="mt-2 text-center text-[10px] font-bold text-secondary">
              تاکتیک · گل راند · بدون رتبه
            </p>
          ) : friendly && duelCompleted ? (
            <p className="mt-2 text-center text-[10px] font-bold text-secondary">
              {categoryRival
                ? "دربی دسته · بدون رتبه"
                : higherDuel
                  ? "بیشتر/کمتر · بدون رتبه"
                  : "دوستانه · بدون رتبه"}
            </p>
          ) : clubMode && clubFailed ? (
            <p className="mt-2 text-center text-[10px] font-bold text-secondary">
              غنایم کمکی است — بج با رد کردن خان باز می‌شود
            </p>
          ) : solo && mode === "solo" ? (
            <p className="mt-2 text-center text-[10px] font-bold text-secondary">
              بدون رتبه · پول قابل ذخیره در گاوصندوق
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="space-y-2 pt-1">
        {daily || clubFailed ? (
          <GoldButton href={primaryHref} className="min-h-12 text-sm">
            {primaryLabel}
          </GoldButton>
        ) : (
          <EmeraldButton href={primaryHref} className="min-h-12 text-sm">
            {primaryLabel}
          </EmeraldButton>
        )}
        <div className="flex flex-wrap items-center justify-center gap-4">
          {clubMode ? (
            <Link href="/prototype/clubs" className="text-[12px] font-bold text-coin">
              نقشه باشگاه‌ها
            </Link>
          ) : null}
          {clubMode ? (
            <Link href="/prototype/shop" className="text-[12px] font-bold text-secondary">
              شاپ
            </Link>
          ) : null}
          {higher ? (
            <Link
              href="/prototype/rankings2?board=higher"
              className="text-[12px] font-bold text-fan"
            >
              جدول زنجیره
            </Link>
          ) : null}
          {primaryHref !== "/prototype/play" ? (
            <Link href="/prototype/play" className="text-[12px] font-bold text-secondary">
              مرکز بازی
            </Link>
          ) : null}
          <Link href="/prototype/home2" className="text-[12px] font-bold text-secondary">
            خانه
          </Link>
        </div>
      </div>
    </div>
  );
}
