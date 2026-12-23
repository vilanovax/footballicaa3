"use client";

import { useState } from "react";

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.insetInlineStart = "0";
    area.style.top = "0";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export function InviteCodeTicket({
  code,
  compact = false,
}: {
  code: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onCopy() {
    const ok = await copyText(code);
    setFailed(!ok);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 1600);
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => void onCopy()}
        className="invite-code-strip"
        aria-label={copied ? "کد دعوت کپی شد" : "کپی کد دعوت"}
      >
        <span className="invite-code-strip-label">کد دعوت</span>
        <span className="invite-code-strip-code" dir="ltr">
          {code}
        </span>
        <span className="invite-code-strip-action">
          {copied ? "کپی شد" : failed ? "کپی نشد" : "کپی"}
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void onCopy()}
        className="waiting-ticket w-full text-start transition active:scale-[0.99]"
      >
        <div className="min-w-0">
          <div className="text-[9px] font-black text-coin">کد دعوت دوست</div>
          <div
            className="mt-0.5 font-display text-[22px] font-black tracking-[0.18em] text-text"
            dir="ltr"
          >
            {code}
          </div>
          <div className="mt-0.5 text-[9px] font-bold text-secondary">
            خصوصی · فقط با همین کد وارد می‌شود
          </div>
        </div>
        <span className="shrink-0 rounded-lg border border-primary/40 bg-primary/15 px-2.5 py-1.5 text-[11px] font-black text-primary">
          {copied ? "کپی شد" : "کپی کد"}
        </span>
      </button>
      {failed ? (
        <p role="alert" className="text-center text-[11px] font-bold text-danger">
          کپی خودکار نشد · همین کد را دستی بفرست
        </p>
      ) : null}
    </div>
  );
}
