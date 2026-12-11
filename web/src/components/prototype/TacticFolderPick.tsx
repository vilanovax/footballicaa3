"use client";

import { useMemo } from "react";
import { Folder, type FolderEntry, type FolderItem } from "@/components/farsify/folder";
import { faNum } from "@/lib/fa-num";

export type TacticFolderOffer = {
  id: string;
  slug: string;
  titleFa: string;
  correctCount: number;
  attemptCount: number;
  roundsWon: number;
};

type TacticFolderPickProps = {
  offers: TacticFolderOffer[];
  hotSlug?: string | null;
  busy?: boolean;
  onPick: (categoryId: string) => void;
};

function offerDescription(offer: TacticFolderOffer): string {
  if (offer.attemptCount <= 0) return "زمین تازه · هنوز سابقه‌ای نیست";
  return `${faNum(offer.correctCount)} درست از ${faNum(offer.attemptCount)} · ${faNum(offer.roundsWon)} گل`;
}

export function TacticFolderPick({
  offers,
  hotSlug = null,
  busy = false,
  onPick,
}: TacticFolderPickProps) {
  const items = useMemo<FolderItem[]>(
    () =>
      offers.map((offer) => ({
        title: offer.titleFa,
        description:
          hotSlug === offer.slug
            ? `قوی‌ترین · ${offerDescription(offer)}`
            : offerDescription(offer),
      })),
    [offers, hotSlug],
  );

  function handleItemClick(_item: FolderEntry, index: number) {
    if (busy) return;
    const offer = offers[index];
    if (!offer) return;
    onPick(offer.id);
  }

  return (
    <div className="tactic-pick-folder-wrap" dir="rtl">
      <Folder
        items={items}
        label="زمین‌ها"
        theme="dark"
        color="#1e3a2f"
        paperColor="#f4f7f5"
        mode="flap"
        variant="solid"
        layout="spread"
        tabPosition="right"
        size={0.92}
        open
        defaultOpen
        openOn="click"
        zoomOnClick={false}
        draggable={false}
        closeOnOutsideClick={false}
        peek
        intro
        tilt={0.35}
        bounce={0.45}
        speed={1.05}
        onItemClick={handleItemClick}
        className={busy ? "tactic-pick-folder is-busy" : "tactic-pick-folder"}
      />
      <p className="tactic-pick-folder-hint">
        {busy ? "در حال شروع راند…" : "کاغذ دسته را لمس کن"}
      </p>
    </div>
  );
}
