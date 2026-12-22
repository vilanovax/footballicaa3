"use client";

import { useEffect, useState } from "react";
import { FlagIcon } from "@/components/prototype/GameMarks";
import { QUESTION_REPORT_REASONS } from "@/lib/question-reports";

type ReportQuestionButtonProps = {
  questionId: string | null | undefined;
  /** Reset panel when the arena advances to another question. */
  resetKey?: string | number;
  className?: string;
  /** Pause arena timer while the report sheet is open. */
  onOpenChange?: (open: boolean) => void;
  /** Corner flag on the question card; the sheet still opens in flow. */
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

  function setPanelOpen(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
  }

  useEffect(() => {
    setOpen(false);
    onOpenChange?.(false);
    setBusy(false);
    setMsg("");
    setNote("");
    setPicked(null);
    setSent(false);
  }, [questionId, resetKey, onOpenChange]);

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
      setMsg("ثبت شد — تیم محتوا می‌بیند");
    } catch {
      setMsg("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  const pickedMeta = QUESTION_REPORT_REASONS.find((r) => r.id === picked);

  const triggerLabel = sent ? "گزارش شد" : open ? "بستن گزارش" : "گزارش سؤال";

  return (
    <div
      className={`report-q${compact ? " is-compact" : ""}${open ? " is-open" : ""}${sent ? " is-sent" : ""}${msg ? " has-msg" : ""} ${className}`.trim()}
    >
      <div className="report-q-bar">
        <button
          type="button"
          className={`${compact ? "report-q-flag" : "report-q-trigger"}${open ? " is-open" : ""}${sent ? " is-sent" : ""}`}
          aria-expanded={open}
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
        {msg ? (
          <span
            className={`report-q-msg${msg.includes("ثبت") ? " is-ok" : " is-err"}`}
            role="status"
          >
            {msg}
          </span>
        ) : null}
      </div>

      {open && !sent ? (
        <div className="report-q-panel" role="dialog" aria-label="گزارش سؤال">
          <p className="report-q-lead">
            دلیل را انتخاب کن؛ توضیح اختیاری است، بعد بفرست
          </p>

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
              rows={2}
              maxLength={500}
              placeholder={
                pickedMeta?.id === "wrong_answer"
                  ? "مثلاً گزینه درست باید B باشد…"
                  : "جزئیات کوتاه برای تیم محتوا…"
              }
              disabled={busy}
            />
          </label>

          <div className="report-q-actions">
            <button
              type="button"
              className="report-q-cancel"
              disabled={busy}
              onClick={() => {
                setPanelOpen(false);
                setPicked(null);
                setNote("");
                setMsg("");
              }}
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
      ) : null}
    </div>
  );
}
