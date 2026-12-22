type IconProps = {
  className?: string;
};

export function CoinIcon({ className = "" }: IconProps) {
  return (
    // Static game mark; next/image shrinks these below the size the art needs.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/coin.png"
      alt=""
      aria-hidden
      className={`currency-icon is-coin ${className}`}
    />
  );
}

export function XpIcon({ className = "" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/xp.png"
      alt=""
      aria-hidden
      className={`currency-icon is-xp ${className}`}
    />
  );
}

export function MoneyIcon({ className = "" }: IconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 22"
      className={`currency-icon is-money ${className}`}
    >
      <rect x="1" y="2" width="30" height="18" rx="3.2" fill="#69dda0" />
      <rect x="3.4" y="4.3" width="25.2" height="13.4" rx="2" fill="#143326" />
      <circle cx="16" cy="11" r="4.1" fill="#69dda0" />
      <circle cx="7.2" cy="11" r="1.15" fill="#9af0c2" />
      <circle cx="24.8" cy="11" r="1.15" fill="#9af0c2" />
    </svg>
  );
}

export function FanIcon({ className = "" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/fan.png"
      alt=""
      aria-hidden
      className={`currency-icon is-fan ${className}`}
    />
  );
}

export function LootGlyph({
  kind,
}: {
  kind: "xp" | "coin" | "money" | "fan";
}) {
  if (kind === "coin") return <CoinIcon className="loot-glyph" />;
  if (kind === "xp") return <XpIcon className="loot-glyph" />;
  if (kind === "money") return <MoneyIcon className="loot-glyph" />;
  return <FanIcon className="loot-glyph" />;
}

export function showsLootLabel(kind: "xp" | "coin" | "money" | "fan") {
  return kind === "money" || kind === "fan";
}
