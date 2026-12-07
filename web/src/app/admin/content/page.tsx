"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminGuide,
  AdminPageHeader,
  AdminPanel,
  AdminSuccess,
  AdminTextarea,
  faNum,
} from "@/components/admin/adminUi";

type ImportTotals = {
  categoriesUpserted: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  total: number;
};

type ImportRow = {
  key: string;
  action: "create" | "update" | "skip" | "error";
  message?: string;
};

type ImportResult = {
  ok?: boolean;
  error?: string;
  dryRun?: boolean;
  totals?: ImportTotals;
  rows?: ImportRow[];
  errorSummary?: string[];
};

const SAMPLE_HINT = `{
  "version": 2,
  "mode": "upsert",
  "defaultCategorySlugs": ["iran"],
  "questions": [
    {
      "key": "my-q-001",
      "categories": ["iran"],
      "template": "CLASSIC_MCQ",
      "difficulty": "EASY",
      "locale": "fa",
      "isPublished": false,
      "prompt": "متن سؤال؟",
      "options": ["الف", "ب", "ج", "د"],
      "correct": "A"
    }
  ]
}`;

export default function AdminContentImportPage() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [schemaNote, setSchemaNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/admin/content/import");
        const data = (await res.json()) as {
          ok?: boolean;
          schema?: { maxQuestions?: number; version?: number };
        };
        if (res.ok && data.ok && data.schema) {
          setSchemaNote(
            `v${data.schema.version ?? 2} · حداکثر ${faNum(data.schema.maxQuestions ?? 500)} سؤال در هر درخواست`,
          );
        }
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const questionCount = useMemo(() => {
    try {
      const parsed = JSON.parse(text || "null") as unknown;
      if (!parsed || typeof parsed !== "object") return null;
      const root = parsed as Record<string, unknown>;
      if (Array.isArray(root.questions)) return root.questions.length;
      if (Array.isArray(root.categories)) {
        return (root.categories as { questions?: unknown[] }[]).reduce(
          (n, c) => n + (Array.isArray(c.questions) ? c.questions.length : 0),
          0,
        );
      }
      if (Array.isArray(parsed)) return parsed.length;
      return null;
    } catch {
      return null;
    }
  }, [text]);

  const run = useCallback(async (dryRun: boolean) => {
    setBusy(true);
    setError("");
    setOkMsg("");
    setResult(null);
    try {
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        setError("JSON نامعتبر است");
        return;
      }
      if (body && typeof body === "object" && !Array.isArray(body)) {
        (body as Record<string, unknown>).dryRun = dryRun;
      }
      const res = await fetch(
        `/api/admin/content/import${dryRun ? "?dryRun=1" : ""}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const data = (await res.json()) as ImportResult;
      if (!res.ok && !data.totals) {
        setError(data.error || "ایمپورت ناموفق");
        return;
      }
      setResult(data);
      if (data.error && !data.totals) {
        setError(data.error);
        return;
      }
      const t = data.totals;
      if (!t) {
        setError(data.error || "پاسخ ناقص");
        return;
      }
      const label = dryRun ? "بررسی (dry-run)" : "ذخیره";
      setOkMsg(
        `${label}: ${faNum(t.created)} جدید · ${faNum(t.updated)} به‌روز · ${faNum(t.errors)} خطا از ${faNum(t.total)}`,
      );
      if (t.errors > 0) {
        setError(data.errorSummary?.slice(0, 3).join(" · ") || `${t.errors} ردیف خطا`);
      }
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }, [text]);

  function onFile(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result ?? "");
      setText(raw);
      setResult(null);
      setOkMsg(`فایل ${file.name} بارگذاری شد`);
      setError("");
    };
    reader.onerror = () => setError("خواندن فایل ناموفق");
    reader.readAsText(file, "utf-8");
  }

  return (
    <div className="space-y-4 pb-16">
      <AdminPageHeader
        title="ورود محتوا"
        subtitle="ایمپورت JSON دسته‌ای · upsert با key"
        action={
          schemaNote ? (
            <span className="text-[11px] font-bold text-secondary">{schemaNote}</span>
          ) : null
        }
      />

      <AdminGuide
        summary="تیم محتوا فایل JSON می‌سازد؛ اول dry-run، بعد ذخیره. انتشار جداگانه با isPublished."
        steps={[
          "قالب: version 2 + آرایه questions (یا بک‌آپ دسته‌ها).",
          "هر سؤال key یکتا، چهار گزینه، correct A–D، categories[].",
          "نمونه در web/content-samples/ · حداکثر حدود ۵۰۰ سؤال در هر بار.",
          "اول «بررسی» بزن؛ اگر خطا صفر بود «ذخیره».",
        ]}
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      <AdminPanel className="space-y-3 !p-3">
        <div className="flex flex-wrap items-center gap-2">
          <AdminButton
            variant="ghost"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            انتخاب فایل JSON
          </AdminButton>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          />
          <AdminButton
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setText(SAMPLE_HINT);
              setResult(null);
              setOkMsg("نمونه در ویرایشگر قرار گرفت");
            }}
          >
            قرار دادن نمونه
          </AdminButton>
          {questionCount !== null ? (
            <AdminBadge tone="info">{faNum(questionCount)} سؤال در JSON</AdminBadge>
          ) : text.trim() ? (
            <AdminBadge tone="warn">JSON ناقص / نامعتبر</AdminBadge>
          ) : null}
        </div>

        <AdminTextarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={16}
          dir="ltr"
          className="font-mono text-xs"
          placeholder="JSON را اینجا بچسبان یا فایل انتخاب کن…"
        />

        <div className="flex flex-wrap items-center gap-2">
          <AdminButton disabled={busy || !text.trim()} onClick={() => void run(true)}>
            بررسی (dry-run)
          </AdminButton>
          <AdminButton
            disabled={busy || !text.trim()}
            onClick={() => {
              if (!window.confirm("ذخیره واقعی روی دیتابیس؟ بهتر است اول dry-run زده باشی.")) {
                return;
              }
              void run(false);
            }}
          >
            ذخیره
          </AdminButton>
          <AdminButton
            variant="ghost"
            disabled={busy || !text.trim()}
            onClick={() => {
              setText("");
              setResult(null);
              setOkMsg("");
              setError("");
            }}
          >
            پاک کردن
          </AdminButton>
        </div>
      </AdminPanel>

      {result?.totals ? (
        <AdminPanel className="space-y-3 !p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-black text-text">گزارش</h2>
            {result.dryRun ? (
              <AdminBadge tone="info">dry-run</AdminBadge>
            ) : (
              <AdminBadge tone="ok">نوشته شد</AdminBadge>
            )}
            {result.ok ? (
              <AdminBadge tone="ok">بدون خطا</AdminBadge>
            ) : (
              <AdminBadge tone="danger">با خطا</AdminBadge>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(
              [
                ["کل", result.totals.total],
                ["جدید", result.totals.created],
                ["به‌روز", result.totals.updated],
                ["خطا", result.totals.errors],
                ["دسته", result.totals.categoriesUpserted],
                ["ردشده", result.totals.skipped],
              ] as const
            ).map(([label, n]) => (
              <div
                key={label}
                className="rounded-xl border border-border/40 bg-[#0f1824] px-3 py-2 text-center"
              >
                <div className="text-[10px] font-bold text-secondary">{label}</div>
                <div className="text-sm font-black tabular-nums text-text">{faNum(n)}</div>
              </div>
            ))}
          </div>

          {result.errorSummary && result.errorSummary.length > 0 ? (
            <div className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[11px] font-bold text-danger">
              {result.errorSummary.slice(0, 12).map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          ) : null}

          {result.rows && result.rows.length > 0 ? (
            <div className="max-h-64 overflow-auto rounded-xl border border-border/40">
              <table className="w-full min-w-[28rem] border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0f1824] text-[10px] font-black text-secondary">
                    <th className="px-2 py-2 text-right">key</th>
                    <th className="px-2 py-2 text-center">عمل</th>
                    <th className="px-2 py-2 text-right">پیام</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.slice(0, 100).map((r) => (
                    <tr key={`${r.key}-${r.action}`} className="border-t border-border/30">
                      <td className="px-2 py-1.5 font-mono text-[11px] text-text" dir="ltr">
                        {r.key}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <AdminBadge
                          tone={
                            r.action === "error"
                              ? "danger"
                              : r.action === "create"
                                ? "ok"
                                : r.action === "update"
                                  ? "info"
                                  : "muted"
                          }
                        >
                          {r.action}
                        </AdminBadge>
                      </td>
                      <td className="px-2 py-1.5 text-[10px] font-bold text-secondary">
                        {r.message || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </AdminPanel>
      ) : null}
    </div>
  );
}
