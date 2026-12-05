"use client";

import { useEffect, useMemo, useState } from "react";
import {
  VAULT_TIERS as DEFAULT_VAULT_TIERS,
  demoPlayer,
} from "@/lib/prototype-data";
import {
  getVaultTierFromList,
  type VaultTier,
} from "@/lib/vault";
import { EmeraldButton, GoldButton } from "./ui";

function formatMoney(n: number) {
  return n.toLocaleString("en-US");
}

/** Compact door — identity stays king of the profile fold */
function VaultMeter({
  stored,
  capacity,
  fillPct,
  accent,
}: {
  stored: number;
  capacity: number;
  fillPct: number;
  accent: string;
}) {
  const clamped = Math.max(0, Math.min(100, fillPct));

  return (
    <div className="flex items-center gap-3">
      <div
        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 bg-[#0b121a] shadow-[inset_0_6px_16px_rgba(0,0,0,0.65)]"
        style={{
          borderColor: `${accent}99`,
          boxShadow: `0 0 18px ${accent}22, inset 0 6px 16px rgba(0,0,0,0.65)`,
        }}
      >
        <div
          className="absolute inset-x-0 bottom-0 transition-all duration-500 ease-out"
          style={{
            height: `${clamped}%`,
            background: `linear-gradient(180deg, ${accent}e6 0%, ${accent}66 100%)`,
            boxShadow: `0 0 16px ${accent}66`,
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-full border-2 bg-[#0a1018]/9"
            style={{ borderColor: accent, boxShadow: `0 0 10px ${accent}44` }}
          >
            <div
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: accent, boxShadow: `0 0 6px ${accent}` }}
            />
          </div>
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold text-secondary">داخل صندوق</div>
            <div
              className="text-xl font-black tabular-nums leading-none"
              style={{ color: accent }}
            >
              {formatMoney(stored)}
            </div>
          </div>
          <div className="text-left">
            <div className="text-[10px] font-bold text-secondary">ظرفیت</div>
            <div className="text-sm font-black tabular-nums text-text/85">
              {formatMoney(capacity)}
            </div>
          </div>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg/80">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${clamped}%`,
              background: `linear-gradient(90deg, ${accent}, #34B374)`,
            }}
          />
        </div>
        <div className="mt-1 text-[10px] font-bold tabular-nums text-secondary">
          {clamped.toLocaleString("fa-IR")}٪ پر
        </div>
      </div>
    </div>
  );
}

export function VaultPanel() {
  const [wallet, setWallet] = useState(demoPlayer.money);
  const [stored, setStored] = useState(demoPlayer.vaultStored);
  const [level, setLevel] = useState(demoPlayer.vaultLevel);
  const [toast, setToast] = useState<string | null>(null);
  const [pulse, setPulse] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [tiers, setTiers] = useState<VaultTier[]>(DEFAULT_VAULT_TIERS);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/economy");
        const data = (await res.json()) as { ok?: boolean; vaultTiers?: VaultTier[] };
        if (!cancelled && data.ok && Array.isArray(data.vaultTiers) && data.vaultTiers.length) {
          setTiers(data.vaultTiers);
        }
      } catch {
        /* keep defaults */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const tier = useMemo(() => getVaultTierFromList(tiers, level), [tiers, level]);
  const nextTier = useMemo(
    () => tiers.find((t) => t.level === level + 1) ?? null,
    [tiers, level],
  );

  const fillPct = Math.round((stored / Math.max(tier.capacity, 1)) * 100);
  const freeSpace = Math.max(0, tier.capacity - stored);
  const canDeposit = wallet > 0 && freeSpace > 0;
  const depositAllAmount = Math.min(wallet, freeSpace);
  const canUpgrade = Boolean(nextTier) && wallet >= (nextTier?.upgradeCost ?? Infinity);
  const upgradeNeed = nextTier ? Math.max(0, nextTier.upgradeCost - wallet) : 0;
  const isFull = freeSpace <= 0;
  const nearFull = fillPct >= 85;

  // Full / near-full / ready-to-buy → show upgrade without forcing a second primary
  const showUpgradeExpanded = upgradeOpen || isFull || nearFull || canUpgrade;

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  }

  function bumpPulse() {
    setPulse(true);
    window.setTimeout(() => setPulse(false), 420);
  }

  function depositAll() {
    if (!canDeposit) {
      flash(isFull ? "پر شد — ارتقا بده" : "پول نقد نداری");
      if (isFull) setUpgradeOpen(true);
      return;
    }
    const amount = depositAllAmount;
    setWallet((w) => w - amount);
    setStored((s) => s + amount);
    bumpPulse();
    flash(`🔒 ${formatMoney(amount)} ذخیره شد`);
  }

  function upgrade() {
    if (!nextTier) {
      flash("حداکثر سطح");
      return;
    }
    if (wallet < nextTier.upgradeCost) {
      flash(`${formatMoney(upgradeNeed)} Money دیگر لازم است`);
      return;
    }
    setWallet((w) => w - nextTier.upgradeCost);
    setLevel(nextTier.level);
    bumpPulse();
    setUpgradeOpen(false);
    flash(`⬆️ ${nextTier.nameFa} · ظرفیت ${formatMoney(nextTier.capacity)}`);
  }

  return (
    <section
      className={`relative overflow-hidden rounded-[20px] border p-3 ${pulse ? "vault-pulse" : ""}`}
      style={{
        borderColor: `${tier.accent}44`,
        background:
          "radial-gradient(ellipse 90% 50% at 50% -10%, rgba(105,221,160,0.10) 0%, transparent 55%), linear-gradient(165deg, #1e3044 0%, #121c28 100%)",
        boxShadow: `0 8px 24px rgba(0,0,0,0.35), 0 0 18px ${tier.accent}10`,
      }}
    >
      {toast ? (
        <div className="absolute left-1/2 top-2.5 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-money/40 bg-bg/95 px-3 py-1 text-[11px] font-black text-money shadow-lg animate-fade-pop">
          {toast}
        </div>
      ) : null}

      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-text">گاوصندوق</h2>
          <p className="mt-0.5 text-[10px] font-bold text-secondary">
            بردها را اینجا قفل کن
          </p>
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-black"
          style={{
            background: `${tier.accent}22`,
            color: tier.accent,
            border: `1px solid ${tier.accent}55`,
          }}
        >
          Lv {tier.level.toLocaleString("fa-IR")} · {tier.nameFa}
        </span>
      </div>

      <VaultMeter
        stored={stored}
        capacity={tier.capacity}
        fillPct={fillPct}
        accent={tier.accent}
      />

      {/* Pocket + free space — one slim row */}
      <div className="mt-2.5 flex items-center justify-between rounded-xl border border-border/50 bg-bg/50 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold text-secondary">جیب</span>
          <span className="text-sm font-black tabular-nums text-money">
            {formatMoney(wallet)}
            <span className="mr-0.5 text-xs">◆</span>
          </span>
        </div>
        <div className="text-[10px] font-bold text-secondary">
          {isFull ? (
            <span className="text-fan">پر است</span>
          ) : (
            <>
              جا{" "}
              <span className="tabular-nums text-text">{formatMoney(freeSpace)}</span>
            </>
          )}
        </div>
      </div>

      {/* Single primary — deposit */}
      <EmeraldButton
        onClick={depositAll}
        disabled={!canDeposit}
        className="mt-2.5 h-11 text-sm"
      >
        {isFull
          ? "ظرفیت پر · ارتقا لازم"
          : canDeposit
            ? `ذخیره ${formatMoney(depositAllAmount)}`
            : "پول نقدی برای ذخیره نیست"}
      </EmeraldButton>

      {/* Ladder — tiny */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-secondary">نردبان</span>
        <div className="flex items-center gap-1">
          {tiers.map((t) => {
            const active = t.level === level;
            const done = t.level < level;
            return (
              <div
                key={t.id}
                title={`${t.nameFa} · ${formatMoney(t.capacity)}`}
                className={`flex h-5 min-w-5 items-center justify-center rounded text-[9px] font-black tabular-nums ${
                  active ? "px-1.5" : "px-1"
                }`}
                style={{
                  background: active || done ? `${t.accent}33` : "#1a2433",
                  color: active || done ? t.accent : "#6a7d92",
                  border: `1px solid ${active ? t.accent : "#35465a"}`,
                  boxShadow: active ? `0 0 8px ${t.accent}55` : undefined,
                }}
              >
                {t.level.toLocaleString("fa-IR")}
              </div>
            );
          })}
        </div>
      </div>

      {/* Upgrade — secondary / progressive disclosure */}
      {nextTier ? (
        <div className="mt-2.5">
          {!showUpgradeExpanded ? (
            <button
              type="button"
              onClick={() => setUpgradeOpen(true)}
              className="flex w-full items-center justify-between rounded-xl border border-border/45 bg-bg/35 px-3 py-2 text-right transition hover:border-coin/40"
            >
              <span className="text-[11px] font-black text-text">
                ارتقا ظرفیت → {nextTier.nameFa}
              </span>
              <span className="text-[10px] font-bold tabular-nums text-coin">
                {formatMoney(nextTier.capacity)} · باز
              </span>
            </button>
          ) : (
            <div className="rounded-xl border border-border/45 bg-bg/35 px-3 py-2.5">
              <div className="mb-1.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-black text-text">
                    ارتقا → {nextTier.nameFa}
                  </div>
                  <p className="mt-0.5 text-[10px] font-bold leading-snug text-secondary">
                    اول ذخیره کن · برای {nextTier.nameFa}{" "}
                    {formatMoney(nextTier.upgradeCost)} ◆ لازم است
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
                    width: `${Math.min(100, Math.round((wallet / nextTier.upgradeCost) * 100))}%`,
                  }}
                />
              </div>
              {/* Secondary CTA — shorter, only loud when full/ready */}
              <GoldButton
                onClick={upgrade}
                disabled={!canUpgrade}
                className={`text-xs ${isFull || canUpgrade ? "h-11" : "h-9 opacity-90"}`}
              >
                {canUpgrade
                  ? `ارتقا به سطح ${nextTier.level.toLocaleString("fa-IR")}`
                  : `${formatMoney(upgradeNeed)} دیگر تا ارتقا`}
              </GoldButton>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-2.5 rounded-xl border border-coin/30 bg-coin/10 px-3 py-1.5 text-center text-[10px] font-black text-coin">
          Legendary · حداکثر ظرفیت
        </div>
      )}
    </section>
  );
}
