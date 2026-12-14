import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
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

export function GoldButton({ children, href, className = "", ...rest }: BtnProps) {
  const cls = `game-btn-gold inline-flex w-full items-center justify-center gap-2 px-4 text-sm ${className}`;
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

export function WalletPills({
  coin,
  money,
  fan,
}: {
  coin: number;
  money: number;
  fan: number;
}) {
  return (
    <div
      className="hud-pill flex shrink-0 items-center gap-2 rounded-full px-2.5 py-1.5"
      title={`سکه ${coin} · پول ${money} · هوادار ${fan}`}
    >
      <span className="flex items-center gap-1 text-sm font-black text-coin">
        <span aria-hidden>●</span>
        <span className="num-fa">{faNum(coin)}</span>
      </span>
      <span className="text-border" aria-hidden>
        ·
      </span>
      <span className="flex items-center gap-1 text-sm font-black text-money">
        <span aria-hidden>◆</span>
        <span className="num-fa">{faNum(money)}</span>
      </span>
      <span className="text-border" aria-hidden>
        ·
      </span>
      <span className="flex items-center gap-1 text-sm font-black text-fan">
        <span aria-hidden>★</span>
        <span className="num-fa">{faNum(fan)}</span>
      </span>
    </div>
  );
}
