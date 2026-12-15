"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminInput,
  AdminLabel,
  AdminPageHeader,
  AdminPanel,
  AdminSkeleton,
  faNum,
} from "@/components/admin/adminUi";
import { adminGet, peekAdminCache } from "@/lib/admin-client";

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
  higherLowerEnabled: boolean;
  mysteryPlayerSoloEnabled: boolean;
  mysteryPlayerDuelEnabled: boolean;
  mysteryWrongPenalty: number;
  clubPathEnabled: boolean;
  clubMinPool: number;
  clubQuestionCount: number;
  clubMaxWrongs: number;
  shopSkipCoinCost: number;
  shopEliminateCoinCost: number;
  shopExtraLifeCoinCost: number;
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
  friendlyDailyFullCoinMatches: number;
  soloRecordCoinBonus: number;
  visionXpBase: number;
  visionXpPerCorrect: number;
  visionCoinMinCorrect: number;
  visionCoinBase: number;
  visionCoinPerCorrect: number;
  weeklyPodiumCoin1: number;
  weeklyPodiumCoin2: number;
  weeklyPodiumCoin3: number;
  xpPerLevel: number;
  vaultTiers: VaultTierRow[];
  vaultTiersFull?: VaultTierRow[];
  otpDevCode?: string;
  otpDevCodeSet?: boolean;
  isProduction?: boolean;
  updatedAt?: string;
};

type TabId = "duel" | "solo" | "duelReward" | "ranked" | "economy" | "dev";

const TABS: { id: TabId; label: string; hint: string; keys: (keyof Config)[] }[] = [
  {
    id: "duel",
    label: "قوانین",
    hint: "سقف دوئل · مهلت · بات",
    keys: [
      "secondPlayerDeadlineHours",
      "maxActiveDuelsBase",
      "maxActiveDuelsPer10Levels",
      "maxActiveDuelsCap",
      "friendlyBotAfterSeconds",
      "rankedBotEnabled",
      "ticTacToeEnabled",
      "mysteryPlayerDuelEnabled",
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
    hint: "ماتریس پاداش انفرادی · سوییچ مودها",
    keys: [
      "higherLowerEnabled",
      "mysteryPlayerSoloEnabled",
      "mysteryWrongPenalty",
      "clubPathEnabled",
      "clubMinPool",
      "clubQuestionCount",
      "clubMaxWrongs",
      "shopSkipCoinCost",
      "shopEliminateCoinCost",
      "shopExtraLifeCoinCost",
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
    label: "پاداش دوئل",
    hint: "ماتریس پاداش دوئل",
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
    label: "رنکد",
    hint: "بونوس · فن · Elo",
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
    label: "اقتصاد",
    hint: "ضدفارم · ویژه‌ها · سکو · گاوصندوق",
    keys: [
      "friendlyDailyFullCoinMatches",
      "soloRecordCoinBonus",
      "visionXpBase",
      "visionXpPerCorrect",
      "visionCoinMinCorrect",
      "visionCoinBase",
      "visionCoinPerCorrect",
      "weeklyPodiumCoin1",
      "weeklyPodiumCoin2",
      "weeklyPodiumCoin3",
      "xpPerLevel",
      "vaultTiers",
    ],
  },
  {
    id: "dev",
    label: "توسعه",
    hint: "OTP تست",
    keys: ["otpDevCode"],
  },
];

function ToggleCard({
  checked,
  dirty,
  title,
  subtitle,
  tone = "coin",
  onChange,
}: {
  checked: boolean;
  dirty?: boolean;
  title: string;
  subtitle: string;
  tone?: "coin" | "primary";
  onChange: (v: boolean) => void;
}) {
  const on =
    tone === "primary"
      ? "border-primary/45 bg-primary/12"
      : "border-coin/40 bg-coin/10";
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-right transition ${
        checked ? on : "border-border/50 bg-[#0f1824]/55 hover:border-border"
      } ${dirty ? "ring-1 ring-coin/35" : ""}`}
    >
      <span
        className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
          checked ? (tone === "primary" ? "bg-primary" : "bg-coin") : "bg-elevated"
        }`}
        aria-hidden
      >
        <span
          className={`h-4 w-4 rounded-full bg-bg shadow transition ${
            checked ? "ms-auto" : ""
          }`}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-black text-text">{title}</span>
        <span className="mt-0.5 block text-[10px] font-bold leading-snug text-secondary">
          {subtitle}
        </span>
      </span>
    </button>
  );
}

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
    <div className={compact ? "" : "space-y-0.5"}>
      {label ? (
        <div className="mb-0.5 flex items-center gap-1 text-[10px] font-bold text-secondary">
          {dirty ? <span className="h-1.5 w-1.5 rounded-full bg-coin" /> : null}
          {label}
        </div>
      ) : dirty ? (
        <span className="mb-0.5 inline-block h-1.5 w-1.5 rounded-full bg-coin" />
      ) : null}
      <div
        className={`flex h-9 items-stretch overflow-hidden rounded-lg border bg-[#0f1824] ${
          dirty ? "border-coin/50" : "border-border/55"
        }`}
      >
        <button
          type="button"
          onClick={() => step(-1)}
          className="w-7 shrink-0 text-sm font-black text-secondary transition hover:bg-elevated/50 hover:text-text"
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
          className="min-w-0 flex-1 border-x border-border/35 bg-transparent px-1.5 text-center text-sm font-black tabular-nums text-text outline-none"
        />
        <button
          type="button"
          onClick={() => step(1)}
          className="w-7 shrink-0 text-sm font-black text-secondary transition hover:bg-elevated/50 hover:text-text"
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
    <AdminPanel className="space-y-3 p-3!">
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
        <table className="w-full min-w-md border-collapse text-sm">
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

type ConfigRes = { ok?: boolean; error?: string; config?: Config };
const CONFIG_URL = "/api/admin/config";

function normalizeConfig(raw: Config): Config {
  return {
    ...raw,
    xpPerLevel: raw.xpPerLevel ?? 500,
    friendlyDailyFullCoinMatches: raw.friendlyDailyFullCoinMatches ?? 5,
    soloRecordCoinBonus: raw.soloRecordCoinBonus ?? 10,
    visionXpBase: raw.visionXpBase ?? 25,
    visionXpPerCorrect: raw.visionXpPerCorrect ?? 3,
    visionCoinMinCorrect: raw.visionCoinMinCorrect ?? 5,
    visionCoinBase: raw.visionCoinBase ?? 10,
    visionCoinPerCorrect: raw.visionCoinPerCorrect ?? 2,
    weeklyPodiumCoin1: raw.weeklyPodiumCoin1 ?? 100,
    weeklyPodiumCoin2: raw.weeklyPodiumCoin2 ?? 60,
    weeklyPodiumCoin3: raw.weeklyPodiumCoin3 ?? 40,
    vaultTiers: raw.vaultTiers ?? [],
  };
}

export default function AdminConfigPage() {
  const boot = peekAdminCache<ConfigRes>(CONFIG_URL)?.config;
  const [config, setConfig] = useState<Config | null>(boot ? normalizeConfig(boot) : null);
  const [savedConfig, setSavedConfig] = useState<Config | null>(
    boot ? normalizeConfig(boot) : null,
  );
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!boot);
  const [tab, setTab] = useState<TabId>("duel");
  const [previewLevel, setPreviewLevel] = useState(11);
  const [correctSample, setCorrectSample] = useState(7);

  const load = useCallback(async () => {
    const has = Boolean(peekAdminCache<ConfigRes>(CONFIG_URL)?.config);
    if (!has) setLoading(true);
    try {
      const data = await adminGet<ConfigRes>(CONFIG_URL, { bust: has });
      if (!data.ok || !data.config) {
        setError(data.error || "بارگذاری تنظیمات ناموفق");
        return;
      }
      setError("");
      const cfg = normalizeConfig(data.config);
      setConfig(cfg);
      setSavedConfig(cfg);
    } catch {
      if (!has) setError("اتصال برقرار نشد");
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

  const visibleTabs = useMemo(
    () => TABS.filter((t) => t.id !== "dev" || !config?.isProduction),
    [config?.isProduction],
  );

  useEffect(() => {
    if (!okMsg) return;
    const t = window.setTimeout(() => setOkMsg(""), 2500);
    return () => window.clearTimeout(t);
  }, [okMsg]);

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
        higherLowerEnabled: Boolean(config.higherLowerEnabled),
        mysteryPlayerSoloEnabled: Boolean(config.mysteryPlayerSoloEnabled),
        mysteryPlayerDuelEnabled: Boolean(config.mysteryPlayerDuelEnabled),
        clubPathEnabled: Boolean(config.clubPathEnabled),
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

  if (loading && !config) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="تنظیمات بازی" subtitle="بارگذاری…" />
        <AdminSkeleton rows={3} />
      </div>
    );
  }

  const activeTabMeta = visibleTabs.find((t) => t.id === tab);

  return (
    <div className="space-y-2.5 pb-24">
      <AdminPageHeader
        title="تنظیمات بازی"
        subtitle={activeTabMeta?.hint ?? "بالانس · ذخیره از نوار پایین"}
        action={
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <AdminBadge tone={config?.isProduction ? "danger" : "info"}>
              {config?.isProduction ? "prod" : "dev"}
            </AdminBadge>
            {dirty ? (
              <AdminBadge tone="warn">{faNum(dirtyKeys.size)} تغییر</AdminBadge>
            ) : (
              <AdminBadge tone="ok">هم‌گام</AdminBadge>
            )}
            {okMsg ? (
              <span className="rounded-lg border border-primary/35 bg-primary/10 px-2 py-1 text-[10px] font-black text-primary">
                {okMsg}
              </span>
            ) : null}
          </div>
        }
      />

      <AdminError message={error || validationError} />

      <div className="overflow-x-auto">
        <div className="inline-flex min-w-full gap-0.5 rounded-xl border border-border/45 bg-[#121c2a] p-0.5">
          {visibleTabs.map((t) => {
            const active = tab === t.id;
            const count = tabDirtyCount[t.id];
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                title={t.hint}
                className={`relative shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black transition ${
                  active
                    ? "bg-primary text-bg"
                    : "text-secondary hover:bg-elevated/45 hover:text-text"
                }`}
              >
                {t.label}
                {count > 0 ? (
                  <span
                    className={`mr-1 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[9px] ${
                      active ? "bg-bg/25 text-bg" : "bg-coin/20 text-coin"
                    }`}
                  >
                    {faNum(count)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {config ? (
        <>
          {tab === "duel" ? (
            <div className="space-y-3">
              <AdminPanel className="space-y-3 p-3!">
                <h2 className="text-[11px] font-black text-secondary">سقف و مهلت</h2>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <NumField
                    label="سقف پایه"
                    value={config.maxActiveDuelsBase}
                    dirty={dirtyKeys.has("maxActiveDuelsBase")}
                    min={1}
                    max={50}
                    onChange={(n) => setNum("maxActiveDuelsBase", n)}
                  />
                  <NumField
                    label="هر ۱۰ لول +"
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
                  <NumField
                    label="مهلت نفر ۲ (ساعت)"
                    value={config.secondPlayerDeadlineHours}
                    dirty={dirtyKeys.has("secondPlayerDeadlineHours")}
                    min={1}
                    max={168}
                    onChange={(n) => setNum("secondPlayerDeadlineHours", n)}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 11, 21, 31, 51].map((lvl) => {
                    const cap = duelCapForLevel(lvl, config);
                    const active = previewLevel === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setPreviewLevel(lvl)}
                        className={`rounded-lg border px-2.5 py-1 text-[10px] font-black transition ${
                          active
                            ? "border-primary/50 bg-primary/15 text-primary"
                            : "border-border/40 text-secondary hover:border-border"
                        }`}
                      >
                        L{faNum(lvl)} → {faNum(cap)}
                      </button>
                    );
                  })}
                </div>
              </AdminPanel>

              <AdminPanel className="space-y-3 p-3!">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[11px] font-black text-secondary">بات و ویژگی</h2>
                  <a
                    href="/admin/bots"
                    className="text-[10px] font-black text-primary hover:underline"
                  >
                    شخصیت‌ها ←
                  </a>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <NumField
                    label="Friendly (ثانیه)"
                    value={config.friendlyBotAfterSeconds}
                    dirty={dirtyKeys.has("friendlyBotAfterSeconds")}
                    min={5}
                    max={600}
                    onChange={(n) => setNum("friendlyBotAfterSeconds", n)}
                  />
                  {(
                    [
                      ["آسان %", "botEasyAccuracyPct"] as const,
                      ["عادل %", "botFairAccuracyPct"] as const,
                      ["سخت %", "botHardAccuracyPct"] as const,
                    ]
                  ).map(([label, key]) => (
                    <NumField
                      key={key}
                      label={label}
                      value={config[key]}
                      dirty={dirtyKeys.has(key)}
                      min={20}
                      max={95}
                      onChange={(n) => setNum(key, n)}
                    />
                  ))}
                </div>

                <div className="grid gap-1.5 sm:grid-cols-3">
                  {(
                    [
                      {
                        key: "ticTacToeEnabled" as const,
                        title: "XO در دوئل",
                        on: () =>
                          setConfig({
                            ...config,
                            ticTacToeEnabled: !config.ticTacToeEnabled,
                          }),
                        checked: Boolean(config.ticTacToeEnabled),
                      },
                      {
                        key: "rankedBotEnabled" as const,
                        title: "بات رنکد",
                        on: () =>
                          setConfig({
                            ...config,
                            rankedBotEnabled: !config.rankedBotEnabled,
                          }),
                        checked: config.rankedBotEnabled,
                      },
                      {
                        key: "mysteryPlayerDuelEnabled" as const,
                        title: "من کی‌ام؟ دوئل",
                        on: () =>
                          setConfig({
                            ...config,
                            mysteryPlayerDuelEnabled: !config.mysteryPlayerDuelEnabled,
                          }),
                        checked: Boolean(config.mysteryPlayerDuelEnabled),
                      },
                    ]
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={t.on}
                      className={`rounded-xl border px-3 py-2 text-right text-[11px] font-black transition ${
                        t.checked
                          ? "border-primary/40 bg-primary/12 text-primary"
                          : "border-border/45 bg-[#0f1824]/60 text-secondary"
                      } ${dirtyKeys.has(t.key) ? "ring-1 ring-coin/35" : ""}`}
                    >
                      {t.title}
                      <span className="mt-0.5 block text-[9px] font-bold opacity-80">
                        {t.checked ? "روشن" : "خاموش"}
                      </span>
                    </button>
                  ))}
                </div>

                <div>
                  <div className="mb-1.5 text-[10px] font-black text-secondary">
                    آستانه تیِر · Hard اگر سطح/Elo برسد، وگرنه Fair، وگرنه Easy
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <NumField
                      label="Fair · سطح ≥"
                      value={config.botFairMinLevel}
                      dirty={dirtyKeys.has("botFairMinLevel")}
                      min={1}
                      max={100}
                      onChange={(n) => setNum("botFairMinLevel", n)}
                    />
                    <NumField
                      label="Fair · Elo ≥"
                      value={config.botFairMinRating}
                      dirty={dirtyKeys.has("botFairMinRating")}
                      min={0}
                      max={3000}
                      onChange={(n) => setNum("botFairMinRating", n)}
                    />
                    <NumField
                      label="Hard · سطح ≥"
                      value={config.botHardMinLevel}
                      dirty={dirtyKeys.has("botHardMinLevel")}
                      min={1}
                      max={100}
                      onChange={(n) => setNum("botHardMinLevel", n)}
                    />
                    <NumField
                      label="Hard · Elo ≥"
                      value={config.botHardMinRating}
                      dirty={dirtyKeys.has("botHardMinRating")}
                      min={0}
                      max={3000}
                      onChange={(n) => setNum("botHardMinRating", n)}
                    />
                  </div>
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
                <>
                <ToggleCard
                  checked={Boolean(config.higherLowerEnabled)}
                  dirty={dirtyKeys.has("higherLowerEnabled")}
                  title="بیشتر یا کمتر"
                  subtitle="خاموش = مود از بازی پنهان می‌شود و مسابقهٔ جدید شروع نمی‌شود"
                  tone="primary"
                  onChange={(v) => setConfig({ ...config, higherLowerEnabled: v })}
                />
                <ToggleCard
                  checked={Boolean(config.mysteryPlayerSoloEnabled)}
                  dirty={dirtyKeys.has("mysteryPlayerSoloEnabled")}
                  title="من کی هستم؟ · سولو"
                  subtitle="خاموش = مود از لیست سولو پنهان و API رد می‌شود"
                  tone="primary"
                  onChange={(v) => setConfig({ ...config, mysteryPlayerSoloEnabled: v })}
                />
                <ToggleCard
                  checked={config.clubPathEnabled !== false}
                  dirty={dirtyKeys.has("clubPathEnabled")}
                  title="مسیر باشگاه · هفت خان"
                  subtitle="از آسان تا سخت · سیو per-club · هر خان یک بج"
                  tone="primary"
                  onChange={(v) => setConfig({ ...config, clubPathEnabled: v })}
                />
                <div className="max-w-xs">
                  <NumField
                    label="جریمه پاسخ اشتباه (من کی هستم؟)"
                    value={config.mysteryWrongPenalty ?? 5}
                    dirty={dirtyKeys.has("mysteryWrongPenalty")}
                    min={0}
                    max={50}
                    onChange={(n) => setNum("mysteryWrongPenalty", n)}
                  />
                </div>
                <div className="grid max-w-2xl gap-2 sm:grid-cols-3">
                  <NumField
                    label="حداقل بانک باشگاه"
                    value={config.clubMinPool ?? 5}
                    dirty={dirtyKeys.has("clubMinPool")}
                    min={1}
                    max={50}
                    onChange={(n) => setNum("clubMinPool", n)}
                  />
                  <NumField
                    label="تعداد سؤال هر ران"
                    value={config.clubQuestionCount ?? 10}
                    dirty={dirtyKeys.has("clubQuestionCount")}
                    min={5}
                    max={30}
                    onChange={(n) => setNum("clubQuestionCount", n)}
                  />
                  <NumField
                    label="حداکثر غلط (جان)"
                    value={config.clubMaxWrongs ?? 3}
                    dirty={dirtyKeys.has("clubMaxWrongs")}
                    min={1}
                    max={10}
                    onChange={(n) => setNum("clubMaxWrongs", n)}
                  />
                </div>
                <div className="rounded-xl border border-coin/25 bg-coin/5 px-3 py-2.5 text-[11px] font-bold text-secondary">
                  قیمت و گزارش شاپ کارت‌های کمکی را از{" "}
                  <a href="/admin/shop" className="font-black text-coin underline-offset-2 hover:underline">
                    /admin/shop
                  </a>{" "}
                  مدیریت کن. فیلدهای زیر فقط میانبر سریع قیمت‌اند.
                </div>
                <div className="grid max-w-2xl gap-2 sm:grid-cols-3">
                  <NumField
                    label="قیمت رد سؤال (سکه)"
                    value={config.shopSkipCoinCost ?? 40}
                    dirty={dirtyKeys.has("shopSkipCoinCost")}
                    min={0}
                    max={500}
                    onChange={(n) => setNum("shopSkipCoinCost", n)}
                  />
                  <NumField
                    label="قیمت حذف گزینه"
                    value={config.shopEliminateCoinCost ?? 30}
                    dirty={dirtyKeys.has("shopEliminateCoinCost")}
                    min={0}
                    max={500}
                    onChange={(n) => setNum("shopEliminateCoinCost", n)}
                  />
                  <NumField
                    label="قیمت جان اضافه"
                    value={config.shopExtraLifeCoinCost ?? 55}
                    dirty={dirtyKeys.has("shopExtraLifeCoinCost")}
                    min={0}
                    max={500}
                    onChange={(n) => setNum("shopExtraLifeCoinCost", n)}
                  />
                </div>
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
                </>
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
            <AdminPanel className="space-y-4 p-3.5!">
              <div>
                <h2 className="text-sm font-black text-text">پاداش رنکد</h2>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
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
                </div>
              </div>

              <div>
                <h2 className="text-sm font-black text-text">فن</h2>
                <div className="mt-2 grid gap-2 grid-cols-3">
                  <NumField
                    label="برد"
                    value={config.rankedFanWin}
                    dirty={dirtyKeys.has("rankedFanWin")}
                    onChange={(n) => setNum("rankedFanWin", n)}
                  />
                  <NumField
                    label="مساوی"
                    value={config.rankedFanDraw}
                    dirty={dirtyKeys.has("rankedFanDraw")}
                    onChange={(n) => setNum("rankedFanDraw", n)}
                  />
                  <NumField
                    label="باخت"
                    value={config.rankedFanLoss}
                    dirty={dirtyKeys.has("rankedFanLoss")}
                    onChange={(n) => setNum("rankedFanLoss", n)}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border/40 bg-[#0f1824]/70 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-text">Elo</h2>
                  <span className="rounded-lg border border-border/40 bg-bg/40 px-2 py-1 text-[10px] font-bold text-secondary">
                    {faNum(config.eloProvisionalGames)} بازی اول K=
                    {faNum(config.eloProvisionalK)} · بعد K={faNum(config.eloK)}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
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
                    label="بازی‌های موقت"
                    value={config.eloProvisionalGames}
                    dirty={dirtyKeys.has("eloProvisionalGames")}
                    min={0}
                    max={100}
                    onChange={(n) => setNum("eloProvisionalGames", n)}
                  />
                </div>
              </div>
            </AdminPanel>
          ) : null}

          {tab === "economy" ? (
            <AdminPanel className="space-y-4 p-3.5!">
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-36">
                  <NumField
                    label="XP هر سطح"
                    value={config.xpPerLevel}
                    dirty={dirtyKeys.has("xpPerLevel")}
                    min={1}
                    max={100_000}
                    onChange={(n) => setNum("xpPerLevel", n)}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 pb-0.5">
                  <span className="rounded-lg border border-border/40 bg-[#0f1824] px-2.5 py-1.5 text-[10px] font-bold text-secondary">
                    L{faNum(2)} با {faNum(config.xpPerLevel)} XP
                  </span>
                  <span className="rounded-lg border border-border/40 bg-[#0f1824] px-2.5 py-1.5 text-[10px] font-bold text-secondary">
                    L{faNum(12)} با {faNum(config.xpPerLevel * 11)} XP
                  </span>
                </div>
                {dirtyKeys.has("vaultTiers") ? (
                  <AdminBadge tone="warn">گاوصندوق تغییر کرده</AdminBadge>
                ) : null}
              </div>

              <div>
                <h2 className="mb-2 text-sm font-black text-text">ضدفارم و ویژه‌ها</h2>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <NumField
                    label="دوستانه · سقف سکه روزانه"
                    value={config.friendlyDailyFullCoinMatches}
                    dirty={dirtyKeys.has("friendlyDailyFullCoinMatches")}
                    min={0}
                    max={50}
                    onChange={(n) => setNum("friendlyDailyFullCoinMatches", n)}
                  />
                  <NumField
                    label="بونوس سکه رکورد سولو"
                    value={config.soloRecordCoinBonus}
                    dirty={dirtyKeys.has("soloRecordCoinBonus")}
                    min={0}
                    max={200}
                    onChange={(n) => setNum("soloRecordCoinBonus", n)}
                  />
                  <NumField
                    label="ویژه · حدنصاب سکه"
                    value={config.visionCoinMinCorrect}
                    dirty={dirtyKeys.has("visionCoinMinCorrect")}
                    min={1}
                    max={50}
                    onChange={(n) => setNum("visionCoinMinCorrect", n)}
                  />
                  <NumField
                    label="ویژه XP پایه"
                    value={config.visionXpBase}
                    dirty={dirtyKeys.has("visionXpBase")}
                    onChange={(n) => setNum("visionXpBase", n)}
                  />
                  <NumField
                    label="ویژه XP / درست"
                    value={config.visionXpPerCorrect}
                    dirty={dirtyKeys.has("visionXpPerCorrect")}
                    onChange={(n) => setNum("visionXpPerCorrect", n)}
                  />
                  <NumField
                    label="ویژه سکه پایه"
                    value={config.visionCoinBase}
                    dirty={dirtyKeys.has("visionCoinBase")}
                    onChange={(n) => setNum("visionCoinBase", n)}
                  />
                  <NumField
                    label="ویژه سکه / درست"
                    value={config.visionCoinPerCorrect}
                    dirty={dirtyKeys.has("visionCoinPerCorrect")}
                    onChange={(n) => setNum("visionCoinPerCorrect", n)}
                  />
                  <NumField
                    label="سکو ۱ (سکه)"
                    value={config.weeklyPodiumCoin1}
                    dirty={dirtyKeys.has("weeklyPodiumCoin1")}
                    onChange={(n) => setNum("weeklyPodiumCoin1", n)}
                  />
                  <NumField
                    label="سکو ۲ (سکه)"
                    value={config.weeklyPodiumCoin2}
                    dirty={dirtyKeys.has("weeklyPodiumCoin2")}
                    onChange={(n) => setNum("weeklyPodiumCoin2", n)}
                  />
                  <NumField
                    label="سکو ۳ (سکه)"
                    value={config.weeklyPodiumCoin3}
                    dirty={dirtyKeys.has("weeklyPodiumCoin3")}
                    onChange={(n) => setNum("weeklyPodiumCoin3", n)}
                  />
                </div>
                <p className="mt-2 text-[10px] font-bold text-secondary">
                  دعوت دوست همیشه ۰ سکه است · خرج سکه: فروشگاه کمک‌ها
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      setOkMsg("");
                      try {
                        const res = await fetch("/api/admin/weekly-podium", {
                          method: "POST",
                        });
                        const data = (await res.json()) as {
                          ok?: boolean;
                          error?: string;
                          weekKey?: string;
                          paidCoin?: number;
                          paidFan?: number;
                          boards?: { board: string; skipped?: boolean; reason?: string }[];
                        };
                        if (!res.ok || !data.ok) {
                          setError(data.error || "تسویه سکو ناموفق");
                          return;
                        }
                        const settled = (data.boards ?? []).filter((b) => !b.skipped).length;
                        setOkMsg(
                          settled > 0
                            ? `هفته ${data.weekKey}: ${settled} جدول پرداخت شد · ${data.paidCoin ?? 0} سکه`
                            : `هفته ${data.weekKey}: قبلاً تسویه شده یا جدول خالی بود`,
                        );
                      } catch {
                        setError("اتصال برقرار نشد");
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-xl border border-coin/45 bg-coin/15 px-3 py-2 text-[11px] font-black text-coin disabled:opacity-50"
                  >
                    تسویه سکو هفته قبل
                  </button>
                  <span className="text-[10px] font-bold text-secondary">
                    Cron: POST /api/cron/weekly-podium · هدر CRON_SECRET
                  </span>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-black text-text">گاوصندوق</h2>
                  <span className="text-[10px] font-bold text-secondary">
                    ظرفیت · هزینه ارتقا به سطح بعد
                  </span>
                </div>
                <div className="space-y-1.5">
                  {(config.vaultTiersFull ?? config.vaultTiers).map((meta, idx) => {
                    const row = config.vaultTiers.find((t) => t.level === meta.level) ?? meta;
                    const saved = savedConfig?.vaultTiers.find((t) => t.level === row.level);
                    const capDirty = saved ? saved.capacity !== row.capacity : false;
                    const costDirty = saved ? saved.upgradeCost !== row.upgradeCost : false;
                    const lockedCost = row.level === 1;
                    return (
                      <div
                        key={row.level}
                        className="grid grid-cols-[minmax(0,1fr)_6.5rem_6.5rem] items-center gap-2 rounded-xl border border-border/40 bg-[#0f1824]/55 px-2.5 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ background: meta.accent ?? "#8FA3B8" }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-black text-text">
                              {faNum(row.level)}. {meta.nameFa ?? `سطح ${row.level}`}
                            </div>
                            {idx === 0 ? (
                              <div className="text-[9px] font-bold text-secondary">شروع · هزینه ۰</div>
                            ) : null}
                          </div>
                        </div>
                        <NumField
                          label="ظرفیت"
                          compact
                          value={row.capacity}
                          dirty={capDirty}
                          min={0}
                          max={10_000_000}
                          onChange={(n) => setVaultTier(row.level, { capacity: n })}
                        />
                        <NumField
                          label="ارتقا"
                          compact
                          value={row.upgradeCost}
                          dirty={costDirty}
                          min={0}
                          max={10_000_000}
                          onChange={(n) =>
                            setVaultTier(row.level, {
                              upgradeCost: lockedCost ? 0 : n,
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </AdminPanel>
          ) : null}

          {tab === "dev" && !config.isProduction ? (
            <AdminPanel className="space-y-3 p-3!">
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

      <div
        className={`fixed inset-x-0 bottom-0 z-30 border-t px-4 py-2.5 backdrop-blur-md ${
          dirty ? "border-coin/35 bg-[#12100a]/95" : "border-border/50 bg-[#0b121c]/95"
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 md:pr-56">
          <AdminButton
            disabled={busy || !dirty || Boolean(validationError)}
            onClick={() => void save()}
            className="min-w-28 px-4"
          >
            ذخیره{dirty ? ` (${faNum(dirtyKeys.size)})` : ""}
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
          <span
            className={`mr-auto text-[11px] font-bold ${
              validationError ? "text-danger" : dirty ? "text-coin" : "text-secondary"
            }`}
          >
            {validationError
              ? "ذخیره قفل است"
              : dirty
                ? "ذخیره نشده"
                : "ذخیره است"}
          </span>
        </div>
      </div>
    </div>
  );
}
