"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminGuide,
  AdminInput,
  AdminLabel,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";

type Settings = {
  shopEnabled: boolean;
  shopSkipCoinCost: number;
  shopEliminateCoinCost: number;
  shopExtraLifeCoinCost: number;
  shopStarterSkip: number;
  shopStarterEliminate: number;
  shopStarterExtraLife: number;
};

type KindStat = {
  kind: string;
  titleFa: string;
  coinCost: number;
  buyable: boolean;
  bought: number;
  used: number;
  coinRevenue: number;
  inventoryHeld: number;
  holders: number;
  useRate: number;
};

type Summary = {
  buyers: number;
  users: number;
  purchases: number;
  uses: number;
  coinRevenue: number;
  inventoryHeld: number;
  useRate: number;
  windowDays: number;
};

type Daily = { day: string; buys: number; uses: number; coin: number };

type Recent = {
  id: string;
  kind: string;
  action: string;
  qty: number;
  coinSpent: number;
  createdAt: string;
  displayName: string;
  phone: string;
};

const ACTION_FA: Record<string, string> = {
  BUY: "خرید",
  USE: "مصرف",
  GRANT: "هدیه",
  ADMIN_ADJUST: "تعدیل ادمین",
};

const KIND_FA: Record<string, string> = {
  skip: "رد سؤال",
  eliminate: "حذف گزینه",
  extra_life: "جان اضافه",
};

function emptySettings(): Settings {
  return {
    shopEnabled: true,
    shopSkipCoinCost: 40,
    shopEliminateCoinCost: 30,
    shopExtraLifeCoinCost: 55,
    shopStarterSkip: 1,
    shopStarterEliminate: 1,
    shopStarterExtraLife: 0,
  };
}

export default function AdminShopPage() {
  const [settings, setSettings] = useState<Settings>(emptySettings());
  const [baseline, setBaseline] = useState<Settings>(emptySettings());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [byKind, setByKind] = useState<KindStat[]>([]);
  const [daily, setDaily] = useState<Daily[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [days, setDays] = useState("30");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");

  const dirty =
    settings.shopEnabled !== baseline.shopEnabled ||
    settings.shopSkipCoinCost !== baseline.shopSkipCoinCost ||
    settings.shopEliminateCoinCost !== baseline.shopEliminateCoinCost ||
    settings.shopExtraLifeCoinCost !== baseline.shopExtraLifeCoinCost ||
    settings.shopStarterSkip !== baseline.shopStarterSkip ||
    settings.shopStarterEliminate !== baseline.shopStarterEliminate ||
    settings.shopStarterExtraLife !== baseline.shopStarterExtraLife;

  const load = useCallback(
    async (opts?: { soft?: boolean }) => {
      if (!opts?.soft) setLoading(true);
      try {
        const res = await fetch(`/api/admin/shop?days=${encodeURIComponent(days)}`);
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          settings?: Settings;
          summary?: Summary;
          byKind?: KindStat[];
          daily?: Daily[];
          recent?: Recent[];
        };
        if (!res.ok || !data.ok) {
          setError(data.error || "بارگذاری شاپ ناموفق");
          return;
        }
        setError("");
        const next = data.settings ?? emptySettings();
        setSettings(next);
        setBaseline(next);
        setSummary(data.summary ?? null);
        setByKind(data.byKind ?? []);
        setDaily(data.daily ?? []);
        setRecent(data.recent ?? []);
      } catch {
        setError("اتصال برقرار نشد");
      } finally {
        setLoading(false);
      }
    },
    [days],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!dirty || saving) return;
    setSaving(true);
    setOkMsg("");
    setError("");
    try {
      const res = await fetch("/api/admin/shop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        settings?: Settings;
      };
      if (!res.ok || !data.ok || !data.settings) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      setSettings(data.settings);
      setBaseline(data.settings);
      setOkMsg("تنظیمات شاپ ذخیره شد");
      window.setTimeout(() => setOkMsg(""), 2200);
      void load({ soft: true });
    } catch {
      setError("ذخیره انجام نشد");
    } finally {
      setSaving(false);
    }
  }

  const maxDaily = Math.max(1, ...daily.map((d) => d.buys + d.uses));

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="شاپ کارت‌های کمکی"
        subtitle="قیمت، فعال/غیرفعال، هدیه شروع، و گزارش خرید/مصرف"
        action={
          <Link
            href="/prototype/shop"
            className="rounded-xl border border-border/60 bg-elevated/40 px-3 py-2 text-[11px] font-black text-secondary"
          >
            مشاهده شاپ بازیکن
          </Link>
        }
      />

      <AdminGuide
        summary="کارت‌های رد سؤال، حذف گزینه و جان اضافه با سکه فروخته می‌شوند و در سولو مصرف می‌گردند."
        steps={[
          "قیمت ۰ یعنی آن کارت از فروش خارج است؛ موجودی قبلی بازیکن می‌ماند.",
          "سوئیچ شاپ کل خرید را قطع می‌کند بدون دست زدن به موجودی‌ها.",
          "گزارش‌ها از لحظهٔ فعال شدن دفتر رویداد ثبت می‌شوند (خرید و مصرف).",
          "هدیه شروع فقط برای حساب‌های جدید معنا دارد؛ پیش‌فرض فیلد User است.",
        ]}
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {loading ? (
        <AdminSkeleton rows={6} />
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="درآمد سکه"
              value={summary?.coinRevenue ?? 0}
              hint={`${faNum(summary?.windowDays ?? 0)} روز`}
              tone="text-coin"
            />
            <MetricCard
              label="خرید"
              value={summary?.purchases ?? 0}
              hint={`${faNum(summary?.buyers ?? 0)} خریدار`}
              tone="text-primary"
            />
            <MetricCard
              label="مصرف"
              value={summary?.uses ?? 0}
              hint={`نرخ ${faNum(summary?.useRate ?? 0)}٪`}
              tone="text-xp"
            />
            <MetricCard
              label="موجودی کل"
              value={summary?.inventoryHeld ?? 0}
              hint={`${faNum(summary?.users ?? 0)} کاربر فعال`}
              tone="text-secondary"
            />
          </div>

          <AdminPanel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-text">تنظیمات</h2>
              <div className="flex items-center gap-2">
                {dirty ? <AdminBadge tone="warn">ذخیره‌نشده</AdminBadge> : null}
                <AdminButton type="button" disabled={!dirty || saving} onClick={() => void save()}>
                  {saving ? "…" : "ذخیره"}
                </AdminButton>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-[12px] font-black text-text">
                <input
                  type="checkbox"
                  checked={settings.shopEnabled}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, shopEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                شاپ فعال
              </label>
              {!settings.shopEnabled ? <AdminBadge tone="warn">خرید بسته است</AdminBadge> : null}
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <AdminLabel label="قیمت رد سؤال (سکه)">
                <AdminInput
                  type="number"
                  min={0}
                  max={500}
                  value={String(settings.shopSkipCoinCost)}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      shopSkipCoinCost: Number(e.target.value) || 0,
                    }))
                  }
                />
              </AdminLabel>
              <AdminLabel label="قیمت حذف دو گزینه">
                <AdminInput
                  type="number"
                  min={0}
                  max={500}
                  value={String(settings.shopEliminateCoinCost)}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      shopEliminateCoinCost: Number(e.target.value) || 0,
                    }))
                  }
                />
              </AdminLabel>
              <AdminLabel label="قیمت جان اضافه">
                <AdminInput
                  type="number"
                  min={0}
                  max={500}
                  value={String(settings.shopExtraLifeCoinCost)}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      shopExtraLifeCoinCost: Number(e.target.value) || 0,
                    }))
                  }
                />
              </AdminLabel>
            </div>

            <p className="text-[11px] font-bold text-secondary">هدیه شروع حساب جدید</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <AdminLabel label="رد سؤال">
                <AdminInput
                  type="number"
                  min={0}
                  max={20}
                  value={String(settings.shopStarterSkip)}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      shopStarterSkip: Number(e.target.value) || 0,
                    }))
                  }
                />
              </AdminLabel>
              <AdminLabel label="حذف گزینه">
                <AdminInput
                  type="number"
                  min={0}
                  max={20}
                  value={String(settings.shopStarterEliminate)}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      shopStarterEliminate: Number(e.target.value) || 0,
                    }))
                  }
                />
              </AdminLabel>
              <AdminLabel label="جان اضافه">
                <AdminInput
                  type="number"
                  min={0}
                  max={20}
                  value={String(settings.shopStarterExtraLife)}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      shopStarterExtraLife: Number(e.target.value) || 0,
                    }))
                  }
                />
              </AdminLabel>
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-text">وضعیت هر کارت</h2>
              <AdminSelect
                value={days}
                onChange={(e) => setDays(e.target.value)}
                aria-label="بازه گزارش"
                className="max-w-[8rem]"
              >
                <option value="7">۷ روز</option>
                <option value="14">۱۴ روز</option>
                <option value="30">۳۰ روز</option>
                <option value="90">۹۰ روز</option>
              </AdminSelect>
            </div>

            {byKind.length === 0 ? (
              <ul>
                <AdminEmpty>هنوز رویدادی نیست</AdminEmpty>
              </ul>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-right text-[12px]">
                  <thead>
                    <tr className="border-b border-border/50 text-[10px] font-black text-secondary">
                      <th className="px-2 py-2">کارت</th>
                      <th className="px-2 py-2">قیمت</th>
                      <th className="px-2 py-2">خرید</th>
                      <th className="px-2 py-2">مصرف</th>
                      <th className="px-2 py-2">نرخ مصرف</th>
                      <th className="px-2 py-2">درآمد</th>
                      <th className="px-2 py-2">موجودی</th>
                      <th className="px-2 py-2">دارنده</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byKind.map((row) => (
                      <tr key={row.kind} className="border-b border-border/30">
                        <td className="px-2 py-2.5 font-black text-text">
                          {row.titleFa}
                          {!row.buyable ? (
                            <span className="mr-2 text-[9px] font-bold text-coin">غیرفعال</span>
                          ) : null}
                        </td>
                        <td className="px-2 py-2.5 font-bold tabular-nums text-coin">
                          {faNum(row.coinCost)}
                        </td>
                        <td className="px-2 py-2.5 font-bold tabular-nums">{faNum(row.bought)}</td>
                        <td className="px-2 py-2.5 font-bold tabular-nums">{faNum(row.used)}</td>
                        <td className="px-2 py-2.5 font-bold tabular-nums text-primary">
                          {faNum(row.useRate)}٪
                        </td>
                        <td className="px-2 py-2.5 font-bold tabular-nums text-coin">
                          {faNum(row.coinRevenue)}
                        </td>
                        <td className="px-2 py-2.5 font-bold tabular-nums">
                          {faNum(row.inventoryHeld)}
                        </td>
                        <td className="px-2 py-2.5 font-bold tabular-nums">{faNum(row.holders)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminPanel>

          <AdminPanel className="space-y-2">
            <h2 className="text-sm font-black text-text">روند روزانه</h2>
            {daily.length === 0 ? (
              <ul>
                <AdminEmpty>داده‌ای نیست</AdminEmpty>
              </ul>
            ) : (
              <div className="space-y-1.5">
                {daily.slice(-14).map((d) => {
                  const total = d.buys + d.uses;
                  const pct = Math.round((total / maxDaily) * 100);
                  return (
                    <div
                      key={d.day}
                      className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2"
                    >
                      <span className="text-[10px] font-bold tabular-nums text-secondary">
                        {d.day.slice(5)}
                      </span>
                      <div className="h-2 overflow-hidden rounded-full bg-elevated/60">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-primary to-coin"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-black tabular-nums text-secondary">
                        خ{faNum(d.buys)} · م{faNum(d.uses)} · {faNum(d.coin)}س
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </AdminPanel>

          <AdminPanel className="space-y-2">
            <h2 className="text-sm font-black text-text">آخرین رویدادها</h2>
            {recent.length === 0 ? (
              <ul>
                <AdminEmpty>هنوز خریدی/مصرفی ثبت نشده</AdminEmpty>
              </ul>
            ) : (
              <ul className="divide-y divide-border/30">
                {recent.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12px]"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-text">
                        {ACTION_FA[ev.action] ?? ev.action}
                        <span className="mx-1 text-secondary">·</span>
                        {KIND_FA[ev.kind] ?? ev.kind}
                        {ev.qty > 1 ? (
                          <span className="mr-1 text-coin"> ×{faNum(ev.qty)}</span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] font-bold text-secondary">
                        {ev.displayName || ev.phone}
                      </div>
                    </div>
                    <div className="shrink-0 text-left text-[10px] font-bold text-secondary">
                      {ev.coinSpent > 0 ? (
                        <div className="font-black text-coin">{faNum(ev.coinSpent)} سکه</div>
                      ) : null}
                      <div className="tabular-nums">
                        {new Date(ev.createdAt).toLocaleString("fa-IR")}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </AdminPanel>
        </>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number;
  hint?: string;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-border/50 bg-elevated/30 px-3.5 py-3">
      <div className="text-[10px] font-black text-secondary">{label}</div>
      <div className={`mt-1 text-xl font-black tabular-nums ${tone}`}>{faNum(value)}</div>
      {hint ? <div className="mt-0.5 text-[10px] font-bold text-secondary">{hint}</div> : null}
    </div>
  );
}
