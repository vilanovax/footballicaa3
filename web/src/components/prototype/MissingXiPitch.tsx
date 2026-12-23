"use client";

type Slot = { pos: string; name: string | null };

const BAND: Record<string, number> = {
  GK: 0,
  RB: 1,
  RWB: 1,
  CB: 1,
  LB: 1,
  LWB: 1,
  CDM: 2,
  DM: 2,
  RM: 3,
  CM: 3,
  LM: 3,
  CAM: 3,
  AM: 3,
  RW: 4,
  LW: 4,
  ST: 4,
  CF: 4,
  SS: 4,
};

const SIDE: Record<string, number> = {
  LB: 0,
  LWB: 0,
  LM: 0,
  LW: 0,
  CB: 1,
  CDM: 1,
  CM: 1,
  CAM: 1,
  AM: 1,
  DM: 1,
  ST: 1,
  CF: 1,
  SS: 1,
  GK: 1,
  RB: 2,
  RWB: 2,
  RM: 2,
  RW: 2,
};

function bandOf(pos: string) {
  return BAND[pos.toUpperCase()] ?? 3;
}

function sideOf(pos: string) {
  return SIDE[pos.toUpperCase()] ?? 1;
}

export function MissingXiPitch({
  teamName,
  formation,
  slots,
  blankIndex,
}: {
  teamName?: string;
  formation?: string;
  slots: Slot[];
  blankIndex?: number;
}) {
  const bands = [0, 1, 2, 3, 4]
    .map((band) =>
      slots
        .map((slot, index) => ({ slot, index }))
        .filter((row) => bandOf(row.slot.pos) === band)
        .sort((a, b) => sideOf(a.slot.pos) - sideOf(b.slot.pos) || a.index - b.index),
    )
    .filter((band) => band.length > 0);

  return (
    <div className="mt-2">
      <div className="mb-2 flex items-center justify-center gap-2 text-[12px] font-bold text-secondary">
        {teamName ? <span className="font-black text-money">{teamName}</span> : null}
        {formation ? (
          <span className="rounded-md border border-border/50 px-1.5 py-0.5">{formation}</span>
        ) : null}
      </div>
      <div className="missing-pitch" dir="ltr">
        <div className="missing-pitch-goal" aria-hidden />
        {bands.map((band, bandIndex) => (
          <div
            key={bandIndex}
            className={`missing-pitch-row${band.length >= 5 ? " is-dense" : ""}`}
          >
            {band.map(({ slot, index }) => {
              const blank = slot.name == null || index === blankIndex;
              return (
                <div
                  key={`${slot.pos}-${index}`}
                  className={`missing-pitch-player${blank ? " is-blank" : ""}`}
                >
                  <span className="missing-pitch-pos">{slot.pos}</span>
                  <span className="missing-pitch-name" dir="auto" title={blank ? undefined : slot.name ?? undefined}>
                    {blank ? "؟" : slot.name}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
