import { DarkButton, EmeraldButton } from "@/components/prototype/ui";

/**
 * Waiting — prototype polish:
 * clear status at a glance, large CTAs, readable duel rules
 */
export default function WaitingPage() {
  return (
    <div className="space-y-4 pb-2">
      <section
        className="hero-matchday-card relative overflow-hidden p-5 text-center"
        aria-labelledby="waiting-title"
      >
        <div className="pointer-events-none absolute -left-10 -top-8 h-36 w-36 rounded-full bg-rating/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-10 -right-6 h-28 w-28 rounded-full bg-primary/15 blur-3xl" />

        <div className="relative z-10">
          <div
            className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl border-2 border-rating/45 bg-rating/15 text-3xl font-black text-rating shadow-[0_0_24px_rgba(145,183,237,0.25)]"
            aria-hidden
          >
            …
          </div>
          <p className="text-sm font-bold text-rating">دوئل فعال</p>
          <h1 id="waiting-title" className="mt-1 text-2xl font-black text-text">
            در انتظار نفر دوم
          </h1>
          <p className="mx-auto mt-2 max-w-[20rem] text-sm font-bold leading-relaxed text-secondary">
            حریف تا ۲۴ ساعت فرصت دارد. نتیجه و پاداش تا نهایی‌شدن مخفی می‌ماند.
          </p>

          <div className="mt-4 rounded-2xl border border-border/60 bg-bg/55 px-4 py-3">
            <div className="text-sm font-bold text-secondary">مهلت باقی‌مانده</div>
            <div className="mt-1 text-xl font-black tabular-nums text-primary">۱۸:۴۲:۱۱</div>
          </div>
        </div>
      </section>

      <section className="game-card space-y-3 p-4" aria-label="وضعیت طرفین">
        <div className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 px-3.5 py-3">
          <div>
            <div className="text-sm font-bold text-secondary">تو</div>
            <div className="text-base font-black text-text">تلاش کامل شد</div>
          </div>
          <span className="rounded-xl bg-bg/70 px-2.5 py-1.5 text-sm font-black text-secondary">
            امتیاز مخفی
          </span>
        </div>
        <div className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-border/70 bg-bg/50 px-3.5 py-3">
          <div>
            <div className="text-sm font-bold text-secondary">حریف</div>
            <div className="text-base font-black text-text">هنوز شروع نکرده</div>
          </div>
          <span className="rounded-xl bg-elevated px-2.5 py-1.5 text-sm font-black text-fan">
            منتظر
          </span>
        </div>
      </section>

      <p className="rounded-2xl border border-dashed border-border/60 bg-bg/40 px-3.5 py-3 text-sm font-bold text-secondary">
        انقضا بدون تغییر Rating · پاداش محدود طبق قوانین Ship
      </p>

      <EmeraldButton href="/prototype/arena?mode=friendly" className="min-h-12">
        شبیه‌سازی نوبت تو
      </EmeraldButton>
      <DarkButton href="/prototype/home" className="min-h-12">
        برگرد خانه
      </DarkButton>
    </div>
  );
}
