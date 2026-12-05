"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { adminJson } from "@/lib/admin-client";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminInput,
  AdminLabel,
  AdminList,
  AdminListItem,
  AdminGuide,
  AdminPageHeader,
  AdminPagination,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminTextarea,
  faNum,
  useDebouncedValue,
} from "@/components/admin/adminUi";

type Cat = { id: string; slug: string; titleFa: string; scope: string };
type QRow = {
  id: string;
  key: string;
  prompt: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctKey: string;
  isPublished: boolean;
  locale: string;
  difficulty: string;
  createdAt?: string;
  updatedAt?: string;
  categories: Cat[];
};

type SortKey = "updatedAt" | "createdAt" | "key" | "difficulty" | "isPublished" | "prompt";
type Density = "compact" | "comfortable";

const PAGE_SIZES = [10, 20, 50];

const emptyForm = {
  key: "",
  prompt: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctKey: "A",
  difficulty: "MEDIUM",
  locale: "fa",
  isPublished: false,
  categorySlugs: [] as string[],
};

const DIFFICULTY_TONE: Record<string, "ok" | "warn" | "muted" | "info" | "danger"> = {
  EASY: "ok",
  MEDIUM: "info",
  HARD: "warn",
  EXPERT: "danger",
  LEGENDARY: "danger",
};

const DIFFICULTIES = ["EASY", "MEDIUM", "HARD", "EXPERT", "LEGENDARY"] as const;

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "updatedAt", label: "آخرین ویرایش" },
  { value: "createdAt", label: "تاریخ ایجاد" },
  { value: "key", label: "key" },
  { value: "prompt", label: "متن سؤال" },
  { value: "difficulty", label: "سختی" },
  { value: "isPublished", label: "وضعیت انتشار" },
];

function formatRelativeFa(iso?: string) {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "—";
  const diffSec = Math.round((Date.now() - t) / 1000);
  if (diffSec < 60) return "همین الان";
  if (diffSec < 3600) return `${faNum(Math.floor(diffSec / 60))} دقیقه پیش`;
  if (diffSec < 86400) return `${faNum(Math.floor(diffSec / 3600))} ساعت پیش`;
  if (diffSec < 86400 * 30) return `${faNum(Math.floor(diffSec / 86400))} روز پیش`;
  return new Date(iso).toLocaleDateString("fa-IR");
}

export default function AdminQuestionsPage() {
  return (
    <Suspense fallback={<AdminSkeleton rows={6} />}>
      <AdminQuestionsInner />
    </Suspense>
  );
}

function AdminQuestionsInner() {
  const searchParams = useSearchParams();
  const initialPublished = searchParams.get("published") ?? "";

  const [rows, setRows] = useState<QRow[]>([]);
  const [cats, setCats] = useState<Cat[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [published, setPublished] = useState(
    initialPublished === "true" || initialPublished === "false" ? initialPublished : "",
  );
  const [difficulty, setDifficulty] = useState("");
  const [category, setCategory] = useState("");
  const [locale, setLocale] = useState("");
  const [sort, setSort] = useState<SortKey>("updatedAt");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [density, setDensity] = useState<Density>("compact");
  const debouncedQ = useDebouncedValue(q, 300);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (published) n += 1;
    if (difficulty) n += 1;
    if (category) n += 1;
    if (locale) n += 1;
    if (debouncedQ.trim()) n += 1;
    return n;
  }, [published, difficulty, category, locale, debouncedQ]);

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const cd = await adminJson<{ categories?: Cat[] }>("/api/admin/categories?lite=1", {
          signal: ac.signal,
        });
        setCats(cd.categories ?? []);
      } catch {
        /* optional / aborted */
      }
    })();
    return () => ac.abort();
  }, []);

  const filterKey = useMemo(
    () =>
      [debouncedQ, published, difficulty, category, locale, sort, dir, pageSize].join("|"),
    [debouncedQ, published, difficulty, category, locale, sort, dir, pageSize],
  );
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
    const hasData = rows.length > 0;
    if (!hasData) setLoading(true);

    void (async () => {
      const params = new URLSearchParams({
        take: String(pageSize),
        skip: String((pageForFetch - 1) * pageSize),
        sort,
        dir,
      });
      if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
      if (published) params.set("published", published);
      if (difficulty) params.set("difficulty", difficulty);
      if (category) params.set("category", category);
      if (locale.trim()) params.set("locale", locale.trim());

      try {
        const qd = await adminJson<{ total?: number; questions?: QRow[] }>(
          `/api/admin/questions?${params}`,
          { signal: ac.signal },
        );
        setError("");
        setRows(qd.questions ?? []);
        setTotal(qd.total ?? 0);
      } catch (e) {
        if (ac.signal.aborted) return;
        setError(e instanceof Error ? e.message : "بارگذاری سؤال ناموفق");
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    })();

    return () => ac.abort();
    // rows.length intentionally omitted — only for soft-loading first paint
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, published, difficulty, category, locale, sort, dir, pageForFetch, pageSize]);

  const load = useCallback(async () => {
    const params = new URLSearchParams({
      take: String(pageSize),
      skip: String((page - 1) * pageSize),
      sort,
      dir,
    });
    if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
    if (published) params.set("published", published);
    if (difficulty) params.set("difficulty", difficulty);
    if (category) params.set("category", category);
    if (locale.trim()) params.set("locale", locale.trim());
    const qd = await adminJson<{ total?: number; questions?: QRow[] }>(
      `/api/admin/questions?${params}`,
    );
    setRows(qd.questions ?? []);
    setTotal(qd.total ?? 0);
  }, [debouncedQ, published, difficulty, category, locale, sort, dir, page, pageSize]);

  function clearFilters() {
    setQ("");
    setPublished("");
    setDifficulty("");
    setCategory("");
    setLocale("");
    setSort("updatedAt");
    setDir("desc");
    setPage(1);
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEdit(row: QRow) {
    setEditingId(row.id);
    setForm({
      key: row.key,
      prompt: row.prompt,
      optionA: row.optionA,
      optionB: row.optionB,
      optionC: row.optionC,
      optionD: row.optionD,
      correctKey: row.correctKey,
      difficulty: row.difficulty,
      locale: row.locale,
      isPublished: row.isPublished,
      categorySlugs: row.categories.map((c) => c.slug),
    });
    setShowForm(true);
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/questions", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingId
            ? {
                id: editingId,
                prompt: form.prompt,
                optionA: form.optionA,
                optionB: form.optionB,
                optionC: form.optionC,
                optionD: form.optionD,
                correctKey: form.correctKey,
                difficulty: form.difficulty,
                locale: form.locale,
                isPublished: form.isPublished,
                categorySlugs: form.categorySlugs,
              }
            : form,
        ),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      setShowForm(false);
      await load();
    } catch {
      setError("خطای شبکه");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish(row: QRow) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/questions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, isPublished: !row.isPublished }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "تغییر وضعیت ناموفق");
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  function toggleCat(slug: string) {
    setForm((f) => ({
      ...f,
      categorySlugs: f.categorySlugs.includes(slug)
        ? f.categorySlugs.filter((s) => s !== slug)
        : [...f.categorySlugs, slug],
    }));
  }

  const rowPad = density === "compact" ? "py-2" : "py-3";
  const promptClamp = density === "compact" ? "line-clamp-1" : "line-clamp-2";

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="سؤالات"
        subtitle={`${faNum(total)} مورد${activeFilterCount ? ` · ${faNum(activeFilterCount)} فیلتر` : ""}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-xl border border-border/60">
              <button
                type="button"
                onClick={() => setDensity("compact")}
                className={`px-3 py-1.5 text-[11px] font-black transition ${
                  density === "compact"
                    ? "bg-primary/20 text-primary"
                    : "text-secondary hover:bg-elevated/50"
                }`}
              >
                فشرده
              </button>
              <button
                type="button"
                onClick={() => setDensity("comfortable")}
                className={`px-3 py-1.5 text-[11px] font-black transition ${
                  density === "comfortable"
                    ? "bg-primary/20 text-primary"
                    : "text-secondary hover:bg-elevated/50"
                }`}
              >
                راحت
              </button>
            </div>
            <AdminButton onClick={openCreate} className="px-4">
              سؤال جدید
            </AdminButton>
          </div>
        }
      />

      <AdminGuide
        summary="بانک سؤالات را جستجو، فیلتر، ویرایش و منتشر کن. تغییرات با ذخیره اعمال می‌شود."
        steps={[
          "با جستجو، وضعیت، سختی و دسته لیست را محدود کن؛ سورت و صفحه‌بندی پایین صفحه است.",
          "«سؤال جدید» بزن، key یکتا و گزینه‌ها را پر کن، دسته را انتخاب کن و ذخیره کن.",
          "برای ویرایش روی «ویرایش» بزن؛ برای انتشار/برداشتن از دکمه وضعیت استفاده کن.",
          "حالت «فشرده / راحت» فقط نمایش لیست را عوض می‌کند و روی داده اثر ندارد.",
        ]}
      />

      <AdminPanel className="space-y-3 !p-3">
        <div className="flex flex-wrap gap-2">
          <AdminInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو key / متن…"
            className="min-w-[12rem] flex-1"
          />
          <AdminSelect
            value={published}
            onChange={(e) => setPublished(e.target.value)}
            className="w-auto min-w-[8.5rem]"
            aria-label="وضعیت"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="true">منتشر</option>
            <option value="false">پیش‌نویس</option>
          </AdminSelect>
          <AdminSelect
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="w-auto min-w-[8rem]"
            aria-label="سختی"
          >
            <option value="">همه سختی‌ها</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </AdminSelect>
          <AdminSelect
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-auto min-w-[9rem]"
            aria-label="دسته"
          >
            <option value="">همه دسته‌ها</option>
            {cats.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.titleFa}
              </option>
            ))}
          </AdminSelect>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <AdminLabel label="مرتب‌سازی" className="min-w-[9rem] flex-1 sm:flex-none">
            <AdminSelect
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </AdminSelect>
          </AdminLabel>
          <AdminLabel label="جهت" className="w-[7rem]">
            <AdminSelect
              value={dir}
              onChange={(e) => setDir(e.target.value as "asc" | "desc")}
            >
              <option value="desc">نزولی</option>
              <option value="asc">صعودی</option>
            </AdminSelect>
          </AdminLabel>
          <AdminLabel label="locale" className="w-[6rem]">
            <AdminInput
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              placeholder="همه"
              dir="ltr"
            />
          </AdminLabel>
          {activeFilterCount > 0 ? (
            <AdminButton variant="ghost" onClick={clearFilters} className="text-xs">
              پاک‌کردن فیلترها
            </AdminButton>
          ) : null}
        </div>
      </AdminPanel>

      <AdminError message={error} />

      {showForm ? (
        <AdminPanel accent className="space-y-3">
          <h2 className="text-sm font-black">{editingId ? "ویرایش سؤال" : "سؤال جدید"}</h2>
          {!editingId ? (
            <AdminInput
              value={form.key}
              onChange={(e) => setForm({ ...form, key: e.target.value })}
              placeholder="key یکتا (انگلیسی)"
              dir="ltr"
            />
          ) : (
            <p className="text-xs font-bold text-secondary" dir="ltr">
              key: {form.key}
            </p>
          )}
          <AdminTextarea
            value={form.prompt}
            onChange={(e) => setForm({ ...form, prompt: e.target.value })}
            placeholder="متن سؤال"
            rows={3}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            {(["A", "B", "C", "D"] as const).map((k) => (
              <AdminInput
                key={k}
                value={form[`option${k}` as "optionA"]}
                onChange={(e) =>
                  setForm({ ...form, [`option${k}`]: e.target.value } as typeof form)
                }
                placeholder={`گزینه ${k}`}
              />
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <AdminLabel label="جواب صحیح">
              <AdminSelect
                value={form.correctKey}
                onChange={(e) => setForm({ ...form, correctKey: e.target.value })}
              >
                {["A", "B", "C", "D"].map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </AdminSelect>
            </AdminLabel>
            <AdminLabel label="سختی">
              <AdminSelect
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </AdminSelect>
            </AdminLabel>
            <AdminLabel label="locale">
              <AdminInput
                value={form.locale}
                onChange={(e) => setForm({ ...form, locale: e.target.value })}
                placeholder="fa"
                dir="ltr"
              />
            </AdminLabel>
          </div>
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => (
              <button
                key={c.slug}
                type="button"
                onClick={() => toggleCat(c.slug)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                  form.categorySlugs.includes(c.slug)
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-border/50 text-secondary hover:border-border"
                }`}
              >
                {c.titleFa}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
            />
            منتشر شود
          </label>
          <div className="flex gap-2">
            <AdminButton disabled={busy} onClick={() => void save()}>
              ذخیره
            </AdminButton>
            <AdminButton variant="ghost" onClick={() => setShowForm(false)}>
              انصراف
            </AdminButton>
          </div>
        </AdminPanel>
      ) : null}

      {loading && rows.length === 0 ? <AdminSkeleton rows={6} /> : null}

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-border/50 bg-[#121c2a] md:block">
        <div
          className={`grid grid-cols-[minmax(0,1.6fr)_7rem_6.5rem_minmax(0,0.9fr)_5.5rem_9.5rem] gap-2 border-b border-border/40 bg-[#152032] px-3 text-[10px] font-black text-secondary ${rowPad}`}
        >
          <div>سؤال</div>
          <div>وضعیت</div>
          <div>سختی</div>
          <div>دسته</div>
          <div>به‌روز</div>
          <div className="text-left">عملیات</div>
        </div>
        {rows.map((row) => (
          <div
            key={row.id}
            className={`grid grid-cols-[minmax(0,1.6fr)_7rem_6.5rem_minmax(0,0.9fr)_5.5rem_9.5rem] items-center gap-2 border-t border-border/30 px-3 transition hover:bg-elevated/25 ${rowPad} ${
              loading ? "opacity-60" : ""
            }`}
          >
            <div className="min-w-0">
              <p className={`${promptClamp} text-sm font-black text-text`}>{row.prompt}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-secondary">
                <span dir="ltr" className="truncate">
                  {row.key}
                </span>
                <span>·</span>
                <span>جواب {row.correctKey}</span>
                <span>·</span>
                <span dir="ltr">{row.locale}</span>
              </div>
            </div>
            <div>
              <AdminBadge tone={row.isPublished ? "ok" : "muted"}>
                {row.isPublished ? "منتشر" : "پیش‌نویس"}
              </AdminBadge>
            </div>
            <div>
              <AdminBadge tone={DIFFICULTY_TONE[row.difficulty] ?? "muted"}>
                {row.difficulty}
              </AdminBadge>
            </div>
            <div className="truncate text-[11px] font-bold text-secondary">
              {row.categories.map((c) => c.titleFa).join(" · ") || "—"}
            </div>
            <div className="text-[10px] font-bold text-secondary">
              {formatRelativeFa(row.updatedAt)}
            </div>
            <div className="flex justify-end gap-1.5">
              <AdminButton
                variant="ghost"
                disabled={busy}
                onClick={() => openEdit(row)}
                className="px-2.5 py-1 text-[11px]"
              >
                ویرایش
              </AdminButton>
              <AdminButton
                variant="soft"
                disabled={busy}
                onClick={() => void togglePublish(row)}
                className="px-2.5 py-1 text-[11px]"
              >
                {row.isPublished ? "برداشتن" : "انتشار"}
              </AdminButton>
            </div>
          </div>
        ))}
        {!loading && rows.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm font-bold text-secondary">موردی نیست</div>
        ) : null}
      </div>

      {/* Mobile list */}
      <div className="md:hidden">
        <AdminList>
          {rows.map((row, idx) => (
            <AdminListItem
              key={row.id}
              first={idx === 0}
              className={`flex-col items-stretch ${rowPad}`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <AdminBadge tone={row.isPublished ? "ok" : "muted"}>
                  {row.isPublished ? "منتشر" : "پیش‌نویس"}
                </AdminBadge>
                <AdminBadge tone={DIFFICULTY_TONE[row.difficulty] ?? "muted"}>
                  {row.difficulty}
                </AdminBadge>
                <span className="truncate text-[10px] font-bold text-secondary" dir="ltr">
                  {row.key}
                </span>
              </div>
              <p className={`mt-1 text-sm font-black text-text ${promptClamp}`}>{row.prompt}</p>
              <p className="mt-1 text-[10px] font-bold text-secondary">
                {row.categories.map((c) => c.titleFa).join(" · ") || "بدون دسته"} · جواب{" "}
                {row.correctKey} · {formatRelativeFa(row.updatedAt)}
              </p>
              <div className="mt-2 flex gap-2">
                <AdminButton
                  variant="ghost"
                  disabled={busy}
                  onClick={() => openEdit(row)}
                  className="px-3 py-1.5 text-xs"
                >
                  ویرایش
                </AdminButton>
                <AdminButton
                  variant="soft"
                  disabled={busy}
                  onClick={() => void togglePublish(row)}
                  className="px-3 py-1.5 text-xs"
                >
                  {row.isPublished ? "برداشتن" : "انتشار"}
                </AdminButton>
              </div>
            </AdminListItem>
          ))}
          {!loading && rows.length === 0 ? <AdminEmpty>موردی نیست</AdminEmpty> : null}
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
