"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AdminError,
  AdminGuide,
  AdminPageHeader,
  faNum,
} from "@/components/admin/adminUi";

type Stats = {
  users: number;
  questions: number;
  published: number;
  draft: number;
  categories: number;
  activeDuels: number;
  waitingDuels: number;
  missions: number;
  openReports: number;
};

type Card = {
  label: string;
  value: number;
  href: string;
  tone: string;
  hint?: string;
};

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const res = await fetch("/api/admin/stats", { signal: ac.signal });
        const data = (await res.json()) as { ok?: boolean; error?: string; stats?: Stats };
        if (ac.signal.aborted) return;
        if (!res.ok || !data.ok || !data.stats) {
          setError(data.error || "بارگذاری آمار ناموفق");
          return;
        }
        setStats(data.stats);
      } catch {
        if (!ac.signal.aborted) setError("اتصال برقرار نشد");
      }
    })();
    return () => ac.abort();
  }, []);

  const contentCards: Card[] = stats
    ? [
        {
          label: "سؤال منتشر",
          value: stats.published,
          href: "/admin/questions",
          tone: "text-primary",
          hint: `${faNum(stats.questions)} کل`,
        },
        {
          label: "پیش‌نویس",
          value: stats.draft,
          href: "/admin/questions?published=false",
          tone: "text-coin",
        },
        {
          label: "دسته‌ها",
          value: stats.categories,
          href: "/admin/categories",
          tone: "text-xp",
        },
        {
          label: "کاربران",
          value: stats.users,
          href: "/admin/users",
          tone: "text-rating",
        },
      ]
    : [];

  const liveCards: Card[] = stats
    ? [
        {
          label: "دوئل فعال",
          value: stats.activeDuels,
          href: "/admin",
          tone: "text-fan",
        },
        {
          label: "در انتظار",
          value: stats.waitingDuels,
          href: "/admin",
          tone: "text-secondary",
        },
        {
          label: "میشن فعال",
          value: stats.missions,
          href: "/admin/missions",
          tone: "text-money",
        },
        {
          label: "گزارش باز",
          value: stats.openReports,
          href: "/admin/reports",
          tone: "text-danger",
        },
        {
          label: "گزارش بازی",
          value: stats.activeDuels,
          href: "/admin/matches",
          tone: "text-primary",
          hint: "مچ‌ها",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="داشبورد"
        subtitle="نمای کلی بانک محتوا و بازیکنان"
      />

      <AdminGuide
        summary="از اینجا وضعیت کلی بازی و بانک محتوا را ببین و با یک کلیک به بخش مربوطه برو."
        steps={[
          "کارت‌های «بانک محتوا» تعداد سؤال، پیش‌نویس، دسته و کاربر را نشان می‌دهند.",
          "کارت‌های «وضعیت زنده» دوئل فعال، صف انتظار، میشن و گزارش باز را نمایش می‌دهند.",
          "روی هر کارت بزن تا مستقیم به همان صفحه ادمین بروی.",
          "از میانبرهای پایین برای سؤال جدید، کاربران یا تنظیمات استفاده کن.",
        ]}
      />

      <AdminError message={error} />

      {!stats && !error ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-elevated/40" />
          ))}
        </div>
      ) : null}

      {stats ? (
        <>
          <section className="space-y-3">
            <h2 className="text-[11px] font-black uppercase tracking-wide text-secondary">
              بانک محتوا
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {contentCards.map((c) => (
                <StatCard key={c.label} {...c} />
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-[11px] font-black uppercase tracking-wide text-secondary">
              وضعیت زنده
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {liveCards.map((c) => (
                <StatCard key={c.label} {...c} />
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-[11px] font-black uppercase tracking-wide text-secondary">
              میانبرها
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { href: "/admin/questions", label: "سؤال جدید", desc: "افزودن به بانک" },
                { href: "/admin/bots", label: "مدیریت بات‌ها", desc: "آواتار و تیِر" },
                { href: "/admin/matches", label: "گزارش بازی", desc: "تاریخچه مچ" },
                { href: "/admin/users", label: "مدیریت کاربران", desc: "موجودی و Elo" },
                { href: "/admin/config", label: "تنظیمات بازی", desc: "دوئل و آستانه بات" },
              ].map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="rounded-2xl border border-border/50 bg-[#152032] px-4 py-3 transition hover:border-primary/40"
                >
                  <div className="text-sm font-black text-text">{s.label}</div>
                  <div className="mt-0.5 text-[11px] font-bold text-secondary">{s.desc}</div>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

function StatCard({ label, value, href, tone, hint }: Card) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-border/50 bg-[#152032] p-4 transition hover:border-primary/40"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold text-secondary">{label}</div>
        {hint ? (
          <div className="text-[10px] font-bold text-secondary/80">{hint}</div>
        ) : null}
      </div>
      <div className={`mt-2 text-3xl font-black tabular-nums ${tone} transition group-hover:scale-[1.02]`}>
        {faNum(value)}
      </div>
    </Link>
  );
}
