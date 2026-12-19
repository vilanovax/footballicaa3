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
    <span
      aria-hidden
      className={`currency-icon is-money ${className}`}
    >
      $
    </span>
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
