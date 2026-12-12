"use client";

import Image from "next/image";
import Link from "next/link";

type BrandLogoProps = {
  /** Pass `null` to render the mark without a link (e.g. login hero). */
  href?: string | null;
  className?: string;
  /** CSS height of the wordmark in the header. */
  height?: number;
  priority?: boolean;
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
}: BrandLogoProps) {
  // Source md asset is 215×72 (@~2.5× for 28–30 CSS px height)
  const width = Math.round((215 / 72) * height);
  const useLg = height >= 40;
  const src = useLg
    ? "/brand/footballica-wordmark-lg.png"
    : "/brand/footballica-wordmark-md.png";
  const intrinsic = useLg ? { w: 286, h: 96 } : { w: 215, h: 72 };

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
        className="brand-logo-img h-full w-auto"
        sizes={`${width}px`}
      />
    </span>
  );

  if (href == null || href === "") return mark;

  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center"
      aria-label="فوتبالیکا — خانه"
    >
      {mark}
    </Link>
  );
}
