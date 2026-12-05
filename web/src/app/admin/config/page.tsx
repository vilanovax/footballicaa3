"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminInput,
  AdminLabel,
  AdminPageHeader,
  AdminPanel,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";

type Config = {
  secondPlayerDeadlineHours: number;
  maxActiveDuelsBase: number;
  maxActiveDuelsPer10Levels: number;
  maxActiveDuelsCap: number;
  friendlyBotAfterSeconds: number;
  rankedBotEnabled: boolean;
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
  otpDevCode?: string;
  otpDevCodeSet?: boolean;
  isProduction?: boolean;
  updatedAt?: string;
  defaults?: Record<string, number | boolean>;
};

const BALANCE_FIELDS: { key: keyof Config; label: string }[] = [
  { key: "soloXpBase", label: "Solo XP پایه" },
  { key: "soloXpPerCorrect", label: "Solo XP هر درست" },
  { key: "soloCoinBase", label: "Solo سکه پایه" },
  { key: "soloCoinPerCorrect", label: "Solo سکه هر درست" },
  { key: "soloMoneyBase", label: "Solo پول پایه" },
  { key: "soloMoneyPerCorrect", label: "Solo پول هر درست" },
  { key: "duelXpBase", label: "Duel XP پایه" },
  { key: "duelXpPerCorrect", label: "Duel XP هر درست" },
  { key: "duelCoinBase", label: "Duel سکه پایه" },
  { key: "duelCoinPerCorrect", label: "Duel سکه هر درست" },
  { key: "duelMoneyBase", label: "Duel پول پایه" },
  { key: "duelMoneyPerCorrect", label: "Duel پول هر درست" },
  { key: "rankedXpBonus", label: "بونوس XP رنکد" },
  { key: "rankedCoinBonus", label: "بونوس سکه رنکد" },
  { key: "rankedFanWin", label: "فن برد رنکد" },
  { key: "rankedFanDraw", label: "فن مساوی رنکد" },
  { key: "rankedFanLoss", label: "فن باخت رنکد" },
  { key: "eloK", label: "Elo K" },
  { key: "eloProvisionalK", label: "Elo K موقت" },
  { key: "eloProvisionalGames", label: "تعداد بازی موقت" },
];

function duelCapForLevel(
  level: number,
  cfg: Pick<
    Config,
    "maxActiveDuelsBase" | "maxActiveDuelsPer10Levels" | "maxActiveDuelsCap"
  >,
) {
  const bonus = Math.floor(Math.max(0, level - 1) / 10) * cfg.maxActiveDuelsPer10Levels;
  return Math.min(cfg.maxActiveDuelsCap, cfg.maxActiveDuelsBase + bonus);
}

function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-[10px] font-bold leading-relaxed text-secondary">{children}</p>;
}

function ChangedDot({ dirty }: { dirty: boolean }) {
  if (!dirty) return null;
  return (
    <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-coin" title="تغییر کرده" />
  );
}

export default function AdminConfigPage() {
  const [config, setConfig] = useState<Config | null>(null);
  const [savedConfig, setSavedConfig] = useState<Config | null>(null);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [previewLevel, setPreviewLevel] = useState(1);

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
      setConfig(data.config);
      setSavedConfig(data.config);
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
    const keys: (keyof Config)[] = [
      "secondPlayerDeadlineHours",
      "maxActiveDuelsBase",
      "maxActiveDuelsPer10Levels",
      "maxActiveDuelsCap",
      "friendlyBotAfterSeconds",
      "rankedBotEnabled",
      "otpDevCode",
      ...BALANCE_FIELDS.map((f) => f.key),
    ];
    const set = new Set<string>();
    for (const k of keys) {
      if (config[k] !== savedConfig[k]) set.add(k);
    }
    return set;
  }, [config, savedConfig]);

  const dirty = dirtyKeys.size > 0;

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

  async function save() {
    if (!config || validationError) return;
    setBusy(true);
    setOkMsg("");
    try {
      const payload: Record<string, unknown> = {
        secondPlayerDeadlineHours: config.secondPlayerDeadlineHours,
        maxActiveDuelsBase: config.maxActiveDuelsBase,
        maxActiveDuelsPer10Levels: config.maxActiveDuelsPer10Levels,
        maxActiveDuelsCap: config.maxActiveDuelsCap,
        friendlyBotAfterSeconds: config.friendlyBotAfterSeconds,
        rankedBotEnabled: config.rankedBotEnabled,
      };
      for (const f of BALANCE_FIELDS) {
        payload[f.key] = config[f.key];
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

  function setNum<K extends keyof Config>(key: K, raw: string) {
    if (!config) return;
    const n = Number(raw);
    setConfig({ ...config, [key]: Number.isFinite(n) ? n : config[key] });
  }

  const previewLevels = [1, 11, 21, 31, 51];

  if (loading && !config) {
    return (
      <div className="space-y-4">
        <AdminPageHeader title="تنظیمات بازی" subtitle="بارگذاری…" />
        <AdminSkeleton rows={3} />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <AdminPageHeader
        title="تنظیمات بازی"
        subtitle="مهلت دوئل، سقف فعال، بات و OTP توسعه"
        action={
          config?.updatedAt ? (
            <span className="text-[11px] font-bold text-secondary">
              آخرین ذخیره:{" "}
              {new Date(config.updatedAt).toLocaleString("fa-IR")}
            </span>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-2">
        <AdminBadge tone={config?.isProduction ? "danger" : "info"}>
          {config?.isProduction ? "production" : "development"}
        </AdminBadge>
        {dirty ? <AdminBadge tone="warn">{faNum(dirtyKeys.size)} تغییر</AdminBadge> : null}
        {config?.rankedBotEnabled ? (
          <AdminBadge tone="warn">بات Ranked روشن</AdminBadge>
        ) : (
          <AdminBadge tone="muted">بات Ranked خاموش</AdminBadge>
        )}
      </div>

      <AdminError message={error || validationError} />
      <AdminSuccess message={okMsg} />

      {config ? (
        <div className="space-y-4">
          <AdminPanel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-text">دوئل</h2>
              <span className="text-[10px] font-bold text-secondary">
                سقف = min(نهایی، پایه + ⌊(لول−۱)/۱۰⌋ × افزایش)
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <AdminLabel
                label={
                  <>
                    <ChangedDot dirty={dirtyKeys.has("secondPlayerDeadlineHours")} />
                    مهلت نفر دوم (ساعت)
                  </>
                }
              >
                <AdminInput
                  type="number"
                  min={1}
                  max={168}
                  value={config.secondPlayerDeadlineHours}
                  onChange={(e) => setNum("secondPlayerDeadlineHours", e.target.value)}
                />
                <FieldHint>مهلت پیوستن حریف به دوئل باز — ۱ تا ۱۶۸ ساعت</FieldHint>
              </AdminLabel>

              <AdminLabel
                label={
                  <>
                    <ChangedDot dirty={dirtyKeys.has("maxActiveDuelsBase")} />
                    سقف پایه دوئل
                  </>
                }
              >
                <AdminInput
                  type="number"
                  min={1}
                  max={50}
                  value={config.maxActiveDuelsBase}
                  onChange={(e) => setNum("maxActiveDuelsBase", e.target.value)}
                />
                <FieldHint>حداقل تعداد دوئل هم‌زمان برای لول ۱</FieldHint>
              </AdminLabel>

              <AdminLabel
                label={
                  <>
                    <ChangedDot dirty={dirtyKeys.has("maxActiveDuelsPer10Levels")} />
                    افزایش سقف هر ۱۰ لول
                  </>
                }
              >
                <AdminInput
                  type="number"
                  min={0}
                  max={20}
                  value={config.maxActiveDuelsPer10Levels}
                  onChange={(e) => setNum("maxActiveDuelsPer10Levels", e.target.value)}
                />
                <FieldHint>هر ۱۰ لول این مقدار به سقف پایه اضافه می‌شود</FieldHint>
              </AdminLabel>

              <AdminLabel
                label={
                  <>
                    <ChangedDot dirty={dirtyKeys.has("maxActiveDuelsCap")} />
                    سقف نهایی دوئل
                  </>
                }
              >
                <AdminInput
                  type="number"
                  min={1}
                  max={100}
                  value={config.maxActiveDuelsCap}
                  onChange={(e) => setNum("maxActiveDuelsCap", e.target.value)}
                  className={
                    config.maxActiveDuelsCap < config.maxActiveDuelsBase
                      ? "border-danger/60"
                      : ""
                  }
                />
                <FieldHint>حداکثر مطلق — نباید از سقف پایه کمتر باشد</FieldHint>
              </AdminLabel>
            </div>

            <div className="rounded-xl border border-border/40 bg-[#0f1824]/80 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-black text-secondary">پیش‌نمایش سقف بر اساس لول</div>
                <AdminLabel label="لول نمونه" className="w-28">
                  <AdminInput
                    type="number"
                    min={1}
                    max={100}
                    value={previewLevel}
                    onChange={(e) => setPreviewLevel(Math.max(1, Number(e.target.value) || 1))}
                  />
                </AdminLabel>
              </div>
              <div className="flex flex-wrap gap-2">
                {previewLevels.map((lvl) => (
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
                  L{faNum(previewLevel)} → {faNum(duelCapForLevel(previewLevel, config))} دوئل
                </span>
              </div>
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-3">
            <h2 className="text-sm font-black text-text">بات</h2>
            <AdminLabel
              label={
                <>
                  <ChangedDot dirty={dirtyKeys.has("friendlyBotAfterSeconds")} />
                  بات Friendly بعد از (ثانیه)
                </>
              }
            >
              <AdminInput
                type="number"
                min={5}
                max={600}
                value={config.friendlyBotAfterSeconds}
                onChange={(e) => setNum("friendlyBotAfterSeconds", e.target.value)}
              />
              <FieldHint>
                اگر صندلی Friendly خالی بماند، بعد از این مدت بات پر می‌کند — ۵ تا ۶۰۰ ثانیه
              </FieldHint>
            </AdminLabel>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 transition ${
                config.rankedBotEnabled
                  ? "border-coin/40 bg-coin/10"
                  : "border-border/50 bg-[#0f1824]/50"
              }`}
            >
              <input
                type="checkbox"
                className="mt-1"
                checked={config.rankedBotEnabled}
                onChange={(e) =>
                  setConfig({ ...config, rankedBotEnabled: e.target.checked })
                }
              />
              <span>
                <span className="flex items-center gap-1 text-sm font-black text-text">
                  <ChangedDot dirty={dirtyKeys.has("rankedBotEnabled")} />
                  بات در Ranked
                </span>
                <span className="mt-0.5 block text-[11px] font-bold text-secondary">
                  معمولاً خاموش بماند — فقط برای تست یا شرایط خاص
                </span>
              </span>
            </label>
          </AdminPanel>

          <AdminPanel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-text">بالانس پاداش / Elo</h2>
              <span className="text-[10px] font-bold text-secondary">
                پاداش = پایه + (درست × هر درست) · رنکد بونوس جدا
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {BALANCE_FIELDS.map((f) => (
                <AdminLabel
                  key={f.key}
                  label={
                    <>
                      <ChangedDot dirty={dirtyKeys.has(f.key)} />
                      {f.label}
                    </>
                  }
                >
                  <AdminInput
                    type="number"
                    min={0}
                    value={Number(config[f.key] ?? 0)}
                    onChange={(e) => setNum(f.key, e.target.value)}
                  />
                </AdminLabel>
              ))}
            </div>
          </AdminPanel>

          {!config.isProduction ? (
            <AdminPanel className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-black text-text">توسعه</h2>
                <AdminBadge tone="info">فقط non-production · OTP=123456</AdminBadge>
              </div>
              <AdminLabel
                label={
                  <>
                    <ChangedDot dirty={dirtyKeys.has("otpDevCode")} />
                    OTP dev
                  </>
                }
              >
                <AdminInput
                  value={config.otpDevCode ?? ""}
                  onChange={(e) => setConfig({ ...config, otpDevCode: e.target.value })}
                  dir="ltr"
                  maxLength={6}
                  inputMode="numeric"
                  className={
                    config.otpDevCode && !/^\d{6}$/.test(config.otpDevCode)
                      ? "border-danger/60"
                      : ""
                  }
                />
                <FieldHint>کد ۶ رقمی ورود تست — در production نمایش داده نمی‌شود</FieldHint>
              </AdminLabel>
            </AdminPanel>
          ) : (
            <AdminPanel>
              <p className="text-xs font-bold text-secondary">
                محیط production است — OTP dev از پنل قابل مشاهده/ویرایش نیست.
              </p>
            </AdminPanel>
          )}

          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/50 bg-[#101926]/95 px-4 py-3 backdrop-blur-md md:static md:rounded-2xl md:border md:bg-[#152032] md:backdrop-blur-none">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 md:mx-0">
              <AdminButton
                disabled={busy || !dirty || Boolean(validationError)}
                onClick={() => void save()}
                className="px-5"
              >
                ذخیره تنظیمات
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
                  لغو تغییرات
                </AdminButton>
              ) : null}
              <AdminButton variant="ghost" disabled={busy} onClick={() => void resetDefaults()}>
                بازنشانی پیش‌فرض
              </AdminButton>
              <span className="text-xs font-bold text-secondary">
                {dirty
                  ? validationError
                    ? "خطای اعتبارسنجی — ذخیره غیرفعال"
                    : `${faNum(dirtyKeys.size)} فیلد تغییر کرده`
                  : "همه‌چیز هم‌گام است"}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
