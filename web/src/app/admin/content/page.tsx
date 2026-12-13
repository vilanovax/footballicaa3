"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminSuccess,
  AdminTextarea,
  faNum,
} from "@/components/admin/adminUi";
import { adminGet, peekAdminCache } from "@/lib/admin-client";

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
  { id: "overview", label: "کلی" },
  { id: "backup", label: "بک‌آپ" },
  { id: "import", label: "ورود" },
  { id: "purge", label: "حذف" },
  { id: "modes", label: "مود" },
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

type ContentRes = {
  ok?: boolean;
  error?: string;
  categories?: CatRow[];
  packs?: PackRow[];
};
const CONTENT_URL = "/api/admin/content";

export default function AdminContentHubPage() {
  const boot = peekAdminCache<ContentRes>(CONTENT_URL);
  const [tab, setTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState(!boot?.categories?.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [categories, setCategories] = useState<CatRow[]>(boot?.categories ?? []);
  const [packs, setPacks] = useState<PackRow[]>(boot?.packs ?? []);

  const [scopeCategory, setScopeCategory] = useState("");
  const [scopePack, setScopePack] = useState("");
  const [scopePublished, setScopePublished] = useState<"" | "true" | "false">("");

  const [importText, setImportText] = useState("");
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [purgePreview, setPurgePreview] = useState<number | null>(null);

  const load = useCallback(async (soft?: boolean) => {
    const has = Boolean(peekAdminCache<ContentRes>(CONTENT_URL)?.categories?.length);
    if (!soft && !has) setLoading(true);
    try {
      const data = await adminGet<ContentRes>(CONTENT_URL, { bust: has });
      if (!data.ok) {
        setError(data.error || "بارگذاری ناموفق");
        return;
      }
      setCategories(data.categories ?? []);
      setPacks(data.packs ?? []);
      setError("");
    } catch {
      if (!has) setError("اتصال برقرار نشد");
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

  const activeCats = categories.filter((c) => c.isActive).length;
  const onPacks = packs.filter((p) => p.enabled).length;
  const totalQ = categories.reduce((s, c) => s + c.questionLinks, 0);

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
      setOkMsg(cat.isActive ? `${cat.titleFa} خاموش` : `${cat.titleFa} روشن`);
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
      setOkMsg(pack.enabled ? `${pack.titleFa} خاموش` : `${pack.titleFa} روشن`);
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
      setOkMsg("بک‌آپ دانلود شد");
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
        setOkMsg(`${faNum(data.matched ?? 0)} سؤال در محدوده`);
      } else {
        setOkMsg(`${faNum(data.deleted ?? 0)} سؤال حذف شد`);
        await load(true);
      }
      if (data.warning) setError(data.warning);
    } finally {
      setBusy(false);
    }
  }

  function ScopePickers({ hint }: { hint?: string }) {
    return (
      <div className="space-y-2">
        {hint ? <p className="text-[10px] font-bold text-secondary">{hint}</p> : null}
        <div className="grid gap-2 sm:grid-cols-3">
          <AdminSelect
            value={scopeCategory}
            onChange={(e) => {
              setScopeCategory(e.target.value);
              setPurgePreview(null);
            }}
            aria-label="دسته"
          >
            <option value="">دسته…</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.titleFa} ({faNum(c.questionLinks)})
                {!c.isActive ? " · خاموش" : ""}
              </option>
            ))}
          </AdminSelect>
          <AdminSelect
            value={scopePack}
            onChange={(e) => {
              setScopePack(e.target.value);
              setPurgePreview(null);
            }}
            aria-label="مود"
          >
            <option value="">مود…</option>
            {packs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.titleFa} ({faNum(p.total)})
              </option>
            ))}
          </AdminSelect>
          <AdminSelect
            value={scopePublished}
            onChange={(e) => {
              setScopePublished(e.target.value as "" | "true" | "false");
              setPurgePreview(null);
            }}
            aria-label="انتشار"
          >
            <option value="">منتشر + پیش‌نویس</option>
            <option value="true">فقط منتشر</option>
            <option value="false">فقط پیش‌نویس</option>
          </AdminSelect>
        </div>
        {!scopeReady ? (
          <p className="text-[10px] font-bold text-coin">حداقل یک دسته یا مود لازم است</p>
        ) : null}
      </div>
    );
  }

  if (loading && !categories.length) {
    return (
      <div className="space-y-3">
        <AdminPageHeader title="محتوا" subtitle="بارگذاری…" />
        <AdminSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="محتوا"
        subtitle="بک‌آپ · ورود · حذف · روشن/خاموش"
        action={
          <Link
            href="/admin/questions"
            className="rounded-xl border border-border/50 px-3 py-1.5 text-[11px] font-black text-secondary hover:border-primary/40 hover:text-primary"
          >
            سؤالات
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
          دسته <span className="font-black text-text">{faNum(activeCats)}/{faNum(categories.length)}</span>
        </span>
        <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
          مود <span className="font-black text-text">{faNum(onPacks)}/{faNum(packs.length)}</span>
        </span>
        <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
          لینک سؤال <span className="font-black text-text">{faNum(totalQ)}</span>
        </span>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-border/50 bg-[#121c2a] p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setError("");
              setOkMsg("");
            }}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black transition ${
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
          <AdminPanel className="!p-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border/40 px-3 py-2">
              <h2 className="text-[11px] font-black text-secondary">دسته‌ها</h2>
              <Link href="/admin/categories" className="text-[10px] font-black text-primary">
                کامل ←
              </Link>
            </div>
            <ul className="divide-y divide-border/30">
              {categories.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-[#0f1824]/50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-black text-text">{c.titleFa}</div>
                    <div className="truncate text-[10px] font-bold text-secondary" dir="ltr">
                      {c.slug} · {faNum(c.questionLinks)} · {c.scope}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleCategory(c)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-black transition disabled:opacity-50 ${
                      c.isActive
                        ? "bg-primary/15 text-primary hover:bg-primary/25"
                        : "bg-elevated text-secondary hover:text-text"
                    }`}
                  >
                    {c.isActive ? "روشن" : "خاموش"}
                  </button>
                </li>
              ))}
            </ul>
          </AdminPanel>

          <AdminPanel className="!p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-black text-secondary">مودها</h2>
              <button
                type="button"
                className="text-[10px] font-black text-primary"
                onClick={() => setTab("modes")}
              >
                مدیریت ←
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {packs.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void togglePack(p)}
                  title={p.note || p.id}
                  className={`rounded-lg border px-2 py-1 text-[10px] font-black transition disabled:opacity-50 ${
                    p.enabled
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border/40 bg-[#0f1824] text-secondary"
                  }`}
                >
                  {p.titleFa}
                  <span className="mr-1 opacity-70">{faNum(p.published)}</span>
                </button>
              ))}
            </div>
          </AdminPanel>
        </div>
      ) : null}

      {tab === "backup" ? (
        <AdminPanel className="space-y-3 !p-3">
          <h2 className="text-sm font-black text-text">دانلود JSON</h2>
          <ScopePickers hint="خروجی با قرارداد ایمپورت v2 سازگار است" />
          <AdminButton disabled={busy || !scopeReady} onClick={() => void doExport()}>
            دانلود بک‌آپ
          </AdminButton>
        </AdminPanel>
      ) : null}

      {tab === "import" ? (
        <AdminPanel className="space-y-3 !p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-text">ورود JSON</h2>
            <div className="flex gap-1.5">
              <AdminButton
                variant="ghost"
                disabled={busy}
                className="!px-2.5 !py-1 text-[11px]"
                onClick={() => fileRef.current?.click()}
              >
                فایل
              </AdminButton>
              <AdminButton
                variant="ghost"
                disabled={busy}
                className="!px-2.5 !py-1 text-[11px]"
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
                    setOkMsg(`${file.name} بار شد`);
                  };
                  reader.readAsText(file, "utf-8");
                  e.target.value = "";
                }}
              />
            </div>
          </div>
          <AdminTextarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={10}
            dir="ltr"
            className="font-mono text-xs"
            placeholder="JSON را بچسبان…"
          />
          <div className="flex flex-wrap gap-2">
            <AdminButton
              variant="soft"
              disabled={busy || !importText.trim()}
              onClick={() => void runImport(true)}
            >
              بررسی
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
        <AdminPanel className="space-y-3 !p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-black text-danger">حذف جمعی</h2>
            <AdminBadge tone="danger">غیرقابل‌بازگشت</AdminBadge>
            {purgePreview !== null ? (
              <AdminBadge tone="warn">{faNum(purgePreview)} سؤال</AdminBadge>
            ) : null}
          </div>
          <ScopePickers hint="اول شمارش، بعد حذف · بک‌آپ توصیه می‌شود" />
          <div className="flex flex-wrap gap-2">
            <AdminButton
              disabled={busy || !scopeReady}
              variant="ghost"
              onClick={() => void runPurge(true)}
            >
              شمارش
            </AdminButton>
            <AdminButton
              disabled={busy || !scopeReady}
              variant="danger"
              onClick={() => void runPurge(false)}
            >
              حذف واقعی
            </AdminButton>
          </div>
        </AdminPanel>
      ) : null}

      {tab === "modes" ? (
        <AdminPanel className="!p-0 overflow-hidden">
          <div className="border-b border-border/40 px-3 py-2">
            <h2 className="text-[11px] font-black text-secondary">روشن / خاموش سولو</h2>
            <p className="mt-0.5 text-[10px] font-bold text-secondary/80">
              خاموش = حذف از Solo · بانک سؤال پاک نمی‌شود
            </p>
          </div>
          <ul className="divide-y divide-border/30">
            {packs.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[#0f1824]/50"
              >
                <div className="min-w-0">
                  <div className="text-sm font-black text-text">{p.titleFa}</div>
                  <div className="text-[10px] font-bold text-secondary" dir="ltr">
                    {p.id} · {faNum(p.published)}/{faNum(p.total)}
                    {p.note ? ` · ${p.note}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void togglePack(p)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-black transition disabled:opacity-50 ${
                    p.enabled
                      ? "bg-primary/15 text-primary hover:bg-primary/25"
                      : "bg-danger/15 text-danger hover:bg-danger/25"
                  }`}
                >
                  {p.enabled ? "روشن" : "خاموش"}
                </button>
              </li>
            ))}
          </ul>
        </AdminPanel>
      ) : null}
    </div>
  );
}
