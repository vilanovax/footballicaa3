"use client";

/**
 * Game shop — lifelines, packs, avatars, and earn-coin lanes.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AVATAR_OPTIONS } from "@/lib/avatars";
import { faNum } from "@/lib/fa-num";
import { useLivePlayer } from "@/components/prototype/LivePlayerContext";
import { ShopIcon } from "@/components/prototype/ShopIcon";

type Aisle = "featured" | "cards" | "packs" | "looks" | "earn";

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

const KIND_GLYPH: Record<ShopItem["kind"], string> = {
  skip: "⇉",
  eliminate: "½",
  extra_life: "+",
};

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
  { id: "earn", label: "کسب سکه" },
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
  {
    href: "/prototype/home2",
    title: "خانه و چک‌این",
    blurb: "استریک ورود و پاداش بازگشت",
    cta: "خانه",
    tone: "soft" as const,
  },
];

export default function ShopPage() {
  const router = useRouter();
  const { player, refresh } = useLivePlayer();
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

  const coin = wallet.coin;
  const featuredPack = packs.find((p) => p.buyable) ?? packs[0] ?? null;
  const hotCard = useMemo(() => {
    const buyable = items.filter((i) => i.buyable);
    return buyable.sort((a, b) => a.coinCost - b.coinCost)[0] ?? items[0] ?? null;
  }, [items]);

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

  async function buyCard(kind: ShopItem["kind"]) {
    if (busy) return;
    const qty = qtyOf(kind);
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
      flash(qty > 1 ? `${faNum(qty)} کارت خرید شد` : "خرید شد");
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

  return (
    <div className="shop-stage space-y-3 pb-6">
      <header className="shop-hero">
        <div className="shop-hero-grid" aria-hidden />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-black tracking-wide text-coin">
              فروشگاه فوتبالیکا
            </p>
            <h1 className="font-display mt-1 text-[30px] font-black leading-none text-text">
              شاپ بازی
            </h1>
            <p className="mt-1.5 max-w-[16rem] text-[12px] font-bold leading-relaxed text-secondary">
              کارت، بسته، ظاهر — بخر و برو ببر
            </p>
          </div>
          <div className="shop-hero-badge" aria-hidden>
            <ShopIcon className="h-6 w-6" />
          </div>
        </div>

        <div className="shop-wallet relative z-10" aria-label="کیف پول خرید">
          <div className="shop-wallet-pill is-coin">
            <span className="shop-wallet-label">سکه خرید</span>
            <span className="shop-wallet-value">{faNum(coin)}</span>
          </div>
          <div className="shop-wallet-pill is-fan">
            <span className="shop-wallet-label">هوادار</span>
            <span className="shop-wallet-value">
              {faNum(wallet.fan || player?.fan || 0)}
            </span>
          </div>
          <div className="shop-wallet-pill is-money">
            <span className="shop-wallet-label">پول</span>
            <span className="shop-wallet-value">
              {faNum(wallet.money || player?.money || 0)}
            </span>
          </div>
        </div>

        {!loading && items.length > 0 ? (
          <div className="shop-owned-belt relative z-10" aria-label="کارت‌های موجودی">
            {items.map((item) => (
              <button
                key={item.kind}
                type="button"
                className="shop-owned-chip"
                onClick={() => setAisle("cards")}
              >
                <span aria-hidden>{KIND_GLYPH[item.kind]}</span>
                <span>{KIND_SHORT[item.kind]}</span>
                <strong>×{faNum(item.owned)}</strong>
              </button>
            ))}
            {coin < (hotCard?.coinCost ?? 0) ? (
              <button
                type="button"
                className="shop-owned-chip is-earn"
                onClick={() => setAisle("earn")}
              >
                سکه کم · کسب
              </button>
            ) : null}
          </div>
        ) : null}
      </header>

      <nav className="shop-aisles shop-aisles-sticky" aria-label="راهروهای شاپ">
        {AISLES.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`shop-aisle${aisle === tab.id ? " is-on" : ""}`}
            onClick={() => setAisle(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {!enabled ? (
        <p className="rounded-xl border border-coin/35 bg-coin/10 px-3 py-2 text-center text-[11px] font-black text-coin">
          خرید موقتاً تعطیل است — ظاهر و کسب سکه باز است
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

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="shop-card h-24 animate-pulse opacity-45" />
          ))}
        </div>
      ) : null}

      {!loading && aisle === "featured" ? (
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
                {featuredPack.savePct > 0 ? (
                  <span className="shop-save">٪{faNum(featuredPack.savePct)}−</span>
                ) : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(Object.keys(KIND_SHORT) as ShopItem["kind"][]).map((k) => {
                  const q = featuredPack.contents[k] ?? 0;
                  if (!q) return null;
                  return (
                    <span key={k} className="shop-chip">
                      {KIND_SHORT[k]} ×{faNum(q)}
                    </span>
                  );
                })}
              </div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div>
                  {featuredPack.listCoin > featuredPack.coinCost ? (
                    <div className="text-[10px] font-bold text-secondary line-through">
                      {faNum(featuredPack.listCoin)} سکه
                    </div>
                  ) : null}
                  <div className="text-[16px] font-black text-coin">
                    {faNum(featuredPack.coinCost)} سکه
                  </div>
                </div>
                <button
                  type="button"
                  disabled={
                    !enabled ||
                    !featuredPack.buyable ||
                    coin < featuredPack.coinCost ||
                    busy === `pack:${featuredPack.id}`
                  }
                  onClick={() => void buyPack(featuredPack.id)}
                  className="game-btn-gold px-4 py-2.5 text-[12px] disabled:opacity-45"
                >
                  {busy === `pack:${featuredPack.id}`
                    ? "…"
                    : coin < featuredPack.coinCost
                      ? "سکه کم"
                      : "خرید ویژه"}
                </button>
              </div>
            </article>
          ) : null}

          <div className="shop-feature-grid">
            {hotCard ? (
              <button
                type="button"
                className="shop-feature-tile"
                onClick={() => setAisle("cards")}
              >
                <span className="shop-feature-kicker">کارت داغ</span>
                <span className="mt-1 block text-[14px] font-black text-text">
                  {hotCard.titleFa}
                </span>
                <span className="mt-1 block text-[11px] font-bold text-coin">
                  از {faNum(hotCard.coinCost)} سکه
                </span>
              </button>
            ) : null}
            <button
              type="button"
              className="shop-feature-tile is-look"
              onClick={() => setAisle("looks")}
            >
              <span className="shop-feature-kicker">ظاهر</span>
              <span className="mt-1 block text-[14px] font-black text-text">آواتار رایگان</span>
              <span className="mt-1 block text-[11px] font-bold text-secondary">
                ۲۸ ظاهر آماده
              </span>
            </button>
            <button
              type="button"
              className="shop-feature-tile is-earn"
              onClick={() => setAisle("earn")}
            >
              <span className="shop-feature-kicker">بدون خرید</span>
              <span className="mt-1 block text-[14px] font-black text-text">سکه بگیر</span>
              <span className="mt-1 block text-[11px] font-bold text-primary">
                سولو · مأموریت · باشگاه
              </span>
            </button>
            <Link href="/prototype/solo" className="shop-feature-tile is-play">
              <span className="shop-feature-kicker">آماده؟</span>
              <span className="mt-1 block text-[14px] font-black text-text">برو سولو</span>
              <span className="mt-1 block text-[11px] font-bold text-secondary">
                کارت‌ها را وسط بازی مصرف کن
              </span>
            </Link>
          </div>
        </div>
      ) : null}

      {!loading && aisle === "cards" ? (
        <section className="space-y-2.5" aria-label="کارت‌های کمکی">
          <div className="flex items-end justify-between gap-2 px-0.5">
            <div>
              <h2 className="text-[15px] font-black text-text">کارت‌های کمکی</h2>
              <p className="text-[10px] font-bold text-secondary">
                قبل از سوت بخر · وسط سولو / باشگاه مصرف کن
              </p>
            </div>
            <button
              type="button"
              className="text-[10px] font-black text-coin"
              onClick={() => setAisle("packs")}
            >
              بسته‌ها ←
            </button>
          </div>
          {items.map((item) => {
            const qty = qtyOf(item.kind);
            const total = item.coinCost * qty;
            const canBuy =
              enabled &&
              item.buyable !== false &&
              item.coinCost > 0 &&
              coin >= total &&
              busy !== item.kind;
            return (
              <article
                key={item.kind}
                className="shop-card"
                style={{ ["--shop-accent" as string]: item.accent ?? "#69dda0" }}
              >
                <div className="shop-card-glyph" aria-hidden>
                  {KIND_GLYPH[item.kind]}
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
                          onClick={() =>
                            setQtyByKind((prev) => ({ ...prev, [item.kind]: n }))
                          }
                        >
                          {faNum(n)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={() => void buyCard(item.kind)}
                      className="game-btn-gold shrink-0 px-3.5 py-2 text-[12px] disabled:opacity-45"
                    >
                      {busy === item.kind
                        ? "…"
                        : item.coinCost <= 0 || item.buyable === false
                          ? "غیرفعال"
                          : coin < total
                            ? "سکه کم"
                            : `${faNum(total)} سکه`}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : null}

      {!loading && aisle === "packs" ? (
        <section className="space-y-2.5" aria-label="بسته‌ها">
          <div className="px-0.5">
            <h2 className="text-[15px] font-black text-text">بسته‌های صرفه‌جو</h2>
            <p className="text-[10px] font-bold text-secondary">
              چند کارت با یک کلیک — ارزان‌تر از تکی
            </p>
          </div>
          {packs.map((pack) => {
            const canBuy =
              enabled &&
              pack.buyable &&
              pack.coinCost > 0 &&
              coin >= pack.coinCost &&
              busy !== `pack:${pack.id}`;
            return (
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
                  {pack.savePct > 0 ? (
                    <span className="shop-save">٪{faNum(pack.savePct)}−</span>
                  ) : null}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(Object.keys(KIND_SHORT) as ShopItem["kind"][]).map((k) => {
                    const q = pack.contents[k] ?? 0;
                    if (!q) return null;
                    return (
                      <span key={k} className="shop-chip">
                        {KIND_GLYPH[k]} {KIND_SHORT[k]} ×{faNum(q)}
                      </span>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                  <div>
                    {pack.listCoin > pack.coinCost ? (
                      <div className="text-[10px] font-bold text-secondary line-through">
                        {faNum(pack.listCoin)}
                      </div>
                    ) : null}
                    <div className="text-[15px] font-black text-coin">
                      {faNum(pack.coinCost)} سکه
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={() => void buyPack(pack.id)}
                    className="game-btn-gold px-3.5 py-2 text-[12px] disabled:opacity-45"
                  >
                    {busy === `pack:${pack.id}`
                      ? "…"
                      : !pack.buyable
                        ? "غیرفعال"
                        : coin < pack.coinCost
                          ? "سکه کم"
                          : "خرید بسته"}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      ) : null}

      {!loading && aisle === "looks" ? (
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
      ) : null}

      {!loading && aisle === "earn" ? (
        <section className="space-y-2.5" aria-label="کسب سکه">
          <div className="px-0.5">
            <h2 className="text-[15px] font-black text-text">سکه بدون خرید</h2>
            <p className="text-[10px] font-bold text-secondary">
              بازی کن، مأموریت بزن، برگرد به شاپ
            </p>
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
      ) : null}

      <p className="px-1 pt-1 text-center text-[10px] font-bold leading-relaxed text-secondary/90">
        خرید با سکه داخل‌بازی · کارت‌ها در سولو و مسیر باشگاه مصرف می‌شوند
      </p>
    </div>
  );
}
