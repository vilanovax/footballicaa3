"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AVATAR_OPTIONS } from "@/lib/avatars";
import { PlayerAvatar } from "./PlayerAvatar";
import { EmeraldButton } from "./ui";

export type ProfileEditValues = {
  displayName: string;
  username: string;
  avatarKey: string | null;
};

export function ProfileEditSheet({
  open,
  initial,
  busy,
  error,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: ProfileEditValues;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (values: ProfileEditValues) => void;
}) {
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [username, setUsername] = useState(initial.username.replace(/^@/, ""));
  const [avatarKey, setAvatarKey] = useState<string | null>(initial.avatarKey);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setDisplayName(initial.displayName);
    setUsername(initial.username.replace(/^@/, ""));
    setAvatarKey(initial.avatarKey);
  }, [open, initial.displayName, initial.username, initial.avatarKey]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const usernameError = useMemo(() => {
    const user = username.trim().replace(/^@/, "");
    if (!user) return null;
    if (!/^[a-zA-Z0-9._]+$/.test(user)) {
      return "فقط حرف انگلیسی، عدد، . و _";
    }
    if (user.length < 3 || user.length > 20) {
      return "نام کاربری ۳ تا ۲۰ کاراکتر";
    }
    return null;
  }, [username]);

  const canSave = useMemo(() => {
    const nameOk = displayName.trim().length >= 2 && displayName.trim().length <= 24;
    return nameOk && !usernameError && !busy;
  }, [displayName, usernameError, busy]);

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="بستن"
        className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-edit-title"
        className="relative z-10 flex max-h-[min(88dvh,720px)] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-border/60 bg-[#101925] shadow-[0_-12px_40px_rgba(0,0,0,0.45)] sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-border/45 px-4 py-3">
          <div>
            <h2 id="profile-edit-title" className="text-sm font-black text-text">
              ویرایش پروفایل
            </h2>
            <p className="text-[10px] font-bold text-secondary">نام، یوزرنیم و آواتار</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border/50 px-2.5 py-1.5 text-[11px] font-black text-secondary"
          >
            بستن
          </button>
        </div>

        <div className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <div className="flex items-center gap-3 rounded-2xl border border-border/45 bg-bg/35 p-3">
            <PlayerAvatar name={displayName || "ف"} avatarKey={avatarKey} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-black text-text">
                {displayName.trim() || "نام نمایشی"}
              </div>
              <div className="truncate text-[11px] font-bold text-primary">
                {username.trim() ? `@${username.trim().replace(/^@/, "")}` : "بدون یوزرنیم"}
              </div>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-black text-secondary">نام نمایشی</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={24}
              className="w-full rounded-xl border border-border/55 bg-bg/50 px-3 py-2.5 text-sm font-bold text-text outline-none ring-primary/40 placeholder:text-secondary/50 focus:ring-2"
              placeholder="مثلاً امیررامتین"
              autoComplete="nickname"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-black text-secondary">نام کاربری</span>
            <div className="flex items-center gap-1 rounded-xl border border-border/55 bg-bg/50 px-3 focus-within:ring-2 focus-within:ring-primary/40">
              <span className="text-sm font-black text-secondary">@</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                maxLength={20}
                className="w-full bg-transparent py-2.5 text-sm font-bold text-text outline-none placeholder:text-secondary/50"
                placeholder="ramtin_fc"
                autoComplete="username"
                dir="ltr"
              />
            </div>
            <span
              className={`block text-[10px] font-bold ${
                usernameError ? "text-danger" : "text-secondary/80"
              }`}
            >
              {usernameError ?? "انگلیسی · عدد · نقطه · زیرخط · اختیاری"}
            </span>
          </label>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-black text-secondary">آواتار</span>
              <button
                type="button"
                onClick={() => setAvatarKey(null)}
                className="text-[10px] font-black text-secondary"
              >
                حرف اول
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {AVATAR_OPTIONS.map((opt) => {
                const selected = avatarKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.label}
                    onClick={() => setAvatarKey(opt.key)}
                    className={`relative overflow-hidden rounded-2xl border-2 transition active:scale-[0.97] ${
                      selected
                        ? "border-primary shadow-[0_0_14px_rgba(105,221,160,0.35)]"
                        : "border-border/45 opacity-90 hover:opacity-100"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={opt.src}
                      alt={opt.label}
                      loading="eager"
                      decoding="async"
                      className="aspect-square w-full bg-[#1a2838] object-cover"
                    />
                    {selected ? (
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-md bg-primary px-1.5 py-0.5 text-[9px] font-black text-bg">
                        ✓
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <Link
            href="/prototype/favorite-team?next=/prototype/profile"
            className="flex min-h-12 items-center justify-between rounded-xl border border-border/55 bg-bg/40 px-3"
          >
            <span className="text-[12px] font-black text-text">تیم محبوب</span>
            <span className="text-[11px] font-black text-primary">انتخاب یا تغییر</span>
          </Link>

          {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}
        </div>

        <div className="border-t border-border/45 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <EmeraldButton
            disabled={!canSave}
            onClick={() =>
              onSave({
                displayName: displayName.trim(),
                username: username.trim().replace(/^@/, ""),
                avatarKey,
              })
            }
            className="h-11 w-full text-sm disabled:opacity-50"
          >
            {busy ? "در حال ذخیره…" : "ذخیره تغییرات"}
          </EmeraldButton>
        </div>
      </div>
    </div>,
    document.body,
  );
}
