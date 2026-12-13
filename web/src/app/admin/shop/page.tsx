"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminInput,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";
import {
  adminGet,
  adminJson,
  invalidateAdminCache,
  peekAdminCache,
} from "@/lib/admin-client";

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
  ADMIN_ADJUST: "تعدیل",
};

const KIND_FA: Record<string, string> = {
  skip: "رد سؤال",
  eliminate: "حذف گزینه",
  extra_life: "جان اضافه",
};

const PRICE_KEYS: {
  kind: string;
  titleFa: string;
  blurb: string;
  priceKey: keyof Settings;
  starterKey: keyof Settings;
  accent: string;
}[] = [
  {
    kind: "skip",
    titleFa: "رد کردن سؤال",
    blurb: "بدون جریمه برو بعدی",
    priceKey: "shopSkipCoinCost",
    starterKey: "shopStarterSkip",
    accent: "text-primary",
  },
  {
    kind: "eliminate",
    titleFa: "حذف دو گزینه",
    blurb: "دو گزینه غلط حذف می‌شود",
    priceKey: "shopEliminateCoinCost",
    starterKey: "shopStarterEliminate",
    accent: "text-coin",
  },
  {
    kind: "extra_life",
    titleFa: "جان اضافه",
    blurb: "برای بقا / استریک",
    priceKey: "shopExtraLifeCoinCost",
    starterKey: "shopStarterExtraLife",
    accent: "text-xp",
  },
];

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

type ShopRes = {
  ok?: boolean;
  error?: string;
  settings?: Settings;
  summary?: Summary;
  byKind?: KindStat[];
  daily?: Daily[];
  recent?: Recent[];
};

function shopUrl(days: string) {
  return `/api/admin/shop?days=${encodeURIComponent(days)}`;
}

export default function AdminShopPage() {
  const [days, setDays] = useState("30");
  const boot = peekAdminCache<ShopRes>(shopUrl("30"));
  const [settings, setSettings] = useState<Settings>(boot?.settings ?? emptySettings());
  const [baseline, setBaseline] = useState<Settings>(boot?.settings ?? emptySettings());
  const [summary, setSummary] = useState<Summary | null>(boot?.summary ?? null);
  const [byKind, setByKind] = useState<KindStat[]>(boot?.byKind ?? []);
  const [daily, setDaily] = useState<Daily[]>(boot?.daily ?? []);
  const [recent, setRecent] = useState<Recent[]>(boot?.recent ?? []);
  const [loading, setLoading] = useState(!boot?.settings);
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
    async (opts?: { soft?: boolean; bust?: boolean }) => {
      const url = shopUrl(days);
      const has = Boolean(peekAdminCache<ShopRes>(url)?.settings);
      if (!opts?.soft && !has) setLoading(true);
      try {
        const data = await adminGet<ShopRes>(url, { bust: opts?.bust ?? has });
        if (!data.ok) {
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
        if (!has) setError("اتصال برقرار نشد");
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
      const data = await adminJson<{ ok?: boolean; error?: string; settings?: Settings }>(
        "/api/admin/shop",
        { method: "PATCH", body: JSON.stringify(settings) },
      );
      if (!data.ok || !data.settings) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      invalidateAdminCache("/api/admin/shop");
      setSettings(data.settings);
      setBaseline(data.settings);
      setOkMsg("ذخیره شد");
      window.setTimeout(() => setOkMsg(""), 2200);
      void load({ soft: true, bust: true });
    } catch {
      setError("ذخیره انجام نشد");
    } finally {
      setSaving(false);
    }
  }

  const items =
    byKind.length > 0
      ? byKind
      : PRICE_KEYS.map((p) => ({
          kind: p.kind,
          titleFa: p.titleFa,
          coinCost: Number(settings[p.priceKey]) || 0,
          buyable: settings.shopEnabled && Number(settings[p.priceKey]) > 0,
          bought: 0,
          used: 0,
          coinRevenue: 0,
          inventoryHeld: 0,
          holders: 0,
          useRate: 0,
        }));

  const activeDays = daily.filter((d) => d.buys > 0 || d.uses > 0);
  const maxDaily = Math.max(1, ...activeDays.map((d) => d.buys + d.uses));
  const hasActivity = activeDays.length > 0 || recent.length > 0;

  return (
    <div className={`space-y-3 ${dirty ? "pb-20" : "pb-8"}`}>
      <AdminPageHeader
        title="شاپ کارت"
        subtitle="آیتم · قیمت · موجودی"
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border/50 bg-[#152032] px-2.5 py-1.5 text-[11px] font-black text-text">
              <input
                type="checkbox"
                checked={settings.shopEnabled}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, shopEnabled: e.target.checked }))
                }
                className="h-3.5 w-3.5 accent-[var(--primary)]"
              />
              فعال
            </label>
            <AdminSelect
              value={days}
              onChange={(e) => setDays(e.target.value)}
              aria-label="بازه"
              className="!w-auto min-w-[6.5rem]"
            >
              <option value="7">۷ روز</option>
              <option value="14">۱۴ روز</option>
              <option value="30">۳۰ روز</option>
              <option value="90">۹۰ روز</option>
            </AdminSelect>
            <Link
              href="/prototype/shop"
              className="rounded-xl border border-border/50 px-2.5 py-1.5 text-[11px] font-black text-secondary hover:border-primary/40 hover:text-primary"
            >
              شاپ بازیکن
            </Link>
          </div>
        }
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {loading ? (
        <AdminSkeleton rows={4} />
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            <Chip>
              درآمد <b className="text-coin">{faNum(summary?.coinRevenue ?? 0)}</b>
            </Chip>
            <Chip>
              خرید <b>{faNum(summary?.purchases ?? 0)}</b>
            </Chip>
            <Chip>
              مصرف <b>{faNum(summary?.uses ?? 0)}</b>
            </Chip>
            <Chip>
              موجودی <b>{faNum(summary?.inventoryHeld ?? 0)}</b>
            </Chip>
            {!settings.shopEnabled ? <AdminBadge tone="warn">خرید بسته</AdminBadge> : null}
            {dirty ? <AdminBadge tone="warn">ذخیره‌نشده</AdminBadge> : null}
          </div>

          <ul className="overflow-hidden divide-y divide-border/30 rounded-2xl border border-border/50 bg-[#152032]">
            {items.map((row) => {
              const meta = PRICE_KEYS.find((p) => p.kind === row.kind)!;
              const price = Number(settings[meta.priceKey]) || 0;
              const starter = Number(settings[meta.starterKey]) || 0;
              const priceDirty = price !== Number(baseline[meta.priceKey]);
              const starterDirty = starter !== Number(baseline[meta.starterKey]);
              const onSale = settings.shopEnabled && price > 0;

              return (
                <li
                  key={row.kind}
                  className={`px-3 py-3 ${onSale ? "" : "opacity-70"} ${
                    priceDirty || starterDirty ? "bg-coin/5" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className={`text-sm font-black ${meta.accent}`}>{row.titleFa}</h3>
                        <AdminBadge tone={onSale ? "ok" : "muted"}>
                          {onSale ? "در فروش" : "خارج"}
                        </AdminBadge>
                      </div>
                      <p className="mt-0.5 text-[10px] font-bold text-secondary">{meta.blurb}</p>
                      <p className="mt-1.5 text-[10px] font-bold tabular-nums text-secondary">
                        <span className="text-text">موجودی {faNum(row.inventoryHeld)}</span>
                        <span className="mx-1 opacity-30">·</span>
                        دارنده {faNum(row.holders)}
                        <span className="mx-1 opacity-30">·</span>
                        خرید {faNum(row.bought)}
                        <span className="mx-1 opacity-30">·</span>
                        مصرف {faNum(row.used)}
                        {row.bought > 0 ? (
                          <>
                            <span className="mx-1 opacity-30">·</span>
                            <span className="text-primary">{faNum(row.useRate)}٪</span>
                          </>
                        ) : null}
                        {row.coinRevenue > 0 ? (
                          <>
                            <span className="mx-1 opacity-30">·</span>
                            <span className="text-coin">{faNum(row.coinRevenue)} سکه</span>
                          </>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-end gap-2">
                      <label className="block w-[5.5rem]">
                        <span className="mb-0.5 flex items-center gap-1 text-[9px] font-black text-secondary">
                          {priceDirty ? <span className="h-1.5 w-1.5 rounded-full bg-coin" /> : null}
                          قیمت
                        </span>
                        <AdminInput
                          type="number"
                          min={0}
                          max={500}
                          value={String(price)}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              [meta.priceKey]: Number(e.target.value) || 0,
                            }))
                          }
                          className="!py-1.5 text-center text-sm font-black tabular-nums"
                          aria-label={`قیمت ${row.titleFa}`}
                        />
                      </label>
                      <label className="block w-[4.5rem]">
                        <span className="mb-0.5 flex items-center gap-1 text-[9px] font-black text-secondary">
                          {starterDirty ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-coin" />
                          ) : null}
                          هدیه
                        </span>
                        <AdminInput
                          type="number"
                          min={0}
                          max={20}
                          value={String(starter)}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              [meta.starterKey]: Number(e.target.value) || 0,
                            }))
                          }
                          className="!py-1.5 text-center text-sm font-black tabular-nums"
                          aria-label={`هدیه ${row.titleFa}`}
                        />
                      </label>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="text-[10px] font-bold text-secondary">
            قیمت ۰ = خارج از فروش · موجودی بازیکن‌ها حفظ می‌شود · هدیه فقط حساب جدید
          </p>

          {hasActivity ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {activeDays.length > 0 ? (
                <AdminPanel className="space-y-2 !p-3">
                  <h2 className="text-[11px] font-black text-secondary">روند روزانه</h2>
                  <div className="space-y-1.5">
                    {activeDays.slice(-10).map((d) => {
                      const total = d.buys + d.uses;
                      const pct = Math.round((total / maxDaily) * 100);
                      return (
                        <div
                          key={d.day}
                          className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-2"
                        >
                          <span className="text-[10px] font-bold tabular-nums text-secondary">
                            {d.day.slice(5)}
                          </span>
                          <div className="h-1.5 overflow-hidden rounded-full bg-elevated/60">
                            <div
                              className="h-full rounded-full bg-gradient-to-l from-primary to-coin"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-black tabular-nums text-secondary">
                            خ{faNum(d.buys)} · م{faNum(d.uses)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </AdminPanel>
              ) : null}

              {recent.length > 0 ? (
                <AdminPanel className="!p-0 overflow-hidden">
                  <div className="border-b border-border/40 px-3 py-2">
                    <h2 className="text-[11px] font-black text-secondary">آخرین رویدادها</h2>
                  </div>
                  <ul className="divide-y divide-border/30">
                    {recent.slice(0, 10).map((ev) => (
                      <li
                        key={ev.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-text">
                            {ACTION_FA[ev.action] ?? ev.action}
                            <span className="mx-1 opacity-40">·</span>
                            {KIND_FA[ev.kind] ?? ev.kind}
                            {ev.qty > 1 ? (
                              <span className="mr-1 text-coin"> ×{faNum(ev.qty)}</span>
                            ) : null}
                          </div>
                          <div className="truncate text-[10px] font-bold text-secondary">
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
                </AdminPanel>
              ) : null}
            </div>
          ) : (
            <p className="rounded-xl border border-border/40 bg-[#152032]/60 px-3 py-2.5 text-[11px] font-bold text-secondary">
              هنوز خرید یا مصرفی در این بازه ثبت نشده — آیتم‌ها و موجودی بالا را ببین.
            </p>
          )}
        </>
      )}

      {dirty ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border/50 bg-[#0b1220]/95 px-4 py-3 backdrop-blur md:ps-[calc(var(--admin-sidebar,15rem)+1rem)]">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-coin">تغییرات ذخیره‌نشده</span>
            <div className="flex gap-2">
              <AdminButton
                type="button"
                variant="ghost"
                className="!px-3 !py-1.5 text-[11px]"
                onClick={() => setSettings(baseline)}
              >
                لغو
              </AdminButton>
              <AdminButton
                type="button"
                disabled={saving}
                className="!px-4 !py-1.5 text-[11px]"
                onClick={() => void save()}
              >
                {saving ? "…" : "ذخیره"}
              </AdminButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary [&_b]:font-black [&_b]:text-text">
      {children}
    </span>
  );
}
