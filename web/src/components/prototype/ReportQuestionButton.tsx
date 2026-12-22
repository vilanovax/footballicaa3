"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FlagIcon } from "@/components/prototype/GameMarks";
import { QUESTION_REPORT_REASONS } from "@/lib/question-report-reasons";

type ReportQuestionButtonProps = {
  questionId: string | null | undefined;
  /** Reset panel when the arena advances to another question. */
  resetKey?: string | number;
  className?: string;
  /** Pause arena timer while the report sheet is open. */
  onOpenChange?: (open: boolean) => void;
  /** Corner flag on the question card; the sheet opens above the match. */
  compact?: boolean;
};

/**
 * In-quiz report control — pick a reason, optional note, then send.
 * Built for mid-match: compact, one-handed, resets per question.
 */
export function ReportQuestionButton({
  questionId,
  resetKey,
  className = "",
  onOpenChange,
  compact = false,
}: ReportQuestionButtonProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [mounted, setMounted] = useState(false);

  function setPanelOpen(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
  }

  function closePanel() {
    setPanelOpen(false);
    setPicked(null);
    setNote("");
    setMsg("");
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setOpen(false);
    onOpenChange?.(false);
    setBusy(false);
    setMsg("");
    setNote("");
    setPicked(null);
    setSent(false);
  }, [questionId, resetKey, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closePanel();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
    // closePanel is recreated each render; open is the only trigger we need.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!questionId) return null;

  async function submit() {
    if (busy || !picked || sent) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/questions/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId,
          reason: picked,
          note: note.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg(data.error || "گزارش ثبت نشد");
        return;
      }
      setSent(true);
      setPanelOpen(false);
      setNote("");
      setPicked(null);
      setMsg("");
    } catch {
      setMsg("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  const pickedMeta = QUESTION_REPORT_REASONS.find((r) => r.id === picked);
  const triggerLabel = sent ? "گزارش شد" : open ? "بستن گزارش" : "گزارش سؤال";

  const sheet =
    open && !sent && mounted
      ? createPortal(
          <div className="report-q-sheet">
            <button
              type="button"
              className="report-q-backdrop"
              aria-label="بستن گزارش"
              onClick={closePanel}
            />
            <div
              className="report-q-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-q-title"
            >
              <div className="report-q-sheet-head">
                <div>
                  <h2 id="report-q-title">گزارش سؤال</h2>
                  <p className="report-q-lead">
                    دلیل را انتخاب کن؛ توضیح اختیاری است، بعد بفرست
                  </p>
                </div>
                <button
                  type="button"
                  className="report-q-sheet-close"
                  onClick={closePanel}
                >
                  بستن
                </button>
              </div>

              <div className="report-q-reasons" role="group" aria-label="دلیل گزارش">
                {QUESTION_REPORT_REASONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={busy}
                    aria-pressed={picked === r.id}
                    className={`report-q-reason${r.group === "accuracy" ? " is-accuracy" : ""}${
                      picked === r.id ? " is-picked" : ""
                    }`}
                    onClick={() => setPicked(r.id)}
                  >
                    {r.shortFa}
                  </button>
                ))}
              </div>

              <label className="report-q-note">
                <span>توضیح اختیاری</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value.slice(0, 500))}
                  rows={3}
                  maxLength={500}
                  placeholder={
                    pickedMeta?.id === "wrong_answer"
                      ? "مثلاً گزینه درست باید گزینهٔ دیگر باشد…"
                      : "جزئیات کوتاه برای تیم محتوا…"
                  }
                  disabled={busy}
                />
              </label>

              {msg ? (
                <p className="report-q-msg is-err" role="alert">
                  {msg}
                </p>
              ) : null}

              <div className="report-q-actions">
                <button
                  type="button"
                  className="report-q-cancel"
                  disabled={busy}
                  onClick={closePanel}
                >
                  انصراف
                </button>
                <button
                  type="button"
                  className="report-q-send"
                  disabled={busy || !picked}
                  onClick={() => void submit()}
                >
                  {busy ? "…" : picked ? `ارسال · ${pickedMeta?.shortFa ?? ""}` : "اول دلیل را بزن"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div
      className={`report-q${compact ? " is-compact" : ""}${open ? " is-open" : ""}${sent ? " is-sent" : ""} ${className}`.trim()}
    >
      <div className="report-q-bar">
        <button
          type="button"
          className={`${compact ? "report-q-flag" : "report-q-trigger"}${open ? " is-open" : ""}${sent ? " is-sent" : ""}`}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={triggerLabel}
          disabled={sent}
          onClick={() => {
            if (sent) return;
            setMsg("");
            setPanelOpen(!open);
          }}
        >
          {compact ? (
            sent ? (
              "✓"
            ) : (
              <FlagIcon className="h-4 w-4" />
            )
          ) : sent ? (
            "گزارش شد"
          ) : open ? (
            "بستن"
          ) : (
            "گزارش سؤال"
          )}
        </button>
      </div>
      {sheet}
    </div>
  );
}
