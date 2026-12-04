"use client";

import { useSearchParams } from "next/navigation";
import {
  DarkButton,
  EmeraldButton,
  GoldButton,
} from "@/components/prototype/ui";
import { demoPlayer } from "@/lib/prototype-data";

/**
 * Result — score first, mode-specific chase, one clear next action.
 * CTA vocabulary: سولو دوباره / دوباره برای رکورد / مرکز بازی / جدول امروز / خانه
 */
export function ResultClient() {
  const params = useSearchParams();
  const mode = params.get("mode") ?? "solo";
  const score = Number(params.get("score") ?? "800");
  const correct = Number(params.get("correct") ?? "8");
  const total = Number(params.get("total") ?? "10");
  const ranked = mode === "ranked";
  const friendly = mode === "friendly";
  const daily = mode === "daily";
  const solo = mode === "solo" || (!ranked && !friendly && !daily);

  const statusLabel = ranked
    ? "برد رنکد"
    : friendly
      ? "دوئل ثبت شد"
      : daily
        ? "چالش امروز ثبت شد"
        : "سولو تمام شد";
  const eyebrow = daily
    ? "نتیجه چالش امروز"
    : ranked || friendly
      ? "نتیجه دوئل"
      : "نتیجه Classic";

  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  const record = demoPlayer.classicRecord;
  const beatRecord = solo && score > record;
  const nearMiss = solo && !beatRecord && score >= record - 100;
  const delta = score - record;
  const boardPlace = Math.max(1, 12 - Math.floor(score / 100));

  return (
    <div className="space-y-3.5 pb-2">
      <section
        className={`hero-matchday-card relative overflow-hidden p-4 text-center ${
          daily ? "border-coin/40" : ""
        }`}
        aria-labelledby="result-score"
      >
        <div
          className={`pointer-events-none absolute -left-10 -top-8 h-32 w-32 rounded-full blur-3xl ${
            daily ? "bg-coin/20" : "bg-primary/20"
          }`}
        />
        <div className="pointer-events-none absolute -bottom-10 -right-6 h-24 w-24 rounded-full bg-coin/15 blur-3xl" />

        <div className="relative z-10">
          <p className={`text-xs font-bold ${daily ? "text-coin" : "text-primary"}`}>
            {eyebrow}
          </p>
          <div
            id="result-score"
            className={`mt-1 font-[family-name:var(--font-display)] text-5xl leading-none ${
              daily ? "text-coin" : "text-primary"
            }`}
          >
            {score.toLocaleString("fa-IR")}
          </div>
          <p className="mt-1.5 text-sm font-black text-text">{statusLabel}</p>

          {solo ? (
            <p
              className={`mt-2 text-xs font-black ${
                beatRecord ? "text-coin" : nearMiss ? "text-fan" : "text-secondary"
              }`}
            >
              {beatRecord
                ? `رکورد جدید · قبلی ${record.toLocaleString("fa-IR")}`
                : nearMiss
                  ? `${Math.abs(delta).toLocaleString("fa-IR")} تا رکورد ${record.toLocaleString("fa-IR")}`
                  : `رکورد فعلی ${record.toLocaleString("fa-IR")}`}
            </p>
          ) : null}

          {daily ? (
            <p className="mt-2 text-xs font-black text-coin">
              جایگاه تخمینی #{boardPlace.toLocaleString("fa-IR")} · لیدربورد امروز
            </p>
          ) : null}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-border/55 bg-bg/55 px-3 py-2.5">
              <div className="text-[11px] font-bold text-secondary">صحیح</div>
              <div className="mt-0.5 text-base font-black tabular-nums text-text">
                {correct.toLocaleString("fa-IR")} / {total.toLocaleString("fa-IR")}
              </div>
            </div>
            <div className="rounded-xl border border-border/55 bg-bg/55 px-3 py-2.5">
              <div className="text-[11px] font-bold text-secondary">دقت</div>
              <div className="mt-0.5 text-base font-black tabular-nums text-text">
                {accuracy.toLocaleString("fa-IR")}٪
              </div>
            </div>
          </div>
        </div>
      </section>

      {friendly ? (
        <section className="game-card border-rating/35 p-3.5 text-center">
          <p className="text-sm font-black text-rating">در انتظار نفر دوم</p>
          <p className="mt-1 text-xs font-bold leading-relaxed text-secondary">
            تا ۲۴ ساعت مهلت دارد. پاداش بعد از نهایی‌شدن آزاد می‌شود.
          </p>
          <DarkButton href="/prototype/waiting" className="mt-2.5 h-10 text-xs">
            وضعیت دوئل
          </DarkButton>
        </section>
      ) : null}

      <section className="game-card p-3.5" aria-labelledby="rewards-title">
        <h2 id="rewards-title" className="mb-2 text-sm font-black text-text">
          پاداش
        </h2>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-lg border border-xp/30 bg-xp/10 px-2.5 py-1.5 text-xs font-black text-xp">
            {daily ? "+۸۰ XP" : "+۵۰ XP"}
          </span>
          <span className="rounded-lg border border-coin/30 bg-coin/10 px-2.5 py-1.5 text-xs font-black text-coin">
            {daily ? "+۱۲ سکه" : "+۷ سکه"}
          </span>
          <span className="rounded-lg border border-fan/30 bg-fan/10 px-2.5 py-1.5 text-xs font-black text-fan">
            {ranked ? "+۳۰ فن" : daily ? "+۱۰ فن" : "۰ فن"}
          </span>
          <span className="rounded-lg border border-money/30 bg-money/10 px-2.5 py-1.5 text-xs font-black text-money">
            {daily ? "+۲۰۰ پول" : "+۱۳۰ پول"}
          </span>
        </div>
        {ranked ? (
          <p className="mt-2 text-xs font-black text-rating">Rating ۱۴۸۰ → ۱۴۹۶ (+۱۶)</p>
        ) : daily ? (
          <p className="mt-2 text-[11px] font-bold text-coin">
            تلاش امروز مصرف شد · فردا دوباره
          </p>
        ) : (
          <p className="mt-2 text-[11px] font-bold text-secondary">بدون تغییر Elo</p>
        )}
      </section>

      {daily ? (
        <>
          <GoldButton href="/prototype/rankings" className="min-h-12">
            جدول امروز
          </GoldButton>
          <DarkButton href="/prototype/home" className="h-10 text-sm">
            خانه
          </DarkButton>
        </>
      ) : (
        <>
          <EmeraldButton
            href={
              solo
                ? "/prototype/arena?mode=solo"
                : ranked
                  ? "/prototype/play"
                  : "/prototype/play"
            }
            className="min-h-12"
          >
            {solo
              ? nearMiss || beatRecord
                ? "دوباره برای رکورد"
                : "سولو دوباره"
              : "مرکز بازی"}
          </EmeraldButton>
          <DarkButton href="/prototype/home" className="h-10 text-sm">
            خانه
          </DarkButton>
        </>
      )}
    </div>
  );
}
