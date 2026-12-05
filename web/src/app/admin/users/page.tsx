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
  AdminStatChip,
  AdminSuccess,
  faNum,
  useDebouncedValue,
} from "@/components/admin/adminUi";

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

export default function AdminUsersPage() {
  const [rows, setRows] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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
    if (rows.length === 0) setLoading(true);
    const params = new URLSearchParams({
      take: String(pageSize),
      skip: String((pageForFetch - 1) * pageSize),
    });
    if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
    if (activeFilter) params.set("active", activeFilter);

    void (async () => {
      try {
        const res = await fetch(`/api/admin/users?${params}`, { signal: ac.signal });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          total?: number;
          users?: UserRow[];
        };
        if (ac.signal.aborted) return;
        if (!res.ok || !data.ok) {
          setError(data.error || "بارگذاری کاربران ناموفق");
          return;
        }
        setError("");
        setRows(data.users ?? []);
        setTotal(data.total ?? 0);
      } catch {
        if (!ac.signal.aborted) setError("اتصال برقرار نشد");
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    })();

    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, activeFilter, pageForFetch, pageSize]);

  const load = useCallback(async () => {
    const params = new URLSearchParams({
      take: String(pageSize),
      skip: String((page - 1) * pageSize),
    });
    if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
    if (activeFilter) params.set("active", activeFilter);
    const res = await fetch(`/api/admin/users?${params}`);
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      total?: number;
      users?: UserRow[];
    };
    if (!res.ok || !data.ok) {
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
      setError("");
      setOkMsg(next ? "کاربر فعال شد" : "کاربر غیرفعال شد · نشست‌ها باطل شد");
      setRows((prev) => prev.map((row) => (row.id === u.id ? { ...row, isActive: next } : row)));
      setEdit((e) => (e?.id === u.id ? { ...e, isActive: next } : e));
      await load();
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="کاربران"
        subtitle={`${faNum(total)} بازیکن · ویرایش پروفایل، موجودی و وضعیت`}
      />

      <AdminGuide
        summary="پروفایل، موجودی و وضعیت حساب بازیکنان را مدیریت کن. غیرفعال‌سازی ورود را قطع می‌کند."
        steps={[
          "با شماره یا نام جستجو کن؛ فیلتر فعال/غیرفعال لیست را محدود می‌کند.",
          "«ویرایش» برای تغییر نام، username، لول، XP، سکه، پول، Elo و رکورد است — بعد ذخیره بزن.",
          "دکمه فعال/غیرفعال فوری اعمال می‌شود؛ کاربر غیرفعال نمی‌تواند وارد شود و نشست‌هایش باطل می‌شود.",
          "نمی‌توانی حساب ادمین خودت را غیرفعال کنی.",
        ]}
      />

      <div className="flex flex-wrap gap-2">
        <AdminInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو شماره / نام…"
          className="min-w-[12rem] flex-1"
        />
        <AdminSelect
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
          className="w-auto min-w-[9rem]"
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="true">فعال</option>
          <option value="false">غیرفعال</option>
        </AdminSelect>
      </div>

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {edit ? (
        <AdminPanel accent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black">
              ویرایش {edit.displayName}
              <span className="mr-2 text-xs font-bold text-secondary" dir="ltr">
                {edit.phone}
              </span>
            </h2>
            <div className="flex items-center gap-2">
              <AdminBadge tone={edit.isActive ? "ok" : "danger"}>
                {edit.isActive ? "فعال" : "غیرفعال"}
              </AdminBadge>
              <AdminButton
                variant={edit.isActive ? "soft" : "danger"}
                disabled={busy}
                onClick={() => void toggleActive(edit)}
                className="text-xs"
              >
                {edit.isActive ? "غیرفعال کردن" : "فعال کردن"}
              </AdminButton>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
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

      {loading && rows.length === 0 ? <AdminSkeleton rows={5} /> : null}

      {/* Desktop */}
      <div className="hidden overflow-hidden rounded-2xl border border-border/50 bg-[#121c2a] md:block">
        <div className="grid grid-cols-[minmax(0,1.3fr)_5rem_minmax(0,1.4fr)_9rem] gap-2 border-b border-border/40 bg-[#152032] px-3 py-2 text-[10px] font-black text-secondary">
          <div>بازیکن</div>
          <div>وضعیت</div>
          <div>آمار</div>
          <div className="text-left">عملیات</div>
        </div>
        {rows.map((u) => (
          <div
            key={u.id}
            className={`grid grid-cols-[minmax(0,1.3fr)_5rem_minmax(0,1.4fr)_9rem] items-center gap-2 border-t border-border/30 px-3 py-2.5 transition hover:bg-elevated/25 ${
              u.isActive ? "" : "opacity-70"
            }`}
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-black text-text">{u.displayName}</div>
              <div className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] font-bold text-secondary">
                <span dir="ltr">{u.phone}</span>
                {u.username ? (
                  <span dir="ltr">@{u.username}</span>
                ) : null}
              </div>
            </div>
            <div>
              <AdminBadge tone={u.isActive ? "ok" : "danger"}>
                {u.isActive ? "فعال" : "غیرفعال"}
              </AdminBadge>
            </div>
            <div className="flex flex-wrap gap-1">
              <AdminStatChip label="L" value={faNum(u.level)} tone="text-text" />
              <AdminStatChip label="Elo" value={faNum(u.ratingClassic)} tone="text-rating" />
              <AdminStatChip label="سکه" value={faNum(u.coin)} tone="text-coin" />
              <AdminStatChip label="پول" value={faNum(u.money)} tone="text-money" />
            </div>
            <div className="flex justify-end gap-1.5">
              <AdminButton
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setEdit(u);
                  setOkMsg("");
                }}
                className="px-2.5 py-1 text-[11px]"
              >
                ویرایش
              </AdminButton>
              <AdminButton
                variant={u.isActive ? "soft" : "ghost"}
                disabled={busy && busyId === u.id}
                onClick={() => void toggleActive(u)}
                className="px-2.5 py-1 text-[11px]"
              >
                {u.isActive ? "غیرفعال" : "فعال"}
              </AdminButton>
            </div>
          </div>
        ))}
        {!loading && rows.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm font-bold text-secondary">کاربری نیست</div>
        ) : null}
      </div>

      {/* Mobile */}
      <div className="md:hidden">
        <AdminList>
          {rows.map((u, idx) => (
            <AdminListItem
              key={u.id}
              first={idx === 0}
              className={`items-start ${u.isActive ? "" : "opacity-70"}`}
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-text">{u.displayName}</span>
                  <AdminBadge tone={u.isActive ? "ok" : "danger"}>
                    {u.isActive ? "فعال" : "غیرفعال"}
                  </AdminBadge>
                </div>
                <div className="text-[11px] font-bold tabular-nums text-secondary" dir="ltr">
                  {u.phone}
                  {u.username ? ` · @${u.username}` : ""}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <AdminStatChip label="L" value={faNum(u.level)} tone="text-text" />
                  <AdminStatChip label="Elo" value={faNum(u.ratingClassic)} tone="text-rating" />
                  <AdminStatChip label="XP" value={faNum(u.xp)} tone="text-xp" />
                  <AdminStatChip label="سکه" value={faNum(u.coin)} tone="text-coin" />
                  <AdminStatChip label="پول" value={faNum(u.money)} tone="text-money" />
                </div>
                <div className="flex gap-2">
                  <AdminButton
                    variant="ghost"
                    onClick={() => setEdit(u)}
                    className="px-3 py-1.5 text-xs"
                  >
                    ویرایش
                  </AdminButton>
                  <AdminButton
                    variant={u.isActive ? "soft" : "ghost"}
                    disabled={busy && busyId === u.id}
                    onClick={() => void toggleActive(u)}
                    className="px-3 py-1.5 text-xs"
                  >
                    {u.isActive ? "غیرفعال" : "فعال"}
                  </AdminButton>
                </div>
              </div>
            </AdminListItem>
          ))}
          {!loading && rows.length === 0 ? <AdminEmpty>کاربری نیست</AdminEmpty> : null}
        </AdminList>
      </div>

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
