import Link from "next/link";
import { DarkButton, FutureBadge } from "@/components/prototype/ui";
import { VaultPanel } from "@/components/prototype/VaultPanel";
import { demoPlayer } from "@/lib/prototype-data";

const xpPct = Math.min(
  100,
  Math.round((demoPlayer.xp / demoPlayer.xpNext) * 100),
);

export default function ProfilePage() {
  return (
    <div className="space-y-4">
      {/* Player Card */}
      <section className="hero-matchday-card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -left-10 top-0 h-40 w-40 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-8 bottom-0 h-32 w-32 rounded-full bg-rating/15 blur-3xl" />

        <div className="relative z-10 mb-3 flex items-start justify-between">
          <div>
            <div className="text-3xl font-black leading-none tabular-nums text-rating">
              {demoPlayer.rating.toLocaleString("fa-IR")}
            </div>
            <div className="mt-1 text-[10px] font-black text-secondary">
              RATING · {demoPlayer.league}
            </div>
          </div>
          <div className="text-left">
            <div className="rounded-lg border border-xp/40 bg-xp/15 px-2.5 py-1 text-xs font-black text-xp">
              Level {demoPlayer.level.toLocaleString("fa-IR")}
            </div>
            <div className="mt-1 text-[10px] font-bold text-fan">
              {demoPlayer.fanTier}
            </div>
          </div>
        </div>

        <div className="relative z-10 my-2 text-center">
          <div className="mx-auto mb-2.5 flex h-20 w-20 items-center justify-center rounded-3xl border-2 border-primary bg-gradient-to-b from-[#2B435E] to-[#131E2D] text-4xl shadow-[0_0_25px_rgba(105,221,160,0.3)]">
            ⚽
          </div>
          <div className="text-xl font-black text-text">{demoPlayer.displayName}</div>
          <div className="mt-0.5 text-xs font-extrabold text-primary">{demoPlayer.title}</div>
          <div className="mt-0.5 text-[11px] font-bold text-secondary">{demoPlayer.username}</div>
        </div>

        <div className="relative z-10 mt-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
            <span className="text-secondary">پیشرفت سطح</span>
            <span className="tabular-nums text-xp">
              {demoPlayer.xp.toLocaleString("fa-IR")} / {demoPlayer.xpNext.toLocaleString("fa-IR")}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full border border-border/70 bg-bg p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-l from-xp to-[#9F82E8] shadow-[0_0_10px_rgba(196,173,242,0.45)]"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        <div className="relative z-10 mt-4 flex flex-wrap justify-center gap-1.5 border-t border-border/70 pt-3.5">
          {demoPlayer.medals.map((medal) => (
            <span
              key={medal}
              className="rounded-lg border border-border bg-bg/80 px-2.5 py-1 text-[10px] font-extrabold text-text"
            >
              {medal}
            </span>
          ))}
        </div>
      </section>

      {/* Interactive Vault — visual now, economy hooks later */}
      <VaultPanel />

      {/* Career stats */}
      <section className="grid grid-cols-4 gap-2">
        {[
          { label: "برد", value: demoPlayer.wins, color: "text-primary" },
          { label: "باخت", value: demoPlayer.losses, color: "text-danger" },
          { label: "رکورد", value: demoPlayer.classicRecord, color: "text-coin" },
          { label: "زنجیره", value: demoPlayer.streakBest, color: "text-fan" },
        ].map((stat) => (
          <div key={stat.label} className="game-card px-2 py-3 text-center">
            <div className={`text-base font-black tabular-nums ${stat.color}`}>
              {stat.value.toLocaleString("fa-IR")}
            </div>
            <div className="mt-0.5 text-[10px] font-bold text-secondary">{stat.label}</div>
          </div>
        ))}
      </section>

      {/* Wallet showcase */}
      <section className="game-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-black text-text">کیف دارایی</h2>
          <span className="text-[10px] font-bold text-secondary">نمایش Ship</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "سکه", value: demoPlayer.coin, color: "text-coin", border: "border-coin/35 bg-coin/10" },
            { label: "پول نقد", value: demoPlayer.money, color: "text-money", border: "border-money/35 bg-money/10" },
            { label: "فن", value: demoPlayer.fan, color: "text-fan", border: "border-fan/35 bg-fan/10" },
            { label: "XP", value: demoPlayer.xp, color: "text-xp", border: "border-xp/35 bg-xp/10" },
          ].map((item) => (
            <div key={item.label} className={`rounded-2xl border px-3 py-3 ${item.border}`}>
              <div className="text-[10px] font-bold text-secondary">{item.label}</div>
              <div className={`mt-1 text-lg font-black tabular-nums ${item.color}`}>
                {item.value.toLocaleString("fa-IR")}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quick actions */}
      <section className="grid grid-cols-2 gap-2">
        <Link
          href="/prototype/rankings"
          className="game-btn-blue flex h-14 flex-col items-center justify-center leading-tight"
        >
          <span>جدول رتبه</span>
          <span className="text-[10px] font-bold opacity-80">جایگاه تو</span>
        </Link>
        <Link
          href="/prototype/play"
          className="game-btn-emerald flex h-14 flex-col items-center justify-center leading-tight"
        >
          <span>ورود به زمین</span>
          <span className="text-[10px] font-bold opacity-80">Classic</span>
        </Link>
      </section>

      {/* Locked systems (Vault moved out) */}
      <section className="grid grid-cols-2 gap-2">
        {[
          { title: "Shop", sub: "فروشگاه بزرگ" },
          { title: "Friends", sub: "دوستان کامل" },
        ].map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-dashed border-border/70 bg-surface/40 px-2 py-3 text-center opacity-75"
          >
            <div className="mb-1 flex justify-center">
              <FutureBadge />
            </div>
            <div className="text-xs font-black text-secondary">{item.title}</div>
            <div className="text-[10px] font-bold text-secondary/80">{item.sub}</div>
          </div>
        ))}
      </section>

      {/* Quiet account strip */}
      <section className="rounded-2xl border border-border/60 bg-bg/40 p-3">
        <div className="mb-2 text-[11px] font-black text-secondary">حساب و قوانین دوئل</div>
        <div className="mb-2 grid grid-cols-2 gap-2 text-[11px] font-bold">
          <div className="rounded-xl bg-surface/70 px-2.5 py-2">
            <div className="text-secondary">ظرفیت همزمان</div>
            <div className="text-text">
              {demoPlayer.maxDuels.toLocaleString("fa-IR")} دوئل
            </div>
          </div>
          <div className="rounded-xl bg-surface/70 px-2.5 py-2">
            <div className="text-secondary">مهلت نفر دوم</div>
            <div className="text-text">۲۴ ساعت</div>
          </div>
        </div>
        <DarkButton href="/prototype/login" className="border-danger/40 text-danger">
          خروج از حساب
        </DarkButton>
      </section>
    </div>
  );
}
