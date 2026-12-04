import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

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
      <span className="text-[10px] font-black text-primary">Ship</span>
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
    <div className="flex shrink-0 flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <div className="hud-pill flex items-center gap-1 rounded-full px-2 py-0.5">
          <span className="text-[10px] text-coin">●</span>
          <span className="text-[11px] font-black tabular-nums text-coin">
            {coin.toLocaleString("en-US")}
          </span>
        </div>
        <div className="hud-pill flex items-center gap-1 rounded-full px-2 py-0.5">
          <span className="text-[10px] text-money">◆</span>
          <span className="text-[11px] font-black tabular-nums text-money">
            {money.toLocaleString("en-US")}
          </span>
        </div>
      </div>
      <div className="hud-pill flex items-center gap-1 rounded-full px-2 py-0.5">
        <span className="text-[10px] text-fan">★</span>
        <span className="text-[10px] font-black tabular-nums text-fan">
          {fan.toLocaleString("en-US")}
        </span>
      </div>
    </div>
  );
}
