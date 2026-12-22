"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { adminGet, invalidateAdminCache, peekAdminCache } from "@/lib/admin-client";
import {
  QuestionBankStats,
  type QuestionBankStatsData,
} from "@/components/admin/QuestionBankStats";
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
  template?: string;
  higher?: {
    statLabelFa: string;
    anchorName: string;
    anchorValue: number;
    challengeName: string;
    challengeValue: number;
  } | null;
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
  template: "CLASSIC_MCQ",
  statLabelFa: "",
  anchorName: "",
  anchorValue: "",
  challengeName: "",
  challengeValue: "",
};

const DIFFICULTY_TONE: Record<string, "ok" | "warn" | "muted" | "info" | "danger"> = {
  EASY: "ok",
  MEDIUM: "info",
  HARD: "warn",
  EXPERT: "danger",
  LEGENDARY: "danger",
};

const DIFFICULTIES = ["EASY", "MEDIUM", "HARD", "EXPERT", "LEGENDARY"] as const;
const DIFFICULTY_FA: Record<(typeof DIFFICULTIES)[number], string> = {
  EASY: "آسان",
  MEDIUM: "متوسط",
  HARD: "سخت",
  EXPERT: "حرفه‌ای",
  LEGENDARY: "افسانه‌ای",
};

const TEMPLATE_FA: Record<string, string> = {
  CLASSIC_MCQ: "چهارگزینه‌ای",
  CAREER_PATH: "مسیر باشگاهی",
  HIGHER_LOWER: "بیشتر یا کمتر",
  MISSING_XI: "ترکیب ناقص",
  VISUAL_ASSET: "بصری",
};

const VISUAL_FA: Record<string, string> = {
  kit: "کیت",
  logo: "لوگو",
  silhouette: "سایه",
  stadium: "استادیوم",
};

function categoryLabel(row: QRow) {
  return row.categories.map((c) => c.titleFa).join(" · ") || "بدون دسته";
}

function answerLabel(row: QRow) {
  return row.template === "HIGHER_LOWER" ? "بیشتر یا کمتر" : `جواب ${row.correctKey}`;
}

function HigherQuestionFields({
  form,
  cats,
  onChange,
}: {
  form: typeof emptyForm;
  cats: Cat[];
  onChange: (next: typeof emptyForm) => void;
}) {
  const shown = Number(form.anchorValue);
  const hidden = Number(form.challengeValue);
  const bothNumbers = form.anchorValue.trim() !== "" && form.challengeValue.trim() !== "";
  const ready =
    form.statLabelFa.trim() !== "" &&
    form.anchorName.trim() !== "" &&
    form.challengeName.trim() !== "" &&
    bothNumbers &&
    Number.isFinite(shown) &&
    Number.isFinite(hidden) &&
    shown !== hidden;

  return (
    <div className="space-y-3">
      <AdminLabel label="چه آماری مقایسه شود؟">
        <AdminInput
          value={form.statLabelFa}
          onChange={(e) => onChange({ ...form, statLabelFa: e.target.value })}
          placeholder="گل دوران حرفه‌ای"
        />
      </AdminLabel>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-border/50 bg-[#0f1824]/70 p-3">
          <p className="text-xs font-black text-text">کارت اول</p>
          <p className="text-[10px] font-bold text-secondary">عددش معلوم است</p>
          <AdminLabel label="نام">
            <AdminInput
              value={form.anchorName}
              onChange={(e) => onChange({ ...form, anchorName: e.target.value })}
              placeholder="کریستیانو رونالدو"
            />
          </AdminLabel>
          <AdminLabel label="عدد">
            <AdminInput
              value={form.anchorValue}
              onChange={(e) => onChange({ ...form, anchorValue: e.target.value })}
              inputMode="decimal"
              dir="ltr"
              placeholder="850"
            />
          </AdminLabel>
        </div>
        <div className="space-y-2 rounded-2xl border border-fan/30 bg-fan/5 p-3">
          <p className="text-xs font-black text-fan">کارت دوم</p>
          <p className="text-[10px] font-bold text-secondary">عددش تا بعد از جواب مخفی است</p>
          <AdminLabel label="نام">
            <AdminInput
              value={form.challengeName}
              onChange={(e) => onChange({ ...form, challengeName: e.target.value })}
              placeholder="لیونل مسی"
            />
          </AdminLabel>
          <AdminLabel label="عدد">
            <AdminInput
              value={form.challengeValue}
              onChange={(e) => onChange({ ...form, challengeValue: e.target.value })}
              inputMode="decimal"
              dir="ltr"
              placeholder="800"
            />
          </AdminLabel>
        </div>
      </div>
      {ready ? (
        <p className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-bold leading-relaxed text-text">
          جواب درست «{hidden > shown ? "بیشتر" : "کمتر"}» است. {form.challengeName} نسبت به{" "}
          {form.anchorName} {form.statLabelFa} {hidden > shown ? "بیشتری" : "کمتری"} دارد.
        </p>
      ) : bothNumbers && shown === hidden ? (
        <p className="text-[11px] font-bold text-danger">دو عدد نباید مساوی باشند.</p>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <AdminLabel label="سختی">
          <AdminSelect
            value={form.difficulty}
            onChange={(e) => onChange({ ...form, difficulty: e.target.value })}
          >
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_FA[d]}
              </option>
            ))}
          </AdminSelect>
        </AdminLabel>
        <AdminLabel label="دسته">
          <AdminSelect
            value={form.categorySlugs[0] ?? ""}
            onChange={(e) =>
              onChange({
                ...form,
                categorySlugs: e.target.value ? [e.target.value] : [],
              })
            }
          >
            <option value="">بدون دسته</option>
            {cats.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.titleFa}
              </option>
            ))}
          </AdminSelect>
        </AdminLabel>
      </div>
    </div>
  );
}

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

type QuestionsRes = { ok?: boolean; error?: string; total?: number; questions?: QRow[] };
type CatsRes = { ok?: boolean; categories?: Cat[] };

function questionsUrl(opts: {
  take: number;
  skip: number;
  sort: string;
  dir: string;
  q?: string;
  published?: string;
  difficulty?: string;
  template?: string;
  visual?: string;
  category?: string;
  locale?: string;
}) {
  const params = new URLSearchParams({
    take: String(opts.take),
    skip: String(opts.skip),
    sort: opts.sort,
    dir: opts.dir,
  });
  if (opts.q?.trim()) params.set("q", opts.q.trim());
  if (opts.published) params.set("published", opts.published);
  if (opts.difficulty) params.set("difficulty", opts.difficulty);
  if (opts.template) params.set("template", opts.template);
  if (opts.visual) params.set("visual", opts.visual);
  if (opts.category) params.set("category", opts.category);
  if (opts.locale?.trim()) params.set("locale", opts.locale.trim());
  return `/api/admin/questions?${params}`;
}

const QUESTIONS_BOOT = "/api/admin/questions?take=20&skip=0&sort=updatedAt&dir=desc";
const CATS_LITE = "/api/admin/categories?lite=1";
const STATS_URL = "/api/admin/questions/stats";

type StatsRes = QuestionBankStatsData & { ok?: boolean; error?: string };

const TEMPLATE_IDS = new Set([
  "CLASSIC_MCQ",
  "CAREER_PATH",
  "HIGHER_LOWER",
  "MISSING_XI",
  "VISUAL_ASSET",
]);

const VISUAL_IDS = new Set(["kit", "logo", "silhouette", "stadium"]);

function AdminQuestionsInner() {
  const searchParams = useSearchParams();
  const initialPublished = searchParams.get("published") ?? "";
  const initialTemplateRaw = searchParams.get("template") ?? "";
  const initialVisualRaw = searchParams.get("visual") ?? "";
  const initialVisual = VISUAL_IDS.has(initialVisualRaw) ? initialVisualRaw : "";
  const initialTemplate = initialVisual
    ? "VISUAL_ASSET"
    : TEMPLATE_IDS.has(initialTemplateRaw)
      ? initialTemplateRaw
      : "";
  const wantNew = searchParams.get("new") === "1";
  const initialQ = (searchParams.get("q") ?? "").trim();
  const initialCategory = (searchParams.get("category") ?? "").trim();
  const wantEdit = searchParams.get("edit") === "1";
  const bootUrl = questionsUrl({
    take: 20,
    skip: 0,
    sort: "updatedAt",
    dir: "desc",
    q: initialQ || undefined,
    published:
      initialPublished === "true" || initialPublished === "false"
        ? initialPublished
        : undefined,
    template: initialTemplate || undefined,
    visual: initialVisual || undefined,
    category: initialCategory || undefined,
  });
  const boot = peekAdminCache<QuestionsRes>(bootUrl);
  const catsBoot = peekAdminCache<CatsRes>(CATS_LITE);
  const statsBoot = peekAdminCache<StatsRes>(STATS_URL);

  const [rows, setRows] = useState<QRow[]>(boot?.questions ?? []);
  const [cats, setCats] = useState<Cat[]>(catsBoot?.categories ?? []);
  const [total, setTotal] = useState(boot?.total ?? 0);
  const [bankStats, setBankStats] = useState<QuestionBankStatsData | null>(
    statsBoot?.ok ? statsBoot : null,
  );
  const [statsLoading, setStatsLoading] = useState(!statsBoot?.ok);
  const [q, setQ] = useState(initialQ);
  const [published, setPublished] = useState(
    initialPublished === "true" || initialPublished === "false" ? initialPublished : "",
  );
  const [difficulty, setDifficulty] = useState("");
  const [template, setTemplate] = useState(initialTemplate);
  const [visual, setVisual] = useState(initialVisual);
  const [category, setCategory] = useState(initialCategory);
  const [locale, setLocale] = useState("");
  const [sort, setSort] = useState<SortKey>("updatedAt");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [density, setDensity] = useState<Density>("compact");
  const debouncedQ = useDebouncedValue(q, 300);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!boot?.questions?.length);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [catsExpanded, setCatsExpanded] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (published) n += 1;
    if (difficulty) n += 1;
    if (visual) n += 1;
    else if (template) n += 1;
    if (category) n += 1;
    if (locale) n += 1;
    if (debouncedQ.trim()) n += 1;
    return n;
  }, [published, difficulty, template, visual, category, locale, debouncedQ]);

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const cached = peekAdminCache<CatsRes>(CATS_LITE);
        if (cached?.categories) setCats(cached.categories);
        const cd = await adminGet<CatsRes>(CATS_LITE, {
          signal: ac.signal,
          bust: Boolean(cached),
        });
        setCats(cd.categories ?? []);
      } catch {
        /* optional / aborted */
      }
    })();
    return () => ac.abort();
  }, []);

  const loadStats = useCallback(async (signal?: AbortSignal, bust = false) => {
    const cached = peekAdminCache<StatsRes>(STATS_URL);
    if (cached?.ok) setBankStats(cached);
    else if (!cached) setStatsLoading(true);
    try {
      const data = await adminGet<StatsRes>(STATS_URL, {
        signal,
        bust: bust || Boolean(cached),
      });
      if (signal?.aborted) return;
      if (data.ok) setBankStats(data);
    } catch {
      /* bank table stays usable if stats fail */
    } finally {
      if (!signal?.aborted) setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void loadStats(ac.signal);
    return () => ac.abort();
  }, [loadStats]);

  useEffect(() => {
    if (!wantNew) return;
    setEditingId(null);
    setForm(emptyForm);
    setCatsExpanded(false);
    setShowForm(true);
  }, [wantNew]);

  useEffect(() => {
    if (!wantEdit || !initialQ || showForm) return;
    const match = rows.find((row) => row.key === initialQ) ?? rows[0];
    if (!match) return;
    openEdit(match);
  }, [wantEdit, initialQ, rows, showForm]);

  const filterKey = useMemo(
    () =>
      [debouncedQ, published, difficulty, template, visual, category, locale, sort, dir, pageSize].join("|"),
    [debouncedQ, published, difficulty, template, visual, category, locale, sort, dir, pageSize],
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
    const url = questionsUrl({
      take: pageSize,
      skip: (pageForFetch - 1) * pageSize,
      sort,
      dir,
      q: debouncedQ,
      published,
      difficulty,
      template,
      visual,
      category,
      locale,
    });
    const cached = peekAdminCache<QuestionsRes>(url);
    if (cached?.questions) {
      setRows(cached.questions);
      setTotal(cached.total ?? 0);
    } else if (rows.length === 0) {
      setLoading(true);
    }

    void (async () => {
      try {
        const qd = await adminGet<QuestionsRes>(url, {
          signal: ac.signal,
          bust: Boolean(cached),
        });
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
  }, [debouncedQ, published, difficulty, template, visual, category, locale, sort, dir, pageForFetch, pageSize]);

  const load = useCallback(async () => {
    const url = questionsUrl({
      take: pageSize,
      skip: (page - 1) * pageSize,
      sort,
      dir,
      q: debouncedQ,
      published,
      difficulty,
      template,
      visual,
      category,
      locale,
    });
    invalidateAdminCache("/api/admin/questions");
    const qd = await adminGet<QuestionsRes>(url, { bust: true });
    setRows(qd.questions ?? []);
    setTotal(qd.total ?? 0);
  }, [debouncedQ, published, difficulty, template, visual, category, locale, sort, dir, page, pageSize]);

  function clearFilters() {
    setQ("");
    setPublished("");
    setDifficulty("");
    setTemplate("");
    setVisual("");
    setCategory("");
    setLocale("");
    setSort("updatedAt");
    setDir("desc");
    setPage(1);
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setCatsExpanded(false);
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
      template: row.template === "HIGHER_LOWER" ? "HIGHER_LOWER" : "CLASSIC_MCQ",
      statLabelFa: row.higher?.statLabelFa ?? "",
      anchorName: row.higher?.anchorName ?? "",
      anchorValue: row.higher ? String(row.higher.anchorValue) : "",
      challengeName: row.higher?.challengeName ?? "",
      challengeValue: row.higher ? String(row.higher.challengeValue) : "",
    });
    setCatsExpanded(false);
    setShowForm(true);
  }

  useEffect(() => {
    if (!showForm) return;
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [showForm, editingId]);

  async function save() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/questions", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId
            ? { id: editingId }
            : {
                key:
                  form.template === "HIGHER_LOWER" && !form.key.trim()
                    ? `hl-${Date.now().toString(36)}`
                    : form.key,
              }),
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
          template: form.template,
          statLabelFa: form.statLabelFa,
          anchorName: form.anchorName,
          anchorValue: form.anchorValue,
          challengeName: form.challengeName,
          challengeValue: form.challengeValue,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      invalidateAdminCache("/api/admin/questions");
      setShowForm(false);
      await Promise.all([load(), loadStats(undefined, true)]);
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
      invalidateAdminCache("/api/admin/questions");
      await Promise.all([load(), loadStats(undefined, true)]);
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
  const promptClamp = density === "compact" ? "line-clamp-2" : "line-clamp-3";
  const visibleCats = catsExpanded ? cats : cats.slice(0, 8);
  const categoryTitle = cats.find((c) => c.slug === category)?.titleFa ?? category;
  const filterChips = [
    debouncedQ.trim() ? { id: "q", label: `جستجو: ${debouncedQ.trim()}`, clear: () => setQ("") } : null,
    published === "true"
      ? { id: "published", label: "منتشر", clear: () => setPublished("") }
      : published === "false"
        ? { id: "published", label: "پیش‌نویس", clear: () => setPublished("") }
        : null,
    difficulty
      ? {
          id: "difficulty",
          label: DIFFICULTY_FA[difficulty as (typeof DIFFICULTIES)[number]] ?? difficulty,
          clear: () => setDifficulty(""),
        }
      : null,
    category ? { id: "category", label: categoryTitle, clear: () => setCategory("") } : null,
    template && !visual
      ? { id: "template", label: TEMPLATE_FA[template] ?? template, clear: () => setTemplate("") }
      : null,
    visual
      ? {
          id: "visual",
          label: VISUAL_FA[visual] ?? visual,
          clear: () => {
            setVisual("");
            setTemplate("");
          },
        }
      : null,
  ].filter((chip): chip is { id: string; label: string; clear: () => void } => Boolean(chip));

  return (
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="سؤالات"
        subtitle={`${faNum(total)} مورد${activeFilterCount ? ` · ${faNum(activeFilterCount)} فیلتر` : ""}`}
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/admin/content"
              className="rounded-xl border border-border/50 px-2.5 py-1.5 text-[11px] font-black text-secondary transition hover:border-primary/40 hover:text-primary"
            >
              ورود / بک‌آپ
            </Link>
            <button
              type="button"
              onClick={() => setDensity(density === "compact" ? "comfortable" : "compact")}
              className="rounded-xl border border-border/50 px-2.5 py-1.5 text-[10px] font-black text-secondary hover:text-primary"
            >
              {density === "compact" ? "فشرده" : "راحت"}
            </button>
            <AdminButton
              onClick={() => (showForm && !editingId ? setShowForm(false) : openCreate())}
              className="px-3! py-1.5! text-[11px]"
            >
              {showForm && !editingId ? "بستن" : "سؤال جدید"}
            </AdminButton>
          </div>
        }
      />

      <QuestionBankStats
        stats={bankStats}
        loading={statsLoading}
        published={published}
        difficulty={difficulty}
        template={template}
        visual={visual}
        onPublished={setPublished}
        onDifficulty={setDifficulty}
        onTemplate={(value) => {
          setTemplate(value);
          setVisual("");
        }}
        onVisual={(value) => {
          setTemplate(value ? "VISUAL_ASSET" : "");
          setVisual(value);
        }}
        onShowAll={() => {
          setPublished("");
          setDifficulty("");
          setTemplate("");
          setVisual("");
        }}
      />

      {!showForm ? (
        <div className="space-y-2 rounded-2xl border border-border/50 bg-[#121c2a] p-2.5">
          <AdminInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو در متن سؤال یا key"
            aria-label="جستجو"
          />
          <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3 xl:grid-cols-5">
            <AdminSelect
              value={published}
              onChange={(e) => setPublished(e.target.value)}
              aria-label="وضعیت"
            >
              <option value="">وضعیت: همه</option>
              <option value="true">منتشر</option>
              <option value="false">پیش‌نویس</option>
            </AdminSelect>
            <AdminSelect
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              aria-label="سختی"
            >
              <option value="">سختی: همه</option>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {DIFFICULTY_FA[d]}
                </option>
              ))}
            </AdminSelect>
            <AdminSelect
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="دسته"
            >
              <option value="">دسته: همه</option>
              {cats.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.titleFa}
                </option>
              ))}
            </AdminSelect>
            <AdminSelect
              value={template}
              onChange={(e) => {
                const next = e.target.value;
                setTemplate(next);
                if (next !== "VISUAL_ASSET") setVisual("");
              }}
              aria-label="قالب"
            >
              <option value="">قالب: همه</option>
              <option value="CLASSIC_MCQ">چهارگزینه‌ای</option>
              <option value="CAREER_PATH">مسیر باشگاهی</option>
              <option value="HIGHER_LOWER">بیشتر/کمتر</option>
              <option value="MISSING_XI">ترکیب ناقص</option>
              <option value="VISUAL_ASSET">بصری</option>
            </AdminSelect>
            {template === "VISUAL_ASSET" ? (
              <AdminSelect
                value={visual}
                onChange={(e) => setVisual(e.target.value)}
                aria-label="نوع بصری"
              >
                <option value="">بصری: همه</option>
                <option value="kit">کیت</option>
                <option value="logo">لوگو</option>
                <option value="silhouette">سایه</option>
                <option value="stadium">استادیوم</option>
              </AdminSelect>
            ) : null}
            <AdminSelect
              value={`${sort}:${dir}`}
              onChange={(e) => {
                const [s, d] = e.target.value.split(":") as [SortKey, "asc" | "desc"];
                setSort(s);
                setDir(d);
              }}
              aria-label="مرتب‌سازی"
            >
              {SORT_OPTIONS.flatMap((o) => [
                <option key={`${o.value}:desc`} value={`${o.value}:desc`}>
                  {o.label} ↓
                </option>,
                <option key={`${o.value}:asc`} value={`${o.value}:asc`}>
                  {o.label} ↑
                </option>,
              ])}
            </AdminSelect>
          </div>
          {filterChips.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {filterChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={chip.clear}
                  className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/10 px-2 py-0.5 text-[10px] font-black text-primary transition hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {chip.label}
                  <span aria-hidden>×</span>
                  <span className="sr-only">حذف فیلتر</span>
                </button>
              ))}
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
      ) : null}

      <AdminError message={error} />

      {showForm ? (
        <div ref={formRef}>
          <AdminPanel accent className="space-y-3 p-3.5!">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-text">
                {editingId ? "ویرایش سؤال" : "سؤال جدید"}
              </h2>
              <div className="flex items-center gap-2">
                <AdminSelect
                  value={form.template}
                  onChange={(e) => setForm({ ...form, template: e.target.value })}
                  className="w-auto min-w-36"
                  aria-label="قالب"
                >
                  <option value="CLASSIC_MCQ">چهارگزینه‌ای</option>
                  <option value="HIGHER_LOWER">بیشتر یا کمتر</option>
                </AdminSelect>
                <AdminButton variant="ghost" onClick={() => setShowForm(false)} className="text-xs">
                  بستن
                </AdminButton>
              </div>
            </div>

            {form.template === "HIGHER_LOWER" ? (
              <HigherQuestionFields form={form} cats={cats} onChange={setForm} />
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
                  {!editingId ? (
                    <AdminInput
                      value={form.key}
                      onChange={(e) => setForm({ ...form, key: e.target.value })}
                      placeholder="key یکتا (انگلیسی)"
                      dir="ltr"
                    />
                  ) : (
                    <p className="flex items-center text-xs font-bold text-secondary" dir="ltr">
                      key: {form.key}
                    </p>
                  )}
                  <AdminSelect
                    value={form.locale}
                    onChange={(e) => setForm({ ...form, locale: e.target.value })}
                    aria-label="locale"
                  >
                    <option value="fa">fa</option>
                    <option value="en">en</option>
                    <option value="ar">ar</option>
                  </AdminSelect>
                </div>

                <AdminTextarea
                  value={form.prompt}
                  onChange={(e) => setForm({ ...form, prompt: e.target.value })}
                  placeholder="متن سؤال"
                  rows={2}
                />

                <div className="grid gap-2 sm:grid-cols-2">
                  {(["A", "B", "C", "D"] as const).map((k) => (
                    <div key={k} className="flex items-center gap-2">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                          form.correctKey === k
                            ? "bg-primary text-bg"
                            : "border border-border/50 text-secondary"
                        }`}
                      >
                        {k}
                      </span>
                      <AdminInput
                        value={form[`option${k}` as "optionA"]}
                        onChange={(e) =>
                          setForm({ ...form, [`option${k}`]: e.target.value } as typeof form)
                        }
                        placeholder={`گزینه ${k}`}
                        className="flex-1"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <AdminLabel label="جواب صحیح">
                    <div className="flex gap-1.5">
                      {(["A", "B", "C", "D"] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setForm({ ...form, correctKey: k })}
                          className={`h-9 flex-1 rounded-xl border text-xs font-black transition ${
                            form.correctKey === k
                              ? "border-primary/50 bg-primary/15 text-primary"
                              : "border-border/50 text-secondary hover:border-border"
                          }`}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  </AdminLabel>
                  <AdminLabel label="سختی">
                    <AdminSelect
                      value={form.difficulty}
                      onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                    >
                      {DIFFICULTIES.map((d) => (
                        <option key={d} value={d}>
                          {DIFFICULTY_FA[d]}
                        </option>
                      ))}
                    </AdminSelect>
                  </AdminLabel>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-secondary">
                      دسته‌ها
                      {form.categorySlugs.length
                        ? ` · ${faNum(form.categorySlugs.length)} انتخاب`
                        : ""}
                    </span>
                    {cats.length > 8 ? (
                      <button
                        type="button"
                        onClick={() => setCatsExpanded((v) => !v)}
                        className="text-[10px] font-black text-primary"
                      >
                        {catsExpanded ? "کمتر" : `همه (${faNum(cats.length)})`}
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {visibleCats.map((c) => {
                      const on = form.categorySlugs.includes(c.slug);
                      return (
                        <button
                          key={c.slug}
                          type="button"
                          onClick={() => toggleCat(c.slug)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-black transition ${
                            on
                              ? "border-primary/50 bg-primary/15 text-primary"
                              : "border-border/45 text-secondary hover:border-border"
                          }`}
                        >
                          {c.titleFa}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-bold">
                <input
                  type="checkbox"
                  checked={form.isPublished}
                  onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                />
                منتشر شود
              </label>
              <div className="flex gap-2">
                <AdminButton variant="ghost" onClick={() => setShowForm(false)}>
                  انصراف
                </AdminButton>
                <AdminButton disabled={busy} onClick={() => void save()}>
                  ذخیره
                </AdminButton>
              </div>
            </div>
          </AdminPanel>
        </div>
      ) : null}

      {loading && rows.length === 0 ? <AdminSkeleton rows={6} /> : null}

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-border/50 bg-[#121c2a] md:block">
        <div
          className={`grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border/40 bg-[#152032] px-3 text-[10px] font-black text-secondary ${rowPad}`}
        >
          <div>سؤال</div>
          <div className="text-left">عملیات</div>
        </div>
        {rows.map((row) => (
          <div
            key={row.id}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-border/30 px-3 transition hover:bg-elevated/25 ${rowPad} ${
              loading ? "opacity-60" : ""
            }`}
          >
            <div className="min-w-0">
              <p className={`${promptClamp} text-sm font-black leading-6 text-text`} title={row.prompt}>
                {row.prompt}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold text-secondary">
                <AdminBadge tone={row.isPublished ? "ok" : "muted"}>
                  {row.isPublished ? "منتشر" : "پیش‌نویس"}
                </AdminBadge>
                <AdminBadge tone={DIFFICULTY_TONE[row.difficulty] ?? "muted"}>
                  {DIFFICULTY_FA[row.difficulty as (typeof DIFFICULTIES)[number]] ?? row.difficulty}
                </AdminBadge>
                <span className="max-w-full" title={categoryLabel(row)}>
                  {categoryLabel(row)}
                </span>
                <span aria-hidden>·</span>
                <span dir="ltr" className="break-all" title={row.key}>
                  {row.key}
                </span>
                <span aria-hidden>·</span>
                <span>{answerLabel(row)}</span>
                <span aria-hidden>·</span>
                <span dir="ltr">{row.locale}</span>
                <span aria-hidden>·</span>
                <span>{formatRelativeFa(row.updatedAt)}</span>
              </div>
            </div>
            <div className="flex shrink-0 gap-1">
              <AdminButton
                variant="ghost"
                disabled={busy}
                onClick={() => openEdit(row)}
                className="px-2.5! py-1! text-[11px]"
              >
                ویرایش
              </AdminButton>
              <AdminButton
                variant="soft"
                disabled={busy}
                onClick={() => void togglePublish(row)}
                className="px-2.5! py-1! text-[11px]"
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
                  {DIFFICULTY_FA[row.difficulty as (typeof DIFFICULTIES)[number]] ?? row.difficulty}
                </AdminBadge>
                <span className="text-[10px] font-bold text-secondary">{formatRelativeFa(row.updatedAt)}</span>
              </div>
              <p className="mt-1.5 line-clamp-3 text-sm font-black leading-6 text-text" title={row.prompt}>
                {row.prompt}
              </p>
              <p className="mt-1 break-all text-[10px] font-bold text-secondary" dir="ltr" title={row.key}>
                {row.key}
              </p>
              <p className="mt-1 text-[10px] font-bold text-secondary">
                {categoryLabel(row)} · {answerLabel(row)} · <span dir="ltr">{row.locale}</span>
              </p>
              <div className="mt-2 flex gap-2">
                <AdminButton
                  variant="ghost"
                  disabled={busy}
                  onClick={() => openEdit(row)}
                  className="px-3! py-1.5! text-xs"
                >
                  ویرایش
                </AdminButton>
                <AdminButton
                  variant="soft"
                  disabled={busy}
                  onClick={() => void togglePublish(row)}
                  className="px-3! py-1.5! text-xs"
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
