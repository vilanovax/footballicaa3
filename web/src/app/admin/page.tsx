"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AdminBadge,
  AdminError,
  AdminPageHeader,
  AdminPanel,
  faNum,
} from "@/components/admin/adminUi";
import { adminGet, peekAdminCache } from "@/lib/admin-client";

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

type StatsRes = { ok?: boolean; error?: string; stats?: Stats };
const STATS_URL = "/api/admin/stats";

type Metric = {
  label: string;
  value: number;
  href: string;
  tone: string;
  hint?: string;
  alert?: boolean;
};

const SHORTCUTS = [
  { href: "/admin/questions", label: "سؤال جدید" },
  { href: "/admin/content", label: "ورود / بک‌آپ" },
  { href: "/admin/reports", label: "گزارش‌ها" },
  { href: "/admin/matches", label: "مچ‌ها" },
  { href: "/admin/shop", label: "شاپ کارت" },
  { href: "/admin/clubs", label: "هفت خان باشگاهی" },
  { href: "/admin/bots", label: "بات‌ها" },
  { href: "/admin/config", label: "تنظیمات" },
] as const;

export default function AdminDashboardPage() {
  const cached = peekAdminCache<StatsRes>(STATS_URL);
  const [stats, setStats] = useState<Stats | null>(cached?.stats ?? null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!cached?.stats);

  const load = useCallback(async (signal?: AbortSignal, bust?: boolean) => {
    setError("");
    if (!peekAdminCache<StatsRes>(STATS_URL)?.stats) setLoading(true);
    try {
      const data = await adminGet<StatsRes>(STATS_URL, { signal, bust });
      if (signal?.aborted) return;
      if (!data.ok || !data.stats) {
        setError(data.error || "بارگذاری آمار ناموفق");
        if (!peekAdminCache<StatsRes>(STATS_URL)?.stats) setStats(null);
        return;
      }
      setStats(data.stats);
    } catch {
      if (!signal?.aborted) {
        if (!peekAdminCache<StatsRes>(STATS_URL)?.stats) {
          setError("اتصال برقرار نشد");
          setStats(null);
        }
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    // Soft revalidate; paint from cache first.
    void load(ac.signal, Boolean(peekAdminCache<StatsRes>(STATS_URL)?.stats));
    return () => ac.abort();
  }, [load]);

  const bank: Metric[] = stats
    ? [
        {
          label: "منتشر",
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

  const live: Metric[] = stats
    ? [
        {
          label: "دوئل فعال",
          value: stats.activeDuels,
          href: "/admin/matches",
          tone: "text-fan",
        },
        {
          label: "صف انتظار",
          value: stats.waitingDuels,
          href: "/admin/matches",
          tone: "text-secondary",
        },
        {
          label: "میشن",
          value: stats.missions,
          href: "/admin/missions",
          tone: "text-money",
        },
        {
          label: "گزارش باز",
          value: stats.openReports,
          href: "/admin/reports",
          tone: stats.openReports > 0 ? "text-danger" : "text-secondary",
          alert: stats.openReports > 0,
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="داشبورد"
        subtitle="وضعیت بانک و بازی"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {stats && stats.openReports > 0 ? (
              <Link href="/admin/reports">
                <AdminBadge tone="danger">{faNum(stats.openReports)} گزارش باز</AdminBadge>
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="rounded-xl border border-border/60 px-3 py-1.5 text-[11px] font-black text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
            >
              بروزرسانی
            </button>
            <Link
              href="/admin/questions"
              className="rounded-xl bg-primary px-3 py-1.5 text-[11px] font-black text-bg transition hover:brightness-110"
            >
              سؤال جدید
            </Link>
          </div>
        }
      />

      <AdminError message={error} />

      {loading && !stats ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-elevated/40" />
          ))}
        </div>
      ) : null}

      {stats ? (
        <>
          <AdminPanel className="p-3!">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-black text-secondary">بانک</h2>
              <Link
                href="/admin/content"
                className="text-[10px] font-black text-primary/80 hover:text-primary"
              >
                ورود / بک‌آپ ←
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {bank.map((m) => (
                <MetricTile key={m.label} {...m} />
              ))}
            </div>
          </AdminPanel>

          <AdminPanel className="p-3!">
            <h2 className="mb-2 text-[11px] font-black text-secondary">زنده</h2>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {live.map((m) => (
                <MetricTile key={m.label} {...m} />
              ))}
            </div>
          </AdminPanel>

          <div className="flex flex-wrap gap-1.5">
            {SHORTCUTS.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="rounded-lg border border-border/50 bg-[#152032] px-2.5 py-1.5 text-[11px] font-black text-text transition hover:border-primary/40 hover:text-primary"
              >
                {s.label}
              </Link>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function MetricTile({ label, value, href, tone, hint, alert }: Metric) {
  return (
    <Link
      href={href}
      className={`rounded-xl border px-3 py-2.5 transition hover:border-primary/40 ${
        alert
          ? "border-danger/40 bg-danger/10"
          : "border-border/40 bg-[#0f1824]/80"
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-bold text-secondary">{label}</span>
        {hint ? (
          <span className="text-[9px] font-bold text-secondary/70">{hint}</span>
        ) : null}
      </div>
      <div className={`mt-1 text-2xl font-black tabular-nums ${tone}`}>{faNum(value)}</div>
    </Link>
  );
}
