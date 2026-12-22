"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminInput,
  AdminLabel,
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

type RowMenuItem = {
  key: string;
  label: string;
  disabled?: boolean;
  tone?: "default" | "primary";
  onSelect: () => void;
};

function RowActionsMenu({
  open,
  disabled,
  label,
  items,
  onOpenChange,
}: {
  open: boolean;
  disabled?: boolean;
  label: string;
  items: RowMenuItem[];
  onOpenChange: (open: boolean) => void;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const focusedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const place = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuW = 168;
    const menuH = menuRef.current?.offsetHeight || 120;
    const gap = 6;
    const pad = 8;
    let left = rect.right - menuW;
    if (left < pad) left = pad;
    if (left + menuW > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - menuW - pad);
    }
    const below = rect.bottom + gap;
    const top =
      below + menuH > window.innerHeight - pad && rect.top - gap - menuH > pad
        ? rect.top - gap - menuH
        : below;
    setPos((prev) =>
      prev && prev.top === top && prev.left === left ? prev : { top, left },
    );
  }, []);

  useEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    place();
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      onOpenChangeRef.current(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onOpenChangeRef.current(false);
      btnRef.current?.focus();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) {
      focusedRef.current = false;
      return;
    }
    if (!pos) return;
    place();
    if (focusedRef.current) return;
    focusedRef.current = true;
    menuRef.current
      ?.querySelector<HTMLButtonElement>("[role='menuitem']:not(:disabled)")
      ?.focus();
  }, [open, pos, place]);

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const nodes = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        "[role='menuitem']:not(:disabled)",
      ) ?? [],
    );
    if (!nodes.length) return;
    const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      nodes[(index + 1) % nodes.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      nodes[(index - 1 + nodes.length) % nodes.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      nodes[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      nodes[nodes.length - 1]?.focus();
    }
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => onOpenChange(!open)}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border text-base font-black leading-none transition disabled:opacity-50 ${
          open
            ? "border-primary/50 bg-primary/15 text-primary"
            : "border-border/50 text-secondary hover:border-primary/40 hover:text-primary"
        }`}
      >
        <span aria-hidden>⋮</span>
      </button>
      {mounted && open && pos
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={label}
              onKeyDown={onMenuKey}
              style={{ top: pos.top, left: pos.left }}
              className="fixed z-[80] w-[10.5rem] overflow-hidden rounded-xl border border-border/60 bg-[#152032] py-1 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
            >
              {items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    onOpenChange(false);
                    item.onSelect();
                  }}
                  className={`flex w-full px-3 py-2 text-right text-[12px] font-black transition disabled:opacity-50 ${
                    item.tone === "primary"
                      ? "text-primary hover:bg-primary/10"
                      : "text-text hover:bg-white/5"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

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
  const [menuId, setMenuId] = useState<string | null>(null);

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

  useEffect(() => {
    setMenuId(null);
  }, [page, pageSize, debouncedQ, statusFilter, scopeFilter, sort, dir]);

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

      <div className="space-y-2 rounded-2xl border border-border/50 bg-[#121c2a] p-2.5">
        <AdminInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو در عنوان یا slug"
          aria-label="جستجو"
        />
        <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3">
          <AdminSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "" | "active" | "inactive")}
            aria-label="وضعیت"
          >
            <option value="">وضعیت: همه</option>
            <option value="active">فعال</option>
            <option value="inactive">خاموش</option>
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
          <AdminSelect
            value={`${sort}:${dir}`}
            onChange={(e) => {
              const [s, d] = e.target.value.split(":") as [SortKey, "asc" | "desc"];
              setSort(s);
              setDir(d);
            }}
            aria-label="مرتب‌سازی"
            className="col-span-2 md:col-span-1"
          >
            <option value="sortOrder:asc">ترتیب ↑</option>
            <option value="sortOrder:desc">ترتیب ↓</option>
            <option value="titleFa:asc">عنوان ↑</option>
            <option value="titleFa:desc">عنوان ↓</option>
            <option value="questionLinks:desc">بیشترین سؤال</option>
            <option value="questionLinks:asc">کمترین سؤال</option>
            <option value="slug:asc">slug ↑</option>
            <option value="scope:asc">scope</option>
            <option value="isActive:desc">وضعیت</option>
          </AdminSelect>
        </div>
        {activeFilters > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {debouncedQ.trim() ? (
              <button
                type="button"
                onClick={() => setQ("")}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/10 px-2 py-0.5 text-[10px] font-black text-primary"
              >
                جستجو: {debouncedQ.trim()}
                <span aria-hidden>×</span>
              </button>
            ) : null}
            {statusFilter ? (
              <button
                type="button"
                onClick={() => setStatusFilter("")}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/10 px-2 py-0.5 text-[10px] font-black text-primary"
              >
                {statusFilter === "active" ? "فعال" : "خاموش"}
                <span aria-hidden>×</span>
              </button>
            ) : null}
            {scopeFilter ? (
              <button
                type="button"
                onClick={() => setScopeFilter("")}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/10 px-2 py-0.5 text-[10px] font-black text-primary"
              >
                {scopeFilter}
                <span aria-hidden>×</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg px-2 py-0.5 text-[10px] font-black text-secondary hover:text-primary"
            >
              پاک کردن فیلترها
            </button>
          </div>
        ) : null}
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
        <div className="overflow-hidden rounded-2xl border border-border/50 bg-[#121c2a]">
          <div className="hidden items-center gap-3 border-b border-border/40 bg-[#152032] px-3 py-2 text-[10px] font-black text-secondary md:flex">
            <div className="min-w-0 flex-1">دسته</div>
            <div className="w-[5.4rem] text-center">سؤال</div>
            <div className="w-12 text-center">عملیات</div>
          </div>
          <ul>
            {pageRows.map((c, idx) => (
              <AdminListItem
                key={c.id}
                first={idx === 0}
                className={`items-center gap-3 ${c.isActive ? "" : "opacity-70"}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-black text-text">{c.titleFa}</span>
                    <AdminBadge tone={c.scope === "IRAN_ONLY" ? "warn" : "info"}>
                      {c.scope}
                    </AdminBadge>
                    <AdminBadge tone={c.isActive ? "ok" : "muted"}>
                      {c.isActive ? "فعال" : "خاموش"}
                    </AdminBadge>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-bold text-secondary" dir="ltr">
                    {c.slug}
                    {c.titleEn ? ` · ${c.titleEn}` : ""}
                    <span className="mx-1 opacity-40">·</span>
                    {c.allowedLocales.join(",")}
                  </p>
                </div>
                <Link
                  href={`/admin/questions?category=${encodeURIComponent(c.slug)}`}
                  title={`سؤال‌های ${c.titleFa}`}
                  className={`flex w-[5.4rem] shrink-0 flex-col items-center rounded-xl px-2 py-1.5 transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    c.questionLinks === 0 ? "bg-danger/10" : "bg-[#0f1824]"
                  }`}
                >
                  <span
                    className={`text-[22px] font-black tabular-nums leading-none ${
                      c.questionLinks === 0 ? "text-danger" : "text-text"
                    }`}
                  >
                    {faNum(c.questionLinks)}
                  </span>
                  <span className="mt-0.5 text-[10px] font-black text-secondary">سؤال</span>
                </Link>
                <div className="flex w-12 shrink-0 justify-center">
                  <RowActionsMenu
                    open={menuId === c.id}
                    disabled={busy}
                    label={`عملیات ${c.titleFa}`}
                    onOpenChange={(next) => setMenuId(next ? c.id : null)}
                    items={[
                      {
                        key: "edit",
                        label: "ویرایش",
                        onSelect: () => {
                          setEditing(c);
                          setShowCreate(false);
                          setOkMsg("");
                        },
                      },
                      {
                        key: "toggle",
                        label: c.isActive ? "خاموش" : "روشن",
                        tone: c.isActive ? "primary" : "default",
                        disabled: busy && busyId === c.id,
                        onSelect: () =>
                          void patch(
                            c.id,
                            { isActive: !c.isActive },
                            c.isActive ? "خاموش شد" : "روشن شد",
                          ),
                      },
                      {
                        key: "backup",
                        label: "بک‌آپ",
                        onSelect: () => void backup(c.slug),
                      },
                    ]}
                  />
                </div>
              </AdminListItem>
            ))}
            {!loading && pageRows.length === 0 ? (
              <AdminEmpty>دسته‌ای پیدا نشد</AdminEmpty>
            ) : null}
          </ul>
        </div>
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
