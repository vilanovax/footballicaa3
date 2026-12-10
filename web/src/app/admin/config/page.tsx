"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminGuide,
  AdminInput,
  AdminLabel,
  AdminPageHeader,
  AdminPanel,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";

type VaultTierRow = {
  level: number;
  capacity: number;
  upgradeCost: number;
  nameFa?: string;
  accent?: string;
};

type Config = {
  secondPlayerDeadlineHours: number;
  maxActiveDuelsBase: number;
  maxActiveDuelsPer10Levels: number;
  maxActiveDuelsCap: number;
  friendlyBotAfterSeconds: number;
  rankedBotEnabled: boolean;
  ticTacToeEnabled: boolean;
  botEasyAccuracyPct: number;
  botFairAccuracyPct: number;
  botHardAccuracyPct: number;
  botFairMinLevel: number;
  botHardMinLevel: number;
  botFairMinRating: number;
  botHardMinRating: number;
  soloXpBase: number;
  soloXpPerCorrect: number;
  soloCoinBase: number;
  soloCoinPerCorrect: number;
  soloMoneyBase: number;
  soloMoneyPerCorrect: number;
  duelXpBase: number;
  duelXpPerCorrect: number;
  duelCoinBase: number;
  duelCoinPerCorrect: number;
  duelMoneyBase: number;
  duelMoneyPerCorrect: number;
  rankedFanWin: number;
  rankedFanDraw: number;
  rankedFanLoss: number;
  rankedXpBonus: number;
  rankedCoinBonus: number;
  eloK: number;
  eloProvisionalK: number;
  eloProvisionalGames: number;
  xpPerLevel: number;
  vaultTiers: VaultTierRow[];
  vaultTiersFull?: VaultTierRow[];
  otpDevCode?: string;
  otpDevCodeSet?: boolean;
  isProduction?: boolean;
  updatedAt?: string;
};

type TabId = "duel" | "solo" | "duelReward" | "ranked" | "economy" | "dev";

const TABS: { id: TabId; label: string; keys: (keyof Config)[] }[] = [
  {
    id: "duel",
    label: "دوئل و بات",
    keys: [
      "secondPlayerDeadlineHours",
      "maxActiveDuelsBase",
      "maxActiveDuelsPer10Levels",
      "maxActiveDuelsCap",
      "friendlyBotAfterSeconds",
      "rankedBotEnabled",
      "botEasyAccuracyPct",
      "botFairAccuracyPct",
      "botHardAccuracyPct",
      "botFairMinLevel",
      "botHardMinLevel",
      "botFairMinRating",
      "botHardMinRating",
    ],
  },
  {
    id: "solo",
    label: "پاداش Solo",
    keys: [
      "soloXpBase",
      "soloXpPerCorrect",
      "soloCoinBase",
      "soloCoinPerCorrect",
      "soloMoneyBase",
      "soloMoneyPerCorrect",
    ],
  },
  {
    id: "duelReward",
    label: "پاداش Duel",
    keys: [
      "duelXpBase",
      "duelXpPerCorrect",
      "duelCoinBase",
      "duelCoinPerCorrect",
      "duelMoneyBase",
      "duelMoneyPerCorrect",
    ],
  },
  {
    id: "ranked",
    label: "رنکد و Elo",
    keys: [
      "rankedXpBonus",
      "rankedCoinBonus",
      "rankedFanWin",
      "rankedFanDraw",
      "rankedFanLoss",
      "eloK",
      "eloProvisionalK",
      "eloProvisionalGames",
    ],
  },
  {
    id: "economy",
    label: "اقتصاد و پیشرفت",
    keys: ["xpPerLevel", "vaultTiers"],
  },
  {
    id: "dev",
    label: "توسعه",
    keys: ["otpDevCode"],
  },
];

const ALL_SAVE_KEYS: (keyof Config)[] = TABS.flatMap((t) => t.keys).filter(
  (k) => k !== "otpDevCode" && k !== "vaultTiers",
) as (keyof Config)[];

function vaultTiersEqual(a: VaultTierRow[] | undefined, b: VaultTierRow[] | undefined) {
  const norm = (rows: VaultTierRow[] | undefined) =>
    JSON.stringify(
      (rows ?? []).map((r) => ({
        level: r.level,
        capacity: r.capacity,
        upgradeCost: r.upgradeCost,
      })),
    );
  return norm(a) === norm(b);
}

function duelCapForLevel(
  level: number,
  cfg: Pick<Config, "maxActiveDuelsBase" | "maxActiveDuelsPer10Levels" | "maxActiveDuelsCap">,
) {
  const bonus = Math.floor(Math.max(0, level - 1) / 10) * cfg.maxActiveDuelsPer10Levels;
  return Math.min(cfg.maxActiveDuelsCap, cfg.maxActiveDuelsBase + bonus);
}

function rewardPreview(base: number, per: number, correct: number) {
  return base + correct * per;
}

function NumField({
  label,
  value,
  dirty,
  min = 0,
  max,
  onChange,
  compact,
}: {
  label: string;
  value: number;
  dirty?: boolean;
  min?: number;
  max?: number;
  onChange: (n: number) => void;
  compact?: boolean;
}) {
  function step(delta: number) {
    const next = Math.floor(value) + delta;
    const clamped = Math.max(min, max !== undefined ? Math.min(max, next) : next);
    onChange(clamped);
  }

  return (
    <div className={compact ? "" : "space-y-1"}>
      {label ? (
        <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-secondary">
          {dirty ? <span className="h-1.5 w-1.5 rounded-full bg-coin" /> : null}
          {label}
        </div>
      ) : dirty ? (
        <span className="mb-1 inline-block h-1.5 w-1.5 rounded-full bg-coin" />
      ) : null}
      <div
        className={`flex items-stretch overflow-hidden rounded-xl border bg-[#0f1824] ${
          dirty ? "border-coin/50" : "border-border/60"
        }`}
      >
        <button
          type="button"
          onClick={() => step(-1)}
          className="w-9 shrink-0 text-sm font-black text-secondary transition hover:bg-elevated/50 hover:text-text"
          aria-label="کاهش"
        >
          −
        </button>
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(n);
          }}
          className="min-w-0 flex-1 border-x border-border/40 bg-transparent px-2 py-2 text-center text-sm font-black tabular-nums text-text outline-none"
        />
        <button
          type="button"
          onClick={() => step(1)}
          className="w-9 shrink-0 text-sm font-black text-secondary transition hover:bg-elevated/50 hover:text-text"
          aria-label="افزایش"
        >
          +
        </button>
      </div>
    </div>
  );
}

function RewardMatrix({
  title,
  config,
  dirtyKeys,
  setNum,
  baseKeys,
  correctSample,
}: {
  title: string;
  config: Config;
  dirtyKeys: Set<string>;
  setNum: (key: keyof Config, n: number) => void;
  baseKeys: {
    xpBase: keyof Config;
    xpPer: keyof Config;
    coinBase: keyof Config;
    coinPer: keyof Config;
    moneyBase: keyof Config;
    moneyPer: keyof Config;
  };
  correctSample: number;
}) {
  const rows = [
    { name: "XP", tone: "text-xp", base: baseKeys.xpBase, per: baseKeys.xpPer },
    { name: "سکه", tone: "text-coin", base: baseKeys.coinBase, per: baseKeys.coinPer },
    { name: "پول", tone: "text-money", base: baseKeys.moneyBase, per: baseKeys.moneyPer },
  ] as const;

  return (
    <AdminPanel className="space-y-3 !p-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-text">{title}</h2>
          <p className="mt-0.5 text-[10px] font-bold text-secondary">
            پاداش = پایه + (درست × هر درست)
          </p>
        </div>
        <div className="rounded-lg border border-border/40 bg-[#0f1824] px-2.5 py-1.5 text-[10px] font-bold text-secondary">
          نمونه با {faNum(correctSample)} درست
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem] border-collapse text-sm">
          <thead>
            <tr className="text-[10px] font-black text-secondary">
              <th className="px-2 py-2 text-right font-black">منبع</th>
              <th className="px-2 py-2 text-center font-black">پایه</th>
              <th className="px-2 py-2 text-center font-black">هر درست</th>
              <th className="px-2 py-2 text-center font-black">مجموع نمونه</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const base = Number(config[r.base] ?? 0);
              const per = Number(config[r.per] ?? 0);
              return (
                <tr key={r.name} className="border-t border-border/30">
                  <td className={`px-2 py-2.5 font-black ${r.tone}`}>{r.name}</td>
                  <td className="px-2 py-2">
                    <NumField
                      label=""
                      compact
                      value={base}
                      dirty={dirtyKeys.has(r.base)}
                      onChange={(n) => setNum(r.base, n)}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <NumField
                      label=""
                      compact
                      value={per}
                      dirty={dirtyKeys.has(r.per)}
                      onChange={(n) => setNum(r.per, n)}
                    />
                  </td>
                  <td className="px-2 py-2 text-center">
                    <span className={`text-base font-black tabular-nums ${r.tone}`}>
                      {faNum(rewardPreview(base, per, correctSample))}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </AdminPanel>
  );
}

export default function AdminConfigPage() {
  const [config, setConfig] = useState<Config | null>(null);
  const [savedConfig, setSavedConfig] = useState<Config | null>(null);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabId>("duel");
  const [previewLevel, setPreviewLevel] = useState(11);
  const [correctSample, setCorrectSample] = useState(7);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/config");
      const data = (await res.json()) as { ok?: boolean; error?: string; config?: Config };
      if (!res.ok || !data.ok || !data.config) {
        setError(data.error || "بارگذاری تنظیمات ناموفق");
        return;
      }
      setError("");
      const cfg = {
        ...data.config,
        xpPerLevel: data.config.xpPerLevel ?? 500,
        vaultTiers: data.config.vaultTiers ?? [],
      };
      setConfig(cfg);
      setSavedConfig(cfg);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirtyKeys = useMemo(() => {
    if (!config || !savedConfig) return new Set<string>();
    const set = new Set<string>();
    for (const k of [...ALL_SAVE_KEYS, "otpDevCode"] as (keyof Config)[]) {
      if (config[k] !== savedConfig[k]) set.add(k);
    }
    if (!vaultTiersEqual(config.vaultTiers, savedConfig.vaultTiers)) {
      set.add("vaultTiers");
    }
    return set;
  }, [config, savedConfig]);

  const dirty = dirtyKeys.size > 0;

  const tabDirtyCount = useMemo(() => {
    const map: Record<TabId, number> = {
      duel: 0,
      solo: 0,
      duelReward: 0,
      ranked: 0,
      economy: 0,
      dev: 0,
    };
    for (const t of TABS) {
      map[t.id] = t.keys.filter((k) => dirtyKeys.has(k)).length;
    }
    return map;
  }, [dirtyKeys]);

  const validationError = useMemo(() => {
    if (!config) return "";
    if (config.maxActiveDuelsCap < config.maxActiveDuelsBase) {
      return "سقف نهایی نباید کمتر از سقف پایه باشد";
    }
    if (
      config.otpDevCode !== undefined &&
      config.otpDevCode !== "" &&
      !/^\d{6}$/.test(config.otpDevCode)
    ) {
      return "OTP dev باید دقیقاً ۶ رقم باشد";
    }
    if (config.secondPlayerDeadlineHours < 1 || config.secondPlayerDeadlineHours > 168) {
      return "مهلت نفر دوم باید بین ۱ تا ۱۶۸ ساعت باشد";
    }
    if (config.friendlyBotAfterSeconds < 5 || config.friendlyBotAfterSeconds > 600) {
      return "زمان بات Friendly باید بین ۵ تا ۶۰۰ ثانیه باشد";
    }
    if (config.botHardMinLevel < config.botFairMinLevel) {
      return "آستانه سطح HARD نباید کمتر از FAIR باشد";
    }
    if (config.botHardMinRating < config.botFairMinRating) {
      return "آستانه ریتینگ HARD نباید کمتر از FAIR باشد";
    }
    if (
      config.botEasyAccuracyPct > config.botFairAccuracyPct ||
      config.botFairAccuracyPct > config.botHardAccuracyPct
    ) {
      return "دقت بات باید Easy ≤ Fair ≤ Hard باشد";
    }
    for (const [label, v] of [
      ["Easy", config.botEasyAccuracyPct],
      ["Fair", config.botFairAccuracyPct],
      ["Hard", config.botHardAccuracyPct],
    ] as const) {
      if (!Number.isFinite(v) || v < 20 || v > 95) {
        return `دقت ${label} باید بین ۲۰ تا ۹۵ باشد`;
      }
    }
    if (!Number.isFinite(config.xpPerLevel) || config.xpPerLevel < 1 || config.xpPerLevel > 100_000) {
      return "XP هر سطح باید بین ۱ تا ۱۰۰۰۰۰ باشد";
    }
    const tiers = config.vaultTiers ?? [];
    if (tiers.length !== 5) return "باید دقیقاً ۵ سطح گاوصندوق تعریف شود";
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i]!;
      if (!Number.isFinite(t.capacity) || t.capacity < 0 || t.capacity > 10_000_000) {
        return `ظرفیت سطح ${t.level} نامعتبر است`;
      }
      if (!Number.isFinite(t.upgradeCost) || t.upgradeCost < 0 || t.upgradeCost > 10_000_000) {
        return `هزینه ارتقا سطح ${t.level} نامعتبر است`;
      }
      if (t.level === 1 && t.upgradeCost !== 0) {
        return "هزینه ارتقا سطح ۱ باید ۰ باشد";
      }
      if (i > 0 && t.capacity < tiers[i - 1]!.capacity) {
        return `ظرفیت سطح ${t.level} نباید کمتر از سطح قبلی باشد`;
      }
    }
    return "";
  }, [config]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function setNum(key: keyof Config, n: number) {
    if (!config) return;
    setConfig({ ...config, [key]: Number.isFinite(n) ? n : config[key] });
  }

  function setVaultTier(level: number, patch: Partial<Pick<VaultTierRow, "capacity" | "upgradeCost">>) {
    if (!config) return;
    setConfig({
      ...config,
      vaultTiers: config.vaultTiers.map((t) =>
        t.level === level
          ? {
              ...t,
              ...patch,
              capacity:
                patch.capacity !== undefined && Number.isFinite(patch.capacity)
                  ? Math.max(0, Math.floor(patch.capacity))
                  : t.capacity,
              upgradeCost:
                patch.upgradeCost !== undefined && Number.isFinite(patch.upgradeCost)
                  ? Math.max(0, Math.floor(patch.upgradeCost))
                  : t.upgradeCost,
            }
          : t,
      ),
    });
  }

  async function save() {
    if (!config || validationError) return;
    setBusy(true);
    setOkMsg("");
    try {
      const payload: Record<string, unknown> = {
        rankedBotEnabled: config.rankedBotEnabled,
        ticTacToeEnabled: Boolean(config.ticTacToeEnabled),
        vaultTiers: config.vaultTiers.map((t) => ({
          level: t.level,
          capacity: t.capacity,
          upgradeCost: t.upgradeCost,
        })),
      };
      for (const k of ALL_SAVE_KEYS) {
        payload[k] = config[k];
      }
      if (!config.isProduction && typeof config.otpDevCode === "string") {
        payload.otpDevCode = config.otpDevCode;
      }
      const res = await fetch("/api/admin/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; config?: Config };
      if (!res.ok || !data.ok || !data.config) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      setConfig(data.config);
      setSavedConfig(data.config);
      setOkMsg("تنظیمات ذخیره شد");
      setError("");
    } finally {
      setBusy(false);
    }
  }

  async function resetDefaults() {
    if (!window.confirm("بازنشانی همه تنظیمات به مقادیر پیش‌فرض؟")) return;
    setBusy(true);
    setOkMsg("");
    try {
      const res = await fetch("/api/admin/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetDefaults: true }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; config?: Config };
      if (!res.ok || !data.ok || !data.config) {
        setError(data.error || "بازنشانی ناموفق");
        return;
      }
      setConfig(data.config);
      setSavedConfig(data.config);
      setOkMsg("به پیش‌فرض برگشت");
      setError("");
    } finally {
      setBusy(false);
    }
  }

  const visibleTabs = useMemo(
    () => TABS.filter((t) => t.id !== "dev" || !config?.isProduction),
    [config?.isProduction],
  );

  if (loading && !config) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="تنظیمات بازی" subtitle="بارگذاری…" />
        <AdminSkeleton rows={3} />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-28">
      <AdminPageHeader
        title="تنظیمات بازی"
        subtitle="بخش‌ها را جدا ویرایش کن · ذخیره یک‌جا"
        action={
          config?.updatedAt ? (
            <span className="text-[11px] font-bold text-secondary">
              آخرین ذخیره: {new Date(config.updatedAt).toLocaleString("fa-IR")}
            </span>
          ) : null
        }
      />

      <AdminGuide
        summary="تنظیمات بازی را بخش‌به‌بخش عوض کن؛ ذخیره از نوار پایین همه تغییرات را یک‌جا می‌نویسد."
        steps={[
          "تب‌ها: دوئل و بات، پاداش Solo، پاداش Duel، رنکد و Elo، اقتصاد و پیشرفت، توسعه.",
          "اقتصاد: XP هر سطح + ظرفیت و هزینه ارتقای ۵ سطح گاوصندوق.",
          "اعداد را با +/− یا تایپ عوض کن؛ نقطه زرد یعنی فیلد نسبت به آخرین ذخیره فرق دارد.",
          "وقتی کار تمام شد «ذخیره» بزن؛ «لغو» تغییرات را برمی‌گرداند و «پیش‌فرض» همه را ریست می‌کند.",
        ]}
      />

      <div className="flex flex-wrap items-center gap-2">
        <AdminBadge tone={config?.isProduction ? "danger" : "info"}>
          {config?.isProduction ? "production" : "development"}
        </AdminBadge>
        {dirty ? (
          <AdminBadge tone="warn">{faNum(dirtyKeys.size)} تغییر ذخیره‌نشده</AdminBadge>
        ) : (
          <AdminBadge tone="ok">هم‌گام</AdminBadge>
        )}
        {config?.rankedBotEnabled ? (
          <AdminBadge tone="warn">بات Ranked روشن</AdminBadge>
        ) : null}
      </div>

      <AdminError message={error || validationError} />
      <AdminSuccess message={okMsg} />

      {/* Section tabs */}
      <div className="flex gap-1 overflow-x-auto rounded-2xl border border-border/50 bg-[#121c2a] p-1">
        {visibleTabs.map((t) => {
          const active = tab === t.id;
          const count = tabDirtyCount[t.id];
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative whitespace-nowrap rounded-xl px-3 py-2 text-xs font-black transition ${
                active
                  ? "bg-primary/20 text-primary"
                  : "text-secondary hover:bg-elevated/40 hover:text-text"
              }`}
            >
              {t.label}
              {count > 0 ? (
                <span className="mr-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-coin/20 px-1 text-[9px] text-coin">
                  {faNum(count)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {config ? (
        <>
          {tab === "duel" ? (
            <div className="space-y-3">
              <AdminPanel className="space-y-4 !p-3">
                <h2 className="text-sm font-black text-text">دوئل</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <NumField
                    label="مهلت نفر دوم (ساعت)"
                    value={config.secondPlayerDeadlineHours}
                    dirty={dirtyKeys.has("secondPlayerDeadlineHours")}
                    min={1}
                    max={168}
                    onChange={(n) => setNum("secondPlayerDeadlineHours", n)}
                  />
                  <NumField
                    label="سقف پایه"
                    value={config.maxActiveDuelsBase}
                    dirty={dirtyKeys.has("maxActiveDuelsBase")}
                    min={1}
                    max={50}
                    onChange={(n) => setNum("maxActiveDuelsBase", n)}
                  />
                  <NumField
                    label="افزایش هر ۱۰ لول"
                    value={config.maxActiveDuelsPer10Levels}
                    dirty={dirtyKeys.has("maxActiveDuelsPer10Levels")}
                    min={0}
                    max={20}
                    onChange={(n) => setNum("maxActiveDuelsPer10Levels", n)}
                  />
                  <NumField
                    label="سقف نهایی"
                    value={config.maxActiveDuelsCap}
                    dirty={dirtyKeys.has("maxActiveDuelsCap")}
                    min={1}
                    max={100}
                    onChange={(n) => setNum("maxActiveDuelsCap", n)}
                  />
                </div>

                <div className="rounded-xl border border-border/40 bg-[#0f1824]/80 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-black text-text">پیش‌نمایش سقف</div>
                      <div className="text-[10px] font-bold text-secondary">
                        min(نهایی، پایه + ⌊(لول−۱)/۱۰⌋ × افزایش)
                      </div>
                    </div>
                    <div className="w-24">
                      <NumField
                        label="لول"
                        value={previewLevel}
                        min={1}
                        max={100}
                        onChange={setPreviewLevel}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 11, 21, 31, 51].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setPreviewLevel(lvl)}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black transition ${
                          previewLevel === lvl
                            ? "border-primary/50 bg-primary/15 text-primary"
                            : "border-border/50 text-secondary hover:border-border"
                        }`}
                      >
                        L{faNum(lvl)} → {faNum(duelCapForLevel(lvl, config))}
                      </button>
                    ))}
                    <span className="rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-[11px] font-black text-primary">
                      الان: L{faNum(previewLevel)} → {faNum(duelCapForLevel(previewLevel, config))}
                    </span>
                  </div>
                </div>
              </AdminPanel>

              <AdminPanel className="space-y-3 !p-3">
                <h2 className="text-sm font-black text-text">بات</h2>
                <p className="text-[11px] font-bold leading-relaxed text-secondary">
                  شخصیت بات‌ها در /admin/bots تعریف می‌شوند. اینجا فقط آستانه تیِر و دقت سراسری است.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <NumField
                    label="Friendly بعد از (ثانیه)"
                    value={config.friendlyBotAfterSeconds}
                    dirty={dirtyKeys.has("friendlyBotAfterSeconds")}
                    min={5}
                    max={600}
                    onChange={(n) => setNum("friendlyBotAfterSeconds", n)}
                  />
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition ${
                      config.rankedBotEnabled
                        ? "border-coin/40 bg-coin/10"
                        : "border-border/50 bg-[#0f1824]/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={config.rankedBotEnabled}
                      onChange={(e) =>
                        setConfig({ ...config, rankedBotEnabled: e.target.checked })
                      }
                    />
                    <span>
                      <span className="block text-sm font-black text-text">بات در Ranked</span>
                      <span className="text-[10px] font-bold text-secondary">
                        معمولاً خاموش — فقط تست
                      </span>
                    </span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition ${
                      config.ticTacToeEnabled
                        ? "border-primary/40 bg-primary/10"
                        : "border-border/50 bg-[#0f1824]/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(config.ticTacToeEnabled)}
                      onChange={(e) =>
                        setConfig({ ...config, ticTacToeEnabled: e.target.checked })
                      }
                    />
                    <span>
                      <span className="block text-sm font-black text-text">TicTacToe در دوئل</span>
                      <span className="text-[10px] font-bold text-secondary">
                        خاموش تا جدول منتشرشده آماده شود. کارت جدیدی در Play نیست.
                      </span>
                    </span>
                  </label>
                </div>
                <h3 className="pt-1 text-xs font-black text-text">دقت هدف (%)</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <NumField
                    label="Easy"
                    value={config.botEasyAccuracyPct}
                    dirty={dirtyKeys.has("botEasyAccuracyPct")}
                    min={20}
                    max={95}
                    onChange={(n) => setNum("botEasyAccuracyPct", n)}
                  />
                  <NumField
                    label="Fair"
                    value={config.botFairAccuracyPct}
                    dirty={dirtyKeys.has("botFairAccuracyPct")}
                    min={20}
                    max={95}
                    onChange={(n) => setNum("botFairAccuracyPct", n)}
                  />
                  <NumField
                    label="Hard"
                    value={config.botHardAccuracyPct}
                    dirty={dirtyKeys.has("botHardAccuracyPct")}
                    min={20}
                    max={95}
                    onChange={(n) => setNum("botHardAccuracyPct", n)}
                  />
                </div>
                <h3 className="pt-1 text-xs font-black text-text">آستانه انتخاب تیِر</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <NumField
                    label="Fair از سطح ≥"
                    value={config.botFairMinLevel}
                    dirty={dirtyKeys.has("botFairMinLevel")}
                    min={1}
                    max={100}
                    onChange={(n) => setNum("botFairMinLevel", n)}
                  />
                  <NumField
                    label="Hard از سطح ≥"
                    value={config.botHardMinLevel}
                    dirty={dirtyKeys.has("botHardMinLevel")}
                    min={1}
                    max={100}
                    onChange={(n) => setNum("botHardMinLevel", n)}
                  />
                  <NumField
                    label="Fair از ریتینگ ≥"
                    value={config.botFairMinRating}
                    dirty={dirtyKeys.has("botFairMinRating")}
                    min={0}
                    max={3000}
                    onChange={(n) => setNum("botFairMinRating", n)}
                  />
                  <NumField
                    label="Hard از ریتینگ ≥"
                    value={config.botHardMinRating}
                    dirty={dirtyKeys.has("botHardMinRating")}
                    min={0}
                    max={3000}
                    onChange={(n) => setNum("botHardMinRating", n)}
                  />
                </div>
              </AdminPanel>
            </div>
          ) : null}

          {tab === "solo" || tab === "duelReward" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-secondary">نمونه با چند درست؟</span>
                <div className="w-28">
                  <NumField
                    label=""
                    compact
                    value={correctSample}
                    min={0}
                    max={20}
                    onChange={setCorrectSample}
                  />
                </div>
              </div>
              {tab === "solo" ? (
                <RewardMatrix
                  title="پاداش Solo"
                  config={config}
                  dirtyKeys={dirtyKeys}
                  setNum={setNum}
                  correctSample={correctSample}
                  baseKeys={{
                    xpBase: "soloXpBase",
                    xpPer: "soloXpPerCorrect",
                    coinBase: "soloCoinBase",
                    coinPer: "soloCoinPerCorrect",
                    moneyBase: "soloMoneyBase",
                    moneyPer: "soloMoneyPerCorrect",
                  }}
                />
              ) : (
                <RewardMatrix
                  title="پاداش Duel"
                  config={config}
                  dirtyKeys={dirtyKeys}
                  setNum={setNum}
                  correctSample={correctSample}
                  baseKeys={{
                    xpBase: "duelXpBase",
                    xpPer: "duelXpPerCorrect",
                    coinBase: "duelCoinBase",
                    coinPer: "duelCoinPerCorrect",
                    moneyBase: "duelMoneyBase",
                    moneyPer: "duelMoneyPerCorrect",
                  }}
                />
              )}
            </div>
          ) : null}

          {tab === "ranked" ? (
            <div className="space-y-3">
              <AdminPanel className="space-y-3 !p-3">
                <h2 className="text-sm font-black text-text">بونوس و فن رنکد</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <NumField
                    label="بونوس XP"
                    value={config.rankedXpBonus}
                    dirty={dirtyKeys.has("rankedXpBonus")}
                    onChange={(n) => setNum("rankedXpBonus", n)}
                  />
                  <NumField
                    label="بونوس سکه"
                    value={config.rankedCoinBonus}
                    dirty={dirtyKeys.has("rankedCoinBonus")}
                    onChange={(n) => setNum("rankedCoinBonus", n)}
                  />
                  <NumField
                    label="فن برد"
                    value={config.rankedFanWin}
                    dirty={dirtyKeys.has("rankedFanWin")}
                    onChange={(n) => setNum("rankedFanWin", n)}
                  />
                  <NumField
                    label="فن مساوی"
                    value={config.rankedFanDraw}
                    dirty={dirtyKeys.has("rankedFanDraw")}
                    onChange={(n) => setNum("rankedFanDraw", n)}
                  />
                  <NumField
                    label="فن باخت"
                    value={config.rankedFanLoss}
                    dirty={dirtyKeys.has("rankedFanLoss")}
                    onChange={(n) => setNum("rankedFanLoss", n)}
                  />
                </div>
              </AdminPanel>

              <AdminPanel className="space-y-3 !p-3">
                <h2 className="text-sm font-black text-text">Elo</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <NumField
                    label="K ثابت"
                    value={config.eloK}
                    dirty={dirtyKeys.has("eloK")}
                    min={8}
                    max={64}
                    onChange={(n) => setNum("eloK", n)}
                  />
                  <NumField
                    label="K موقت"
                    value={config.eloProvisionalK}
                    dirty={dirtyKeys.has("eloProvisionalK")}
                    min={8}
                    max={80}
                    onChange={(n) => setNum("eloProvisionalK", n)}
                  />
                  <NumField
                    label="تعداد بازی موقت"
                    value={config.eloProvisionalGames}
                    dirty={dirtyKeys.has("eloProvisionalGames")}
                    min={0}
                    max={100}
                    onChange={(n) => setNum("eloProvisionalGames", n)}
                  />
                </div>
                <p className="text-[10px] font-bold text-secondary">
                  تا {faNum(config.eloProvisionalGames)} بازی اول از K موقت (
                  {faNum(config.eloProvisionalK)}) استفاده می‌شود، بعد K ثابت (
                  {faNum(config.eloK)}).
                </p>
              </AdminPanel>
            </div>
          ) : null}

          {tab === "economy" ? (
            <div className="space-y-3">
              <AdminPanel className="space-y-3 !p-3">
                <h2 className="text-sm font-black text-text">سطح‌بندی با XP</h2>
                <p className="text-[10px] font-bold text-secondary">
                  فرمول: سطح = ۱ + floor(XP ÷ XPهرسطح)
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <NumField
                    label="XP هر سطح"
                    value={config.xpPerLevel}
                    dirty={dirtyKeys.has("xpPerLevel")}
                    min={1}
                    max={100_000}
                    onChange={(n) => setNum("xpPerLevel", n)}
                  />
                  <div className="rounded-xl border border-border/40 bg-[#0f1824] px-3 py-2 sm:col-span-1 lg:col-span-2">
                    <div className="text-[10px] font-bold text-secondary">نمونه</div>
                    <div className="mt-1 text-xs font-black text-text">
                      با {faNum(config.xpPerLevel)} XP → سطح {faNum(2)} · با{" "}
                      {faNum(config.xpPerLevel * 11)} XP → سطح {faNum(12)}
                    </div>
                  </div>
                </div>
              </AdminPanel>

              <AdminPanel className="space-y-3 !p-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-black text-text">گاوصندوق</h2>
                    <p className="mt-0.5 text-[10px] font-bold text-secondary">
                      ظرفیت پول ذخیره‌شده و هزینه ارتقا به سطح بعدی (Money)
                    </p>
                  </div>
                  {dirtyKeys.has("vaultTiers") ? (
                    <AdminBadge tone="warn">تغییر کرده</AdminBadge>
                  ) : null}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[32rem] border-collapse text-sm">
                    <thead>
                      <tr className="text-[10px] font-black text-secondary">
                        <th className="px-2 py-2 text-right font-black">سطح</th>
                        <th className="px-2 py-2 text-center font-black">ظرفیت پول</th>
                        <th className="px-2 py-2 text-center font-black">هزینه ارتقا</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(config.vaultTiersFull ?? config.vaultTiers).map((meta, idx) => {
                        const row = config.vaultTiers.find((t) => t.level === meta.level) ?? meta;
                        const saved = savedConfig?.vaultTiers.find((t) => t.level === row.level);
                        const capDirty = saved ? saved.capacity !== row.capacity : false;
                        const costDirty = saved ? saved.upgradeCost !== row.upgradeCost : false;
                        return (
                          <tr key={row.level} className="border-t border-border/30">
                            <td className="px-2 py-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ background: meta.accent ?? "#8FA3B8" }}
                                />
                                <div>
                                  <div className="text-xs font-black text-text">
                                    {faNum(row.level)}. {meta.nameFa ?? `سطح ${row.level}`}
                                  </div>
                                  {idx === 0 ? (
                                    <div className="text-[9px] font-bold text-secondary">
                                      سطح شروع — هزینه ۰
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                            </td>
                            <td className="px-2 py-2">
                              <NumField
                                label=""
                                compact
                                value={row.capacity}
                                dirty={capDirty}
                                min={0}
                                max={10_000_000}
                                onChange={(n) => setVaultTier(row.level, { capacity: n })}
                              />
                            </td>
                            <td className="px-2 py-2">
                              <NumField
                                label=""
                                compact
                                value={row.upgradeCost}
                                dirty={costDirty}
                                min={0}
                                max={10_000_000}
                                onChange={(n) =>
                                  setVaultTier(row.level, {
                                    upgradeCost: row.level === 1 ? 0 : n,
                                  })
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </AdminPanel>
            </div>
          ) : null}

          {tab === "dev" && !config.isProduction ? (
            <AdminPanel className="space-y-3 !p-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-black text-text">OTP توسعه</h2>
                <AdminBadge tone="info">فقط non-production</AdminBadge>
              </div>
              <AdminLabel label="کد ۶ رقمی">
                <AdminInput
                  value={config.otpDevCode ?? ""}
                  onChange={(e) => setConfig({ ...config, otpDevCode: e.target.value })}
                  dir="ltr"
                  maxLength={6}
                  inputMode="numeric"
                  className={`max-w-xs ${
                    config.otpDevCode && !/^\d{6}$/.test(config.otpDevCode)
                      ? "border-danger/60"
                      : ""
                  }`}
                />
              </AdminLabel>
            </AdminPanel>
          ) : null}
        </>
      ) : null}

      {/* Sticky actions */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/50 bg-[#0b121c]/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 md:pr-56">
          <AdminButton
            disabled={busy || !dirty || Boolean(validationError)}
            onClick={() => void save()}
            className="min-w-[8rem] px-5"
          >
            ذخیره
            {dirty ? ` (${faNum(dirtyKeys.size)})` : ""}
          </AdminButton>
          {dirty && savedConfig ? (
            <AdminButton
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setConfig(savedConfig);
                setOkMsg("");
              }}
            >
              لغو
            </AdminButton>
          ) : null}
          <AdminButton variant="ghost" disabled={busy} onClick={() => void resetDefaults()}>
            پیش‌فرض
          </AdminButton>
          <span className="text-[11px] font-bold text-secondary">
            {validationError
              ? "خطا — ذخیره قفل است"
              : dirty
                ? "تغییرات هنوز ذخیره نشده"
                : "همه‌چیز ذخیره است"}
          </span>
        </div>
      </div>
    </div>
  );
}
