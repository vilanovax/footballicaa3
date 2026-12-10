"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminInput,
  AdminPageHeader,
  AdminPanel,
  AdminSkeleton,
} from "@/components/admin/adminUi";

type Answer = { canonical: string; aliases: string[] };
type BoardDetail = {
  id: string;
  key: string;
  titleFa: string;
  locale: string;
  isPublished: boolean;
  rowLabels: string[];
  colLabels: string[];
  cells: Answer[][];
};
type BoardListItem = {
  id: string;
  key: string;
  titleFa: string;
  isPublished: boolean;
  updatedAt: string;
};

function blankCells(): Answer[][] {
  return Array.from({ length: 9 }, () => [{ canonical: "", aliases: [] }]);
}

function cellsToText(cells: Answer[][]): string[] {
  return cells.map((answers) =>
    answers
      .filter((a) => a.canonical.trim())
      .map((a) => [a.canonical, ...a.aliases].filter(Boolean).join(" | "))
      .join("\n"),
  );
}

function textToCells(lines: string[]): Answer[][] {
  return lines.map((block) =>
    block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [canonical, ...aliases] = line.split("|").map((p) => p.trim());
        return { canonical: canonical ?? "", aliases: aliases.filter(Boolean) };
      }),
  );
}

export default function AdminGridsPage() {
  const [list, setList] = useState<BoardListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [keyName, setKeyName] = useState("");
  const [titleFa, setTitleFa] = useState("");
  const [locale, setLocale] = useState("fa");
  const [published, setPublished] = useState(false);
  const [rows, setRows] = useState(["", "", ""]);
  const [cols, setCols] = useState(["", "", ""]);
  const [cellText, setCellText] = useState<string[]>(Array(9).fill(""));
  const [previewCell, setPreviewCell] = useState(0);
  const [previewName, setPreviewName] = useState("");
  const [previewCall, setPreviewCall] = useState("");

  const loadList = useCallback(async () => {
    const res = await fetch("/api/admin/grids");
    const data = (await res.json()) as { ok?: boolean; error?: string; boards?: BoardListItem[] };
    if (!res.ok || !data.ok) {
      setError(data.error || "بارگذاری فهرست ناموفق");
      return;
    }
    setList(data.boards ?? []);
  }, []);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await loadList();
      setLoading(false);
    })();
  }, [loadList]);

  function applyBoard(board: BoardDetail) {
    setBoardId(board.id);
    setKeyName(board.key);
    setTitleFa(board.titleFa);
    setLocale(board.locale);
    setPublished(board.isPublished);
    setRows(board.rowLabels.length === 3 ? board.rowLabels : ["", "", ""]);
    setCols(board.colLabels.length === 3 ? board.colLabels : ["", "", ""]);
    const texts = cellsToText(board.cells.length === 9 ? board.cells : blankCells());
    setCellText(texts);
    setPreviewCall("");
  }

  function startNew() {
    setBoardId(null);
    setKeyName("");
    setTitleFa("");
    setLocale("fa");
    setPublished(false);
    setRows(["", "", ""]);
    setCols(["", "", ""]);
    setCellText(Array(9).fill(""));
    setNotice("");
    setError("");
    setPreviewCall("");
  }

  async function openBoard(id: string) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/admin/grids?id=${id}`);
    const data = (await res.json()) as { ok?: boolean; error?: string; board?: BoardDetail };
    if (!res.ok || !data.ok || !data.board) {
      setError(data.error || "جدول باز نشد");
      return;
    }
    applyBoard(data.board);
  }

  async function save() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        id: boardId,
        key: keyName,
        titleFa,
        locale,
        isPublished: published,
        rowLabels: rows,
        colLabels: cols,
        cells: textToCells(cellText),
      };
      const res = await fetch("/api/admin/grids", {
        method: boardId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        warning?: string | null;
        board?: BoardDetail;
      };
      if (!res.ok || !data.ok || !data.board) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      applyBoard(data.board);
      setNotice(data.warning ? `پیش‌نویس ذخیره شد. ${data.warning}` : "ذخیره شد");
      await loadList();
    } finally {
      setBusy(false);
    }
  }

  async function preview() {
    if (!boardId) {
      setPreviewCall("اول جدول را ذخیره کن");
      return;
    }
    setPreviewCall("");
    const res = await fetch("/api/admin/grids/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ boardId, cellIndex: previewCell, name: previewName }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string; call?: string };
    setPreviewCall(data.call || data.error || "امتحان ناموفق");
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="جدول‌ها"
        subtitle="هر جدول ۹ خانه است. هر خط یک فوتبالیست؛ نام‌های جایگزین بعد از | می‌آیند. انتشار فقط با حداقل سه نام در هر خانه."
        action={
          <AdminButton type="button" onClick={startNew}>
            جدول جدید
          </AdminButton>
        }
      />
      {error ? <AdminError message={error} /> : null}
      {notice ? <p className="text-xs font-bold text-primary">{notice}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <AdminPanel className="space-y-2 !p-3">
          {loading ? <AdminSkeleton /> : null}
          {!loading && list.length === 0 ? <AdminEmpty>هنوز جدولی نیست</AdminEmpty> : null}
          {list.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void openBoard(item.id)}
              className={`w-full rounded-xl border px-3 py-2 text-right ${
                item.id === boardId ? "border-primary/50 bg-primary/10" : "border-border/40"
              }`}
            >
              <div className="text-sm font-black text-text">{item.titleFa}</div>
              <div className="text-[10px] font-bold text-secondary">
                {item.key} · {item.isPublished ? "منتشر" : "پیش‌نویس"}
              </div>
            </button>
          ))}
        </AdminPanel>

        <AdminPanel className="space-y-4 !p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-secondary">کلید</span>
              <AdminInput value={keyName} disabled={Boolean(boardId)} onChange={(e) => setKeyName(e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-secondary">عنوان داخلی</span>
              <AdminInput value={titleFa} onChange={(e) => setTitleFa(e.target.value)} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-secondary">ستون‌ها</span>
              {cols.map((col, i) => (
                <AdminInput
                  key={`c${i}`}
                  value={col}
                  placeholder={`ستون ${i + 1}`}
                  onChange={(e) => setCols(cols.map((v, idx) => (idx === i ? e.target.value : v)))}
                />
              ))}
            </div>
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-secondary">ردیف‌ها</span>
              {rows.map((row, i) => (
                <AdminInput
                  key={`r${i}`}
                  value={row}
                  placeholder={`ردیف ${i + 1}`}
                  onChange={(e) => setRows(rows.map((v, idx) => (idx === i ? e.target.value : v)))}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-[72px_1fr_1fr_1fr] gap-2">
            <div />
            {cols.map((col, i) => (
              <div key={`h${i}`} className="truncate text-center text-[11px] font-black text-secondary">
                {col || `ستون ${i + 1}`}
              </div>
            ))}
            {rows.map((row, r) => (
              <div key={`row${r}`} className="contents">
                <div className="flex items-center text-[11px] font-black text-secondary">{row || `ردیف ${r + 1}`}</div>
                {[0, 1, 2].map((c) => {
                  const index = r * 3 + c;
                  return (
                    <textarea
                      key={index}
                      value={cellText[index] ?? ""}
                      onChange={(e) =>
                        setCellText(cellText.map((v, i) => (i === index ? e.target.value : v)))
                      }
                      rows={5}
                      className="w-full rounded-xl border border-border/50 bg-[#0f1824] p-2 text-[11px] font-bold text-text"
                      placeholder={"نام اصلی | نام جایگزین"}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm font-black text-text">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
            منتشر شود و وارد مسابقهٔ دو نفره بشود
          </label>

          <div className="flex flex-wrap gap-2">
            <AdminButton type="button" disabled={busy} onClick={() => void save()}>
              {busy ? "در حال ذخیره" : "ذخیره"}
            </AdminButton>
          </div>

          <div className="space-y-2 rounded-xl border border-border/40 p-3">
            <span className="text-[11px] font-bold text-secondary">پیش‌نمایش جواب — ذخیره نمی‌شود</span>
            <div className="flex flex-wrap gap-2">
              <select
                value={previewCell}
                onChange={(e) => setPreviewCell(Number(e.target.value))}
                className="rounded-xl border border-border/50 bg-[#0f1824] px-2 py-2 text-xs font-bold text-text"
              >
                {Array.from({ length: 9 }, (_, i) => (
                  <option key={i} value={i}>
                    خانه {i + 1}
                  </option>
                ))}
              </select>
              <AdminInput
                value={previewName}
                placeholder="نام فوتبالیست"
                onChange={(e) => setPreviewName(e.target.value)}
              />
              <AdminButton type="button" onClick={() => void preview()}>
                امتحان
              </AdminButton>
            </div>
            {previewCall ? <p className="text-xs font-black text-text">{previewCall}</p> : null}
          </div>
        </AdminPanel>
      </div>
    </div>
  );
}
