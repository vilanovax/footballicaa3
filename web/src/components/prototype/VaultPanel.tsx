"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import {
  VAULT_TIERS as DEFAULT_VAULT_TIERS,
} from "@/lib/prototype-data";
import {
  getVaultTierFromList,
  type VaultTier,
} from "@/lib/vault";
import { useLivePlayer } from "./LivePlayerContext";
import { EmeraldButton, GoldButton } from "./ui";

function formatMoney(n: number) {
  return n.toLocaleString("en-US");
}

type VaultPayload = {
  ok?: boolean;
  error?: string;
  money?: number;
  vaultStored?: number;
  vaultLevel?: number;
  capacity?: number;
  freeSpace?: number;
  tier?: VaultTier;
  tiers?: VaultTier[];
  nextTier?: VaultTier | null;
  moved?: number;
  paid?: number;
  kind?: string;
};

/** Visual vault door — fill rises like gold behind the door plate. */
function VaultDoorArt({
  fillPct,
  accent,
  size = "md",
}: {
  fillPct: number;
  accent: string;
  size?: "sm" | "md" | "lg";
}) {
  const clamped = Math.max(0, Math.min(100, fillPct));
  const dim =
    size === "lg" ? "h-24 w-24" : size === "sm" ? "h-14 w-14" : "h-[4.75rem] w-[4.75rem]";

  return (
    <div
      className={`vault-door ${dim}`}
      style={
        {
          "--vault-accent": accent,
          "--vault-fill": `${clamped}%`,
        } as CSSProperties
      }
      aria-hidden
    >
      <div className="vault-door-glow" />
      <div className="vault-door-frame">
        <div className="vault-door-gold" />
        <div className="vault-door-plate">
          <span className="vault-door-bolt is-tl" />
          <span className="vault-door-bolt is-tr" />
          <span className="vault-door-bolt is-bl" />
          <span className="vault-door-bolt is-br" />
          <span className="vault-door-ring">
            <span className="vault-door-keyhole" />
          </span>
          <span className="vault-door-handle" />
        </div>
      </div>
    </div>
  );
}

function VaultMeter({
  stored,
  capacity,
  fillPct,
  accent,
  wallet,
}: {
  stored: number;
  capacity: number;
  fillPct: number;
  accent: string;
  wallet?: number;
}) {
  const clamped = Math.max(0, Math.min(100, fillPct));

  return (
    <div className="vault-meter">
      <VaultDoorArt fillPct={clamped} accent={accent} size="lg" />
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-black tracking-wide text-secondary">
          داخل صندوق
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <div
            className="num-fa text-2xl font-black leading-none"
            style={{ color: accent }}
          >
            {formatMoney(stored)}
          </div>
          <div className="num-fa text-[11px] font-bold text-secondary">
            / {formatMoney(capacity)}
          </div>
        </div>
        <div className="vault-meter-bar mt-2.5">
          <div
            className="vault-meter-fill"
            style={{
              width: `${clamped}%`,
              background: `linear-gradient(90deg, ${accent}, #34B374)`,
              boxShadow: `0 0 12px ${accent}55`,
            }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-bold text-secondary">
          <span className="num-fa">{clamped.toLocaleString("fa-IR")}٪ پر</span>
          {typeof wallet === "number" ? (
            <span className="num-fa">جیب {formatMoney(wallet)}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function applySnap(
  data: VaultPayload,
  setters: {
    setWallet: (n: number) => void;
    setStored: (n: number) => void;
    setLevel: (n: number) => void;
    setTiers: (t: VaultTier[]) => void;
  },
) {
  if (typeof data.money === "number") setters.setWallet(data.money);
  if (typeof data.vaultStored === "number") setters.setStored(data.vaultStored);
  if (typeof data.vaultLevel === "number") setters.setLevel(data.vaultLevel);
  if (Array.isArray(data.tiers) && data.tiers.length) setters.setTiers(data.tiers);
}

export function VaultPanel({
  startCollapsed = false,
}: {
  /** Profile fold: show a slim summary until the player opens the vault. */
  startCollapsed?: boolean;
} = {}) {
  const { applyPlayer } = useLivePlayer();
  const [wallet, setWallet] = useState(0);
  const [stored, setStored] = useState(0);
  const [level, setLevel] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const [pulse, setPulse] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [expanded, setExpanded] = useState(!startCollapsed);
  const [tiers, setTiers] = useState<VaultTier[]>(DEFAULT_VAULT_TIERS);
  const [loading, setLoading] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");

  const apply = useCallback(
    (data: VaultPayload) => {
      applySnap(data, { setWallet, setStored, setLevel, setTiers });
      if (typeof data.money === "number") {
        applyPlayer((prev) => (prev ? { ...prev, money: data.money! } : prev));
      }
    },
    [applyPlayer],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/vault");
      const data = (await res.json()) as VaultPayload;
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      if (!res.ok || !data.ok) {
        setLoadError(data.error || "بارگذاری گاوصندوق ناموفق");
        setAuthed(false);
        return;
      }
      setAuthed(true);
      apply(data);
    } catch {
      setLoadError("اتصال برقرار نشد");
      setAuthed(false);
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void load();
  }, [load]);

  const tier = useMemo(() => getVaultTierFromList(tiers, level), [tiers, level]);
  const nextTier = useMemo(
    () => tiers.find((t) => t.level === level + 1) ?? null,
    [tiers, level],
  );

  const fillPct = Math.round((stored / Math.max(tier.capacity, 1)) * 100);
  const freeSpace = Math.max(0, tier.capacity - stored);
  const canDeposit = authed && !busy && wallet > 0 && freeSpace > 0;
  const canWithdraw = authed && !busy && stored > 0;
  const canUpgrade = Boolean(nextTier) && authed && !busy && wallet >= (nextTier?.upgradeCost ?? Infinity);
  const isFull = freeSpace <= 0;
  const nearFull = fillPct >= 85;
  const showUpgradeExpanded = upgradeOpen || isFull || nearFull || canUpgrade;

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  }

  function bumpPulse() {
    setPulse(true);
    window.setTimeout(() => setPulse(false), 420);
  }

  async function runAction(action: "deposit" | "withdraw" | "upgrade") {
    if (!authed || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, amount: "all" }),
      });
      const data = (await res.json()) as VaultPayload;
      if (!res.ok || !data.ok) {
        flash(data.error || "عملیات ناموفق");
        if (isFull && action === "deposit") setUpgradeOpen(true);
        return;
      }
      apply(data);
      bumpPulse();
      if (action === "deposit") {
        flash(`🔒 ${formatMoney(data.moved ?? 0)} ذخیره شد`);
      } else if (action === "withdraw") {
        flash(`◆ ${formatMoney(data.moved ?? 0)} به جیب برگشت`);
      } else {
        const name = data.tier?.nameFa ?? "ارتقا";
        flash(`⬆️ ${name} · ظرفیت ${formatMoney(data.capacity ?? 0)}`);
        setUpgradeOpen(false);
      }
    } catch {
      flash("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-[20px] border border-border/50 bg-[#121c28] p-4">
        <div className="h-4 w-24 animate-pulse rounded bg-elevated/60" />
        <div className="mt-3 h-16 animate-pulse rounded-2xl bg-elevated/40" />
        <div className="mt-3 h-11 animate-pulse rounded-xl bg-elevated/40" />
      </section>
    );
  }

  if (!authed) {
    return (
      <section className="rounded-[20px] border border-border/50 bg-[#121c28] p-4 text-center">
        <h2 className="text-sm font-black text-text">گاوصندوق</h2>
        <p className="mt-1 text-[11px] font-bold text-secondary">
          {loadError || "برای واریز و ارتقا وارد شو"}
        </p>
        <Link
          href="/prototype/login"
          className="mt-3 inline-flex h-10 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 px-4 text-xs font-black text-primary"
        >
          ورود
        </Link>
      </section>
    );
  }

  if (startCollapsed && !expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="vault-collapsed"
        style={
          {
            "--vault-accent": tier.accent,
          } as CSSProperties
        }
      >
        <span className="vault-collapsed-pitch" aria-hidden />
        <VaultDoorArt fillPct={fillPct} accent={tier.accent} size="md" />
        <div className="min-w-0 flex-1 text-start">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[14px] font-black text-text">گاوصندوق</span>
            <span className="vault-level-chip">
              Lv {tier.level.toLocaleString("fa-IR")} · {tier.nameFa}
            </span>
          </div>
          <div className="mt-1 text-[11px] font-bold tabular-nums text-secondary">
            <span className="num-fa" style={{ color: tier.accent }}>
              {formatMoney(stored)}
            </span>
            <span className="text-secondary"> / {formatMoney(tier.capacity)}</span>
            {wallet > 0 ? (
              <span className="text-secondary"> · جیب {formatMoney(wallet)}</span>
            ) : null}
          </div>
          {isFull ? (
            <p className="mt-1 text-[10px] font-black text-coin">پر · برای ذخیره بیشتر ارتقا بده</p>
          ) : null}
          <div className="vault-meter-bar mt-2">
            <div
              className="vault-meter-fill"
              style={{
                width: `${Math.max(0, Math.min(100, fillPct))}%`,
                background: `linear-gradient(90deg, ${tier.accent}, #34B374)`,
              }}
            />
          </div>
        </div>
        <span className="vault-open-chip">{isFull ? "ارتقا" : "باز کردن"}</span>
      </button>
    );
  }

  return (
    <section
      className={`vault-panel relative overflow-hidden ${pulse ? "vault-pulse" : ""}`}
      style={
        {
          "--vault-accent": tier.accent,
          borderColor: `${tier.accent}55`,
          boxShadow: `0 10px 0 rgba(8,12,18,0.7), 0 18px 32px rgba(0,0,0,0.35), 0 0 22px ${tier.accent}14`,
        } as CSSProperties
      }
    >
      <div className="vault-panel-pitch" aria-hidden />
      {toast ? (
        <div className="absolute left-1/2 top-2.5 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-money/40 bg-bg/95 px-3 py-1 text-[11px] font-black text-money shadow-lg animate-fade-pop">
          {toast}
        </div>
      ) : null}

      <div className="relative z-10 mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-black tracking-wide text-secondary">
            VAULT
          </p>
          <h2 className="text-[15px] font-black text-text">گاوصندوق</h2>
          <p className="mt-0.5 text-[10px] font-bold text-secondary">
            بردها را اینجا قفل کن
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="vault-level-chip is-lg">
            Lv {tier.level.toLocaleString("fa-IR")} · {tier.nameFa}
          </span>
          {startCollapsed ? (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="rounded-lg border border-border/50 px-2 py-1 text-[10px] font-black text-secondary"
            >
              جمع
            </button>
          ) : null}
        </div>
      </div>

      <div className="relative z-10">
        <VaultMeter
          stored={stored}
          capacity={tier.capacity}
          fillPct={fillPct}
          accent={tier.accent}
          wallet={wallet}
        />

        <EmeraldButton
          onClick={() => void runAction("deposit")}
          disabled={!canDeposit}
          className="mt-2.5 h-11 text-sm"
        >
          {busy
            ? "…"
            : isFull
              ? "صندوق پر · ارتقا لازم"
              : canDeposit
                ? "ذخیره همه در صندوق"
                : "پول نقدی برای ذخیره نیست"}
        </EmeraldButton>

        {stored > 0 ? (
          <button
            type="button"
            disabled={!canWithdraw}
            onClick={() => void runAction("withdraw")}
            className="mt-1.5 flex h-9 w-full items-center justify-center rounded-xl border border-border/50 bg-bg/40 text-[11px] font-black text-secondary transition hover:border-money/40 hover:text-money disabled:opacity-50"
          >
            برداشت به جیب
          </button>
        ) : null}

        {nextTier ? (
          <div className="mt-2.5">
            {!showUpgradeExpanded ? (
              <button
                type="button"
                onClick={() => setUpgradeOpen(true)}
                className="flex w-full items-center justify-between rounded-xl border border-border/45 bg-bg/35 px-3 py-2 text-right transition hover:border-coin/40"
              >
                <span className="text-[11px] font-black text-text">
                  ارتقا → {nextTier.nameFa}
                </span>
                <span className="text-[10px] font-bold text-secondary">جزئیات</span>
              </button>
            ) : (
              <div className="rounded-xl border border-border/45 bg-bg/35 px-3 py-2.5">
                <div className="mb-1.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-black text-text">
                      ارتقا → {nextTier.nameFa}
                    </div>
                    <p className="mt-0.5 text-[10px] font-bold leading-snug text-secondary">
                      هزینه ارتقا از جیب کسر می‌شود
                    </p>
                  </div>
                  {!isFull && !canUpgrade ? (
                    <button
                      type="button"
                      onClick={() => setUpgradeOpen(false)}
                      className="shrink-0 text-[10px] font-bold text-secondary"
                    >
                      بستن
                    </button>
                  ) : null}
                </div>
                <div className="mb-2 h-1 overflow-hidden rounded-full bg-bg">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-coin to-[#B8942E] transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((wallet / Math.max(nextTier.upgradeCost, 1)) * 100))}%`,
                    }}
                  />
                </div>
                <GoldButton
                  onClick={() => void runAction("upgrade")}
                  disabled={!canUpgrade}
                  className={`text-xs ${isFull || canUpgrade ? "h-11" : "h-9 opacity-90"}`}
                >
                  {canUpgrade
                    ? `ارتقا به ${nextTier.nameFa}`
                    : "هنوز برای ارتقا کافی نیست"}
                </GoldButton>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-2.5 rounded-xl border border-coin/30 bg-coin/10 px-3 py-1.5 text-center text-[10px] font-black text-coin">
            حداکثر ظرفیت
          </div>
        )}
      </div>
    </section>
  );
}
