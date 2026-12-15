"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePlayerPrefs } from "@/hooks/usePlayerPrefs";
import { APP_VERSION, faAppVersion } from "@/lib/app-build";
import { NUM_FA_CLASS } from "@/lib/fa-num";
import {
  playUiSound,
  triggerHaptic,
  type PlayerPrefs,
} from "@/lib/player-prefs";

type ToggleKey = keyof Pick<
  PlayerPrefs,
  "sfx" | "music" | "haptic" | "reduceMotion" | "confirmExit" | "timerUrgent"
>;

type PrefIconId =
  | "sfx"
  | "music"
  | "haptic"
  | "motion"
  | "exit"
  | "timer"
  | "profile"
  | "roadmap";

const AUDIO_ITEMS: {
  key: ToggleKey;
  label: string;
  hint: string;
  icon: PrefIconId;
  soon?: boolean;
}[] = [
  {
    key: "sfx",
    label: "افکت صوتی",
    hint: "کلیک و بازخورد کوتاه",
    icon: "sfx",
  },
  {
    key: "music",
    label: "موسیقی",
    hint: "فعلاً ترک نداریم",
    icon: "music",
    soon: true,
  },
  {
    key: "haptic",
    label: "لرزش",
    hint: "بازخورد لمسی",
    icon: "haptic",
  },
  {
    key: "reduceMotion",
    label: "کاهش حرکت",
    hint: "کم‌کردن انیمیشن",
    icon: "motion",
  },
];

const MATCH_ITEMS: {
  key: ToggleKey;
  label: string;
  hint: string;
  icon: PrefIconId;
}[] = [
  {
    key: "confirmExit",
    label: "تأیید خروج از مچ",
    hint: "قبل از ترک وسط بازی بپرس",
    icon: "exit",
  },
  {
    key: "timerUrgent",
    label: "هشدار ثانیه‌های آخر",
    hint: "تأکید وقتی تایمر کم است",
    icon: "timer",
  },
];

function PrefGlyph({ id }: { id: PrefIconId }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-[1.05rem] w-[1.05rem]",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  switch (id) {
    case "sfx":
      return (
        <svg {...common}>
          <path d="M4 10v4h3l4 3V7L7 10H4z" fill="currentColor" stroke="none" />
          <path d="M15 9.5a3.5 3.5 0 010 5M17.5 7a6.5 6.5 0 010 10" />
        </svg>
      );
    case "music":
      return (
        <svg {...common}>
          <path d="M9 18V6l10-2v12" />
          <circle cx="7" cy="18" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="17" cy="16" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "haptic":
      return (
        <svg {...common}>
          <rect x="8" y="3.5" width="8" height="17" rx="2" />
          <path d="M3.5 9v6M20.5 9v6M1.5 11v2M22.5 11v2" />
        </svg>
      );
    case "motion":
      return (
        <svg {...common}>
          <path d="M4 12h4l2-6 3 12 2-6h5" />
        </svg>
      );
    case "exit":
      return (
        <svg {...common}>
          <path d="M10 4H6a2 2 0 00-2 2v12a2 2 0 002 2h4" />
          <path d="M14 8l4 4-4 4M10 12h8" />
        </svg>
      );
    case "timer":
      return (
        <svg {...common}>
          <circle cx="12" cy="13" r="7.5" />
          <path d="M12 9.5V13l2.5 1.8M9 3.5h6" />
        </svg>
      );
    case "profile":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5 19c1.5-3.5 4-5.2 7-5.2S17.5 15.5 19 19" />
        </svg>
      );
    case "roadmap":
      return (
        <svg {...common}>
          <path d="M4 18c3-1 5-5 5-8s1-5 4-5 4 2 4 4-1 4-3 5" />
          <circle cx="18" cy="7" r="2" fill="currentColor" stroke="none" />
        </svg>
      );
    default:
      return null;
  }
}

function GameSwitch({
  on,
  disabled,
  onChange,
  label,
}: {
  on: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`settings-game-switch${on ? " is-on" : ""}${disabled ? " is-disabled" : ""}`}
    >
      <span className="settings-game-switch-track" aria-hidden>
        <span className="settings-game-switch-label is-off">خاموش</span>
        <span className="settings-game-switch-label is-on-label">روشن</span>
      </span>
      <span className="settings-game-switch-knob" aria-hidden />
    </button>
  );
}

function PrefRow({
  item,
  on,
  onToggle,
}: {
  item: {
    key: ToggleKey;
    label: string;
    hint: string;
    icon: PrefIconId;
    soon?: boolean;
  };
  on: boolean;
  onToggle: (key: ToggleKey, next: boolean) => void;
}) {
  return (
    <li
      className={`settings-pref-row${on ? " is-on" : ""}${item.soon ? " is-soon" : ""}`}
    >
      <span className={`settings-pref-emblem tone-${item.icon}`}>
        <PrefGlyph id={item.icon} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-black text-text">{item.label}</span>
          {item.soon ? <span className="settings-soon-chip">به‌زودی</span> : null}
        </div>
        <p className="mt-0.5 text-[10px] font-bold leading-snug text-secondary">
          {item.hint}
        </p>
      </div>
      <GameSwitch
        label={item.label}
        on={on}
        disabled={item.soon}
        onChange={(v) => onToggle(item.key, v)}
      />
    </li>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { prefs, ready, update } = usePlayerPrefs();
  const [toast, setToast] = useState("");

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1600);
  }

  function setToggle(key: ToggleKey, next: boolean) {
    if (key === "music" && next) {
      flash("موسیقی به‌زودی اضافه می‌شود");
      playUiSound("warn");
      return;
    }
    update({ [key]: next });
    if (key === "haptic" && next) triggerHaptic([10, 30, 12]);
    if (key === "sfx" && next) playUiSound("success");
    else if (next) playUiSound("toggle");
    else playUiSound("tap");
  }

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    router.push("/prototype/login");
  }

  return (
    <div className="settings-page space-y-2.5 pb-4">
      <header className="settings-hero">
        <div className="settings-hero-grid" aria-hidden />
        <div className="relative z-10 min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="font-display text-[22px] font-black leading-none text-text">
              تنظیمات
            </h1>
            <span
              className={`settings-build-inline ${NUM_FA_CLASS}`}
              title={APP_VERSION}
            >
              {faAppVersion()}
            </span>
          </div>
          <p className="mt-1 text-[11px] font-bold text-secondary">
            صدا، حس و رفتار بازی روی این دستگاه
          </p>
        </div>
      </header>

      {toast ? (
        <p className="settings-toast" role="status">
          {toast}
        </p>
      ) : null}

      {!ready ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-40 animate-pulse rounded-2xl bg-elevated/40" />
          <div className="h-24 animate-pulse rounded-2xl bg-elevated/30" />
        </div>
      ) : (
        <section className="settings-menu" aria-label="گزینه‌های بازی">
          <div className="settings-menu-pitch" aria-hidden />

          <div className="settings-menu-block">
            <h2 className="settings-menu-label">صدا و حس</h2>
            <ul className="settings-pref-list">
              {AUDIO_ITEMS.map((item) => (
                <PrefRow
                  key={item.key}
                  item={item}
                  on={prefs[item.key]}
                  onToggle={setToggle}
                />
              ))}
            </ul>
          </div>

          <div className="settings-menu-block">
            <h2 className="settings-menu-label">مسابقه</h2>
            <ul className="settings-pref-list">
              {MATCH_ITEMS.map((item) => (
                <PrefRow
                  key={item.key}
                  item={item}
                  on={prefs[item.key]}
                  onToggle={setToggle}
                />
              ))}
            </ul>
          </div>

          <div className="settings-menu-block">
            <h2 className="settings-menu-label">حساب</h2>
            <div className="settings-link-grid">
              <Link href="/prototype/profile" className="settings-link-tile">
                <span className="settings-pref-emblem tone-profile">
                  <PrefGlyph id="profile" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-black text-text">
                    ویرایش پروفایل
                  </span>
                  <span className="block text-[10px] font-bold text-secondary">
                    نام، یوزرنیم و آواتار
                  </span>
                </span>
                <span className="settings-link-chevron" aria-hidden>
                  ←
                </span>
              </Link>
              <Link href="/prototype/roadmap" className="settings-link-tile">
                <span className="settings-pref-emblem tone-roadmap">
                  <PrefGlyph id="roadmap" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-black text-text">
                    نقشه راه
                  </span>
                  <span className="block text-[10px] font-bold text-secondary">
                    نسخه فعلی و ایده‌های بعدی
                  </span>
                </span>
                <span className="settings-link-chevron" aria-hidden>
                  ←
                </span>
              </Link>
            </div>
          </div>
        </section>
      )}

      <button type="button" onClick={() => void logout()} className="settings-logout">
        <span className="settings-logout-glow" aria-hidden />
        خروج از حساب
      </button>

      <Link href="/prototype/home2" className="settings-back">
        بستن · برگشت به خانه
      </Link>
    </div>
  );
}
