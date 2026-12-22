"use client";

import Link from "next/link";
import {
  useState,
  type ButtonHTMLAttributes,
  type MouseEventHandler,
  type ReactNode,
} from "react";
import { faNum } from "@/lib/fa-num";
import { CoinIcon, FanIcon, MoneyIcon } from "./CurrencyIcon";

export function FutureBadge({ children = "بعداً" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-border/80 bg-elevated px-2 py-0.5 text-[11px] font-bold text-secondary">
      {children}
    </span>
  );
}

export function ShipBadge() {
  return (
    <span className="angled-tag rounded-md border border-primary/40 bg-primary/15 px-2 py-0.5">
      <span className="text-[10px] font-black text-primary">نسخه فعلی</span>
    </span>
  );
}

export function ProgressBar({
  value,
  max,
  className = "bg-primary",
}: {
  value: number;
  max: number;
  className?: string;
}) {
  const pct = Math.min(100, Math.round((value / Math.max(max, 1)) * 100));
  return (
    <div className="h-2 overflow-hidden rounded-full bg-bg">
      <div className={`h-full rounded-full ${className}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

type BtnProps = {
  children: ReactNode;
  href?: string;
  className?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export function EmeraldButton({ children, href, className = "", ...rest }: BtnProps) {
  const cls = `game-btn-emerald inline-flex w-full items-center justify-center gap-2 px-4 text-sm ${className}`;
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  );
}

export function BlueButton({ children, href, className = "", ...rest }: BtnProps) {
  const cls = `game-btn-blue inline-flex w-full items-center justify-center gap-2 px-4 text-sm ${className}`;
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  );
}

export function DarkButton({ children, href, className = "", ...rest }: BtnProps) {
  const cls = `game-btn-dark inline-flex w-full items-center justify-center gap-2 px-4 text-sm ${className}`;
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  );
}

export function GoldButton({ children, href, className = "", onClick, ...rest }: BtnProps) {
  const cls = `game-btn-gold inline-flex w-full items-center justify-center gap-2 px-4 text-sm ${className}`;
  if (href) {
    return (
      <Link
        href={href}
        className={cls}
        onClick={onClick as MouseEventHandler<HTMLAnchorElement> | undefined}
      >
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}

const WALLET = [
  {
    id: "coin",
    label: "سکه",
    hint: "برای خرید در فروشگاه",
    amountClass: "text-coin",
    icon: <CoinIcon className="hud-coin-icon" />,
  },
  {
    id: "money",
    label: "پول",
    hint: "قابل خرج و واریز به گاوصندوق",
    amountClass: "text-money",
    icon: <MoneyIcon className="hud-money-icon" />,
  },
  {
    id: "fan",
    label: "هوادار",
    hint: "از نتیجهٔ دوئل رتبه‌ای جمع می‌شود",
    amountClass: "text-fan",
    icon: <FanIcon className="hud-fan-icon" />,
  },
] as const;

export function WalletPills({
  coin,
  money,
  fan,
}: {
  coin: number;
  money: number;
  fan: number;
}) {
  const amounts = { coin, money, fan };
  const [open, setOpen] = useState<(typeof WALLET)[number]["id"] | null>(null);
  const active = WALLET.find((item) => item.id === open) ?? null;

  return (
    <div className="contents">
      <div className="hud-pill hud-wallet flex shrink-0 items-center gap-0.5 rounded-full px-1 py-0.5">
        {WALLET.map((item) => {
          const selected = open === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              aria-label={`${item.label} ${faNum(amounts[item.id])}. ${item.hint}`}
              onClick={() => setOpen(selected ? null : item.id)}
              className={`flex min-h-9 min-w-0 items-center gap-0.5 rounded-full px-0.5 font-black ${item.amountClass} ${
                selected ? "bg-bg/70" : ""
              }`}
            >
              {item.icon}
              <span className="num-fa hud-wallet-amount">{faNum(amounts[item.id])}</span>
            </button>
          );
        })}
      </div>
      {active ? (
        <p className="basis-full px-0.5 text-[12px] font-bold leading-snug text-secondary">
          <span className="text-text">{active.label}.</span> {active.hint}
        </p>
      ) : null}
    </div>
  );
}
