import { DarkButton, EmeraldButton } from "@/components/prototype/ui";

/**
 * Waiting — status at a glance, home as primary, prototype simulate demoted.
 */
export default function WaitingPage() {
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
          <p className="text-xs font-bold text-rating">دوئل فعال</p>
          <h1 id="waiting-title" className="mt-1 text-xl font-black text-text">
            در انتظار نفر دوم
          </h1>
          <p className="mx-auto mt-1.5 max-w-[20rem] text-xs font-bold leading-relaxed text-secondary">
            حریف تا ۲۴ ساعت فرصت دارد. نتیجه تا نهایی‌شدن مخفی می‌ماند.
          </p>

          <div className="mt-3 rounded-xl border border-border/55 bg-bg/55 px-3 py-2.5">
            <div className="text-[11px] font-bold text-secondary">مهلت باقی‌مانده</div>
            <div className="mt-0.5 text-lg font-black tabular-nums text-primary">۱۸:۴۲:۱۱</div>
          </div>
        </div>
      </section>

      <section className="game-card space-y-2 p-3" aria-label="وضعیت طرفین">
        <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2.5">
          <div>
            <div className="text-[11px] font-bold text-secondary">تو</div>
            <div className="text-sm font-black text-text">تلاش کامل شد</div>
          </div>
          <span className="rounded-lg bg-bg/70 px-2 py-1 text-xs font-black text-secondary">
            امتیاز مخفی
          </span>
        </div>
        <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-border/60 bg-bg/45 px-3 py-2.5">
          <div>
            <div className="text-[11px] font-bold text-secondary">حریف</div>
            <div className="text-sm font-black text-text">هنوز شروع نکرده</div>
          </div>
          <span className="rounded-lg bg-elevated px-2 py-1 text-xs font-black text-fan">
            منتظر
          </span>
        </div>
      </section>

      <p className="rounded-xl border border-dashed border-border/50 bg-bg/35 px-3 py-2 text-[11px] font-bold text-secondary">
        انقضا بدون تغییر Rating · پاداش بعد از نهایی‌شدن
      </p>

      <EmeraldButton href="/prototype/home2" className="min-h-12">
        برگرد خانه
      </EmeraldButton>
      <DarkButton href="/prototype/play" className="h-10 text-sm">
        مرکز بازی
      </DarkButton>
      <a
        href="/prototype/arena?mode=friendly"
        className="block text-center text-[11px] font-bold text-secondary underline-offset-2 hover:text-primary hover:underline"
      >
        شبیه‌سازی نوبت (پروتوتایپ)
      </a>
    </div>
  );
}
