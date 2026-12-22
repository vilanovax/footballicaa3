"use client";

import Link from "next/link";
import { useState } from "react";
import { faNum } from "@/components/admin/adminUi";

export type BankBucket = {
  id: string;
  total: number;
  published: number;
};

export type QuestionBankStatsData = {
  total: number;
  published: number;
  draft: number;
  openReports: number;
  difficulties: BankBucket[];
  templates: BankBucket[];
  visuals: BankBucket[];
};

const DIFFICULTY_FA: Record<string, string> = {
  EASY: "آسان",
  MEDIUM: "متوسط",
  HARD: "سخت",
  EXPERT: "حرفه‌ای",
  LEGENDARY: "افسانه‌ای",
};

const TEMPLATE_FA: Record<string, string> = {
  CLASSIC_MCQ: "چهارگزینه‌ای",
  CAREER_PATH: "مسیر باشگاهی",
  HIGHER_LOWER: "بیشتر یا کمتر",
  MISSING_XI: "ترکیب ناقص",
  VISUAL_ASSET: "بصری",
};

const VISUAL_FA: Record<string, string> = {
  kit: "کیت",
  logo: "لوگو",
  silhouette: "سایه",
  stadium: "استادیوم",
};

function barWidth(value: number, max: number) {
  if (value <= 0) return 0;
  return Math.max(8, Math.round((value / max) * 100));
}

export function QuestionBankStats({
  stats,
  loading,
  published,
  difficulty,
  template,
  visual,
  onPublished,
  onDifficulty,
  onTemplate,
  onVisual,
  onShowAll,
}: {
  stats: QuestionBankStatsData | null;
  loading: boolean;
  published: string;
  difficulty: string;
  template: string;
  visual: string;
  onPublished: (value: string) => void;
  onDifficulty: (value: string) => void;
  onTemplate: (value: string) => void;
  onVisual: (value: string) => void;
  onShowAll: () => void;
}) {
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  if (loading && !stats) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="در حال بارگذاری آمار بانک">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-elevated/40" />
          ))}
        </div>
        <div className="h-28 animate-pulse rounded-2xl bg-elevated/35" />
      </div>
    );
  }

  if (!stats) return null;

  const maxDifficulty = Math.max(1, ...stats.difficulties.map((row) => row.total));
  const maxTemplate = Math.max(1, ...stats.templates.map((row) => row.total));
  const emptyDifficulties = stats.difficulties.filter((row) => row.total === 0).length;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <StatBox
          label="کل بانک"
          value={stats.total}
          hint="سؤال"
          active={!published && !difficulty && !template && !visual}
          onClick={onShowAll}
        />
        <StatBox
          label="منتشر"
          value={stats.published}
          hint={`از ${faNum(stats.total)}`}
          active={published === "true"}
          onClick={() => onPublished(published === "true" ? "" : "true")}
        />
        <StatBox
          label="پیش‌نویس"
          value={stats.draft}
          tone={stats.draft > 0 ? "coin" : undefined}
          active={published === "false"}
          onClick={() => onPublished(published === "false" ? "" : "false")}
        />
        <Link
          href="/admin/reports"
          className={`rounded-xl px-2.5 py-1.5 transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
            stats.openReports > 0 ? "bg-danger/10" : "bg-[#0f1824]/70"
          }`}
        >
          <div className="text-[10px] font-bold text-secondary">گزارش باز</div>
          <div
            className={`mt-0.5 text-lg font-black tabular-nums leading-none ${
              stats.openReports > 0 ? "text-danger" : "text-text"
            }`}
          >
            {faNum(stats.openReports)}
          </div>
        </Link>
      </div>

      <section className="rounded-2xl border border-border/50 bg-[#121c2a]">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <h2 className="text-[11px] font-black text-text">ترکیب بانک</h2>
            <p className="truncate text-[10px] font-bold text-secondary">
              سختی، قالب و نوع بصری
              {emptyDifficulties > 0 ? ` · ${faNum(emptyDifficulties)} سختی خالی` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBreakdownOpen((open) => !open)}
            aria-expanded={breakdownOpen}
            className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-black text-secondary transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {breakdownOpen ? "بستن جزئیات" : "نمایش جزئیات"}
          </button>
        </div>

        {breakdownOpen ? (
          <div className="grid gap-3 border-t border-border/40 px-3 py-2.5 md:grid-cols-2">
            <div>
              <h3 className="mb-1.5 text-[10px] font-black text-secondary">سختی سؤال‌ها</h3>
              <ul className="space-y-0.5">
                {stats.difficulties.map((row) => {
                  const empty = row.total === 0;
                  const active = difficulty === row.id;
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => onDifficulty(active ? "" : row.id)}
                        aria-pressed={active}
                        className={`grid w-full grid-cols-[4.4rem_minmax(0,1fr)_3.2rem] items-center gap-2 rounded-lg px-1 py-0.5 text-right transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                          active ? "bg-primary/12" : ""
                        }`}
                      >
                        <span className={`text-[11px] font-black ${empty ? "text-danger" : "text-text"}`}>
                          {DIFFICULTY_FA[row.id] ?? row.id}
                        </span>
                        <span className="h-1 overflow-hidden rounded-full bg-[#0f1824]">
                          <span
                            className={`block h-full rounded-full ${empty ? "bg-danger/40" : "bg-primary/80"}`}
                            style={{ width: `${barWidth(row.total, maxDifficulty)}%` }}
                          />
                        </span>
                        <span
                          className={`text-start text-[11px] font-black tabular-nums ${
                            empty ? "text-danger" : "text-text"
                          }`}
                        >
                          {empty ? "خالی" : faNum(row.total)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <h3 className="mb-1.5 text-[10px] font-black text-secondary">قالب سؤال‌ها</h3>
              <ul className="space-y-0.5">
                {stats.templates.map((row) => {
                  const active = template === row.id && !visual;
                  const draft = Math.max(0, row.total - row.published);
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => onTemplate(active ? "" : row.id)}
                        aria-pressed={active}
                        title={`${TEMPLATE_FA[row.id] ?? row.id}: ${faNum(row.published)} منتشر از ${faNum(row.total)}`}
                        className={`grid w-full grid-cols-[minmax(0,1fr)_6.8rem] items-center gap-2 rounded-lg px-1 py-0.5 text-right transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                          active ? "bg-primary/12" : ""
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-[11px] font-black text-text">
                              {TEMPLATE_FA[row.id] ?? row.id}
                            </span>
                            {draft > 0 ? (
                              <span className="shrink-0 text-[10px] font-black text-coin">
                                {faNum(draft)} پیش‌نویس
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-[#0f1824]">
                            <span
                              className="block h-full rounded-full bg-primary/80"
                              style={{ width: `${barWidth(row.total, maxTemplate)}%` }}
                            />
                          </span>
                        </span>
                        <span className="whitespace-nowrap text-start text-[11px] font-black tabular-nums text-text">
                          {faNum(row.published)}
                          <span className="text-[10px] font-bold text-secondary">
                            {" "}
                            از {faNum(row.total)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {stats.visuals.map((row) => {
                  const active = visual === row.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => onVisual(active ? "" : row.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                        active
                          ? "border-primary/50 bg-primary/15 text-primary"
                          : "border-border/50 text-secondary hover:border-primary/40 hover:text-text"
                      }`}
                    >
                      {VISUAL_FA[row.id] ?? row.id}
                      <span className="tabular-nums">{faNum(row.published)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function StatBox({
  label,
  value,
  hint,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: number;
  hint?: string;
  tone?: "coin";
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl px-2.5 py-1.5 text-right transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
        active ? "bg-primary/12" : tone === "coin" ? "bg-coin/10" : "bg-[#0f1824]/70"
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-bold text-secondary">{label}</span>
        {hint ? <span className="text-[10px] font-bold text-secondary">{hint}</span> : null}
      </div>
      <div
        className={`mt-0.5 text-lg font-black tabular-nums leading-none ${
          tone === "coin" ? "text-coin" : "text-text"
        }`}
      >
        {faNum(value)}
      </div>
    </button>
  );
}
