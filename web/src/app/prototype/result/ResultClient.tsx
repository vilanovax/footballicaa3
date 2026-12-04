"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  DarkButton,
  EmeraldButton,
  FutureBadge,
} from "@/components/prototype/ui";

/**
 * Result — prototype polish:
 * score first, rewards second, next action clear
 */
export function ResultClient() {
  const params = useSearchParams();
  const mode = params.get("mode") ?? "solo";
  const score = Number(params.get("score") ?? "800");
  const correct = Number(params.get("correct") ?? "8");
  const total = Number(params.get("total") ?? "10");
  const ranked = mode === "ranked";
  const friendly = mode === "friendly";

  const statusLabel = ranked ? "برد رنکد" : friendly ? "دوئل ثبت شد" : "سولو تمام شد";
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

  return (
    <div className="space-y-4 pb-2">
      <section
        className="hero-matchday-card relative overflow-hidden p-5 text-center"
        aria-labelledby="result-score"
      >
        <div className="pointer-events-none absolute -left-10 -top-8 h-36 w-36 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-10 -right-6 h-28 w-28 rounded-full bg-coin/15 blur-3xl" />

        <div className="relative z-10">
          <p className="text-sm font-bold text-primary">نتیجه Classic</p>
          <div
            id="result-score"
            className="mt-1 font-[family-name:var(--font-display)] text-6xl leading-none text-primary"
          >
            {score.toLocaleString("fa-IR")}
          </div>
          <p className="mt-2 text-base font-black text-text">{statusLabel}</p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-border/60 bg-bg/55 px-3 py-3">
              <div className="text-sm font-bold text-secondary">صحیح</div>
              <div className="mt-0.5 text-lg font-black tabular-nums text-text">
                {correct.toLocaleString("fa-IR")} / {total.toLocaleString("fa-IR")}
              </div>
            </div>
            <div className="rounded-2xl border border-border/60 bg-bg/55 px-3 py-3">
              <div className="text-sm font-bold text-secondary">دقت</div>
              <div className="mt-0.5 text-lg font-black tabular-nums text-text">
                {accuracy.toLocaleString("fa-IR")}٪
              </div>
            </div>
          </div>
        </div>
      </section>

      {friendly ? (
        <section className="game-card border-rating/40 p-4 text-center">
          <p className="text-base font-black text-rating">در انتظار نفر دوم</p>
          <p className="mt-1 text-sm font-bold leading-relaxed text-secondary">
            تا ۲۴ ساعت مهلت دارد. نتیجه و پاداش بعد از نهایی‌شدن آزاد می‌شود.
          </p>
          <Link
            href="/prototype/waiting"
            className="mt-3 inline-flex min-h-11 items-center justify-center text-sm font-black text-primary"
          >
            مشاهده وضعیت دوئل ←
          </Link>
        </section>
      ) : null}

      <section className="game-card p-4" aria-labelledby="rewards-title">
        <h2 id="rewards-title" className="mb-3 text-base font-black text-text">
          پاداش خودکار
        </h2>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-xp/30 bg-xp/10 px-3.5 py-3 text-base font-black text-xp">
            +۵۰ XP
          </div>
          <div className="rounded-2xl border border-coin/30 bg-coin/10 px-3.5 py-3 text-base font-black text-coin">
            +۷ سکه
          </div>
          <div className="rounded-2xl border border-fan/30 bg-fan/10 px-3.5 py-3 text-base font-black text-fan">
            {ranked ? "+۳۰ فن" : "۰ فن"}
          </div>
          <div className="rounded-2xl border border-money/30 bg-money/10 px-3.5 py-3 text-base font-black text-money">
            +۱۳۰ پول
          </div>
        </div>
        <p className="mt-3 text-sm font-bold text-secondary">
          {ranked
            ? "Rating: ۱۴۸۰ → ۱۴۹۶ (+۱۶)"
            : "Solo/Friendly روی Elo اثر ندارد"}
        </p>
      </section>

      <section className="flex min-h-14 items-center justify-between rounded-2xl border border-dashed border-border/60 bg-surface/30 px-3.5 py-3 opacity-65">
        <div>
          <div className="text-sm font-black text-secondary">اشتراک استوری</div>
          <div className="text-sm font-bold text-secondary/80">قالب ۱۹۲۰×۱۰۸۰</div>
        </div>
        <FutureBadge />
      </section>

      <EmeraldButton href="/prototype/play" className="min-h-12">
        بازی دوباره
      </EmeraldButton>
      <DarkButton href="/prototype/home" className="min-h-12">
        بازگشت خانه
      </DarkButton>
    </div>
  );
}
