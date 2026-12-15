"use client";

import Link from "next/link";
import {
  useState,
  type ButtonHTMLAttributes,
  type MouseEventHandler,
  type ReactNode,
} from "react";
import { faNum } from "@/lib/fa-num";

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
    icon: (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden>
        <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="8" cy="8" r="2.2" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "money",
    label: "پول",
    hint: "قابل خرج و واریز به گاوصندوق",
    amountClass: "text-money",
    icon: (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden>
        <rect x="1.5" y="4" width="13" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="8" cy="8" r="1.7" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "fan",
    label: "هوادار",
    hint: "از نتیجهٔ دوئل رتبه‌ای جمع می‌شود",
    amountClass: "text-fan",
    icon: (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden>
        <path
          d="M8 13.2s-4.6-2.7-4.6-6A2.6 2.6 0 0 1 8 5.2a2.6 2.6 0 0 1 4.6 2c0 3.3-4.6 6-4.6 6z"
          fill="currentColor"
        />
      </svg>
    ),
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
      <div className="hud-pill flex shrink-0 items-center gap-1 rounded-full px-1 py-0.5">
        {WALLET.map((item) => {
          const selected = open === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              aria-label={`${item.label} ${faNum(amounts[item.id])}. ${item.hint}`}
              onClick={() => setOpen(selected ? null : item.id)}
              className={`flex min-h-8 min-w-0 items-center gap-0.5 rounded-full px-0.5 text-[12px] font-black ${item.amountClass} ${
                selected ? "bg-bg/70" : ""
              }`}
            >
              {item.icon}
              <span className="num-fa">{faNum(amounts[item.id])}</span>
            </button>
          );
        })}
      </div>
      {active ? (
        <p className="basis-full px-0.5 text-[10px] font-bold leading-snug text-secondary">
          <span className="text-text">{active.label}.</span> {active.hint}
        </p>
      ) : null}
    </div>
  );
}
