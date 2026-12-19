"use client";

/**
 * Game shop — lifelines, packs, avatars.
 * Earn-coin lanes open only when the wallet cannot cover a buy.
 */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AVATAR_OPTIONS } from "@/lib/avatars";
import { faNum } from "@/lib/fa-num";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { CoinIcon } from "@/components/prototype/CurrencyIcon";
import { ShopIcon } from "@/components/prototype/ShopIcon";

type Aisle = "featured" | "cards" | "packs" | "looks";

type ShopItem = {
  kind: "skip" | "eliminate" | "extra_life";
  titleFa: string;
  blurbFa: string;
  useFa?: string;
  accent?: string;
  coinCost: number;
  owned: number;
  buyable?: boolean;
};

type ShopPack = {
  id: string;
  titleFa: string;
  blurbFa: string;
  badgeFa: string;
  accent: string;
  contents: Partial<Record<ShopItem["kind"], number>>;
  listCoin: number;
  coinCost: number;
  savePct: number;
  buyable: boolean;
};

type Wallet = { coin: number; fan: number; money: number };

const KIND_SHORT: Record<ShopItem["kind"], string> = {
  skip: "رد",
  eliminate: "حذف",
  extra_life: "جان",
};

const AISLES: { id: Aisle; label: string }[] = [
  { id: "featured", label: "ویژه" },
  { id: "cards", label: "کارت" },
  { id: "packs", label: "بسته" },
  { id: "looks", label: "ظاهر" },
];

const EARN_LANES = [
  {
    href: "/prototype/solo",
    title: "سولو کلاسیک",
    blurb: "۱۰ سؤال · پاداش سکه و تجربه",
    cta: "برو بازی",
    tone: "emerald" as const,
  },
  {
    href: "/prototype/clubs",
    title: "مسیر باشگاه",
    blurb: "با کارت کمکی خان‌ها را باز کن",
    cta: "باشگاه‌ها",
    tone: "gold" as const,
  },
  {
    href: "/prototype/missions2",
    title: "مأموریت‌ها",
    blurb: "روزانه و هفتگی · سکه و جایزه",
    cta: "مأموریت",
    tone: "soft" as const,
  },
];

function LifelineIcon({ kind }: { kind: ShopItem["kind"] }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "shop-life-icon",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  if (kind === "skip") {
    return (
      <svg {...common}>
        <path d="M5 8l6 4-6 4V8z" fill="currentColor" stroke="none" />
        <path d="M13 8l6 4-6 4V8z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === "eliminate") {
    return (
      <svg {...common}>
        <rect x="4.2" y="5.2" width="6.2" height="6.2" rx="1.2" />
        <rect x="13.6" y="5.2" width="6.2" height="6.2" rx="1.2" opacity="0.4" />
        <rect x="4.2" y="12.6" width="6.2" height="6.2" rx="1.2" opacity="0.4" />
        <rect x="13.6" y="12.6" width="6.2" height="6.2" rx="1.2" />
        <path d="M14.8 7.2l3.2 3.2M18 7.2l-3.2 3.2" />
        <path d="M5.4 14.6l3.2 3.2M8.6 14.6L5.4 17.8" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path
        d="M12 20s-6-3.4-6-8a3.4 3.4 0 016-2.2A3.4 3.4 0 0118 12c0 4.6-6 8-6 8z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M12 9.4v3.4M10.3 11.1h3.4" stroke="#0d1821" strokeWidth="1.8" />
    </svg>
  );
}

function SaveBadge({ pct }: { pct: number }) {
  if (pct <= 0) return null;
  return (
    <span className="shop-save" dir="ltr">
      −{faNum(pct)}٪
    </span>
  );
}

function BuyButton({
  label,
  busyLabel,
  cost,
  coin,
  disabled,
  busy,
  wide,
  onBuy,
  onEarn,
}: {
  label: ReactNode;
  busyLabel?: string;
  cost: number;
  coin: number;
  disabled?: boolean;
  busy: boolean;
  wide?: boolean;
  onBuy: () => void;
  onEarn: () => void;
}) {
  const gold = `game-btn-gold ${wide ? "shop-buy-wide" : "shrink-0"} px-3.5 py-2.5 text-[12px]`;
  const earn = `shop-earn-btn ${wide ? "shop-buy-wide" : ""} px-3.5 py-2.5 text-[12px]`;
  if (busy) {
    return (
      <button type="button" className={gold} disabled>
        {busyLabel ?? "…"}
      </button>
    );
  }
  if (disabled) {
    return (
      <button type="button" className={`${gold} disabled:opacity-45`} disabled>
        غیرفعال
      </button>
    );
  }
  if (coin < cost) {
    return (
      <button type="button" className={earn} onClick={onEarn}>
        کسب سکه
      </button>
    );
  }
  return (
    <button type="button" className={gold} onClick={onBuy}>
      <span className="inline-flex items-center gap-1">{label}</span>
    </button>
  );
}

function PackBuyFoot({
  pack,
  coin,
  enabled,
  busy,
  onBuy,
  onEarn,
}: {
  pack: ShopPack;
  coin: number;
  enabled: boolean;
  busy: boolean;
  onBuy: () => void;
  onEarn: () => void;
}) {
  return (
    <div className="shop-deal-foot">
      {pack.listCoin > pack.coinCost ? (
        <p className="shop-list-price">
          <span className="shop-list-was" dir="ltr">
            {faNum(pack.listCoin)}
          </span>
          <CoinIcon />
        </p>
      ) : null}
      <BuyButton
        label={
          <>
            خرید بسته · {faNum(pack.coinCost)}
            <CoinIcon />
          </>
        }
        cost={pack.coinCost}
        coin={coin}
        disabled={!enabled || !pack.buyable}
        busy={busy}
        wide
        onBuy={onBuy}
        onEarn={onEarn}
      />
    </div>
  );
}

function PackContents({ pack }: { pack: ShopPack }) {
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {(Object.keys(KIND_SHORT) as ShopItem["kind"][]).map((k) => {
        const q = pack.contents[k] ?? 0;
        if (!q) return null;
        return (
          <span key={k} className="shop-chip">
            <LifelineIcon kind={k} />
            {KIND_SHORT[k]} ×{faNum(q)}
          </span>
        );
      })}
    </div>
  );
}

function CardRow({
  item,
  qty,
  coin,
  enabled,
  busy,
  onQty,
  onBuy,
  onEarn,
}: {
  item: ShopItem;
  qty: number;
  coin: number;
  enabled: boolean;
  busy: boolean;
  onQty: (n: number) => void;
  onBuy: () => void;
  onEarn: () => void;
}) {
  const total = item.coinCost * qty;
  const buyable = enabled && item.buyable !== false && item.coinCost > 0;
  return (
    <article
      className="shop-card"
      style={{ ["--shop-accent" as string]: item.accent ?? "#69dda0" }}
    >
      <div className="shop-card-glyph" aria-hidden>
        <LifelineIcon kind={item.kind} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[14px] font-black text-text">{item.titleFa}</h3>
          <span className="shop-owned">×{faNum(item.owned)}</span>
        </div>
        <p className="mt-1 text-[11px] font-bold leading-relaxed text-secondary">
          {item.blurbFa}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="shop-qty" role="group" aria-label="تعداد">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                className={`shop-qty-btn${qty === n ? " is-on" : ""}`}
                onClick={() => onQty(n)}
              >
                {faNum(n)}
              </button>
            ))}
          </div>
          <BuyButton
            label={
              <>
                خرید · {faNum(total)}
                <CoinIcon />
              </>
            }
            cost={total}
            coin={coin}
            disabled={!buyable}
            busy={busy}
            onBuy={onBuy}
            onEarn={onEarn}
          />
        </div>
      </div>
    </article>
  );
}

function CompactCard({
  item,
  coin,
  enabled,
  busy,
  onBuy,
  onEarn,
}: {
  item: ShopItem;
  coin: number;
  enabled: boolean;
  busy: boolean;
  onBuy: () => void;
  onEarn: () => void;
}) {
  const buyable = enabled && item.buyable !== false && item.coinCost > 0;
  return (
    <article
      className="shop-card shop-card-compact"
      style={{ ["--shop-accent" as string]: item.accent ?? "#69dda0" }}
    >
      <div className="shop-card-glyph" aria-hidden>
        <LifelineIcon kind={item.kind} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <h3 className="text-[13px] font-black text-text">{item.titleFa}</h3>
          <span className="shop-owned">×{faNum(item.owned)}</span>
        </div>
        <p className="mt-0.5 text-[10px] font-bold text-secondary line-clamp-1">
          {item.useFa ?? item.blurbFa}
        </p>
      </div>
      <BuyButton
        label={
          <>
            خرید · {faNum(item.coinCost)}
            <CoinIcon />
          </>
        }
        cost={item.coinCost}
        coin={coin}
        disabled={!buyable}
        busy={busy}
        onBuy={onBuy}
        onEarn={onEarn}
      />
    </article>
  );
}

function EarnPanel({ onClose }: { onClose: () => void }) {
  return (
    <section className="shop-earn-panel" aria-label="کسب سکه">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div>
          <h2 className="text-[15px] font-black text-text">سکه کم است</h2>
          <p className="text-[10px] font-bold text-secondary">بازی کن، برگرد بخر</p>
        </div>
        <button type="button" className="shop-earn-close" onClick={onClose}>
          بستن
        </button>
      </div>
      {EARN_LANES.map((lane) => (
        <Link
          key={lane.href}
          href={lane.href}
          className={`shop-earn shop-earn-${lane.tone}`}
        >
          <div className="min-w-0">
            <h3 className="text-[14px] font-black text-text">{lane.title}</h3>
            <p className="mt-0.5 text-[11px] font-bold text-secondary">{lane.blurb}</p>
          </div>
          <span className="shop-earn-cta">{lane.cta}</span>
        </Link>
      ))}
    </section>
  );
}

export default function ShopPage() {
  const router = useRouter();
  const { refresh } = useLivePlayer();
  const [aisle, setAisle] = useState<Aisle>("featured");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [wallet, setWallet] = useState<Wallet>({ coin: 0, fan: 0, money: 0 });
  const [avatarKey, setAvatarKey] = useState<string | null>(null);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [packs, setPacks] = useState<ShopPack[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [qtyByKind, setQtyByKind] = useState<Record<string, number>>({});
  const [showEarn, setShowEarn] = useState(false);

  const coin = wallet.coin;
  const featuredPack = packs.find((p) => p.buyable) ?? packs[0] ?? null;

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/shop");
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        enabled?: boolean;
        coin?: number;
        fan?: number;
        money?: number;
        wallet?: Wallet;
        avatarKey?: string | null;
        items?: ShopItem[];
        packs?: ShopPack[];
      };
      if (res.status === 401) {
        router.push("/prototype/login?next=/prototype/shop");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "بارگذاری شاپ ناموفق");
        return;
      }
      setEnabled(data.enabled !== false);
      setWallet(
        data.wallet ?? {
          coin: data.coin ?? 0,
          fan: data.fan ?? 0,
          money: data.money ?? 0,
        },
      );
      setAvatarKey(data.avatarKey ?? null);
      setItems(data.items ?? []);
      setPacks(data.packs ?? []);
      setError("");
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1800);
  }

  function qtyOf(kind: string) {
    return Math.max(1, Math.min(5, qtyByKind[kind] ?? 1));
  }

  function openEarn() {
    setShowEarn(true);
  }

  async function buyCard(kind: ShopItem["kind"], forceQty?: number) {
    if (busy) return;
    const qty = forceQty ?? qtyOf(kind);
    setBusy(kind);
    setError("");
    try {
      const res = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, qty }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        wallet?: Wallet;
        coin?: number;
        items?: ShopItem[];
        packs?: ShopPack[];
      };
      if (res.status === 401) {
        router.push("/prototype/login?next=/prototype/shop");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "خرید ناموفق");
        return;
      }
      if (data.wallet) setWallet(data.wallet);
      else if (typeof data.coin === "number") setWallet((w) => ({ ...w, coin: data.coin! }));
      if (data.items) setItems(data.items);
      if (data.packs) setPacks(data.packs);
      setShowEarn(false);
      flash(
        qty > 1
          ? `${faNum(qty)} ${KIND_SHORT[kind]} خرید شد`
          : `${KIND_SHORT[kind]} خرید شد`,
      );
      void refresh();
    } catch {
      setError("خرید انجام نشد");
    } finally {
      setBusy(null);
    }
  }

  async function buyPack(packId: string) {
    if (busy) return;
    setBusy(`pack:${packId}`);
    setError("");
    try {
      const res = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pack", packId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        wallet?: Wallet;
        coin?: number;
        items?: ShopItem[];
        packs?: ShopPack[];
      };
      if (res.status === 401) {
        router.push("/prototype/login?next=/prototype/shop");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "خرید بسته ناموفق");
        return;
      }
      if (data.wallet) setWallet(data.wallet);
      else if (typeof data.coin === "number") setWallet((w) => ({ ...w, coin: data.coin! }));
      if (data.items) setItems(data.items);
      if (data.packs) setPacks(data.packs);
      setShowEarn(false);
      flash("بسته خرید شد");
      void refresh();
    } catch {
      setError("خرید بسته انجام نشد");
    } finally {
      setBusy(null);
    }
  }

  async function equipAvatar(key: string) {
    if (busy || key === avatarKey) return;
    setBusy(`avatar:${key}`);
    setError("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarKey: key }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        user?: { avatarKey?: string | null };
      };
      if (res.status === 401) {
        router.push("/prototype/login?next=/prototype/shop");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "تعویض آواتار ناموفق");
        return;
      }
      setAvatarKey(data.user?.avatarKey ?? key);
      flash("ظاهر عوض شد");
      void refresh();
    } catch {
      setError("تعویض آواتار انجام نشد");
    } finally {
      setBusy(null);
    }
  }

  let body: ReactNode = null;
  if (loading) {
    body = (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="shop-card h-24 animate-pulse opacity-45" />
        ))}
      </div>
    );
  } else if (showEarn) {
    body = <EarnPanel onClose={() => setShowEarn(false)} />;
  } else if (aisle === "featured") {
    body = (
      <div className="space-y-3">
        {featuredPack ? (
          <article
            className="shop-deal"
            style={{ ["--shop-accent" as string]: featuredPack.accent }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="shop-deal-badge">{featuredPack.badgeFa}</span>
                <h2 className="mt-1.5 text-[17px] font-black text-text">
                  {featuredPack.titleFa}
                </h2>
                <p className="mt-1 text-[11px] font-bold text-secondary">
                  {featuredPack.blurbFa}
                </p>
              </div>
              <SaveBadge pct={featuredPack.savePct} />
            </div>
            <PackContents pack={featuredPack} />
            <PackBuyFoot
              pack={featuredPack}
              coin={coin}
              enabled={enabled}
              busy={busy === `pack:${featuredPack.id}`}
              onBuy={() => void buyPack(featuredPack.id)}
              onEarn={openEarn}
            />
          </article>
        ) : null}

        <div className="shop-section-head">
          <h2 className="text-[14px] font-black text-text">کارت‌های کمکی</h2>
          <button
            type="button"
            className="shop-section-link"
            onClick={() => setAisle("cards")}
          >
            همه کارت‌ها
          </button>
        </div>
        <div className="space-y-2">
          {items.map((item) => (
            <CompactCard
              key={item.kind}
              item={item}
              coin={coin}
              enabled={enabled}
              busy={busy === item.kind}
              onBuy={() => void buyCard(item.kind, 1)}
              onEarn={openEarn}
            />
          ))}
        </div>
      </div>
    );
  } else if (aisle === "cards") {
    body = (
      <section className="space-y-2.5" aria-label="کارت‌های کمکی">
        <div className="px-0.5">
          <h2 className="text-[15px] font-black text-text">کارت‌های کمکی</h2>
          <p className="text-[10px] font-bold text-secondary">
            قبل از سوت بخر · وسط سولو / باشگاه مصرف کن
          </p>
        </div>
        {items.map((item) => (
          <CardRow
            key={item.kind}
            item={item}
            qty={qtyOf(item.kind)}
            coin={coin}
            enabled={enabled}
            busy={busy === item.kind}
            onQty={(n) => setQtyByKind((prev) => ({ ...prev, [item.kind]: n }))}
            onBuy={() => void buyCard(item.kind)}
            onEarn={openEarn}
          />
        ))}
      </section>
    );
  } else if (aisle === "packs") {
    body = (
      <section className="space-y-2.5" aria-label="بسته‌ها">
        <div className="px-0.5">
          <h2 className="text-[15px] font-black text-text">بسته‌های صرفه‌جو</h2>
          <p className="text-[10px] font-bold text-secondary">
            چند کارت با یک کلیک — ارزان‌تر از تکی
          </p>
        </div>
        {packs.map((pack) => (
          <article
            key={pack.id}
            className="shop-pack"
            style={{ ["--shop-accent" as string]: pack.accent }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-[15px] font-black text-text">{pack.titleFa}</h3>
                  <span className="shop-deal-badge">{pack.badgeFa}</span>
                </div>
                <p className="mt-1 text-[11px] font-bold text-secondary">{pack.blurbFa}</p>
              </div>
              <SaveBadge pct={pack.savePct} />
            </div>
            <PackContents pack={pack} />
            <PackBuyFoot
              pack={pack}
              coin={coin}
              enabled={enabled}
              busy={busy === `pack:${pack.id}`}
              onBuy={() => void buyPack(pack.id)}
              onEarn={openEarn}
            />
          </article>
        ))}
      </section>
    );
  } else if (aisle === "looks") {
    body = (
      <section className="space-y-3" aria-label="ظاهر">
        <div className="px-0.5">
          <h2 className="text-[15px] font-black text-text">ظاهر بازیکن</h2>
          <p className="text-[10px] font-bold text-secondary">
            الان رایگان است — لمس کن تا فعال شود
          </p>
        </div>
        <div className="shop-avatar-grid">
          {AVATAR_OPTIONS.map((av) => {
            const on = avatarKey === av.key;
            return (
              <button
                key={av.key}
                type="button"
                disabled={busy === `avatar:${av.key}`}
                onClick={() => void equipAvatar(av.key)}
                className={`shop-avatar${on ? " is-on" : ""}`}
                aria-pressed={on}
                title={av.label}
              >
                <Image
                  src={av.src}
                  alt={av.label}
                  width={72}
                  height={72}
                  className="h-full w-full object-cover"
                />
                {on ? <span className="shop-avatar-check">✓</span> : null}
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="shop-stage space-y-3 pb-6">
      <header className="shop-top">
        <h1 className="inline-flex items-center gap-1.5 text-[17px] font-black text-text">
          <ShopIcon className="h-8 w-8" />
          فروشگاه
        </h1>
        {!loading && items.length > 0 ? (
          <div className="shop-owned-belt" aria-label="آیتم‌های من">
            <span className="shop-owned-label">آیتم‌های من</span>
            {items.map((item) => (
              <button
                key={item.kind}
                type="button"
                className={`shop-owned-chip is-${item.kind}`}
                onClick={() => {
                  setShowEarn(false);
                  setAisle("cards");
                }}
              >
                <LifelineIcon kind={item.kind} />
                <span>{KIND_SHORT[item.kind]}</span>
                <strong>×{faNum(item.owned)}</strong>
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <nav className="shop-aisles shop-aisles-sticky" aria-label="راهروهای شاپ">
        {AISLES.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`shop-aisle${aisle === tab.id && !showEarn ? " is-on" : ""}`}
            onClick={() => {
              setShowEarn(false);
              setAisle(tab.id);
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {!enabled ? (
        <p className="rounded-xl border border-coin/35 bg-coin/10 px-3 py-2 text-center text-[11px] font-black text-coin">
          خرید موقتاً تعطیل است — ظاهر باز است
        </p>
      ) : null}
      {toast ? (
        <p className="rounded-xl border border-primary/40 bg-primary/15 px-3 py-2 text-center text-[11px] font-black text-primary animate-fade-pop">
          {toast}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      ) : null}

      {body}

      <p className="px-1 pt-1 text-center text-[10px] font-bold leading-relaxed text-secondary/90">
        خرید با سکه · کارت‌ها در سولو و مسیر باشگاه مصرف می‌شوند
      </p>
    </div>
  );
}
