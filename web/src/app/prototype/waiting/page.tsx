import { DarkButton, EmeraldButton, ShipBadge } from "@/components/prototype/ui";

export default function WaitingPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black">وضعیت دوئل</h1>
        <ShipBadge />
      </div>

      <div className="game-card space-y-3 p-5 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-rating/40 bg-rating/10 text-3xl text-rating shadow-[0_0_24px_rgba(145,183,237,0.25)]">
          …
        </div>
        <h2 className="text-xl font-black">در انتظار نفر دوم</h2>
        <p className="text-sm font-bold text-secondary">
          حریف تا ۲۴ ساعت فرصت دارد. نتیجه و پاداش تا نهایی‌شدن محرمانه می‌ماند.
        </p>
        <div className="rounded-xl bg-bg px-3 py-2 text-sm font-black">
          مهلت باقی‌مانده: <span className="text-primary">۱۸:۴۲:۱۱</span>
        </div>
      </div>

      <div className="game-card space-y-2 p-4 text-sm font-bold text-secondary">
        <div className="flex justify-between text-text">
          <span>تو</span>
          <span>تلاش کامل · امتیاز مخفی</span>
        </div>
        <div className="flex justify-between">
          <span>حریف</span>
          <span>هنوز شروع نکرده</span>
        </div>
      </div>

      <EmeraldButton href="/prototype/arena?mode=friendly">شبیه‌سازی نوبت تو</EmeraldButton>
      <DarkButton href="/prototype/home">برگرد خانه</DarkButton>
    </div>
  );
}
