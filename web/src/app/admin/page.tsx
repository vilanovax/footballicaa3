"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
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

type ModeRow = {
  id: string;
  titleFa: string;
  href: string;
  published: number;
  total: number;
  unitFa: string;
  hint?: string;
  minPool?: number;
  enabled: boolean;
};

type StatsRes = {
  ok?: boolean;
  error?: string;
  stats?: Stats;
  modes?: ModeRow[];
};
const STATS_URL = "/api/admin/stats";

const SPECIAL_IDS = new Set(["clubs", "mystery", "xo"]);

type Kpi = {
  label: string;
  value: number;
  href: string;
  hint?: string;
  tone?: "danger" | "coin";
};

const SHORTCUTS = [
  { href: "/admin/reports", label: "گزارش‌ها" },
  { href: "/admin/matches", label: "مچ‌ها" },
  { href: "/admin/content", label: "ورود / بک‌آپ" },
  { href: "/admin/config", label: "تنظیمات" },
] as const;

const TABLE_COLS =
  "sm:grid-cols-[16.5rem_4.75rem_4.75rem] sm:justify-start";

export default function AdminDashboardPage() {
  const cached = peekAdminCache<StatsRes>(STATS_URL);
  const [stats, setStats] = useState<Stats | null>(cached?.stats ?? null);
  const [modes, setModes] = useState<ModeRow[]>(cached?.modes ?? []);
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
        if (!peekAdminCache<StatsRes>(STATS_URL)?.stats) {
          setStats(null);
          setModes([]);
        }
        return;
      }
      setStats(data.stats);
      setModes(data.modes ?? []);
    } catch {
      if (!signal?.aborted) {
        if (!peekAdminCache<StatsRes>(STATS_URL)?.stats) {
          setError("اتصال برقرار نشد");
          setStats(null);
          setModes([]);
        }
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void load(ac.signal, Boolean(peekAdminCache<StatsRes>(STATS_URL)?.stats));
    return () => ac.abort();
  }, [load]);

  const bankKpis: Kpi[] = stats
    ? [
        {
          label: "منتشر",
          value: stats.published,
          href: "/admin/questions?published=true",
          hint: `از ${faNum(stats.questions)}`,
        },
        {
          label: "پیش‌نویس",
          value: stats.draft,
          href: "/admin/questions?published=false",
          tone: stats.draft > 0 ? "coin" : undefined,
        },
        {
          label: "دسته‌ها",
          value: stats.categories,
          href: "/admin/categories",
        },
        {
          label: "کاربران",
          value: stats.users,
          href: "/admin/users",
        },
      ]
    : [];

  const liveKpis: Kpi[] = stats
    ? [
        {
          label: "دوئل فعال",
          value: stats.activeDuels,
          href: "/admin/matches",
        },
        {
          label: "صف انتظار",
          value: stats.waitingDuels,
          href: "/admin/matches",
        },
        {
          label: "میشن",
          value: stats.missions,
          href: "/admin/missions",
        },
        {
          label: "گزارش باز",
          value: stats.openReports,
          href: "/admin/reports",
          tone: stats.openReports > 0 ? "danger" : undefined,
        },
      ]
    : [];

  const packModes = useMemo(
    () => modes.filter((m) => !SPECIAL_IDS.has(m.id)),
    [modes],
  );
  const specialModes = useMemo(
    () => modes.filter((m) => SPECIAL_IDS.has(m.id)),
    [modes],
  );
  const thinCount = modes.filter(
    (m) => typeof m.minPool === "number" && m.published < m.minPool,
  ).length;

  return (
    <div className="space-y-3">
      <AdminPageHeader
        title="داشبورد"
        subtitle="بانک سؤال، موجودی مودها، وضعیت زنده"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void load(undefined, true)}
              disabled={loading}
              className="rounded-xl border border-border/60 px-3 py-1.5 text-[11px] font-black text-secondary transition hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"
            >
              {loading ? "در حال بار…" : "بروزرسانی"}
            </button>
            <Link
              href="/admin/questions?new=1"
              className="rounded-xl bg-primary px-3 py-1.5 text-[11px] font-black text-bg transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              سؤال جدید
            </Link>
          </div>
        }
      />

      <AdminError message={error} />

      {loading && !stats ? <DashboardSkeleton /> : null}

      {stats ? (
        <>
          {stats.openReports > 0 ? (
            <Link
              href="/admin/reports"
              className="flex items-center justify-between gap-3 rounded-2xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 transition hover:border-danger/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40"
            >
              <span className="text-[12px] font-black text-danger">
                {faNum(stats.openReports)} گزارش سؤال باز است
              </span>
              <span className="text-[11px] font-black text-danger">بررسی کن</span>
            </Link>
          ) : null}

          <AdminPanel className="space-y-3 p-3!">
            <KpiGroup title="بانک" items={bankKpis} />
            <KpiGroup title="زنده" items={liveKpis} />
          </AdminPanel>

          <AdminPanel className="overflow-hidden p-0!">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 px-3 py-2.5">
              <h2 className="text-[13px] font-black text-text">موجودی مودها</h2>
              <div className="flex items-center gap-3">
                {thinCount > 0 ? (
                  <span className="text-[10px] font-black text-danger">
                    {faNum(thinCount)} کمبود
                  </span>
                ) : null}
                <Link
                  href="/admin/content"
                  className="text-[10px] font-black text-primary/80 hover:text-primary"
                >
                  مدیریت محتوا
                </Link>
              </div>
            </div>

            {modes.length === 0 ? (
              <p className="px-3 py-4 text-[12px] font-bold text-secondary">
                آمار مودها نیامد. بروزرسانی را بزن.
              </p>
            ) : (
              <div>
                <div
                  className={`hidden ${TABLE_COLS} gap-x-4 border-b border-border/25 px-3 py-1.5 text-[9px] font-black text-secondary sm:grid`}
                  aria-hidden
                >
                  <span>مود</span>
                  <span className="text-start tabular-nums">منتشر</span>
                  <span className="text-start tabular-nums">کل</span>
                </div>
                <ModeTable caption="بانک سؤال" rows={packModes} />
                <ModeTable caption="مودهای ویژه" rows={specialModes} />
              </div>
            )}
          </AdminPanel>

          <nav className="flex flex-wrap gap-1.5" aria-label="میانبرهای ادمین">
            {SHORTCUTS.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="rounded-lg border border-border/50 bg-[#152032] px-2.5 py-1.5 text-[11px] font-black text-text transition hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {s.label}
              </Link>
            ))}
          </nav>
        </>
      ) : null}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="در حال بارگذاری داشبورد">
      <div className="h-11 animate-pulse rounded-2xl bg-elevated/45" />
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-xl bg-elevated/40" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-elevated/40" />
    </div>
  );
}

function KpiGroup({ title, items }: { title: string; items: Kpi[] }) {
  return (
    <div>
      <h2 className="mb-2 text-[11px] font-black text-secondary">{title}</h2>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {items.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={`rounded-xl px-2.5 py-2 transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              item.tone === "danger"
                ? "bg-danger/10"
                : item.tone === "coin"
                  ? "bg-coin/10"
                  : "bg-[#0f1824]/70"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold text-secondary">{item.label}</span>
              {item.hint ? (
                <span className="text-[10px] font-bold text-secondary">{item.hint}</span>
              ) : null}
            </div>
            <div
              className={`mt-0.5 text-[22px] font-black tabular-nums leading-none ${
                item.tone === "danger"
                  ? "text-danger"
                  : item.tone === "coin"
                    ? "text-coin"
                    : "text-text"
              }`}
            >
              {faNum(item.value)}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function modeStatus(mode: ModeRow) {
  if (!mode.enabled) return { label: "خاموش", tone: "text-coin" };
  if (typeof mode.minPool === "number" && mode.published < mode.minPool) {
    return { label: "کمبود", tone: "text-danger" };
  }
  const draft = Math.max(0, mode.total - mode.published);
  if (draft > 0) return { label: `${faNum(draft)} پیش‌نویس`, tone: "text-coin" };
  return null;
}

function ModeTable({ caption, rows }: { caption: string; rows: ModeRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="border-b border-border/30 last:border-b-0">
      <div className="bg-[#101a28]/80 px-3 py-1.5">
        <h3 className="text-[10px] font-black text-secondary">{caption}</h3>
      </div>
      <ul>
        {rows.map((mode) => {
          const thin =
            typeof mode.minPool === "number" && mode.published < mode.minPool;
          const status = modeStatus(mode);
          const meta = [mode.hint, status?.label].filter(Boolean).join(" · ");
          return (
            <li key={mode.id} className="border-t border-border/25">
              <Link
                href={mode.href}
                aria-label={`${mode.titleFa}، ${faNum(mode.published)} منتشر از ${faNum(mode.total)}${meta ? `، ${meta}` : ""}`}
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 transition hover:bg-primary/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 sm:gap-x-4 ${TABLE_COLS} ${
                  thin ? "bg-danger/[0.06]" : ""
                }`}
              >
                <span className="min-w-0">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate text-[12px] font-black text-text">
                      {mode.titleFa}
                    </span>
                    {mode.unitFa !== "سؤال" ? (
                      <span className="shrink-0 text-[10px] font-bold text-secondary">
                        {mode.unitFa}
                      </span>
                    ) : null}
                    {status ? (
                      <span className={`shrink-0 text-[10px] font-black ${status.tone}`}>
                        {status.label}
                      </span>
                    ) : null}
                  </span>
                  {mode.hint ? (
                    <span className="mt-0.5 block truncate text-[10px] font-bold text-secondary">
                      {mode.hint}
                    </span>
                  ) : null}
                  <span className="mt-0.5 flex flex-wrap items-center gap-2 sm:hidden">
                    <span className="text-[11px] font-black tabular-nums text-text">
                      {faNum(mode.published)}
                    </span>
                    <span className="text-[10px] font-bold text-secondary">
                      از {faNum(mode.total)}
                    </span>
                  </span>
                </span>
                <span className="hidden text-start text-[13px] font-black tabular-nums text-text sm:block">
                  {faNum(mode.published)}
                </span>
                <span className="hidden text-start text-[12px] font-bold tabular-nums text-secondary sm:block">
                  {faNum(mode.total)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
