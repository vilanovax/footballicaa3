"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_VERSION, faAppVersion } from "@/lib/app-build";
import { NUM_FA_CLASS } from "@/lib/fa-num";

type BrandLogoProps = {
  /** Pass `null` to render the mark without a link (e.g. login hero). */
  href?: string | null;
  className?: string;
  /** CSS height of the wordmark in the header. */
  height?: number;
  priority?: boolean;
  /**
   * Show build version chip beside the mark.
   * Default: only after mount in non-production (avoids hydration mismatch).
   */
  showVersion?: boolean;
};

/**
 * Optimized Footballica Farsi wordmark for dark HUD chrome.
 * Transparent PNG — black plate removed from source logotype.
 */
export function BrandLogo({
  href = "/prototype/home2",
  className = "",
  height = 28,
  priority = true,
  showVersion,
}: BrandLogoProps) {
  // Source md asset is 215×72 (@~2.5× for 28–30 CSS px height)
  const width = Math.round((215 / 72) * height);
  const useLg = height >= 40;
  // Cache-bust when wordmark pixels change (ball removed under کا).
  const bust = "lika-dots1";
  const src = useLg
    ? `/brand/footballica-wordmark-lg.png?v=${bust}`
    : `/brand/footballica-wordmark-md.png?v=${bust}`;
  const intrinsic = useLg ? { w: 286, h: 96 } : { w: 215, h: 72 };

  const [devChip, setDevChip] = useState(false);
  useEffect(() => {
    if (showVersion === false) {
      setDevChip(false);
      return;
    }
    if (showVersion === true) {
      setDevChip(true);
      return;
    }
    setDevChip(process.env.NODE_ENV !== "production");
  }, [showVersion]);

  const mark = (
    <span
      className={`brand-logo inline-flex items-center ${className}`}
      style={{ height, width }}
    >
      <Image
        src={src}
        alt="فوتبالیکا"
        width={intrinsic.w}
        height={intrinsic.h}
        priority={priority}
        unoptimized
        className="brand-logo-img h-full w-auto"
        sizes={`${width}px`}
      />
    </span>
  );

  const versionChip = devChip ? (
    <span
      className={`brand-build ${NUM_FA_CLASS}`}
      title={`نسخه بیلد ${APP_VERSION}`}
      aria-label={`نسخه ${APP_VERSION}`}
    >
      {faAppVersion()}
    </span>
  ) : null;

  const cluster = (
    <span className="brand-lockup inline-flex items-center gap-1.5">
      {mark}
      {versionChip}
    </span>
  );

  if (href == null || href === "") return cluster;

  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center"
      aria-label={devChip ? `فوتبالیکا — خانه — نسخه ${APP_VERSION}` : "فوتبالیکا — خانه"}
    >
      {cluster}
    </Link>
  );
}
