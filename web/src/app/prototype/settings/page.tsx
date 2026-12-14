"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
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

type PrefIconId = "sfx" | "music" | "haptic" | "motion" | "exit" | "timer" | "profile" | "roadmap";

const SECTIONS: {
  title: string;
  kicker: string;
  tone: string;
  items: {
    key: ToggleKey;
    label: string;
    hint: string;
    icon: PrefIconId;
    soon?: boolean;
  }[];
}[] = [
  {
    title: "صدا و حس",
    kicker: "SENSORY",
    tone: "is-sense",
    items: [
      {
        key: "sfx",
        label: "افکت صوتی",
        hint: "کلیک و بازخورد کوتاه",
        icon: "sfx",
      },
      {
        key: "music",
        label: "موسیقی پس‌زمینه",
        hint: "به‌زودی · فعلاً خاموش",
        icon: "music",
        soon: true,
      },
      {
        key: "haptic",
        label: "لرزش",
        hint: "بازخورد لمسی روی اکشن‌ها",
        icon: "haptic",
      },
      {
        key: "reduceMotion",
        label: "کاهش حرکت",
        hint: "خاموش کردن tilt و انیمیشن",
        icon: "motion",
      },
    ],
  },
  {
    title: "بازی",
    kicker: "MATCH",
    tone: "is-match",
    items: [
      {
        key: "confirmExit",
        label: "تأیید خروج از مچ",
        hint: "قبل از ترک وسط مسابقه بپرس",
        icon: "exit",
      },
      {
        key: "timerUrgent",
        label: "هشدار ثانیه‌های آخر",
        hint: "تأکید بصری وقتی تایمر کم است",
        icon: "timer",
      },
    ],
  },
];

function PrefGlyph({ id }: { id: PrefIconId }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-5 w-5",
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
        <span className="settings-game-switch-label is-off">OFF</span>
        <span className="settings-game-switch-label is-on-label">ON</span>
      </span>
      <span className="settings-game-switch-knob" aria-hidden />
    </button>
  );
}

function SettingsPanel({
  title,
  kicker,
  tone,
  children,
}: {
  title: string;
  kicker: string;
  tone?: string;
  children: ReactNode;
}) {
  return (
    <section className={`settings-panel ${tone ?? ""}`.trim()} aria-label={title}>
      <div className="settings-panel-pitch" aria-hidden />
      <header className="settings-panel-head">
        <span className="settings-panel-kicker">{kicker}</span>
        <h2 className="settings-panel-title">{title}</h2>
      </header>
      <div className="settings-panel-body">{children}</div>
    </section>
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
    <div className="settings-page space-y-3 pb-5">
      <header className="settings-hero">
        <div className="settings-hero-grid" aria-hidden />
        <div className="settings-hero-glow" aria-hidden />
        <div className="relative z-10">
          <p className="settings-hero-kicker">CONTROL ROOM</p>
          <h1 className="font-display mt-1 text-[28px] font-black leading-none text-text">
            تنظیمات
          </h1>
          <p className="mt-1.5 text-[12px] font-bold text-secondary">
            صدا، حس و رفتار بازی روی این دستگاه
          </p>
        </div>
        <div className="settings-hero-badge relative z-10" dir="ltr" title={APP_VERSION}>
          <span className="text-[9px] font-black tracking-wide text-secondary">BUILD</span>
          <span className={`text-[13px] font-black text-primary ${NUM_FA_CLASS}`}>
            {faAppVersion()}
          </span>
        </div>
      </header>

      {toast ? (
        <p className="settings-toast" role="status">
          {toast}
        </p>
      ) : null}

      {!ready ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-28 animate-pulse rounded-2xl bg-elevated/40" />
          <div className="h-24 animate-pulse rounded-2xl bg-elevated/30" />
        </div>
      ) : (
        SECTIONS.map((section) => (
          <SettingsPanel
            key={section.title}
            title={section.title}
            kicker={section.kicker}
            tone={section.tone}
          >
            <ul className="settings-pref-list">
              {section.items.map((item) => {
                const on = prefs[item.key];
                return (
                  <li
                    key={item.key}
                    className={`settings-pref-row${on ? " is-on" : ""}${
                      item.soon ? " is-soon" : ""
                    }`}
                  >
                    <span className={`settings-pref-emblem tone-${item.icon}`}>
                      <PrefGlyph id={item.icon} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-black text-text">{item.label}</span>
                        {item.soon ? (
                          <span className="settings-soon-chip">به‌زودی</span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[10px] font-bold leading-relaxed text-secondary">
                        {item.hint}
                      </p>
                    </div>
                    <GameSwitch
                      label={item.label}
                      on={on}
                      disabled={item.soon}
                      onChange={(v) => setToggle(item.key, v)}
                    />
                  </li>
                );
              })}
            </ul>
          </SettingsPanel>
        ))
      )}

      <SettingsPanel title="حساب" kicker="ACCOUNT" tone="is-account">
        <div className="settings-link-grid">
          <Link href="/prototype/profile" className="settings-link-tile">
            <span className="settings-pref-emblem tone-profile">
              <PrefGlyph id="profile" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-black text-text">ویرایش پروفایل</span>
              <span className="block text-[10px] font-bold text-secondary">
                نام، یوزرنیم و آواتار
              </span>
            </span>
            <span className="settings-link-chevron" aria-hidden>
              ←
            </span>
          </Link>
        </div>
      </SettingsPanel>

      <button type="button" onClick={() => void logout()} className="settings-logout">
        <span className="settings-logout-glow" aria-hidden />
        خروج از حساب
      </button>

      <Link href="/prototype/roadmap" className="settings-link-tile">
        <span className="settings-pref-emblem tone-roadmap">
          <PrefGlyph id="roadmap" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-black text-text">نقشه راه</span>
          <span className="block text-[10px] font-bold text-secondary">
            نسخه فعلی در برابر ایده‌های بعدی · مسیر محصول
          </span>
        </span>
        <span className="settings-link-chevron" aria-hidden>
          ←
        </span>
      </Link>

      <Link href="/prototype/home2" className="settings-back">
        برگشت به خانه
      </Link>
    </div>
  );
}
