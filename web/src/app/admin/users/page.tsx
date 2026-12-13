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

type UserRow = {
  id: string;
  phone: string;
  displayName: string;
  username: string | null;
  level: number;
  xp: number;
  coin: number;
  fan: number;
  money: number;
  ratingClassic: number;
  soloBestScore: number;
  isActive: boolean;
  matchCount: number;
  sessionCount: number;
  createdAt: string;
};

const PAGE_SIZES = [10, 20, 50];

type UsersRes = {
  ok?: boolean;
  error?: string;
  total?: number;
  users?: UserRow[];
};

function usersUrl(opts: {
  take: number;
  skip: number;
  q: string;
  active: string;
}) {
  const params = new URLSearchParams({
    take: String(opts.take),
    skip: String(opts.skip),
  });
  if (opts.q.trim()) params.set("q", opts.q.trim());
  if (opts.active) params.set("active", opts.active);
  return `/api/admin/users?${params}`;
}

export default function AdminUsersPage() {
  const bootUrl = usersUrl({ take: 20, skip: 0, q: "", active: "" });
  const boot = peekAdminCache<UsersRes>(bootUrl);
  const [rows, setRows] = useState<UserRow[]>(boot?.users ?? []);
  const [total, setTotal] = useState(boot?.total ?? 0);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!boot?.users?.length);
  const [edit, setEdit] = useState<UserRow | null>(null);

  const filterKey = `${debouncedQ}|${activeFilter}|${pageSize}`;
  const prevFilterKey = useRef(filterKey);
  const pageForFetch = prevFilterKey.current !== filterKey ? 1 : page;

  useEffect(() => {
    if (prevFilterKey.current !== filterKey) {
      prevFilterKey.current = filterKey;
      if (page !== 1) setPage(1);
    }
  }, [filterKey, page]);

  useEffect(() => {
    const ac = new AbortController();
    const url = usersUrl({
      take: pageSize,
      skip: (pageForFetch - 1) * pageSize,
      q: debouncedQ,
      active: activeFilter,
    });
    const cached = peekAdminCache<UsersRes>(url);
    if (cached?.users) {
      setRows(cached.users);
      setTotal(cached.total ?? 0);
      setLoading(false);
    } else if (rows.length === 0) {
      setLoading(true);
    }

    void (async () => {
      try {
        const data = await adminGet<UsersRes>(url, {
          signal: ac.signal,
          bust: Boolean(cached),
        });
        if (ac.signal.aborted) return;
        if (!data.ok) {
          setError(data.error || "بارگذاری کاربران ناموفق");
          return;
        }
        setError("");
        setRows(data.users ?? []);
        setTotal(data.total ?? 0);
      } catch {
        if (!ac.signal.aborted && !cached) setError("اتصال برقرار نشد");
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    })();

    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, activeFilter, pageForFetch, pageSize]);

  const load = useCallback(async () => {
    const url = usersUrl({
      take: pageSize,
      skip: (page - 1) * pageSize,
      q: debouncedQ,
      active: activeFilter,
    });
    const data = await adminGet<UsersRes>(url, { bust: true });
    if (!data.ok) {
      setError(data.error || "بارگذاری کاربران ناموفق");
      return;
    }
    setRows(data.users ?? []);
    setTotal(data.total ?? 0);
  }, [debouncedQ, activeFilter, page, pageSize]);

  async function save() {
    if (!edit) return;
    setBusy(true);
    setOkMsg("");
    setError("");
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: edit.id,
          displayName: edit.displayName,
          username: edit.username,
          level: edit.level,
          xp: edit.xp,
          coin: edit.coin,
          fan: edit.fan,
          money: edit.money,
          ratingClassic: edit.ratingClassic,
          soloBestScore: edit.soloBestScore,
          isActive: edit.isActive,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      setOkMsg("ذخیره شد");
      setEdit(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(u: UserRow) {
    setBusy(true);
    setBusyId(u.id);
    setOkMsg("");
    setError("");
    try {
      const next = !u.isActive;
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, isActive: next }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "تغییر وضعیت ناموفق");
        return;
      }
      setOkMsg(next ? "فعال شد" : "غیرفعال شد");
      setRows((prev) => prev.map((row) => (row.id === u.id ? { ...row, isActive: next } : row)));
      setEdit((e) => (e?.id === u.id ? { ...e, isActive: next } : e));
      await load();
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="کاربران"
        subtitle="پروفایل · موجودی · وضعیت"
        action={
          <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
            {faNum(total)} بازیکن
          </span>
        }
      />

      <div className="grid gap-2 sm:grid-cols-[1fr_9rem]">
        <AdminInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو: شماره · نام"
          aria-label="جستجو"
        />
        <AdminSelect
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
          aria-label="وضعیت"
        >
          <option value="">همه</option>
          <option value="true">فعال</option>
          <option value="false">غیرفعال</option>
        </AdminSelect>
      </div>

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {edit ? (
        <AdminPanel accent className="space-y-3 !p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-black text-text">ویرایش</h2>
              <p className="text-[10px] font-bold text-secondary" dir="ltr">
                {edit.phone}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void toggleActive(edit)}
              className={`rounded-lg px-2.5 py-1 text-[10px] font-black transition disabled:opacity-50 ${
                edit.isActive
                  ? "bg-primary/15 text-primary hover:bg-primary/25"
                  : "bg-danger/15 text-danger hover:bg-danger/25"
              }`}
            >
              {edit.isActive ? "روشن" : "خاموش"}
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
            <AdminLabel label="نام">
              <AdminInput
                value={edit.displayName}
                onChange={(e) => setEdit({ ...edit, displayName: e.target.value })}
              />
            </AdminLabel>
            <AdminLabel label="username">
              <AdminInput
                value={edit.username ?? ""}
                onChange={(e) => setEdit({ ...edit, username: e.target.value || null })}
                dir="ltr"
                placeholder="اختیاری"
              />
            </AdminLabel>
            {(
              [
                ["level", "لول"],
                ["xp", "XP"],
                ["coin", "سکه"],
                ["fan", "فن"],
                ["money", "پول"],
                ["ratingClassic", "Elo"],
                ["soloBestScore", "رکورد سولو"],
              ] as const
            ).map(([key, label]) => (
              <AdminLabel key={key} label={label}>
                <AdminInput
                  type="number"
                  value={String(edit[key] ?? "")}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setEdit({
                      ...edit,
                      [key]: Number.isFinite(n) ? n : edit[key],
                    });
                  }}
                />
              </AdminLabel>
            ))}
          </div>
          <div className="flex gap-2">
            <AdminButton disabled={busy} onClick={() => void save()}>
              ذخیره
            </AdminButton>
            <AdminButton variant="ghost" onClick={() => setEdit(null)}>
              انصراف
            </AdminButton>
          </div>
        </AdminPanel>
      ) : null}

      {loading && rows.length === 0 ? (
        <AdminSkeleton rows={5} />
      ) : (
        <AdminList>
          {rows.map((u, idx) => (
            <AdminListItem
              key={u.id}
              first={idx === 0}
              className={`items-center ${u.isActive ? "" : "opacity-60"}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-black text-text">{u.displayName}</span>
                  <AdminBadge tone={u.isActive ? "ok" : "danger"}>
                    {u.isActive ? "فعال" : "غیرفعال"}
                  </AdminBadge>
                </div>
                <p className="mt-0.5 text-[10px] font-bold text-secondary" dir="ltr">
                  {u.phone}
                  {u.username ? ` · @${u.username}` : ""}
                </p>
                <p className="mt-1 text-[10px] font-bold tabular-nums text-secondary">
                  <span className="text-text">L{faNum(u.level)}</span>
                  <span className="mx-1 opacity-30">·</span>
                  <span className="text-rating">Elo {faNum(u.ratingClassic)}</span>
                  <span className="mx-1 opacity-30">·</span>
                  <span className="text-coin">{faNum(u.coin)} سکه</span>
                  <span className="mx-1 opacity-30">·</span>
                  <span className="text-money">{faNum(u.money)} پول</span>
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEdit(u);
                    setOkMsg("");
                    setError("");
                  }}
                  className="rounded-lg border border-border/50 px-2.5 py-1 text-[10px] font-black text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
                >
                  ویرایش
                </button>
                <button
                  type="button"
                  disabled={busy && busyId === u.id}
                  onClick={() => void toggleActive(u)}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-black transition disabled:opacity-50 ${
                    u.isActive
                      ? "bg-primary/15 text-primary hover:bg-primary/25"
                      : "bg-elevated text-secondary hover:text-text"
                  }`}
                >
                  {u.isActive ? "خاموش" : "روشن"}
                </button>
              </div>
            </AdminListItem>
          ))}
          {!loading && rows.length === 0 ? <AdminEmpty>کاربری نیست</AdminEmpty> : null}
        </AdminList>
      )}

      <AdminPagination
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={PAGE_SIZES}
      />
    </div>
  );
}
