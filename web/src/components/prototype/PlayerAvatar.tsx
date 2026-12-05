"use client";

import Image from "next/image";
import { avatarSrc } from "@/lib/avatars";

type Size = "sm" | "md" | "lg" | "xl";

const SIZE: Record<Size, { box: string; text: string; img: number }> = {
  sm: { box: "h-8 w-8 rounded-xl text-[11px]", text: "text-[11px]", img: 32 },
  md: { box: "h-10 w-10 rounded-2xl text-base", text: "text-base", img: 40 },
  lg: { box: "h-14 w-14 rounded-2xl text-2xl", text: "text-2xl", img: 56 },
  xl: { box: "h-20 w-20 rounded-3xl text-3xl", text: "text-3xl", img: 80 },
};

export function PlayerAvatar({
  name,
  avatarKey,
  size = "md",
  className = "",
  ring = true,
}: {
  name: string;
  avatarKey?: string | null;
  size?: Size;
  className?: string;
  ring?: boolean;
}) {
  const src = avatarSrc(avatarKey);
  const initial = name.trim().charAt(0) || "ف";
  const dim = SIZE[size];

  return (
    <div
      className={`relative shrink-0 overflow-hidden border bg-gradient-to-b from-[#2B435E] to-[#131E2D] font-black text-primary shadow-[0_0_18px_rgba(105,221,160,0.22)] ${
        ring ? "border-primary/55" : "border-border/60"
      } ${dim.box} ${className}`}
    >
      {src ? (
        <Image
          src={src}
          alt={name}
          width={dim.img}
          height={dim.img}
          className="h-full w-full object-cover"
          unoptimized
        />
      ) : (
        <span className={`flex h-full w-full items-center justify-center ${dim.text}`}>
          {initial}
        </span>
      )}
    </div>
  );
}
