"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { faNum } from "@/lib/fa-num";
import { GridHandPanel, type GridView } from "@/components/prototype/GridHandPanel";

const VisualAssetPanel = dynamic(
  () =>
    import("@/components/prototype/VisualAssetPanel").then((m) => m.VisualAssetPanel),
  {
    ssr: false,
    loading: () => (
      <div
        className="mx-auto mt-3 h-28 w-[46%] max-w-[160px] animate-pulse rounded-2xl border border-border/40 bg-elevated/50"
        aria-hidden
      />
    ),
  },
);

const Q_COUNT = 10;
const TIME_PER_Q = 15;
const LETTERS = ["الف", "ب", "ج", "د"];
const KEY_BY_INDEX = ["A", "B", "C", "D"] as const;

type Phase = "rules" | "pick" | "playing" | "roundResult" | "exit" | "grid";

type TacticRoundResult = {
  next: "pick" | "wait" | "done" | "play";
  call: string;
  myCorrect: number;
  oppCorrect: number | null;
  goalsYou: number;
  goalsOpp: number;
  categoryTitle: string | null;
  offers: TacticalOffer[];
};

type ArenaOption = { key: string; text: string };
type TacticalOffer = {
  id: string;
  slug: string;
  titleFa: string;
  correctCount: number;
  attemptCount: number;
  roundsWon: number;
};

type ArenaQuestion = {
  id: string;
  prompt: string;
  category: string;
  /** Global duel question index. Tactical rounds are not 0..n in the deck array. */
  index?: number;
  serverIndex?: number;
  options: ArenaOption[];
  /** When present, ✓/✕ paints before the network round-trip. */
  correctKey?: string;
  template?: string;
  difficulty?: string;
  payload?: {
    clubs?: { name: string; years?: string; flag?: string }[];
    hint?: string;
    statLabelFa?: string;
    anchor?: { name: string };
    challenge?: { name: string };
    teamName?: string;
    formation?: string;
    blankIndex?: number;
    slots?: { pos: string; name: string | null }[];
    kind?: string;
    season?: string;
    leagueFa?: string;
    hardZoom?: boolean;
    hintFa?: string;
    showHint?: boolean;
    cityFa?: string;
    eraFa?: string;
    showCity?: boolean;
    svg?: string;
    needsSvg?: boolean;
  } | null;
};

function PlayIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5.14v13.72L19 12 8 5.14z" />
    </svg>
  );
}

function TacticCatGlyph({ slug }: { slug: string }) {
  const s = slug.toLowerCase();
  if (s.includes("iran") || s.includes("persian")) {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <path d="M3 10h18M3 14h18M8 5v14" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
      </svg>
    );
  }
  if (s.includes("award") || s.includes("prize") || s.includes("trophy") || s.includes("jayeze")) {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M8 3h8v2h3v3a5 5 0 0 1-4.1 4.9A5.5 5.5 0 0 1 12 17a5.5 5.5 0 0 1-2.9-4.1A5 5 0 0 1 5 8V5h3V3zm2 16h4v2H10v-2z" />
      </svg>
    );
  }
  if (s.includes("final") || s.includes("cup") || s.includes("ucl")) {
    return (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M7 3h10v2h2a3 3 0 0 1 3 3v1a6 6 0 0 1-5.2 5.95A5.01 5.01 0 0 1 13 18.9V20h3v2H8v-2h3v-1.1a5.01 5.01 0 0 1-3.8-3.95A6 6 0 0 1 2 9V8a3 3 0 0 1 3-3h2V3z" />
      </svg>
    );
  }
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 3c2.2 2.4 3.4 5.1 3.4 9S14.2 18.6 12 21c-2.2-2.4-3.4-5.1-3.4-9S9.8 5.4 12 3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M3.5 9.5h17M3.5 14.5h17" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function indexOfKey(key: string) {
  const i = KEY_BY_INDEX.indexOf(key as (typeof KEY_BY_INDEX)[number]);
  return i >= 0 ? i : -1;
}

export function ArenaClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { player: livePlayer } = useLivePlayer();
  const mode = params.get("mode") ?? "solo";
  const existingMatchId = params.get("matchId");
  const catParam = params.get("cat");
  const diffParam = params.get("diff");
  const wantPrivate = params.get("private") === "1" || params.get("custom") === "1";
  const meName = livePlayer?.displayName?.trim() || "بازیکن";
  const meRating = livePlayer?.ratingClassic ?? 1000;
  const meBest = livePlayer?.soloBestScore ?? 0;
  const answerInFlightRef = useRef(false);
  const actionGenRef = useRef(0);
  const isTactical = mode === "tactical" || mode === "tactical-ranked";
  const isTacticalRanked = mode === "tactical-ranked" || (isTactical && params.get("ranked") === "1");
  const isCategoryRival = mode === "category-rival";
  const isDuel = mode === "ranked" || mode === "friendly" || isTactical || isCategoryRival;
  const isDaily = mode === "daily";
  const isWeeklyCup = mode === "weekly-cup";
  const isCareer = mode === "career";
  const isHigher = mode === "higher";
  const isMissing = mode === "missing";
  const isKit = mode === "kit";
  const isLogo = mode === "logo";
  const isSilhouette = mode === "silhouette";
  const isStadium = mode === "stadium";
  const isSpeed = mode === "speed";
  const isSurvival = mode === "survival";
  const isStreak = mode === "streak";
  const isMarathon = mode === "marathon";
  const isPenalty = mode === "penalty";
  const isPractice = mode === "practice";
  const isVision =
    isSpeed || isSurvival || isStreak || isMarathon || isPenalty || isPractice;
  const isLivesMode = isSurvival || isStreak;
  /** Server-graded single-player paths (solo content + vision + daily). */
  const isSolo =
    mode === "solo" ||
    isCareer ||
    isHigher ||
    isMissing ||
    isKit ||
    isLogo ||
    isSilhouette ||
    isStadium ||
    isVision ||
    isDaily ||
    isWeeklyCup;
  const soloApiMode = isCareer
    ? "career"
    : isHigher
      ? "higher"
      : isMissing
        ? "missing"
        : isKit
          ? "kit"
          : isLogo
            ? "logo"
            : isSilhouette
              ? "silhouette"
              : isStadium
                ? "stadium"
                : isSpeed
                  ? "speed"
                  : isSurvival
                    ? "survival"
                    : isStreak
                      ? "streak"
                      : isMarathon
                        ? "marathon"
                        : isPenalty
                          ? "penalty"
                          : isPractice
                            ? "practice"
                            : "classic";
  const duelKind = mode === "ranked" ? "RANKED_DUEL" : "FRIENDLY_DUEL";

  const modeMeta = useMemo(() => {
    if (isWeeklyCup) {
      return {
        titleEn: "WEEKLY CUP",
        titleFa: "کاپ هفتگی",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "دسته هفته · ۱۰ سؤال · جدول ۷روزه",
        kickCta: "سوت شروع · کاپ هفته",
        exitNote: "خروج الان = بدون ثبت در جدول هفته",
      };
    }
    if (isCategoryRival) {
      return {
        titleEn: "CATEGORY RIVAL",
        titleFa: "دربی دسته",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "۳ پیشنهاد · ۱۰ سؤال از یک دسته",
        kickCta: "سوت شروع · انتخاب زمین",
        exitNote: "خروج الان = این نوبت نیمه‌کاره می‌ماند",
      };
    }
    if (isTactical) {
      return {
        titleEn: isTacticalRanked ? "TACTIC RANKED" : "TACTIC",
        titleFa: isTacticalRanked ? "تاکتیک رتبه‌ای" : "تاکتیک",
        accent: isTacticalRanked
          ? "text-rating border-rating/50 bg-rating/15"
          : "text-primary border-primary/50 bg-primary/15",
        badge: isTacticalRanked
          ? "Elo با انسان · اگر کسی نبود حریف جایگزین"
          : "۳ انتخاب دسته · هر برد یک گل",
        kickCta: "سوت شروع · انتخاب دسته",
        exitNote: isTacticalRanked
          ? "خروج الان = این نوبت نیمه‌کاره می‌ماند"
          : "خروج الان = این نوبت نیمه‌کاره می‌ماند",
      };
    }
    if (mode === "ranked") {
      return {
        titleEn: "RANKED",
        titleFa: "دوئل رتبه‌ای",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "تأثیر روی Elo",
        kickCta: "سوت شروع · برو سؤال ۱",
        exitNote: "خروج الان = بدون پاداش و بدون ثبت Elo",
      };
    }
    if (mode === "friendly") {
      return {
        titleEn: wantPrivate ? "CUSTOM" : "FRIENDLY",
        titleFa: wantPrivate ? "دعوت دوست" : "دوئل دوستانه",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: wantPrivate
          ? "کد دعوت · بدون صف عمومی"
          : "بدون Elo · حریف آنلاین",
        kickCta: "سوت شروع · برو سؤال ۱",
        exitNote: "خروج الان = دوئل ثبت نمی‌شود",
      };
    }
    if (mode === "daily") {
      return {
        titleEn: "DAILY",
        titleFa: "چالش امروز",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "اسطوره‌های جام جهانی · ۱ تلاش",
        kickCta: "سوت شروع · چالش امروز",
        exitNote: "خروج الان = تلاش امروز می‌سوزد",
      };
    }
    if (isCareer) {
      return {
        titleEn: "CAREER",
        titleFa: "مسیر باشگاهی",
        accent: "text-xp border-xp/50 bg-xp/15",
        badge: "ترتیب باشگاه‌ها · حدس بازیکن",
        kickCta: "سوت شروع · مسیر ۱",
        exitNote: "خروج الان = بدون پاداش مسیر",
      };
    }
    if (isHigher) {
      return {
        titleEn: "HIGHER / LOWER",
        titleFa: "بیشتر یا کمتر",
        accent: "text-fan border-fan/50 bg-fan/15",
        badge: "دو کارت آمار · بدون عدد چالش",
        kickCta: "سوت شروع · کارت ۱",
        exitNote: "خروج الان = بدون پاداش",
      };
    }
    if (isMissing) {
      return {
        titleEn: "MISSING XI",
        titleFa: "ترکیب ناقص",
        accent: "text-money border-money/50 bg-money/15",
        badge: "۱۰ نفر پر · یک جای خالی",
        kickCta: "سوت شروع · ترکیب ۱",
        exitNote: "خروج الان = بدون پاداش ترکیب",
      };
    }
    if (isKit) {
      return {
        titleEn: "KIT QUIZ",
        titleFa: "کیت کوئیز",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "پیراهن مینیمال · حدس باشگاه",
        kickCta: "سوت شروع · کیت ۱",
        exitNote: "خروج الان = بدون پاداش کیت",
      };
    }
    if (isLogo) {
      return {
        titleEn: "LOGO QUIZ",
        titleFa: "لوگو کوئیز",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "نشان مینیمال · سخت = زوم",
        kickCta: "سوت شروع · لوگو ۱",
        exitNote: "خروج الان = بدون پاداش لوگو",
      };
    }
    if (isSilhouette) {
      return {
        titleEn: "WHO'S THAT?",
        titleFa: "سایه بازیکن",
        accent: "text-fan border-fan/50 bg-fan/15",
        badge: "سایه مشکی · سخت = بدون راهنما",
        kickCta: "سوت شروع · سایه ۱",
        exitNote: "خروج الان = بدون پاداش سایه",
      };
    }
    if (isStadium) {
      return {
        titleEn: "STADIUM",
        titleFa: "استادیوم",
        accent: "text-primary border-primary/50 bg-primary/15",
        badge: "نمای هوایی مینیمال · سخت = بدون شهر",
        kickCta: "سوت شروع · استادیوم ۱",
        exitNote: "خروج الان = بدون پاداش استادیوم",
      };
    }
    if (isSpeed) {
      return {
        titleEn: "SPEED",
        titleFa: "سرعت",
        accent: "text-danger border-danger/50 bg-danger/15",
        badge: "۶۰ ثانیه رگباری · هرچه بیشتر بهتر",
        kickCta: "سوت شروع · کرونومتر",
        exitNote: "خروج الان = بدون پاداش سرعت",
      };
    }
    if (isSurvival) {
      return {
        titleEn: "SURVIVAL",
        titleFa: "بقا",
        accent: "text-fan border-fan/50 bg-fan/15",
        badge: "۳ جان · اشتباه = یک جان کمتر",
        kickCta: "سوت شروع · بقا ۱",
        exitNote: "خروج الان = بدون پاداش بقا",
      };
    }
    if (isStreak) {
      return {
        titleEn: "STREAK",
        titleFa: "استریک",
        accent: "text-danger border-danger/50 bg-danger/15",
        badge: "یک اشتباه = پایان · زنجیره را نگه دار",
        kickCta: "سوت شروع · استریک",
        exitNote: "خروج الان = بدون پاداش استریک",
      };
    }
    if (isMarathon) {
      return {
        titleEn: "MARATHON",
        titleFa: "ماراتن",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "تا ۹۰ سؤال · استقامت کلاسیک",
        kickCta: "سوت شروع · ماراتن",
        exitNote: "خروج الان = بدون پاداش ماراتن",
      };
    }
    if (isPenalty) {
      return {
        titleEn: "PENALTY",
        titleFa: "پنالتی",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "۵ ضربه · ۸ ثانیه هر شوت",
        kickCta: "سوت شروع · پنالتی ۱",
        exitNote: "خروج الان = بدون پاداش پنالتی",
      };
    }
    if (isPractice) {
      return {
        titleEn: "PRACTICE",
        titleFa: "تمرین",
        accent: "text-secondary border-border/60 bg-elevated/40",
        badge: "۱۰ سؤال · بدون جایزه و میشن",
        kickCta: "سوت شروع · تمرین",
        exitNote: "تمرین · خروج بدون جریمه اقتصادی",
      };
    }
    const catLabel = catParam ? ` · ${catParam}` : "";
    const diffLabel = diffParam ? ` · ${diffParam}` : "";
    return {
      titleEn: "SOLO",
      titleFa: "سولو کلاسیک",
      accent: "text-primary border-primary/50 bg-primary/15",
      badge: `بانک آنلاین · رکورد${catLabel}${diffLabel}`,
      kickCta: "سوت شروع · برو سؤال ۱",
      exitNote: "خروج الان = بدون پاداش و بدون ثبت رکورد",
    };
  }, [
    mode,
    wantPrivate,
    isWeeklyCup,
    isCategoryRival,
    isTactical,
    isTacticalRanked,
    isCareer,
    isHigher,
    isMissing,
    isKit,
    isLogo,
    isSilhouette,
    isStadium,
    isSpeed,
    isSurvival,
    isStreak,
    isMarathon,
    isPenalty,
    isPractice,
    catParam,
    diffParam,
  ]);

  const [deck, setDeck] = useState<ArenaQuestion[]>([]);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [deckError, setDeckError] = useState("");
  const [deckLoading, setDeckLoading] = useState(false);
  const [secondsPerQ, setSecondsPerQ] = useState(TIME_PER_Q);
  const [totalQ, setTotalQ] = useState(Q_COUNT);
  const [timerMode, setTimerMode] = useState<"question" | "session">("question");
  const [sessionSeconds, setSessionSeconds] = useState(60);
  const [sessionLeft, setSessionLeft] = useState(60);
  const [lives, setLives] = useState(3);
  const [ending, setEnding] = useState(false);

  const [phase, setPhase] = useState<Phase>("rules");
  const [gridView, setGridView] = useState<GridView | null>(null);
  const [index, setIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIME_PER_Q);
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctIdx, setCorrectIdx] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answers, setAnswers] = useState<{ isCorrect: boolean }[]>([]);
  const [floatText, setFloatText] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [kickFlash, setKickFlash] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportMsg, setReportMsg] = useState("");
  const [offers, setOffers] = useState<TacticalOffer[]>([]);
  const [roundLabel, setRoundLabel] = useState("انتخاب دسته");
  const [roundBanner, setRoundBanner] = useState("");
  const [pickBusy, setPickBusy] = useState(false);
  const [roundResult, setRoundResult] = useState<TacticRoundResult | null>(null);

  function stampDeck(rows: ArenaQuestion[]) {
    return rows.map((q, i) => ({
      ...q,
      serverIndex: typeof q.index === "number" ? q.index : (q.serverIndex ?? i),
    }));
  }

  useEffect(() => {
    if (phase !== "playing" || locked || ending) return;
    if (timerMode === "session") return;
    if (secondsPerQ <= 0) return;
    if (timeLeft <= 0) {
      void resolveAnswer(-1);
      return;
    }
    const gen = actionGenRef.current;
    const id = window.setTimeout(() => {
      if (gen !== actionGenRef.current) return;
      setTimeLeft((t) => t - 1);
    }, 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, index, locked, timeLeft, timerMode, secondsPerQ, ending]);

  useEffect(() => {
    if (phase !== "playing" || ending || timerMode !== "session") return;
    if (sessionLeft <= 0) {
      void endMatchEarly();
      return;
    }
    const id = window.setTimeout(() => setSessionLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, ending, timerMode, sessionLeft]);

  // Prefetch next visual SVG while answering current question.
  useEffect(() => {
    if (phase !== "playing") return;
    const next = deck[index + 1];
    if (!next?.id || !next.payload?.needsSvg || next.payload.svg) return;
    const ac = new AbortController();
    void fetch(`/api/content/visual/${next.id}`, { signal: ac.signal }).catch(() => null);
    return () => ac.abort();
  }, [phase, deck, index]);

  async function startMatch() {
    setDeckError("");
    setDeckLoading(true);
    actionGenRef.current += 1;
    try {
      let openPick = false;
      let showGrid = false;
      let tacticalReady = false;
      let startIndex = 0;
      let startScore = 0;
      let startCorrect = 0;

      if (isDaily) {
        const res = await fetch("/api/daily/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          matchId?: string;
          questions?: ArenaQuestion[];
          secondsPerQuestion?: number;
          questionCount?: number;
          nextIndex?: number;
          score?: number;
          resumed?: boolean;
        };
        if (res.status === 401) {
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !data.ok || !data.questions?.length || !data.matchId) {
          setDeckError(data.error || "چالش امروز در دسترس نیست");
          return;
        }
        setMatchId(data.matchId);
        setDeck(data.questions);
        const secs = data.secondsPerQuestion ?? 12;
        setSecondsPerQ(secs);
        setTotalQ(data.questionCount ?? data.questions.length);
        setTimeLeft(secs);
        startIndex = data.nextIndex ?? 0;
        startScore = typeof data.score === "number" ? data.score : 0;
      } else if (isWeeklyCup) {
        const res = await fetch("/api/weekly-cup/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          matchId?: string;
          questions?: ArenaQuestion[];
          secondsPerQuestion?: number;
          questionCount?: number;
          categoryTitle?: string;
        };
        if (res.status === 401) {
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !data.ok || !data.questions?.length || !data.matchId) {
          setDeckError(data.error || "کاپ هفتگی در دسترس نیست");
          return;
        }
        setMatchId(data.matchId);
        setDeck(stampDeck(data.questions));
        if (data.categoryTitle) setRoundLabel(`کاپ · ${data.categoryTitle}`);
        const secs = data.secondsPerQuestion ?? TIME_PER_Q;
        setSecondsPerQ(secs);
        setTotalQ(data.questionCount ?? data.questions.length);
        setTimeLeft(secs);
      } else if (isSolo) {
        const body: Record<string, unknown> = {
          mode: soloApiMode,
          market: "IR",
          locale: "fa",
        };
        if (soloApiMode === "classic") {
          if (catParam) body.categorySlugs = [catParam];
          if (diffParam) body.difficulty = diffParam;
        }
        const res = await fetch("/api/solo/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          matchId?: string;
          questions?: ArenaQuestion[];
          secondsPerQuestion?: number;
          questionCount?: number;
          timerMode?: "question" | "session";
          sessionSeconds?: number | null;
          lives?: number | null;
        };
        if (res.status === 401) {
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !data.ok || !data.questions?.length || !data.matchId) {
          setDeckError(data.error || "بارگذاری سولو ناموفق");
          return;
        }
        setMatchId(data.matchId);
        setDeck(data.questions);
        const secs = data.secondsPerQuestion ?? TIME_PER_Q;
        setSecondsPerQ(secs);
        setTotalQ(data.questionCount ?? data.questions.length);
        setTimerMode(data.timerMode === "session" ? "session" : "question");
        if (typeof data.sessionSeconds === "number") {
          setSessionSeconds(data.sessionSeconds);
          setSessionLeft(data.sessionSeconds);
        }
        if (typeof data.lives === "number") {
          setLives(data.lives);
        }
        setTimeLeft(data.timerMode === "session" ? 0 : secs);
      } else if (isTactical || isCategoryRival) {
        type TacticPayload = {
          ok?: boolean;
          error?: string;
          matchId?: string;
          step?: string;
          offers?: TacticalOffer[];
          questions?: ArenaQuestion[];
          secondsPerQuestion?: number;
          nextIndex?: number | null;
          roundLabel?: string;
          categoryTitle?: string;
          waitingForOpponent?: boolean;
          canPlay?: boolean;
          match?: { status?: string };
          score?: number;
          correctCount?: number;
        };

        const arenaMode = isCategoryRival
          ? "category-rival"
          : isTacticalRanked
            ? "tactical-ranked"
            : "tactical";
        const duelRule = isCategoryRival ? "category-rival" : "tactical";
        const duelKindPick = isTacticalRanked ? "RANKED_DUEL" : "FRIENDLY_DUEL";
        const resultTotal = isCategoryRival ? 10 : 30;

        const land = (payload: TacticPayload) => {
          const id = payload.matchId || existingMatchId;
          if (id) setMatchId(id);
          if (payload.roundLabel) setRoundLabel(payload.roundLabel);
          else if (payload.categoryTitle) setRoundLabel(`دربی · ${payload.categoryTitle}`);
          if (payload.step === "pick" || (payload.offers?.length && !payload.questions?.length)) {
            setOffers(payload.offers ?? []);
            openPick = true;
            return;
          }
          const qs = payload.questions ?? [];
          if (!qs.length) {
            setDeckError(payload.error || "سؤال پیدا نشد");
            return;
          }
          setDeck(stampDeck(qs));
          tacticalReady = true;
          setTotalQ(qs.length);
          const secs = payload.secondsPerQuestion ?? TIME_PER_Q;
          setSecondsPerQ(secs);
          setTimeLeft(secs);
          startIndex = payload.nextIndex ?? 0;
          startScore = typeof payload.score === "number" ? payload.score : 0;
          startCorrect =
            typeof payload.correctCount === "number" ? payload.correctCount : 0;
        };

        if (existingMatchId) {
          const res = await fetch(`/api/duel/${existingMatchId}`);
          const data = (await res.json()) as TacticPayload;
          if (res.status === 401) {
            router.push("/prototype/login");
            return;
          }
          if (res.status === 403) {
            const acceptRes = await fetch("/api/duel/accept", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ matchId: existingMatchId }),
            });
            const accepted = (await acceptRes.json()) as TacticPayload;
            if (!acceptRes.ok || !accepted.ok) {
              setDeckError(accepted.error || "پذیرش دوئل ناموفق");
              return;
            }
            land(accepted);
          } else if (!res.ok || !data.ok) {
            setDeckError(data.error || "بارگذاری ناموفق");
            return;
          } else if (data.match?.status === "COMPLETED" || data.step === "done") {
            router.replace(
              `/prototype/result?mode=${arenaMode}&matchId=${existingMatchId}&score=${data.score ?? 0}&total=${resultTotal}`,
            );
            return;
          } else if (data.step === "wait" || data.waitingForOpponent || !data.canPlay) {
            router.replace(`/prototype/waiting?matchId=${existingMatchId}`);
            return;
          } else {
            land(data);
          }
        } else {
          let joinedOk = false;
          if (!wantPrivate || isTacticalRanked) {
            const joinRes = await fetch("/api/duel/join", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kind: duelKindPick, rule: duelRule }),
            });
            const joined = (await joinRes.json()) as TacticPayload;
            if (joinRes.status === 401) {
              router.push("/prototype/login");
              return;
            }
            if (joinRes.ok && joined.ok && joined.matchId) {
              land(joined);
              router.replace(`/prototype/arena?mode=${arenaMode}&matchId=${joined.matchId}`);
              joinedOk = true;
            }
          }
          if (!joinedOk) {
            const res = await fetch("/api/duel/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                kind: duelKindPick,
                rule: duelRule,
                market: "IR",
                locale: "fa",
                isPrivate: isTacticalRanked ? false : wantPrivate,
              }),
            });
            const data = (await res.json()) as TacticPayload;
            if (res.status === 401) {
              router.push("/prototype/login");
              return;
            }
            if (!res.ok || !data.ok || !data.matchId) {
              setDeckError(data.error || "ساخت بازی ناموفق");
              return;
            }
            land(data);
            router.replace(
              `/prototype/arena?mode=${arenaMode}&matchId=${data.matchId}${
                !isTacticalRanked && wantPrivate ? "&private=1" : ""
              }`,
            );
          }
        }
      } else if (isDuel) {
        if (existingMatchId) {
          const res = await fetch(`/api/duel/${existingMatchId}`);
          const data = (await res.json()) as {
            ok?: boolean;
            error?: string;
            canPlay?: boolean;
            waitingForOpponent?: boolean;
            finished?: boolean;
            score?: number;
            nextIndex?: number | null;
            questions?: ArenaQuestion[];
            step?: string;
            grid?: GridView | null;
            myTurns?: { isCorrect: boolean | null; answeredAt: string | null }[];
          };

          if (res.status === 401) {
            router.push("/prototype/login");
            return;
          }

          // Not a member yet → accept invite (guest path)
          if (res.status === 403 || (res.ok && data.ok === false)) {
            const acceptRes = await fetch("/api/duel/accept", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ matchId: existingMatchId }),
            });
            const accepted = (await acceptRes.json()) as {
              ok?: boolean;
              error?: string;
              matchId?: string;
              questions?: ArenaQuestion[];
            };
            if (acceptRes.status === 401) {
              router.push("/prototype/login");
              return;
            }
            if (!acceptRes.ok || !accepted.ok || !accepted.questions?.length) {
              setDeckError(accepted.error || "پذیرش دوئل ناموفق");
              return;
            }
            setMatchId(existingMatchId);
            setDeck(accepted.questions);
            startIndex = 0;
            startScore = 0;
            startCorrect = 0;
          } else if (!res.ok || !data.ok) {
            setDeckError(data.error || "بارگذاری دوئل ناموفق");
            return;
          } else if (data.step === "grid" && data.grid) {
            setMatchId(existingMatchId);
            setGridView(data.grid);
            showGrid = true;
          } else if (data.waitingForOpponent || data.finished) {
            router.replace(`/prototype/waiting?matchId=${existingMatchId}`);
            return;
          } else if (!data.canPlay || !data.questions?.length) {
            setDeckError(data.error || "الان نمی‌تونی بازی کنی");
            return;
          } else {
            setMatchId(existingMatchId);
            setDeck(data.questions);
            startIndex = data.nextIndex ?? 0;
            startScore = typeof data.score === "number" ? data.score : 0;
            startCorrect = (data.myTurns ?? []).filter((t) => t.isCorrect).length;
          }
        } else {
          // Private/custom: skip open queue. Else try WAITING seat, then create.
          let joinedOk = false;
          if (!(wantPrivate && mode === "friendly")) {
            const joinRes = await fetch("/api/duel/join", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kind: duelKind }),
            });
            const joined = (await joinRes.json()) as {
              ok?: boolean;
              error?: string;
              matchId?: string;
              questions?: ArenaQuestion[];
            };

            if (joinRes.status === 401) {
              router.push("/prototype/login");
              return;
            }

            if (joinRes.ok && joined.ok && joined.matchId && joined.questions?.length) {
              setMatchId(joined.matchId);
              setDeck(joined.questions);
              router.replace(`/prototype/arena?mode=${mode}&matchId=${joined.matchId}`);
              joinedOk = true;
            }
          }

          if (!joinedOk) {
            const res = await fetch("/api/duel/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                kind: duelKind,
                market: "IR",
                locale: "fa",
                isPrivate: wantPrivate && mode === "friendly",
              }),
            });
            const data = (await res.json()) as {
              ok?: boolean;
              error?: string;
              matchId?: string;
              inviteCode?: string;
              questions?: ArenaQuestion[];
            };
            if (res.status === 401) {
              router.push("/prototype/login");
              return;
            }
            if (!res.ok || !data.ok || !data.questions?.length || !data.matchId) {
              setDeckError(data.error || "ساخت دوئل ناموفق");
              return;
            }
            setMatchId(data.matchId);
            setDeck(data.questions);
            const priv =
              wantPrivate && mode === "friendly" ? "&private=1" : "";
            router.replace(
              `/prototype/arena?mode=${mode}&matchId=${data.matchId}${priv}`,
            );
          }
        }
      } else {
        const res = await fetch("/api/content/deck", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ market: "IR", locale: "fa", count: Q_COUNT }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          questions?: ArenaQuestion[];
        };
        if (res.status === 401) {
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !data.ok || !data.questions?.length) {
          setDeckError(data.error || "بارگذاری بانک سؤال ناموفق");
          return;
        }
        setMatchId(null);
        setDeck(data.questions);
      }

      if (showGrid) {
        setPhase("grid");
        return;
      }
      if ((isTactical || isCategoryRival) && !openPick && !tacticalReady) return;
      if (openPick) {
        setPhase("pick");
        return;
      }

      setKickFlash(true);
      window.setTimeout(() => {
        setKickFlash(false);
        setPhase("playing");
        setIndex(startIndex);
        setScore(startScore);
        setCorrectCount(startCorrect);
        setStreak(0);
        setAnswers([]);
        setSelected(null);
        setCorrectIdx(null);
        answerInFlightRef.current = false;
        setLocked(false);
      }, 280);
    } catch {
      setDeckError("اتصال به سرور برقرار نشد");
    } finally {
      setDeckLoading(false);
    }
  }

  function finish(
    finalScore: number,
    finalCorrect: number,
    opts?: {
      waitingForOpponent?: boolean;
      matchId?: string | null;
      eloBefore?: number;
      eloDelta?: number;
      eloAfter?: number;
    },
  ) {
    if (opts?.waitingForOpponent && opts.matchId) {
      router.push(`/prototype/waiting?matchId=${opts.matchId}`);
      return;
    }
    const qs = new URLSearchParams({
      mode,
      score: String(finalScore),
      correct: String(finalCorrect),
      total: String(
        isTactical
          ? 30
          : isCategoryRival
            ? 10
            : isVision
              ? Math.max(finalCorrect, answers.length, index + 1)
              : deck.length || totalQ || Q_COUNT,
      ),
    });
    if (opts?.matchId) qs.set("matchId", opts.matchId);
    if (typeof opts?.eloBefore === "number") qs.set("eloBefore", String(opts.eloBefore));
    if (typeof opts?.eloDelta === "number") qs.set("eloDelta", String(opts.eloDelta));
    if (typeof opts?.eloAfter === "number") qs.set("eloAfter", String(opts.eloAfter));
    router.push(`/prototype/result?${qs.toString()}`);
  }

  async function endMatchEarly() {
    if (ending) return;
    setEnding(true);
    setLocked(true);
    const finalScore = score;
    const finalCorrect = correctCount;
    // Navigate first — rewards finalize in background (idempotent).
    if (matchId) {
      void fetch("/api/solo/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId }),
      }).catch(() => {
        /* result still uses local totals */
      });
    }
    finish(finalScore, finalCorrect, { matchId });
  }

  function unlockAfterAnswerFailure(opts?: { keepLockedOnTimeout?: boolean }) {
    answerInFlightRef.current = false;
    // timeLeft<=0 + unlock = infinite TIMEOUT storm via the timer effect.
    if (opts?.keepLockedOnTimeout && timerMode !== "session" && timeLeft <= 0) {
      return;
    }
    setLocked(false);
  }

  async function fetchJsonWithTimeout(
    url: string,
    init: RequestInit,
    ms = 8_000,
  ): Promise<{ res: Response; data: Record<string, unknown> }> {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      return { res, data };
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function resolveAnswer(selectedIdx: number) {
    if (locked || answerInFlightRef.current) return;
    const q = deck[index];
    if (!q) return;

    answerInFlightRef.current = true;
    setLocked(true);
    setSelected(selectedIdx < 0 ? null : selectedIdx);
    setCorrectIdx(null);
    setDeckError("");

    const selectedKey = selectedIdx < 0 ? "TIMEOUT" : KEY_BY_INDEX[selectedIdx];
    const questionIndex = isTactical ? (q.serverIndex ?? q.index ?? index) : index;
    const isLastDeckQuestion = index + 1 >= deck.length;
    let isCorrect = false;
    let gradedCorrectIdx: number | null = null;
    let runningScore = score;
    let soloDone = isSolo && isLastDeckQuestion;
    let duelWaitingForOpponent = false;
    let duelSeatDone = false;
    let duelElo: { before: number; delta: number; after: number } | null = null;
    let tacticalNext: string | null = null;
    let tacticalOffers: TacticalOffer[] = [];
    let tacticalCall = "";
    let tacticalGoals = 0;
    let tacticalOppGoals = 0;
    let tacticalCorrect: number | null = null;
    let tacticalRoundMine = 0;
    let tacticalRoundOpp: number | null = null;
    let tacticalCategory: string | null = null;
    const actionGen = ++actionGenRef.current;

    // Instant ✓/✕ from deck key — do not wait on the network for status paint.
    const localCorrect = q.correctKey ? q.correctKey.toUpperCase() : null;
    let paintedInstant = false;
    let nextScore = score;
    let nextCorrect = correctCount;
    let nextStreak = streak;
    let nextLives = lives;
    if (localCorrect) {
      isCorrect = selectedKey !== "TIMEOUT" && selectedKey === localCorrect;
      gradedCorrectIdx = indexOfKey(localCorrect);
      setCorrectIdx(gradedCorrectIdx);
      paintedInstant = true;

      if (isCorrect) {
        // Optimistic score for solo/daily/content — duel/tactical wait on server.
        if (!isDuel && !isTactical) {
          nextScore += 100;
          runningScore = nextScore;
          setScore(nextScore);
        }
        nextCorrect += 1;
        nextStreak += 1;
        setCorrectCount(nextCorrect);
        setStreak(nextStreak);
        setFloatText(
          isDuel
            ? "درست ✓"
            : nextStreak >= 2
              ? `+100 🔥×${nextStreak}`
              : "+100",
        );
        window.setTimeout(() => setFloatText(null), 700);
      } else {
        nextStreak = 0;
        setStreak(0);
        setShake(true);
        window.setTimeout(() => setShake(false), 360);
        if (isDuel) {
          setFloatText("غلط");
          window.setTimeout(() => setFloatText(null), 650);
        }
      }

      if (isLivesMode && !isCorrect) {
        nextLives = Math.max(0, lives - 1);
        setLives(nextLives);
        setFloatText(
          isStreak
            ? "استریک شکست"
            : `جان ${nextLives.toLocaleString("fa-IR")}`,
        );
        window.setTimeout(() => setFloatText(null), 700);
      }
    }

    const soloAnswerBody =
      isSolo && matchId
        ? {
            matchId,
            questionIndex,
            selectedKey,
            timeMs:
              timerMode === "session"
                ? (sessionSeconds - sessionLeft) * 1000
                : Math.max(0, (secondsPerQ - timeLeft) * 1000),
          }
        : null;

    // Solo with local key: never block the next Q / result on the network.
    // Submit in background; UI advances after a short feedback beat.
    if (isSolo && matchId && soloAnswerBody && paintedInstant) {
      if (isLastDeckQuestion) soloDone = true;
      setAnswers([...answers, { isCorrect }]);

      void fetchJsonWithTimeout(
        "/api/solo/answer",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(soloAnswerBody),
        },
        6_000,
      )
        .then(({ res, data }) => {
          const typed = data as {
            ok?: boolean;
            score?: number;
            done?: boolean;
            timedOutSession?: boolean;
          };
          if (res.ok && typed.ok && typeof typed.score === "number") {
            setScore(typed.score);
          }
        })
        .catch(() => {
          /* advance already scheduled; complete safety on finish */
        });

      const delayMs = isSpeed ? 180 : isStreak ? 280 : isSurvival ? 300 : 320;
      window.setTimeout(() => {
        if (actionGen !== actionGenRef.current) return;
        const livesDead = isLivesMode && nextLives <= 0;
        const last = soloDone || livesDead || isLastDeckQuestion;
        if (last) {
          answerInFlightRef.current = false;
          if (livesDead && !isLastDeckQuestion) {
            void endMatchEarly();
            return;
          }
          if (matchId) {
            void fetch("/api/solo/complete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ matchId }),
            }).catch(() => {});
          }
          finish(runningScore, nextCorrect, { matchId });
          return;
        }
        setIndex((i) => i + 1);
        if (timerMode !== "session") setTimeLeft(secondsPerQ);
        setSelected(null);
        setCorrectIdx(null);
        answerInFlightRef.current = false;
        setLocked(false);
      }, delayMs);
      return;
    }

    try {
      if (isSolo && matchId && soloAnswerBody) {
        const { res, data } = await fetchJsonWithTimeout(
          "/api/solo/answer",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(soloAnswerBody),
          },
          6_000,
        );
        const typed = data as {
          ok?: boolean;
          error?: string;
          isCorrect?: boolean;
          correctKey?: string;
          score?: number;
          done?: boolean;
          timedOutSession?: boolean;
        };
        if (res.status === 409) {
          setDeckError("");
          if (isLastDeckQuestion) soloDone = true;
        } else if (!res.ok || !typed.ok) {
          setDeckError(typed.error || "ثبت پاسخ ناموفق");
          if (isLastDeckQuestion) {
            soloDone = true;
          } else {
            unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
            return;
          }
        } else {
          isCorrect = Boolean(typed.isCorrect);
          gradedCorrectIdx = typed.correctKey ? indexOfKey(typed.correctKey) : null;
          if (typeof typed.score === "number") {
            runningScore = typed.score;
            setScore(typed.score);
          }
          soloDone = Boolean(typed.done || typed.timedOutSession || isLastDeckQuestion);
        }
      } else if (isTactical && matchId) {
        const minDelay = new Promise<void>((r) => window.setTimeout(r, 260));
        const [{ res, data }] = await Promise.all([
          fetchJsonWithTimeout(
            "/api/duel/answer",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                matchId,
                questionIndex,
                selectedKey,
                timeMs: (secondsPerQ - timeLeft) * 1000,
              }),
            },
            8_000,
          ),
          minDelay,
        ]);
        const typed = data as {
          ok?: boolean;
          error?: string;
          isCorrect?: boolean;
          correctKey?: string;
          score?: number;
          myGoals?: number;
          oppGoals?: number;
          nextStep?: string;
          roundCall?: string | null;
          roundCorrectMine?: number;
          roundCorrectOpp?: number | null;
          categoryTitle?: string | null;
          offers?: TacticalOffer[];
          waitingForOpponent?: boolean;
          completed?: boolean;
          correctCount?: number;
          missionsTouched?: string[];
          elo?: { before: number; delta: number; after: number } | null;
        };
        if (res.status === 401) {
          answerInFlightRef.current = false;
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !typed.ok) {
          setDeckError(typed.error || "ثبت پاسخ تاکتیک ناموفق");
          unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
          return;
        }
        isCorrect = Boolean(typed.isCorrect);
        gradedCorrectIdx = typed.correctKey ? indexOfKey(typed.correctKey) : null;
        if (typeof typed.score === "number") {
          runningScore = typed.score;
          setScore(typed.score);
        }
        tacticalNext = typed.nextStep ?? null;
        tacticalOffers = typed.offers ?? [];
        tacticalCall = typed.roundCall ?? "";
        tacticalGoals = typed.myGoals ?? 0;
        tacticalOppGoals = typed.oppGoals ?? 0;
        tacticalRoundMine =
          typeof typed.roundCorrectMine === "number"
            ? typed.roundCorrectMine
            : Math.round((typeof typed.score === "number" ? typed.score : 0) / 100);
        tacticalRoundOpp =
          typeof typed.roundCorrectOpp === "number" ? typed.roundCorrectOpp : null;
        tacticalCategory = typed.categoryTitle ?? q.category ?? null;
        tacticalCorrect = typeof typed.correctCount === "number" ? typed.correctCount : null;
        duelWaitingForOpponent =
          typed.nextStep === "wait" || Boolean(typed.waitingForOpponent);
        duelSeatDone = Boolean(
          typed.completed ||
            typed.nextStep === "wait" ||
            typed.nextStep === "pick" ||
            typed.nextStep === "done",
        );
        if (matchId && Array.isArray(typed.missionsTouched) && typed.missionsTouched.length) {
          try {
            sessionStorage.setItem(
              `footballica:missionsTouched:${matchId}`,
              JSON.stringify(typed.missionsTouched),
            );
          } catch {
            /* ignore quota */
          }
        }
        if (typed.elo) duelElo = typed.elo;
      } else if (isDuel && matchId) {
        const minDelay = new Promise<void>((r) => window.setTimeout(r, 280));
        const [{ res, data }] = await Promise.all([
          fetchJsonWithTimeout(
            "/api/duel/answer",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                matchId,
                questionIndex,
                selectedKey,
                timeMs: (secondsPerQ - timeLeft) * 1000,
              }),
            },
            8_000,
          ),
          minDelay,
        ]);
        const typed = data as {
          ok?: boolean;
          error?: string;
          isCorrect?: boolean;
          correctKey?: string;
          score?: number;
          seatDone?: boolean;
          waitingForOpponent?: boolean;
          completed?: boolean;
          elo?: { before: number; delta: number; after: number } | null;
        };
        if (res.status === 401) {
          answerInFlightRef.current = false;
          router.push("/prototype/login");
          return;
        }
        if (res.status === 409) {
          setDeckError("");
          duelSeatDone = false;
        } else if (!res.ok || !typed.ok) {
          setDeckError(typed.error || "ثبت پاسخ دوئل ناموفق");
          unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
          return;
        } else {
          if (!paintedInstant) {
            isCorrect = Boolean(typed.isCorrect);
            gradedCorrectIdx = typed.correctKey ? indexOfKey(typed.correctKey) : null;
          }
          if (typeof typed.score === "number") {
            runningScore = typed.score;
            setScore(typed.score);
          }
          duelWaitingForOpponent = Boolean(typed.waitingForOpponent);
          duelSeatDone = Boolean(
            typed.seatDone || typed.completed || typed.waitingForOpponent,
          );
          if (typed.elo) duelElo = typed.elo;
        }
      } else {
        if (!paintedInstant) {
          const { res, data } = await fetchJsonWithTimeout("/api/content/grade", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ questionId: q.id, selectedKey }),
          });
          const typed = data as {
            ok?: boolean;
            error?: string;
            isCorrect?: boolean;
            correctKey?: string;
          };
          if (res.status === 401) {
            answerInFlightRef.current = false;
            router.push("/prototype/login");
            return;
          }
          if (!res.ok || !typed.ok) {
            setDeckError(typed.error || "تصحیح سروری ناموفق");
            if (!isLastDeckQuestion) {
              unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
              return;
            }
          } else {
            isCorrect = Boolean(typed.isCorrect);
            gradedCorrectIdx = typed.correctKey ? indexOfKey(typed.correctKey) : null;
          }
        } else {
          void fetchJsonWithTimeout("/api/content/grade", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ questionId: q.id, selectedKey }),
          }).catch(() => {});
        }
      }
    } catch {
      setDeckError("خطای شبکه هنگام ثبت پاسخ");
      if (isSolo && isLastDeckQuestion) {
        soloDone = true;
      } else if (isLastDeckQuestion && !isDuel && !isTactical) {
        /* fall through → result with local totals */
      } else if (paintedInstant && isSolo) {
        /* local grade already shown — keep going */
      } else {
        unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
        return;
      }
    }

    if (gradedCorrectIdx != null) setCorrectIdx(gradedCorrectIdx);
    const nextAnswers = [...answers, { isCorrect }];

    if (!paintedInstant) {
      if (isCorrect) {
        if (!isDuel && !isTactical) {
          nextScore += 100;
          runningScore = nextScore;
          setScore(nextScore);
        }
        nextCorrect += 1;
        nextStreak += 1;
        setCorrectCount(nextCorrect);
        setStreak(nextStreak);
        setFloatText(
          isDuel
            ? "درست ✓"
            : nextStreak >= 2
              ? `+100 🔥×${nextStreak}`
              : "+100",
        );
        window.setTimeout(() => setFloatText(null), 700);
      } else {
        nextStreak = 0;
        setStreak(0);
        setShake(true);
        window.setTimeout(() => setShake(false), 360);
        if (isDuel) {
          setFloatText("غلط");
          window.setTimeout(() => setFloatText(null), 650);
        }
      }

      if (isLivesMode && !isCorrect) {
        nextLives = Math.max(0, lives - 1);
        setLives(nextLives);
        setFloatText(
          isStreak
            ? "استریک شکست"
            : `جان ${nextLives.toLocaleString("fa-IR")}`,
        );
        window.setTimeout(() => setFloatText(null), 700);
      }
    }

    setAnswers(nextAnswers);

    // Duel/tactical already waited minDelay in parallel with the API.
    const delayMs =
      isTactical || isDuel
        ? 0
        : isSpeed
          ? 180
          : isStreak
            ? 280
            : isSurvival
              ? 300
              : 320;
    window.setTimeout(() => {
      if (actionGen !== actionGenRef.current) return;
      const livesDead = isLivesMode && nextLives <= 0;
      const last =
        soloDone ||
        duelSeatDone ||
        livesDead ||
        isLastDeckQuestion;
      if (last) {
        if (livesDead && !soloDone && !isLastDeckQuestion) {
          answerInFlightRef.current = false;
          void endMatchEarly();
          return;
        }
        if (
          isTactical &&
          (tacticalNext === "pick" ||
            tacticalNext === "wait" ||
            tacticalNext === "done" ||
            tacticalNext === "play")
        ) {
          actionGenRef.current += 1;
          setRoundResult({
            next:
              tacticalNext === "pick" ||
              tacticalNext === "wait" ||
              tacticalNext === "done" ||
              tacticalNext === "play"
                ? tacticalNext
                : "wait",
            call:
              tacticalCall ||
              (tacticalNext === "wait"
                ? "راند تو تمام شد · منتظر حریف"
                : "پایان راند"),
            myCorrect: tacticalRoundMine,
            oppCorrect: tacticalRoundOpp,
            goalsYou: tacticalGoals,
            goalsOpp: tacticalOppGoals,
            categoryTitle: tacticalCategory,
            offers: tacticalOffers,
          });
          setDeck([]);
          setAnswers([]);
          setIndex(0);
          setSelected(null);
          setCorrectIdx(null);
          setLocked(true);
          setTimeLeft(secondsPerQ);
          setPhase("roundResult");
          answerInFlightRef.current = false;
          return;
        }
        answerInFlightRef.current = false;
        if (isSolo && matchId) {
          void fetch("/api/solo/complete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ matchId }),
          }).catch(() => {});
        }
        finish(isTactical ? tacticalGoals : runningScore, tacticalCorrect ?? nextCorrect, {
          waitingForOpponent: Boolean(isDuel && duelWaitingForOpponent),
          matchId,
          eloBefore: duelElo?.before,
          eloDelta: duelElo?.delta,
          eloAfter: duelElo?.after,
        });
      } else {
        setIndex((i) => i + 1);
        if (timerMode !== "session") setTimeLeft(secondsPerQ);
        setSelected(null);
        setCorrectIdx(null);
        answerInFlightRef.current = false;
        setLocked(false);
      }
    }, delayMs);
  }

  function continueAfterRoundResult() {
    if (!roundResult) return;
    const next = roundResult.next;
    const nextOffers = roundResult.offers;
    actionGenRef.current += 1;
    setLocked(false);
    setSelected(null);
    setCorrectIdx(null);
    setFloatText(null);

    if (next === "pick") {
      setOffers(nextOffers);
      setRoundBanner(roundResult.call);
      setRoundLabel("راند بعد · انتخاب تو");
      setRoundResult(null);
      setPhase("pick");
      return;
    }
    if (next === "wait") {
      setRoundResult(null);
      finish(roundResult.goalsYou, correctCount, {
        waitingForOpponent: true,
        matchId,
      });
      return;
    }
    if (next === "done") {
      setRoundResult(null);
      finish(roundResult.goalsYou, correctCount, { matchId });
      return;
    }
    // next === play — resume current match turn
    setRoundResult(null);
    setPhase("rules");
    void startMatch();
  }

  async function chooseCategory(categoryId: string) {
    if (!matchId || pickBusy) return;
    setPickBusy(true);
    setDeckError("");
    actionGenRef.current += 1;
    try {
      const pickUrl = isCategoryRival
        ? "/api/duel/category-rival/pick"
        : "/api/duel/tactical/pick";
      const res = await fetch(pickUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, categoryId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        questions?: ArenaQuestion[];
        roundLabel?: string;
        categoryTitle?: string;
        secondsPerQuestion?: number;
      };
      if (res.status === 401) {
        router.push("/prototype/login");
        return;
      }
      if (!res.ok || !data.ok || !data.questions?.length) {
        setDeckError(data.error || "انتخاب دسته ناموفق");
        return;
      }
      setDeck(stampDeck(data.questions));
      setRoundLabel(
        data.roundLabel ||
          (data.categoryTitle
            ? isCategoryRival
              ? `دربی · ${data.categoryTitle}`
              : data.categoryTitle
            : "راند"),
      );
      setTotalQ(data.questions.length);
      setIndex(0);
      setScore(0);
      setCorrectCount(0);
      setStreak(0);
      setAnswers([]);
      setSelected(null);
      setCorrectIdx(null);
      setLocked(false);
      answerInFlightRef.current = false;
      const secs = data.secondsPerQuestion ?? TIME_PER_Q;
      setSecondsPerQ(secs);
      setTimeLeft(secs);
      setPhase("playing");
    } catch {
      setDeckError("خطای شبکه");
    } finally {
      setPickBusy(false);
    }
  }

  if (phase === "grid" && matchId && gridView) {
    return <GridHandPanel matchId={matchId} mode={mode} initial={gridView} />;
  }

  if (phase === "roundResult" && roundResult) {
    const scored = roundResult.oppCorrect != null;
    const wonRound = scored && roundResult.call.includes("گل برای تو");
    const lostRound = scored && roundResult.call.includes("گل برای حریف");
    const drawRound = scored && roundResult.call.includes("مساوی");
    const title = scored
      ? roundResult.call
      : roundResult.next === "wait"
        ? "راند ثبت شد"
        : roundResult.call || "پایان راند";
    const stampText = wonRound
      ? "برد راند"
      : lostRound
        ? "باخت راند"
        : drawRound
          ? "مساوی"
          : roundResult.next === "wait"
            ? "منتظر"
            : "پایان راند";
    const stampClass = wonRound
      ? "result-stamp result-stamp-win"
      : lostRound
        ? "result-stamp result-stamp-loss"
        : "result-stamp result-stamp-draw";
    const boardTone = wonRound ? "is-win" : lostRound ? "is-loss" : drawRound ? "is-draw" : "";
    const cta =
      roundResult.next === "pick"
        ? "برو انتخاب دسته"
        : roundResult.next === "wait"
          ? "منتظر حریف"
          : roundResult.next === "done"
            ? "سوت پایان"
            : "ادامه بازی";

    return (
      <div className="tactic-pick-stage">
        <div className="tactic-pick-grid" aria-hidden />
        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3">
          <div className={`tactic-round-board ${boardTone}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="arena-live-dot" aria-hidden />
                <span className="text-[10px] font-black text-primary">ROUND DONE</span>
              </div>
              {roundResult.categoryTitle ? (
                <span className="angled-tag rounded-md border border-border/55 bg-bg/50 px-2 py-0.5">
                  <span className="text-[10px] font-black text-secondary">
                    {roundResult.categoryTitle}
                  </span>
                </span>
              ) : null}
            </div>

            <div className={stampClass}>{stampText}</div>
            <h1 className="font-display text-[24px] font-black leading-tight text-text">{title}</h1>

            {/* Goals — hero scoreline */}
            <div className="tactic-round-scoreline" aria-label="جدول گل">
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-2 py-3">
                <div className="text-[10px] font-bold text-secondary">تو</div>
                <div
                  className={`tactic-round-goal mt-1 ${
                    lostRound ? "text-danger" : wonRound ? "text-primary" : "text-text"
                  }`}
                >
                  {faNum(roundResult.goalsYou)}
                </div>
              </div>
              <div className="waiting-vs-badge">VS</div>
              <div className="rounded-2xl border border-rating/40 bg-rating/10 px-2 py-3">
                <div className="text-[10px] font-bold text-secondary">حریف</div>
                <div className="tactic-round-goal mt-1 text-rating">
                  {faNum(roundResult.goalsOpp)}
                </div>
              </div>
            </div>
            <p className="text-[10px] font-bold text-secondary">گل‌های مسابقه</p>

            {/* Round correct counts — secondary */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded-xl border border-border/50 bg-bg/45 px-3 py-2">
                <div className="text-[9px] font-bold text-secondary">درست این راند · تو</div>
                <div className="num-fa mt-0.5 text-lg font-black text-primary">
                  {faNum(roundResult.myCorrect)}
                </div>
              </div>
              <div className="rounded-xl border border-border/50 bg-bg/45 px-3 py-2">
                <div className="text-[9px] font-bold text-secondary">درست این راند · حریف</div>
                <div className="num-fa mt-0.5 text-lg font-black text-rating">
                  {scored ? faNum(roundResult.oppCorrect ?? 0) : "؟"}
                </div>
              </div>
            </div>

            {!scored && roundResult.next === "wait" ? (
              <p className="text-[11px] font-bold text-secondary">
                گل راند بعد از پاسخ حریف معلوم می‌شود
              </p>
            ) : null}

            <EmeraldButton
              onClick={() => continueAfterRoundResult()}
              className="home-cta-pulse inline-flex min-h-12 w-full items-center justify-center gap-2 text-base"
            >
              <PlayIcon />
              {cta}
            </EmeraldButton>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "pick") {
    const hotSlug = offers.reduce<{ slug: string; rate: number } | null>((best, offer) => {
      if (offer.attemptCount < 3) return best;
      const rate = offer.correctCount / offer.attemptCount;
      if (!best || rate > best.rate) return { slug: offer.slug, rate };
      return best;
    }, null)?.slug;

    return (
      <div className="tactic-pick-stage">
        <div className="tactic-pick-grid" aria-hidden />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2.5">
          <div className="tactic-pick-board">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="arena-live-dot" aria-hidden />
                <span className="text-[10px] font-black text-primary">
                  {isCategoryRival ? "RIVAL LIVE" : "TACTIC LIVE"}
                </span>
              </div>
              <span className="angled-tag rounded-md border border-coin/40 bg-coin/15 px-2 py-0.5">
                <span className="text-[10px] font-black text-coin">{roundLabel}</span>
              </span>
            </div>

            <div className="text-center">
              <h1 className="font-display text-[30px] font-black leading-none text-text">
                انتخاب زمین
              </h1>
              <p className="mt-1.5 text-[11px] font-bold text-secondary">
                {isCategoryRival
                  ? "لمس کارت = ۱۰ سؤال از همان دسته"
                  : "لمس کارت = شروع راند · برد راند یک گل"}
              </p>
            </div>

            {roundBanner ? (
              <p className="rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-center text-xs font-black text-primary animate-fade-pop">
                {roundBanner}
              </p>
            ) : null}

            <div className="flex flex-col gap-2">
              {offers.map((offer, i) => {
                const mastered =
                  offer.attemptCount > 0
                    ? Math.round((offer.correctCount / offer.attemptCount) * 100)
                    : 0;
                const isHot = hotSlug === offer.slug;
                return (
                  <button
                    key={offer.id}
                    type="button"
                    disabled={pickBusy}
                    onClick={() => void chooseCategory(offer.id)}
                    className={`tactic-pick-card ${isHot ? "is-hot" : ""}`}
                  >
                    <span className="tactic-pick-num num-fa">{faNum(i + 1)}</span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                            isHot
                              ? "border-primary/45 bg-primary/15 text-primary"
                              : "border-border/50 bg-bg/40 text-coin"
                          }`}
                        >
                          <TacticCatGlyph slug={offer.slug} />
                        </span>
                        <span className="truncate text-[15px] font-black text-text">
                          {offer.titleFa}
                        </span>
                        {isHot ? (
                          <span className="shrink-0 rounded-md bg-primary/20 px-1.5 py-0.5 text-[9px] font-black text-primary">
                            قوی‌ترین
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 block text-[10px] font-bold text-secondary">
                        {offer.attemptCount > 0
                          ? `${faNum(offer.correctCount)} درست از ${faNum(offer.attemptCount)} · ${faNum(offer.roundsWon)} گل`
                          : "زمین تازه · هنوز سابقه‌ای نیست"}
                      </span>
                      {offer.attemptCount > 0 ? (
                        <span className="tactic-pick-meter" aria-hidden>
                          <span style={{ width: `${Math.min(100, mastered)}%` }} />
                        </span>
                      ) : (
                        <span className="tactic-pick-meter" aria-hidden>
                          <span style={{ width: "8%", opacity: 0.35 }} />
                        </span>
                      )}
                    </span>
                    <span className="tactic-pick-cta">
                      {pickBusy ? (
                        "…"
                      ) : (
                        <>
                          برو
                          <PlayIcon className="h-3.5 w-3.5" />
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {deckError ? (
            <p className="mt-auto pt-3 text-center text-[11px] font-bold text-danger">{deckError}</p>
          ) : null}
        </div>
      </div>
    );
  }

  if (phase === "rules") {
    const opponentLabel = isDuel
      ? mode === "ranked"
        ? "حریف ناشناس"
        : "دوست مخفی"
      : isDaily
        ? "جدول امروز"
        : "رکورد";
    const opponentSub = isDuel ? "جواب مخفی" : isDaily ? "۱ تلاش" : "هدف شخصی";
    const meSub = isDuel
      ? `Elo ${faNum(meRating)}`
      : isDaily
        ? "تلاش آزاد"
        : `بهترین ${faNum(meBest)}`;
    const secsPerQ = isHigher ? 10 : isCareer ? 12 : isTactical ? TIME_PER_Q : TIME_PER_Q;
    const ruleChips = isCategoryRival
      ? [
          { k: "pick", t: "۳ پیشنهاد", s: "یک دسته قفل" },
          { k: "q", t: "۱۰ سؤال", s: "همان دک برای هر دو" },
          { k: "pts", t: "درست بیشتر", s: "برنده دربی" },
        ]
      : isTactical
        ? [
            { k: "rounds", t: "۶ راند", s: "هر راند ۵ سؤال" },
            { k: "goal", t: "برد = گل", s: "مساوی صفر" },
            { k: "pick", t: "۳ دسته", s: "انتخاب هر راند" },
          ]
        : isDuel
          ? [
              { k: "q", t: `${faNum(Q_COUNT)} سؤال`, s: `${faNum(secsPerQ)}ث هر کدام` },
              { k: "hide", t: "حریف مخفی", s: "تا سوت پایان" },
              { k: "pts", t: "درست +۱۰۰", s: "فوری برای تو" },
            ]
        : isDaily
          ? [
              { k: "q", t: `${faNum(Q_COUNT)} سؤال`, s: `${faNum(TIME_PER_Q)}ث` },
              { k: "try", t: "۱ تلاش", s: "امروز" },
              { k: "board", t: "جدول", s: "لیدربورد روزانه" },
            ]
          : [
              {
                k: "q",
                t: `${faNum(
                  isKit || isLogo || isSilhouette || isStadium || isMissing || isCareer
                    ? 8
                    : isHigher
                      ? 10
                      : isSpeed
                        ? 0
                        : isMarathon
                          ? 90
                          : isPenalty
                            ? 5
                            : Q_COUNT,
                )} ${isSpeed ? "ثانیه" : "سؤال"}`,
                s: isSpeed
                  ? "هرچه بیشتر"
                  : isSurvival
                    ? "۳ جان"
                    : isStreak
                      ? "یک اشتباه = پایان"
                      : isPractice
                        ? "بدون جایزه"
                        : `${faNum(secsPerQ)}ث / سؤال`,
              },
              {
                k: "mode",
                t: modeMeta.titleFa,
                s: modeMeta.badge,
              },
              {
                k: "goal",
                t: isSolo ? "رکورد" : "امتیاز",
                s: isSolo ? faNum(meBest) : "ثبت در کارنامه",
              },
            ];

    return (
      <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        {kickFlash ? <div className="arena-kick-flash pointer-events-none absolute inset-0 z-40" /> : null}

        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              "linear-gradient(#69DDA0 1px, transparent 1px), linear-gradient(90deg, #69DDA0 1px, transparent 1px)",
            backgroundSize: "26px 26px",
          }}
        />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
          {/* Compact chrome */}
          <div className="mb-2 flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => router.push(isDaily ? "/prototype/home2" : "/prototype/play")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-bg/80 text-sm font-black text-secondary active:scale-95"
              aria-label="بازگشت"
            >
              ✕
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="arena-kickoff-whistle">
                  <span className="arena-live-dot" aria-hidden />
                  KICKOFF
                </span>
                <span className={`rounded-md border px-1.5 py-0.5 ${modeMeta.accent}`}>
                  <span className="text-[9px] font-black">{modeMeta.titleEn}</span>
                </span>
              </div>
            </div>
            <div
              className={`rounded-xl border px-2.5 py-1 text-center ${
                isDaily
                  ? "border-coin/45 bg-coin/10 text-coin"
                  : "border-primary/40 bg-primary/10 text-primary"
              }`}
              title="زمان هر سؤال"
            >
              <div className="num-fa text-base font-black leading-none">{faNum(secsPerQ)}</div>
              <div className="mt-0.5 text-[8px] font-bold text-secondary">ث / سؤال</div>
            </div>
          </div>

          {/* One composition: pitch + fighters + rules */}
          <div className={`arena-kickoff-board ${isDaily ? "is-daily" : ""}`}>
            <div className="arena-kickoff-pitch" aria-hidden>
              <span className="arena-kickoff-ball" />
              <div className="arena-kickoff-fighters">
                <div className="arena-fighter arena-fighter-you">
                  <PlayerAvatar
                    name={meName}
                    avatarKey={livePlayer?.avatarKey}
                    size="md"
                    className="arena-fighter-avatar !rounded-full"
                  />
                  <div className="max-w-full truncate px-0.5 text-[10px] font-black text-text">
                    {meName}
                  </div>
                  <div className="num-fa text-[9px] font-bold text-primary">{meSub}</div>
                </div>

                <div className="waiting-vs-badge">VS</div>

                <div className="arena-fighter arena-fighter-foe">
                  <PlayerAvatar
                    name={opponentLabel}
                    avatarKey={null}
                    size="md"
                    className={`arena-fighter-avatar !rounded-full ${
                      isDuel ? "!border-rating/60" : "!border-coin/60"
                    }`}
                    ring={false}
                  />
                  <div className="max-w-full truncate px-0.5 text-[10px] font-black text-text">
                    {opponentLabel}
                  </div>
                  <div
                    className={`text-[9px] font-bold ${
                      isDuel ? "text-rating" : isDaily ? "text-coin" : "text-secondary"
                    }`}
                  >
                    {opponentSub}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-3.5 pb-3.5 pt-3 text-center">
              <h1 className="font-display text-[28px] font-black leading-none text-text">
                {isTactical ? "انتخاب زمین" : modeMeta.titleFa}
              </h1>
              <p className="mt-1.5 text-[11px] font-bold leading-relaxed text-secondary">
                {isTactical
                  ? "سوت بزن · یکی از ۳ دسته را انتخاب کن"
                  : isDuel
                    ? "جواب خودت فوری · امتیاز حریف مخفی"
                    : modeMeta.badge}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-1.5">
                {ruleChips.map((chip) => (
                  <div key={chip.k} className="arena-rule-chip">
                    <div className="text-[11px] font-black text-text">{chip.t}</div>
                    <div className="mt-0.5 text-[9px] font-bold leading-tight text-secondary">
                      {chip.s}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-auto shrink-0 space-y-1.5 pt-3">
            {deckError ? (
              <p className="text-center text-[11px] font-bold text-danger">{deckError}</p>
            ) : null}
            {isDaily ? (
              <button
                type="button"
                onClick={() => void startMatch()}
                disabled={deckLoading}
                className="game-btn-gold home-cta-pulse inline-flex min-h-13 w-full items-center justify-center gap-2 text-base disabled:opacity-60"
              >
                <PlayIcon />
                {deckLoading ? "در حال بارگذاری…" : modeMeta.kickCta}
              </button>
            ) : (
              <EmeraldButton
                onClick={() => void startMatch()}
                disabled={deckLoading}
                className="home-cta-pulse inline-flex min-h-13 w-full items-center justify-center gap-2 text-base disabled:opacity-60"
              >
                <PlayIcon />
                {deckLoading ? "در حال بارگذاری…" : modeMeta.kickCta}
              </EmeraldButton>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (phase === "exit") {
    return (
      <div className="flex h-full min-h-0 flex-1 items-center justify-center p-5">
        <div className="game-card relative w-full overflow-hidden space-y-4 border-danger/40 p-5 text-center">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(237,139,145,0.18),transparent_60%)]" />
          <div className="relative z-10 text-4xl" aria-hidden>
            🟥
          </div>
          <h2 className="relative z-10 text-xl font-black text-text">خروج از بازی؟</h2>
          <p className="relative z-10 text-sm font-bold leading-relaxed text-secondary">
            {modeMeta.exitNote}
          </p>
          <EmeraldButton onClick={() => setPhase("playing")} className="min-h-12">
            ادامه
          </EmeraldButton>
          <DarkButton
            className="min-h-12 border-danger/60 text-danger"
            onClick={() => router.push("/prototype/home2")}
          >
            تأیید خروج
          </DarkButton>
        </div>
      </div>
    );
  }

  const q = deck[index];
  const liveTotal = deck.length || totalQ || Q_COUNT;
  const displayTime = timerMode === "session" ? sessionLeft : timeLeft;
  const timeDenom =
    timerMode === "session" ? Math.max(1, sessionSeconds) : Math.max(1, secondsPerQ);
  const timePct = Math.max(0, (displayTime / timeDenom) * 100);
  const urgent = displayTime <= (timerMode === "session" ? 10 : 5);
  const critical = displayTime <= (timerMode === "session" ? 5 : 3);
  const isHigherQ = q?.template === "HIGHER_LOWER" || isHigher;
  const isCareerQ = q?.template === "CAREER_PATH" || isCareer;
  const isMissingQ = q?.template === "MISSING_XI" || isMissing;
  const isKitQ = q?.payload?.kind === "kit" || (isKit && !q?.payload?.kind);
  const isLogoQ = q?.payload?.kind === "logo" || (isLogo && !q?.payload?.kind);
  const isSilhouetteQ =
    q?.payload?.kind === "silhouette" || (isSilhouette && !q?.payload?.kind);
  const isStadiumQ =
    q?.payload?.kind === "stadium" || (isStadium && !q?.payload?.kind);

  if (!q) {
    return (
      <div className="flex h-full flex-1 flex-col items-center justify-center gap-3 p-5 text-center">
        <p className="text-sm font-bold text-danger">{deckError || "دک سؤال خالی است"}</p>
        <EmeraldButton onClick={() => setPhase("rules")}>بازگشت به قوانین</EmeraldButton>
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden ${shake ? "animate-shake" : ""}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(#69DDA0 1px, transparent 1px), linear-gradient(90deg, #69DDA0 1px, transparent 1px)",
            backgroundSize: "26px 26px",
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-[radial-gradient(ellipse_at_50%_0%,rgba(105,221,160,0.2),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-[radial-gradient(ellipse_at_50%_100%,rgba(145,183,237,0.1),transparent_70%)]" />
      {urgent ? (
        <div className="pointer-events-none absolute inset-0 z-[5] bg-[radial-gradient(ellipse_at_50%_0%,rgba(237,139,145,0.18),transparent_55%)]" />
      ) : null}

      {floatText ? (
        <div
          className={`animate-float-score pointer-events-none absolute left-1/2 top-[28%] z-30 -translate-x-1/2 whitespace-nowrap text-3xl font-black ${
            floatText === "غلط" || floatText.startsWith("جان") || floatText.includes("شکست")
              ? "text-danger drop-shadow-[0_0_18px_rgba(237,139,145,0.75)]"
              : "text-primary drop-shadow-[0_0_18px_rgba(105,221,160,0.8)]"
          }`}
        >
          {floatText}
        </div>
      ) : null}

      {/* Hooks: timer + question + tappable options. HUD stays quiet. */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="arena-broadcast-hud mb-2.5 shrink-0 overflow-hidden px-2.5 py-2">
          <div className="mb-1.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPhase("exit")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-bg/80 text-sm font-black text-secondary active:scale-95"
              aria-label="خروج"
            >
              ✕
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="arena-live-dot" aria-hidden />
                <span className="text-[10px] font-black tracking-wide text-danger">زنده</span>
                <span className={`rounded-md border px-1.5 py-0.5 ${modeMeta.accent}`}>
                  <span className="text-[9px] font-black">{modeMeta.titleEn}</span>
                </span>
              </div>
              <div className="mt-0.5 truncate text-[11px] font-extrabold text-secondary">
                <span className="text-text">
                  {isSpeed || isStreak || isMarathon
                    ? `سؤال ${(index + 1).toLocaleString("fa-IR")}${
                        isMarathon ? ` / ${liveTotal.toLocaleString("fa-IR")}` : ""
                      }`
                    : isPenalty
                      ? `ضربه ${(index + 1).toLocaleString("fa-IR")} از ${liveTotal.toLocaleString("fa-IR")}`
                    : `سؤال ${(index + 1).toLocaleString("fa-IR")} از ${liveTotal.toLocaleString("fa-IR")}`}
                </span>
                <span className="mx-1 text-border">·</span>
                <span className="text-primary">{q.category}</span>
              </div>
            </div>

            <div
              className={`flex h-[52px] min-w-[52px] shrink-0 flex-col items-center justify-center rounded-2xl border px-1.5 ${
                isStreak
                  ? "border-danger/40 bg-danger/10"
                  : isPenalty
                    ? "border-coin/40 bg-coin/10"
                  : isSurvival
                    ? "border-fan/35 bg-fan/10"
                    : isDuel
                      ? "border-primary/35 bg-primary/10"
                      : "border-coin/35 bg-coin/10"
              }`}
            >
              {isStreak ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">زنجیره</span>
                  <span className="font-[family-name:var(--font-display)] text-xl leading-none tabular-nums text-danger">
                    🔥{streak.toLocaleString("fa-IR")}
                  </span>
                </>
              ) : isPenalty ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">گل</span>
                  <span className="font-[family-name:var(--font-display)] text-xl leading-none tabular-nums text-coin">
                    {correctCount.toLocaleString("fa-IR")}
                    <span className="text-[10px] text-coin/70">
                      /{liveTotal.toLocaleString("fa-IR")}
                    </span>
                  </span>
                </>
              ) : isSurvival ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">جان</span>
                  <span className="font-[family-name:var(--font-display)] text-xl leading-none tabular-nums text-fan">
                    {"♥".repeat(Math.max(0, lives))}
                    <span className="text-border">{"♡".repeat(Math.max(0, 3 - lives))}</span>
                  </span>
                </>
              ) : isDuel ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">درست</span>
                  <span className="font-[family-name:var(--font-display)] text-xl leading-none tabular-nums text-primary">
                    {correctCount.toLocaleString("fa-IR")}
                    <span className="text-[10px] text-primary/70">
                      /{liveTotal.toLocaleString("fa-IR")}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[9px] font-bold text-secondary">
                    {streak >= 2 ? `🔥${streak.toLocaleString("fa-IR")}` : "امتیاز"}
                  </span>
                  <span className="font-[family-name:var(--font-display)] text-xl leading-none tabular-nums text-coin">
                    {score.toLocaleString("fa-IR")}
                  </span>
                </>
              )}
            </div>

            {/* Timer = fold hook */}
            <div
              className={`arena-timer-ring flex h-[56px] min-w-[62px] shrink-0 flex-col items-center justify-center rounded-2xl border ${
                urgent
                  ? "border-danger/70 bg-danger/10 shadow-[0_0_22px_rgba(237,139,145,0.35)]"
                  : "border-primary/50 bg-bg shadow-[0_0_20px_rgba(105,221,160,0.28)]"
              } ${critical ? "animate-timer-critical" : urgent ? "animate-timer-urgent" : ""}`}
              aria-live="polite"
              aria-label={`${displayTime} ثانیه مانده`}
            >
              <div
                className={`font-[family-name:var(--font-display)] text-[32px] leading-none tabular-nums ${
                  urgent ? "text-danger" : "text-primary"
                }`}
              >
                {String(displayTime).padStart(2, "0")}
              </div>
            </div>
          </div>

          <div className="mb-1.5 h-2 w-full overflow-hidden rounded-full bg-bg/90 shadow-inner">
            <div
              className={`h-full rounded-full transition-all duration-1000 linear ${
                urgent
                  ? "bg-gradient-to-l from-danger via-[#ED8B91] to-[#C84B55]"
                  : "bg-gradient-to-l from-primary via-[#7EF0B5] to-[#3CB878]"
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>

          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${liveTotal}, minmax(0,1fr))` }}
            aria-hidden
          >
            {Array.from({ length: liveTotal }).map((_, i) => {
              const ans = answers[i];
              let cls = "bg-bg/80 border border-border/50";
              if (ans) {
                cls = ans.isCorrect
                  ? "bg-primary shadow-[0_0_8px_#69DDA0] border-primary/50"
                  : "bg-danger border-danger/50";
              } else if (i === index) {
                cls = "bg-text/75 border-text/40 arena-seg-pulse";
              }
              return <div key={i} className={`h-1.5 rounded-full ${cls}`} />;
            })}
          </div>
        </div>

        <div
          key={index}
          className="arena-jumbotron animate-q-in relative mb-2.5 shrink-0 px-3.5 py-4 text-center"
        >
          <p className="text-[17px] font-black leading-[1.75] text-text drop-shadow-sm">{q.prompt}</p>
          {isCareerQ && q.payload?.clubs?.length ? (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {q.payload.clubs.map((club, i) => (
                <span
                  key={`${club.name}-${i}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-xp/35 bg-xp/10 px-2 py-1 text-[10px] font-black text-text"
                >
                  <span>{club.flag ?? "⚽"}</span>
                  <span>{club.name}</span>
                  {club.years ? (
                    <span className="font-bold text-secondary">{club.years}</span>
                  ) : null}
                </span>
              ))}
            </div>
          ) : null}
          {isCareerQ && q.payload?.hint && !locked ? (
            <p className="mt-2 text-[10px] font-bold text-xp/90">راهنما: {q.payload.hint}</p>
          ) : null}
          {isHigherQ && q.payload ? (
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-border/45 bg-bg/50 px-2 py-2.5">
                <p className="text-[9px] font-bold text-secondary">لنگر</p>
                <p className="mt-1 text-xs font-black text-text">{q.payload.anchor?.name}</p>
                <p className="mt-1 text-[10px] font-bold text-fan">{q.payload.statLabelFa}</p>
              </div>
              <div className="rounded-xl border border-fan/40 bg-fan/10 px-2 py-2.5">
                <p className="text-[9px] font-bold text-fan">چالش</p>
                <p className="mt-1 text-xs font-black text-text">{q.payload.challenge?.name}</p>
                <p className="mt-1 text-[10px] font-bold text-secondary">؟ نسبت به لنگر</p>
              </div>
            </div>
          ) : null}
          {isMissingQ && q.payload?.slots?.length ? (
            <div className="mt-3">
              <div className="mb-2 flex items-center justify-center gap-2 text-[10px] font-bold text-secondary">
                <span className="font-black text-money">{q.payload.teamName}</span>
                {q.payload.formation ? (
                  <span className="rounded-md border border-border/50 px-1.5 py-0.5">
                    {q.payload.formation}
                  </span>
                ) : null}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {q.payload.slots.map((slot, i) => {
                  const blank = slot.name == null || i === q.payload?.blankIndex;
                  return (
                    <div
                      key={`${slot.pos}-${i}`}
                      className={`rounded-lg border px-1 py-1.5 text-center ${
                        blank
                          ? "border-money/50 bg-money/15 shadow-[0_0_12px_rgba(105,221,160,0.15)]"
                          : "border-border/40 bg-bg/45"
                      }`}
                    >
                      <div className="text-[8px] font-bold text-secondary">{slot.pos}</div>
                      <div
                        className={`mt-0.5 truncate text-[10px] font-black ${
                          blank ? "text-money" : "text-text"
                        }`}
                      >
                        {blank ? "؟" : slot.name}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          {(isKitQ || isLogoQ || isSilhouetteQ || isStadiumQ) && q.payload ? (
            <VisualAssetPanel questionId={q.id} payload={q.payload} />
          ) : null}
          {urgent && !locked ? (
            <p className="mt-2 text-[11px] font-black text-danger">
              {displayTime.toLocaleString("fa-IR")}ث · زود باش
            </p>
          ) : null}
          {isDuel && !locked ? (
            <p className="mt-2 text-[10px] font-bold text-rating/80">
              درست/غلط همین لحظه · نتیجه حریف مخفی
            </p>
          ) : null}
          {isDuel && locked ? (
            <p
              className={`mt-2 text-[11px] font-black ${
                correctIdx === null
                  ? "text-rating"
                  : selected === correctIdx
                    ? "text-primary"
                    : "text-danger"
              }`}
            >
              {correctIdx === null
                ? "در حال ثبت…"
                : selected === correctIdx
                  ? "درست"
                  : selected === null
                    ? "وقت تمام · غلط"
                    : "غلط"}
              {isTactical && correctIdx !== null
                ? ` · این راند ${correctCount.toLocaleString("fa-IR")}/${liveTotal.toLocaleString("fa-IR")}`
                : ""}
            </p>
          ) : null}
          {deckError ? (
            <p className="mt-2 text-[11px] font-bold text-danger">{deckError}</p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              className="text-[10px] font-bold text-secondary underline-offset-2 hover:text-text hover:underline"
              onClick={() => {
                setReportMsg("");
                setReportOpen((v) => !v);
              }}
            >
              گزارش سؤال
            </button>
            {reportMsg ? (
              <span className="text-[10px] font-bold text-primary">{reportMsg}</span>
            ) : null}
          </div>
          {reportOpen ? (
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {(
                [
                  ["typo", "غلط املا"],
                  ["wrong_answer", "پاسخ اشتباه"],
                  ["offensive", "نامناسب"],
                  ["duplicate", "تکراری"],
                  ["other", "سایر"],
                ] as const
              ).map(([reason, label]) => (
                <button
                  key={reason}
                  type="button"
                  disabled={reportBusy}
                  className="rounded-lg border border-border/50 bg-bg/70 px-2 py-1 text-[10px] font-black text-secondary disabled:opacity-50"
                  onClick={() => {
                    void (async () => {
                      setReportBusy(true);
                      setReportMsg("");
                      try {
                        const res = await fetch("/api/questions/report", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ questionId: q.id, reason }),
                        });
                        const data = (await res.json()) as { ok?: boolean; error?: string };
                        if (!res.ok || !data.ok) {
                          setReportMsg(data.error || "گزارش ثبت نشد");
                          return;
                        }
                        setReportMsg("گزارش ثبت شد");
                        setReportOpen(false);
                      } catch {
                        setReportMsg("اتصال برقرار نشد");
                      } finally {
                        setReportBusy(false);
                      }
                    })();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div
          key={`opts-${index}`}
          className="animate-q-in flex min-h-0 flex-1 flex-col gap-2"
          style={{ animationDelay: "40ms" }}
        >
          {q.options.map((opt, idx) => {
            const graded = locked && correctIdx !== null;
            const pending = locked && !graded && idx === selected;
            let cls = "arena-option arena-option-fill arena-option-playable";
            if (locked) {
              if (graded && idx === correctIdx) {
                cls += " opt-correct";
              } else if (graded && idx === selected) {
                cls += " opt-wrong";
              } else if (pending) {
                cls += " opt-locked animate-radar";
              } else {
                cls += " opt-dim";
              }
            }
            return (
              <button
                key={opt.key}
                type="button"
                disabled={locked}
                onClick={() => void resolveAnswer(idx)}
                className={`${cls} flex w-full flex-1 items-center gap-3 px-3.5 py-3 text-right`}
                style={!locked ? { animationDelay: `${idx * 60}ms` } : undefined}
              >
                <span
                  className={`hex-badge hex-badge-lg shrink-0 border ${
                    graded && idx === correctIdx
                      ? "border-primary/60 text-primary"
                      : graded && idx === selected
                        ? "border-danger/60 text-danger"
                        : pending
                          ? "border-rating/60 text-rating"
                          : "border-primary/45 text-primary"
                  }`}
                >
                  {LETTERS[idx]}
                </span>
                <span className="flex-1 text-[16px] font-black leading-snug text-text">{opt.text}</span>
                {pending ? (
                  <span className="shrink-0 rounded-lg bg-rating/25 px-2 py-1 text-xs font-black text-rating">
                    …
                  </span>
                ) : null}
                {graded && idx === correctIdx ? (
                  <span className="shrink-0 text-lg font-black text-primary" aria-hidden>
                    ✓
                  </span>
                ) : null}
                {graded && idx === selected && idx !== correctIdx ? (
                  <span className="shrink-0 text-lg font-black text-danger" aria-hidden>
                    ✕
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
