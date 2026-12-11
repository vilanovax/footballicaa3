"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminGuide,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminSuccess,
  AdminTextarea,
  faNum,
} from "@/components/admin/adminUi";

type CatRow = {
  id: string;
  slug: string;
  titleFa: string;
  isActive: boolean;
  questionLinks: number;
  scope: string;
};

type PackRow = {
  id: string;
  titleFa: string;
  total: number;
  published: number;
  enabled: boolean;
  note?: string;
  soloMode: string;
};

type TabId = "overview" | "backup" | "import" | "purge" | "modes";

type ImportResult = {
  ok?: boolean;
  error?: string;
  dryRun?: boolean;
  totals?: {
    categoriesUpserted: number;
    created: number;
    updated: number;
    skipped: number;
    errors: number;
    total: number;
  };
  rows?: { key: string; action: string; message?: string }[];
  errorSummary?: string[];
};

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "نمای کلی" },
  { id: "backup", label: "بک‌آپ" },
  { id: "import", label: "ایمپورت" },
  { id: "purge", label: "حذف" },
  { id: "modes", label: "مودها" },
];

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

function downloadJson(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminContentHubPage() {
  const [tab, setTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [categories, setCategories] = useState<CatRow[]>([]);
  const [packs, setPacks] = useState<PackRow[]>([]);

  const [scopeCategory, setScopeCategory] = useState("");
  const [scopePack, setScopePack] = useState("");
  const [scopePublished, setScopePublished] = useState<"" | "true" | "false">("");

  const [importText, setImportText] = useState("");
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [purgePreview, setPurgePreview] = useState<number | null>(null);

  const load = useCallback(async (soft?: boolean) => {
    if (!soft) setLoading(true);
    try {
      const res = await fetch("/api/admin/content");
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        categories?: CatRow[];
        packs?: PackRow[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "بارگذاری ناموفق");
        return;
      }
      setCategories(data.categories ?? []);
      setPacks(data.packs ?? []);
      setError("");
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const scopeReady = Boolean(scopeCategory || scopePack);

  const scopeQuery = useMemo(() => {
    const p = new URLSearchParams();
    if (scopeCategory) p.set("category", scopeCategory);
    if (scopePack) p.set("pack", scopePack);
    if (scopePublished) p.set("published", scopePublished);
    return p.toString();
  }, [scopeCategory, scopePack, scopePublished]);

  async function toggleCategory(cat: CatRow) {
    setBusy(true);
    setOkMsg("");
    try {
      const res = await fetch("/api/admin/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cat.id, isActive: !cat.isActive }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "تغییر دسته ناموفق");
        return;
      }
      setOkMsg(cat.isActive ? `${cat.titleFa} خاموش شد` : `${cat.titleFa} روشن شد`);
      await load(true);
    } finally {
      setBusy(false);
    }
  }

  async function togglePack(pack: PackRow) {
    setBusy(true);
    setOkMsg("");
    try {
      const res = await fetch("/api/admin/content/modes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: pack.soloMode, enabled: !pack.enabled }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "تغییر مود ناموفق");
        return;
      }
      setOkMsg(pack.enabled ? `${pack.titleFa} غیرفعال شد` : `${pack.titleFa} فعال شد`);
      await load(true);
    } finally {
      setBusy(false);
    }
  }

  async function doExport() {
    if (!scopeReady) {
      setError("دسته یا مود را انتخاب کن");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/content/export?${scopeQuery}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "بک‌آپ ناموفق");
        return;
      }
      const text = await res.text();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = /filename="([^"]+)"/.exec(cd);
      downloadJson(match?.[1] || `content-${Date.now()}.json`, text);
      setOkMsg("فایل بک‌آپ دانلود شد");
    } finally {
      setBusy(false);
    }
  }

  async function runImport(dryRun: boolean) {
    setBusy(true);
    setError("");
    setOkMsg("");
    setImportResult(null);
    try {
      let body: unknown;
      try {
        body = JSON.parse(importText);
      } catch {
        setError("JSON نامعتبر است");
        return;
      }
      if (body && typeof body === "object" && !Array.isArray(body)) {
        (body as Record<string, unknown>).dryRun = dryRun;
      }
      const res = await fetch(`/api/admin/content/import${dryRun ? "?dryRun=1" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as ImportResult;
      setImportResult(data);
      if (!res.ok && !data.totals) {
        setError(data.error || "ایمپورت ناموفق");
        return;
      }
      const t = data.totals;
      if (t) {
        setOkMsg(
          `${dryRun ? "بررسی" : "ذخیره"}: ${faNum(t.created)} جدید · ${faNum(t.updated)} به‌روز · ${faNum(t.errors)} خطا`,
        );
        if (!dryRun) await load(true);
      }
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  async function runPurge(dryRun: boolean) {
    if (!scopeReady) {
      setError("دسته یا مود را انتخاب کن");
      return;
    }
    if (!dryRun) {
      const ok = window.confirm(
        "حذف واقعی و غیرقابل‌بازگشت است. مطمئنی؟ بهتر است اول بک‌آپ بگیری.",
      );
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    setOkMsg("");
    try {
      const res = await fetch("/api/admin/content/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: scopeCategory || undefined,
          pack: scopePack || undefined,
          published:
            scopePublished === "true" ? true : scopePublished === "false" ? false : null,
          dryRun,
          confirm: dryRun ? undefined : "DELETE",
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        matched?: number;
        deleted?: number;
        dryRun?: boolean;
        warning?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "حذف ناموفق");
        return;
      }
      setPurgePreview(data.matched ?? 0);
      if (data.dryRun) {
        setOkMsg(`${faNum(data.matched ?? 0)} سؤال با این محدوده جور است`);
      } else {
        setOkMsg(`${faNum(data.deleted ?? 0)} سؤال حذف شد`);
        await load(true);
      }
      if (data.warning) setError(data.warning);
    } finally {
      setBusy(false);
    }
  }

  function ScopePickers() {
    return (
      <div className="grid gap-2 sm:grid-cols-3">
        <AdminSelect
          value={scopeCategory}
          onChange={(e) => setScopeCategory(e.target.value)}
          aria-label="دسته"
        >
          <option value="">همه دسته‌ها / بدون فیلتر دسته</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.titleFa} ({faNum(c.questionLinks)})
              {!c.isActive ? " · خاموش" : ""}
            </option>
          ))}
        </AdminSelect>
        <AdminSelect
          value={scopePack}
          onChange={(e) => setScopePack(e.target.value)}
          aria-label="مود"
        >
          <option value="">همه مودها / بدون فیلتر مود</option>
          {packs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.titleFa} ({faNum(p.total)})
            </option>
          ))}
        </AdminSelect>
        <AdminSelect
          value={scopePublished}
          onChange={(e) => setScopePublished(e.target.value as "" | "true" | "false")}
          aria-label="انتشار"
        >
          <option value="">منتشر + پیش‌نویس</option>
          <option value="true">فقط منتشر</option>
          <option value="false">فقط پیش‌نویس</option>
        </AdminSelect>
      </div>
    );
  }

  if (loading && !categories.length) {
    return (
      <div className="space-y-3">
        <AdminPageHeader title="ورود محتوا" subtitle="بارگذاری…" />
        <AdminSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-10">
      <AdminPageHeader
        title="محتوا"
        subtitle="بک‌آپ · ایمپورت · حذف · فعال/غیرفعال دسته و مود"
        action={
          <Link
            href="/admin/questions"
            className="rounded-xl border border-border/50 px-3 py-1.5 text-[11px] font-black text-secondary hover:text-primary"
          >
            لیست سؤالات
          </Link>
        }
      />

      <AdminGuide
        defaultOpen={false}
        summary="یک کنسول برای بانک سؤال: محدوده (دسته/مود) را بگذار، بعد بک‌آپ یا حذف یا ایمپورت بزن."
        steps={[
          "نمای کلی: وضعیت دسته و مود + تعداد سؤال.",
          "بک‌آپ: JSON محدود به دسته و/یا مود دانلود می‌شود.",
          "ایمپورت: همان قرارداد v2 · اول dry-run.",
          "حذف: فقط با محدوده مشخص · اول شمارش، بعد تأیید DELETE.",
        ]}
      />

      <div className="flex gap-1 overflow-x-auto rounded-2xl border border-border/50 bg-[#121c2a] p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setError("");
              setOkMsg("");
            }}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-black transition ${
              tab === t.id
                ? "bg-primary text-bg"
                : "text-secondary hover:bg-elevated/40 hover:text-text"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {tab === "overview" ? (
        <div className="space-y-3">
          <AdminPanel className="space-y-2.5 !p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-text">دسته‌ها</h2>
              <Link href="/admin/categories" className="text-[10px] font-black text-primary">
                مدیریت کامل
              </Link>
            </div>
            <div className="divide-y divide-border/30 overflow-hidden rounded-xl border border-border/40">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 bg-[#0f1824]/40 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black text-text">{c.titleFa}</div>
                    <div className="text-[10px] font-bold text-secondary" dir="ltr">
                      {c.slug} · {faNum(c.questionLinks)} سؤال · {c.scope}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <AdminBadge tone={c.isActive ? "ok" : "muted"}>
                      {c.isActive ? "فعال" : "خاموش"}
                    </AdminBadge>
                    <AdminButton
                      variant="ghost"
                      disabled={busy}
                      className="px-2.5 py-1 text-[11px]"
                      onClick={() => void toggleCategory(c)}
                    >
                      {c.isActive ? "غیرفعال" : "فعال"}
                    </AdminButton>
                  </div>
                </div>
              ))}
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-2.5 !p-3">
            <h2 className="text-sm font-black text-text">مودهای محتوا</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {packs.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/40 bg-[#0f1824]/50 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black text-text">{p.titleFa}</div>
                    <div className="text-[10px] font-bold text-secondary">
                      {faNum(p.published)}/{faNum(p.total)} منتشر
                      {p.note ? ` · ${p.note}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <AdminBadge tone={p.enabled ? "ok" : "danger"}>
                      {p.enabled ? "روشن" : "خاموش"}
                    </AdminBadge>
                    <AdminButton
                      variant="ghost"
                      disabled={busy}
                      className="px-2 py-1 text-[11px]"
                      onClick={() => void togglePack(p)}
                    >
                      {p.enabled ? "قطع" : "وصل"}
                    </AdminButton>
                  </div>
                </div>
              ))}
            </div>
          </AdminPanel>
        </div>
      ) : null}

      {tab === "backup" ? (
        <AdminPanel className="space-y-3 !p-3.5">
          <div>
            <h2 className="text-sm font-black text-text">بک‌آپ JSON</h2>
            <p className="mt-0.5 text-[10px] font-bold text-secondary">
              حداقل یک دسته یا یک مود را انتخاب کن · خروجی با قرارداد ایمپورت v2 سازگار است
            </p>
          </div>
          <ScopePickers />
          <AdminButton disabled={busy || !scopeReady} onClick={() => void doExport()}>
            دانلود بک‌آپ
          </AdminButton>
        </AdminPanel>
      ) : null}

      {tab === "import" ? (
        <AdminPanel className="space-y-3 !p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-black text-text">ایمپورت JSON</h2>
            <AdminButton
              variant="ghost"
              disabled={busy}
              className="text-xs"
              onClick={() => fileRef.current?.click()}
            >
              انتخاب فایل
            </AdminButton>
            <AdminButton
              variant="ghost"
              disabled={busy}
              className="text-xs"
              onClick={() => setImportText(SAMPLE_HINT)}
            >
              نمونه
            </AdminButton>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  setImportText(String(reader.result ?? ""));
                  setOkMsg(`فایل ${file.name} بارگذاری شد`);
                };
                reader.readAsText(file, "utf-8");
              }}
            />
          </div>
          <AdminTextarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={12}
            dir="ltr"
            className="font-mono text-xs"
            placeholder="JSON را بچسبان…"
          />
          <div className="flex flex-wrap gap-2">
            <AdminButton
              disabled={busy || !importText.trim()}
              onClick={() => void runImport(true)}
            >
              بررسی (dry-run)
            </AdminButton>
            <AdminButton
              disabled={busy || !importText.trim()}
              onClick={() => {
                if (!window.confirm("ذخیره واقعی روی دیتابیس؟")) return;
                void runImport(false);
              }}
            >
              ذخیره
            </AdminButton>
          </div>
          {importResult?.totals ? (
            <div className="rounded-xl border border-border/40 bg-[#0f1824]/70 px-3 py-2 text-[11px] font-bold text-secondary">
              {importResult.dryRun ? "dry-run · " : ""}
              جدید {faNum(importResult.totals.created)} · به‌روز {faNum(importResult.totals.updated)} ·
              خطا {faNum(importResult.totals.errors)} از {faNum(importResult.totals.total)}
              {importResult.errorSummary?.length ? (
                <div className="mt-1 text-danger">
                  {importResult.errorSummary.slice(0, 5).join(" · ")}
                </div>
              ) : null}
            </div>
          ) : null}
        </AdminPanel>
      ) : null}

      {tab === "purge" ? (
        <AdminPanel className="space-y-3 !p-3.5">
          <div>
            <h2 className="text-sm font-black text-danger">حذف جمعی</h2>
            <p className="mt-0.5 text-[10px] font-bold text-secondary">
              غیرقابل‌بازگشت · اول شمارش بگیر · قبلش بک‌آپ توصیه می‌شود
            </p>
          </div>
          <ScopePickers />
          {purgePreview !== null ? (
            <AdminBadge tone="warn">{faNum(purgePreview)} سؤال در محدوده</AdminBadge>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <AdminButton
              disabled={busy || !scopeReady}
              variant="ghost"
              onClick={() => void runPurge(true)}
            >
              شمارش (dry-run)
            </AdminButton>
            <AdminButton
              disabled={busy || !scopeReady}
              onClick={() => void runPurge(false)}
              className="!bg-danger/90"
            >
              حذف واقعی
            </AdminButton>
          </div>
        </AdminPanel>
      ) : null}

      {tab === "modes" ? (
        <AdminPanel className="space-y-3 !p-3.5">
          <div>
            <h2 className="text-sm font-black text-text">روشن / خاموش مودها</h2>
            <p className="mt-0.5 text-[10px] font-bold text-secondary">
              مود خاموش از Solo و start API حذف می‌شود · بانک سؤال پاک نمی‌شود
            </p>
          </div>
          <div className="space-y-2">
            {packs.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/40 px-3 py-2.5"
              >
                <div>
                  <div className="text-sm font-black text-text">{p.titleFa}</div>
                  <div className="text-[10px] font-bold text-secondary" dir="ltr">
                    {p.id}
                    {p.note ? ` · ${p.note}` : ""}
                  </div>
                </div>
                <AdminButton
                  disabled={busy}
                  variant={p.enabled ? "ghost" : "soft"}
                  onClick={() => void togglePack(p)}
                >
                  {p.enabled ? "غیرفعال کردن" : "فعال کردن"}
                </AdminButton>
              </div>
            ))}
          </div>
        </AdminPanel>
      ) : null}
    </div>
  );
}
