"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
    isPrivate?: boolean;
    inviteCode?: string | null;
    ruleVersion?: string;
  };
  finished?: boolean;
  waitingForOpponent?: boolean;
  canPlay?: boolean;
  score?: number;
  botEtaSeconds?: number | null;
  friendlyBotAfterSeconds?: number;
  players?: PlayerRow[];
};

function hoursLeftParts(deadlineAt: string | null | undefined) {
  if (!deadlineAt) return { label: "۲۴:۰۰", urgent: false, expired: false };
  const ms = new Date(deadlineAt).getTime() - Date.now();
  if (ms <= 0) return { label: "۰۰:۰۰", urgent: true, expired: true };
  const totalMin = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  const urgent = ms < 6 * 3_600_000;
  if (hours >= 24) {
    const d = Math.floor(hours / 24);
    const h = hours % 24;
    return {
      label: h > 0 ? `${d}ر ${h}س` : `${d}ر`,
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

function RadarIcon() {
  return (
    <div className="waiting-radar relative mx-auto h-20 w-20" aria-hidden>
      <span className="waiting-radar-ring absolute inset-0 rounded-full border border-rating/30" />
      <span className="waiting-radar-ring waiting-radar-ring-2 absolute inset-2 rounded-full border border-rating/25" />
      <span className="waiting-radar-core absolute inset-5 flex items-center justify-center rounded-full border-2 border-rating/55 bg-rating/20 text-rating shadow-[0_0_24px_rgba(145,183,237,0.35)]">
        <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4l1.4-1.4M17 7l1.4-1.4" />
        </svg>
      </span>
    </div>
  );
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
  const [showJoin, setShowJoin] = useState(false);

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

    const tactical = data.match?.ruleVersion?.startsWith("tactical");
    const playMode = tactical
      ? "tactical"
      : data.match?.kind === "RANKED_DUEL"
        ? "ranked"
        : "friendly";
    if (data.match?.status === "COMPLETED") {
      router.replace(
        `/prototype/result?mode=${playMode}&matchId=${matchId}&score=${data.score ?? 0}&total=${tactical ? 30 : 10}`,
      );
      return;
    }
    if (data.canPlay) {
      router.replace(`/prototype/arena?mode=${playMode}&matchId=${matchId}`);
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

  const tacticalMatch = state?.match?.ruleVersion?.startsWith("tactical") ?? false;
  const isFriendly = state?.match?.kind === "FRIENDLY_DUEL";
  const canFillBot =
    isFriendly &&
    Boolean(state?.waitingForOpponent) &&
    state?.match?.status === "WAITING";
  const botEta = state?.botEtaSeconds;
  const botPending = canFillBot && typeof botEta === "number" && botEta > 0;

  const me = state?.players?.find((p) => p.isYou);
  const opponent = state?.players?.find((p) => !p.isYou);
  const clock = useMemo(
    () => hoursLeftParts(state?.match?.deadlineAt),
    [state?.match?.deadlineAt],
  );

  const modeLabel = tacticalMatch
    ? "تاکتیک"
    : state?.match?.kind === "RANKED_DUEL"
      ? "رنکد"
      : "دوستانه";
  const modeTone =
    state?.match?.kind === "RANKED_DUEL"
      ? "border-rating/45 bg-rating/15 text-rating"
      : "border-coin/45 bg-coin/15 text-coin";

  const shareCode = state?.match?.inviteCode || matchId || "";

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
      const mode = data.ruleVersion?.startsWith("tactical")
        ? "tactical"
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
        status?: string;
        ruleVersion?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "پر کردن با بات ناموفق");
        return;
      }
      const tactical = data.ruleVersion?.startsWith("tactical") || state?.match?.ruleVersion?.startsWith("tactical");
      if (tactical && data.status && data.status !== "COMPLETED") {
        router.replace(`/prototype/arena?mode=tactical&matchId=${matchId}`);
        return;
      }
      router.push(
        `/prototype/result?mode=${tactical ? "tactical" : "friendly"}&matchId=${matchId}&score=${data.hostScore ?? state?.score ?? 0}&total=${tactical ? 30 : 10}`,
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
      <div className="space-y-4 pb-2">
        <section className="waiting-stage relative overflow-hidden px-4 pb-5 pt-6 text-center">
          <RadarIcon />
          <h1 className="mt-4 text-xl font-black text-text">پیوستن به دوئل</h1>
          <p className="mt-1.5 text-xs font-bold leading-relaxed text-secondary">
            کد ۶حرفی دعوت را وارد کن (بعد از تمام شدن میزبان)
          </p>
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

  return (
    <div className="space-y-3 pb-3">
      {/* Hero: one job — waiting state */}
      <section className="waiting-stage relative overflow-hidden px-4 pb-5 pt-5 text-center" aria-labelledby="waiting-title">
        <div className="pointer-events-none absolute -left-16 top-0 h-40 w-40 rounded-full bg-rating/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 bottom-0 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />

        <div className="relative z-10">
          <div className="mb-3 flex items-center justify-center gap-2">
            <span className={`angled-tag rounded-md border px-2.5 py-0.5 ${modeTone}`}>
              <span className="text-[10px] font-black">{modeLabel}</span>
            </span>
            <span className="angled-tag rounded-md border border-border/60 bg-bg/60 px-2.5 py-0.5">
              <span className="text-[10px] font-black text-secondary">WAITING</span>
            </span>
          </div>

          <RadarIcon />

          <h1 id="waiting-title" className="mt-4 text-[22px] font-black leading-tight text-text">
            {state?.waitingForOpponent ? "منتظر حریف" : "وضعیت دوئل"}
          </h1>
          <p className="mx-auto mt-1.5 max-w-[18rem] text-[11px] font-bold leading-relaxed text-secondary">
            {tacticalMatch
              ? "هر راندی که ببری یک گل است. مساوی راند گل ندارد."
              : "نتیجه تا پایان هر دو طرف مخفی می‌ماند"}
          </p>

          {/* Digital clock — dominant game signal */}
          <div
            className={`mx-auto mt-4 max-w-55 rounded-2xl border px-4 py-3 ${
              clock.expired
                ? "border-danger/50 bg-danger/10"
                : clock.urgent
                  ? "border-fan/45 bg-fan/10"
                  : "border-primary/35 bg-bg/55"
            }`}
          >
            <div className="text-[10px] font-black tracking-wide text-secondary">مهلت</div>
            <div
              className={`mt-0.5 font-display text-[34px] leading-none tabular-nums ${
                clock.expired ? "text-danger" : clock.urgent ? "text-fan" : "text-primary"
              }`}
              dir="ltr"
            >
              {clock.label}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void copyId()}
            className="mt-3 inline-flex items-center gap-2 rounded-full border border-border/50 bg-bg/45 px-3 py-1.5 text-[10px] font-bold text-secondary transition active:scale-[0.98]"
          >
            <span className="font-mono text-base font-black tracking-widest text-text" dir="ltr">
              {shareCode}
            </span>
            <span className="text-primary">{copied ? "کپی شد" : "کپی کد"}</span>
          </button>
          {state?.match?.isPrivate ? (
            <p className="mt-2 text-[10px] font-bold text-coin">دعوت خصوصی · بات خودکار ندارد</p>
          ) : null}
        </div>
      </section>

      {/* VS seats */}
      <section className="waiting-vs grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-1" aria-label="وضعیت طرفین">
        <div className="rounded-2xl border border-primary/35 bg-primary/10 px-3 py-3 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border-2 border-primary bg-primary/20 text-sm font-black text-primary">
            تو
          </div>
          <p className="mt-2 text-[11px] font-black text-text">
            {state?.waitingForOpponent || me?.finished ? "آماده" : "در حال بازی"}
          </p>
          <p className="mt-0.5 text-[9px] font-bold text-secondary">
            {tacticalMatch && typeof me?.score === "number"
              ? `${me.score.toLocaleString("fa-IR")} گل`
              : "امتیاز مخفی"}
          </p>
        </div>

        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-fan to-danger text-[10px] font-black text-bg shadow-lg">
          VS
        </div>

        <div className="rounded-2xl border border-border/55 bg-bg/40 px-3 py-3 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border-2 border-dashed border-rating/50 bg-elevated text-sm font-black text-rating">
            ?
          </div>
          <p className="mt-2 text-[11px] font-black text-text">
            {opponent?.displayName && !opponent.displayName.includes("ناشناس")
              ? opponent.displayName
              : "خالی"}
          </p>
          <p className="mt-0.5 text-[9px] font-bold text-fan">
            {opponent?.finished ? "تمام" : "منتظر ورود"}
          </p>
        </div>
      </section>

      {error ? (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-[11px] font-bold text-danger">
          {error}
        </p>
      ) : null}

      {botPending ? (
        <p className="rounded-xl border border-coin/40 bg-coin/10 px-3 py-2 text-center text-[11px] font-black text-coin">
          بات خودکار تا{" "}
          <span className="tabular-nums" dir="ltr">
            {botEta}
          </span>
          ثانیه
        </p>
      ) : (
        <p className="px-1 text-center text-[10px] font-bold text-secondary/90">
          انقضا بدون تغییر Elo · پاداش بعد از نهایی‌شدن
        </p>
      )}

      {/* CTA hierarchy: 1 primary · 1 secondary · quiet exits */}
      <div className="space-y-2 pt-1">
        {canFillBot ? (
          <EmeraldButton
            onClick={() => void fillBot()}
            disabled={busy}
            className="min-h-12 disabled:opacity-60"
          >
            {busy ? "…" : botPending ? "زودتر با بات تمام کن" : "ادامه با بات"}
          </EmeraldButton>
        ) : null}

        <DarkButton href="/prototype/play" className="min-h-11">
          مرکز بازی
        </DarkButton>

        <div className="flex items-center justify-center gap-4 pt-1">
          <Link href="/prototype/home2" className="text-[12px] font-bold text-secondary">
            خانه
          </Link>
          <span className="text-border" aria-hidden>
            ·
          </span>
          <button
            type="button"
            onClick={() => void cancelDuel()}
            disabled={busy}
            className="text-[12px] font-bold text-danger/85 disabled:opacity-50"
          >
            لغو دوئل
          </button>
        </div>
      </div>

      {/* Collapsed secondary: alt-account accept */}
      <div className="rounded-2xl border border-dashed border-border/45 bg-bg/25">
        <button
          type="button"
          onClick={() => setShowJoin((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-right"
        >
          <span className="text-[11px] font-black text-secondary">اکانت دوم · پذیرش دعوت</span>
          <span className="text-[10px] font-bold text-primary">{showJoin ? "بستن" : "باز"}</span>
        </button>
        {showJoin ? (
          <div className="space-y-2 border-t border-border/40 px-3.5 pb-3.5 pt-2">
            <input
              value={joinId}
              onChange={(e) => setJoinId(e.target.value.trim().toUpperCase())}
              className="min-h-10 w-full rounded-xl border border-border/70 bg-bg px-3 font-mono text-xs font-bold tracking-widest text-text outline-none focus:border-primary"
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
