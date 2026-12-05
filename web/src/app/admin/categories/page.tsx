"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminGuide,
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

export default function AdminCategoriesPage() {
  const [rows, setRows] = useState<Cat[]>([]);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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
    if (!opts?.soft) setLoading(true);
    try {
      const res = await fetch("/api/admin/categories");
      const data = (await res.json()) as { ok?: boolean; error?: string; categories?: Cat[] };
      if (!res.ok || !data.ok) {
        setError(data.error || "بارگذاری ناموفق");
        return;
      }
      setError("");
      setRows(data.categories ?? []);
    } catch {
      setError("اتصال برقرار نشد");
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
    <div className="space-y-4">
      <AdminPageHeader
        title="دسته‌ها"
        subtitle={`${faNum(rows.length)} دسته · ${faNum(activeCount)} فعال · ${faNum(inactiveCount)} غیرفعال`}
        action={
          <div className="flex flex-wrap gap-2">
            <AdminButton
              variant="ghost"
              disabled={busy}
              onClick={() => void backup()}
              className="text-xs"
            >
              بک‌آپ همه
            </AdminButton>
            <AdminButton
              variant="ghost"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="text-xs"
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
              }}
            />
            <AdminButton
              onClick={() => {
                setShowCreate((v) => !v);
                setEditing(null);
              }}
              className="px-4"
            >
              {showCreate ? "بستن فرم" : "دسته جدید"}
            </AdminButton>
          </div>
        }
      />

      <AdminGuide
        summary="دسته‌های محتوا را بساز، فعال/غیرفعال کن و در صورت نیاز بک‌آپ بگیر یا بازیابی کن."
        steps={[
          "با «دسته جدید» slug و عنوان بساز؛ scope مشخص می‌کند دسته جهانی است یا فقط ایران.",
          "از جستجو، وضعیت و scope برای پیدا کردن دسته استفاده کن؛ ویرایش برای تغییر عنوان و ترتیب است.",
          "دکمه فعال/غیرفعال دسته را از بانک بازی حذف نمی‌کند؛ فقط نمایش را قطع می‌کند.",
          "«بک‌آپ» JSON دسته + سؤالاتش را دانلود می‌کند؛ «بازیابی» همان فایل را upsert می‌کند.",
        ]}
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {showCreate ? (
        <AdminPanel accent className="grid gap-2 sm:grid-cols-2">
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
          <AdminLabel label="عنوان انگلیسی (اختیاری)">
            <AdminInput
              value={form.titleEn}
              onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
              placeholder="Iran Football"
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
              افزودن دسته
            </AdminButton>
          </div>
        </AdminPanel>
      ) : null}

      <AdminPanel className="space-y-3 !p-3">
        <div className="flex flex-wrap gap-2">
          <AdminInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو عنوان / slug…"
            className="min-w-[12rem] flex-1"
          />
          <AdminSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "" | "active" | "inactive")}
            className="w-auto min-w-[8rem]"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="active">فعال</option>
            <option value="inactive">غیرفعال</option>
          </AdminSelect>
          <AdminSelect
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="w-auto min-w-[8rem]"
          >
            <option value="">همه scopeها</option>
            <option value="GLOBAL">GLOBAL</option>
            <option value="IRAN_ONLY">IRAN_ONLY</option>
          </AdminSelect>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <AdminLabel label="مرتب‌سازی" className="min-w-[9rem]">
            <AdminSelect value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="sortOrder">ترتیب</option>
              <option value="titleFa">عنوان</option>
              <option value="slug">slug</option>
              <option value="questionLinks">تعداد سؤال</option>
              <option value="scope">scope</option>
              <option value="isActive">وضعیت</option>
            </AdminSelect>
          </AdminLabel>
          <AdminLabel label="جهت" className="w-[7rem]">
            <AdminSelect
              value={dir}
              onChange={(e) => setDir(e.target.value as "asc" | "desc")}
            >
              <option value="asc">صعودی</option>
              <option value="desc">نزولی</option>
            </AdminSelect>
          </AdminLabel>
          {activeFilters > 0 ? (
            <AdminButton variant="ghost" onClick={clearFilters} className="text-xs">
              پاک‌کردن فیلترها
            </AdminButton>
          ) : null}
        </div>
      </AdminPanel>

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

      {loading && rows.length === 0 ? <AdminSkeleton rows={5} /> : null}

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-border/50 bg-[#121c2a] md:block">
        <div className="grid grid-cols-[minmax(0,1.4fr)_6.5rem_5rem_5.5rem_minmax(0,0.7fr)_12rem] gap-2 border-b border-border/40 bg-[#152032] px-3 py-2 text-[10px] font-black text-secondary">
          <div>دسته</div>
          <div>scope</div>
          <div>وضعیت</div>
          <div>سؤالات</div>
          <div>locales</div>
          <div className="text-left">عملیات</div>
        </div>
        {pageRows.map((c) => (
          <div
            key={c.id}
            className={`grid grid-cols-[minmax(0,1.4fr)_6.5rem_5rem_5.5rem_minmax(0,0.7fr)_12rem] items-center gap-2 border-t border-border/30 px-3 py-2 transition hover:bg-elevated/25 ${
              c.isActive ? "" : "opacity-70"
            }`}
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-black text-text">{c.titleFa}</div>
              <div className="truncate text-[10px] font-bold text-secondary" dir="ltr">
                {c.slug}
                {c.titleEn ? ` · ${c.titleEn}` : ""}
              </div>
            </div>
            <div>
              <AdminBadge tone={c.scope === "IRAN_ONLY" ? "warn" : "info"}>{c.scope}</AdminBadge>
            </div>
            <div>
              <AdminBadge tone={c.isActive ? "ok" : "muted"}>
                {c.isActive ? "فعال" : "غیرفعال"}
              </AdminBadge>
            </div>
            <div className="text-[11px] font-black tabular-nums text-text">
              {faNum(c.questionLinks)}
            </div>
            <div className="truncate text-[10px] font-bold text-secondary" dir="ltr">
              {c.allowedLocales.join(",")}
            </div>
            <div className="flex flex-wrap justify-end gap-1.5">
              <AdminButton
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setEditing(c);
                  setShowCreate(false);
                  setOkMsg("");
                }}
                className="px-2.5 py-1 text-[11px]"
              >
                ویرایش
              </AdminButton>
              <AdminButton
                variant={c.isActive ? "soft" : "ghost"}
                disabled={busy && busyId === c.id}
                onClick={() =>
                  void patch(
                    c.id,
                    { isActive: !c.isActive },
                    c.isActive ? "غیرفعال شد" : "فعال شد",
                  )
                }
                className="px-2.5 py-1 text-[11px]"
              >
                {c.isActive ? "غیرفعال" : "فعال"}
              </AdminButton>
              <AdminButton
                variant="ghost"
                disabled={busy}
                onClick={() => void backup(c.slug)}
                className="px-2.5 py-1 text-[11px]"
                title="بک‌آپ دسته و سؤالاتش"
              >
                بک‌آپ
              </AdminButton>
            </div>
          </div>
        ))}
        {!loading && pageRows.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm font-bold text-secondary">
            دسته‌ای پیدا نشد
          </div>
        ) : null}
      </div>

      {/* Mobile */}
      <div className="md:hidden">
        <AdminList>
          {pageRows.map((c, idx) => (
            <AdminListItem
              key={c.id}
              first={idx === 0}
              className={c.isActive ? "" : "opacity-70"}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-black text-text">{c.titleFa}</span>
                  <AdminBadge tone={c.scope === "IRAN_ONLY" ? "warn" : "info"}>
                    {c.scope}
                  </AdminBadge>
                  <AdminBadge tone={c.isActive ? "ok" : "muted"}>
                    {c.isActive ? "فعال" : "غیرفعال"}
                  </AdminBadge>
                </div>
                <div className="text-[11px] font-bold text-secondary">
                  <span dir="ltr">{c.slug}</span> · {faNum(c.questionLinks)} سؤال ·{" "}
                  <span dir="ltr">{c.allowedLocales.join(",")}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <AdminButton
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      setEditing(c);
                      setShowCreate(false);
                    }}
                    className="px-2.5 py-1 text-[11px]"
                  >
                    ویرایش
                  </AdminButton>
                  <AdminButton
                    variant={c.isActive ? "soft" : "ghost"}
                    disabled={busy && busyId === c.id}
                    onClick={() =>
                      void patch(
                        c.id,
                        { isActive: !c.isActive },
                        c.isActive ? "غیرفعال شد" : "فعال شد",
                      )
                    }
                    className="px-2.5 py-1 text-[11px]"
                  >
                    {c.isActive ? "غیرفعال" : "فعال"}
                  </AdminButton>
                  <AdminButton
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void backup(c.slug)}
                    className="px-2.5 py-1 text-[11px]"
                  >
                    بک‌آپ
                  </AdminButton>
                </div>
              </div>
            </AdminListItem>
          ))}
          {!loading && pageRows.length === 0 ? (
            <AdminEmpty>دسته‌ای پیدا نشد</AdminEmpty>
          ) : null}
        </AdminList>
      </div>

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
