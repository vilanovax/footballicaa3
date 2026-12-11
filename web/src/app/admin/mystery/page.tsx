"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminJson } from "@/lib/admin-client";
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
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminStatChip,
  AdminSuccess,
  faNum,
  useDebouncedValue,
} from "@/components/admin/adminUi";
import { emptyClueDrafts } from "@/lib/mystery/clues";
import {
  BASE_SCORES,
  MYSTERY_CATEGORIES,
  MYSTERY_CLUE_TYPES,
  MYSTERY_CLUE_TYPE_LABELS,
  type MysteryClue,
  type MysteryClueType,
} from "@/lib/mystery/types";

type Footballer = {
  id: string;
  key: string;
  nameFa: string;
  nameEn: string | null;
  aliases: string[];
  nationalityFa: string | null;
  positionFa: string | null;
  blurbFa: string | null;
  isActive: boolean;
  puzzleCount: number;
};

type Puzzle = {
  id: string;
  key: string;
  titleFa: string | null;
  categorySlug: string;
  difficulty: string;
  clues: MysteryClue[];
  isPublished: boolean;
  version: number;
  footballerId: string;
  footballer?: { id: string; nameFa: string; nameEn: string | null; key: string };
};

type Tab = "puzzles" | "footballers";
type PubFilter = "all" | "published" | "draft";

const DIFFS = [
  { value: "EASY", label: "آسان" },
  { value: "MEDIUM", label: "متوسط" },
  { value: "HARD", label: "سخت" },
  { value: "EXPERT", label: "حرفه‌ای" },
  { value: "LEGENDARY", label: "افسانه‌ای" },
] as const;

const CLUE_PLACEHOLDERS = [
  "مثال: ملیت من برزیلی است.",
  "مثال: در پست مهاجم بازی کرده‌ام.",
  "مثال: سابقه بازی در چلسی را دارم.",
  "مثال: آقای گل لیگ برتر ۲۰۰۹ بوده‌ام.",
  "مثال: لقب من ال‌نینیو است.",
];

export default function AdminMysteryPage() {
  const [tab, setTab] = useState<Tab>("puzzles");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [footballers, setFootballers] = useState<Footballer[]>([]);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);

  const [fbQuery, setFbQuery] = useState("");
  const debouncedFbQuery = useDebouncedValue(fbQuery, 200);
  const [fbNameFa, setFbNameFa] = useState("");
  const [fbNameEn, setFbNameEn] = useState("");
  const [fbAliases, setFbAliases] = useState("");
  const [fbNation, setFbNation] = useState("");
  const [fbPos, setFbPos] = useState("");
  const [fbBlurb, setFbBlurb] = useState("");
  const [showFbAdvanced, setShowFbAdvanced] = useState(false);

  const [puzzleId, setPuzzleId] = useState<string | null>(null);
  const [puzzleKey, setPuzzleKey] = useState("");
  const [puzzleTitle, setPuzzleTitle] = useState("");
  const [footballerId, setFootballerId] = useState("");
  const [playerPickQuery, setPlayerPickQuery] = useState("");
  const debouncedPick = useDebouncedValue(playerPickQuery, 160);
  const [categorySlug, setCategorySlug] = useState("world_football");
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [clues, setClues] = useState<MysteryClue[]>(emptyClueDrafts());
  const [published, setPublished] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showQuickPlayer, setShowQuickPlayer] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

  const [listQuery, setListQuery] = useState("");
  const debouncedListQuery = useDebouncedValue(listQuery, 200);
  const [pubFilter, setPubFilter] = useState<PubFilter>("all");
  const [catFilter, setCatFilter] = useState("");

  const selectedPlayer = useMemo(
    () => footballers.find((f) => f.id === footballerId) ?? null,
    [footballers, footballerId],
  );

  const pickOptions = useMemo(() => {
    const q = debouncedPick.trim().toLowerCase();
    const list = [...footballers].sort((a, b) => a.nameFa.localeCompare(b.nameFa, "fa"));
    if (!q) return list.slice(0, 40);
    return list
      .filter((f) => {
        const blob = [f.nameFa, f.nameEn ?? "", f.key, ...f.aliases].join(" ").toLowerCase();
        return blob.includes(q);
      })
      .slice(0, 40);
  }, [footballers, debouncedPick]);

  const filteredFootballers = useMemo(() => {
    const q = debouncedFbQuery.trim().toLowerCase();
    if (!q) return footballers;
    return footballers.filter((f) => {
      const blob = [f.nameFa, f.nameEn ?? "", f.key, ...f.aliases].join(" ").toLowerCase();
      return blob.includes(q);
    });
  }, [footballers, debouncedFbQuery]);

  const filteredPuzzles = useMemo(() => {
    const q = debouncedListQuery.trim().toLowerCase();
    return puzzles.filter((p) => {
      if (pubFilter === "published" && !p.isPublished) return false;
      if (pubFilter === "draft" && p.isPublished) return false;
      if (catFilter && p.categorySlug !== catFilter) return false;
      if (!q) return true;
      const blob = [
        p.titleFa ?? "",
        p.key,
        p.footballer?.nameFa ?? "",
        p.footballer?.nameEn ?? "",
        p.difficulty,
      ]
        .join(" ")
        .toLowerCase();
      return blob.includes(q);
    });
  }, [puzzles, debouncedListQuery, pubFilter, catFilter]);

  const clueFillCount = clues.filter((c) => c.textFa.trim()).length;
  const canPublish = Boolean(footballerId) && clueFillCount === 5;

  const stats = useMemo(
    () => ({
      players: footballers.length,
      puzzles: puzzles.length,
      published: puzzles.filter((p) => p.isPublished).length,
      drafts: puzzles.filter((p) => !p.isPublished).length,
    }),
    [footballers, puzzles],
  );

  const load = useCallback(async () => {
    setError("");
    const [fbData, pzData] = await Promise.all([
      adminJson<{ ok: true; footballers: Footballer[] }>("/api/admin/mystery/footballers"),
      adminJson<{ ok: true; puzzles: Puzzle[] }>("/api/admin/mystery/puzzles"),
    ]);
    setFootballers(fbData.footballers ?? []);
    setPuzzles(
      (pzData.puzzles ?? []).map((p) => ({
        ...p,
        clues: Array.isArray(p.clues) ? p.clues : emptyClueDrafts(),
      })),
    );
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : "خطا");
      } finally {
        setLoading(false);
      }
    })();
  }, [load]);

  function resetPuzzleForm() {
    setPuzzleId(null);
    setPuzzleKey("");
    setPuzzleTitle("");
    setFootballerId("");
    setPlayerPickQuery("");
    setCategorySlug("world_football");
    setDifficulty("MEDIUM");
    setClues(emptyClueDrafts());
    setPublished(false);
    setShowAdvanced(false);
    setShowQuickPlayer(false);
  }

  function editPuzzle(p: Puzzle) {
    setPuzzleId(p.id);
    setPuzzleKey(p.key);
    setPuzzleTitle(p.titleFa ?? "");
    setFootballerId(p.footballerId);
    setPlayerPickQuery(p.footballer?.nameFa ?? "");
    setCategorySlug(p.categorySlug);
    setDifficulty(p.difficulty);
    setClues(
      p.clues?.length === 5
        ? p.clues.map((c, i) => ({
            order: i + 1,
            type: c.type,
            textFa: c.textFa,
            baseScore: BASE_SCORES[i] ?? c.baseScore,
          }))
        : emptyClueDrafts(),
    );
    setPublished(p.isPublished);
    setTab("puzzles");
    setShowQuickPlayer(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function pickFootballer(f: Footballer) {
    setFootballerId(f.id);
    setPlayerPickQuery(f.nameFa);
    if (!puzzleTitle.trim()) setPuzzleTitle(f.nameFa);
  }

  function updateClue(i: number, patch: Partial<MysteryClue>) {
    setClues((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, ...patch, order: idx + 1 } : c)),
    );
  }

  function moveClue(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= clues.length) return;
    setClues((prev) => {
      const next = [...prev];
      const a = next[i]!;
      const b = next[j]!;
      next[i] = { ...b, order: i + 1, baseScore: BASE_SCORES[i]! };
      next[j] = { ...a, order: j + 1, baseScore: BASE_SCORES[j]! };
      return next;
    });
  }

  async function saveFootballer(opts?: { selectAfter?: boolean }) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await adminJson<{ ok: true; footballer: Footballer }>(
        "/api/admin/mystery/footballers",
        {
          method: "POST",
          body: JSON.stringify({
            nameFa: fbNameFa,
            nameEn: fbNameEn || undefined,
            aliases: fbAliases
              .split(/[|,\n]/)
              .map((s) => s.trim())
              .filter(Boolean),
            nationalityFa: fbNation || undefined,
            positionFa: fbPos || undefined,
            blurbFa: fbBlurb || undefined,
          }),
        },
      );
      setNotice(`فوتبالیست «${data.footballer.nameFa}» ذخیره شد`);
      setFbNameFa("");
      setFbNameEn("");
      setFbAliases("");
      setFbNation("");
      setFbPos("");
      setFbBlurb("");
      await load();
      if (opts?.selectAfter) {
        pickFootballer(data.footballer);
        setShowQuickPlayer(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function savePuzzle(publish?: boolean) {
    if (!footballerId) {
      setError("اول فوتبالیست پاسخ را انتخاب کن");
      return;
    }
    if (publish && clueFillCount < 5) {
      setError("برای انتشار هر ۵ سرنخ باید پر باشد");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await adminJson<{ ok: true; puzzle: Puzzle }>("/api/admin/mystery/puzzles", {
        method: puzzleId ? "PATCH" : "POST",
        body: JSON.stringify({
          id: puzzleId ?? undefined,
          key: puzzleKey || undefined,
          footballerId,
          titleFa: puzzleTitle || selectedPlayer?.nameFa || undefined,
          categorySlug,
          difficulty,
          clues,
          publish: publish === true ? true : publish === false ? false : published,
          unpublish: publish === false,
        }),
      });
      setNotice(publish ? "معما منتشر شد ✓" : "پیش‌نویس ذخیره شد");
      if (data.puzzle) editPuzzle(data.puzzle);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <AdminPageHeader title="من کی هستم؟" subtitle="بانک فوتبالیست و معما" />
        <AdminSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="من کی هستم؟"
        subtitle="ساخت سریع معما برای تیم محتوا"
        action={
          <div className="flex flex-wrap gap-1.5">
            <AdminStatChip label="فوتبالیست" value={faNum(stats.players)} tone="text-primary" />
            <AdminStatChip label="معما" value={faNum(stats.puzzles)} />
            <AdminStatChip label="منتشر" value={faNum(stats.published)} tone="text-primary" />
            <AdminStatChip label="پیش‌نویس" value={faNum(stats.drafts)} tone="text-coin" />
          </div>
        }
      />

      <AdminGuide
        defaultOpen={stats.puzzles === 0}
        summary="فوتبالیست را انتخاب کن → ۵ سرنخ بنویس → انتشار"
        steps={[
          "اگر فوتبالیست در لیست نیست، از «افزودن سریع» یا تب فوتبالیست‌ها بساز.",
          "سرنخ‌ها از مبهم (۱۰۰) به واضح (۲۰) مرتب شوند؛ نوع «جوایز» برای آقای گل / بیشترین پاس‌گل.",
          "قبل از انتشار، پیش‌نمایش را چک کن و مطمئن شو مجموعه ۵ سرنخ فقط یک پاسخ منطقی دارد.",
          "اگر خطای کلاینت دیتابیس دیدی، یک‌بار dev server را ری‌استارت کن.",
        ]}
      />

      <AdminError message={error} />
      <AdminSuccess message={notice} />

      <div className="flex flex-wrap items-center gap-2">
        <AdminButton
          type="button"
          variant={tab === "puzzles" ? "primary" : "ghost"}
          onClick={() => setTab("puzzles")}
        >
          معماها ({faNum(stats.puzzles)})
        </AdminButton>
        <AdminButton
          type="button"
          variant={tab === "footballers" ? "primary" : "ghost"}
          onClick={() => setTab("footballers")}
        >
          فوتبالیست‌ها ({faNum(stats.players)})
        </AdminButton>
        <AdminButton
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setLoading(true);
            void load()
              .catch((e) => setError(e instanceof Error ? e.message : "خطا"))
              .finally(() => setLoading(false));
          }}
        >
          تازه‌سازی
        </AdminButton>
        {tab === "puzzles" ? (
          <AdminButton type="button" variant="soft" onClick={resetPuzzleForm}>
            + معمای جدید
          </AdminButton>
        ) : null}
      </div>

      {tab === "footballers" ? (
        <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
          <AdminPanel className="space-y-3">
            <h2 className="text-sm font-black">فوتبالیست جدید</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <AdminLabel label="نام فارسی *">
                <AdminInput
                  value={fbNameFa}
                  placeholder="علی دایی"
                  onChange={(e) => setFbNameFa(e.target.value)}
                />
              </AdminLabel>
              <AdminLabel label="نام انگلیسی">
                <AdminInput
                  value={fbNameEn}
                  placeholder="Ali Daei"
                  onChange={(e) => setFbNameEn(e.target.value)}
                />
              </AdminLabel>
            </div>
            <AdminLabel label="جایگزین / لقب / املا (با |)">
              <AdminInput
                value={fbAliases}
                placeholder="دایی | شهریار | Ali Daei"
                onChange={(e) => setFbAliases(e.target.value)}
              />
            </AdminLabel>
            <div className="grid grid-cols-2 gap-2">
              <AdminLabel label="ملیت">
                <AdminInput
                  value={fbNation}
                  placeholder="ایران"
                  onChange={(e) => setFbNation(e.target.value)}
                />
              </AdminLabel>
              <AdminLabel label="پست">
                <AdminInput
                  value={fbPos}
                  placeholder="مهاجم"
                  onChange={(e) => setFbPos(e.target.value)}
                />
              </AdminLabel>
            </div>
            <button
              type="button"
              className="text-[11px] font-bold text-secondary underline-offset-2 hover:underline"
              onClick={() => setShowFbAdvanced((v) => !v)}
            >
              {showFbAdvanced ? "بستن توضیح" : "توضیح کوتاه (اختیاری)"}
            </button>
            {showFbAdvanced ? (
              <AdminLabel label="توضیح کوتاه صفحه نتیجه">
                <AdminInput
                  value={fbBlurb}
                  onChange={(e) => setFbBlurb(e.target.value)}
                />
              </AdminLabel>
            ) : null}
            <AdminButton
              type="button"
              disabled={busy || !fbNameFa.trim()}
              onClick={() => void saveFootballer()}
            >
              ذخیره فوتبالیست
            </AdminButton>
          </AdminPanel>

          <AdminPanel className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black">بانک ({faNum(filteredFootballers.length)})</h2>
              <AdminInput
                className="!w-48"
                value={fbQuery}
                placeholder="جست‌وجوی نام…"
                onChange={(e) => setFbQuery(e.target.value)}
              />
            </div>
            <AdminList>
              {filteredFootballers.length === 0 ? (
                <AdminEmpty>فوتبالیستی پیدا نشد</AdminEmpty>
              ) : (
                filteredFootballers.map((f, i) => (
                  <AdminListItem key={f.id} first={i === 0} className="justify-between">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-text">{f.nameFa}</div>
                      <div className="text-[10px] font-bold text-secondary">
                        {[f.nameEn, f.nationalityFa, f.positionFa]
                          .filter(Boolean)
                          .join(" · ") || f.key}
                        {" · "}
                        معما {faNum(f.puzzleCount)}
                      </div>
                      {f.aliases.length ? (
                        <div className="mt-0.5 truncate text-[10px] text-secondary">
                          {f.aliases.join(" · ")}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <AdminBadge tone={f.isActive ? "ok" : "danger"}>
                        {f.isActive ? "فعال" : "خاموش"}
                      </AdminBadge>
                      <AdminButton
                        type="button"
                        variant="soft"
                        className="!px-2 !py-1 !text-[10px]"
                        onClick={() => {
                          pickFootballer(f);
                          setTab("puzzles");
                          setNotice(`«${f.nameFa}» برای معما انتخاب شد`);
                        }}
                      >
                        معما بساز
                      </AdminButton>
                    </div>
                  </AdminListItem>
                ))
              )}
            </AdminList>
          </AdminPanel>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
          <AdminPanel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black">
                  {puzzleId ? "ویرایش معما" : "معمای جدید"}
                </h2>
                {puzzleId ? (
                  <p className="text-[10px] font-bold text-secondary">
                    {published ? "منتشر" : "پیش‌نویس"} · v{faNum(
                      puzzles.find((p) => p.id === puzzleId)?.version ?? 1,
                    )}
                  </p>
                ) : null}
              </div>
              <div className="flex gap-2">
                <AdminButton type="button" variant="ghost" onClick={resetPuzzleForm}>
                  فرم خالی
                </AdminButton>
              </div>
            </div>

            {/* Player picker */}
            <div className="space-y-2 rounded-xl border border-border/45 bg-[#0f1824]/55 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-black text-secondary">فوتبالیست پاسخ *</span>
                <button
                  type="button"
                  className="text-[11px] font-black text-primary"
                  onClick={() => setShowQuickPlayer((v) => !v)}
                >
                  {showQuickPlayer ? "بستن افزودن سریع" : "+ افزودن سریع"}
                </button>
              </div>
              {selectedPlayer ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/35 bg-primary/10 px-3 py-2">
                  <div>
                    <div className="text-sm font-black text-text">{selectedPlayer.nameFa}</div>
                    <div className="text-[10px] font-bold text-secondary">
                      {[selectedPlayer.nameEn, selectedPlayer.nationalityFa, selectedPlayer.positionFa]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <AdminButton
                    type="button"
                    variant="ghost"
                    className="!px-2 !py-1 !text-[10px]"
                    onClick={() => {
                      setFootballerId("");
                      setPlayerPickQuery("");
                    }}
                  >
                    عوض کردن
                  </AdminButton>
                </div>
              ) : (
                <>
                  <AdminInput
                    value={playerPickQuery}
                    placeholder="جست‌وجو: مسی · دایی · CR7…"
                    onChange={(e) => setPlayerPickQuery(e.target.value)}
                  />
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-border/40">
                    {pickOptions.length === 0 ? (
                      <p className="px-3 py-4 text-center text-[11px] font-bold text-secondary">
                        پیدا نشد — از افزودن سریع استفاده کن
                      </p>
                    ) : (
                      pickOptions.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => pickFootballer(f)}
                          className="flex w-full items-center justify-between gap-2 border-b border-border/30 px-3 py-2 text-right last:border-0 hover:bg-primary/10"
                        >
                          <span className="text-xs font-black text-text">{f.nameFa}</span>
                          <span className="text-[10px] font-bold text-secondary">
                            {f.nameEn || f.nationalityFa || ""}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}

              {showQuickPlayer ? (
                <div className="space-y-2 rounded-lg border border-coin/30 bg-coin/5 p-2.5">
                  <p className="text-[10px] font-black text-coin">فوتبالیست جدید → انتخاب خودکار</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <AdminInput
                      value={fbNameFa}
                      placeholder="نام فارسی *"
                      onChange={(e) => setFbNameFa(e.target.value)}
                    />
                    <AdminInput
                      value={fbNameEn}
                      placeholder="نام انگلیسی"
                      onChange={(e) => setFbNameEn(e.target.value)}
                    />
                  </div>
                  <AdminInput
                    value={fbAliases}
                    placeholder="جایگزین با |"
                    onChange={(e) => setFbAliases(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <AdminInput
                      value={fbNation}
                      placeholder="ملیت"
                      onChange={(e) => setFbNation(e.target.value)}
                    />
                    <AdminInput
                      value={fbPos}
                      placeholder="پست"
                      onChange={(e) => setFbPos(e.target.value)}
                    />
                  </div>
                  <AdminButton
                    type="button"
                    variant="soft"
                    disabled={busy || !fbNameFa.trim()}
                    onClick={() => void saveFootballer({ selectAfter: true })}
                  >
                    ذخیره و انتخاب
                  </AdminButton>
                </div>
              ) : null}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <AdminLabel label="دسته">
                <AdminSelect
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                >
                  {MYSTERY_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.titleFa}
                    </option>
                  ))}
                </AdminSelect>
              </AdminLabel>
              <AdminLabel label="سختی معما">
                <AdminSelect
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                >
                  {DIFFS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </AdminSelect>
              </AdminLabel>
            </div>

            <button
              type="button"
              className="text-[11px] font-bold text-secondary underline-offset-2 hover:underline"
              onClick={() => setShowAdvanced((v) => !v)}
            >
              {showAdvanced ? "بستن تنظیمات پیشرفته" : "تنظیمات پیشرفته (عنوان / کلید)"}
            </button>
            {showAdvanced ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <AdminLabel label="عنوان داخلی">
                  <AdminInput
                    value={puzzleTitle}
                    onChange={(e) => setPuzzleTitle(e.target.value)}
                  />
                </AdminLabel>
                <AdminLabel label="کلید یکتا">
                  <AdminInput
                    value={puzzleKey}
                    placeholder="خودکار ساخته می‌شود"
                    onChange={(e) => setPuzzleKey(e.target.value)}
                  />
                </AdminLabel>
              </div>
            ) : null}

            {/* Compact clues */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-black text-secondary">
                  سرنخ‌ها · {faNum(clueFillCount)}/۵ پر شده
                </h3>
                <span className="text-[10px] font-bold text-secondary">
                  جوایز = آقای گل / پاس‌گل · لقب = اسم مستعار
                </span>
              </div>
              {clues.map((c, i) => (
                <div
                  key={c.order}
                  className="grid gap-2 rounded-xl border border-border/45 bg-[#0f1824]/45 p-2.5 sm:grid-cols-[auto_9.5rem_1fr_auto]"
                >
                  <div className="flex items-center gap-1 sm:flex-col sm:items-start">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-[11px] font-black text-primary">
                      {faNum(i + 1)}
                    </span>
                    <span className="text-[10px] font-bold text-secondary">
                      {faNum(c.baseScore)}
                    </span>
                  </div>
                  <AdminSelect
                    value={c.type}
                    onChange={(e) =>
                      updateClue(i, { type: e.target.value as MysteryClueType })
                    }
                  >
                    {MYSTERY_CLUE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {MYSTERY_CLUE_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </AdminSelect>
                  <AdminInput
                    value={c.textFa}
                    placeholder={CLUE_PLACEHOLDERS[i]}
                    onChange={(e) => updateClue(i, { textFa: e.target.value })}
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="بالا"
                      disabled={i === 0}
                      onClick={() => moveClue(i, -1)}
                      className="rounded-md border border-border/50 px-2 py-1 text-[10px] font-black text-secondary disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      title="پایین"
                      disabled={i === clues.length - 1}
                      onClick={() => moveClue(i, 1)}
                      className="rounded-md border border-border/50 px-2 py-1 text-[10px] font-black text-secondary disabled:opacity-30"
                    >
                      ↓
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border/35 pt-3">
              <AdminButton
                type="button"
                variant="ghost"
                disabled={busy || !footballerId}
                onClick={() => void savePuzzle()}
              >
                ذخیره پیش‌نویس
              </AdminButton>
              <AdminButton
                type="button"
                disabled={busy || !canPublish}
                onClick={() => void savePuzzle(true)}
              >
                انتشار
              </AdminButton>
              {puzzleId && published ? (
                <AdminButton
                  type="button"
                  variant="danger"
                  disabled={busy}
                  onClick={() => void savePuzzle(false)}
                >
                  لغو انتشار
                </AdminButton>
              ) : null}
              {!canPublish ? (
                <span className="text-[10px] font-bold text-secondary">
                  {!footballerId
                    ? "فوتبالیست انتخاب نشده"
                    : `${faNum(5 - clueFillCount)} سرنخ خالی مانده`}
                </span>
              ) : null}
            </div>

            {/* Live preview */}
            <div className="rounded-xl border border-border/40 bg-bg/30">
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-black text-secondary"
                onClick={() => setShowPreview((v) => !v)}
              >
                پیش‌نمایش بازیکن
                <span>{showPreview ? "▲" : "▼"}</span>
              </button>
              {showPreview ? (
                <div className="space-y-1.5 border-t border-border/30 px-3 pb-3 pt-2">
                  <p className="text-[10px] font-bold text-secondary">
                    {selectedPlayer
                      ? `پاسخ مخفی: ${selectedPlayer.nameFa}`
                      : "هنوز فوتبالیست انتخاب نشده"}
                  </p>
                  {clues.map((c, i) => (
                    <div
                      key={c.order}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                        c.textFa.trim()
                          ? "border border-primary/25 bg-primary/8 text-text"
                          : "border border-dashed border-border/40 text-secondary"
                      }`}
                    >
                      <span className="text-primary">{faNum(i + 1)}. </span>
                      {c.textFa.trim() || "— خالی —"}
                      <span className="mr-2 text-[9px] text-secondary">
                        ({MYSTERY_CLUE_TYPE_LABELS[c.type]} · {faNum(c.baseScore)})
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-2">
            <h2 className="text-sm font-black">لیست معماها</h2>
            <AdminInput
              value={listQuery}
              placeholder="جست‌وجو در معماها…"
              onChange={(e) => setListQuery(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "همه"],
                  ["published", "منتشر"],
                  ["draft", "پیش‌نویس"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPubFilter(id)}
                  className={`rounded-lg border px-2 py-1 text-[10px] font-black ${
                    pubFilter === id
                      ? "border-primary/50 bg-primary/15 text-primary"
                      : "border-border/50 text-secondary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <AdminSelect
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
            >
              <option value="">همه دسته‌ها</option>
              {MYSTERY_CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.titleFa}
                </option>
              ))}
            </AdminSelect>

            <div className="max-h-[36rem] overflow-y-auto">
              <AdminList>
                {filteredPuzzles.length === 0 ? (
                  <AdminEmpty>
                    {puzzles.length === 0
                      ? "هنوز معمایی نیست — از فرم بساز یا seed را اجرا کن"
                      : "با این فیلتر چیزی پیدا نشد"}
                  </AdminEmpty>
                ) : (
                  filteredPuzzles.map((p, i) => (
                    <AdminListItem
                      key={p.id}
                      first={i === 0}
                      className={`cursor-pointer transition hover:bg-primary/5 ${
                        puzzleId === p.id ? "!bg-primary/10" : ""
                      }`}
                    >
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-2 text-right"
                        onClick={() => editPuzzle(p)}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-text">
                            {p.footballer?.nameFa ?? p.titleFa ?? p.key}
                          </div>
                          <div className="text-[10px] font-bold text-secondary">
                            {MYSTERY_CATEGORIES.find((c) => c.slug === p.categorySlug)?.titleFa ??
                              p.categorySlug}{" "}
                            · {DIFFS.find((d) => d.value === p.difficulty)?.label ?? p.difficulty}
                          </div>
                        </div>
                        <AdminBadge tone={p.isPublished ? "ok" : "warn"}>
                          {p.isPublished ? "منتشر" : "پیش‌نویس"}
                        </AdminBadge>
                      </button>
                    </AdminListItem>
                  ))
                )}
              </AdminList>
            </div>
          </AdminPanel>
        </div>
      )}
    </div>
  );
}
