"use client";

import { useMemo, useState } from "react";
import {
  VAULT_TIERS,
  demoPlayer,
  getVaultTier,
} from "@/lib/prototype-data";
import { EmeraldButton, GoldButton } from "./ui";

function formatMoney(n: number) {
  return n.toLocaleString("en-US");
}

function VaultHero({
  stored,
  capacity,
  fillPct,
  accent,
  level,
  nameFa,
}: {
  stored: number;
  capacity: number;
  fillPct: number;
  accent: string;
  level: number;
  nameFa: string;
}) {
  const clamped = Math.max(0, Math.min(100, fillPct));

  return (
    <div className="relative mx-auto w-full max-w-[240px]">
      <div
        className="pointer-events-none absolute inset-x-4 -bottom-1 h-10 rounded-full blur-2xl"
        style={{ background: `radial-gradient(circle, ${accent}66 0%, transparent 70%)` }}
      />

      <div
        className="relative overflow-hidden rounded-[32px] border-2 px-4 pb-4 pt-5"
        style={{
          borderColor: `${accent}99`,
          background:
            "linear-gradient(165deg, #314660 0%, #1a2a3c 45%, #0e1620 100%)",
          boxShadow: `0 18px 40px rgba(0,0,0,0.55), 0 0 36px ${accent}28, inset 0 1px 0 rgba(255,255,255,0.16)`,
        }}
      >
        {[
          "top-3 right-3",
          "top-3 left-3",
          "bottom-3 right-3",
          "bottom-3 left-3",
        ].map((pos) => (
          <span
            key={pos}
            className={`absolute h-2.5 w-2.5 rounded-full border border-black/50 bg-gradient-to-br from-[#c5d0da] to-[#5a6a78] ${pos}`}
          />
        ))}

        <div className="mb-3 flex items-center justify-center gap-2">
          <span
            className="rounded-full px-2.5 py-0.5 text-[10px] font-black"
            style={{ background: `${accent}22`, color: accent, border: `1px solid ${accent}66` }}
          >
            Lv {level.toLocaleString("fa-IR")} · {nameFa}
          </span>
        </div>

        {/* Door */}
        <div className="relative mx-auto aspect-square w-[86%] overflow-hidden rounded-[26px] border border-white/10 bg-[#0b121a] shadow-[inset_0_8px_24px_rgba(0,0,0,0.65)]">
          <div
            className="absolute inset-x-0 bottom-0 transition-all duration-500 ease-out"
            style={{
              height: `${clamped}%`,
              background: `linear-gradient(180deg, ${accent}e6 0%, ${accent}66 100%)`,
              boxShadow: `0 0 28px ${accent}88`,
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)",
              backgroundSize: "14px 14px",
            }}
          />

          {/* Big stored amount — the only number player needs */}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
            <div
              className="relative mb-1 flex h-12 w-12 items-center justify-center rounded-full border-[3px] bg-[#0a1018]/85"
              style={{ borderColor: accent, boxShadow: `0 0 18px ${accent}55` }}
            >
              <div
                className="h-2 w-2 rounded-full"
                style={{ background: accent, boxShadow: `0 0 10px ${accent}` }}
              />
            </div>
            <div className="text-[10px] font-bold text-secondary">داخل صندوق</div>
            <div
              className="text-2xl font-black tabular-nums leading-none drop-shadow"
              style={{ color: accent }}
            >
              {formatMoney(stored)}
            </div>
            <div className="mt-1 text-[10px] font-bold tabular-nums text-text/80">
              از {formatMoney(capacity)}
            </div>
          </div>
        </div>

        {/* Slim fill bar under door */}
        <div className="mx-auto mt-3 h-2 w-[86%] overflow-hidden rounded-full bg-bg/80">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${clamped}%`,
              background: `linear-gradient(90deg, ${accent}, #34B374)`,
            }}
          />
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

  const tier = useMemo(() => getVaultTier(level), [level]);
  const nextTier = useMemo(
    () => VAULT_TIERS.find((t) => t.level === level + 1) ?? null,
    [level],
  );

  const fillPct = Math.round((stored / Math.max(tier.capacity, 1)) * 100);
  const freeSpace = Math.max(0, tier.capacity - stored);
  const canDeposit = wallet > 0 && freeSpace > 0;
  const depositAllAmount = Math.min(wallet, freeSpace);
  const canUpgrade = Boolean(nextTier) && wallet >= (nextTier?.upgradeCost ?? Infinity);
  const upgradeNeed = nextTier ? Math.max(0, nextTier.upgradeCost - wallet) : 0;
  const isFull = freeSpace <= 0;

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
    flash(`⬆️ ${nextTier.nameFa} · ظرفیت ${formatMoney(nextTier.capacity)}`);
  }

  return (
    <section
      className={`relative overflow-hidden rounded-[24px] border-2 p-4 ${pulse ? "vault-pulse" : ""}`}
      style={{
        borderColor: `${tier.accent}55`,
        background:
          "radial-gradient(ellipse 90% 55% at 50% -10%, rgba(105,221,160,0.16) 0%, transparent 55%), linear-gradient(165deg, #24364c 0%, #142232 100%)",
        boxShadow: `0 12px 32px rgba(0,0,0,0.45), 0 0 28px ${tier.accent}14`,
      }}
    >
      {toast ? (
        <div className="absolute left-1/2 top-3 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-money/40 bg-bg/95 px-3 py-1.5 text-[11px] font-black text-money shadow-lg animate-fade-pop">
          {toast}
        </div>
      ) : null}

      {/* Title row — one job */}
      <div className="mb-3 text-center">
        <h2 className="text-base font-black text-text">گاوصندوق</h2>
        <p className="mt-0.5 text-[11px] font-bold text-secondary">
          پول برنده‌ات را اینجا قفل کن
        </p>
      </div>

      <VaultHero
        stored={stored}
        capacity={tier.capacity}
        fillPct={fillPct}
        accent={tier.accent}
        level={tier.level}
        nameFa={tier.nameFa}
      />

      {/* Pocket money — simple */}
      <div className="mt-4 flex items-center justify-between rounded-2xl border border-border/60 bg-bg/55 px-3.5 py-3">
        <div>
          <div className="text-[10px] font-bold text-secondary">در جیب تو</div>
          <div className="text-lg font-black tabular-nums text-money">
            {formatMoney(wallet)}
            <span className="mr-1 text-sm">◆</span>
          </div>
        </div>
        <div className="text-left text-[10px] font-bold text-secondary">
          {isFull ? (
            <span className="text-fan">صندوق پر است</span>
          ) : (
            <>
              جا برای{" "}
              <span className="tabular-nums text-text">{formatMoney(freeSpace)}</span>
            </>
          )}
        </div>
      </div>

      {/* One primary action */}
      <EmeraldButton
        onClick={depositAll}
        disabled={!canDeposit}
        className="mt-3 text-sm"
      >
        {isFull
          ? "ظرفیت پر · ارتقا لازم"
          : canDeposit
            ? `ذخیره ${formatMoney(depositAllAmount)} در صندوق`
            : "پول نقدی برای ذخیره نیست"}
      </EmeraldButton>

      {/* Level dots — glanceable ladder */}
      <div className="mt-4 flex items-center justify-center gap-1.5">
        {VAULT_TIERS.map((t) => {
          const active = t.level === level;
          const done = t.level < level;
          return (
            <div
              key={t.id}
              title={`${t.nameFa} · ${formatMoney(t.capacity)}`}
              className={`h-2 rounded-full transition-all ${
                active ? "w-6" : "w-2"
              }`}
              style={{
                background: active || done ? t.accent : "#35465a",
                opacity: active ? 1 : done ? 0.7 : 0.35,
                boxShadow: active ? `0 0 10px ${t.accent}` : undefined,
              }}
            />
          );
        })}
      </div>

      {/* Upgrade — secondary, compact */}
      {nextTier ? (
        <div className="mt-3 rounded-2xl border border-border/50 bg-bg/40 px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[11px] font-black text-text">
                ارتقا → {nextTier.nameFa}
              </div>
              <div className="text-[10px] font-bold text-secondary">
                ظرفیت {formatMoney(nextTier.capacity)}
              </div>
            </div>
            <div className="shrink-0 text-[11px] font-black tabular-nums text-coin">
              {formatMoney(nextTier.upgradeCost)} ◆
            </div>
          </div>
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-bg">
            <div
              className="h-full rounded-full bg-gradient-to-l from-coin to-[#B8942E] transition-all"
              style={{
                width: `${Math.min(100, Math.round((wallet / nextTier.upgradeCost) * 100))}%`,
              }}
            />
          </div>
          <GoldButton
            onClick={upgrade}
            disabled={!canUpgrade}
            className="h-11 text-xs"
          >
            {canUpgrade
              ? `ارتقا به سطح ${nextTier.level.toLocaleString("fa-IR")}`
              : `${formatMoney(upgradeNeed)} دیگر تا ارتقا`}
          </GoldButton>
        </div>
      ) : (
        <div className="mt-3 rounded-2xl border border-coin/35 bg-coin/10 px-3 py-2 text-center text-[11px] font-black text-coin">
          Legendary · حداکثر ظرفیت
        </div>
      )}
    </section>
  );
}
