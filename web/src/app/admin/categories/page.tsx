"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminInput,
  AdminLabel,
  AdminList,
  AdminListItem,
  AdminPageHeader,
  AdminPagination,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminSuccess,
  faNum,
  useDebouncedValue,
} from "@/components/admin/adminUi";
import { adminGet, peekAdminCache } from "@/lib/admin-client";

type Cat = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  scope: string;
  allowedLocales: string[];
  isActive: boolean;
  sortOrder: number;
  questionLinks: number;
};

type SortKey = "sortOrder" | "titleFa" | "slug" | "questionLinks" | "scope" | "isActive";

const emptyForm = {
  slug: "",
  titleFa: "",
  titleEn: "",
  scope: "GLOBAL",
  allowedLocales: "fa",
  sortOrder: 0,
};

const PAGE_SIZES = [10, 20, 50];

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

type CatsRes = { ok?: boolean; error?: string; categories?: Cat[] };
const CATS_URL = "/api/admin/categories";

export default function AdminCategoriesPage() {
  const boot = peekAdminCache<CatsRes>(CATS_URL);
  const [rows, setRows] = useState<Cat[]>(boot?.categories ?? []);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!boot?.categories?.length);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 200);
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">("");
  const [scopeFilter, setScopeFilter] = useState("");
  const [sort, setSort] = useState<SortKey>("sortOrder");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Cat | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    const has = Boolean(peekAdminCache<CatsRes>(CATS_URL)?.categories?.length);
    if (!opts?.soft && !has) setLoading(true);
    try {
      const data = await adminGet<CatsRes>(CATS_URL, { bust: has });
      if (!data.ok) {
        setError(data.error || "بارگذاری ناموفق");
        return;
      }
      setError("");
      setRows(data.categories ?? []);
    } catch {
      if (!has) setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = debouncedQ.trim().toLowerCase();
    let list = rows;

    if (statusFilter === "active") list = list.filter((c) => c.isActive);
    if (statusFilter === "inactive") list = list.filter((c) => !c.isActive);
    if (scopeFilter) list = list.filter((c) => c.scope === scopeFilter);

    if (needle) {
      list = list.filter(
        (c) =>
          c.titleFa.includes(debouncedQ.trim()) ||
          c.slug.toLowerCase().includes(needle) ||
          (c.titleEn ?? "").toLowerCase().includes(needle),
      );
    }

    const mul = dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const av = a[sort];
      const bv = b[sort];
      if (typeof av === "boolean" && typeof bv === "boolean") {
        return (Number(av) - Number(bv)) * mul;
      }
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * mul;
      }
      return String(av).localeCompare(String(bv), "fa") * mul;
    });
  }, [rows, debouncedQ, statusFilter, scopeFilter, sort, dir]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, statusFilter, scopeFilter, sort, dir, pageSize]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeCount = rows.filter((c) => c.isActive).length;
  const inactiveCount = rows.length - activeCount;

  async function create() {
    setBusy(true);
    setOkMsg("");
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          allowedLocales: form.allowedLocales
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "ایجاد ناموفق");
        return;
      }
      setForm(emptyForm);
      setShowCreate(false);
      setOkMsg("دسته اضافه شد");
      await load({ soft: true });
    } finally {
      setBusy(false);
    }
  }

  async function patch(id: string, patchBody: Record<string, unknown>, successMsg = "ذخیره شد") {
    setBusy(true);
    setBusyId(id);
    setOkMsg("");
    try {
      const res = await fetch("/api/admin/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patchBody }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "بروزرسانی ناموفق");
        return;
      }
      setError("");
      setOkMsg(successMsg);
      if (patchBody.titleFa !== undefined || patchBody.scope !== undefined) {
        setEditing(null);
      }
      // Optimistic local update for toggle
      if (typeof patchBody.isActive === "boolean") {
        setRows((prev) =>
          prev.map((c) => (c.id === id ? { ...c, isActive: patchBody.isActive as boolean } : c)),
        );
      }
      await load({ soft: true });
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  async function backup(slug?: string) {
    setBusy(true);
    setOkMsg("");
    try {
      const params = slug ? `?slug=${encodeURIComponent(slug)}` : "";
      const res = await fetch(`/api/admin/categories/backup${params}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "بک‌آپ ناموفق");
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename =
        match?.[1] ??
        (slug
          ? `footballica-category-${slug}.json`
          : `footballica-categories-backup.json`);
      downloadBlob(filename, blob);
      setOkMsg(slug ? `بک‌آپ «${slug}» دانلود شد` : "بک‌آپ همه دسته‌ها دانلود شد");
    } catch {
      setError("دانلود بک‌آپ ناموفق");
    } finally {
      setBusy(false);
    }
  }

  async function restoreFile(file: File) {
    setBusy(true);
    setOkMsg("");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { categories?: unknown };
      if (!parsed || !Array.isArray(parsed.categories)) {
        setError("فرمت فایل بک‌آپ نامعتبر است");
        return;
      }
      const res = await fetch("/api/admin/categories/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: text,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        categoriesUpserted?: number;
        questionsUpserted?: number;
        errors?: string[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "بازیابی ناموفق");
        return;
      }
      setOkMsg(
        `بازیابی شد: ${faNum(data.categoriesUpserted ?? 0)} دسته · ${faNum(data.questionsUpserted ?? 0)} سؤال`,
      );
      if (data.errors?.length) {
        setError(data.errors.slice(0, 3).join(" · "));
      }
      await load({ soft: true });
    } catch {
      setError("خواندن / بازیابی فایل ناموفق");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function clearFilters() {
    setQ("");
    setStatusFilter("");
    setScopeFilter("");
    setSort("sortOrder");
    setDir("asc");
  }

  const activeFilters =
    (debouncedQ.trim() ? 1 : 0) +
    (statusFilter ? 1 : 0) +
    (scopeFilter ? 1 : 0);

  return (
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="دسته‌ها"
        subtitle={`${faNum(activeCount)} فعال · ${faNum(inactiveCount)} خاموش · ${faNum(rows.length)} کل`}
        action={
          <div className="flex flex-wrap gap-1.5">
            <AdminButton
              variant="ghost"
              disabled={busy}
              onClick={() => void backup()}
              className="px-2.5! py-1! text-[11px]"
            >
              بک‌آپ
            </AdminButton>
            <AdminButton
              variant="ghost"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="px-2.5! py-1! text-[11px]"
            >
              بازیابی
            </AdminButton>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void restoreFile(f);
                e.target.value = "";
              }}
            />
            <AdminButton
              onClick={() => {
                setShowCreate((v) => !v);
                setEditing(null);
              }}
              className="px-2.5! py-1! text-[11px]"
            >
              {showCreate ? "بستن" : "جدید"}
            </AdminButton>
          </div>
        }
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {showCreate ? (
        <AdminPanel accent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 p-3!">
          <AdminLabel label="slug">
            <AdminInput
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              placeholder="iran"
              dir="ltr"
            />
          </AdminLabel>
          <AdminLabel label="عنوان فارسی">
            <AdminInput
              value={form.titleFa}
              onChange={(e) => setForm({ ...form, titleFa: e.target.value })}
              placeholder="فوتبال ایران"
            />
          </AdminLabel>
          <AdminLabel label="عنوان انگلیسی">
            <AdminInput
              value={form.titleEn}
              onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
              placeholder="اختیاری"
              dir="ltr"
            />
          </AdminLabel>
          <AdminLabel label="scope">
            <AdminSelect
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
            >
              <option value="GLOBAL">GLOBAL</option>
              <option value="IRAN_ONLY">IRAN_ONLY</option>
            </AdminSelect>
          </AdminLabel>
          <AdminLabel label="locales">
            <AdminInput
              value={form.allowedLocales}
              onChange={(e) => setForm({ ...form, allowedLocales: e.target.value })}
              placeholder="fa,en,ar"
              dir="ltr"
            />
          </AdminLabel>
          <div className="flex items-end">
            <AdminButton
              disabled={busy || !form.slug.trim() || !form.titleFa.trim()}
              onClick={() => void create()}
              className="w-full"
            >
              افزودن
            </AdminButton>
          </div>
        </AdminPanel>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <AdminInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو: عنوان · slug"
          aria-label="جستجو"
        />
        <AdminSelect
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "" | "active" | "inactive")}
          aria-label="وضعیت"
        >
          <option value="">وضعیت: همه</option>
          <option value="active">فعال</option>
          <option value="inactive">غیرفعال</option>
        </AdminSelect>
        <AdminSelect
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          aria-label="scope"
        >
          <option value="">scope: همه</option>
          <option value="GLOBAL">GLOBAL</option>
          <option value="IRAN_ONLY">IRAN_ONLY</option>
        </AdminSelect>
        <div className="flex gap-1.5">
          <AdminSelect
            value={`${sort}:${dir}`}
            onChange={(e) => {
              const [s, d] = e.target.value.split(":") as [SortKey, "asc" | "desc"];
              setSort(s);
              setDir(d);
            }}
            aria-label="مرتب‌سازی"
            className="min-w-0 flex-1"
          >
            <option value="sortOrder:asc">ترتیب ↑</option>
            <option value="sortOrder:desc">ترتیب ↓</option>
            <option value="titleFa:asc">عنوان ↑</option>
            <option value="titleFa:desc">عنوان ↓</option>
            <option value="questionLinks:desc">سؤال ↓</option>
            <option value="questionLinks:asc">سؤال ↑</option>
            <option value="slug:asc">slug ↑</option>
            <option value="scope:asc">scope</option>
            <option value="isActive:desc">وضعیت</option>
          </AdminSelect>
          {activeFilters > 0 ? (
            <button
              type="button"
              onClick={clearFilters}
              className="shrink-0 rounded-xl px-2 text-[10px] font-black text-secondary hover:text-primary"
            >
              پاک
            </button>
          ) : null}
        </div>
      </div>

      {editing ? (
        <AdminPanel accent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black">ویرایش · {editing.slug}</h2>
            <AdminButton
              variant={editing.isActive ? "soft" : "danger"}
              disabled={busy}
              onClick={() => {
                const next = !editing.isActive;
                setEditing({ ...editing, isActive: next });
                void patch(
                  editing.id,
                  { isActive: next },
                  next ? "فعال شد" : "غیرفعال شد",
                );
              }}
              className="text-xs"
            >
              {editing.isActive ? "غیرفعال کردن" : "فعال کردن"}
            </AdminButton>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <AdminLabel label="عنوان فارسی">
              <AdminInput
                value={editing.titleFa}
                onChange={(e) => setEditing({ ...editing, titleFa: e.target.value })}
              />
            </AdminLabel>
            <AdminLabel label="عنوان انگلیسی">
              <AdminInput
                value={editing.titleEn ?? ""}
                onChange={(e) => setEditing({ ...editing, titleEn: e.target.value })}
                dir="ltr"
              />
            </AdminLabel>
            <AdminLabel label="scope">
              <AdminSelect
                value={editing.scope}
                onChange={(e) => setEditing({ ...editing, scope: e.target.value })}
              >
                <option value="GLOBAL">GLOBAL</option>
                <option value="IRAN_ONLY">IRAN_ONLY</option>
              </AdminSelect>
            </AdminLabel>
            <AdminLabel label="locales">
              <AdminInput
                value={editing.allowedLocales.join(",")}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    allowedLocales: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                dir="ltr"
              />
            </AdminLabel>
            <AdminLabel label="ترتیب">
              <AdminInput
                type="number"
                value={editing.sortOrder}
                onChange={(e) =>
                  setEditing({ ...editing, sortOrder: Number(e.target.value) || 0 })
                }
              />
            </AdminLabel>
          </div>
          <div className="flex flex-wrap gap-2">
            <AdminButton
              disabled={busy}
              onClick={() =>
                void patch(editing.id, {
                  titleFa: editing.titleFa,
                  titleEn: editing.titleEn,
                  scope: editing.scope,
                  allowedLocales: editing.allowedLocales,
                  sortOrder: editing.sortOrder,
                })
              }
            >
              ذخیره
            </AdminButton>
            <AdminButton
              variant="ghost"
              disabled={busy}
              onClick={() => void backup(editing.slug)}
              className="text-xs"
            >
              بک‌آپ این دسته
            </AdminButton>
            <AdminButton variant="ghost" onClick={() => setEditing(null)}>
              انصراف
            </AdminButton>
          </div>
        </AdminPanel>
      ) : null}

      {loading && rows.length === 0 ? (
        <AdminSkeleton rows={5} />
      ) : (
        <AdminList>
          {pageRows.map((c, idx) => (
            <AdminListItem
              key={c.id}
              first={idx === 0}
              className={`items-center ${c.isActive ? "" : "opacity-60"}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-black text-text">{c.titleFa}</span>
                  <AdminBadge tone={c.scope === "IRAN_ONLY" ? "warn" : "info"}>
                    {c.scope}
                  </AdminBadge>
                  <AdminBadge tone={c.isActive ? "ok" : "muted"}>
                    {c.isActive ? "فعال" : "خاموش"}
                  </AdminBadge>
                </div>
                <p className="mt-0.5 text-[10px] font-bold text-secondary" dir="ltr">
                  {c.slug}
                  {c.titleEn ? ` · ${c.titleEn}` : ""}
                  <span className="mx-1 opacity-40">·</span>
                  {faNum(c.questionLinks)} سؤال
                  <span className="mx-1 opacity-40">·</span>
                  {c.allowedLocales.join(",")}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEditing(c);
                    setShowCreate(false);
                    setOkMsg("");
                  }}
                  className="rounded-lg border border-border/50 px-2 py-1 text-[10px] font-black text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
                >
                  ویرایش
                </button>
                <button
                  type="button"
                  disabled={busy && busyId === c.id}
                  onClick={() =>
                    void patch(
                      c.id,
                      { isActive: !c.isActive },
                      c.isActive ? "خاموش شد" : "روشن شد",
                    )
                  }
                  className={`rounded-lg px-2 py-1 text-[10px] font-black transition disabled:opacity-50 ${
                    c.isActive
                      ? "bg-primary/15 text-primary hover:bg-primary/25"
                      : "bg-elevated text-secondary hover:text-text"
                  }`}
                >
                  {c.isActive ? "خاموش" : "روشن"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void backup(c.slug)}
                  title="بک‌آپ دسته"
                  className="rounded-lg border border-border/50 px-2 py-1 text-[10px] font-black text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
                >
                  بک‌آپ
                </button>
              </div>
            </AdminListItem>
          ))}
          {!loading && pageRows.length === 0 ? (
            <AdminEmpty>دسته‌ای پیدا نشد</AdminEmpty>
          ) : null}
        </AdminList>
      )}

      <AdminPagination
        page={safePage}
        pageSize={pageSize}
        total={total}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={PAGE_SIZES}
      />
    </div>
  );
}
