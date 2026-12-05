"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminGuide,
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

const FILTERS = [
  { value: "OPEN", label: "باز" },
  { value: "REVIEWED", label: "بررسی‌شده" },
  { value: "DISMISSED", label: "رد شده" },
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
      setOkMsg("وضعیت گزارش ذخیره شد");
      await load();
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-4 pb-16">
      <AdminPageHeader
        title="گزارش سؤالات"
        subtitle="گزارش‌های بازیکنان درباره محتوای بانک"
        action={
          <AdminBadge tone={openCount > 0 ? "warn" : "muted"}>
            {faNum(openCount)} باز
          </AdminBadge>
        }
      />

      <AdminGuide
        summary="گزارش‌های بازیکنان درباره سؤالات را بررسی کن و وضعیت‌شان را ببند یا رد کن."
        steps={[
          "فیلتر وضعیت (باز / بررسی‌شده / رد / همه) را انتخاب کن تا لیست محدود شود.",
          "متن سؤال، دلیل گزارش و بازیکن را بخوان؛ در صورت نیاز سؤال را در صفحه سؤالات ویرایش کن.",
          "برای بستن گزارش اقدامات «بررسی شد» یا «رد» را بزن — وضعیت فوری ذخیره می‌شود.",
          "تعداد گزارش‌های باز در هدر و داشبورد نمایش داده می‌شود.",
        ]}
      />

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            className={`rounded-lg border px-3 py-1.5 text-[11px] font-black transition ${
              filter === f.value
                ? "border-primary/50 bg-primary/15 text-primary"
                : "border-border/50 text-secondary hover:border-border"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {loading ? (
        <AdminSkeleton rows={4} />
      ) : reports.length === 0 ? (
        <AdminPanel>
          <p className="text-sm font-bold text-secondary">گزارشی در این فیلتر نیست.</p>
        </AdminPanel>
      ) : (
        <div className="space-y-3">
          {reports.map((row) => (
            <AdminPanel key={row.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap gap-2">
                    <AdminBadge
                      tone={
                        row.status === "OPEN"
                          ? "warn"
                          : row.status === "REVIEWED"
                            ? "info"
                            : "muted"
                      }
                    >
                      {row.status}
                    </AdminBadge>
                    <AdminBadge tone="muted">
                      {REASON_FA[row.reason] ?? row.reason}
                    </AdminBadge>
                    {!row.question.isPublished ? (
                      <AdminBadge tone="danger">منتشرنشده</AdminBadge>
                    ) : null}
                  </div>
                  <p className="text-[11px] font-bold text-secondary">
                    {row.user.displayName} · {row.user.phone} ·{" "}
                    {new Date(row.createdAt).toLocaleString("fa-IR")}
                  </p>
                </div>
                <code className="text-[10px] text-secondary">{row.question.key}</code>
              </div>

              <p className="text-sm font-black leading-relaxed text-text">
                {row.question.promptFa}
              </p>
              <p className="text-[11px] font-bold text-secondary">
                کلید صحیح: {row.question.correctKey}
              </p>
              {row.note ? (
                <p className="rounded-lg border border-border/40 bg-[#0f1824]/80 px-3 py-2 text-xs font-bold text-text">
                  یادداشت بازیکن: {row.note}
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {row.status !== "REVIEWED" ? (
                  <AdminButton
                    disabled={busyId === row.id}
                    onClick={() => void setStatus(row.id, "REVIEWED")}
                  >
                    تأیید بررسی
                  </AdminButton>
                ) : null}
                {row.status !== "DISMISSED" ? (
                  <AdminButton
                    variant="ghost"
                    disabled={busyId === row.id}
                    onClick={() => void setStatus(row.id, "DISMISSED")}
                  >
                    رد
                  </AdminButton>
                ) : null}
                {row.status !== "OPEN" ? (
                  <AdminButton
                    variant="ghost"
                    disabled={busyId === row.id}
                    onClick={() => void setStatus(row.id, "OPEN")}
                  >
                    باز کردن دوباره
                  </AdminButton>
                ) : null}
              </div>
            </AdminPanel>
          ))}
        </div>
      )}
    </div>
  );
}
