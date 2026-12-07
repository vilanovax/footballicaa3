"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { faNum } from "@/lib/fa-num";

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

type Phase = "rules" | "pick" | "playing" | "exit";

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
  const isTactical = mode === "tactical";
  const isDuel = mode === "ranked" || mode === "friendly" || isTactical;
  const isDaily = mode === "daily";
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
    isDaily;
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
    if (mode === "tactical") {
      return {
        titleEn: "TACTIC",
        titleFa: "تاکتیک",
        accent: "text-primary border-primary/50 bg-primary/15",
        badge: "۳ انتخاب دسته · هر برد یک گل",
        kickCta: "سوت شروع · انتخاب دسته",
        exitNote: "خروج الان = این نوبت نیمه‌کاره می‌ماند",
      };
    }
    if (mode === "ranked") {
      return {
        titleEn: "RANKED",
        titleFa: "دوئل رتبه‌ای",
        accent: "text-rating border-rating/50 bg-rating/15",
        badge: "بدون بات · تأثیر روی Elo",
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
          ? "کد دعوت · بدون صف عمومی · بدون بات خودکار"
          : "بدون Elo · بات نامحسوس مجاز",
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
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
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
    try {
      let openPick = false;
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
      } else if (isTactical) {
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
          waitingForOpponent?: boolean;
          canPlay?: boolean;
          match?: { status?: string };
          score?: number;
        };

        const land = (payload: TacticPayload) => {
          const id = payload.matchId || existingMatchId;
          if (id) setMatchId(id);
          if (payload.roundLabel) setRoundLabel(payload.roundLabel);
          if (payload.step === "pick" || (payload.offers?.length && !payload.questions?.length)) {
            setOffers(payload.offers ?? []);
            openPick = true;
            return;
          }
          const qs = payload.questions ?? [];
          if (!qs.length) {
            setDeckError(payload.error || "سؤال این راند پیدا نشد");
            return;
          }
          setDeck(stampDeck(qs));
          tacticalReady = true;
          setTotalQ(qs.length);
          const secs = payload.secondsPerQuestion ?? TIME_PER_Q;
          setSecondsPerQ(secs);
          setTimeLeft(secs);
          startIndex = payload.nextIndex ?? 0;
          startScore = 0;
          startCorrect = 0;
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
            setDeckError(data.error || "بارگذاری تاکتیک ناموفق");
            return;
          } else if (data.match?.status === "COMPLETED" || data.step === "done") {
            router.replace(
              `/prototype/result?mode=tactical&matchId=${existingMatchId}&score=${data.score ?? 0}&total=30`,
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
          if (!wantPrivate) {
            const joinRes = await fetch("/api/duel/join", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kind: "FRIENDLY_DUEL", rule: "tactical" }),
            });
            const joined = (await joinRes.json()) as TacticPayload;
            if (joinRes.status === 401) {
              router.push("/prototype/login");
              return;
            }
            if (joinRes.ok && joined.ok && joined.matchId) {
              land(joined);
              router.replace(`/prototype/arena?mode=tactical&matchId=${joined.matchId}`);
              joinedOk = true;
            }
          }
          if (!joinedOk) {
            const res = await fetch("/api/duel/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                kind: "FRIENDLY_DUEL",
                rule: "tactical",
                market: "IR",
                locale: "fa",
                isPrivate: wantPrivate,
              }),
            });
            const data = (await res.json()) as TacticPayload;
            if (res.status === 401) {
              router.push("/prototype/login");
              return;
            }
            if (!res.ok || !data.ok || !data.matchId) {
              setDeckError(data.error || "ساخت بازی تاکتیک ناموفق");
              return;
            }
            land(data);
            router.replace(
              `/prototype/arena?mode=tactical&matchId=${data.matchId}${wantPrivate ? "&private=1" : ""}`,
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

      if (isTactical && !openPick && !tacticalReady) return;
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
    let finalScore = score;
    let finalCorrect = correctCount;
    if (matchId) {
      try {
        const res = await fetch("/api/solo/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matchId }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          score?: number;
          correctCount?: number;
        };
        if (res.ok && data.ok) {
          if (typeof data.score === "number") finalScore = data.score;
          if (typeof data.correctCount === "number") finalCorrect = data.correctCount;
        }
      } catch {
        /* still navigate to result with local totals */
      }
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

  async function resolveAnswer(selectedIdx: number) {
    if (locked || answerInFlightRef.current) return;
    const q = deck[index];
    if (!q) return;

    answerInFlightRef.current = true;
    setLocked(true);
    setSelected(selectedIdx < 0 ? null : selectedIdx);
    setDeckError("");

    const selectedKey = selectedIdx < 0 ? "TIMEOUT" : KEY_BY_INDEX[selectedIdx];
    const questionIndex = isTactical ? (q.serverIndex ?? q.index ?? index) : index;
    let isCorrect = false;
    let gradedCorrectIdx: number | null = null;
    let runningScore = score;
    let soloDone = false;
    let duelWaitingForOpponent = false;
    let duelSeatDone = false;
    let duelElo: { before: number; delta: number; after: number } | null = null;
    let tacticalNext: string | null = null;
    let tacticalOffers: TacticalOffer[] = [];
    let tacticalCall = "";
    let tacticalGoals = 0;
    let tacticalCorrect: number | null = null;

    try {
      if (isSolo && matchId) {
        const res = await fetch("/api/solo/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matchId,
            questionIndex,
            selectedKey,
            timeMs:
              timerMode === "session"
                ? (sessionSeconds - sessionLeft) * 1000
                : Math.max(0, (secondsPerQ - timeLeft) * 1000),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          isCorrect?: boolean;
          correctKey?: string;
          score?: number;
          done?: boolean;
          timedOutSession?: boolean;
        };
        // 409 = already graded (double-submit / lost response) — soft-continue.
        if (res.status === 409) {
          setDeckError("");
          isCorrect = false;
          gradedCorrectIdx = null;
        } else if (!res.ok || !data.ok) {
          setDeckError(data.error || "ثبت پاسخ ناموفق");
          unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
          return;
        } else {
          isCorrect = Boolean(data.isCorrect);
          gradedCorrectIdx = data.correctKey ? indexOfKey(data.correctKey) : null;
          if (typeof data.score === "number") {
            runningScore = data.score;
            setScore(data.score);
          }
          soloDone = Boolean(data.done || data.timedOutSession);
        }
      } else if (isTactical && matchId) {
        const res = await fetch("/api/duel/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matchId,
            questionIndex,
            selectedKey,
            timeMs: (secondsPerQ - timeLeft) * 1000,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          isCorrect?: boolean;
          correctKey?: string;
          score?: number;
          myGoals?: number;
          nextStep?: string;
          roundCall?: string | null;
          offers?: TacticalOffer[];
          waitingForOpponent?: boolean;
          completed?: boolean;
          correctCount?: number;
        };
        if (res.status === 401) {
          answerInFlightRef.current = false;
          router.push("/prototype/login");
          return;
        }
        if (!res.ok || !data.ok) {
          setDeckError(data.error || "ثبت پاسخ تاکتیک ناموفق");
          unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
          return;
        }
        isCorrect = Boolean(data.isCorrect);
        gradedCorrectIdx = data.correctKey ? indexOfKey(data.correctKey) : null;
        if (typeof data.score === "number") {
          runningScore = data.score;
          setScore(data.score);
        }
        tacticalNext = data.nextStep ?? null;
        tacticalOffers = data.offers ?? [];
        tacticalCall = data.roundCall ?? "";
        tacticalGoals = data.myGoals ?? 0;
        tacticalCorrect = typeof data.correctCount === "number" ? data.correctCount : null;
        duelWaitingForOpponent = data.nextStep === "wait" || Boolean(data.waitingForOpponent);
        duelSeatDone = Boolean(
          data.completed || data.nextStep === "wait" || data.nextStep === "pick" || data.nextStep === "done",
        );
      } else if (isDuel && matchId) {
        const res = await fetch("/api/duel/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matchId,
            questionIndex,
            selectedKey,
            timeMs: (secondsPerQ - timeLeft) * 1000,
          }),
        });
        const data = (await res.json()) as {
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
        } else if (!res.ok || !data.ok) {
          setDeckError(data.error || "ثبت پاسخ دوئل ناموفق");
          unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
          return;
        } else {
          isCorrect = Boolean(data.isCorrect);
          gradedCorrectIdx = data.correctKey ? indexOfKey(data.correctKey) : null;
          if (typeof data.score === "number") {
            runningScore = data.score;
            setScore(data.score);
          }
          duelWaitingForOpponent = Boolean(data.waitingForOpponent);
          duelSeatDone = Boolean(data.seatDone || data.completed || data.waitingForOpponent);
          if (data.elo) duelElo = data.elo;
        }
      } else {
        const res = await fetch("/api/content/grade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId: q.id, selectedKey }),
        });
        const data = (await res.json()) as {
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
        if (!res.ok || !data.ok) {
          setDeckError(data.error || "تصحیح سروری ناموفق");
          unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
          return;
        }
        isCorrect = Boolean(data.isCorrect);
        gradedCorrectIdx = data.correctKey ? indexOfKey(data.correctKey) : null;
      }
    } catch {
      setDeckError("خطای شبکه هنگام ثبت پاسخ");
      unlockAfterAnswerFailure({ keepLockedOnTimeout: true });
      return;
    }

    setCorrectIdx(gradedCorrectIdx);
    const nextAnswers = [...answers, { isCorrect }];
    let nextScore = score;
    let nextCorrect = correctCount;
    let nextStreak = streak;

    if (isCorrect) {
      // Solo/duel scores come from server; daily still counts client-side.
      if (!isSolo && !isDuel) {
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
          ? "ثبت شد"
          : nextStreak >= 2
            ? `+100 🔥×${nextStreak}`
            : "+100",
      );
      window.setTimeout(() => setFloatText(null), 900);
    } else {
      nextStreak = 0;
      setStreak(0);
      setShake(true);
      window.setTimeout(() => setShake(false), 360);
      if (isDuel) {
        setFloatText("ثبت شد");
        window.setTimeout(() => setFloatText(null), 700);
      }
    }

    let nextLives = lives;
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

    setAnswers(nextAnswers);

    const delayMs = isSpeed
      ? 280
      : isDuel
        ? 520
        : isStreak
          ? 480
          : isSurvival
            ? 560
            : 820;
    window.setTimeout(() => {
      const livesDead = isLivesMode && nextLives <= 0;
      const last =
        soloDone ||
        duelSeatDone ||
        livesDead ||
        index + 1 >= deck.length;
      if (last) {
        if (livesDead && !soloDone) {
          answerInFlightRef.current = false;
          void endMatchEarly();
          return;
        }
        if (isTactical && tacticalNext === "pick") {
          setOffers(tacticalOffers);
          setRoundBanner(tacticalCall);
          setRoundLabel(`راند بعد · انتخاب تو`);
          setPhase("pick");
          setIndex(0);
          setSelected(null);
          setCorrectIdx(null);
          setLocked(false);
          answerInFlightRef.current = false;
          return;
        }
        answerInFlightRef.current = false;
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

  async function chooseCategory(categoryId: string) {
    if (!matchId || pickBusy) return;
    setPickBusy(true);
    setDeckError("");
    try {
      const res = await fetch("/api/duel/tactical/pick", {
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
      setRoundLabel(data.roundLabel || data.categoryTitle || "راند");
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

        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3">
          <div className="arena-broadcast-hud shrink-0 overflow-hidden px-3 py-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="arena-live-dot" aria-hidden />
                <span className="text-[10px] font-black tracking-[0.14em] text-primary">
                  TACTIC LIVE
                </span>
              </div>
              <span className="angled-tag rounded-md border border-coin/40 bg-coin/15 px-2 py-0.5">
                <span className="text-[10px] font-black text-coin">{roundLabel}</span>
              </span>
            </div>
            <h1 className="text-center font-[family-name:var(--font-display)] text-[28px] leading-none tracking-wide text-text">
              انتخاب زمین
            </h1>
            <p className="mt-1.5 text-center text-[11px] font-bold leading-relaxed text-secondary">
              یکی از سه دسته · برد راند = ۱ گل · مساوی گل ندارد
            </p>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {[
              { k: "pick", t: "انتخاب تو", c: "border-primary/40 bg-primary/10 text-primary" },
              { k: "win", t: "برد = گل", c: "border-coin/40 bg-coin/10 text-coin" },
              { k: "draw", t: "مساوی = ۰", c: "border-border/50 bg-bg/40 text-secondary" },
            ].map((chip) => (
              <div
                key={chip.k}
                className={`rounded-xl border px-1.5 py-2 text-center text-[10px] font-black ${chip.c}`}
              >
                {chip.t}
              </div>
            ))}
          </div>

          {roundBanner ? (
            <p className="mt-3 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-center text-xs font-black text-primary animate-fade-pop">
              {roundBanner}
            </p>
          ) : null}

          <div className="mt-3 flex min-h-0 flex-1 flex-col gap-2.5">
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

          {deckError ? (
            <p className="mt-2 text-center text-[11px] font-bold text-danger">{deckError}</p>
          ) : (
            <p className="mt-2 text-center text-[10px] font-bold text-secondary/80">
              لمس کارت = شروع راند روی همان دسته
            </p>
          )}
        </div>
      </div>
    );
  }

  if (phase === "rules") {
    const meInitial = meName.charAt(0) || "ف";
    const opponentLabel = isDuel
      ? mode === "ranked"
        ? "حریف ناشناس"
        : "دوست"
      : isDaily
        ? "جدول امروز"
        : "رکورد";
    const opponentGlyph = isDuel ? (mode === "ranked" ? "?" : "👤") : isDaily ? "★" : "🏆";
    const opponentSub = isDuel ? "مخفی" : isDaily ? "۱ تلاش" : "هدف";
    const meSub = isDuel
      ? faNum(meRating)
      : isDaily
        ? "تلاش آزاد"
        : faNum(meBest);
    const timerBorder = isDaily
      ? "border-coin/50 shadow-[0_0_18px_rgba(232,196,95,0.22)]"
      : "border-primary/45 shadow-[0_0_18px_rgba(105,221,160,0.22)]";
    const timerColor = isDaily ? "text-coin" : "text-primary";
    const gateAccent = isDaily
      ? "border-coin/45 text-coin"
      : isDuel
        ? "border-rating/45 text-rating"
        : "border-primary/45 text-primary";

    return (
      <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        {kickFlash ? <div className="arena-kick-flash pointer-events-none absolute inset-0 z-40" /> : null}

        <div
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(#69DDA0 1px, transparent 1px), linear-gradient(90deg, #69DDA0 1px, transparent 1px)",
            backgroundSize: "26px 26px",
          }}
        />
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-40 ${
            isDaily
              ? "bg-[radial-gradient(ellipse_at_50%_0%,rgba(232,196,95,0.22),transparent_70%)]"
              : "bg-[radial-gradient(ellipse_at_50%_0%,rgba(105,221,160,0.2),transparent_70%)]"
          }`}
        />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {/* Match briefing HUD — no fake quiz yet */}
          <div
            className={`arena-broadcast-hud mb-3 shrink-0 overflow-hidden px-2.5 py-2.5 ${
              isDaily ? "border-coin/35" : ""
            }`}
          >
            <div className="mb-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => router.push(isDaily ? "/prototype/home2" : "/prototype/play")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-bg/80 text-sm font-black text-secondary active:scale-95"
                aria-label="بازگشت"
              >
                ✕
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="arena-live-dot" aria-hidden />
                  <span className="text-[10px] font-black text-danger">سوت شروع</span>
                  <span className={`rounded-md border px-1.5 py-0.5 ${modeMeta.accent}`}>
                    <span className="text-[9px] font-black">{modeMeta.titleEn}</span>
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[12px] font-extrabold text-text">
                  {modeMeta.titleFa}
                  <span className="mx-1 text-secondary">·</span>
                  <span className="text-secondary">{modeMeta.badge}</span>
                </div>
              </div>

              <div
                className={`arena-timer-ring flex h-[52px] min-w-[58px] shrink-0 flex-col items-center justify-center rounded-2xl border bg-bg ${timerBorder}`}
                title="زمان هر سؤال"
              >
                <div
                  className={`font-[family-name:var(--font-display)] text-[30px] leading-none tabular-nums ${timerColor}`}
                >
                  {String(TIME_PER_Q).padStart(2, "0")}
                </div>
                <span className="mt-0.5 text-[8px] font-bold text-secondary">ثانیه</span>
              </div>
            </div>

            <div
              className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                isDaily ? "border-coin/35 bg-coin/5" : "border-border/45 bg-bg/45"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border text-base font-black ${
                    isDaily
                      ? "border-coin/50 bg-coin/15 text-coin"
                      : "border-primary/50 bg-primary/15 text-primary"
                  }`}
                >
                  {meInitial}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-text">{meName}</div>
                  <div
                    className={`text-[10px] font-bold tabular-nums ${
                      isDaily ? "text-coin" : "text-primary"
                    }`}
                  >
                    {meSub}
                  </div>
                </div>
              </div>
              <div className="arena-vs-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-text/20 bg-bg text-[10px] font-black text-text">
                VS
              </div>
              <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
                <div className="min-w-0 text-left">
                  <div className="truncate text-xs font-black text-text">{opponentLabel}</div>
                  <div
                    className={`text-[10px] font-bold ${
                      isDuel ? "text-rating" : isDaily ? "text-coin" : "text-secondary"
                    }`}
                  >
                    {opponentSub}
                  </div>
                </div>
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border text-base font-black ${
                    isDuel
                      ? "border-rating/50 bg-rating/15 text-rating"
                      : "border-coin/50 bg-coin/15 text-coin"
                  }`}
                >
                  {opponentGlyph}
                </div>
              </div>
            </div>
          </div>

          {/* Locked gate — no spoiler Q/A (was confusing vs real quiz) */}
          <div className="relative mb-3 flex min-h-0 flex-1 flex-col justify-center">
            <div className="arena-jumbotron relative overflow-hidden px-4 py-8 text-center">
              <div className="pointer-events-none absolute -left-8 top-0 h-28 w-28 rounded-full bg-primary/10 blur-3xl" />
              <div className="pointer-events-none absolute -right-8 bottom-0 h-28 w-28 rounded-full bg-rating/10 blur-3xl" />

              <div
                className={`relative z-10 mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-2 bg-bg/70 text-2xl shadow-lg ${gateAccent}`}
                aria-hidden
              >
                🔒
              </div>
              <p className="relative z-10 text-lg font-black text-text">زمین آماده است</p>
              <p className="relative z-10 mt-1.5 text-xs font-bold leading-relaxed text-secondary">
                {isTactical
                  ? "۶ راند · هر راند ۵ سؤال · برد راند = ۱ گل · مساوی راند گل ندارد"
                  : isSpeed
                  ? "۶۰ ثانیه · هرچه بیشتر"
                  : isSurvival
                    ? "۳ جان · تا جایی که بمانی"
                    : isStreak
                      ? "یک اشتباه = پایان · زنجیره آتشین"
                      : isMarathon
                        ? "تا ۹۰ سؤال · ۱۵ ثانیه هر کدام"
                        : isPenalty
                          ? "۵ ضربه پنالتی · ۸ ثانیه"
                          : isPractice
                            ? "۱۰ سؤال · ۲۰ ثانیه · بدون جایزه"
                    : `${(
                        isKit || isLogo || isSilhouette || isStadium || isMissing || isCareer
                          ? 8
                          : isHigher
                            ? 10
                            : Q_COUNT
                      ).toLocaleString("fa-IR")} سؤال · هر کدام ${(
                        isHigher
                          ? 10
                          : isLogo
                            ? 11
                            : isKit || isCareer || isSilhouette || isStadium
                              ? 12
                              : isMissing
                                ? 14
                                : TIME_PER_Q
                      ).toLocaleString("fa-IR")} ثانیه`}
                {isDuel ? " · جواب حریف مخفی" : ""}
              </p>
              <p
                className={`relative z-10 mt-3 inline-flex rounded-full border bg-bg/80 px-3 py-1 text-[11px] font-black ${gateAccent}`}
              >
                سؤال ۱ تا سوت قفل است
              </p>

              {/* Empty option silhouettes — shape only, no spoilers */}
              <div className="relative z-10 mt-5 space-y-1.5 opacity-35" aria-hidden>
                {LETTERS.map((letter) => (
                  <div
                    key={letter}
                    className="flex items-center gap-2 rounded-xl border border-border/40 bg-bg/40 px-3 py-2.5"
                  >
                    <span className="hex-badge border border-border/50 text-[10px] text-secondary">
                      {letter}
                    </span>
                    <span className="h-2 flex-1 rounded-full bg-border/50" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="shrink-0 space-y-2">
            <div className="flex flex-wrap justify-center gap-1.5">
              <span className="rounded-md border border-coin/30 bg-coin/10 px-2 py-0.5 text-[10px] font-black text-coin">
                درست +۱۰۰
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${
                  isDaily
                    ? "border-coin/30 bg-coin/10 text-coin"
                    : "border-primary/30 bg-primary/10 text-primary"
                }`}
              >
                {(isHigher ? 10 : isCareer ? 12 : TIME_PER_Q).toLocaleString("fa-IR")}ث / سؤال
              </span>
              {isDuel ? (
                <span className="rounded-md border border-rating/30 bg-rating/10 px-2 py-0.5 text-[10px] font-black text-rating">
                  نتیجه مخفی
                </span>
              ) : isDaily ? (
                <span className="rounded-md border border-coin/30 bg-coin/10 px-2 py-0.5 text-[10px] font-black text-coin">
                  لیدربورد مستقل
                </span>
              ) : (
                <span className="rounded-md border border-border/50 bg-bg/50 px-2 py-0.5 text-[10px] font-black text-secondary">
                  رکورد رسمی
                </span>
              )}
            </div>
            {deckError ? (
              <p className="mb-2 text-center text-[11px] font-bold text-danger">{deckError}</p>
            ) : null}
            {isDaily ? (
              <button
                type="button"
                onClick={() => void startMatch()}
                disabled={deckLoading}
                className="game-btn-gold home-cta-pulse inline-flex min-h-12 w-full items-center justify-center gap-2 text-base disabled:opacity-60"
              >
                <PlayIcon />
                {deckLoading ? "در حال بارگذاری…" : modeMeta.kickCta}
              </button>
            ) : (
              <EmeraldButton
                onClick={() => void startMatch()}
                disabled={deckLoading}
                className="home-cta-pulse inline-flex min-h-12 w-full items-center justify-center gap-2 text-base disabled:opacity-60"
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
        <div className="animate-float-score pointer-events-none absolute left-1/2 top-[28%] z-30 -translate-x-1/2 whitespace-nowrap text-3xl font-black text-primary drop-shadow-[0_0_18px_rgba(105,221,160,0.8)]">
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
                      ? "border-rating/35 bg-rating/10"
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
                  <span className="text-[9px] font-bold text-secondary">ثبت</span>
                  <span className="font-[family-name:var(--font-display)] text-xl leading-none tabular-nums text-rating">
                    {answers.length.toLocaleString("fa-IR")}
                    <span className="text-[10px] text-rating/70">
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
                cls = isDuel
                  ? "bg-rating shadow-[0_0_8px_#91B7ED] border-rating/50"
                  : ans.isCorrect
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
            <p className="mt-2 text-[10px] font-bold text-rating/80">یک لمس · نتیجه بعداً باز می‌شود</p>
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
            let cls = "arena-option arena-option-fill arena-option-playable";
            if (locked) {
              if (isDuel) {
                if (idx === selected) cls += " opt-locked animate-radar";
                else cls += " opt-dim";
              } else if (correctIdx !== null && idx === correctIdx) {
                cls += " opt-correct";
              } else if (idx === selected) {
                cls += " opt-wrong";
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
                    locked && !isDuel && correctIdx !== null && idx === correctIdx
                      ? "border-primary/60 text-primary"
                      : locked && !isDuel && idx === selected
                        ? "border-danger/60 text-danger"
                        : locked && isDuel && idx === selected
                          ? "border-rating/60 text-rating"
                          : "border-primary/45 text-primary"
                  }`}
                >
                  {LETTERS[idx]}
                </span>
                <span className="flex-1 text-[16px] font-black leading-snug text-text">{opt.text}</span>
                {locked && isDuel && idx === selected ? (
                  <span className="shrink-0 rounded-lg bg-rating/30 px-2 py-1 text-xs font-black text-rating">
                    ثبت ✓
                  </span>
                ) : null}
                {locked && !isDuel && correctIdx !== null && idx === correctIdx ? (
                  <span className="shrink-0 text-lg font-black text-primary" aria-hidden>
                    ✓
                  </span>
                ) : null}
                {locked &&
                !isDuel &&
                idx === selected &&
                (correctIdx === null || idx !== correctIdx) ? (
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
