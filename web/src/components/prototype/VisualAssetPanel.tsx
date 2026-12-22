"use client";

import { useEffect, useState } from "react";

type VisualMeta = {
  kind?: string;
  season?: string;
  leagueFa?: string;
  hardZoom?: boolean;
  hintFa?: string;
  showHint?: boolean;
  cityFa?: string;
  eraFa?: string;
  showCity?: boolean;
  svg?: string;
  needsSvg?: boolean;
};

const svgCache = new Map<string, string>();

async function loadSvg(questionId: string): Promise<string> {
  const hit = svgCache.get(questionId);
  if (hit) return hit;
  const res = await fetch(`/api/content/visual/${questionId}`);
  const data = (await res.json()) as { ok?: boolean; svg?: string };
  if (!res.ok || !data.ok || !data.svg) {
    throw new Error("visual");
  }
  svgCache.set(questionId, data.svg);
  return data.svg;
}

export function VisualAssetPanel({
  questionId,
  payload,
}: {
  questionId: string;
  payload: VisualMeta;
}) {
  const [svg, setSvg] = useState(payload.svg ?? "");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (payload.svg) {
      setSvg(payload.svg);
      setError(false);
      return;
    }
    if (!payload.needsSvg && !payload.kind) return;

    let cancelled = false;
    setError(false);
    void loadSvg(questionId)
      .then((next) => {
        if (!cancelled) setSvg(next);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [questionId, payload.svg, payload.needsSvg, payload.kind]);

  // Prefetch next is handled by parent when index advances; keep panel lean.

  if (error) {
    return (
      <p className="mt-3 text-center text-[11px] font-bold text-danger">بارگذاری تصویر ناموفق</p>
    );
  }

  if (!svg) {
    return (
      <div
        className="mx-auto mt-3 h-28 w-[46%] max-w-40 animate-pulse rounded-2xl border border-border/40 bg-elevated/50"
        aria-hidden
      />
    );
  }

  const kind = payload.kind ?? "kit";

  if (kind === "logo") {
    return (
      <div className="mt-3 flex flex-col items-center gap-2">
        <div className="flex items-center gap-2 text-[10px] font-bold text-secondary">
          {payload.leagueFa ? <span>{payload.leagueFa}</span> : null}
          {payload.hardZoom ? (
            <span className="rounded-md border border-rating/40 bg-rating/10 px-1.5 py-0.5 text-rating">
              زوم سخت
            </span>
          ) : null}
        </div>
        <div
          className={`logo-mark relative w-[46%] max-w-40 overflow-hidden rounded-2xl border border-rating/35 bg-bg/60 p-3 shadow-[0_0_28px_rgba(145,183,237,0.2)] ${
            payload.hardZoom ? "logo-mark-zoom" : ""
          }`}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    );
  }

  if (kind === "silhouette") {
    return (
      <div className="mt-3 flex flex-col items-center gap-2">
        {payload.showHint && payload.hintFa ? (
          <div className="rounded-md border border-fan/40 bg-fan/10 px-2 py-1 text-[10px] font-bold text-fan">
            {payload.hintFa}
          </div>
        ) : (
          <div className="text-[10px] font-bold text-secondary">بدون راهنما</div>
        )}
        <div
          className="silhouette-frame relative w-[48%] max-w-42 overflow-hidden rounded-2xl border border-fan/35 bg-bg/70 p-2 shadow-[0_0_28px_rgba(232,196,95,0.12)]"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    );
  }

  if (kind === "stadium") {
    return (
      <div className="mt-3 flex flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-bold text-secondary">
          {payload.showCity && payload.cityFa ? (
            <span className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-primary">
              {payload.cityFa}
            </span>
          ) : (
            <span>بدون شهر</span>
          )}
          {payload.eraFa ? (
            <span className="rounded-md border border-border/50 px-1.5 py-0.5">{payload.eraFa}</span>
          ) : null}
        </div>
        <div
          className="stadium-view relative w-[78%] max-w-70 overflow-hidden rounded-2xl border border-primary/35 bg-bg/70 p-2 shadow-[0_0_28px_rgba(105,221,160,0.16)]"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-col items-center gap-2">
      <div className="flex items-center gap-2 text-[10px] font-bold text-secondary">
        {payload.leagueFa ? <span>{payload.leagueFa}</span> : null}
        {payload.season ? (
          <span className="rounded-md border border-coin/40 bg-coin/10 px-1.5 py-0.5 text-coin">
            {payload.season}
          </span>
        ) : null}
      </div>
      <div
        className="kit-jersey relative w-[72%] max-w-56 overflow-hidden rounded-[1.4rem] border border-coin/40 bg-[radial-gradient(ellipse_at_50%_20%,rgba(232,196,95,0.16),transparent_55%),linear-gradient(180deg,#163325,#0d1c16)] p-3 shadow-[0_0_28px_rgba(232,196,95,0.18)]"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
