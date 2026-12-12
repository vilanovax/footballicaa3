"use client";

import Image from "next/image";
import {
  badgeByKey,
  badgeKeyForTier,
  type BadgeOption,
} from "@/lib/badges";

type BadgeMedalProps = {
  /** Direct pack key `01`…`16`, or omit and pass tier/khan. */
  badgeKey?: string | null;
  tierCode?: string | null;
  khan?: number | null;
  titleFa?: string;
  subtitleFa?: string;
  /** Locked / sample preview (dimmed). */
  locked?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  showLabels?: boolean;
};

const PX = { sm: 56, md: 72, lg: 96 } as const;

export function resolveBadgeOption(opts: {
  badgeKey?: string | null;
  tierCode?: string | null;
  khan?: number | null;
}): BadgeOption {
  const key =
    opts.badgeKey && badgeByKey(opts.badgeKey)
      ? opts.badgeKey
      : badgeKeyForTier(opts.tierCode, opts.khan);
  return badgeByKey(key) ?? badgeByKey("16")!;
}

/**
 * Game-style badge medal for club unlocks + ویترین shelf.
 */
export function BadgeMedal({
  badgeKey,
  tierCode,
  khan,
  titleFa,
  subtitleFa,
  locked = false,
  size = "md",
  className = "",
  showLabels = true,
}: BadgeMedalProps) {
  const art = resolveBadgeOption({ badgeKey, tierCode, khan });
  const px = PX[size];
  const label = titleFa || art.labelFa;

  return (
    <figure
      className={`badge-medal size-${size}${locked ? " is-locked" : ""}${className ? ` ${className}` : ""}`}
      title={label}
    >
      <div className="badge-medal-art" style={{ width: px, height: px }}>
        <Image
          src={size === "sm" ? art.srcSm : art.src}
          alt=""
          width={px}
          height={px}
          className="badge-medal-img"
          draggable={false}
        />
        {locked ? <span className="badge-medal-lock" aria-hidden /> : null}
      </div>
      {showLabels ? (
        <figcaption className="badge-medal-cap">
          <span className="badge-medal-title">{label}</span>
          {subtitleFa ? (
            <span className="badge-medal-sub">{subtitleFa}</span>
          ) : (
            <span className="badge-medal-sub">{art.rarityFa}</span>
          )}
        </figcaption>
      ) : null}
    </figure>
  );
}
