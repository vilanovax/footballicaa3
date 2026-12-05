"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DarkButton, EmeraldButton } from "@/components/prototype/ui";

type PlayerRow = {
  seat: number;
  isBot: boolean;
  finished: boolean;
  isYou: boolean;
  displayName: string;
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
  };
  finished?: boolean;
  waitingForOpponent?: boolean;
  canPlay?: boolean;
  score?: number;
  botEtaSeconds?: number | null;
  friendlyBotAfterSeconds?: number;
  players?: PlayerRow[];
};

function hoursLeftLabel(deadlineAt: string | null | undefined) {
  if (!deadlineAt) return "۲۴س";
  const ms = new Date(deadlineAt).getTime() - Date.now();
  if (ms <= 0) return "منقضی";
  const hours = ms / 3_600_000;
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}د`;
  if (hours < 24) {
    const h = Math.floor(hours);
    const m = Math.floor((hours - h) * 60);
    return `${h.toLocaleString("fa-IR")}:${String(m).padStart(2, "0")}`;
  }
  const d = Math.floor(hours / 24);
  const h = Math.floor(hours % 24);
  return h > 0
    ? `${d.toLocaleString("fa-IR")}ر ${h.toLocaleString("fa-IR")}س`
    : `${d.toLocaleString("fa-IR")}ر`;
}

export function WaitingClient() {
  const router = useRouter();
  const params = useSearchParams();
  const matchId = params.get("matchId");

  const [state, setState] = useState<PlayState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [joinId, setJoinId] = useState("");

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

    if (data.match?.status === "COMPLETED") {
      router.replace(
        `/prototype/result?mode=${data.match.kind === "RANKED_DUEL" ? "ranked" : "friendly"}&matchId=${matchId}&score=${data.score ?? 0}`,
      );
      return;
    }
    if (data.canPlay) {
      const mode = data.match?.kind === "RANKED_DUEL" ? "ranked" : "friendly";
      router.replace(`/prototype/arena?mode=${mode}&matchId=${matchId}`);
    }
  }, [matchId, router]);

  useEffect(() => {
    if (!matchId) return;
    const boot = window.setTimeout(() => {
      void load();
    }, 0);
    const id = window.setInterval(() => void load(), 8000);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(id);
    };
  }, [load, matchId]);

  const isFriendly = state?.match?.kind === "FRIENDLY_DUEL";
  const canFillBot =
    isFriendly &&
    Boolean(state?.waitingForOpponent) &&
    state?.match?.status === "WAITING";
  const botEta = state?.botEtaSeconds;
  const botPending =
    canFillBot && typeof botEta === "number" && botEta > 0;

  const me = state?.players?.find((p) => p.isYou);
  const opponent = state?.players?.find((p) => !p.isYou);

  const modeLabel = useMemo(() => {
    if (state?.match?.kind === "RANKED_DUEL") return "رنکد";
    return "دوستانه";
  }, [state?.match?.kind]);

  async function copyId() {
    if (!matchId) return;
    try {
      await navigator.clipboard.writeText(matchId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("کپی شناسه نشد");
    }
  }

  async function acceptByCode() {
    const id = (joinId || matchId || "").trim();
    if (!id) {
      setError("کد دوئل را وارد کن");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/duel/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        matchId?: string;
        kind?: string;
      };
      if (res.status === 401) {
        router.push("/prototype/login");
        return;
      }
      if (!res.ok || !data.ok || !data.matchId) {
        setError(data.error || "پذیرش ناموفق");
        return;
      }
      const mode = data.kind === "RANKED_DUEL" ? "ranked" : "friendly";
      router.push(`/prototype/arena?mode=${mode}&matchId=${data.matchId}`);
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  async function fillBot() {
    if (!matchId || busy) return;
    setBusy(true);
    setError("");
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
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "پر کردن با بات ناموفق");
        return;
      }
      router.push(
        `/prototype/result?mode=friendly&matchId=${matchId}&score=${data.hostScore ?? state?.score ?? 0}`,
      );
    } catch {
      setError("خطای شبکه");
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
      <div className="space-y-3.5 pb-2">
        <section className="hero-matchday-card relative overflow-hidden p-4 text-center">
          <h1 className="text-xl font-black text-text">پیوستن به دوئل</h1>
          <p className="mt-1.5 text-xs font-bold text-secondary">
            بعد از اتمام تلاش نفر اول، کد دعوت را وارد کن
          </p>
        </section>
        <label className="game-card block space-y-2 p-3">
          <span className="text-xs font-bold text-secondary">کد دوئل</span>
          <input
            value={joinId}
            onChange={(e) => setJoinId(e.target.value.trim())}
            className="min-h-11 w-full rounded-xl border border-border bg-bg px-3 text-sm font-bold text-text outline-none focus:border-primary"
            dir="ltr"
            placeholder="matchId"
          />
        </label>
        {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}
        <EmeraldButton onClick={() => void acceptByCode()} disabled={busy} className="min-h-12">
          {busy ? "…" : "پذیرش و شروع تلاش"}
        </EmeraldButton>
        <DarkButton href="/prototype/play" className="h-10 text-sm">
          مرکز بازی
        </DarkButton>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 pb-2">
      <section
        className="hero-matchday-card relative overflow-hidden p-4 text-center"
        aria-labelledby="waiting-title"
      >
        <div className="pointer-events-none absolute -left-10 -top-8 h-32 w-32 rounded-full bg-rating/18 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-10 -right-6 h-24 w-24 rounded-full bg-primary/12 blur-3xl" />

        <div className="relative z-10">
          <div
            className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-rating/45 bg-rating/15 text-2xl font-black text-rating shadow-[0_0_20px_rgba(145,183,237,0.22)]"
            aria-hidden
          >
            …
          </div>
          <p className="text-xs font-bold text-rating">دوئل {modeLabel}</p>
          <h1 id="waiting-title" className="mt-1 text-xl font-black text-text">
            {state?.waitingForOpponent ? "در انتظار نفر دوم" : "وضعیت دوئل"}
          </h1>
          <p className="mx-auto mt-1.5 max-w-[20rem] text-xs font-bold leading-relaxed text-secondary">
            حریف تا ۲۴ ساعت فرصت دارد. نتیجه تا نهایی‌شدن مخفی می‌ماند.
          </p>

          <div className="mt-3 rounded-xl border border-border/55 bg-bg/55 px-3 py-2.5">
            <div className="text-[11px] font-bold text-secondary">مهلت باقی‌مانده</div>
            <div className="mt-0.5 text-lg font-black tabular-nums text-primary">
              {hoursLeftLabel(state?.match?.deadlineAt)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void copyId()}
            className="mt-2 w-full rounded-lg border border-border/50 bg-bg/40 px-2 py-1.5 text-[10px] font-bold text-secondary"
          >
            {copied ? "کپی شد ✓" : `شناسه · ${matchId.slice(0, 10)}… · لمس برای کپی`}
          </button>
        </div>
      </section>

      <section className="game-card space-y-2 p-3" aria-label="وضعیت طرفین">
        <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2.5">
          <div>
            <div className="text-[11px] font-bold text-secondary">تو</div>
            <div className="text-sm font-black text-text">
              {me?.finished ? "تلاش کامل شد" : "در حال بازی"}
            </div>
          </div>
          <span className="rounded-lg bg-bg/70 px-2 py-1 text-xs font-black text-secondary">
            امتیاز مخفی
          </span>
        </div>
        <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-border/60 bg-bg/45 px-3 py-2.5">
          <div>
            <div className="text-[11px] font-bold text-secondary">حریف</div>
            <div className="text-sm font-black text-text">
              {opponent?.displayName ?? "هنوز شروع نکرده"}
            </div>
          </div>
          <span className="rounded-lg bg-elevated px-2 py-1 text-xs font-black text-fan">
            {opponent?.finished ? "تمام" : "منتظر"}
          </span>
        </div>
      </section>

      {error ? (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-[11px] font-bold text-danger">
          {error}
        </p>
      ) : (
        <p className="rounded-xl border border-dashed border-border/50 bg-bg/35 px-3 py-2 text-[11px] font-bold text-secondary">
          انقضا بدون تغییر Rating · پاداش بعد از نهایی‌شدن · هر ۸ث تازه می‌شود
        </p>
      )}

      {botPending ? (
        <p className="rounded-xl border border-coin/35 bg-coin/10 px-3 py-2 text-center text-xs font-black text-coin">
          اگر حریف پیدا نشود · بات تا{" "}
          <span className="tabular-nums" dir="ltr">
            {botEta}
          </span>
          ثانیهٔ دیگر
        </p>
      ) : null}

      {canFillBot ? (
        <EmeraldButton
          onClick={() => void fillBot()}
          disabled={busy}
          className="min-h-12 disabled:opacity-60"
        >
          {busy
            ? "…"
            : botPending
              ? "زودتر با بات ادامه بده"
              : "حریف پیدا نشد · ادامه با بات"}
        </EmeraldButton>
      ) : null}

      <EmeraldButton href="/prototype/home2" className="min-h-12">
        برگرد خانه
      </EmeraldButton>
      <DarkButton href="/prototype/play" className="h-10 text-sm">
        مرکز بازی
      </DarkButton>
      <button
        type="button"
        onClick={() => void cancelDuel()}
        disabled={busy}
        className="block w-full text-center text-[11px] font-bold text-danger/80 underline-offset-2 hover:underline disabled:opacity-50"
      >
        لغو دوئل
      </button>

      <div className="rounded-xl border border-border/45 bg-bg/30 p-3">
        <p className="mb-2 text-[11px] font-black text-secondary">اکانت دوم · پذیرش همین دعوت</p>
        <input
          value={joinId}
          onChange={(e) => setJoinId(e.target.value.trim())}
          className="mb-2 min-h-10 w-full rounded-xl border border-border bg-bg px-3 text-xs font-bold text-text outline-none focus:border-primary"
          dir="ltr"
          placeholder={matchId}
        />
        <EmeraldButton onClick={() => void acceptByCode()} disabled={busy} className="h-10 text-sm">
          پذیرش با اکانت فعلی
        </EmeraldButton>
      </div>
    </div>
  );
}
