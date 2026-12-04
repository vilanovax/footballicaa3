"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  DarkButton,
  EmeraldButton,
  FutureBadge,
  ShipBadge,
} from "@/components/prototype/ui";

export function ResultClient() {
  const params = useSearchParams();
  const mode = params.get("mode") ?? "solo";
  const score = Number(params.get("score") ?? "800");
  const correct = Number(params.get("correct") ?? "8");
  const total = Number(params.get("total") ?? "10");
  const ranked = mode === "ranked";
  const friendly = mode === "friendly";

  return (
    <div className="space-y-4 px-3.5 py-3">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black">نتیجه مسابقه</h1>
        <ShipBadge />
      </div>

      <div className="game-card p-5 text-center">
        <div className="font-[family-name:var(--font-display)] text-6xl text-primary">
          {score.toLocaleString("fa-IR")}
        </div>
        <p className="mt-1 text-sm font-bold text-secondary">امتیاز Classic</p>
        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-bg px-3 py-2">
            <div className="text-secondary">صحیح</div>
            <div className="font-black">
              {correct.toLocaleString("fa-IR")} / {total.toLocaleString("fa-IR")}
            </div>
          </div>
          <div className="rounded-xl bg-bg px-3 py-2">
            <div className="text-secondary">وضعیت</div>
            <div className="font-black text-primary">
              {ranked ? "برد رنکد" : friendly ? "دوئل ثبت شد" : "تمام شد"}
            </div>
          </div>
        </div>
      </div>

      {friendly ? (
        <div className="game-card space-y-2 border-rating/40 p-4 text-center">
          <div className="text-sm font-black text-rating">در انتظار نفر دوم</div>
          <p className="text-xs font-bold text-secondary">
            تا ۲۴ ساعت مهلت دارد. نتیجه و پاداش بعد از نهایی‌شدن آزاد می‌شود.
          </p>
          <Link href="/prototype/waiting" className="text-xs font-black text-primary">
            مشاهده وضعیت دوئل ←
          </Link>
        </div>
      ) : null}

      <div className="game-card space-y-2 p-4">
        <h2 className="font-black">پاداش خودکار</h2>
        <div className="grid grid-cols-2 gap-2 text-sm font-black">
          <div className="rounded-xl border border-xp/30 bg-xp/10 px-3 py-2 text-xp">+۵۰ XP</div>
          <div className="rounded-xl border border-coin/30 bg-coin/10 px-3 py-2 text-coin">+۷ سکه</div>
          <div className="rounded-xl border border-fan/30 bg-fan/10 px-3 py-2 text-fan">
            {ranked ? "+۳۰ فن" : "۰ فن"}
          </div>
          <div className="rounded-xl border border-money/30 bg-money/10 px-3 py-2 text-money">
            +۱۳۰ پول
          </div>
        </div>
        {ranked ? (
          <p className="text-xs font-bold text-rating">Rating: ۱۴۸۰ → ۱۴۹۶ (+۱۶)</p>
        ) : (
          <p className="text-xs font-bold text-secondary">Solo/Friendly روی Elo اثر ندارد</p>
        )}
      </div>

      <div className="game-card flex items-center justify-between p-4 opacity-80">
        <div>
          <div className="font-black">اشتراک استوری</div>
          <div className="text-xs font-bold text-secondary">قالب ۱۹۲۰×۱۰۸۰</div>
        </div>
        <FutureBadge />
      </div>

      <EmeraldButton href="/prototype/play">بازی دوباره</EmeraldButton>
      <DarkButton href="/prototype/home">بازگشت خانه</DarkButton>
    </div>
  );
}
