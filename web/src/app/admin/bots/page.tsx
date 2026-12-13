"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

const TIER_FA: Record<string, string> = {
  EASY: "آسان",
  FAIR: "عادل",
  HARD: "سخت",
};

const PAGE_SIZES = [10, 20, 50];

type BotsRes = { ok?: boolean; error?: string; total?: number; bots?: BotRow[] };

function botsUrl(opts: {
  take: number;
  skip: number;
  q: string;
  tier: string;
  active: string;
}) {
  const params = new URLSearchParams({
    take: String(opts.take),
    skip: String(opts.skip),
  });
  if (opts.q.trim()) params.set("q", opts.q.trim());
  if (opts.tier) params.set("tier", opts.tier);
  if (opts.active) params.set("active", opts.active);
  return `/api/admin/bots?${params}`;
}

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
  const bootUrl = botsUrl({ take: 20, skip: 0, q: "", tier: "", active: "" });
  const boot = peekAdminCache<BotsRes>(bootUrl);
  const [rows, setRows] = useState<BotRow[]>(boot?.bots ?? []);
  const [total, setTotal] = useState(boot?.total ?? 0);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [tier, setTier] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(!boot?.bots?.length);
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

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const url = botsUrl({
        take: pageSize,
        skip: (pageForFetch - 1) * pageSize,
        q: debouncedQ,
        tier,
        active: activeFilter,
      });
      const cached = peekAdminCache<BotsRes>(url);
      if (cached?.bots) {
        setRows(cached.bots);
        setTotal(cached.total ?? 0);
      }
      const data = await adminGet<BotsRes>(url, {
        signal,
        bust: Boolean(cached),
      });
      if (!data.ok) throw new Error(data.error || "بارگذاری ناموفق");
      setRows(data.bots ?? []);
      setTotal(data.total ?? 0);
    },
    [debouncedQ, tier, activeFilter, pageSize, pageForFetch],
  );

  useEffect(() => {
    const ac = new AbortController();
    const url = botsUrl({
      take: pageSize,
      skip: (pageForFetch - 1) * pageSize,
      q: debouncedQ,
      tier,
      active: activeFilter,
    });
    if (!peekAdminCache<BotsRes>(url)?.bots?.length && rows.length === 0) {
      setLoading(true);
    }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  function openEdit(b: BotRow) {
    setEdit(b);
    setShowCreate(false);
    setOkMsg("");
    setError("");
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
    setOkMsg("");
    setError("");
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
      setOkMsg(edit ? "به‌روز شد" : "ساخته شد");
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
      setOkMsg(b.isActive ? "خاموش شد" : "روشن شد");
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
      setOkMsg(`seed · ${faNum(data.count ?? 0)} بات`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function remove(b: BotRow) {
    if (!confirm(`حذف «${b.displayName}»؟`)) return;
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
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="بات‌ها"
        subtitle="حریف مجازی · جدا از کاربران"
        action={
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
              {faNum(total)} بات
            </span>
            <AdminButton
              type="button"
              variant="ghost"
              disabled={busy}
              className="px-2.5! py-1! text-[11px]"
              onClick={() => void seedDefaults()}
            >
              seed
            </AdminButton>
            <AdminButton type="button" className="px-2.5! py-1! text-[11px]" onClick={() => openCreate()}>
              جدید
            </AdminButton>
          </div>
        }
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      <div className="grid gap-2 sm:grid-cols-3">
        <AdminInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو: نام · slug"
          aria-label="جستجو"
        />
        <AdminSelect value={tier} onChange={(e) => setTier(e.target.value)} aria-label="تیِر">
          <option value="">تیِر: همه</option>
          <option value="EASY">آسان</option>
          <option value="FAIR">عادل</option>
          <option value="HARD">سخت</option>
        </AdminSelect>
        <AdminSelect
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
          aria-label="وضعیت"
        >
          <option value="">وضعیت: همه</option>
          <option value="true">فعال</option>
          <option value="false">غیرفعال</option>
        </AdminSelect>
      </div>

      {editing ? (
        <AdminPanel accent className="space-y-3 p-3!">
          <h2 className="text-sm font-black text-text">
            {edit ? `ویرایش · ${edit.displayName}` : "بات جدید"}
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <AdminLabel label="نام">
              <AdminInput
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              />
            </AdminLabel>
            <AdminLabel label="slug">
              <AdminInput
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="auto"
                disabled={Boolean(edit)}
                dir="ltr"
              />
            </AdminLabel>
            <AdminLabel label="آواتار">
              <AdminInput
                value={form.avatarKey}
                onChange={(e) => setForm({ ...form, avatarKey: e.target.value })}
              />
            </AdminLabel>
            <AdminLabel label="URL آواتار">
              <AdminInput
                value={form.avatarUrl}
                onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })}
                dir="ltr"
                placeholder="اختیاری"
              />
            </AdminLabel>
            <AdminLabel label="تیِر">
              <AdminSelect
                value={form.tier}
                onChange={(e) => setForm({ ...form, tier: e.target.value })}
              >
                <option value="EASY">آسان</option>
                <option value="FAIR">عادل</option>
                <option value="HARD">سخت</option>
              </AdminSelect>
            </AdminLabel>
            <AdminLabel label="دقت٪">
              <AdminInput
                value={form.accuracyPct}
                onChange={(e) => setForm({ ...form, accuracyPct: e.target.value })}
                placeholder="خالی = config"
              />
            </AdminLabel>
            <AdminLabel label="وزن">
              <AdminInput
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
              />
            </AdminLabel>
            <AdminLabel label="یادداشت" className="sm:col-span-2">
              <AdminInput
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </AdminLabel>
          </div>
          <label className="flex items-center gap-2 text-[11px] font-bold text-text">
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
          {rows.map((b, idx) => (
            <AdminListItem
              key={b.id}
              first={idx === 0}
              className={`items-center ${b.isActive ? "" : "opacity-60"}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-base" aria-hidden>
                    {b.avatarKey}
                  </span>
                  <span className="truncate text-sm font-black text-text">{b.displayName}</span>
                  <AdminBadge tone={b.isActive ? "ok" : "muted"}>
                    {b.isActive ? "فعال" : "خاموش"}
                  </AdminBadge>
                  <AdminBadge tone="info">{TIER_FA[b.tier] ?? b.tier}</AdminBadge>
                </div>
                <p className="mt-0.5 text-[10px] font-bold text-secondary" dir="ltr">
                  {b.slug}
                  <span className="mx-1 opacity-40">·</span>
                  w{faNum(b.weight)}
                  <span className="mx-1 opacity-40">·</span>
                  {b.accuracyPct == null ? "config" : `${faNum(b.accuracyPct)}%`}
                  <span className="mx-1 opacity-40">·</span>
                  {faNum(b.matchCount)} بازی
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="rounded-lg border border-border/50 px-2 py-1 text-[10px] font-black text-secondary transition hover:border-primary/40 hover:text-primary"
                >
                  ویرایش
                </button>
                <button
                  type="button"
                  disabled={busyId === b.id}
                  onClick={() => void toggleActive(b)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-black transition disabled:opacity-50 ${
                    b.isActive
                      ? "bg-primary/15 text-primary hover:bg-primary/25"
                      : "bg-elevated text-secondary hover:text-text"
                  }`}
                >
                  {b.isActive ? "خاموش" : "روشن"}
                </button>
                <button
                  type="button"
                  disabled={busyId === b.id}
                  onClick={() => void remove(b)}
                  className="rounded-lg border border-border/50 px-2 py-1 text-[10px] font-black text-secondary transition hover:border-danger/40 hover:text-danger disabled:opacity-50"
                >
                  حذف
                </button>
              </div>
            </AdminListItem>
          ))}
          {!loading && rows.length === 0 ? (
            <AdminEmpty>باتی نیست — seed یا جدید بزن</AdminEmpty>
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
