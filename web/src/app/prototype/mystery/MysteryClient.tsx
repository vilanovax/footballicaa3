"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { faNum } from "@/lib/fa-num";
import { InviteCodeTicket } from "@/components/prototype/InviteCodeTicket";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { CoinIcon, MoneyIcon, XpIcon } from "@/components/prototype/CurrencyIcon";
import type {
  ClientMysteryPuzzleView,
  MysteryRevealPayload,
} from "@/lib/mystery";

type SearchHit = {
  id: string;
  nameFa: string;
  nameEn: string | null;
  nationalityFa: string | null;
  positionFa: string | null;
};

type FinishPayload = {
  totalScore: number;
  solvedCount?: number;
  rewards?: { xp: number; coin: number; money: number } | null;
  opponentScore?: number | null;
  opponentName?: string | null;
  won?: boolean | null;
  draw?: boolean;
  duel?: boolean;
  ranked?: boolean;
};

export default function MysteryClient() {
  const router = useRouter();
  const { refresh: refreshLivePlayer } = useLivePlayer();
  const search = useSearchParams();
  const resumeId = search.get("matchId");
  const wantDuel = search.get("duel") === "1";
  const wantRanked = search.get("ranked") === "1";
  const wantPrivate = search.get("private") === "1";
  const wantDaily = search.get("daily") === "1";

  const [matchId, setMatchId] = useState<string | null>(resumeId);
  const [inviteCode, setInviteCode] = useState("");
  const [inviteHold, setInviteHold] = useState(false);
  const [duel, setDuel] = useState(wantDuel);
  const [ranked, setRanked] = useState(wantRanked);
  const [puzzle, setPuzzle] = useState<ClientMysteryPuzzleView | null>(null);
  const [totalScore, setTotalScore] = useState(0);
  // Bare /mystery visits wait for an explicit start — don't spawn matches on peek.
  const needsExplicitStart =
    !resumeId && !wantDuel && !wantRanked && !wantDaily;
  const [loading, setLoading] = useState(!needsExplicitStart);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<SearchHit | null>(null);
  const [reveal, setReveal] = useState<MysteryRevealPayload | null>(null);
  const [finished, setFinished] = useState<FinishPayload | null>(null);
  const [waitingOpp, setWaitingOpp] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const boot = useCallback(async () => {
    setLoading(true);
    setError("");
    setWaitingOpp(false);
    setFinished(null);
    setReveal(null);
    setPuzzle(null);
    setMessage("");
    setQuery("");
    setHits([]);
    setSearched(false);
    setSelected(null);
    setInviteHold(false);
    setTotalScore(0);
    try {
      if (resumeId) {
        const res = await fetch(`/api/mystery/state?matchId=${encodeURIComponent(resumeId)}`);
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          matchId?: string;
          puzzle?: ClientMysteryPuzzleView | null;
          totalScore?: number;
          finished?: boolean;
          duel?: boolean;
          waitingForOpponent?: boolean;
          opponentScore?: number | null;
          opponentName?: string | null;
          won?: boolean | null;
          draw?: boolean;
          kind?: string;
          isPrivate?: boolean;
          inviteCode?: string | null;
        };
        if (res.status === 401) {
          router.push(
            `/prototype/login?next=${encodeURIComponent(`/prototype/mystery?matchId=${resumeId}`)}`,
          );
          return;
        }
        if (!res.ok || !data.ok) throw new Error(data.error || "بارگذاری ناموفق");
        setMatchId(data.matchId ?? resumeId);
        setDuel(Boolean(data.duel));
        setRanked(data.kind === "RANKED_DUEL");
        setPuzzle(data.puzzle ?? null);
        setTotalScore(data.totalScore ?? 0);
        if (data.isPrivate && data.inviteCode) {
          setInviteCode(data.inviteCode);
          const untouched =
            (data.puzzle?.index ?? 0) === 0 &&
            (data.totalScore ?? 0) === 0 &&
            (data.puzzle?.cluesRevealed ?? 1) <= 1 &&
            (data.puzzle?.wrongGuesses ?? 0) === 0;
          if (untouched) setInviteHold(true);
        }
        if (data.waitingForOpponent) {
          router.replace(`/prototype/waiting?matchId=${data.matchId ?? resumeId}`);
          return;
        }
        if (data.finished) {
          void refreshLivePlayer();
          setFinished({
            totalScore: data.totalScore ?? 0,
            opponentScore: data.opponentScore ?? null,
            opponentName: data.opponentName ?? null,
            won: data.won ?? null,
            draw: Boolean(data.draw),
            duel: Boolean(data.duel),
            ranked: data.kind === "RANKED_DUEL",
          });
        }
      } else if (wantDaily) {
        const res = await fetch("/api/daily/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          matchId?: string;
          playPath?: string | null;
          rotation?: { mode?: string };
        };
        if (res.status === 401) {
          router.push("/prototype/login?next=/prototype/mystery?daily=1");
          return;
        }
        if (!res.ok || !data.ok || !data.matchId) {
          throw new Error(data.error || "چالش امروز در دسترس نیست");
        }
        if (data.rotation?.mode !== "mystery" && !data.playPath?.includes("mystery")) {
          router.replace(`/prototype/arena?mode=daily&matchId=${data.matchId}`);
          return;
        }
        setMatchId(data.matchId);
        router.replace(`/prototype/mystery?matchId=${data.matchId}&daily=1`);
        const stateRes = await fetch(
          `/api/mystery/state?matchId=${encodeURIComponent(data.matchId)}`,
        );
        const stateData = (await stateRes.json()) as {
          ok?: boolean;
          error?: string;
          puzzle?: ClientMysteryPuzzleView | null;
          totalScore?: number;
          finished?: boolean;
        };
        if (!stateRes.ok || !stateData.ok) {
          throw new Error(stateData.error || "بارگذاری معما ناموفق");
        }
        setPuzzle(stateData.puzzle ?? null);
        setTotalScore(stateData.totalScore ?? 0);
        if (stateData.finished) {
          setFinished({
            totalScore: stateData.totalScore ?? 0,
            duel: false,
          });
        }
      } else if (wantDuel || wantRanked) {
        const kind = wantRanked ? "RANKED_DUEL" : "FRIENDLY_DUEL";
        const loginNext = wantRanked
          ? "/prototype/mystery?ranked=1"
          : "/prototype/mystery?duel=1";
        let createdMatchId: string | null = null;

        // Open queue: try join WAITING mystery before hosting a new seat.
        if (wantRanked || !wantPrivate) {
          const joinRes = await fetch("/api/duel/join", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind, rule: "mystery" }),
          });
          const joined = (await joinRes.json()) as {
            ok?: boolean;
            error?: string;
            matchId?: string;
          };
          if (joinRes.status === 401) {
            router.push(`/prototype/login?next=${encodeURIComponent(loginNext)}`);
            return;
          }
          if (joinRes.ok && joined.ok && joined.matchId) {
            createdMatchId = joined.matchId;
          }
        }

        if (!createdMatchId) {
          const res = await fetch("/api/duel/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind,
              rule: "mystery",
              private: wantRanked ? false : wantPrivate,
            }),
          });
          const data = (await res.json()) as {
            ok?: boolean;
            error?: string;
            matchId?: string;
            inviteCode?: string | null;
            isPrivate?: boolean;
          };
          if (res.status === 401) {
            router.push(`/prototype/login?next=${encodeURIComponent(loginNext)}`);
            return;
          }
          if (!res.ok || !data.ok || !data.matchId) {
            throw new Error(data.error || "شروع دوئل ناموفق");
          }
          createdMatchId = data.matchId;
          if (wantPrivate && data.inviteCode) {
            setInviteCode(data.inviteCode);
            setInviteHold(true);
          }
        }

        setDuel(true);
        setRanked(wantRanked);
        setMatchId(createdMatchId);
        router.replace(
          `/prototype/mystery?matchId=${createdMatchId}${wantRanked ? "&ranked=1" : ""}${
            wantPrivate ? "&private=1" : ""
          }`,
        );
        const stateRes = await fetch(
          `/api/mystery/state?matchId=${encodeURIComponent(createdMatchId)}`,
        );
        const stateData = (await stateRes.json()) as {
          ok?: boolean;
          error?: string;
          puzzle?: ClientMysteryPuzzleView | null;
          totalScore?: number;
          waitingForOpponent?: boolean;
          isPrivate?: boolean;
          inviteCode?: string | null;
        };
        if (!stateRes.ok || !stateData.ok) {
          throw new Error(stateData.error || "بارگذاری معما ناموفق");
        }
        if (stateData.waitingForOpponent) {
          router.replace(`/prototype/waiting?matchId=${createdMatchId}`);
          return;
        }
        if (stateData.isPrivate && stateData.inviteCode) {
          setInviteCode(stateData.inviteCode);
          if (wantPrivate) setInviteHold(true);
        }
        setPuzzle(stateData.puzzle ?? null);
        setTotalScore(stateData.totalScore ?? 0);
      } else {
        const res = await fetch("/api/mystery/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          matchId?: string;
          puzzle?: ClientMysteryPuzzleView;
        };
        if (res.status === 401) {
          router.push("/prototype/login?next=/prototype/mystery");
          return;
        }
        if (!res.ok || !data.ok || !data.matchId || !data.puzzle) {
          throw new Error(data.error || "شروع ناموفق");
        }
        setDuel(false);
        setMatchId(data.matchId);
        setPuzzle(data.puzzle);
        router.replace(`/prototype/mystery?matchId=${data.matchId}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setLoading(false);
    }
  }, [resumeId, router, wantDuel, wantRanked, wantPrivate, wantDaily]);

  useEffect(() => {
    if (needsExplicitStart) return;
    void boot();
  }, [boot, needsExplicitStart]);

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (query.trim().length < 2) {
      setHits([]);
      setSearched(false);
      return;
    }
    searchTimer.current = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(
            `/api/mystery/search?q=${encodeURIComponent(query.trim())}`,
          );
          const data = (await res.json()) as {
            ok?: boolean;
            results?: SearchHit[];
          };
          if (res.ok && data.ok) {
            setHits(data.results ?? []);
            setSearched(true);
          }
        } catch {
          /* ignore */
        }
      })();
    }, 220);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query]);

  async function nextClue() {
    if (!matchId || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/mystery/clue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        puzzle?: ClientMysteryPuzzleView;
      };
      if (!res.ok || !data.ok || !data.puzzle) throw new Error(data.error || "خطا");
      setPuzzle(data.puzzle);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function submitGuess() {
    if (!matchId || !selected || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/mystery/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, footballerId: selected.id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        correct?: boolean;
        reveal?: MysteryRevealPayload | null;
        puzzle?: ClientMysteryPuzzleView | null;
        totalScore?: number;
        puzzleDone?: boolean;
        message?: string;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "خطا");
      if (typeof data.totalScore === "number") setTotalScore(data.totalScore);
      setSelected(null);
      setQuery("");
      setHits([]);
      if (data.correct && data.reveal) {
        setReveal(data.reveal);
        setPuzzle((p) => (p ? { ...p, status: "SOLVED" } : p));
      } else if (data.puzzleDone && data.reveal) {
        setReveal(data.reveal);
        setPuzzle((p) => (p ? { ...p, status: "FAILED" } : p));
      } else if (data.puzzle) {
        setPuzzle(data.puzzle);
        setMessage(data.message || "پاسخ اشتباه");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function giveUp() {
    if (!matchId || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/mystery/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reveal?: MysteryRevealPayload;
        totalScore?: number;
      };
      if (!res.ok || !data.ok || !data.reveal) throw new Error(data.error || "خطا");
      setReveal(data.reveal);
      if (typeof data.totalScore === "number") setTotalScore(data.totalScore);
      setPuzzle((p) => (p ? { ...p, status: "FAILED" } : p));
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function goNext() {
    if (!matchId || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/mystery/advance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        matchDone?: boolean;
        waitingForOpponent?: boolean;
        puzzle?: ClientMysteryPuzzleView;
        totalScore?: number;
        solvedCount?: number;
        rewards?: { xp: number; coin: number; money: number } | null;
        opponentScore?: number | null;
        opponentName?: string | null;
        won?: boolean | null;
        draw?: boolean;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "خطا");
      setReveal(null);
      if (typeof data.totalScore === "number") setTotalScore(data.totalScore);
      if (data.waitingForOpponent && matchId) {
        setWaitingOpp(true);
        router.replace(`/prototype/waiting?matchId=${matchId}`);
        return;
      }
      if (data.matchDone) {
        void refreshLivePlayer();
        setFinished({
          totalScore: data.totalScore ?? totalScore,
          solvedCount: data.solvedCount,
          rewards: data.rewards,
          opponentScore: data.opponentScore ?? null,
          opponentName: data.opponentName ?? null,
          won: data.won ?? null,
          draw: Boolean(data.draw),
          duel,
          ranked,
        });
        setPuzzle(null);
      } else if (data.puzzle) {
        setPuzzle(data.puzzle);
        setMessage("");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  if (needsExplicitStart && !matchId && !loading) {
    return (
      <div className="space-y-4 pb-6">
        <p className="text-[11px] font-bold text-primary">من کی‌ام؟</p>
        <h1 className="text-2xl font-black text-text">فوتبالیست ناشناس</h1>
        <p className="text-[12px] font-bold leading-relaxed text-secondary">
          با سرنخ‌های تدریجی هویت بازیکن را حدس بزن. بازی فقط وقتی شروع می‌شود که سوت بزنی —
          صرف باز کردن این صفحه معما نمی‌سازد.
        </p>
        {error ? (
          <p role="alert" className="text-sm font-bold text-danger">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={() => void boot()}
          className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center disabled:opacity-60"
        >
          {busy || loading ? "در حال شروع…" : "سوت شروع · معمای سولو"}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/prototype/mystery?duel=1"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border/55 text-[12px] font-black text-text"
          >
            دوئل دوستانه
          </Link>
          <Link
            href="/prototype/mystery?ranked=1"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border/55 text-[12px] font-black text-text"
          >
            رتبه‌ای
          </Link>
        </div>
        <Link href="/prototype/solo" className="block text-center text-[11px] font-bold text-secondary">
          بازگشت به سولو
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-3 py-8 text-center">
        <p className="text-sm font-black text-secondary">در حال آماده‌سازی معما…</p>
      </div>
    );
  }

  if (inviteHold && inviteCode) {
    return (
      <div className="space-y-4 pb-6">
        <p className="text-[11px] font-black text-coin">دعوت دوست</p>
        <h1 className="text-2xl font-black text-text">کد را برای دوستت بفرست</h1>
        <p className="text-[12px] font-bold leading-relaxed text-secondary">
          دوستت با همین کد وارد می‌شود. بعد از کپی، بازی را شروع کن.
        </p>
        <InviteCodeTicket code={inviteCode} />
        <button
          type="button"
          onClick={() => setInviteHold(false)}
          className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center"
        >
          شروع بازی
        </button>
      </div>
    );
  }

  if (waitingOpp) {
    return (
      <div className="space-y-3 py-8 text-center">
        <p className="text-sm font-black text-secondary">در انتظار حریف…</p>
      </div>
    );
  }

  if (finished) {
    const duelTitle = finished.draw
      ? "تساوی"
      : finished.won === true
        ? "برد!"
        : finished.won === false
          ? "باخت"
          : "پایان دوئل";
    const modeLabel = finished.duel
      ? finished.ranked
        ? "من کی‌ام؟ · رتبه‌ای"
        : "من کی‌ام؟ · دوئل"
      : wantDaily || search.get("daily") === "1"
        ? "من کی‌ام؟ · چالش امروز"
        : "من کی‌ام؟";
    const dailyRun = wantDaily || search.get("daily") === "1";
    const replayHref = finished.duel
      ? finished.ranked
        ? "/prototype/mystery?ranked=1"
        : "/prototype/mystery?duel=1"
      : dailyRun
        ? "/prototype/mystery"
        : "/prototype/mystery";
    return (
      <div className="space-y-4 pb-6">
        <p className="text-[11px] font-bold text-primary">{modeLabel}</p>
        <h1 className="text-2xl font-black text-text">
          {finished.duel ? duelTitle : "پایان مسابقه"}
        </h1>
        {finished.duel && finished.opponentName ? (
          <p className="text-sm font-bold text-secondary">
            مقابل {finished.opponentName}
          </p>
        ) : null}
        <div
          className={`rounded-2xl border p-4 text-center ${
            finished.duel && finished.won === true
              ? "border-emerald-500/50 bg-emerald-500/10"
              : finished.duel && finished.won === false
                ? "border-rose-500/45 bg-rose-500/10"
                : finished.duel && finished.draw
                  ? "border-coin/45 bg-coin/10"
                  : "border-primary/40 bg-primary/10"
          }`}
        >
          <p className="text-[11px] font-bold text-secondary">امتیاز تو</p>
          <p className="text-4xl font-black text-primary">{faNum(finished.totalScore)}</p>
          {typeof finished.opponentScore === "number" ? (
            <p className="mt-2 text-xs font-bold text-secondary">
              {finished.opponentName ? `${finished.opponentName}: ` : "حریف: "}
              {faNum(finished.opponentScore)}
            </p>
          ) : null}
          {typeof finished.solvedCount === "number" ? (
            <p className="mt-1 text-xs font-bold text-secondary">
              حل‌شده: {faNum(finished.solvedCount)} معما
            </p>
          ) : null}
        </div>
        {finished.rewards ? (
          <div className="grid grid-cols-3 gap-2 text-center text-xs font-black">
            <div
              className="flex items-center justify-center gap-1 rounded-xl border border-border/50 bg-bg/40 py-2"
              aria-label={`تجربه ${faNum(finished.rewards.xp)}`}
            >
              <XpIcon />
              {faNum(finished.rewards.xp)}
            </div>
            <div
              className="flex items-center justify-center gap-1 rounded-xl border border-border/50 bg-bg/40 py-2"
              aria-label={`سکه ${faNum(finished.rewards.coin)}`}
            >
              <CoinIcon />
              {faNum(finished.rewards.coin)}
            </div>
            <div
              className="flex items-center justify-center gap-1 rounded-xl border border-border/50 bg-bg/40 py-2 text-money"
              aria-label={`پول ${faNum(finished.rewards.money)}`}
            >
              <MoneyIcon />
              {faNum(finished.rewards.money)}
            </div>
          </div>
        ) : null}
        <Link
          href={replayHref}
          className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center"
          onClick={() => {
            setFinished(null);
            setMatchId(null);
          }}
        >
          {wantDaily || search.get("daily") === "1"
            ? "تمرین آزاد · تلاش رسمی نیست"
            : "بازی دوباره"}
        </Link>
        <Link
          href={finished.duel ? "/prototype/play" : "/prototype/solo"}
          className="block text-center text-[11px] font-bold text-secondary"
        >
          {finished.duel ? "بازگشت به پلی" : "بازگشت به سولو"}
        </Link>
      </div>
    );
  }

  if (reveal) {
    return (
      <div className="space-y-4 pb-6">
        <p className="text-[11px] font-bold text-primary">
          {reveal.solved ? "درست حدس زدی!" : "پاسخ معما"}
        </p>
        <h1 className="text-3xl font-black text-text">{reveal.nameFa}</h1>
        {reveal.nameEn ? (
          <p className="text-sm font-bold text-secondary">{reveal.nameEn}</p>
        ) : null}
        <p className="text-xs font-bold text-secondary">
          {[reveal.nationalityFa, reveal.positionFa].filter(Boolean).join(" · ") || "—"}
        </p>
        {reveal.blurbFa ? (
          <p className="rounded-xl border border-border/40 bg-bg/35 px-3 py-2 text-xs font-bold leading-relaxed text-text">
            {reveal.blurbFa}
          </p>
        ) : null}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-coin/40 bg-coin/10 py-3">
            <p className="text-[10px] font-bold text-secondary">امتیاز</p>
            <p className="text-xl font-black text-coin">{faNum(reveal.score)}</p>
          </div>
          <div className="rounded-xl border border-border/50 bg-bg/40 py-3">
            <p className="text-[10px] font-bold text-secondary">سرنخ</p>
            <p className="text-xl font-black text-text">
              {faNum(reveal.cluesUsed)}/۵
            </p>
          </div>
          <div className="rounded-xl border border-border/50 bg-bg/40 py-3">
            <p className="text-[10px] font-bold text-secondary">اشتباه</p>
            <p className="text-xl font-black text-danger">{faNum(reveal.wrongGuesses)}</p>
          </div>
        </div>
        <p className="text-center text-xs font-bold text-secondary">
          پیشرفت مسابقه · مجموع {faNum(totalScore)}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void goNext()}
          className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center disabled:opacity-60"
        >
          {busy ? "…" : "فوتبالیست بعدی"}
        </button>
      </div>
    );
  }

  if (!puzzle) {
    return (
      <div className="space-y-3 py-6 text-center">
        {error ? <p className="text-sm font-bold text-danger">{error}</p> : null}
        <button
          type="button"
          onClick={() => void boot()}
          className="game-btn-emerald inline-flex min-h-11 px-6 items-center justify-center"
        >
          تلاش دوباره
        </button>
        <Link href="/prototype/solo" className="block text-[11px] font-bold text-secondary">
          بازگشت
        </Link>
      </div>
    );
  }

  const canRequestClue =
    puzzle.status === "ACTIVE" && puzzle.cluesRevealed < puzzle.clueCount;
  const lockedLeft = puzzle.locked.length;
  const nextLocked = puzzle.locked[0] ?? null;
  const latestClue =
    puzzle.clues.length > 0 ? puzzle.clues[puzzle.clues.length - 1]! : null;
  const olderClues = puzzle.clues.slice(0, -1);

  return (
    <div className="mystery-stage space-y-3 pb-8">
      <header className="mystery-head">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-black text-primary">من کی‌ام؟</p>
          <h1 className="text-xl font-black leading-tight text-text">فوتبالیست ناشناس</h1>
          <p className="mt-0.5 text-[11px] font-bold text-secondary">
            {puzzle.categoryTitleFa} · معمای {faNum(puzzle.index + 1)} از{" "}
            {faNum(puzzle.total)}
          </p>
        </div>
        <div className="mystery-score-pill" aria-label={`مجموع مسابقه ${faNum(totalScore)}`}>
          <span className="mystery-score-label">مجموع</span>
          <span className="mystery-score-value">{faNum(totalScore)}</span>
        </div>
      </header>

      {inviteCode ? (
        <InviteCodeTicket compact code={inviteCode} />
      ) : null}

      <p className="mystery-tip">هرچه زودتر بشناسی، امتیاز بیشتر</p>

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}
      {message ? <p className="text-xs font-bold text-danger">{message}</p> : null}

      <section className="mystery-clues" aria-label="سرنخ‌ها">
        {latestClue ? (
          <article className="mystery-clue is-live">
            <div className="mystery-clue-meta">
              <span>
                سرنخ {faNum(latestClue.order)} · {latestClue.typeLabelFa}
              </span>
              <span className="mystery-clue-base">{faNum(latestClue.baseScore)} پایه</span>
            </div>
            <p className="mystery-clue-text">{latestClue.textFa}</p>
          </article>
        ) : null}

        {olderClues.length > 0 ? (
          <ul className="mystery-clue-stack">
            {olderClues.map((c) => (
              <li key={c.order} className="mystery-clue is-past">
                <div className="mystery-clue-meta">
                  <span>
                    {faNum(c.order)}. {c.typeLabelFa}
                  </span>
                </div>
                <p className="mystery-clue-text">{c.textFa}</p>
              </li>
            ))}
          </ul>
        ) : null}

        {lockedLeft > 0 ? (
          <p className="mystery-locked-strip">
            <span dir="ltr" className="num-fa font-black tabular-nums">
              {faNum(lockedLeft)}
            </span>
            <span>سرنخ مانده</span>
            {nextLocked ? (
              <>
                <span className="mystery-locked-dot" aria-hidden>
                  ·
                </span>
                <span>بعدی {faNum(nextLocked.baseScore)}</span>
              </>
            ) : null}
          </p>
        ) : (
          <p className="mystery-locked-strip is-done">همه سرنخ‌ها باز شد</p>
        )}
      </section>

      <section className="mystery-guess" aria-label="حدس نام">
        <div className="mystery-guess-head">
          <label htmlFor="mystery-guess-input" className="mystery-guess-label">
            نام فوتبالیست
          </label>
          <span className="mystery-earn" aria-label={`قابل دریافت ${faNum(puzzle.potentialScore)}`}>
            قابل دریافت
            <strong>{faNum(puzzle.potentialScore)}</strong>
          </span>
        </div>
        <input
          id="mystery-guess-input"
          value={selected ? selected.nameFa : query}
          onChange={(e) => {
            setSelected(null);
            setQuery(e.target.value);
          }}
          placeholder="حداقل ۲ حرف از نام…"
          className="mystery-input"
          disabled={busy || puzzle.status !== "ACTIVE"}
        />
        {!selected && searched && query.trim().length >= 2 && hits.length === 0 ? (
          <p className="mystery-penalty">نامی با این عبارت پیدا نشد.</p>
        ) : null}
        {!selected && hits.length > 0 ? (
          <ul className="mystery-hits">
            {hits.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className="mystery-hit"
                  onClick={() => {
                    setSelected(h);
                    setQuery(h.nameFa);
                    setHits([]);
                  }}
                >
                  <span className="mystery-hit-name">{h.nameFa}</span>
                  <span className="mystery-hit-meta">
                    {[h.nameEn, h.nationalityFa].filter(Boolean).join(" · ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mystery-penalty">
          اشتباه: −{faNum(puzzle.wrongPenalty)} و سرنخ بعدی
          {puzzle.wrongGuesses > 0 ? (
            <>
              {" "}
              · {faNum(puzzle.wrongGuesses)} اشتباه
            </>
          ) : null}
        </p>
      </section>

      <div className="mystery-actions">
        <button
          type="button"
          disabled={busy || !selected || puzzle.status !== "ACTIVE"}
          onClick={() => void submitGuess()}
          className="game-btn-emerald mystery-cta-primary disabled:opacity-50"
        >
          ثبت پاسخ
        </button>
        <button
          type="button"
          disabled={busy || !canRequestClue}
          onClick={() => void nextClue()}
          className="mystery-cta-secondary disabled:opacity-50"
        >
          سرنخ بعدی · −۲۰
        </button>
        <button
          type="button"
          disabled={busy || puzzle.status !== "ACTIVE"}
          onClick={() => void giveUp()}
          className="mystery-cta-quiet disabled:opacity-50"
        >
          نمایش پاسخ · ۰ امتیاز
        </button>
      </div>
    </div>
  );
}
