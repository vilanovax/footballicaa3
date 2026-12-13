"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AdminBadge,
  AdminError,
  AdminGuide,
  AdminPageHeader,
  AdminPanel,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";
import {
  QUESTION_REPORT_REASON_FA,
  QUESTION_REPORT_REASONS,
  QUESTION_REPORT_STATUS_FA,
} from "@/lib/question-reports";
import { adminGet, invalidateAdminCache, peekAdminCache } from "@/lib/admin-client";

type ReportRow = {
  id: string;
  reason: string;
  note: string | null;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
  question: {
    id: string;
    key: string;
    promptFa: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctKey: string;
    difficulty: string;
    template: string;
    isPublished: boolean;
    locale: string;
  };
  user: { id: string; phone: string; displayName: string };
};

const STATUS_FILTERS = [
  { value: "OPEN", label: "باز" },
  { value: "REVIEWED", label: "بررسی‌شده" },
  { value: "DISMISSED", label: "رد شده" },
  { value: "ALL", label: "همه" },
] as const;

const OPTION_KEYS = ["A", "B", "C", "D"] as const;

function optionText(
  q: ReportRow["question"],
  key: (typeof OPTION_KEYS)[number],
) {
  if (key === "A") return q.optionA;
  if (key === "B") return q.optionB;
  if (key === "C") return q.optionC;
  return q.optionD;
}

type ReportsRes = {
  ok?: boolean;
  error?: string;
  reports?: ReportRow[];
  openCount?: number;
  openWrongCount?: number;
  reasonCounts?: Record<string, number>;
};

function reportsUrl(status: string, reason: string) {
  const qs = new URLSearchParams({
    status,
    reason,
    take: "50",
  });
  return `/api/admin/reports?${qs}`;
}

export default function AdminReportsPage() {
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]["value"]>("OPEN");
  const [reasonFilter, setReasonFilter] = useState("ALL");
  const boot = peekAdminCache<ReportsRes>(reportsUrl("OPEN", "ALL"));
  const [reports, setReports] = useState<ReportRow[]>(boot?.reports ?? []);
  const [openCount, setOpenCount] = useState(boot?.openCount ?? 0);
  const [openWrongCount, setOpenWrongCount] = useState(boot?.openWrongCount ?? 0);
  const [reasonCounts, setReasonCounts] = useState<Record<string, number>>(
    boot?.reasonCounts ?? {},
  );
  const [loading, setLoading] = useState(!boot?.reports);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(
    async (signal?: AbortSignal, bust = false) => {
      const url = reportsUrl(filter, reasonFilter);
      const cached = peekAdminCache<ReportsRes>(url);
      if (cached?.reports && !bust) {
        setReports(cached.reports);
        setOpenCount(cached.openCount ?? 0);
        setOpenWrongCount(cached.openWrongCount ?? 0);
        setReasonCounts(cached.reasonCounts ?? {});
      }
      const data = await adminGet<ReportsRes>(url, {
        signal,
        bust: bust || Boolean(cached),
      });
      if (!data.ok) {
        throw new Error(data.error || "بارگذاری ناموفق");
      }
      setReports(data.reports ?? []);
      setOpenCount(data.openCount ?? 0);
      setOpenWrongCount(data.openWrongCount ?? 0);
      setReasonCounts(data.reasonCounts ?? {});
    },
    [filter, reasonFilter],
  );

  useEffect(() => {
    const ac = new AbortController();
    const url = reportsUrl(filter, reasonFilter);
    if (!peekAdminCache<ReportsRes>(url)?.reports) setLoading(true);
    setError("");
    void (async () => {
      try {
        await load(ac.signal);
      } catch (e) {
        if (ac.signal.aborted) return;
        setError(e instanceof Error ? e.message : "اتصال برقرار نشد");
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    })();
    return () => ac.abort();
  }, [load, filter, reasonFilter]);

  async function setStatus(
    id: string,
    status: "REVIEWED" | "DISMISSED" | "OPEN",
    unpublish = false,
  ) {
    setBusyId(id);
    setOkMsg("");
    setError("");
    try {
      const res = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, unpublish }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; unpublished?: boolean };
      if (!res.ok || !data.ok) {
        setError(data.error || "به‌روزرسانی ناموفق");
        return;
      }
      invalidateAdminCache("/api/admin/reports");
      const parts: string[] = [];
      if (status === "REVIEWED") parts.push("بررسی شد");
      else if (status === "DISMISSED") parts.push("رد شد");
      else parts.push("دوباره باز شد");
      if (data.unpublished) parts.push("سؤال از انتشار خارج شد");
      setOkMsg(parts.join(" · "));
      await load(undefined, true);
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-3 pb-10">
      <AdminPageHeader
        title="گزارش سؤال"
        subtitle="صف گزارش بازیکنان برای تیم محتوا — درستی پاسخ، غلط املا، قدیمی بودن"
        action={
          <div className="flex flex-wrap gap-1.5">
            <AdminBadge tone={openCount > 0 ? "warn" : "muted"}>
              {faNum(openCount)} باز
            </AdminBadge>
            {openWrongCount > 0 ? (
              <AdminBadge tone="danger">
                {faNum(openWrongCount)} پاسخ اشتباه
              </AdminBadge>
            ) : null}
          </div>
        }
      />

      <AdminGuide
        summary="پلیرها از داخل کوییز سؤال را گزارش می‌کنند؛ اینجا درستی را چک کن و سؤال را درست کن یا از انتشار خارج کن."
        steps={[
          "اول گزارش‌های «پاسخ اشتباه» و «قدیمی» را ببین — اولویت محتوایی همین‌هاست.",
          "گزینه‌ها و کلید درست را با منبع مقایسه کن؛ اگر اشتباه بود سؤال را در بخش سؤالات اصلاح کن.",
          "اگر سؤال خطرناک/غلط قطعی است با «تأیید + توقف انتشار» از بازی خارجش کن.",
          "گزارش‌های بی‌مورد را «رد» کن تا صف تمیز بماند.",
        ]}
      />

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-border/50 bg-[#121c2a] p-1">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => {
              setFilter(f.value);
              setOkMsg("");
              setError("");
            }}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black transition ${
              filter === f.value
                ? "bg-primary text-bg"
                : "text-secondary hover:bg-elevated/40 hover:text-text"
            }`}
          >
            {f.label}
            {f.value === "OPEN" && openCount > 0 ? (
              <span className="mr-1 opacity-80">{faNum(openCount)}</span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-border/40 bg-[#0f1824]/80 p-1">
        <button
          type="button"
          onClick={() => setReasonFilter("ALL")}
          className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-black transition ${
            reasonFilter === "ALL"
              ? "bg-elevated text-text"
              : "text-secondary hover:text-text"
          }`}
        >
          همه دلایل
        </button>
        {QUESTION_REPORT_REASONS.map((r) => {
          const count = reasonCounts[r.id] ?? 0;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setReasonFilter(r.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-black transition ${
                reasonFilter === r.id
                  ? r.group === "accuracy"
                    ? "bg-danger/25 text-danger"
                    : "bg-elevated text-text"
                  : "text-secondary hover:text-text"
              }`}
            >
              {r.shortFa}
              {count > 0 ? <span className="mr-1 opacity-80">{faNum(count)}</span> : null}
            </button>
          );
        })}
      </div>

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {loading ? (
        <AdminSkeleton rows={4} />
      ) : reports.length === 0 ? (
        <AdminPanel className="p-4!">
          <p className="text-sm font-bold text-secondary">گزارشی در این فیلتر نیست.</p>
        </AdminPanel>
      ) : (
        <ul className="space-y-2.5">
          {reports.map((row) => {
            const busy = busyId === row.id;
            const correct = row.question.correctKey?.toUpperCase?.() || row.question.correctKey;
            return (
              <li
                key={row.id}
                className="overflow-hidden rounded-2xl border border-border/50 bg-[#152032]"
              >
                <div className="space-y-2.5 px-3 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                      <AdminBadge
                        tone={
                          row.status === "OPEN"
                            ? "warn"
                            : row.status === "REVIEWED"
                              ? "ok"
                              : "muted"
                        }
                      >
                        {QUESTION_REPORT_STATUS_FA[row.status] ?? row.status}
                      </AdminBadge>
                      <AdminBadge
                        tone={
                          row.reason === "wrong_answer" || row.reason === "outdated"
                            ? "danger"
                            : "muted"
                        }
                      >
                        {QUESTION_REPORT_REASON_FA[row.reason] ?? row.reason}
                      </AdminBadge>
                      {!row.question.isPublished ? (
                        <AdminBadge tone="danger">غیرمنتشر</AdminBadge>
                      ) : (
                        <AdminBadge tone="ok">منتشر</AdminBadge>
                      )}
                      <AdminBadge tone="muted">{row.question.difficulty}</AdminBadge>
                    </div>
                    <Link
                      href={`/admin/questions?q=${encodeURIComponent(row.question.key)}`}
                      className="shrink-0 font-mono text-[10px] font-bold text-primary/80 hover:text-primary"
                      dir="ltr"
                      title="ویرایش سؤال"
                    >
                      {row.question.key}
                    </Link>
                  </div>

                  <p className="text-sm font-black leading-snug text-text">
                    {row.question.promptFa}
                  </p>

                  <ul className="grid gap-1 sm:grid-cols-2">
                    {OPTION_KEYS.map((key) => {
                      const isCorrect = correct === key;
                      return (
                        <li
                          key={key}
                          className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                            isCorrect
                              ? "border-primary/45 bg-primary/12 text-primary"
                              : "border-border/40 bg-[#0f1824]/70 text-secondary"
                          }`}
                        >
                          <span className="ml-1 font-black opacity-70">{key})</span>
                          {optionText(row.question, key)}
                          {isCorrect ? (
                            <span className="mr-1 text-[10px] font-black">· درست</span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>

                  {row.note ? (
                    <p className="rounded-xl border border-coin/25 bg-coin/8 px-2.5 py-1.5 text-[11px] font-bold text-coin">
                      توضیح پلیر: {row.note}
                    </p>
                  ) : null}

                  <p className="text-[10px] font-bold text-secondary">
                    {row.user.displayName}
                    <span className="mx-1 opacity-40">·</span>
                    {row.user.phone}
                    <span className="mx-1 opacity-40">·</span>
                    {new Date(row.createdAt).toLocaleString("fa-IR")}
                    {row.reviewedAt ? (
                      <>
                        <span className="mx-1 opacity-40">·</span>
                        بررسی {new Date(row.reviewedAt).toLocaleString("fa-IR")}
                      </>
                    ) : null}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {row.status !== "REVIEWED" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(row.id, "REVIEWED")}
                        className="rounded-lg bg-primary px-2.5 py-1.5 text-[10px] font-black text-bg transition hover:brightness-110 disabled:opacity-50"
                      >
                        تأیید بررسی
                      </button>
                    ) : null}
                    {row.status === "OPEN" && row.question.isPublished ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(row.id, "REVIEWED", true)}
                        className="rounded-lg border border-danger/45 bg-danger/15 px-2.5 py-1.5 text-[10px] font-black text-danger transition hover:bg-danger/25 disabled:opacity-50"
                      >
                        تأیید + توقف انتشار
                      </button>
                    ) : null}
                    {row.status !== "DISMISSED" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(row.id, "DISMISSED")}
                        className="rounded-lg border border-border/50 px-2.5 py-1.5 text-[10px] font-black text-secondary transition hover:border-danger/40 hover:text-danger disabled:opacity-50"
                      >
                        رد گزارش
                      </button>
                    ) : null}
                    {row.status !== "OPEN" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(row.id, "OPEN")}
                        className="rounded-lg border border-border/50 px-2.5 py-1.5 text-[10px] font-black text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
                      >
                        باز کردن دوباره
                      </button>
                    ) : null}
                    <Link
                      href={`/admin/questions?q=${encodeURIComponent(row.question.key)}`}
                      className="inline-flex items-center rounded-lg border border-primary/35 bg-primary/10 px-2.5 py-1.5 text-[10px] font-black text-primary"
                    >
                      ویرایش سؤال
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
