import Link from "next/link";
import { FutureBadge, ShipBadge } from "@/components/prototype/ui";
import { roadmapItems } from "@/lib/prototype-data";

/**
 * Roadmap — Ship vs Later at a glance for demo stakeholders.
 */
export default function RoadmapPage() {
  return (
    <div className="space-y-3.5 pb-2">
      <section className="hero-matchday-card relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -left-8 -top-6 h-28 w-28 rounded-full bg-primary/15 blur-3xl" />
        <div className="relative z-10">
          <p className="text-xs font-bold text-primary">محصول</p>
          <h1 className="mt-0.5 text-xl font-black text-text">نقشه راه</h1>
          <p className="mt-1 text-xs font-bold leading-relaxed text-secondary">
            نسخه فعلی قفل شده · بقیه بعداً · برای دمو و هم‌ترازی تیم
          </p>
          <Link
            href="/prototype/home2"
            className="mt-3 inline-flex min-h-10 items-center text-sm font-black text-primary"
          >
            برگشت خانه ←
          </Link>
        </div>
      </section>

      {roadmapItems.map((group) => {
        const isNow = group.status === "now";
        return (
          <section
            key={group.phase}
            className={`game-card space-y-2.5 p-3.5 ${
              isNow ? "border-primary/40" : "border-border/50 opacity-90"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-text">{group.phase}</h2>
              {isNow ? <ShipBadge /> : <FutureBadge />}
            </div>
            <ul className="space-y-1.5">
              {group.items.map((item) => (
                <li
                  key={item}
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    isNow
                      ? "border border-primary/20 bg-primary/10 text-text"
                      : "border border-dashed border-border/50 bg-bg/40 text-secondary"
                  }`}
                >
                  {item}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
