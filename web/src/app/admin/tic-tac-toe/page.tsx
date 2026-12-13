"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminError,
  AdminInput,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  faNum,
} from "@/components/admin/adminUi";
import { adminGet, invalidateAdminCache, peekAdminCache } from "@/lib/admin-client";

type Club = { id: string; key: string; titleFa: string; pairCount?: number };
type Answer = { canonical: string; aliases: string[] };
type Pair = {
  id: string;
  clubA: Club;
  clubB: Club;
  answerCount: number;
  ready: boolean;
  answers: Answer[];
};
type BoardListItem = {
  id: string;
  key: string;
  titleFa: string;
  isPublished: boolean;
  rowLabels: string[];
  colLabels: string[];
};
type BoardDetail = {
  id: string;
  key: string;
  titleFa: string;
  isPublished: boolean;
  rowClubIds: string[];
  colClubIds: string[];
  rowLabels: string[];
  colLabels: string[];
  cellCounts: number[];
  publishError: string | null;
};

type Tab = "pairs" | "boards";

function answersToText(answers: Answer[]) {
  return answers
    .filter((a) => a.canonical.trim())
    .map((a) => [a.canonical, ...a.aliases].filter(Boolean).join(" | "))
    .join("\n");
}

type XoClubsRes = { ok?: boolean; clubs?: Club[]; error?: string };
type XoPairsRes = { ok?: boolean; pairs?: Pair[]; error?: string };
type XoBoardsRes = { ok?: boolean; boards?: BoardListItem[]; error?: string };
type XoPairDetailRes = { ok?: boolean; pair?: Pair; error?: string };
type XoBoardDetailRes = { ok?: boolean; board?: BoardDetail; error?: string };

const XO_CLUBS = "/api/admin/tic-tac-toe/clubs";
const XO_PAIRS = "/api/admin/tic-tac-toe/pairs";
const XO_BOARDS = "/api/admin/tic-tac-toe";

export default function AdminTicTacToePage() {
  const clubsBoot = peekAdminCache<XoClubsRes>(XO_CLUBS);
  const pairsBoot = peekAdminCache<XoPairsRes>(XO_PAIRS);
  const boardsBoot = peekAdminCache<XoBoardsRes>(XO_BOARDS);
  const [tab, setTab] = useState<Tab>("pairs");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(
    !clubsBoot?.clubs && !pairsBoot?.pairs && !boardsBoot?.boards,
  );
  const [busy, setBusy] = useState(false);

  const [clubs, setClubs] = useState<Club[]>(clubsBoot?.clubs ?? []);
  const [pairs, setPairs] = useState<Pair[]>(pairsBoot?.pairs ?? []);
  const [pairId, setPairId] = useState<string | null>(null);
  const [clubAId, setClubAId] = useState("");
  const [clubBId, setClubBId] = useState("");
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [playerName, setPlayerName] = useState("");
  const [playerAlias, setPlayerAlias] = useState("");
  const [newClubName, setNewClubName] = useState("");
  const [pairQuery, setPairQuery] = useState("");
  const [previewName, setPreviewName] = useState("");
  const [previewCall, setPreviewCall] = useState("");

  const [boards, setBoards] = useState<BoardListItem[]>(boardsBoot?.boards ?? []);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [boardKey, setBoardKey] = useState("");
  const [boardTitle, setBoardTitle] = useState("");
  const [published, setPublished] = useState(false);
  const [rowClubIds, setRowClubIds] = useState(["", "", ""]);
  const [colClubIds, setColClubIds] = useState(["", "", ""]);
  const [cellCounts, setCellCounts] = useState<number[]>(Array(9).fill(0));
  const [publishError, setPublishError] = useState<string | null>(null);
  const [cellPreview, setCellPreview] = useState<{ title: string; names: string[] } | null>(null);

  const clubOptions = useMemo(
    () => [...clubs].sort((a, b) => a.titleFa.localeCompare(b.titleFa, "fa")),
    [clubs],
  );

  const clubTitle = useCallback(
    (id: string) => clubs.find((c) => c.id === id)?.titleFa ?? "",
    [clubs],
  );

  const loadClubs = useCallback(async (bust = false) => {
    const cached = peekAdminCache<XoClubsRes>(XO_CLUBS);
    if (cached?.clubs && !bust) setClubs(cached.clubs);
    const data = await adminGet<XoClubsRes>(XO_CLUBS, {
      bust: bust || Boolean(cached),
    });
    if (!data.ok) throw new Error(data.error || "باشگاه‌ها بار نشد");
    setClubs(data.clubs ?? []);
    return data.clubs ?? [];
  }, []);

  const loadPairs = useCallback(async (q = "", bust = false) => {
    const url = `${XO_PAIRS}${q ? `?q=${encodeURIComponent(q)}` : ""}`;
    const cached = peekAdminCache<XoPairsRes>(url);
    if (cached?.pairs && !bust) setPairs(cached.pairs);
    const data = await adminGet<XoPairsRes>(url, {
      bust: bust || Boolean(cached),
    });
    if (!data.ok) throw new Error(data.error || "جفت‌ها بار نشد");
    setPairs(data.pairs ?? []);
    return data.pairs ?? [];
  }, []);

  const loadBoards = useCallback(async (bust = false) => {
    const cached = peekAdminCache<XoBoardsRes>(XO_BOARDS);
    if (cached?.boards && !bust) setBoards(cached.boards);
    const data = await adminGet<XoBoardsRes>(XO_BOARDS, {
      bust: bust || Boolean(cached),
    });
    if (!data.ok) throw new Error(data.error || "جداول بار نشد");
    setBoards(data.boards ?? []);
    return data.boards ?? [];
  }, []);

  const openPair = useCallback(async (id: string) => {
    const url = `${XO_PAIRS}?id=${id}`;
    const cached = peekAdminCache<XoPairDetailRes>(url);
    const data = cached?.pair
      ? cached
      : await adminGet<XoPairDetailRes>(url, { bust: Boolean(cached) });
    if (!data.ok || !data.pair) {
      setError(data.error || "جفت باز نشد");
      return;
    }
    setPairId(data.pair.id);
    setClubAId(data.pair.clubA.id);
    setClubBId(data.pair.clubB.id);
    setAnswers(data.pair.answers);
    setPlayerName("");
    setPlayerAlias("");
    setPreviewCall("");
    setNotice("");
    setError("");
  }, []);

  const openBoard = useCallback(async (id: string) => {
    const url = `${XO_BOARDS}?id=${id}`;
    const cached = peekAdminCache<XoBoardDetailRes>(url);
    const data = cached?.board
      ? cached
      : await adminGet<XoBoardDetailRes>(url, { bust: Boolean(cached) });
    if (!data.ok || !data.board) {
      setError(data.error || "جدول باز نشد");
      return;
    }
    const b = data.board;
    setBoardId(b.id);
    setBoardKey(b.key);
    setBoardTitle(b.titleFa);
    setPublished(b.isPublished);
    setRowClubIds(b.rowClubIds.length === 3 ? b.rowClubIds : ["", "", ""]);
    setColClubIds(b.colClubIds.length === 3 ? b.colClubIds : ["", "", ""]);
    setCellCounts(b.cellCounts ?? Array(9).fill(0));
    setPublishError(b.publishError);
    setCellPreview(null);
  }, []);

  useEffect(() => {
    void (async () => {
      const hasBoot =
        Boolean(clubsBoot?.clubs) || Boolean(pairsBoot?.pairs) || Boolean(boardsBoot?.boards);
      if (!hasBoot) setLoading(true);
      setError("");
      try {
        await loadClubs();
        const pairRows = await loadPairs();
        const boardRows = await loadBoards();
        if (pairRows[0] && !pairId) await openPair(pairRows[0].id);
        if (boardRows[0] && !boardId) await openBoard(boardRows[0].id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "بارگذاری ناموفق");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadBoards, loadClubs, loadPairs, openBoard, openPair]);

  function startNewPair() {
    setPairId(null);
    setClubAId("");
    setClubBId("");
    setAnswers([]);
    setPlayerName("");
    setPlayerAlias("");
    setNotice("");
    setError("");
    setPreviewCall("");
  }

  function startNewBoard() {
    setBoardId(null);
    setBoardKey("");
    setBoardTitle("");
    setPublished(false);
    setRowClubIds(["", "", ""]);
    setColClubIds(["", "", ""]);
    setCellCounts(Array(9).fill(0));
    setPublishError(null);
    setCellPreview(null);
    setNotice("");
    setError("");
  }

  function addPlayer() {
    const canonical = playerName.trim();
    if (!canonical) return;
    const aliases = playerAlias
      .split("|")
      .map((part) => part.trim())
      .filter(Boolean);
    if (answers.some((a) => a.canonical === canonical)) {
      setError("این نام از قبل در لیست هست");
      return;
    }
    setAnswers((prev) => [...prev, { canonical, aliases }]);
    setPlayerName("");
    setPlayerAlias("");
    setError("");
  }

  function removePlayer(index: number) {
    setAnswers((prev) => prev.filter((_, i) => i !== index));
  }

  async function createClub() {
    const titleFa = newClubName.trim();
    if (!titleFa) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/tic-tac-toe/clubs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleFa }),
      });
      const data = (await res.json()) as { ok?: boolean; club?: Club; error?: string };
      if (!res.ok || !data.ok || !data.club) {
        setError(data.error || "ساخت باشگاه ناموفق");
        return;
      }
      setNewClubName("");
      invalidateAdminCache(XO_CLUBS);
      await loadClubs(true);
      if (!clubAId) setClubAId(data.club.id);
      else if (!clubBId) setClubBId(data.club.id);
      setNotice(`باشگاه «${data.club.titleFa}» اضافه شد`);
    } finally {
      setBusy(false);
    }
  }

  async function savePair() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/tic-tac-toe/pairs", {
        method: pairId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: pairId,
          clubAId,
          clubBId,
          answersText: answersToText(answers),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        pair?: Pair;
        warning?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.pair) {
        setError(data.error || "ذخیره جفت ناموفق");
        return;
      }
      invalidateAdminCache(XO_PAIRS);
      setPairId(data.pair.id);
      setClubAId(data.pair.clubA.id);
      setClubBId(data.pair.clubB.id);
      setAnswers(data.pair.answers);
      setNotice(data.warning || "جفت ذخیره شد");
      await loadPairs(pairQuery, true);
    } finally {
      setBusy(false);
    }
  }

  async function previewPair() {
    if (!pairId && !(clubAId && clubBId)) {
      setPreviewCall("اول دو باشگاه را انتخاب کن");
      return;
    }
    const res = await fetch("/api/admin/tic-tac-toe/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        pairId ? { pairId, name: previewName } : { clubAId, clubBId, name: previewName },
      ),
    });
    const data = (await res.json()) as { call?: string; error?: string };
    setPreviewCall(data.call || data.error || "امتحان ناموفق");
  }

  async function saveBoard() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/tic-tac-toe", {
        method: boardId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: boardId,
          key: boardKey,
          titleFa: boardTitle,
          isPublished: published,
          rowClubIds,
          colClubIds,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        board?: BoardDetail;
        warning?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.board) {
        setError(data.error || "ذخیره جدول ناموفق");
        return;
      }
      invalidateAdminCache(XO_BOARDS);
      await openBoard(data.board.id);
      setNotice(data.warning || "جدول ذخیره شد");
      await loadBoards(true);
    } finally {
      setBusy(false);
    }
  }

  async function refreshBoardCounts(nextRows = rowClubIds, nextCols = colClubIds) {
    if (nextRows.some((id) => !id) || nextCols.some((id) => !id)) {
      setCellCounts(Array(9).fill(0));
      setPublishError(null);
      return;
    }
    const counts: number[] = [];
    let firstGap: string | null = null;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const res = await fetch(
          `/api/admin/tic-tac-toe/pairs?clubAId=${nextRows[r]}&clubBId=${nextCols[c]}`,
        );
        const data = (await res.json()) as { pair?: Pair | null };
        const n = data.pair?.answerCount ?? 0;
        counts.push(n);
        if (!firstGap && n < 3) {
          firstGap = `${clubTitle(nextRows[r]!)} × ${clubTitle(nextCols[c]!)}: حداقل ۳ فوتبالیست لازم است`;
        }
      }
    }
    setCellCounts(counts);
    setPublishError(firstGap);
  }

  async function showCell(index: number) {
    const rowId = rowClubIds[Math.floor(index / 3)];
    const colId = colClubIds[index % 3];
    if (!rowId || !colId) {
      setCellPreview(null);
      return;
    }
    const res = await fetch(
      `/api/admin/tic-tac-toe/pairs?clubAId=${rowId}&clubBId=${colId}`,
    );
    const data = (await res.json()) as { pair?: Pair | null };
    setCellPreview({
      title: `${clubTitle(rowId)} × ${clubTitle(colId)}`,
      names: data.pair ? data.pair.answers.map((a) => a.canonical) : [],
    });
  }

  const pairLabel = (p: Pair) => `${p.clubA.titleFa} × ${p.clubB.titleFa}`;
  const editorTitle =
    clubAId && clubBId
      ? `${clubTitle(clubAId)} × ${clubTitle(clubBId)}`
      : pairId
        ? "ویرایش جفت"
        : "جفت جدید";
  const readyPairs = pairs.filter((p) => p.ready).length;

  return (
    <div className="space-y-3">
      <AdminPageHeader
        title="TicTacToe"
        subtitle="جفت باشگاه بساز و فوتبالیست‌های مشترک را اضافه کن. جدول فقط از همین جفت‌ها ساخته می‌شود."
        action={
          <div className="flex gap-2">
            <AdminButton
              type="button"
              variant={tab === "pairs" ? "primary" : "ghost"}
              onClick={() => setTab("pairs")}
            >
              جفت‌ها
            </AdminButton>
            <AdminButton
              type="button"
              variant={tab === "boards" ? "primary" : "ghost"}
              onClick={() => setTab("boards")}
            >
              جداول
            </AdminButton>
          </div>
        }
      />
      {error ? <AdminError message={error} /> : null}
      {notice ? <p className="text-xs font-bold text-primary">{notice}</p> : null}
      {loading ? <AdminSkeleton rows={4} /> : null}

      {!loading && tab === "pairs" ? (
        <div className="grid gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
          <AdminPanel className="!space-y-3 !p-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[11px] font-black text-secondary">بانک جفت‌ها</span>
              <AdminBadge tone="info">
                {faNum(readyPairs)}/{faNum(pairs.length)} آماده
              </AdminBadge>
            </div>
            <div className="flex gap-2">
              <AdminInput
                value={pairQuery}
                placeholder="باشگاه یا بازیکن"
                onChange={(e) => setPairQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void loadPairs(pairQuery);
                }}
              />
              <AdminButton type="button" variant="soft" onClick={() => void loadPairs(pairQuery)}>
                بگرد
              </AdminButton>
            </div>
            <AdminButton type="button" className="w-full" onClick={startNewPair}>
              جفت جدید
            </AdminButton>
            <div className="max-h-[32rem] space-y-1 overflow-y-auto pr-1">
              {pairs.length === 0 ? (
                <p className="px-2 py-8 text-center text-xs font-bold text-secondary">
                  هنوز جفتی نیست
                </p>
              ) : null}
              {pairs.map((p) => {
                const active = p.id === pairId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void openPair(p.id)}
                    className={`w-full rounded-xl border px-3 py-2 text-right transition ${
                      active
                        ? "border-primary/50 bg-primary/10"
                        : "border-border/40 bg-[#0f1824]/50 hover:border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-black text-text">{pairLabel(p)}</div>
                        <div className="mt-0.5 text-[10px] font-bold text-secondary">
                          {faNum(p.answerCount)} فوتبالیست
                        </div>
                      </div>
                      <AdminBadge tone={p.ready ? "ok" : "warn"}>
                        {p.ready ? "آماده" : "ناقص"}
                      </AdminBadge>
                    </div>
                  </button>
                );
              })}
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-4 !p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-text">{editorTitle}</h2>
                <p className="mt-0.5 text-[11px] font-bold text-secondary">
                  حداقل ۳ فوتبالیست برای استفاده در جدول لازم است · الان {faNum(answers.length)}
                </p>
              </div>
              <AdminBadge tone={answers.length >= 3 ? "ok" : "warn"}>
                {answers.length >= 3 ? "قابل انتشار در جدول" : "هنوز ناقص"}
              </AdminBadge>
            </div>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <div className="space-y-1">
                <div className="text-[10px] font-black text-secondary">باشگاه اول</div>
                <AdminSelect
                  value={clubAId}
                  disabled={Boolean(pairId)}
                  onChange={(e) => setClubAId(e.target.value)}
                >
                  <option value="">انتخاب کن</option>
                  {clubOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.titleFa}
                    </option>
                  ))}
                </AdminSelect>
              </div>
              <div className="flex items-end justify-center pb-2 text-sm font-black text-secondary">
                ×
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-black text-secondary">باشگاه دوم</div>
                <AdminSelect
                  value={clubBId}
                  disabled={Boolean(pairId)}
                  onChange={(e) => setClubBId(e.target.value)}
                >
                  <option value="">انتخاب کن</option>
                  {clubOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.titleFa}
                    </option>
                  ))}
                </AdminSelect>
              </div>
            </div>

            <div className="rounded-xl border border-border/40 bg-[#0f1824]/45 p-3">
              <div className="mb-2 text-[10px] font-black text-secondary">اگر باشگاه در لیست نیست</div>
              <div className="flex flex-wrap gap-2">
                <AdminInput
                  value={newClubName}
                  placeholder="نام باشگاه"
                  className="!w-48"
                  onChange={(e) => setNewClubName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void createClub();
                  }}
                />
                <AdminButton type="button" variant="soft" disabled={busy} onClick={() => void createClub()}>
                  افزودن باشگاه
                </AdminButton>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-text">فوتبالیست‌های مشترک</h3>
                <span className="text-[10px] font-bold text-secondary">
                  نام جایگزین اختیاری است
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-[1.2fr_1fr_auto]">
                <AdminInput
                  value={playerName}
                  placeholder="نام فوتبالیست"
                  onChange={(e) => setPlayerName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addPlayer();
                  }}
                />
                <AdminInput
                  value={playerAlias}
                  placeholder="جایگزین · با | جدا کن"
                  onChange={(e) => setPlayerAlias(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addPlayer();
                  }}
                />
                <AdminButton type="button" variant="soft" onClick={addPlayer}>
                  افزودن
                </AdminButton>
              </div>

              {answers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border/50 px-3 py-8 text-center text-xs font-bold text-secondary">
                  هنوز فوتبالیستی اضافه نشده
                </div>
              ) : (
                <ul className="overflow-hidden rounded-2xl border border-border/50 bg-[#121c2a]">
                  {answers.map((answer, index) => (
                    <li
                      key={`${answer.canonical}-${index}`}
                      className={`flex items-center justify-between gap-3 px-3 py-2.5 ${
                        index === 0 ? "" : "border-t border-border/35"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black text-text">{answer.canonical}</div>
                        {answer.aliases.length ? (
                          <div className="mt-0.5 truncate text-[10px] font-bold text-secondary">
                            {answer.aliases.join(" · ")}
                          </div>
                        ) : null}
                      </div>
                      <AdminButton
                        type="button"
                        variant="danger"
                        className="!px-2.5 !py-1.5 text-xs"
                        onClick={() => removePlayer(index)}
                      >
                        حذف
                      </AdminButton>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border/35 pt-3">
              <AdminButton type="button" disabled={busy || !clubAId || !clubBId} onClick={() => void savePair()}>
                {busy ? "در حال ذخیره" : "ذخیره جفت"}
              </AdminButton>
              <AdminInput
                value={previewName}
                placeholder="امتحان نام"
                className="!w-40"
                onChange={(e) => setPreviewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void previewPair();
                }}
              />
              <AdminButton type="button" variant="ghost" onClick={() => void previewPair()}>
                امتحان
              </AdminButton>
              {previewCall ? (
                <AdminBadge tone={previewCall.includes("قبول") ? "ok" : "danger"}>
                  {previewCall}
                </AdminBadge>
              ) : null}
            </div>
          </AdminPanel>
        </div>
      ) : null}

      {!loading && tab === "boards" ? (
        <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
          <AdminPanel className="!space-y-3 !p-3">
            <AdminButton type="button" className="w-full" onClick={startNewBoard}>
              جدول جدید
            </AdminButton>
            <div className="max-h-[28rem] space-y-1.5 overflow-y-auto pr-1">
              {boards.length === 0 ? (
                <p className="px-2 py-8 text-center text-xs font-bold text-secondary">
                  هنوز جدولی نیست
                </p>
              ) : null}
              {boards.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => void openBoard(b.id)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-right transition ${
                    b.id === boardId
                      ? "border-primary/50 bg-primary/10"
                      : "border-border/40 bg-[#0f1824]/50 hover:border-border"
                  }`}
                >
                  <div className="truncate text-sm font-black text-text">{b.titleFa}</div>
                  <div className="mt-1 line-clamp-2 text-[10px] font-bold leading-4 text-secondary">
                    {(b.rowLabels ?? []).join(" · ")}
                    {" → "}
                    {(b.colLabels ?? []).join(" · ")}
                  </div>
                  <div className="mt-1.5">
                    <AdminBadge tone={b.isPublished ? "ok" : "muted"}>
                      {b.isPublished ? "منتشر" : "پیش‌نویس"}
                    </AdminBadge>
                  </div>
                </button>
              ))}
            </div>
          </AdminPanel>

          <AdminPanel className="space-y-4 !p-4">
            <div>
              <h2 className="text-base font-black text-text">
                {boardId ? boardTitle || "ویرایش جدول" : "جدول جدید"}
              </h2>
              <p className="mt-0.5 text-[11px] font-bold text-secondary">
                سه باشگاه برای ردیف و سه باشگاه برای ستون انتخاب کن. خانه‌ها از بانک جفت پر می‌شوند.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <AdminInput
                value={boardKey}
                disabled={Boolean(boardId)}
                placeholder="کلید"
                onChange={(e) => setBoardKey(e.target.value)}
              />
              <AdminInput
                value={boardTitle}
                placeholder="عنوان داخلی"
                onChange={(e) => setBoardTitle(e.target.value)}
              />
            </div>

            <div dir="rtl" className="grid grid-cols-[7.5rem_repeat(3,minmax(0,1fr))] gap-1.5">
              <div />
              {colClubIds.map((id, index) => (
                <AdminSelect
                  key={`col-${index}`}
                  value={id}
                  className="!px-2 !py-1.5 text-xs font-black"
                  onChange={(e) => {
                    const next = colClubIds.map((v, i) => (i === index ? e.target.value : v));
                    setColClubIds(next);
                    void refreshBoardCounts(rowClubIds, next);
                  }}
                >
                  <option value="">{`ستون ${index + 1}`}</option>
                  {clubOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.titleFa}
                    </option>
                  ))}
                </AdminSelect>
              ))}
              {rowClubIds.map((rowId, rowIndex) => (
                <div key={`row-${rowIndex}`} className="contents">
                  <AdminSelect
                    value={rowId}
                    className="!px-2 !py-1.5 text-xs font-black"
                    onChange={(e) => {
                      const next = rowClubIds.map((v, i) => (i === rowIndex ? e.target.value : v));
                      setRowClubIds(next);
                      void refreshBoardCounts(next, colClubIds);
                    }}
                  >
                    <option value="">{`ردیف ${rowIndex + 1}`}</option>
                    {clubOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.titleFa}
                      </option>
                    ))}
                  </AdminSelect>
                  {[0, 1, 2].map((colIndex) => {
                    const index = rowIndex * 3 + colIndex;
                    const count = cellCounts[index] ?? 0;
                    const rowName = clubTitle(rowId);
                    const colName = clubTitle(colClubIds[colIndex] ?? "");
                    const ready = count >= 3;
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => void showCell(index)}
                        className={`flex min-h-[4.75rem] flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center transition ${
                          ready
                            ? "border-primary/35 bg-primary/10 hover:border-primary/55"
                            : "border-border/50 bg-[#0f1824] hover:border-border"
                        }`}
                      >
                        <span className="line-clamp-2 text-[10px] font-black leading-4 text-text">
                          {rowName && colName ? `${rowName} × ${colName}` : `خانه ${faNum(index + 1)}`}
                        </span>
                        <span
                          className={`mt-1.5 text-[10px] font-black ${
                            ready ? "text-primary" : "text-secondary"
                          }`}
                        >
                          {faNum(count)} نام
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            {cellPreview ? (
              <div className="rounded-xl border border-border/40 bg-[#0f1824]/60 p-3">
                <div className="text-xs font-black text-text">{cellPreview.title}</div>
                {cellPreview.names.length ? (
                  <p className="mt-1 text-[11px] font-bold leading-6 text-secondary">
                    {cellPreview.names.join(" · ")}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] font-bold text-rose-300">
                    این جفت در بانک نیست. از تب جفت‌ها بساز.
                  </p>
                )}
              </div>
            ) : null}

            {publishError ? <p className="text-xs font-bold text-rose-300">{publishError}</p> : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-border/35 pt-3">
              <label className="flex items-center gap-2 text-xs font-black text-text">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                />
                منتشر برای دوئل
              </label>
              <AdminButton type="button" disabled={busy} onClick={() => void saveBoard()}>
                {busy ? "در حال ذخیره" : "ذخیره جدول"}
              </AdminButton>
            </div>
          </AdminPanel>
        </div>
      ) : null}
    </div>
  );
}
