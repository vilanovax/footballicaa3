"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import { ReportQuestionButton } from "@/components/prototype/ReportQuestionButton";
import { MissingXiPitch } from "@/components/prototype/MissingXiPitch";
import { InviteCodeTicket } from "@/components/prototype/InviteCodeTicket";
import { FlameIcon } from "@/components/prototype/GameMarks";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { faNum } from "@/lib/fa-num";
import { readPlayerPrefs } from "@/lib/player-prefs";
import { completeSoloMatchClient } from "@/lib/solo-complete-client";
import { GridHandPanel, type GridView } from "@/components/prototype/GridHandPanel";
import { TacticFolderPick } from "@/components/prototype/TacticFolderPick";
import { BadgeMedal } from "@/components/prototype/BadgeMedal";
import { parseVisionMode, VISION_MODE_META } from "@/lib/vision";

/** `"folder"` = Farsify experiment; `"list"` = previous card list (rollback). */
const TACTIC_PICK_UI: "list" | "folder" = "list";

const VisualAssetPanel = dynamic(
  () =>
    import("@/components/prototype/VisualAssetPanel").then((m) => m.VisualAssetPanel),
  {
    ssr: false,
    loading: () => (
      <div
        className="mx-auto mt-3 h-28 w-[46%] max-w-40 animate-pulse rounded-2xl border border-border/40 bg-elevated/50"
        aria-hidden
      />
    ),
  },
);

const Q_COUNT = 10;
const TIME_PER_Q = 15;
/** Hold on revealed correct answer so the player can learn it. */
/** Brief hold after server grades — long enough to read, short enough for rhythm. */
const ANSWER_REVEAL_MS = 650;
const LETTERS = ["الف", "ب", "ج", "د"];

type Phase = "rules" | "invite" | "pick" | "playing" | "roundResult" | "exit" | "grid";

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
    anchor?: { name: string; value?: number };
    challenge?: { name: string; value?: number };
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

/** Options keep their bank key after shuffle; the on-screen slot is not that key. */
function indexOfKey(key: string, options: { key: string }[]) {
  const want = key.toUpperCase();
  return options.findIndex((opt) => opt.key.toUpperCase() === want);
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
  const meHigherBest = livePlayer?.higherBestStreak ?? 0;
  const [modeBest, setModeBest] = useState<number | null>(null);
  const [catTitleFa, setCatTitleFa] = useState<string | null>(null);
  const [dailyGate, setDailyGate] = useState<{
    ready: boolean;
    completed: boolean;
    matchId: string | null;
  }>({ ready: false, completed: false, matchId: null });
  const answerInFlightRef = useRef(false);
  const actionGenRef = useRef(0);
  const isTactical = mode === "tactical" || mode === "tactical-ranked";
  const isTacticalRanked = mode === "tactical-ranked" || (isTactical && params.get("ranked") === "1");
  const isCategoryRival = mode === "category-rival";
  const isDaily = mode === "daily";
  const isWeeklyCup = mode === "weekly-cup";
  const isCareer = mode === "career";
  const isHigherSolo = mode === "higher";
  const isHigherDuel = mode === "higher-duel";
  const isHigher = isHigherSolo || isHigherDuel;
  const isDuel =
    mode === "ranked" ||
    mode === "friendly" ||
    isTactical ||
    isCategoryRival ||
    isHigherDuel;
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
  const [clubPath, setClubPath] = useState(
    () => Boolean(catParam && catParam.startsWith("club-")),
  );
  const [clubKhan, setClubKhan] = useState(1);
  const [clubBadge, setClubBadge] = useState<{
    code: string;
    titleFa: string;
    khan: number;
  } | null>(null);
  const [clubTitleFa, setClubTitleFa] = useState<string | null>(null);
  const [lifelines, setLifelines] = useState({ skip: 0, eliminate: 0, extraLife: 0 });
  const [hiddenKeys, setHiddenKeys] = useState<string[]>([]);
  const [lifelineBusy, setLifelineBusy] = useState(false);
  const [maxLives, setMaxLives] = useState(3);
  const isLivesMode = isSurvival || isStreak || clubPath;
  /** Server-graded single-player paths (solo content + vision + daily). */
  const isSolo =
    mode === "solo" ||
    isCareer ||
    isHigherSolo ||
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
    : isHigherSolo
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
        titleEn: "کاپ هفتگی",
        titleFa: "کاپ هفتگی",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "دسته هفته · ۱۰ سؤال · جدول ۷روزه",
        kickCta: "سوت شروع · کاپ هفته",
        exitNote: "خروج الان = بدون ثبت در جدول هفته",
      };
    }
    if (isCategoryRival) {
      return {
        titleEn: "دربی دسته",
        titleFa: "دربی دسته",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "۳ پیشنهاد · ۱۰ سؤال از یک دسته",
        kickCta: "سوت شروع · انتخاب زمین",
        exitNote: "خروج الان = این نوبت نیمه‌کاره می‌ماند",
      };
    }
    if (isTactical) {
      return {
        titleEn: isTacticalRanked ? "تاکتیک رتبه‌ای" : "تاکتیک",
        titleFa: isTacticalRanked ? "تاکتیک رتبه‌ای" : "تاکتیک",
        accent: isTacticalRanked
          ? "text-rating border-rating/50 bg-rating/15"
          : "text-primary border-primary/50 bg-primary/15",
        badge: isTacticalRanked
          ? "رتبه با انسان · اگر کسی نبود حریف جایگزین"
          : "۳ انتخاب دسته · هر برد یک گل",
        kickCta: "سوت شروع · انتخاب دسته",
        exitNote: isTacticalRanked
          ? "خروج الان = این نوبت نیمه‌کاره می‌ماند"
          : "خروج الان = این نوبت نیمه‌کاره می‌ماند",
      };
    }
    if (mode === "ranked") {
      return {
        titleEn: "دوئل رتبه‌ای",
        titleFa: "دوئل رتبه‌ای",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "تأثیر روی رتبه",
        kickCta: existingMatchId ? "ادامه · از همان سؤال" : "سوت شروع · برو سؤال ۱",
        exitNote: "خروج موقت · نوبت می‌ماند و از خانه ادامه می‌دهی",
      };
    }
    if (mode === "friendly") {
      return {
        titleEn: wantPrivate ? "دعوت دوست" : "دوئل دوستانه",
        titleFa: wantPrivate ? "دعوت دوست" : "دوئل دوستانه",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: wantPrivate
          ? "کد دعوت · بدون صف عمومی"
          : "بدون رتبه · حریف واقعی یا تمرینی",
        kickCta: existingMatchId ? "ادامه · از همان سؤال" : "سوت شروع · برو سؤال ۱",
        exitNote: "خروج موقت · پیشرفت می‌ماند و از خانه ادامه می‌دهی",
      };
    }
    if (mode === "daily") {
      return {
        titleEn: "چالش روزانه",
        titleFa: "چالش امروز",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "اسطوره‌های جام جهانی · ۱ تلاش",
        kickCta: "سوت شروع · چالش امروز",
        exitNote: "خروج الان = تلاش امروز می‌سوزد",
      };
    }
    if (isCareer) {
      return {
        titleEn: "مسیر باشگاهی",
        titleFa: "مسیر باشگاهی",
        accent: "text-xp border-xp/50 bg-xp/15",
        badge: "ترتیب باشگاه‌ها · حدس بازیکن",
        kickCta: "سوت شروع · مسیر ۱",
        exitNote: "خروج الان = بدون پاداش مسیر",
      };
    }
    if (isHigherDuel) {
      return {
        titleEn: "بیشتر/کمتر · حریف",
        titleFa: "بیشتر/کمتر · حریف",
        accent: "text-fan border-fan/50 bg-fan/15",
        badge: "زنجیره مشترک · دیرتر اشتباه کنی می‌بری",
        kickCta: "سوت شروع · دوئل آمار",
        exitNote: "خروج الان = زنجیره تا همین‌جا برای حریف می‌ماند",
      };
    }
    if (isHigher) {
      return {
        titleEn: "بیشتر یا کمتر",
        titleFa: "بیشتر یا کمتر",
        accent: "text-fan border-fan/50 bg-fan/15",
        badge: "هر کارت جدا · تا ۱۲ مقایسه یا اولین غلط",
        kickCta: "سوت شروع · کارت ۱",
        exitNote: "خروج الان = زنجیره تا همین‌جا ثبت می‌شود",
      };
    }
    if (isMissing) {
      return {
        titleEn: "ترکیب ناقص",
        titleFa: "ترکیب ناقص",
        accent: "text-money border-money/50 bg-money/15",
        badge: "۱۰ نفر پر · یک جای خالی",
        kickCta: "سوت شروع · ترکیب ۱",
        exitNote: "خروج الان = بدون پاداش ترکیب",
      };
    }
    if (isKit) {
      return {
        titleEn: "کیت کوئیز",
        titleFa: "کیت کوئیز",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "پیراهن مینیمال · حدس باشگاه",
        kickCta: "سوت شروع · کیت ۱",
        exitNote: "خروج الان = بدون پاداش کیت",
      };
    }
    if (isLogo) {
      return {
        titleEn: "لوگو کوئیز",
        titleFa: "لوگو کوئیز",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "نشان مینیمال · سخت = زوم",
        kickCta: "سوت شروع · لوگو ۱",
        exitNote: "خروج الان = بدون پاداش لوگو",
      };
    }
    if (isSilhouette) {
      return {
        titleEn: "سایه بازیکن",
        titleFa: "سایه بازیکن",
        accent: "text-fan border-fan/50 bg-fan/15",
        badge: "سایه مشکی · سخت = بدون راهنما",
        kickCta: "سوت شروع · سایه ۱",
        exitNote: "خروج الان = بدون پاداش سایه",
      };
    }
    if (isStadium) {
      return {
        titleEn: "استادیوم",
        titleFa: "استادیوم",
        accent: "text-primary border-primary/50 bg-primary/15",
        badge: "نمای هوایی مینیمال · سخت = بدون شهر",
        kickCta: "سوت شروع · استادیوم ۱",
        exitNote: "خروج الان = بدون پاداش استادیوم",
      };
    }
    if (isSpeed) {
      return {
        titleEn: "سرعت",
        titleFa: "سرعت",
        accent: "text-danger border-danger/50 bg-danger/15",
        badge: "۶۰ ثانیه رگباری · هرچه بیشتر بهتر",
        kickCta: "سوت شروع · کرونومتر",
        exitNote: "خروج الان = بدون پاداش سرعت",
      };
    }
    if (isSurvival) {
      return {
        titleEn: "بقا",
        titleFa: "بقا",
        accent: "text-fan border-fan/50 bg-fan/15",
        badge: "۳ جان · اشتباه = یک جان کمتر",
        kickCta: "سوت شروع · بقا ۱",
        exitNote: "خروج الان = بدون پاداش بقا",
      };
    }
    if (isStreak) {
      return {
        titleEn: "استریک",
        titleFa: "استریک",
        accent: "text-danger border-danger/50 bg-danger/15",
        badge: "یک اشتباه = پایان · زنجیره را نگه دار",
        kickCta: "سوت شروع · استریک",
        exitNote: "خروج الان = بدون پاداش استریک",
      };
    }
    if (isMarathon) {
      return {
        titleEn: "ماراتن",
        titleFa: "ماراتن",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "تا ۹۰ سؤال · استقامت کلاسیک",
        kickCta: "سوت شروع · ماراتن",
        exitNote: "خروج الان = بدون پاداش ماراتن",
      };
    }
    if (isPenalty) {
      return {
        titleEn: "پنالتی",
        titleFa: "پنالتی",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: "۵ ضربه · ۸ ثانیه هر شوت",
        kickCta: "سوت شروع · پنالتی ۱",
        exitNote: "خروج الان = بدون پاداش پنالتی",
      };
    }
    if (isPractice) {
      return {
        titleEn: "تمرین",
        titleFa: "تمرین",
        accent: "text-secondary border-border/60 bg-elevated/40",
        badge: "۱۰ سؤال · بدون جایزه و میشن",
        kickCta: "سوت شروع · تمرین",
        exitNote: "تمرین · خروج بدون جریمه اقتصادی",
      };
    }
    const diffFa =
      diffParam === "EASY"
        ? "آسان"
        : diffParam === "MEDIUM"
          ? "متوسط"
          : diffParam === "HARD"
            ? "سخت"
            : "";
    const catLabel = catTitleFa ? ` · ${catTitleFa}` : catParam ? " · دسته" : "";
    const diffLabel = diffFa ? ` · ${diffFa}` : "";
    if (clubPath) {
      const prize =
        clubBadge?.titleFa?.split("·").pop()?.trim() ||
        clubBadge?.titleFa ||
        `بج خان ${clubKhan}`;
      const clubName = clubTitleFa ? ` · ${clubTitleFa}` : "";
      return {
        titleEn: "مسیر باشگاه",
        titleFa: "مسیر باشگاه",
        accent: "text-coin border-coin/50 bg-coin/15",
        badge: `خان ${clubKhan} از ۷ · جایزه: ${prize}${clubName}`,
        kickCta: `سوت شروع · خان ${clubKhan}`,
        exitNote: "خروج الان = اگر خان پاک نشود روی همین خان می‌مانی",
      };
    }
    return {
      titleEn: "سولو",
      titleFa: "سولو کلاسیک",
      accent: "text-primary border-primary/50 bg-primary/15",
      badge: `بانک آنلاین · رکورد${catLabel}${diffLabel}`,
      kickCta: existingMatchId ? "ادامه · از همان سؤال" : "سوت شروع · برو سؤال ۱",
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
    isHigherDuel,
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
    clubPath,
    clubKhan,
    clubBadge,
    clubTitleFa,
    catParam,
    diffParam,
    catTitleFa,
    existingMatchId,
  ]);

  const [deck, setDeck] = useState<ArenaQuestion[]>([]);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const inviteBeginRef = useRef<(() => void) | null>(null);
  const inviteClearedRef = useRef(false);
  const [deckError, setDeckError] = useState("");
  const [deckLoading, setDeckLoading] = useState(false);
  const [secondsPerQ, setSecondsPerQ] = useState(TIME_PER_Q);
  const [totalQ, setTotalQ] = useState(Q_COUNT);
  const [timerMode, setTimerMode] = useState<"question" | "session">("question");
  const [sessionSeconds, setSessionSeconds] = useState(60);
  const [sessionLeft, setSessionLeft] = useState(60);
  const [lives, setLives] = useState(3);
  const [ending, setEnding] = useState(false);
  const canUseLifelines = mode === "solo" && Boolean(matchId);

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
  const [hlReveal, setHlReveal] = useState<{ anchorValue: number; challengeValue: number } | null>(
    null,
  );
  const [offers, setOffers] = useState<TacticalOffer[]>([]);
  const [roundLabel, setRoundLabel] = useState("انتخاب دسته");
  const [roundBanner, setRoundBanner] = useState("");
  const [gridOn, setGridOn] = useState(false);
  const [pickBusy, setPickBusy] = useState(false);
  const [roundResult, setRoundResult] = useState<TacticRoundResult | null>(null);
  const runIdRef = useRef(0);

  function stampDeck(rows: ArenaQuestion[]) {
    return rows.map((q, i) => ({
      ...q,
      serverIndex: typeof q.index === "number" ? q.index : (q.serverIndex ?? i),
    }));
  }

  /** Kill pending answer/finish timers and wipe paint from a previous run. */
  function invalidatePendingActions() {
    actionGenRef.current += 1;
    answerInFlightRef.current = false;
  }

  function clearAnswerPaint() {
    setSelected(null);
    setCorrectIdx(null);
    setLocked(false);
    setHlReveal(null);
    setFloatText(null);
    setShake(false);
    setDeckError("");
  }

  function resetRunUi(opts?: { keepDeck?: boolean }) {
    invalidatePendingActions();
    clearAnswerPaint();
    setEnding(false);
    setIndex(0);
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setAnswers([]);
    setRoundResult(null);
    setRoundBanner("");
    setRoundLabel("انتخاب دسته");
    setGridView(null);
    if (!opts?.keepDeck) {
      setDeck([]);
      setMatchId(null);
      setInviteCode("");
      inviteBeginRef.current = null;
      inviteClearedRef.current = false;
      setTotalQ(Q_COUNT);
      setSecondsPerQ(TIME_PER_Q);
      setTimerMode("question");
      setSessionLeft(60);
      setSessionSeconds(60);
      setLives(3);
      setMaxLives(3);
      setClubPath(Boolean(catParam && catParam.startsWith("club-")));
      setClubKhan(1);
      setClubBadge(null);
      setHiddenKeys([]);
      setLifelines({ skip: 0, eliminate: 0, extraLife: 0 });
    }
  }

  useEffect(() => {
    setHiddenKeys([]);
  }, [index]);

  useEffect(() => {
    if (!isDaily) {
      setDailyGate({ ready: true, completed: false, matchId: null });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/daily", { cache: "no-store" });
        const data = (await res.json()) as {
          ok?: boolean;
          completed?: boolean;
          attempt?: { matchId?: string | null } | null;
        };
        if (cancelled) return;
        setDailyGate({
          ready: true,
          completed: Boolean(res.ok && data.ok && data.completed),
          matchId: data.attempt?.matchId ?? null,
        });
      } catch {
        if (!cancelled) {
          setDailyGate({ ready: true, completed: false, matchId: null });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDaily]);

  // Prefetch prize badge + Persian club title for Club Path kickoff (before /solo/start).
  useEffect(() => {
    if (!catParam?.startsWith("club-")) {
      setClubBadge(null);
      setClubTitleFa(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(
          `/api/clubs?market=IR&locale=fa`,
          { cache: "no-store" },
        );
        const data = (await res.json()) as {
          ok?: boolean;
          clubs?: {
            slug: string;
            titleFa?: string;
            currentKhan: number;
            nextBadge?: { code: string; titleFa: string; khan: number } | null;
          }[];
          tiers?: { khan: number; code: string; titleFa: string }[];
        };
        if (cancelled || !res.ok || !data.ok) return;
        const club = data.clubs?.find((c) => c.slug === catParam);
        if (club?.titleFa) setClubTitleFa(club.titleFa);
        if (club?.nextBadge) {
          setClubKhan(club.currentKhan);
          setClubBadge(club.nextBadge);
          setClubPath(true);
          return;
        }
        const tier = data.tiers?.find((t) => t.khan === (club?.currentKhan ?? 1));
        if (tier) {
          setClubKhan(tier.khan);
          setClubBadge({
            code: tier.code,
            titleFa: tier.titleFa,
            khan: tier.khan,
          });
          setClubPath(true);
        }
      } catch {
        /* kickoff still works without art */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catParam]);

  useEffect(() => {
    const vision = parseVisionMode(mode);
    if (!vision) return;
    const meta = VISION_MODE_META[vision];
    setTotalQ(meta.questionCount);
    setTimerMode(meta.timerMode);
    setSecondsPerQ(meta.timerMode === "session" ? 0 : meta.defaultSeconds);
    if (typeof meta.sessionSeconds === "number") {
      setSessionSeconds(meta.sessionSeconds);
      setSessionLeft(meta.sessionSeconds);
    }
    if (typeof meta.lives === "number") {
      setLives(meta.lives);
      setMaxLives(meta.lives);
    }
  }, [mode]);

  useEffect(() => {
    if (!catParam) {
      setCatTitleFa(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/content/categories?market=IR&locale=fa&includeClubs=1");
        const data = (await res.json()) as {
          categories?: { slug: string; titleFa: string }[];
        };
        const title = data.categories?.find((c) => c.slug === catParam)?.titleFa ?? null;
        if (!cancelled) setCatTitleFa(title);
      } catch {
        if (!cancelled) setCatTitleFa(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catParam]);

  useEffect(() => {
    if (mode !== "ranked" && mode !== "friendly") {
      setGridOn(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/economy");
        const data = (await res.json()) as { ticTacToeEnabled?: boolean };
        if (!cancelled) setGridOn(Boolean(data.ticTacToeEnabled));
      } catch {
        if (!cancelled) setGridOn(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  // Mode / lobby filters changed → drop paint from the previous run.
  // Do NOT depend on matchId: startMatch may replace the URL mid-run.
  useEffect(() => {
    runIdRef.current += 1;
    resetRunUi();
    setPhase("rules");

    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      resetRunUi();
      setPhase("rules");
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      invalidatePendingActions();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, catParam, diffParam]);

  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    // reportOpen must be in deps so opening the panel clears the pending tick.
    if (phase !== "playing" || locked || ending || reportOpen) return;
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
  }, [phase, index, locked, timeLeft, timerMode, secondsPerQ, ending, reportOpen]);

  useEffect(() => {
    if (phase !== "playing" || ending || reportOpen || timerMode !== "session") return;
    if (sessionLeft <= 0) {
      void endMatchEarly();
      return;
    }
    const id = window.setTimeout(() => setSessionLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, ending, timerMode, sessionLeft, reportOpen]);

  // Prefetch next visual SVG while answering current question.
  useEffect(() => {
    if (phase !== "playing") return;
    const next = deck[index + 1];
    if (!next?.id || !next.payload?.needsSvg || next.payload.svg) return;
    const ac = new AbortController();
    void fetch(`/api/content/visual/${next.id}`, { signal: ac.signal }).catch(() => null);
    return () => ac.abort();
  }, [phase, deck, index]);

  /** Resume straight into TicTacToe when the hand is already OPEN (skip kickoff). */
  useEffect(() => {
    if (!existingMatchId) return;
    if (!(isDuel || isTactical || isCategoryRival)) return;
    let cancelled = false;
    const runId = runIdRef.current;
    void (async () => {
      try {
        const res = await fetch(`/api/duel/${encodeURIComponent(existingMatchId)}`);
        const data = (await res.json()) as {
          ok?: boolean;
          step?: string;
          grid?: GridView | null;
          score?: number;
          match?: { status?: string };
        };
        if (cancelled || runId !== runIdRef.current) return;
        if (!res.ok || !data.ok) return;
        if (data.match?.status === "COMPLETED" || data.step === "done") {
          router.replace(
            `/prototype/result?mode=${mode}&matchId=${existingMatchId}`,
          );
          return;
        }
        if ((data.step === "grid" || data.step === "wait") && data.grid) {
          setMatchId(existingMatchId);
          setGridView(data.grid);
          setPhase("grid");
        }
      } catch {
        /* kickoff still available */
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingMatchId, mode, isDuel, isTactical, isCategoryRival]);

  useEffect(() => {
    if (!isSolo || isDaily || isHigherSolo || clubPath) {
      setModeBest(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(
          `/api/solo/record?mode=${encodeURIComponent(isWeeklyCup ? "weekly-cup" : soloApiMode)}`,
        );
        const data = (await res.json()) as { ok?: boolean; best?: number };
        if (!cancelled && res.ok && data.ok && typeof data.best === "number") {
          setModeBest(data.best);
        }
      } catch {
        /* kickoff can fall back to the classic record only for classic */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isSolo, isDaily, isWeeklyCup, isHigherSolo, clubPath, soloApiMode]);

  /** Solo refresh keeps the same match instead of dropping back to kickoff. */
  useEffect(() => {
    if (!existingMatchId) return;
    if (!isSolo || isDaily || isWeeklyCup || isDuel) return;
    let cancelled = false;
    const runId = runIdRef.current;
    void (async () => {
      try {
        const res = await fetch(
          `/api/solo/resume?matchId=${encodeURIComponent(existingMatchId)}`,
        );
        const data = (await res.json()) as {
          ok?: boolean;
          completed?: boolean;
          matchId?: string;
          score?: number;
          questions?: ArenaQuestion[];
          secondsPerQuestion?: number;
          questionCount?: number;
          timerMode?: "question" | "session";
          sessionSeconds?: number | null;
          sessionLeft?: number | null;
          lives?: number | null;
          maxLives?: number | null;
          nextIndex?: number;
          correctCount?: number;
          clubPath?: boolean;
          clubKhan?: number | null;
          lifelines?: { skip?: number; eliminate?: number; extraLife?: number };
        };
        if (cancelled || runId !== runIdRef.current) return;
        if (res.status === 401) {
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !data.ok || !data.matchId) return;
        if (data.completed) {
          router.replace(
            `/prototype/result?mode=${mode}&matchId=${data.matchId}`,
          );
          return;
        }
        if (!data.questions?.length) return;
        setMatchId(data.matchId);
        setDeck(data.questions);
        const secs = data.secondsPerQuestion ?? TIME_PER_Q;
        setSecondsPerQ(secs);
        setTotalQ(data.questionCount ?? data.questions.length);
        setTimerMode(data.timerMode === "session" ? "session" : "question");
        if (typeof data.sessionSeconds === "number") setSessionSeconds(data.sessionSeconds);
        if (typeof data.sessionLeft === "number") setSessionLeft(data.sessionLeft);
        if (typeof data.lives === "number") setLives(data.lives);
        if (typeof data.maxLives === "number") setMaxLives(data.maxLives);
        if (data.clubPath) setClubPath(true);
        if (typeof data.clubKhan === "number") setClubKhan(data.clubKhan);
        if (data.lifelines) {
          setLifelines({
            skip: data.lifelines.skip ?? 0,
            eliminate: data.lifelines.eliminate ?? 0,
            extraLife: data.lifelines.extraLife ?? 0,
          });
        }
        setIndex(data.nextIndex ?? 0);
        setScore(data.score ?? 0);
        setCorrectCount(data.correctCount ?? 0);
        setTimeLeft(data.timerMode === "session" ? 0 : secs);
        setPhase("playing");
      } catch {
        /* kickoff stays available if resume fails */
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingMatchId, mode, isSolo, isDaily, isWeeklyCup, isDuel, soloApiMode]);

  function continueFromInvite() {
    inviteClearedRef.current = true;
    const begin = inviteBeginRef.current;
    inviteBeginRef.current = null;
    if (begin) {
      begin();
      return;
    }
    void startMatch();
  }

  async function startMatch() {
    if (isDaily && dailyGate.completed) {
      setDeckError("چالش امروز را تمام کردی · فردا برگرد");
      return;
    }
    setDeckError("");
    setDeckLoading(true);
    invalidatePendingActions();
    clearAnswerPaint();
    setEnding(false);
    setHlReveal(null);
    try {
      let openPick = false;
      let showGrid = false;
      let tacticalReady = false;
      let startIndex = 0;
      let startScore = 0;
      let startCorrect = 0;
      let hostInviteCode = "";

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
          playPath?: string | null;
          rotation?: { mode?: string };
        };
        if (res.status === 401) {
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !data.ok || !data.matchId) {
          setDeckError(data.error || "چالش امروز در دسترس نیست");
          return;
        }
        if (
          data.rotation?.mode === "mystery" ||
          (typeof data.playPath === "string" && data.playPath.includes("mystery"))
        ) {
          router.replace(
            data.playPath ||
              `/prototype/mystery?matchId=${data.matchId}&daily=1`,
          );
          return;
        }
        if (!data.questions?.length) {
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
          // Club Path ignores client difficulty — server picks by current khan.
          if (diffParam && !(catParam && catParam.startsWith("club-"))) {
            body.difficulty = diffParam;
          }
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
          clubPath?: boolean;
          clubKhan?: number | null;
          clubTitleFa?: string | null;
          clubBadge?: { code: string; titleFa: string; khan: number } | null;
          lifelines?: { skip?: number; eliminate?: number; extraLife?: number };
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
        const resumeQs = new URLSearchParams(params.toString());
        resumeQs.set("matchId", data.matchId);
        router.replace(`/prototype/arena?${resumeQs.toString()}`);
        setDeck(data.questions);
        const secs = data.secondsPerQuestion ?? TIME_PER_Q;
        setSecondsPerQ(secs);
        setTotalQ(data.questionCount ?? data.questions.length);
        setTimerMode(data.timerMode === "session" ? "session" : "question");
        if (typeof data.sessionSeconds === "number") {
          setSessionSeconds(data.sessionSeconds);
          setSessionLeft(data.sessionSeconds);
        }
        setClubPath(Boolean(data.clubPath));
        if (typeof data.clubKhan === "number") setClubKhan(data.clubKhan);
        if (typeof data.clubTitleFa === "string" && data.clubTitleFa.trim()) {
          setClubTitleFa(data.clubTitleFa.trim());
        }
        if (data.clubBadge && typeof data.clubBadge.titleFa === "string") {
          setClubBadge(data.clubBadge);
        } else {
          setClubBadge(null);
        }
        if (typeof data.lives === "number") {
          setLives(data.lives);
          setMaxLives(data.lives);
        }
        if (data.lifelines) {
          setLifelines({
            skip: data.lifelines.skip ?? 0,
            eliminate: data.lifelines.eliminate ?? 0,
            extraLife: data.lifelines.extraLife ?? 0,
          });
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
          match?: { status?: string; inviteCode?: string | null; isPrivate?: boolean };
          inviteCode?: string | null;
          isPrivate?: boolean;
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
        const land = (payload: TacticPayload) => {
          const id = payload.matchId || existingMatchId;
          if (id) setMatchId(id);
          const privateMatch = Boolean(payload.isPrivate || payload.match?.isPrivate || wantPrivate);
          const code = payload.inviteCode || payload.match?.inviteCode || "";
          if (privateMatch && code) {
            hostInviteCode = code;
            setInviteCode(code);
          }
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
              `/prototype/result?mode=${arenaMode}&matchId=${existingMatchId}`,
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
            match?: { status?: string; inviteCode?: string | null; isPrivate?: boolean };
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
          } else if ((data.step === "grid" || data.step === "wait") && data.grid) {
            if (data.match?.isPrivate && data.match.inviteCode) {
              hostInviteCode = data.match.inviteCode;
              setInviteCode(data.match.inviteCode);
            }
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
            if (data.match?.isPrivate && data.match.inviteCode) {
              hostInviteCode = data.match.inviteCode;
              setInviteCode(data.match.inviteCode);
            }
            startIndex = data.nextIndex ?? 0;
            startScore = typeof data.score === "number" ? data.score : 0;
            startCorrect = (data.myTurns ?? []).filter((t) => t.isCorrect).length;
            if (isHigherDuel) {
              setSecondsPerQ(0);
              setTimeLeft(0);
              setTotalQ(data.questions.length);
            }
          }
        } else {
          // Private/custom: skip open queue. Else try WAITING seat, then create.
          let joinedOk = false;
          const duelRule = isHigherDuel ? "higher" : "classic";
          const privateInvite =
            wantPrivate && (mode === "friendly" || isHigherDuel);
          if (!privateInvite) {
            const joinRes = await fetch("/api/duel/join", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kind: duelKind, rule: duelRule }),
            });
            const joined = (await joinRes.json()) as {
              ok?: boolean;
              error?: string;
              matchId?: string;
              questions?: ArenaQuestion[];
              secondsPerQuestion?: number;
              questionCount?: number;
            };

            if (joinRes.status === 401) {
              router.push("/prototype/login");
              return;
            }

            if (joinRes.ok && joined.ok && joined.matchId && joined.questions?.length) {
              setMatchId(joined.matchId);
              setDeck(joined.questions);
              if (typeof joined.questionCount === "number") setTotalQ(joined.questionCount);
              const secs = joined.secondsPerQuestion ?? (isHigherDuel ? 0 : TIME_PER_Q);
              setSecondsPerQ(secs);
              setTimeLeft(secs);
              router.replace(`/prototype/arena?mode=${mode}&matchId=${joined.matchId}`);
              joinedOk = true;
            } else if (
              joined.error &&
              /سقف دوئل|پر است|ظرفیت/.test(joined.error)
            ) {
              // Capacity errors from join should stop before a useless create attempt.
              setDeckError(joined.error);
              return;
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
                isPrivate: privateInvite,
                rule: duelRule,
                mode: isHigherDuel ? "higher-duel" : undefined,
              }),
            });
            const data = (await res.json()) as {
              ok?: boolean;
              error?: string;
              matchId?: string;
              inviteCode?: string;
              questions?: ArenaQuestion[];
              secondsPerQuestion?: number;
              questionCount?: number;
              isPrivate?: boolean;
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
            if (privateInvite && data.inviteCode) {
              hostInviteCode = data.inviteCode;
              setInviteCode(data.inviteCode);
            }
            if (typeof data.questionCount === "number") setTotalQ(data.questionCount);
            const secs = data.secondsPerQuestion ?? (isHigherDuel ? 0 : TIME_PER_Q);
            setSecondsPerQ(secs);
            setTimeLeft(secs);
            const priv = privateInvite ? "&private=1" : "";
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

      const beginPlay = () => {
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
        const kickGen = actionGenRef.current;
        window.setTimeout(() => {
          if (kickGen !== actionGenRef.current) return;
          setKickFlash(false);
          setPhase("playing");
          setIndex(startIndex);
          setScore(startScore);
          setCorrectCount(startCorrect);
          setStreak(0);
          setAnswers([]);
          clearAnswerPaint();
        }, 280);
      };

      if (
        wantPrivate &&
        hostInviteCode &&
        startIndex === 0 &&
        !showGrid &&
        !inviteClearedRef.current
      ) {
        setInviteCode(hostInviteCode);
        inviteBeginRef.current = beginPlay;
        setPhase("invite");
        return;
      }
      beginPlay();
    } catch {
      setDeckError("اتصال به سرور برقرار نشد");
    } finally {
      setDeckLoading(false);
    }
  }

  function finish(
    _finalScore: number,
    _finalCorrect: number,
    opts?: {
      waitingForOpponent?: boolean;
      matchId?: string | null;
      eloBefore?: number;
      eloDelta?: number;
      eloAfter?: number;
      best?: number;
      newRecord?: boolean;
      rewards?: { xp?: number; coin?: number; money?: number; fan?: number } | null;
    },
  ) {
    // Stop any later timeouts from flipping UI after we leave.
    invalidatePendingActions();
    setEnding(true);
    if (opts?.waitingForOpponent && opts.matchId) {
      router.push(`/prototype/waiting?matchId=${opts.matchId}`);
      return;
    }
    const qs = new URLSearchParams({ mode });
    if (opts?.matchId) qs.set("matchId", opts.matchId);
    // Keep granted loot in session storage; the result page reads the finished match.
    if (opts?.rewards && typeof opts.rewards === "object" && opts.matchId) {
      const r = opts.rewards;
      try {
        sessionStorage.setItem(
          `footballica:soloRewards:${opts.matchId}`,
          JSON.stringify({
            xp: Number(r.xp) || 0,
            coin: Number(r.coin) || 0,
            money: Number(r.money) || 0,
            fan: Number(r.fan) || 0,
          }),
        );
      } catch {
        /* ignore */
      }
    }
    router.push(`/prototype/result?${qs.toString()}`);
  }

  async function confirmExit() {
    invalidatePendingActions();
    setEnding(true);
    // Solo Higher: persist streak so far, then leave — don't orphan a PLAYING match.
    if (isHigherSolo && matchId) {
      try {
        await completeSoloMatchClient(matchId);
      } catch {
        /* home anyway */
      }
      finish(correctCount, correctCount, { matchId });
      return;
    }
    // Higher duel: seat already may be mid-run — go home; opponent queue keeps waiting if host finished.
    if (isHigherDuel && matchId) {
      router.push(`/prototype/waiting?matchId=${matchId}`);
      return;
    }
    if (isSolo && matchId) {
      void completeSoloMatchClient(matchId).catch(() => {});
    }
    router.push("/prototype/home2");
  }

  async function endMatchEarly() {
    if (ending) return;
    setEnding(true);
    setLocked(true);
    const finalScore = score;
    const finalCorrect = correctCount;
    const priorBest = isHigher
      ? meHigherBest
      : (modeBest ?? (soloApiMode === "classic" && !isWeeklyCup ? meBest : 0));
    const newRecord = Boolean(isSolo && !clubPath && finalScore > priorBest);
    // Navigate first — rewards finalize in background (idempotent + single-flight).
    if (matchId) {
      void completeSoloMatchClient(matchId).catch(() => {
        /* result still uses local totals */
      });
    }
    finish(finalScore, finalCorrect, {
      matchId,
      best: priorBest,
      newRecord,
    });
  }

  async function useLifeline(kind: "skip" | "eliminate") {
    if (!canUseLifelines || !matchId || locked || ending || lifelineBusy) return;
    const q = deck[index];
    if (!q) return;
    const questionIndex =
      typeof q.serverIndex === "number" ? q.serverIndex : index;
    setLifelineBusy(true);
    try {
      const res = await fetch("/api/solo/lifeline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, questionIndex, kind }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        remaining?: number;
        hiddenKeys?: string[];
        done?: boolean;
        finishing?: boolean;
        score?: number;
      };
      if (!res.ok || !data.ok) {
        setFloatText(data.error || "کارت استفاده نشد");
        window.setTimeout(() => setFloatText(null), 900);
        return;
      }
      if (kind === "eliminate") {
        setLifelines((prev) => ({ ...prev, eliminate: data.remaining ?? prev.eliminate }));
        setHiddenKeys(data.hiddenKeys ?? []);
        setFloatText("دو گزینه حذف شد");
        window.setTimeout(() => setFloatText(null), 800);
        return;
      }
      setLifelines((prev) => ({ ...prev, skip: data.remaining ?? prev.skip }));
      setFloatText("سؤال رد شد");
      window.setTimeout(() => setFloatText(null), 700);
      if (data.done || data.finishing) {
        finish(
          typeof data.score === "number" ? data.score : score,
          correctCount,
          { matchId },
        );
        return;
      }
      const next = index + 1;
      if (next >= deck.length) {
        finish(score, correctCount, { matchId });
        return;
      }
      setIndex(next);
      setTimeLeft(secondsPerQ);
      clearAnswerPaint();
    } catch {
      setFloatText("اتصال برقرار نشد");
      window.setTimeout(() => setFloatText(null), 900);
    } finally {
      setLifelineBusy(false);
    }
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

    const selectedKey =
      selectedIdx < 0 ? "TIMEOUT" : (q.options[selectedIdx]?.key ?? "").toUpperCase();
    const questionIndex = isTactical ? (q.serverIndex ?? q.index ?? index) : index;
    const isLastDeckQuestion = index + 1 >= deck.length;
    let isCorrect = false;
    let gradedCorrectIdx: number | null = null;
    let runningScore = score;
    let soloDone = isSolo && isLastDeckQuestion;
    let duelWaitingForOpponent = false;
    let duelSeatDone = false;
    let duelGridOpened = false;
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
    let soloBest: number | undefined;
    let soloNewRecord = false;
    let soloGrantedRewards: {
      xp: number;
      coin: number;
      money: number;
      fan: number;
    } | null = null;
    const actionGen = ++actionGenRef.current;

    // Never trust a client-side answer key — /start no longer ships correctKey.
    const localCorrect: string | null = null;
    let paintedInstant = false;
    let nextScore = score;
    let nextCorrect = correctCount;
    let nextStreak = streak;
    let nextLives = lives;
    if (localCorrect) {
      isCorrect = selectedKey !== "TIMEOUT" && selectedKey === localCorrect;
      gradedCorrectIdx = indexOfKey(localCorrect, q.options);
      setCorrectIdx(gradedCorrectIdx);
      paintedInstant = true;

      if (isCorrect) {
        nextCorrect += 1;
        nextStreak += 1;
        if (isHigher) {
          nextScore = nextCorrect;
          runningScore = nextScore;
          setScore(nextScore);
        } else if (!isDuel && !isTactical) {
          nextScore += 100;
          runningScore = nextScore;
          setScore(nextScore);
        }
        setCorrectCount(nextCorrect);
        setStreak(nextStreak);
        setFloatText(
          isHigher
            ? `زنجیره ${nextStreak.toLocaleString("fa-IR")}`
            : isDuel
            ? "درست ✓"
            : nextStreak >= 2
              ? `+100 🔥×${nextStreak}`
              : "+100",
        );
        window.setTimeout(() => setFloatText(null), 700);
      } else {
        if (!isHigher) {
          nextStreak = 0;
          setStreak(0);
        }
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
            : clubPath
              ? `جان ${nextLives.toLocaleString("fa-IR")}/${maxLives.toLocaleString("fa-IR")}`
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

    // Higher/Lower waits for the hidden stat, then ends on the first miss.
    if (isHigher && isSolo && matchId && soloAnswerBody && paintedInstant) {
      setAnswers([...answers, { isCorrect }]);
      let best: number | undefined;
      let newRecord = false;
      let done = !isCorrect || isLastDeckQuestion;
      try {
        const { res, data } = await fetchJsonWithTimeout(
          "/api/solo/answer",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(soloAnswerBody),
          },
          8_000,
        );
        const typed = data as {
          ok?: boolean;
          done?: boolean;
          reveal?: { anchorValue?: number; challengeValue?: number };
          record?: { updated?: boolean; higherBestStreak?: number };
          score?: number;
        };
        if (res.ok && typed.ok) {
          if (
            typeof typed.reveal?.anchorValue === "number" &&
            typeof typed.reveal.challengeValue === "number"
          ) {
            setHlReveal({
              anchorValue: typed.reveal.anchorValue,
              challengeValue: typed.reveal.challengeValue,
            });
          }
          done = Boolean(typed.done) || !isCorrect || isLastDeckQuestion;
          if (typeof typed.score === "number") {
            runningScore = typed.score;
            setScore(typed.score);
          }
          if (typeof typed.record?.higherBestStreak === "number") {
            best = typed.record.higherBestStreak;
            newRecord = Boolean(typed.record.updated);
          }
        }
      } catch {
        done = !isCorrect || isLastDeckQuestion;
      }

      window.setTimeout(() => {
        if (actionGen !== actionGenRef.current) return;
        if (done) {
          finish(nextCorrect, nextCorrect, { matchId, best, newRecord });
          return;
        }
        answerInFlightRef.current = false;
        clearAnswerPaint();
        setIndex((i) => i + 1);
      }, ANSWER_REVEAL_MS);
      return;
    }

    // Higher duel: same reveal beat, seat ends on first miss, then wait / result.
    if (isHigherDuel && matchId && paintedInstant) {
      setAnswers([...answers, { isCorrect }]);
      let done = !isCorrect || isLastDeckQuestion;
      let waiting = false;
      let completed = false;
      let eloPack: { before: number; delta: number; after: number } | null = null;
      try {
        const { res, data } = await fetchJsonWithTimeout(
          "/api/duel/answer",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              matchId,
              questionIndex,
              selectedKey,
              timeMs: 0,
            }),
          },
          8_000,
        );
        const typed = data as {
          ok?: boolean;
          error?: string;
          done?: boolean;
          seatDone?: boolean;
          waitingForOpponent?: boolean;
          completed?: boolean;
          score?: number;
          reveal?: { anchorValue?: number; challengeValue?: number };
          elo?: { before: number; delta: number; after: number } | null;
        };
        if (res.status === 401) {
          answerInFlightRef.current = false;
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !typed.ok) {
          setDeckError(typed.error || "ثبت پاسخ دوئل ناموفق");
          unlockAfterAnswerFailure();
          return;
        }
        if (
          typeof typed.reveal?.anchorValue === "number" &&
          typeof typed.reveal.challengeValue === "number"
        ) {
          setHlReveal({
            anchorValue: typed.reveal.anchorValue,
            challengeValue: typed.reveal.challengeValue,
          });
        }
        if (typeof typed.score === "number") {
          runningScore = typed.score;
          setScore(typed.score);
        }
        done = Boolean(typed.done || typed.seatDone || typed.completed) || !isCorrect;
        waiting = Boolean(typed.waitingForOpponent);
        completed = Boolean(typed.completed);
        if (typed.elo) eloPack = typed.elo;
      } catch {
        done = !isCorrect || isLastDeckQuestion;
      }

      window.setTimeout(() => {
        if (actionGen !== actionGenRef.current) return;
        answerInFlightRef.current = false;
        if (done) {
          if (waiting && !completed) {
            router.push(`/prototype/waiting?matchId=${matchId}`);
            return;
          }
          finish(nextCorrect, nextCorrect, {
            matchId,
            waitingForOpponent: waiting && !completed,
            eloBefore: eloPack?.before,
            eloDelta: eloPack?.delta,
            eloAfter: eloPack?.after,
          });
          return;
        }
        clearAnswerPaint();
        setIndex((i) => i + 1);
      }, ANSWER_REVEAL_MS);
      return;
    }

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

      const delayMs = isSpeed ? 180 : ANSWER_REVEAL_MS;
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
          // /api/solo/answer already finishes the match on last question.
          // Club result page may call complete once more (single-flight) for path snapshot.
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
          record?: { updated?: boolean; soloBestScore?: number; higherBestStreak?: number } | null;
          rewards?: { xp?: number; coin?: number; money?: number; fan?: number } | null;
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
          gradedCorrectIdx = typed.correctKey ? indexOfKey(typed.correctKey, q.options) : null;
          if (typeof typed.score === "number") {
            runningScore = typed.score;
            setScore(typed.score);
          }
          soloDone = Boolean(typed.done || typed.timedOutSession || isLastDeckQuestion);
          if (typed.record) {
            soloNewRecord = Boolean(typed.record.updated);
            if (typeof typed.record.soloBestScore === "number") {
              soloBest = typed.record.soloBestScore;
            } else if (typeof typed.record.higherBestStreak === "number") {
              soloBest = typed.record.higherBestStreak;
            }
          }
          if (typed.rewards && typeof typed.rewards === "object") {
            soloGrantedRewards = {
              xp: Number(typed.rewards.xp) || 0,
              coin: Number(typed.rewards.coin) || 0,
              money: Number(typed.rewards.money) || 0,
              fan: Number(typed.rewards.fan) || 0,
            };
          }
        }
      } else if (isTactical && matchId) {
        const minDelay = new Promise<void>((r) => window.setTimeout(r, ANSWER_REVEAL_MS));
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
        gradedCorrectIdx = typed.correctKey ? indexOfKey(typed.correctKey, q.options) : null;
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
        const minDelay = new Promise<void>((r) => window.setTimeout(r, ANSWER_REVEAL_MS));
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
          gridOpened?: boolean;
          yourGridTurn?: boolean;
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
            gradedCorrectIdx = typed.correctKey ? indexOfKey(typed.correctKey, q.options) : null;
          }
          if (typeof typed.score === "number") {
            runningScore = typed.score;
            setScore(typed.score);
          }
          duelGridOpened = Boolean(typed.gridOpened);
          duelWaitingForOpponent = Boolean(typed.waitingForOpponent) && !duelGridOpened;
          duelSeatDone = Boolean(
            typed.seatDone || typed.completed || typed.waitingForOpponent || typed.gridOpened,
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
            gradedCorrectIdx = typed.correctKey ? indexOfKey(typed.correctKey, q.options) : null;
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
            : clubPath
              ? `جان ${nextLives.toLocaleString("fa-IR")}/${maxLives.toLocaleString("fa-IR")}`
              : `جان ${nextLives.toLocaleString("fa-IR")}`,
        );
        window.setTimeout(() => setFloatText(null), 700);
      }
    }

    setAnswers(nextAnswers);

    // Duel/tactical already waited ANSWER_REVEAL_MS in parallel with the API.
    const delayMs =
      isTactical || isDuel ? 0 : isSpeed ? 180 : ANSWER_REVEAL_MS;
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
        // Natural end: solo/answer already called finishSoloMatch when done=true.
        if (isDuel && duelGridOpened && matchId) {
          void (async () => {
            try {
              const st = await fetch(`/api/duel/${encodeURIComponent(matchId)}`);
              const body = (await st.json()) as {
                ok?: boolean;
                grid?: GridView | null;
              };
              if (st.ok && body.ok && body.grid) {
                setMatchId(matchId);
                setGridView(body.grid);
                setPhase("grid");
                return;
              }
            } catch {
              /* fall through to waiting */
            }
            router.push(`/prototype/waiting?matchId=${matchId}`);
          })();
          return;
        }
        {
          const priorBest = isHigher
            ? meHigherBest
            : (modeBest ?? (soloApiMode === "classic" && !isWeeklyCup ? meBest : 0));
          const finalScore = isTactical ? tacticalGoals : runningScore;
          const newRecord =
            soloNewRecord || (Boolean(isSolo) && !clubPath && finalScore > priorBest);
          // Pass PRIOR best so the result page can compare; new score is `score` query.
          const best = isSolo || isHigher ? priorBest : soloBest;
          finish(finalScore, tacticalCorrect ?? nextCorrect, {
            waitingForOpponent: Boolean(isDuel && duelWaitingForOpponent),
            matchId,
            eloBefore: duelElo?.before,
            eloDelta: duelElo?.delta,
            eloAfter: duelElo?.after,
            best,
            newRecord,
            rewards: soloGrantedRewards,
          });
        }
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
              <div className="waiting-vs-badge">در برابر</div>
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

  if (phase === "invite") {
    return (
      <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3">
          <div className="mb-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push("/prototype/play")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-bg/80 text-sm font-black text-secondary active:scale-95"
              aria-label="بازگشت"
            >
              ✕
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-black text-coin">دعوت دوست</p>
              <h1 className="font-display text-[26px] font-black leading-none text-text">
                کد را برای دوستت بفرست
              </h1>
            </div>
          </div>

          <p className="mb-3 text-[12px] font-bold leading-relaxed text-secondary">
            دوستت با همین کد وارد می‌شود. بعد از کپی، بازی را شروع کن.
          </p>

          <InviteCodeTicket code={inviteCode} />

          {deckError ? (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-center text-[12px] font-black text-danger"
            >
              {deckError}
            </p>
          ) : null}

          <div className="mt-auto pt-4">
            <EmeraldButton
              onClick={() => continueFromInvite()}
              className="home-cta-pulse inline-flex min-h-13 w-full items-center justify-center gap-2 text-base"
            >
              <PlayIcon />
              شروع بازی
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
    const useFolderPick = TACTIC_PICK_UI === "folder";

    return (
      <div className="tactic-pick-stage">
        <div className="tactic-pick-grid" aria-hidden />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2.5">
          <div className={`tactic-pick-board${useFolderPick ? " is-folder" : ""}`}>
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
                {useFolderPick
                  ? isCategoryRival
                    ? "لمس کاغذ = ۱۰ سؤال از همان دسته"
                    : "لمس کاغذ = شروع راند · برد راند یک گل"
                  : isCategoryRival
                    ? "لمس کارت = ۱۰ سؤال از همان دسته"
                    : "لمس کارت = شروع راند · برد راند یک گل"}
              </p>
            </div>

            {inviteCode ? (
              <InviteCodeTicket compact code={inviteCode} />
            ) : null}

            {roundBanner ? (
              <p className="rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-center text-xs font-black text-primary animate-fade-pop">
                {roundBanner}
              </p>
            ) : null}

            {useFolderPick ? (
              <TacticFolderPick
                offers={offers}
                hotSlug={hotSlug}
                busy={pickBusy}
                onPick={(categoryId) => void chooseCategory(categoryId)}
              />
            ) : (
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
            )}
          </div>

          {deckError ? (
            <p
              role="alert"
              aria-live="assertive"
              className="mt-auto pt-3 text-center text-[12px] font-black text-danger"
            >
              {deckError}
            </p>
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
    const opponentSub = isHigherDuel
      ? "زنجیره حریف"
      : isDuel
        ? "جواب مخفی"
        : isDaily
          ? "۱ تلاش"
          : "هدف شخصی";
    const meSub = isHigherDuel
      ? `بهترین ${faNum(meHigherBest)}`
      : isDuel
        ? `رتبه ${faNum(meRating)}`
        : isDaily
          ? "تلاش آزاد"
            : isHigher
            ? `بهترین ${faNum(meHigherBest)}`
            : `بهترین ${faNum(modeBest ?? (soloApiMode === "classic" && !clubPath && !isWeeklyCup ? meBest : 0))}`;
    const visionMeta = parseVisionMode(mode) ? VISION_MODE_META[parseVisionMode(mode)!] : null;
    const secsPerQ = visionMeta
      ? visionMeta.timerMode === "session"
        ? visionMeta.sessionSeconds ?? 60
        : visionMeta.defaultSeconds
      : secondsPerQ > 0
        ? secondsPerQ
        : isCareer
          ? 12
          : TIME_PER_Q;
    const shownRecord = isHigher
      ? meHigherBest
      : (modeBest ?? (soloApiMode === "classic" && !clubPath && !isWeeklyCup ? meBest : 0));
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
        : isHigherDuel
          ? [
              { k: "q", t: "تا اولین غلط", s: "بدون زمان" },
              { k: "chain", t: "زنجیره مشترک", s: "همان دک برای هر دو" },
              { k: "win", t: "دیرتر بباز", s: "برنده = زنجیره بلندتر" },
            ]
        : isDuel
          ? [
              { k: "q", t: `${faNum(Q_COUNT)} سؤال`, s: `${faNum(secsPerQ)}ث هر کدام` },
              gridOn
                ? mode === "ranked"
                  ? { k: "grid", t: "دوز بعد از سؤال", s: "رتبه بعد از دوز" }
                  : { k: "grid", t: "دوز فقط با حریف واقعی", s: "بدون رتبه" }
                : { k: "hide", t: "حریف مخفی", s: "تا سوت پایان" },
              { k: "pts", t: "درست +۱۰۰", s: "فوری برای تو" },
            ]
        : isDaily
          ? [
              { k: "q", t: `${faNum(Q_COUNT)} سؤال`, s: `${faNum(secsPerQ)}ث` },
              { k: "try", t: "۱ تلاش", s: "امروز" },
              { k: "board", t: "جدول", s: "لیدربورد روزانه" },
            ]
          : isHigher
            ? [
                { k: "q", t: "تا ۱۲ مقایسه", s: "یا اولین غلط" },
                { k: "mode", t: "هر کارت جدا", s: "آمار کارت اول معلوم است" },
                { k: "goal", t: "رکورد", s: faNum(meHigherBest) },
              ]
          : [
              {
                k: "q",
                t: `${faNum(
                  clubPath
                    ? totalQ || Q_COUNT
                    : visionMeta
                      ? visionMeta.questionCount
                      : isKit || isLogo || isSilhouette || isStadium || isMissing || isCareer
                        ? 8
                        : Q_COUNT,
                )} سؤال`,
                s: isSpeed
                  ? `${faNum(visionMeta?.sessionSeconds ?? 60)} ثانیه کل · بدون زمان جدا`
                  : isSurvival
                    ? `${faNum(secsPerQ)}ث · ۳ جان`
                    : isStreak
                      ? `${faNum(secsPerQ)}ث · یک اشتباه = پایان`
                      : isPractice
                        ? `${faNum(secsPerQ)}ث · بدون جایزه`
                        : clubPath
                          ? `${faNum(secsPerQ)}ث / سؤال · ${faNum(maxLives || 3)} جان`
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
                s: isSolo ? faNum(shownRecord) : "ثبت در کارنامه",
              },
            ];

    return (
      <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-y-auto">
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
                  سوت شروع
                </span>
                <span className={`rounded-md border px-1.5 py-0.5 ${modeMeta.accent}`}>
                  <span className="text-[9px] font-black">{modeMeta.titleFa}</span>
                </span>
              </div>
            </div>
            <div
              className={`rounded-xl border px-2.5 py-1 text-center ${
                isHigher
                  ? "border-fan/45 bg-fan/10 text-fan"
                  : isDaily
                    ? "border-coin/45 bg-coin/10 text-coin"
                    : "border-primary/40 bg-primary/10 text-primary"
              }`}
              title={isHigher ? "بدون زمان" : isSpeed ? "زمان کل دور" : "زمان هر سؤال"}
            >
              {isHigher ? (
                <>
                  <div className="text-base font-black leading-none">∞</div>
                  <div className="mt-0.5 text-[8px] font-bold text-secondary">بدون زمان</div>
                </>
              ) : isSpeed ? (
                <>
                  <div className="num-fa text-base font-black leading-none">{faNum(secsPerQ)}</div>
                  <div className="mt-0.5 text-[8px] font-bold text-secondary">ثانیه کل</div>
                </>
              ) : (
                <>
                  <div className="num-fa text-base font-black leading-none">{faNum(secsPerQ)}</div>
                  <div className="mt-0.5 text-[8px] font-bold text-secondary">ث / سؤال</div>
                </>
              )}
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
                    className="arena-fighter-avatar rounded-full!"
                  />
                  <div className="max-w-full truncate px-0.5 text-[10px] font-black text-text">
                    {meName}
                  </div>
                  <div className="num-fa text-[9px] font-bold text-primary">{meSub}</div>
                </div>

                <div className="waiting-vs-badge">در برابر</div>

                <div className="arena-fighter arena-fighter-foe">
                  <PlayerAvatar
                    name={opponentLabel}
                    avatarKey={null}
                    size="md"
                    className={`arena-fighter-avatar rounded-full! ${
                      isDuel ? "border-rating/60!" : "border-coin/60!"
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
                  : isHigherDuel
                    ? modeMeta.badge
                    : isDuel
                      ? gridOn
                        ? mode === "ranked"
                          ? "جواب خودت فوری · بعد از سؤال‌ها دوز · رتبه بعد از دوز"
                          : "بدون رتبه · دوز فقط وقتی هر دو طرف انسان باشند"
                        : "جواب خودت فوری · امتیاز حریف مخفی"
                      : modeMeta.badge}
              </p>

              {clubPath && clubBadge ? (
                <div className="mt-3 rounded-2xl border border-coin/35 bg-coin/10 px-3 py-2.5">
                  <p className="mb-1.5 text-[10px] font-black text-coin">
                    جایزه این خان
                  </p>
                  <div className="flex items-center justify-center">
                    <BadgeMedal
                      tierCode={clubBadge.code}
                      khan={clubBadge.khan}
                      titleFa={
                        clubBadge.titleFa.split("·").pop()?.trim() ||
                        clubBadge.titleFa
                      }
                      subtitleFa={`خان ${faNum(clubBadge.khan)} از ۷`}
                      size="md"
                    />
                  </div>
                </div>
              ) : null}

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

          <div className="mt-3 shrink-0 space-y-1.5">
            {deckError ? (
              <p
                role="alert"
                aria-live="assertive"
                className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-center text-[12px] font-black text-danger"
              >
                {deckError}
              </p>
            ) : null}
            {isDaily ? (
              dailyGate.completed ? (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled
                    className="game-btn-gold inline-flex min-h-13 w-full items-center justify-center gap-2 text-base opacity-60"
                  >
                    چالش امروز انجام شد
                  </button>
                  {dailyGate.matchId ? (
                    <Link
                      href={`/prototype/result?mode=daily&matchId=${dailyGate.matchId}`}
                      className="inline-flex min-h-11 w-full items-center justify-center text-[12px] font-black text-coin"
                    >
                      دیدن نتیجهٔ امروز
                    </Link>
                  ) : null}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void startMatch()}
                  disabled={deckLoading || !dailyGate.ready}
                  className="game-btn-gold home-cta-pulse inline-flex min-h-13 w-full items-center justify-center gap-2 text-base disabled:opacity-60"
                >
                  <PlayIcon />
                  {deckLoading || !dailyGate.ready ? "در حال بارگذاری…" : modeMeta.kickCta}
                </button>
              )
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
          <EmeraldButton
            onClick={() => {
              // Resume only if this run is still live; otherwise go to rules.
              if (ending || !matchId || deck.length === 0) {
                resetRunUi();
                setPhase("rules");
                return;
              }
              setPhase("playing");
            }}
            className="min-h-12"
          >
            ادامه
          </EmeraldButton>
          <DarkButton
            className="min-h-12 border-danger/60 text-danger"
            onClick={() => void confirmExit()}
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
  const timerWarnOn = readPlayerPrefs().timerUrgent;
  const urgent =
    timerWarnOn && displayTime <= (timerMode === "session" ? 10 : 5);
  const critical =
    timerWarnOn && displayTime <= (timerMode === "session" ? 5 : 3);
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
        <p className={`text-sm font-bold ${deckError ? "text-danger" : "text-secondary"}`}>
          {deckError ||
            (isTactical || isCategoryRival
              ? "در حال آماده‌سازی راند…"
              : "دک سؤال خالی است")}
        </p>
        {deckError || !(isTactical || isCategoryRival) ? (
          <EmeraldButton onClick={() => setPhase("rules")}>بازگشت به قوانین</EmeraldButton>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-full min-h-0 flex-1 flex-col overflow-y-auto ${shake ? "animate-shake" : ""}`}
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
        <div className="pointer-events-none absolute inset-0 z-5 bg-[radial-gradient(ellipse_at_50%_0%,rgba(237,139,145,0.18),transparent_55%)]" />
      ) : null}

      {floatText ? (
        <div
          className={`animate-float-score pointer-events-none absolute left-1/2 top-[28%] z-30 w-[min(18rem,calc(100%-1.5rem))] -translate-x-1/2 text-center text-2xl font-black leading-tight ${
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
              onClick={() => {
                // Wrong-answer reveal already scheduled finish — don't open a stale exit sheet.
                if (ending) return;
                if (isHigher && locked) {
                  void confirmExit();
                  return;
                }
                // Player pref: skip confirmation sheet.
                if (!readPlayerPrefs().confirmExit) {
                  void confirmExit();
                  return;
                }
                setPhase("exit");
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-bg/80 text-sm font-black text-secondary active:scale-95"
              aria-label="خروج"
            >
              ✕
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {isDuel ? (
                  <>
                    <span className="arena-live-dot" aria-hidden />
                    <span className="text-[11px] font-black tracking-wide text-danger">زنده</span>
                  </>
                ) : null}
                <span className={`rounded-md border px-1.5 py-0.5 ${modeMeta.accent}`}>
                  <span className="text-[11px] font-black">{modeMeta.titleFa}</span>
                </span>
              </div>
              <div className="mt-0.5 truncate text-[12px] font-extrabold text-secondary">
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
                <span className="text-primary">
                  {isTactical || isCategoryRival ? roundLabel : q.category}
                </span>
              </div>
            </div>

            <div
              className={`flex h-13 min-w-13 shrink-0 flex-col items-center justify-center rounded-2xl border px-1.5 ${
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
              {isHigher || isStreak ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">زنجیره</span>
                  <span className="inline-flex items-center gap-0.5 font-display text-xl leading-none tabular-nums text-danger">
                    <FlameIcon className="h-4 w-4" />
                    {streak.toLocaleString("fa-IR")}
                  </span>
                </>
              ) : isPenalty ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">ضربه</span>
                  <span className="font-display text-xl leading-none tabular-nums text-coin">
                    {correctCount.toLocaleString("fa-IR")}
                    <span className="text-[10px] text-coin/70">
                      /{liveTotal.toLocaleString("fa-IR")}
                    </span>
                  </span>
                </>
              ) : isSurvival || clubPath ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">جان</span>
                  <span className="font-display text-xl leading-none tabular-nums text-fan">
                    {"♥".repeat(Math.max(0, lives))}
                    <span className="text-border">
                      {"♡".repeat(Math.max(0, maxLives - lives))}
                    </span>
                  </span>
                </>
              ) : isDuel ? (
                <>
                  <span className="text-[9px] font-bold text-secondary">درست</span>
                  <span className="font-display text-xl leading-none tabular-nums text-primary">
                    {correctCount.toLocaleString("fa-IR")}
                    <span className="text-[10px] text-primary/70">
                      /{liveTotal.toLocaleString("fa-IR")}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-secondary">
                    {streak >= 2 ? (
                      <>
                        <FlameIcon className="h-3 w-3" />
                        {streak.toLocaleString("fa-IR")}
                      </>
                    ) : (
                      "امتیاز"
                    )}
                  </span>
                  <span className="font-display text-xl leading-none tabular-nums text-coin">
                    {score.toLocaleString("fa-IR")}
                  </span>
                </>
              )}
            </div>

            {/* Timer = fold hook */}
            {!isHigher ? (
            <div
              className={`arena-timer-ring flex h-14 min-w-15.5 shrink-0 flex-col items-center justify-center rounded-2xl border ${
                urgent
                  ? "border-danger/70 bg-danger/10 shadow-[0_0_22px_rgba(237,139,145,0.35)]"
                  : "border-primary/50 bg-bg shadow-[0_0_20px_rgba(105,221,160,0.28)]"
              } ${critical ? "animate-timer-critical" : urgent ? "animate-timer-urgent" : ""}`}
              aria-live="polite"
              aria-label={`${displayTime} ثانیه مانده`}
            >
              <div
                className={`font-display text-[32px] leading-none tabular-nums ${
                  urgent ? "text-danger" : "text-primary"
                }`}
              >
                {String(displayTime).padStart(2, "0")}
              </div>
            </div>
            ) : (
              <div className="flex h-14 min-w-15.5 shrink-0 flex-col items-center justify-center rounded-2xl border border-fan/40 bg-fan/10 px-2">
                <span className="text-[9px] font-bold text-secondary">بدون زمان</span>
              </div>
            )}
          </div>

          {inviteCode ? (
            <InviteCodeTicket compact code={inviteCode} />
          ) : null}

          {!isHigher ? (
          <div className="mb-1.5 h-2 w-full overflow-hidden rounded-full bg-bg/90 shadow-inner">
            <div
              className={`h-full rounded-full transition-all duration-1000 linear ${
                urgent
                  ? "bg-linear-to-l from-danger via-[#ED8B91] to-[#C84B55]"
                  : "bg-linear-to-l from-primary via-[#7EF0B5] to-[#3CB878]"
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>
          ) : null}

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

        <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5">
        <div
          key={index}
          className="arena-jumbotron animate-q-in relative shrink-0 px-4 py-5 text-center"
        >
          <ReportQuestionButton
            questionId={q.id}
            resetKey={`${q.id}-${index}`}
            compact
            onOpenChange={setReportOpen}
          />
          {isPenalty ? (
            <div className="penalty-stage" aria-label="ضربات پنالتی">
              <div className="penalty-goal" aria-hidden>
                <span className="penalty-net" />
              </div>
              <div className="penalty-shots">
                {Array.from({ length: liveTotal }).map((_, shot) => {
                  const ans = answers[shot];
                  const current = shot === index && !locked;
                  const state = ans
                    ? ans.isCorrect
                      ? "is-goal"
                      : "is-miss"
                    : current
                      ? "is-now"
                      : "";
                  return (
                    <span key={shot} className={`penalty-shot ${state}`.trim()}>
                      {ans ? (ans.isCorrect ? "گل" : "✕") : (shot + 1).toLocaleString("fa-IR")}
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}
          <p className="px-7 text-[19px] font-black leading-[1.75] text-text drop-shadow-sm">{q.prompt}</p>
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
                <p className="text-xs font-black text-text">{q.payload.anchor?.name}</p>
                <p className="mt-1 font-display text-2xl leading-none tabular-nums text-text">
                  {typeof q.payload.anchor?.value === "number"
                    ? q.payload.anchor.value.toLocaleString("fa-IR")
                    : "—"}
                </p>
                <p className="mt-1 text-[10px] font-bold text-fan">{q.payload.statLabelFa}</p>
              </div>
              <div className="rounded-xl border border-fan/40 bg-fan/10 px-2 py-2.5">
                <p className="text-xs font-black text-text">{q.payload.challenge?.name}</p>
                <p className="mt-1 font-display text-2xl leading-none tabular-nums text-fan">
                  {hlReveal
                    ? hlReveal.challengeValue.toLocaleString("fa-IR")
                    : "؟"}
                </p>
                <p className="mt-1 text-[10px] font-bold text-secondary">
                  {hlReveal ? q.payload.statLabelFa : "مخفی تا جواب"}
                </p>
              </div>
            </div>
          ) : null}
          {isMissingQ && q.payload?.slots?.length ? (
            <MissingXiPitch
              teamName={q.payload.teamName}
              formation={q.payload.formation}
              slots={q.payload.slots}
              blankIndex={q.payload.blankIndex}
            />
          ) : null}
          {(isKitQ || isLogoQ || isSilhouetteQ || isStadiumQ) && q.payload ? (
            <VisualAssetPanel questionId={q.id} payload={q.payload} />
          ) : null}
          {urgent && !locked && !isHigher ? (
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
            <p
              role="alert"
              aria-live="assertive"
              className="mt-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] font-black text-danger"
            >
              {deckError}
            </p>
          ) : null}
          {canUseLifelines && !locked ? (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                disabled={lifelineBusy || lifelines.eliminate < 1}
                onClick={() => void useLifeline("eliminate")}
                className="min-h-9 rounded-lg border border-rating/55 bg-rating/15 px-3 py-1.5 text-[13px] font-black text-[#e7f1ff] disabled:opacity-40"
              >
                حذف ۲ گزینه · {faNum(lifelines.eliminate)}
              </button>
              <button
                type="button"
                disabled={lifelineBusy || lifelines.skip < 1}
                onClick={() => void useLifeline("skip")}
                className="min-h-9 rounded-lg border border-coin/45 bg-coin/10 px-3 py-1.5 text-[13px] font-black text-coin disabled:opacity-40"
              >
                رد سؤال · {faNum(lifelines.skip)}
              </button>
            </div>
          ) : null}
        </div>

        <div
          key={`opts-${index}`}
          className="animate-q-in flex flex-col gap-2.5 pb-1"
          style={{ animationDelay: "40ms" }}
        >
          {q.options.map((opt, idx) => {
            const eliminated = hiddenKeys.includes(opt.key.toUpperCase());
            if (eliminated && !locked) {
              return (
                <div
                  key={opt.key}
                  className="arena-option arena-option-fill flex w-full items-center gap-3 px-3.5 py-3 text-right opacity-35"
                  aria-hidden
                >
                  <span className="hex-badge hex-badge-lg shrink-0 border border-border/40 text-secondary">
                    {LETTERS[idx]}
                  </span>
                  <span className="flex-1 text-[17px] font-black leading-snug text-secondary line-through">
                    {opt.text}
                  </span>
                </div>
              );
            }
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
                className={`${cls} flex w-full items-center gap-3 px-3.5 py-3 text-right`}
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
                <span className="flex-1 text-[17px] font-black leading-snug text-text">{opt.text}</span>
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
    </div>
  );
}
