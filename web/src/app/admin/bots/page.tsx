"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

type BotRow = {
  id: string;
  slug: string;
  displayName: string;
  avatarKey: string;
  avatarUrl: string | null;
  tier: string;
  accuracyPct: number | null;
  weight: number;
  isActive: boolean;
  notes: string | null;
  matchCount: number;
  createdAt: string;
  updatedAt: string;
};

const TIERS = [
  { value: "", label: "همه تیِرها" },
  { value: "EASY", label: "EASY" },
  { value: "FAIR", label: "FAIR" },
  { value: "HARD", label: "HARD" },
];

const PAGE_SIZES = [10, 20, 50];

const emptyForm = {
  displayName: "",
  slug: "",
  avatarKey: "⚽",
  avatarUrl: "",
  tier: "FAIR",
  accuracyPct: "",
  weight: "100",
  notes: "",
  isActive: true,
};

export default function AdminBotsPage() {
  const [rows, setRows] = useState<BotRow[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [tier, setTier] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [edit, setEdit] = useState<BotRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [showCreate, setShowCreate] = useState(false);

  const filterKey = `${debouncedQ}|${tier}|${activeFilter}|${pageSize}`;
  const prevFilterKey = useRef(filterKey);
  const pageForFetch = prevFilterKey.current !== filterKey ? 1 : page;

  useEffect(() => {
    if (prevFilterKey.current !== filterKey) {
      prevFilterKey.current = filterKey;
      if (page !== 1) setPage(1);
    }
  }, [filterKey, page]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const params = new URLSearchParams({
      take: String(pageSize),
      skip: String((pageForFetch - 1) * pageSize),
    });
    if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
    if (tier) params.set("tier", tier);
    if (activeFilter) params.set("active", activeFilter);
    const res = await fetch(`/api/admin/bots?${params}`, { signal });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      total?: number;
      bots?: BotRow[];
    };
    if (!res.ok || !data.ok) throw new Error(data.error || "بارگذاری ناموفق");
    setRows(data.bots ?? []);
    setTotal(data.total ?? 0);
  }, [debouncedQ, tier, activeFilter, pageSize, pageForFetch]);

  useEffect(() => {
    const ac = new AbortController();
    if (rows.length === 0) setLoading(true);
    void (async () => {
      try {
        await load(ac.signal);
        if (!ac.signal.aborted) setError("");
      } catch (e) {
        if (!ac.signal.aborted) {
          setError(e instanceof Error ? e.message : "اتصال برقرار نشد");
        }
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    })();
    return () => ac.abort();
  }, [load, rows.length]);

  function openEdit(b: BotRow) {
    setEdit(b);
    setShowCreate(false);
    setForm({
      displayName: b.displayName,
      slug: b.slug,
      avatarKey: b.avatarKey,
      avatarUrl: b.avatarUrl ?? "",
      tier: b.tier,
      accuracyPct: b.accuracyPct == null ? "" : String(b.accuracyPct),
      weight: String(b.weight),
      notes: b.notes ?? "",
      isActive: b.isActive,
    });
  }

  function openCreate() {
    setEdit(null);
    setShowCreate(true);
    setForm(emptyForm);
  }

  async function save() {
    setBusy(true);
    setOkMsg("");
    setError("");
    try {
      const payload = {
        displayName: form.displayName,
        slug: form.slug || undefined,
        avatarKey: form.avatarKey,
        avatarUrl: form.avatarUrl || null,
        tier: form.tier,
        accuracyPct: form.accuracyPct === "" ? null : Number(form.accuracyPct),
        weight: Number(form.weight),
        notes: form.notes || null,
        isActive: form.isActive,
      };
      const res = await fetch("/api/admin/bots", {
        method: edit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(edit ? { id: edit.id, ...payload } : payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "ذخیره ناموفق");
      setOkMsg(edit ? "بات به‌روز شد" : "بات ساخته شد");
      setEdit(null);
      setShowCreate(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(b: BotRow) {
    setBusyId(b.id);
    setError("");
    try {
      const res = await fetch("/api/admin/bots", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: b.id, isActive: !b.isActive }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "ناموفق");
      setOkMsg(b.isActive ? "غیرفعال شد" : "فعال شد");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusyId(null);
    }
  }

  async function seedDefaults() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedDefaults: true }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; count?: number };
      if (!res.ok || !data.ok) throw new Error(data.error || "seed ناموفق");
      setOkMsg(`seed انجام شد · ${faNum(data.count ?? 0)} بات`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function remove(b: BotRow) {
    if (!confirm(`حذف/غیرفعال «${b.displayName}»؟`)) return;
    setBusyId(b.id);
    try {
      const res = await fetch("/api/admin/bots", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: b.id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        softDeleted?: boolean;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "حذف ناموفق");
      setOkMsg(data.message || "حذف شد");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusyId(null);
    }
  }

  const editing = showCreate || edit;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="بات‌ها"
        subtitle="شخصیت‌های حریف مجازی — جدا از کاربران"
      />
      <AdminGuide
        summary="بات‌ها User نیستند. تیِر و دقت را اینجا تعریف کن؛ انتخاب خودکار موقع fill-bot."
        steps={[
          "برای هر تیِر (EASY/FAIR/HARD) حداقل یک بات فعال نگه دار.",
          "دقت خالی = استفاده از تنظیمات سراسری GameConfig.",
          "وزن بالاتر = شانس انتخاب بیشتر داخل همان تیِر.",
          "اگر سابقه بازی دارد، حذف = فقط غیرفعال‌سازی.",
        ]}
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[10rem] flex-1">
          <AdminLabel>جستجو</AdminLabel>
          <AdminInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام یا slug" />
        </div>
        <div className="w-36">
          <AdminLabel>تیِر</AdminLabel>
          <AdminSelect value={tier} onChange={(e) => setTier(e.target.value)}>
            {TIERS.map((t) => (
              <option key={t.value || "all"} value={t.value}>
                {t.label}
              </option>
            ))}
          </AdminSelect>
        </div>
        <div className="w-36">
          <AdminLabel>وضعیت</AdminLabel>
          <AdminSelect value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}>
            <option value="">همه</option>
            <option value="true">فعال</option>
            <option value="false">غیرفعال</option>
          </AdminSelect>
        </div>
        <AdminButton type="button" onClick={() => openCreate()}>
          بات جدید
        </AdminButton>
        <AdminButton type="button" variant="ghost" disabled={busy} onClick={() => void seedDefaults()}>
          seed پیش‌فرض
        </AdminButton>
      </div>

      {editing ? (
        <AdminPanel className="space-y-3 !p-3">
          <h2 className="text-sm font-black text-text">
            {edit ? `ویرایش · ${edit.displayName}` : "بات جدید"}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <AdminLabel>نام نمایشی</AdminLabel>
              <AdminInput
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              />
            </div>
            <div>
              <AdminLabel>slug</AdminLabel>
              <AdminInput
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="auto از نام"
                disabled={Boolean(edit)}
              />
            </div>
            <div>
              <AdminLabel>آواتار (emoji/کلید)</AdminLabel>
              <AdminInput
                value={form.avatarKey}
                onChange={(e) => setForm({ ...form, avatarKey: e.target.value })}
              />
            </div>
            <div>
              <AdminLabel>URL آواتار (اختیاری)</AdminLabel>
              <AdminInput
                value={form.avatarUrl}
                onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })}
              />
            </div>
            <div>
              <AdminLabel>تیِر</AdminLabel>
              <AdminSelect
                value={form.tier}
                onChange={(e) => setForm({ ...form, tier: e.target.value })}
              >
                <option value="EASY">EASY</option>
                <option value="FAIR">FAIR</option>
                <option value="HARD">HARD</option>
              </AdminSelect>
            </div>
            <div>
              <AdminLabel>دقت٪ (خالی = پیش‌فرض config)</AdminLabel>
              <AdminInput
                value={form.accuracyPct}
                onChange={(e) => setForm({ ...form, accuracyPct: e.target.value })}
                placeholder="۲۰–۹۵"
              />
            </div>
            <div>
              <AdminLabel>وزن انتخاب</AdminLabel>
              <AdminInput
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
              />
            </div>
            <div>
              <AdminLabel>یادداشت</AdminLabel>
              <AdminInput
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-bold text-text">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            فعال
          </label>
          <div className="flex gap-2">
            <AdminButton type="button" disabled={busy} onClick={() => void save()}>
              ذخیره
            </AdminButton>
            <AdminButton
              type="button"
              variant="ghost"
              onClick={() => {
                setEdit(null);
                setShowCreate(false);
              }}
            >
              انصراف
            </AdminButton>
          </div>
        </AdminPanel>
      ) : null}

      {loading && rows.length === 0 ? (
        <AdminSkeleton rows={4} />
      ) : (
        <AdminList>
          {rows.map((b) => (
            <AdminListItem key={b.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg" aria-hidden>
                      {b.avatarKey}
                    </span>
                    <span className="text-sm font-black text-text">{b.displayName}</span>
                    <AdminBadge tone={b.isActive ? "ok" : "muted"}>
                      {b.isActive ? "فعال" : "خاموش"}
                    </AdminBadge>
                    <AdminBadge>{b.tier}</AdminBadge>
                  </div>
                  <div className="mt-1 text-[11px] font-bold text-secondary">
                    {b.slug} · وزن {faNum(b.weight)} · دقت{" "}
                    {b.accuracyPct == null ? "config" : `${faNum(b.accuracyPct)}٪`} · بازی{" "}
                    {faNum(b.matchCount)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <AdminButton type="button" variant="ghost" onClick={() => openEdit(b)}>
                    ویرایش
                  </AdminButton>
                  <AdminButton
                    type="button"
                    variant="ghost"
                    disabled={busyId === b.id}
                    onClick={() => void toggleActive(b)}
                  >
                    {b.isActive ? "غیرفعال" : "فعال"}
                  </AdminButton>
                  <AdminButton
                    type="button"
                    variant="ghost"
                    disabled={busyId === b.id}
                    onClick={() => void remove(b)}
                  >
                    حذف
                  </AdminButton>
                </div>
              </div>
            </AdminListItem>
          ))}
          {!loading && rows.length === 0 ? (
            <AdminEmpty>باتی نیست — seed پیش‌فرض یا بات جدید</AdminEmpty>
          ) : null}
        </AdminList>
      )}

      <AdminPagination
        page={page}
        pageSize={pageSize}
        total={total}
        pageSizeOptions={PAGE_SIZES}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
