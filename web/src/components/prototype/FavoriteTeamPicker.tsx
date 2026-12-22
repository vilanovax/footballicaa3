"use client";

import { faNum } from "@/lib/fa-num";

export type FavoriteTeamOption = {
  slug: string;
  titleFa: string;
};

export function FavoriteTeamPicker({
  options,
  selected,
  onToggle,
}: {
  options: FavoriteTeamOption[];
  selected: string[];
  onToggle: (slug: string) => void;
}) {
  const selectedSet = new Set(selected);

  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-black text-secondary">
          {selected.length > 0
            ? `${faNum(selected.length)} تیم انتخاب شده`
            : "می‌تونی چند تیم انتخاب کنی"}
        </p>
        {options.length > 8 ? (
          <p className="text-[10px] font-bold text-secondary">برای دیدن بقیه اسکرول کن</p>
        ) : null}
      </div>
      <div
        className="max-h-[min(42vh,22rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border/40 bg-bg/30 p-2"
        role="group"
        aria-label="انتخاب تیم محبوب"
      >
        <div className="grid grid-cols-2 gap-2">
          {options.map((club) => {
            const on = selectedSet.has(club.slug);
            return (
              <button
                key={club.slug}
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(club.slug)}
                className={`min-h-12 rounded-xl border px-3 text-sm font-black transition ${
                  on
                    ? "border-primary/70 bg-primary/15 text-primary"
                    : "border-border/60 bg-bg/50 text-text"
                }`}
              >
                {club.titleFa}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
