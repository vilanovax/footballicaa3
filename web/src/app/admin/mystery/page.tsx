"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminInput,
  AdminLabel,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";
import {
  BASE_SCORES,
  MYSTERY_CATEGORIES,
  MYSTERY_CLUE_TYPES,
  MYSTERY_CLUE_TYPE_LABELS,
  emptyClueDrafts,
  type MysteryClue,
  type MysteryClueType,
} from "@/lib/mystery";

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

type Tab = "footballers" | "puzzles";

const DIFFS = ["EASY", "MEDIUM", "HARD", "EXPERT", "LEGENDARY"] as const;

export default function AdminMysteryPage() {
  const [tab, setTab] = useState<Tab>("puzzles");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [footballers, setFootballers] = useState<Footballer[]>([]);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);

  const [fbNameFa, setFbNameFa] = useState("");
  const [fbNameEn, setFbNameEn] = useState("");
  const [fbAliases, setFbAliases] = useState("");
  const [fbNation, setFbNation] = useState("");
  const [fbPos, setFbPos] = useState("");
  const [fbBlurb, setFbBlurb] = useState("");
  const [fbKey, setFbKey] = useState("");

  const [puzzleId, setPuzzleId] = useState<string | null>(null);
  const [puzzleKey, setPuzzleKey] = useState("");
  const [puzzleTitle, setPuzzleTitle] = useState("");
  const [footballerId, setFootballerId] = useState("");
  const [categorySlug, setCategorySlug] = useState("world_football");
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [clues, setClues] = useState<MysteryClue[]>(emptyClueDrafts());
  const [published, setPublished] = useState(false);

  const footballerOptions = useMemo(
    () => [...footballers].sort((a, b) => a.nameFa.localeCompare(b.nameFa, "fa")),
    [footballers],
  );

  const load = useCallback(async () => {
    setError("");
    const [fbRes, pzRes] = await Promise.all([
      fetch("/api/admin/mystery/footballers"),
      fetch("/api/admin/mystery/puzzles"),
    ]);
    const fbData = (await fbRes.json()) as {
      ok?: boolean;
      footballers?: Footballer[];
      error?: string;
    };
    const pzData = (await pzRes.json()) as {
      ok?: boolean;
      puzzles?: Puzzle[];
      error?: string;
    };
    if (!fbRes.ok || !fbData.ok) throw new Error(fbData.error || "فوتبالیست‌ها بار نشد");
    if (!pzRes.ok || !pzData.ok) throw new Error(pzData.error || "معماها بار نشد");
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
    setFootballerId(footballers[0]?.id ?? "");
    setCategorySlug("world_football");
    setDifficulty("MEDIUM");
    setClues(emptyClueDrafts());
    setPublished(false);
  }

  function editPuzzle(p: Puzzle) {
    setPuzzleId(p.id);
    setPuzzleKey(p.key);
    setPuzzleTitle(p.titleFa ?? "");
    setFootballerId(p.footballerId);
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
  }

  async function saveFootballer() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/mystery/footballers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: fbKey || undefined,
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
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "ذخیره نشد");
      setNotice("فوتبالیست ذخیره شد");
      setFbNameFa("");
      setFbNameEn("");
      setFbAliases("");
      setFbNation("");
      setFbPos("");
      setFbBlurb("");
      setFbKey("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function savePuzzle(publish?: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        id: puzzleId ?? undefined,
        key: puzzleKey || undefined,
        footballerId,
        titleFa: puzzleTitle || undefined,
        categorySlug,
        difficulty,
        clues,
        publish: publish === true ? true : publish === false ? false : published,
        unpublish: publish === false,
      };
      const res = await fetch("/api/admin/mystery/puzzles", {
        method: puzzleId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; puzzle?: Puzzle };
      if (!res.ok || !data.ok) throw new Error(data.error || "ذخیره نشد");
      setNotice(publish ? "معما منتشر شد" : "معما ذخیره شد");
      if (data.puzzle) editPuzzle(data.puzzle);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  function updateClue(i: number, patch: Partial<MysteryClue>) {
    setClues((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, ...patch, order: idx + 1 } : c)),
    );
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
        subtitle="فوتبالیست‌ها · سرنخ‌ها (جایزه، لقب، رکورد، …) · انتشار معما"
      />

      <AdminError message={error} />
      <AdminSuccess message={notice} />

      <div className="flex flex-wrap gap-2">
        <AdminButton
          type="button"
          variant={tab === "puzzles" ? "primary" : "ghost"}
          onClick={() => setTab("puzzles")}
        >
          معماها ({faNum(puzzles.length)})
        </AdminButton>
        <AdminButton
          type="button"
          variant={tab === "footballers" ? "primary" : "ghost"}
          onClick={() => setTab("footballers")}
        >
          فوتبالیست‌ها ({faNum(footballers.length)})
        </AdminButton>
        <AdminButton type="button" variant="ghost" onClick={() => void load()}>
          تازه‌سازی
        </AdminButton>
      </div>

      {tab === "footballers" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <AdminPanel className="space-y-3">
            <h2 className="text-sm font-black">فوتبالیست جدید</h2>
            <AdminLabel label="نام فارسی">
              <AdminInput value={fbNameFa} onChange={(e) => setFbNameFa(e.target.value)} />
            </AdminLabel>
            <AdminLabel label="نام انگلیسی">
              <AdminInput value={fbNameEn} onChange={(e) => setFbNameEn(e.target.value)} />
            </AdminLabel>
            <AdminLabel label="جایگزین‌ها (با | جدا کن)">
              <AdminInput
                value={fbAliases}
                placeholder="لقب · املا · نام کوتاه"
                onChange={(e) => setFbAliases(e.target.value)}
              />
            </AdminLabel>
            <div className="grid grid-cols-2 gap-2">
              <AdminLabel label="ملیت">
                <AdminInput value={fbNation} onChange={(e) => setFbNation(e.target.value)} />
              </AdminLabel>
              <AdminLabel label="پست">
                <AdminInput value={fbPos} onChange={(e) => setFbPos(e.target.value)} />
              </AdminLabel>
            </div>
            <AdminLabel label="کلید یکتا (اختیاری)">
              <AdminInput value={fbKey} onChange={(e) => setFbKey(e.target.value)} />
            </AdminLabel>
            <AdminLabel label="توضیح کوتاه">
              <AdminInput value={fbBlurb} onChange={(e) => setFbBlurb(e.target.value)} />
            </AdminLabel>
            <AdminButton
              type="button"
              disabled={busy || !fbNameFa.trim()}
              onClick={() => void saveFootballer()}
            >
              ذخیره فوتبالیست
            </AdminButton>
          </AdminPanel>

          <AdminPanel className="space-y-2">
            <h2 className="text-sm font-black">بانک ({faNum(footballers.length)})</h2>
            <div className="max-h-[28rem] space-y-2 overflow-y-auto">
              {footballers.map((f) => (
                <div
                  key={f.id}
                  className="rounded-xl border border-border/50 bg-bg/40 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-text">{f.nameFa}</span>
                    <AdminBadge tone={f.isActive ? "ok" : "danger"}>
                      {f.isActive ? "فعال" : "خاموش"}
                    </AdminBadge>
                  </div>
                  <p className="mt-0.5 text-[10px] font-bold text-secondary">
                    {f.nameEn || "—"} · {f.nationalityFa || "—"} · {f.positionFa || "—"} · معما{" "}
                    {faNum(f.puzzleCount)}
                  </p>
                  {f.aliases.length ? (
                    <p className="mt-1 text-[10px] text-secondary">{f.aliases.join(" · ")}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </AdminPanel>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
          <AdminPanel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black">
                {puzzleId ? "ویرایش معما" : "معمای جدید"}
              </h2>
              <AdminButton type="button" variant="ghost" onClick={resetPuzzleForm}>
                فرم خالی
              </AdminButton>
            </div>

            <AdminLabel label="فوتبالیست پاسخ">
              <AdminSelect
                value={footballerId}
                onChange={(e) => setFootballerId(e.target.value)}
              >
                <option value="">انتخاب کن…</option>
                {footballerOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nameFa}
                    {f.nameEn ? ` · ${f.nameEn}` : ""}
                  </option>
                ))}
              </AdminSelect>
            </AdminLabel>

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
              <AdminLabel label="سختی">
                <AdminSelect
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                >
                  {DIFFS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </AdminSelect>
              </AdminLabel>
            </div>

            <AdminLabel label="عنوان داخلی (اختیاری)">
              <AdminInput value={puzzleTitle} onChange={(e) => setPuzzleTitle(e.target.value)} />
            </AdminLabel>
            <AdminLabel label="کلید (اختیاری)">
              <AdminInput value={puzzleKey} onChange={(e) => setPuzzleKey(e.target.value)} />
            </AdminLabel>

            <div className="space-y-3">
              <p className="text-[11px] font-bold text-secondary">
                ۵ سرنخ از مبهم به واضح — نوع «جوایز» برای آقای گل / بیشترین پاس‌گل و «لقب» برای
                القاب فوتبالی
              </p>
              {clues.map((c, i) => (
                <div
                  key={c.order}
                  className="space-y-2 rounded-xl border border-border/50 bg-bg/35 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black">
                      سرنخ {faNum(i + 1)} · {faNum(c.baseScore)} امتیاز
                    </span>
                    <AdminSelect
                      className="!w-auto min-w-[10rem]"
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
                  </div>
                  <AdminInput
                    value={c.textFa}
                    placeholder={
                      i === 3
                        ? "مثال: آقای گل لیگ برتر ۲۰۰۹ بوده‌ام"
                        : "متن سرنخ به فارسی"
                    }
                    onChange={(e) => updateClue(i, { textFa: e.target.value })}
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <AdminButton
                type="button"
                disabled={busy || !footballerId}
                onClick={() => void savePuzzle()}
              >
                ذخیره پیش‌نویس
              </AdminButton>
              <AdminButton
                type="button"
                disabled={busy || !footballerId}
                onClick={() => void savePuzzle(true)}
              >
                انتشار
              </AdminButton>
              {puzzleId && published ? (
                <AdminButton
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void savePuzzle(false)}
                >
                  لغو انتشار
                </AdminButton>
              ) : null}
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-2">
            <h2 className="text-sm font-black">لیست معماها</h2>
            <div className="max-h-[40rem] space-y-2 overflow-y-auto">
              {puzzles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => editPuzzle(p)}
                  className={`w-full rounded-xl border px-3 py-2 text-right transition ${
                    puzzleId === p.id
                      ? "border-primary/50 bg-primary/10"
                      : "border-border/50 bg-bg/35 hover:border-border"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-text">
                      {p.footballer?.nameFa ?? p.key}
                    </span>
                    <AdminBadge tone={p.isPublished ? "ok" : "warn"}>
                      {p.isPublished ? "منتشر" : "پیش‌نویس"}
                    </AdminBadge>
                  </div>
                  <p className="mt-0.5 text-[10px] font-bold text-secondary">
                    {MYSTERY_CATEGORIES.find((c) => c.slug === p.categorySlug)?.titleFa ??
                      p.categorySlug}{" "}
                    · {p.difficulty} · v{faNum(p.version)}
                  </p>
                </button>
              ))}
              {!puzzles.length ? (
                <p className="text-xs font-bold text-secondary">
                  هنوز معمایی نیست — از seed یا فرم بساز
                </p>
              ) : null}
            </div>
          </AdminPanel>
        </div>
      )}
    </div>
  );
}
