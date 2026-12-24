"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { EmeraldButton } from "@/components/prototype/ui";
import { PlayerAvatar } from "@/components/prototype/PlayerAvatar";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { faNum } from "@/lib/fa-num";

type PlayerRow = {
  seat: number;
  isBot: boolean;
  finished: boolean;
  isYou: boolean;
  displayName: string;
  avatarKey?: string | null;
  score: number | null;
};

type PlayState = {
  ok?: boolean;
  error?: string;
  match?: {
    id: string;
    kind: string;
    status: string;
    deadlineAt: string | null;
    isBotMatch: boolean;
    isPrivate?: boolean;
    inviteCode?: string | null;
    ruleVersion?: string;
  };
  finished?: boolean;
  waitingForOpponent?: boolean;
  canPlay?: boolean;
  step?: string;
  score?: number;
  botEtaSeconds?: number | null;
  friendlyBotAfterSeconds?: number;
  players?: PlayerRow[];
  grid?: {
    status?: string;
    yourTurn?: boolean;
  } | null;
};

function hoursLeftParts(deadlineAt: string | null | undefined, nowMs: number) {
  if (!deadlineAt) return { label: "۲۴:۰۰", urgent: false, expired: false };
  const ms = new Date(deadlineAt).getTime() - nowMs;
  if (ms <= 0) return { label: "۰۰:۰۰", urgent: true, expired: true };
  const totalMin = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  const urgent = ms < 6 * 3_600_000;
  if (hours >= 24) {
    const d = Math.floor(hours / 24);
    const h = hours % 24;
    return {
      label: h > 0 ? `${faNum(d)}ر ${faNum(h)}س` : `${faNum(d)}ر`,
      urgent,
      expired: false,
    };
  }
  return {
    label: `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`,
    urgent,
    expired: false,
  };
}

const SEARCH_GHOSTS = [
  { name: "کاوه…", key: "05" },
  { name: "نازنین…", key: "16" },
  { name: "سینا…", key: "09" },
  { name: "هانیه…", key: "18" },
  { name: "مهدی…", key: "01" },
  { name: "یگانه…", key: "23" },
  { name: "فرزاد…", key: "06" },
  { name: "الناز…", key: "13" },
] as const;

const SEARCH_STATUS = [
  "دنبال حریف…",
  "اگر کسی نیامد، حریف تمرینی می‌آید",
  "صندلی در حال پر شدن…",
  "در حال اتصال…",
  "حریف در صف…",
  "تقریباً آماده‌ست…",
] as const;
const SHOW_SECOND_ACCOUNT = process.env.NODE_ENV !== "production";

function SeatRadar({
  compact = false,
  intense = false,
}: {
  compact?: boolean;
  intense?: boolean;
}) {
  const size = compact ? "h-12 w-12" : "h-16 w-16";
  return (
    <div
      className={`waiting-radar relative mx-auto ${size} ${intense ? "is-intense" : ""}`}
      aria-hidden
    >
      <span className="waiting-radar-sweep" />
      <span className="waiting-radar-ring absolute inset-0 rounded-full border border-rating/30" />
      <span className="waiting-radar-ring waiting-radar-ring-2 absolute inset-1.5 rounded-full border border-rating/25" />
      <span className="waiting-radar-core absolute inset-3 flex items-center justify-center rounded-full border-2 border-rating/55 bg-rating/20 text-rating shadow-[0_0_18px_rgba(145,183,237,0.35)]">
        <span className="text-sm font-black">?</span>
      </span>
    </div>
  );
}

export function WaitingClient() {
  const router = useRouter();
  const params = useSearchParams();
  const matchId = params.get("matchId");
  const { player: livePlayer } = useLivePlayer();

  const [state, setState] = useState<PlayState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [joinId, setJoinId] = useState("");
  const [showJoin, setShowJoin] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [etaLocal, setEtaLocal] = useState<number | null>(null);
  const [searching, setSearching] = useState(false);
  const [ghostIdx, setGhostIdx] = useState(0);
  const [statusIdx, setStatusIdx] = useState(0);

  const load = useCallback(async () => {
    if (!matchId) return;
    const res = await fetch(`/api/duel/${matchId}`);
    const data = (await res.json()) as PlayState;
    if (res.status === 401) {
      router.push("/prototype/login");
      return;
    }
    if (!res.ok || !data.ok) {
      setError(data.error || "بارگذاری وضعیت ناموفق");
      return;
    }
    setState(data);
    setError("");
    if (typeof data.botEtaSeconds === "number") {
      setEtaLocal(data.botEtaSeconds);
    }

    const tactical = data.match?.ruleVersion?.startsWith("tactical");
    const rival = data.match?.ruleVersion?.startsWith("category-rival");
    const mystery = data.match?.ruleVersion?.startsWith("mystery");
    const playMode = tactical
      ? data.match?.kind === "RANKED_DUEL"
        ? "tactical-ranked"
        : "tactical"
      : rival
        ? "category-rival"
        : data.match?.kind === "RANKED_DUEL"
          ? "ranked"
          : "friendly";
    if (data.match?.status === "COMPLETED") {
      if (mystery) {
        router.replace(`/prototype/mystery?matchId=${matchId}`);
        return;
      }
      router.replace(
        `/prototype/result?mode=${playMode}&matchId=${matchId}&score=${data.score ?? 0}&total=${tactical ? 30 : 10}`,
      );
      return;
    }
    // TicTacToe hand belongs in arena (board + poll), not the join lobby.
    if (data.grid && (data.step === "grid" || data.step === "wait")) {
      router.replace(`/prototype/arena?mode=${playMode}&matchId=${matchId}`);
      return;
    }
    if (data.canPlay) {
      if (mystery) {
        router.replace(`/prototype/mystery?matchId=${matchId}`);
        return;
      }
      router.replace(`/prototype/arena?mode=${playMode}&matchId=${matchId}`);
    }
  }, [matchId, router]);

  useEffect(() => {
    if (!matchId) return;
    const boot = window.setTimeout(() => {
      void load();
    }, 0);
    // Near ETA zero, poll faster so the seat fill feels connected to the countdown.
    const nearFill =
      typeof etaLocal === "number" && etaLocal >= 0 && etaLocal <= 8;
    const gridHand =
      Boolean(state?.grid) && (state?.step === "grid" || state?.step === "wait");
    const id = window.setInterval(
      () => void load(),
      nearFill || searching || gridHand ? 2200 : 8000,
    );
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(id);
    };
  }, [load, matchId, etaLocal, searching, state?.grid, state?.step]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setEtaLocal((t) => {
        if (t == null || t <= 0) return t;
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!matchId) return;
    const id = window.setInterval(() => {
      setGhostIdx((i) => (i + 1) % SEARCH_GHOSTS.length);
      setStatusIdx((i) => (i + 1) % SEARCH_STATUS.length);
    }, searching ? 520 : 900);
    return () => window.clearInterval(id);
  }, [matchId, searching]);

  const tacticalMatch = state?.match?.ruleVersion?.startsWith("tactical") ?? false;
  const rivalMatch = state?.match?.ruleVersion?.startsWith("category-rival") ?? false;
  const isFriendly = state?.match?.kind === "FRIENDLY_DUEL";
  const isRankedTactical =
    tacticalMatch && state?.match?.kind === "RANKED_DUEL";
  const me = state?.players?.find((p) => p.isYou);
  const opponent = state?.players?.find((p) => !p.isYou);
  const iAmHost = me?.seat === 0;
  const seat1Taken = Boolean(state?.players?.some((p) => p.seat === 1));
  const canFillBot =
    (isFriendly || isRankedTactical) &&
    iAmHost &&
    !seat1Taken &&
    state?.match?.status === "WAITING" &&
    (Boolean(state?.waitingForOpponent) || tacticalMatch || rivalMatch);
  const botPending =
    canFillBot &&
    !state?.match?.isPrivate &&
    typeof etaLocal === "number" &&
    etaLocal > 0;
  const opponentReady = Boolean(
    opponent && opponent.displayName && !opponent.displayName.includes("ناشناس"),
  );
  const isScanning =
    !opponentReady &&
    (searching || canFillBot || (typeof etaLocal === "number" && etaLocal >= 0));
  const scanIntense =
    searching || (typeof etaLocal === "number" && etaLocal > 0 && etaLocal <= 12);
  const ghost = SEARCH_GHOSTS[ghostIdx] ?? SEARCH_GHOSTS[0]!;
  const searchLine = SEARCH_STATUS[statusIdx] ?? SEARCH_STATUS[0]!;
  const etaLabel =
    typeof etaLocal === "number" && etaLocal > 0
      ? etaLocal > 30
        ? "اگر حریف واقعی نیاید، حریف تمرینی می‌نشیند"
        : etaLocal > 12
          ? "هنوز منتظر حریف واقعی…"
          : "حریف در حال پیوستن…"
      : searching
        ? "در حال قفل صندلی…"
        : "در صف حریف…";
  const clock = useMemo(
    () => hoursLeftParts(state?.match?.deadlineAt, nowMs),
    [state?.match?.deadlineAt, nowMs],
  );

  const modeLabel = isRankedTactical
    ? "تاکتیک رتبه‌ای"
    : tacticalMatch
      ? "تاکتیک"
      : rivalMatch
        ? "دربی دسته"
        : state?.match?.kind === "RANKED_DUEL"
          ? "رنکد"
          : "دوستانه";
  const modeTone =
    isRankedTactical || state?.match?.kind === "RANKED_DUEL"
      ? "border-rating/45 bg-rating/15 text-rating"
      : tacticalMatch
        ? "border-primary/45 bg-primary/15 text-primary"
        : rivalMatch
          ? "border-coin/45 bg-coin/15 text-coin"
          : "border-coin/45 bg-coin/15 text-coin";

  const shareCode = state?.match?.inviteCode || (state ? matchId : "") || "";

  async function copyId() {
    if (!shareCode) return;
    try {
      await navigator.clipboard.writeText(shareCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("کپی کد نشد");
    }
  }

  async function acceptByCode() {
    const id = (joinId || "").trim();
    if (!id) {
      setError("کد دعوت را وارد کن");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/duel/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          id.length <= 8 ? { inviteCode: id } : { matchId: id, inviteCode: id },
        ),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        matchId?: string;
        kind?: string;
        ruleVersion?: string;
        status?: string;
      };
      if (res.status === 401) {
        router.push("/prototype/login");
        return;
      }
      if (!res.ok || !data.ok || !data.matchId) {
        setError(data.error || "پذیرش ناموفق");
        return;
      }
      if (data.ruleVersion?.startsWith("mystery")) {
        router.push(`/prototype/mystery?matchId=${data.matchId}`);
        return;
      }
      const mode = data.ruleVersion?.startsWith("tactical")
        ? "tactical"
        : data.ruleVersion?.startsWith("category-rival")
          ? "category-rival"
          : data.kind === "RANKED_DUEL"
            ? "ranked"
            : "friendly";
      router.push(`/prototype/arena?mode=${mode}&matchId=${data.matchId}`);
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  async function fillBot() {
    if (!matchId || busy || !canFillBot) return;
    setBusy(true);
    setSearching(true);
    setError("");
    // Natural matchmaking beat before the seat locks — feels like a real search.
    const dramaMs = 3200 + Math.floor(Math.random() * 2800);
    await new Promise<void>((r) => window.setTimeout(r, dramaMs));
    try {
      const res = await fetch("/api/duel/fill-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        hostScore?: number;
        status?: string;
        ruleVersion?: string;
        continued?: boolean;
      };
      if (!res.ok || !data.ok) {
        // Auto-bot may have settled during the drama wait — re-check and exit lobby.
        const st = await fetch(`/api/duel/${encodeURIComponent(matchId)}`, {
          cache: "no-store",
        }).then((r) => r.json() as Promise<{
          ok?: boolean;
          match?: { status?: string; ruleVersion?: string };
          score?: number;
        }>).catch(() => null);
        if (st?.match?.status === "COMPLETED") {
          if (st.match.ruleVersion?.startsWith("mystery")) {
            router.replace(`/prototype/mystery?matchId=${matchId}`);
            return;
          }
          router.replace(
            `/prototype/result?mode=friendly&matchId=${matchId}&score=${st.score ?? 0}&total=10`,
          );
          return;
        }
        setError(data.error || "پیدا کردن حریف ناموفق");
        setSearching(false);
        await load();
        return;
      }
      const tactical =
        data.ruleVersion?.startsWith("tactical") ||
        state?.match?.ruleVersion?.startsWith("tactical");
      const rival =
        data.ruleVersion?.startsWith("category-rival") ||
        state?.match?.ruleVersion?.startsWith("category-rival");
      const mystery =
        data.ruleVersion?.startsWith("mystery") ||
        state?.match?.ruleVersion?.startsWith("mystery");
      const arenaMode =
        state?.match?.kind === "RANKED_DUEL" && tactical
          ? "tactical-ranked"
          : tactical
            ? "tactical"
            : rival
              ? "category-rival"
              : "friendly";
      // Short "connected" hold so the find doesn't feel instant after the API.
      await new Promise<void>((r) => window.setTimeout(r, 700));
      if (mystery) {
        router.replace(
          `/prototype/mystery?matchId=${matchId}&score=${data.hostScore ?? state?.score ?? 0}`,
        );
        return;
      }
      if (tactical && (data.continued || (data.status && data.status !== "COMPLETED"))) {
        router.replace(`/prototype/arena?mode=${arenaMode}&matchId=${matchId}`);
        return;
      }
      router.push(
        `/prototype/result?mode=${arenaMode}&matchId=${matchId}&score=${data.hostScore ?? state?.score ?? 0}&total=${tactical ? 30 : 10}`,
      );
    } catch {
      setError("خطای شبکه");
      setSearching(false);
    } finally {
      setBusy(false);
    }
  }

  async function cancelDuel() {
    if (!matchId || busy) return;
    setBusy(true);
    try {
      await fetch("/api/duel/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, action: "CANCEL" }),
      });
      router.push("/prototype/play");
    } finally {
      setBusy(false);
    }
  }

  if (!matchId) {
    return (
      <div className="space-y-3 pb-2">
        <section className="waiting-lobby">
          <div className="waiting-lobby-grid" aria-hidden />
          <div className="relative z-10 text-center">
            <SeatRadar />
            <h1 className="mt-3 text-xl font-black text-text">پیوستن به دوئل</h1>
            <p className="mt-1 text-[11px] font-bold text-secondary">
              کد دعوت ۶حرفی را بزن و وارد زمین شو
            </p>
          </div>
        </section>
        <label className="game-card block space-y-2 p-3.5">
          <span className="text-[11px] font-black text-secondary">کد دعوت</span>
          <input
            value={joinId}
            onChange={(e) => setJoinId(e.target.value.trim().toUpperCase())}
            className="min-h-12 w-full rounded-xl border border-border/70 bg-bg/80 px-3 font-mono text-sm font-bold tracking-widest text-text outline-none focus:border-primary"
            dir="ltr"
            placeholder="ABC123"
            maxLength={24}
          />
        </label>
        {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}
        <EmeraldButton onClick={() => void acceptByCode()} disabled={busy} className="min-h-12">
          {busy ? "…" : "پذیرش و شروع"}
        </EmeraldButton>
        <Link href="/prototype/play" className="block text-center text-[12px] font-bold text-secondary">
          مرکز بازی
        </Link>
      </div>
    );
  }

  const gridHandOpen =
    Boolean(state?.grid) &&
    (state?.step === "grid" || state?.step === "wait") &&
    seat1Taken;
  const meStatus = gridHandOpen
    ? state?.grid?.yourTurn
      ? "نوبت جدول"
      : "منتظر جدول"
    : state?.waitingForOpponent || me?.finished
      ? "آماده"
      : "در حال بازی";
  const meScoreLabel =
    tacticalMatch && typeof me?.score === "number"
      ? `${faNum(me.score)} گل`
      : "امتیاز مخفی";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 pb-3">
      <section className="waiting-lobby" aria-labelledby="waiting-title">
        <div className="waiting-lobby-grid" aria-hidden />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="arena-live-dot" aria-hidden />
            <span className="text-[10px] font-black text-rating">
              {gridHandOpen ? "GRID LIVE" : "LOBBY LIVE"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`angled-tag rounded-md border px-2 py-0.5 ${modeTone}`}>
              <span className="text-[10px] font-black">{modeLabel}</span>
            </span>
            <span
              className={`num-fa rounded-md border px-2 py-0.5 text-[10px] font-black ${
                clock.expired
                  ? "border-danger/45 bg-danger/15 text-danger"
                  : clock.urgent
                    ? "border-fan/45 bg-fan/15 text-fan"
                    : "border-border/55 bg-bg/55 text-secondary"
              }`}
              dir="ltr"
              title="مهلت دوئل"
            >
              {clock.label}
            </span>
          </div>
        </div>

        <div className="relative z-10 text-center">
          <h1 id="waiting-title" className="font-display text-[26px] font-black leading-none text-text">
            {gridHandOpen
              ? state?.grid?.yourTurn
                ? "نوبت تو در جدول"
                : "نوبت حریف در جدول"
              : state?.waitingForOpponent
                ? "منتظر حریف"
                : "وضعیت دوئل"}
          </h1>
          <p className="mt-1 text-[11px] font-bold text-secondary">
            {gridHandOpen
              ? "دست TicTacToe همین مسابقه · برگرد به آرنا برای دیدن جدول"
              : state?.match?.isPrivate
                ? "کد دعوت را برای دوستت بفرست"
                : canFillBot
                  ? isRankedTactical
                    ? botPending
                      ? "در صف… اگر کسی نیامد حریف پیدا می‌شود"
                      : "حریف پیدا نشد؟ همین حالا جستجوی سریع بزن"
                    : botPending
                      ? "اگر حریف واقعی نیاید، یک حریف تمرینی می‌نشیند"
                      : "اگر حوصله‌ات سر رفت، جستجو را سریع‌تر کن"
                  : tacticalMatch
                    ? "برد راند = ۱ گل · مساوی = ۰"
                    : "نتیجه تا پایان هر دو طرف مخفی است"}
          </p>
        </div>

        {/* VS on pitch */}
        <div className="waiting-pitch relative z-10" aria-label="وضعیت طرفین">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
            <div className="waiting-seat waiting-seat-you">
              <PlayerAvatar
                name={livePlayer?.displayName || me?.displayName || "تو"}
                avatarKey={me?.avatarKey ?? livePlayer?.avatarKey}
                size="md"
                className="mx-auto !rounded-full"
              />
              <p className="text-[11px] font-black text-text">{meStatus}</p>
              <p className="num-fa text-[10px] font-bold text-primary">{meScoreLabel}</p>
            </div>

            <div className="waiting-vs-badge">در برابر</div>

            <div
              className={`waiting-seat ${
                opponentReady
                  ? "waiting-seat-filled"
                  : `waiting-seat-empty ${isScanning ? "is-scanning" : ""}`
              }`}
            >
              {opponentReady ? (
                <PlayerAvatar
                  name={opponent!.displayName}
                  avatarKey={opponent!.avatarKey}
                  size="md"
                  className="mx-auto !rounded-full !border-coin/60"
                  ring={false}
                />
              ) : isScanning ? (
                <div className="waiting-ghost-stack relative mx-auto" aria-hidden>
                  <SeatRadar compact intense={scanIntense} />
                  <div className="waiting-ghost-chip" key={ghost.name}>
                    <PlayerAvatar
                      name={ghost.name}
                      avatarKey={ghost.key}
                      size="sm"
                      className="!h-9 !w-9 !rounded-full opacity-80"
                      ring={false}
                    />
                  </div>
                </div>
              ) : (
                <SeatRadar compact />
              )}
              <p className="waiting-ghost-name max-w-full truncate px-1 text-[11px] font-black text-text">
                {opponentReady
                  ? `${opponent!.displayName}${state?.match?.isBotMatch ? " · تمرینی" : ""}`
                  : isScanning
                    ? ghost.name
                    : "صندلی خالی"}
              </p>
              <p
                className={`text-[10px] font-bold ${
                  opponentReady ? "text-fan" : "text-rating waiting-status-blink"
                }`}
              >
                {gridHandOpen
                  ? state?.grid?.yourTurn
                    ? "منتظر تو"
                    : "در حال حرکت"
                  : opponent?.finished
                    ? "تمام کرد"
                    : opponentReady
                      ? "متصل شد"
                      : isScanning
                        ? searchLine
                        : "جستجو…"}
              </p>
            </div>
          </div>
        </div>

        {gridHandOpen ? (
          <EmeraldButton
            className="relative z-10 w-full"
            onClick={() => {
              const playMode = tacticalMatch
                ? isRankedTactical
                  ? "tactical-ranked"
                  : "tactical"
                : rivalMatch
                  ? "category-rival"
                  : state?.match?.kind === "RANKED_DUEL"
                    ? "ranked"
                    : "friendly";
              router.replace(`/prototype/arena?mode=${playMode}&matchId=${matchId}`);
            }}
          >
            بازگشت به جدول
          </EmeraldButton>
        ) : null}

        {/* Invite code only for private friend invites — not during an open grid hand. */}
        {state?.match?.isPrivate && !gridHandOpen ? (
          <button
            type="button"
            onClick={() => void copyId()}
            className="waiting-ticket relative z-10 w-full text-start transition active:scale-[0.99]"
          >
            <div className="min-w-0">
              <div className="text-[9px] font-black text-coin">کد دعوت دوست</div>
              <div
                className="mt-0.5 font-display text-[22px] font-black tracking-[0.18em] text-text"
                dir="ltr"
              >
                {shareCode}
              </div>
              <div className="mt-0.5 text-[9px] font-bold text-secondary">
                خصوصی · فقط با همین کد وارد می‌شود
              </div>
            </div>
            <span className="shrink-0 rounded-lg border border-primary/40 bg-primary/15 px-2.5 py-1.5 text-[11px] font-black text-primary">
              {copied ? "کپی شد ✓" : "کپی کد"}
            </span>
          </button>
        ) : null}

        {isScanning ? (
          <div
            className={`waiting-bot-bar relative z-10 ${scanIntense ? "is-intense" : ""}`}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-black text-coin">{etaLabel}</div>
              <div className="mt-0.5 truncate text-[10px] font-bold text-secondary">
                {searchLine}
              </div>
              <div className="waiting-search-meter mt-1.5" aria-hidden>
                <span
                  className="waiting-search-meter-fill"
                  style={{
                    width: searching
                      ? "88%"
                      : typeof etaLocal === "number" &&
                          typeof state?.friendlyBotAfterSeconds === "number" &&
                          state.friendlyBotAfterSeconds > 0
                        ? `${Math.min(
                            92,
                            Math.max(
                              8,
                              ((state.friendlyBotAfterSeconds - etaLocal) /
                                state.friendlyBotAfterSeconds) *
                                100,
                            ),
                          )}%`
                        : "35%",
                  }}
                />
              </div>
            </div>
            {typeof etaLocal === "number" && etaLocal > 0 ? (
              <span className="num-fa shrink-0 text-base font-black text-coin" dir="ltr">
                {faNum(etaLocal)}ث
              </span>
            ) : searching ? (
              <span className="waiting-search-dots shrink-0 text-sm font-black text-coin">
                ···
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      {error ? (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-[11px] font-bold text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-auto space-y-2">
        {canFillBot ? (
          <section
            className={`rounded-2xl border px-3 py-3 ${
              tacticalMatch
                ? "border-primary/45 bg-gradient-to-b from-primary/18 to-primary/[0.04]"
                : "border-coin/40 bg-coin/10"
            }`}
            aria-label="جستجوی سریع حریف"
          >
            <div className="mb-2.5 text-center">
              <p
                className={`text-[13px] font-black ${
                  isRankedTactical
                    ? "text-rating"
                    : tacticalMatch
                      ? "text-primary"
                      : "text-coin"
                }`}
              >
                {isRankedTactical
                  ? "جستجوی سریع"
                  : tacticalMatch
                    ? "ادامه تاکتیک"
                    : "حریف آماده"}
              </p>
              <p className="mt-0.5 text-[10px] font-bold text-secondary">
                {isRankedTactical
                  ? "اگر حریف واقعی پیدا نشود، یک حریف تمرینی می‌آید"
                  : tacticalMatch
                    ? "حریف راند را جواب می‌دهد و نوبت انتخاب بعدی می‌آید"
                    : botPending
                      ? "اگر حوصله‌ات سر رفت، جستجو را سریع‌تر کن"
                      : "اگر حریف واقعی پیدا نشود، یک حریف تمرینی می‌نشیند"}
              </p>
            </div>
            <EmeraldButton
              onClick={() => void fillBot()}
              disabled={busy || searching}
              className="min-h-12 w-full disabled:opacity-60"
            >
              {searching || busy
                ? "در حال جستجوی حریف…"
                : botPending
                  ? "جستجوی سریع‌تر"
                  : isRankedTactical
                    ? "جستجوی سریع حریف"
                    : tacticalMatch
                      ? "حریف پیدا کن و ادامه بده"
                      : "شروع جستجو"}
            </EmeraldButton>
          </section>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-0.5">
          <Link href="/prototype/play" className="text-[12px] font-bold text-secondary">
            مرکز بازی
          </Link>
          <Link href="/prototype/home2" className="text-[12px] font-bold text-secondary">
            خانه
          </Link>
          <button
            type="button"
            onClick={() => void cancelDuel()}
            disabled={busy}
            className="text-[12px] font-bold text-danger/85 disabled:opacity-50"
          >
            لغو دوئل
          </button>
          {SHOW_SECOND_ACCOUNT ? (
            <button
              type="button"
              onClick={() => setShowJoin((v) => !v)}
              className="text-[12px] font-bold text-primary"
            >
              {showJoin ? "بستن دعوت" : "اکانت دوم"}
            </button>
          ) : null}
        </div>

        {showJoin ? (
          <div className="space-y-2 rounded-2xl border border-dashed border-border/45 bg-bg/25 px-3.5 py-3">
            <input
              value={joinId}
              onChange={(e) => setJoinId(e.target.value.trim().toUpperCase())}
              className="min-h-10 w-full rounded-xl border border-border/70 bg-bg px-3 font-display text-xs font-bold tracking-[0.18em] text-text outline-none focus:border-primary"
              dir="ltr"
              placeholder={shareCode || "ABC123"}
            />
            <EmeraldButton onClick={() => void acceptByCode()} disabled={busy} className="h-10 text-sm">
              پذیرش با اکانت فعلی
            </EmeraldButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}
