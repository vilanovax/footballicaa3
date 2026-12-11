"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AdminBadge,
  AdminError,
  AdminPageHeader,
  AdminPanel,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";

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
    correctKey: string;
    isPublished: boolean;
  };
  user: { id: string; phone: string; displayName: string };
};

const REASON_FA: Record<string, string> = {
  typo: "غلط املایی",
  wrong_answer: "پاسخ اشتباه",
  offensive: "محتوای نامناسب",
  duplicate: "تکراری",
  other: "سایر",
};

const STATUS_FA: Record<string, string> = {
  OPEN: "باز",
  REVIEWED: "بررسی‌شده",
  DISMISSED: "رد",
};

const FILTERS = [
  { value: "OPEN", label: "باز" },
  { value: "REVIEWED", label: "بررسی‌شده" },
  { value: "DISMISSED", label: "رد" },
  { value: "ALL", label: "همه" },
] as const;

export default function AdminReportsPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("OPEN");
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    const ac = new AbortController();
    if (reports.length === 0) setLoading(true);
    void (async () => {
      try {
        const res = await fetch(`/api/admin/reports?status=${filter}&take=50`, {
          signal: ac.signal,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          reports?: ReportRow[];
          openCount?: number;
        };
        if (ac.signal.aborted) return;
        if (!res.ok || !data.ok) {
          setError(data.error || "بارگذاری ناموفق");
          return;
        }
        setReports(data.reports ?? []);
        setOpenCount(data.openCount ?? 0);
        setError("");
      } catch {
        if (!ac.signal.aborted) setError("اتصال برقرار نشد");
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    })();
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/reports?status=${filter}&take=50`);
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      reports?: ReportRow[];
      openCount?: number;
    };
    if (!res.ok || !data.ok) {
      setError(data.error || "بارگذاری ناموفق");
      return;
    }
    setReports(data.reports ?? []);
    setOpenCount(data.openCount ?? 0);
  }, [filter]);

  async function setStatus(id: string, status: "REVIEWED" | "DISMISSED" | "OPEN") {
    setBusyId(id);
    setOkMsg("");
    setError("");
    try {
      const res = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "به‌روزرسانی ناموفق");
        return;
      }
      setOkMsg(
        status === "REVIEWED" ? "بررسی شد" : status === "DISMISSED" ? "رد شد" : "دوباره باز شد",
      );
      await load();
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-3 pb-10">
      <AdminPageHeader
        title="گزارش سؤال"
        subtitle="گزارش بازیکنان روی بانک"
        action={
          <AdminBadge tone={openCount > 0 ? "warn" : "muted"}>
            {faNum(openCount)} باز
          </AdminBadge>
        }
      />

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-border/50 bg-[#121c2a] p-1">
        {FILTERS.map((f) => (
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

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {loading ? (
        <AdminSkeleton rows={4} />
      ) : reports.length === 0 ? (
        <AdminPanel className="!p-4">
          <p className="text-sm font-bold text-secondary">گزارشی در این فیلتر نیست.</p>
        </AdminPanel>
      ) : (
        <ul className="overflow-hidden divide-y divide-border/30 rounded-2xl border border-border/50 bg-[#152032]">
          {reports.map((row) => {
            const busy = busyId === row.id;
            return (
              <li key={row.id} className="space-y-2 px-3 py-3 hover:bg-[#0f1824]/40">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {filter === "ALL" || row.status !== filter ? (
                        <AdminBadge
                          tone={
                            row.status === "OPEN"
                              ? "warn"
                              : row.status === "REVIEWED"
                                ? "ok"
                                : "muted"
                          }
                        >
                          {STATUS_FA[row.status] ?? row.status}
                        </AdminBadge>
                      ) : null}
                      <AdminBadge tone="muted">
                        {REASON_FA[row.reason] ?? row.reason}
                      </AdminBadge>
                      {!row.question.isPublished ? (
                        <AdminBadge tone="danger">پیش‌نویس</AdminBadge>
                      ) : null}
                    </div>
                    <p className="text-sm font-black leading-snug text-text">
                      {row.question.promptFa}
                    </p>
                    <p className="text-[10px] font-bold text-secondary">
                      {row.user.displayName}
                      <span className="mx-1 opacity-40">·</span>
                      {row.user.phone}
                      <span className="mx-1 opacity-40">·</span>
                      {new Date(row.createdAt).toLocaleString("fa-IR")}
                      <span className="mx-1 opacity-40">·</span>
                      جواب {row.question.correctKey}
                    </p>
                  </div>
                  <Link
                    href={`/admin/questions?q=${encodeURIComponent(row.question.key)}`}
                    className="shrink-0 font-mono text-[10px] font-bold text-primary/80 hover:text-primary"
                    dir="ltr"
                    title="رفتن به سؤال"
                  >
                    {row.question.key}
                  </Link>
                </div>

                {row.note ? (
                  <p className="rounded-lg bg-[#0f1824]/80 px-2.5 py-1.5 text-[11px] font-bold text-secondary">
                    {row.note}
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-1.5">
                  {row.status !== "REVIEWED" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(row.id, "REVIEWED")}
                      className="rounded-lg bg-primary px-2.5 py-1 text-[10px] font-black text-bg transition hover:brightness-110 disabled:opacity-50"
                    >
                      تأیید
                    </button>
                  ) : null}
                  {row.status !== "DISMISSED" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(row.id, "DISMISSED")}
                      className="rounded-lg border border-border/50 px-2.5 py-1 text-[10px] font-black text-secondary transition hover:border-danger/40 hover:text-danger disabled:opacity-50"
                    >
                      رد
                    </button>
                  ) : null}
                  {row.status !== "OPEN" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(row.id, "OPEN")}
                      className="rounded-lg border border-border/50 px-2.5 py-1 text-[10px] font-black text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
                    >
                      باز کردن
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
