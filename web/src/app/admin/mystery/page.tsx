"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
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
  "ملیت من … است.",
  "در پست … بازی کرده‌ام.",
  "سابقه بازی در … را دارم.",
  "آقای گل / بیشترین پاس‌گل …",
  "لقب من … است.",
];

function nationalityClue(nation: string) {
  return `ملیت من ${nation} است.`;
}
function positionClue(pos: string) {
  return `در پست ${pos} بازی کرده‌ام.`;
}
function nicknameClue(alias: string) {
  return `لقب من ${alias} است.`;
}

export default function AdminMysteryPage() {
  const [tab, setTab] = useState<Tab>("puzzles");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [footballers, setFootballers] = useState<Footballer[]>([]);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);

  const [fbQuery, setFbQuery] = useState("");
  const debouncedFbQuery = useDebouncedValue(fbQuery, 180);
  const [fbNameFa, setFbNameFa] = useState("");
  const [fbNameEn, setFbNameEn] = useState("");
  const [fbAliases, setFbAliases] = useState("");
  const [fbNation, setFbNation] = useState("");
  const [fbPos, setFbPos] = useState("");

  const [puzzleId, setPuzzleId] = useState<string | null>(null);
  const [puzzleKey, setPuzzleKey] = useState("");
  const [puzzleTitle, setPuzzleTitle] = useState("");
  const [footballerId, setFootballerId] = useState("");
  const [pickQ, setPickQ] = useState("");
  const debouncedPick = useDebouncedValue(pickQ, 120);
  const [pickOpen, setPickOpen] = useState(false);
  const pickWrapRef = useRef<HTMLDivElement>(null);
  const [categorySlug, setCategorySlug] = useState("world_football");
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [clues, setClues] = useState<MysteryClue[]>(emptyClueDrafts());
  const [published, setPublished] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [showQuick, setShowQuick] = useState(false);

  const [listQuery, setListQuery] = useState("");
  const debouncedListQuery = useDebouncedValue(listQuery, 180);
  const [pubFilter, setPubFilter] = useState<PubFilter>("all");
  const [catFilter, setCatFilter] = useState("");

  const selectedPlayer = useMemo(
    () => footballers.find((f) => f.id === footballerId) ?? null,
    [footballers, footballerId],
  );

  const pickOptions = useMemo(() => {
    const q = debouncedPick.trim().toLowerCase();
    const list = [...footballers].sort((a, b) => a.nameFa.localeCompare(b.nameFa, "fa"));
    if (!q) return list.slice(0, 8);
    return list
      .filter((f) =>
        [f.nameFa, f.nameEn ?? "", f.key, ...f.aliases].join(" ").toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [footballers, debouncedPick]);

  const filteredFootballers = useMemo(() => {
    const q = debouncedFbQuery.trim().toLowerCase();
    if (!q) return footballers;
    return footballers.filter((f) =>
      [f.nameFa, f.nameEn ?? "", f.key, ...f.aliases].join(" ").toLowerCase().includes(q),
    );
  }, [footballers, debouncedFbQuery]);

  const filteredPuzzles = useMemo(() => {
    const q = debouncedListQuery.trim().toLowerCase();
    return puzzles.filter((p) => {
      if (pubFilter === "published" && !p.isPublished) return false;
      if (pubFilter === "draft" && p.isPublished) return false;
      if (catFilter && p.categorySlug !== catFilter) return false;
      if (!q) return true;
      return [p.titleFa ?? "", p.key, p.footballer?.nameFa ?? "", p.footballer?.nameEn ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q);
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

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!pickWrapRef.current?.contains(e.target as Node)) setPickOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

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
    setPickQ("");
    setPickOpen(false);
    setCategorySlug("world_football");
    setDifficulty("MEDIUM");
    setClues(emptyClueDrafts());
    setPublished(false);
    setShowMore(false);
    setShowQuick(false);
    setError("");
    setNotice("");
  }

  function editPuzzle(p: Puzzle) {
    setPuzzleId(p.id);
    setPuzzleKey(p.key);
    setPuzzleTitle(p.titleFa ?? "");
    setFootballerId(p.footballerId);
    setPickQ("");
    setPickOpen(false);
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
    setShowQuick(false);
    setError("");
  }

  function applyPlayer(f: Footballer, fillBasics: boolean) {
    setFootballerId(f.id);
    setPickQ("");
    setPickOpen(false);
    if (!puzzleTitle.trim()) setPuzzleTitle(f.nameFa);
    if (fillBasics) {
      setClues((prev) => {
        const next = [...prev];
        if (f.nationalityFa && !next[0]?.textFa.trim()) {
          next[0] = {
            order: 1,
            type: "nationality",
            textFa: nationalityClue(f.nationalityFa),
            baseScore: 100,
          };
        }
        if (f.positionFa && !next[1]?.textFa.trim()) {
          next[1] = {
            order: 2,
            type: "position",
            textFa: positionClue(f.positionFa),
            baseScore: 80,
          };
        }
        const nick = f.aliases[0];
        if (nick && !next[4]?.textFa.trim()) {
          next[4] = {
            order: 5,
            type: "nickname",
            textFa: nicknameClue(nick),
            baseScore: 20,
          };
        }
        return next;
      });
    }
  }

  function fillFromPlayer() {
    if (!selectedPlayer) return;
    setClues((prev) => {
      const next = prev.map((c) => ({ ...c }));
      if (selectedPlayer.nationalityFa) {
        next[0] = {
          order: 1,
          type: "nationality",
          textFa: nationalityClue(selectedPlayer.nationalityFa),
          baseScore: 100,
        };
      }
      if (selectedPlayer.positionFa) {
        next[1] = {
          order: 2,
          type: "position",
          textFa: positionClue(selectedPlayer.positionFa),
          baseScore: 80,
        };
      }
      const nick = selectedPlayer.aliases[0];
      if (nick) {
        next[4] = {
          order: 5,
          type: "nickname",
          textFa: nicknameClue(nick),
          baseScore: 20,
        };
      }
      return next;
    });
    setNotice("سرنخ‌های پایه از پروفایل فوتبالیست پر شد — باشگاه/جایزه را دستی کامل کن");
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

  async function saveFootballer(selectAfter?: boolean) {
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
          }),
        },
      );
      setNotice(`«${data.footballer.nameFa}» ذخیره شد`);
      setFbNameFa("");
      setFbNameEn("");
      setFbAliases("");
      setFbNation("");
      setFbPos("");
      await load();
      if (selectAfter) {
        applyPlayer(data.footballer, true);
        setShowQuick(false);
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
      setPickOpen(true);
      return;
    }
    if (publish && clueFillCount < 5) {
      setError(`برای انتشار ${faNum(5 - clueFillCount)} سرنخ خالی مانده`);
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
      setNotice(publish ? "منتشر شد ✓" : "پیش‌نویس ذخیره شد");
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
        <AdminPageHeader title="من کی هستم؟" subtitle="ساخت معما" />
        <AdminSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="من کی هستم؟"
        subtitle="فوتبالیست · ۵ سرنخ · انتشار"
        action={
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
              بازیکن <span className="font-black text-primary">{faNum(stats.players)}</span>
            </span>
            <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
              معما <span className="font-black text-text">{faNum(stats.puzzles)}</span>
            </span>
            <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
              منتشر <span className="font-black text-primary">{faNum(stats.published)}</span>
            </span>
            <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
              پیش‌نویس <span className="font-black text-coin">{faNum(stats.drafts)}</span>
            </span>
          </div>
        }
      />

      <AdminError message={error} />
      <AdminSuccess message={notice} />

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex gap-0.5 overflow-x-auto rounded-xl border border-border/50 bg-[#121c2a] p-0.5">
          {(
            [
              { id: "puzzles" as const, label: "معماها" },
              { id: "footballers" as const, label: "فوتبالیست‌ها" },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black transition ${
                tab === t.id
                  ? "bg-primary text-bg"
                  : "text-secondary hover:bg-elevated/40 hover:text-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setLoading(true);
            void load()
              .catch((e) => setError(e instanceof Error ? e.message : "خطا"))
              .finally(() => setLoading(false));
          }}
          className="rounded-lg border border-border/50 px-2.5 py-1.5 text-[10px] font-black text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
        >
          تازه‌سازی
        </button>
        {tab === "puzzles" ? (
          <button
            type="button"
            onClick={resetPuzzleForm}
            className="rounded-lg bg-primary/15 px-2.5 py-1.5 text-[10px] font-black text-primary transition hover:bg-primary/25"
          >
            + معما
          </button>
        ) : null}
      </div>

      {tab === "footballers" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <AdminPanel className="!p-3 space-y-2">
            <h2 className="text-sm font-black">فوتبالیست جدید</h2>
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
              <AdminInput
                value={fbAliases}
                placeholder="لقب‌ها با |"
                className="sm:col-span-2"
                onChange={(e) => setFbAliases(e.target.value)}
              />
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
              disabled={busy || !fbNameFa.trim()}
              onClick={() => void saveFootballer()}
            >
              ذخیره
            </AdminButton>
          </AdminPanel>
          <AdminPanel className="!p-3 space-y-2">
            <AdminInput
              value={fbQuery}
              placeholder="جست‌وجو…"
              onChange={(e) => setFbQuery(e.target.value)}
            />
            <div className="max-h-[28rem] overflow-y-auto">
              <AdminList>
                {filteredFootballers.length === 0 ? (
                  <AdminEmpty>چیزی نیست</AdminEmpty>
                ) : (
                  filteredFootballers.map((f, i) => (
                    <AdminListItem key={f.id} first={i === 0} className="!py-2 justify-between">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black">{f.nameFa}</div>
                        <div className="truncate text-[10px] font-bold text-secondary">
                          {[f.nameEn, f.nationalityFa, f.positionFa].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <AdminButton
                        type="button"
                        variant="soft"
                        className="!px-2 !py-1 !text-[10px]"
                        onClick={() => {
                          applyPlayer(f, true);
                          setTab("puzzles");
                        }}
                      >
                        معما
                      </AdminButton>
                    </AdminListItem>
                  ))
                )}
              </AdminList>
            </div>
          </AdminPanel>
        </div>
      ) : (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
          {/* Editor */}
          <AdminPanel className="!p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black">
                {puzzleId ? "ویرایش معما" : "معمای جدید"}
                {selectedPlayer ? (
                  <span className="mr-2 text-[11px] font-bold text-primary">
                    · {selectedPlayer.nameFa}
                  </span>
                ) : null}
              </h2>
              <span className="text-[10px] font-bold tabular-nums text-secondary">
                سرنخ {faNum(clueFillCount)}/۵
              </span>
            </div>

            {/* Compact player pick */}
            <div ref={pickWrapRef} className="relative space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black text-secondary">پاسخ *</span>
                {selectedPlayer ? (
                  <div className="inline-flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-black text-text">
                        {selectedPlayer.nameFa}
                      </div>
                      <div className="truncate text-[10px] text-secondary">
                        {[selectedPlayer.nameEn, selectedPlayer.nationalityFa, selectedPlayer.positionFa]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="shrink-0 text-[10px] font-black text-secondary hover:text-danger"
                      onClick={() => {
                        setFootballerId("");
                        setPickOpen(true);
                      }}
                    >
                      عوض کن
                    </button>
                  </div>
                ) : (
                  <AdminInput
                    className="!flex-1"
                    value={pickQ}
                    placeholder="جست‌وجوی فوتبالیست…"
                    onFocus={() => setPickOpen(true)}
                    onChange={(e) => {
                      setPickQ(e.target.value);
                      setPickOpen(true);
                    }}
                  />
                )}
                <button
                  type="button"
                  className="text-[10px] font-black text-coin"
                  onClick={() => setShowQuick((v) => !v)}
                >
                  {showQuick ? "بستن" : "+ بازیکن"}
                </button>
                {selectedPlayer ? (
                  <button
                    type="button"
                    className="text-[10px] font-black text-primary"
                    onClick={fillFromPlayer}
                  >
                    پر کردن پایه
                  </button>
                ) : null}
              </div>

              {pickOpen && !selectedPlayer ? (
                <div className="absolute z-20 mt-0.5 max-h-52 w-full overflow-y-auto rounded-xl border border-border/60 bg-[#0f1824] shadow-xl">
                  {pickOptions.length === 0 ? (
                    <p className="px-3 py-3 text-center text-[11px] font-bold text-secondary">
                      پیدا نشد — از «+ بازیکن» بساز
                    </p>
                  ) : (
                    pickOptions.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className="flex w-full items-center justify-between gap-2 border-b border-border/25 px-3 py-2 text-right last:border-0 hover:bg-primary/15"
                        onClick={() => applyPlayer(f, true)}
                      >
                        <span className="text-xs font-black text-text">{f.nameFa}</span>
                        <span className="truncate text-[10px] text-secondary">
                          {f.nameEn || f.nationalityFa || ""}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              ) : null}

              {showQuick ? (
                <div className="grid gap-1.5 rounded-lg border border-coin/30 bg-coin/5 p-2 sm:grid-cols-2">
                  <AdminInput
                    value={fbNameFa}
                    placeholder="نام فارسی *"
                    onChange={(e) => setFbNameFa(e.target.value)}
                  />
                  <AdminInput
                    value={fbNameEn}
                    placeholder="انگلیسی"
                    onChange={(e) => setFbNameEn(e.target.value)}
                  />
                  <AdminInput
                    value={fbAliases}
                    placeholder="لقب |"
                    className="sm:col-span-2"
                    onChange={(e) => setFbAliases(e.target.value)}
                  />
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
                  <AdminButton
                    type="button"
                    variant="soft"
                    className="sm:col-span-2 !py-1.5"
                    disabled={busy || !fbNameFa.trim()}
                    onClick={() => void saveFootballer(true)}
                  >
                    ذخیره و انتخاب
                  </AdminButton>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2">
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
            </div>

            {/* Dense clue table */}
            <div className="overflow-hidden rounded-xl border border-border/50">
              <div className="grid grid-cols-[2rem_7.5rem_1fr_3rem] gap-0 border-b border-border/40 bg-[#0c1420] px-2 py-1.5 text-[9px] font-black text-secondary">
                <span>#</span>
                <span>نوع</span>
                <span>متن سرنخ</span>
                <span></span>
              </div>
              {clues.map((c, i) => (
                <div
                  key={c.order}
                  className={`grid grid-cols-[2rem_7.5rem_1fr_3rem] items-center gap-1 border-b border-border/25 px-2 py-1.5 last:border-0 ${
                    c.textFa.trim() ? "bg-[#0f1824]/40" : "bg-transparent"
                  }`}
                >
                  <div className="text-center">
                    <div className="text-[11px] font-black text-primary">{faNum(i + 1)}</div>
                    <div className="text-[8px] font-bold text-secondary">{faNum(c.baseScore)}</div>
                  </div>
                  <AdminSelect
                    className="!rounded-lg !px-1.5 !py-1 !text-[11px]"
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
                    className="!rounded-lg !px-2 !py-1.5 !text-[12px]"
                    value={c.textFa}
                    placeholder={CLUE_PLACEHOLDERS[i]}
                    onChange={(e) => updateClue(i, { textFa: e.target.value })}
                  />
                  <div className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => moveClue(i, -1)}
                      className="rounded border border-border/40 text-[9px] leading-none text-secondary disabled:opacity-25"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === 4}
                      onClick={() => moveClue(i, 1)}
                      className="rounded border border-border/40 text-[9px] leading-none text-secondary disabled:opacity-25"
                    >
                      ↓
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="text-[10px] font-bold text-secondary hover:text-text"
              onClick={() => setShowMore((v) => !v)}
            >
              {showMore ? "− پیشرفته" : "+ پیشرفته (عنوان / کلید)"}
            </button>
            {showMore ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <AdminLabel label="عنوان">
                  <AdminInput
                    value={puzzleTitle}
                    onChange={(e) => setPuzzleTitle(e.target.value)}
                  />
                </AdminLabel>
                <AdminLabel label="کلید">
                  <AdminInput
                    value={puzzleKey}
                    placeholder="خودکار"
                    onChange={(e) => setPuzzleKey(e.target.value)}
                  />
                </AdminLabel>
              </div>
            ) : null}

            {/* Actions */}
            <div className="sticky bottom-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-border/50 bg-[#121c2a]/95 px-3 py-2 backdrop-blur">
              <AdminButton
                type="button"
                variant="ghost"
                className="!py-1.5 !text-xs"
                disabled={busy || !footballerId}
                onClick={() => void savePuzzle()}
              >
                پیش‌نویس
              </AdminButton>
              <AdminButton
                type="button"
                className="!py-1.5 !text-xs"
                disabled={busy || !canPublish}
                onClick={() => void savePuzzle(true)}
              >
                انتشار
              </AdminButton>
              {puzzleId && published ? (
                <AdminButton
                  type="button"
                  variant="danger"
                  className="!py-1.5 !text-xs"
                  disabled={busy}
                  onClick={() => void savePuzzle(false)}
                >
                  لغو انتشار
                </AdminButton>
              ) : null}
              <span className="text-[10px] font-bold text-secondary">
                {!footballerId
                  ? "فوتبالیست انتخاب نشده"
                  : clueFillCount < 5
                    ? `${faNum(5 - clueFillCount)} سرنخ خالی`
                    : "آماده انتشار"}
              </span>
            </div>
          </AdminPanel>

          {/* Side list */}
          <AdminPanel className="!p-3 space-y-2 xl:sticky xl:top-3">
            <h2 className="text-sm font-black">معماها ({faNum(filteredPuzzles.length)})</h2>
            <AdminInput
              value={listQuery}
              placeholder="جست‌وجو…"
              onChange={(e) => setListQuery(e.target.value)}
            />
            <div className="flex flex-wrap gap-1">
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
                  className={`rounded-md border px-1.5 py-0.5 text-[9px] font-black ${
                    pubFilter === id
                      ? "border-primary/50 bg-primary/15 text-primary"
                      : "border-border/40 text-secondary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <AdminSelect
              className="!py-1.5 !text-[11px]"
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
            <div className="max-h-[min(70vh,36rem)] overflow-y-auto">
              <AdminList>
                {filteredPuzzles.length === 0 ? (
                  <AdminEmpty>معمایی نیست</AdminEmpty>
                ) : (
                  filteredPuzzles.map((p, i) => (
                    <AdminListItem
                      key={p.id}
                      first={i === 0}
                      className={`!py-2 cursor-pointer hover:bg-primary/5 ${
                        puzzleId === p.id ? "!bg-primary/10" : ""
                      }`}
                    >
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-2 text-right"
                        onClick={() => editPuzzle(p)}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-black text-text">
                            {p.footballer?.nameFa ?? p.titleFa ?? p.key}
                          </div>
                          <div className="truncate text-[9px] font-bold text-secondary">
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
