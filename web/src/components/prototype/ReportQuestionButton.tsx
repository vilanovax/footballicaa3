"use client";

import { useEffect, useState } from "react";
import { QUESTION_REPORT_REASONS } from "@/lib/question-reports";

type ReportQuestionButtonProps = {
  questionId: string | null | undefined;
  /** Reset panel when the arena advances to another question. */
  resetKey?: string | number;
  className?: string;
};

/**
 * In-quiz report control — players flag wrong/outdated/typo content for the team.
 */
export function ReportQuestionButton({
  questionId,
  resetKey,
  className = "",
}: ReportQuestionButtonProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    setOpen(false);
    setBusy(false);
    setMsg("");
    setNote("");
    setPicked(null);
  }, [questionId, resetKey]);

  if (!questionId) return null;

  async function submit(reason: string) {
    if (busy) return;
    setBusy(true);
    setPicked(reason);
    setMsg("");
    try {
      const res = await fetch("/api/questions/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId,
          reason,
          note: note.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg(data.error || "گزارش ثبت نشد");
        return;
      }
      setMsg("گزارش ثبت شد — تیم محتوا بررسی می‌کند");
      setOpen(false);
      setNote("");
      setPicked(null);
    } catch {
      setMsg("اتصال برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`report-q ${className}`.trim()}>
      <div className="report-q-bar">
        <button
          type="button"
          className={`report-q-trigger${open ? " is-open" : ""}`}
          aria-expanded={open}
          onClick={() => {
            setMsg("");
            setOpen((v) => !v);
          }}
        >
          گزارش سؤال
        </button>
        {msg ? (
          <span
            className={`report-q-msg${msg.includes("ثبت شد") ? " is-ok" : " is-err"}`}
            role="status"
          >
            {msg}
          </span>
        ) : null}
      </div>

      {open ? (
        <div className="report-q-panel" role="dialog" aria-label="گزارش سؤال">
          <p className="report-q-lead">
            مشکل سؤال را بگو تا تیم محتوا درستی‌اش را چک کند
          </p>

          <div className="report-q-reasons" role="group" aria-label="دلیل گزارش">
            {QUESTION_REPORT_REASONS.map((r) => (
              <button
                key={r.id}
                type="button"
                disabled={busy}
                className={`report-q-reason${r.group === "accuracy" ? " is-accuracy" : ""}${
                  picked === r.id ? " is-picked" : ""
                }`}
                onClick={() => void submit(r.id)}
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
              placeholder="مثلاً گزینه درست باید B باشد…"
              disabled={busy}
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
