type IconProps = {
  className?: string;
};

export function SoloIcon({ className = "" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/solo.png"
      alt=""
      aria-hidden
      className={`mode-icon is-solo ${className}`}
    />
  );
}

export function DuelIcon({ className = "" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/duel.png"
      alt=""
      aria-hidden
      className={`mode-icon is-duel ${className}`}
    />
  );
}

export function TacticIcon({ className = "" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/tactic.png"
      alt=""
      aria-hidden
      className={`mode-icon is-tactic ${className}`}
    />
  );
}

export function RankIcon({ className = "" }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/rank.png"
      alt=""
      aria-hidden
      className={`mode-icon is-rank ${className}`}
    />
  );
}
