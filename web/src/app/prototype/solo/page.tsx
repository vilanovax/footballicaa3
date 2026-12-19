"use client";

/**
 * Solo hub — one kickoff path + compact filters + curated modes.
 * Categories stay available without dumping the whole bank as chips.
 */

import { Suspense, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { faNum } from "@/lib/fa-num";
import { SoloIcon } from "@/components/prototype/ModeIcon";

type Cat = { slug: string; titleFa: string; questionLinks: number };

const DIFFS = [
  { value: "", label: "همه", stars: "" },
  { value: "EASY", label: "آسان", stars: "★" },
  { value: "MEDIUM", label: "متوسط", stars: "★★" },
  { value: "HARD", label: "سخت", stars: "★★★" },
] as const;

/** Prefer these when present — short hub strip instead of 20+ chips. */
const FEATURED_SLUGS = [
  "iran",
  "persian-gulf",
  "ucl",
  "champions-league",
  "world-cup",
  "premier-league",
  "la-liga",
  "serie-a",
  "bundesliga",
  "legends",
  "national-teams",
];

type ChallengeIcon =
  | "club"
  | "mystery"
  | "bolt"
  | "heart"
  | "flame"
  | "path"
  | "scale"
  | "xi"
  | "kit"
  | "logo"
  | "shadow"
  | "stadium"
  | "penalty"
  | "marathon"
  | "practice";

type ModeTile = {
  id: string;
  href: string;
  title: string;
  blurb: string;
  tone: string;
  icon: ChallengeIcon;
  tag?: string;
  featured?: boolean;
  wide?: boolean;
  badgeSrc?: string;
};

function ChallengeGlyph({
  id,
  className = "h-6 w-6",
}: {
  id: ChallengeIcon;
  className?: string;
}) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    "aria-hidden": true as const,
  };
  switch (id) {
    case "bolt":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M13 2L4 14h6l-1 8 10-14h-6l1-6z" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M12 21s-7-4.4-9.5-8.2C.6 9.6 2.2 6 5.5 6c1.8 0 3.1 1 3.9 2.1C10.2 7 11.5 6 13.3 6c3.3 0 4.9 3.6 3 6.8C19 16.6 12 21 12 21z" />
        </svg>
      );
    case "flame":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M12 2c1.5 3 1 5.5-.5 7.2 2.2-.3 4.5 1.2 4.5 4.3 0 3.2-2.5 5.5-4.9 5.5S6.2 16.7 6.2 13.5c0-2.6 1.4-4.2 2.6-5.3C7.5 10.8 7 13 8.4 14.2 7.2 10.8 9.4 6.6 12 2z" />
        </svg>
      );
    case "club":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.2" />
          <path d="M8 14.5c1.6-3.2 2.2-5.5 4-8.5 1.8 3 2.4 5.3 4 8.5" />
          <path d="M9.2 12.8h5.6" />
        </svg>
      );
    case "mystery":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.2 9.4a2.8 2.8 0 015.2 1.2c0 1.6-1.4 2.2-2.2 2.7-.6.4-.9.8-.9 1.5" />
          <circle cx="12" cy="17.2" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "path":
      return (
        <svg {...common}>
          <path d="M4 18c3-1 5-5 5-8s1-5 4-5 4 2 4 4-1 4-3 5" />
          <circle cx="18" cy="7" r="2" />
        </svg>
      );
    case "scale":
      return (
        <svg {...common}>
          <path d="M12 3v18M5 7h14" />
          <path d="M7 7l-3 6h6L7 7zM17 7l-3 6h6l-3-6z" />
        </svg>
      );
    case "xi":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="12" cy="13" r="1.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "kit":
      return (
        <svg {...common}>
          <path d="M8 5l-3 3v3l3-1v9h8V10l3 1V8l-3-3h-1.5L12 7l-2.5-2H8z" />
        </svg>
      );
    case "logo":
      return (
        <svg {...common}>
          <path d="M12 3l7 3v5c0 5-3.2 8.2-7 10-3.8-1.8-7-5-7-10V6l7-3z" />
        </svg>
      );
    case "shadow":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5 20c1.5-4 4-6 7-6s5.5 2 7 6" />
        </svg>
      );
    case "stadium":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="12" rx="9" ry="5.5" />
          <path d="M3 12c2 2.5 5.2 4 9 4s7-1.5 9-4" />
        </svg>
      );
    case "penalty":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="1.5" />
          <path d="M3 10h18M12 4v16" />
          <circle cx="12" cy="14" r="1.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case "marathon":
      return (
        <svg {...common}>
          <path d="M5 17l4-10 3 6 3-4 4 8" />
          <circle cx="9" cy="7" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case "practice":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M8 12h8M12 8v8" />
        </svg>
      );
    default:
      return null;
  }
}

const MODE_TILES: ModeTile[] = [
  {
    id: "clubs",
    href: "/prototype/clubs",
    title: "مسیر باشگاه",
    blurb: "۷ خان · بج تخصصی",
    tone: "solo-mode-coin",
    icon: "club",
    tag: "کمپین",
    featured: true,
    wide: true,
    badgeSrc: "/badges/16-sm.png",
  },
  {
    id: "mystery",
    href: "/prototype/mystery",
    title: "من کی هستم؟",
    blurb: "سرنخ تدریجی",
    tone: "solo-mode-xp",
    icon: "mystery",
    tag: "معما",
    featured: true,
  },
  {
    id: "speed",
    href: "/prototype/arena?mode=speed",
    title: "سرعت",
    blurb: "۶۰ ثانیه",
    tone: "solo-mode-danger",
    icon: "bolt",
    tag: "تایم‌اتک",
    featured: true,
  },
  {
    id: "survival",
    href: "/prototype/arena?mode=survival",
    title: "بقا",
    blurb: "۳ جان",
    tone: "solo-mode-fan",
    icon: "heart",
    tag: "جان",
    featured: true,
  },
  {
    id: "streak",
    href: "/prototype/arena?mode=streak",
    title: "استریک",
    blurb: "یک غلط = تمام",
    tone: "solo-mode-money",
    icon: "flame",
    tag: "زنجیره",
    featured: true,
  },
  {
    id: "career",
    href: "/prototype/arena?mode=career",
    title: "مسیر",
    blurb: "باشگاهی",
    tone: "solo-mode-xp",
    icon: "path",
  },
  {
    id: "higher",
    href: "/prototype/arena?mode=higher",
    title: "بیشتر/کمتر",
    blurb: "H / L",
    tone: "solo-mode-fan",
    icon: "scale",
  },
  {
    id: "missing",
    href: "/prototype/arena?mode=missing",
    title: "ترکیب",
    blurb: "جای خالی",
    tone: "solo-mode-money",
    icon: "xi",
  },
  {
    id: "kit",
    href: "/prototype/arena?mode=kit",
    title: "کیت",
    blurb: "پیراهن",
    tone: "solo-mode-coin",
    icon: "kit",
  },
  {
    id: "logo",
    href: "/prototype/arena?mode=logo",
    title: "لوگو",
    blurb: "نشان",
    tone: "solo-mode-rating",
    icon: "logo",
  },
  {
    id: "silhouette",
    href: "/prototype/arena?mode=silhouette",
    title: "سایه",
    blurb: "بازیکن",
    tone: "solo-mode-fan",
    icon: "shadow",
  },
  {
    id: "stadium",
    href: "/prototype/arena?mode=stadium",
    title: "استادیوم",
    blurb: "نمای هوایی",
    tone: "solo-mode-primary",
    icon: "stadium",
  },
  {
    id: "penalty",
    href: "/prototype/arena?mode=penalty",
    title: "پنالتی",
    blurb: "۵ ضربه",
    tone: "solo-mode-coin",
    icon: "penalty",
  },
  {
    id: "marathon",
    href: "/prototype/arena?mode=marathon",
    title: "ماراتن",
    blurb: "تا ۹۰ سؤال",
    tone: "solo-mode-rating",
    icon: "marathon",
  },
  {
    id: "practice",
    href: "/prototype/arena?mode=practice",
    title: "تمرین",
    blurb: "بدون جایزه",
    tone: "solo-mode-muted",
    icon: "practice",
  },
];

function SoloPickerInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const catFromQuery = (searchParams.get("cat") ?? "").trim();
  const [cats, setCats] = useState<Cat[]>([]);
  const [cat, setCat] = useState(catFromQuery);
  const [diff, setDiff] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [catsOpen, setCatsOpen] = useState(Boolean(catFromQuery));
  const [modesOpen, setModesOpen] = useState(false);
  const [higherOn, setHigherOn] = useState(true);
  const [mysteryOn, setMysteryOn] = useState(true);
  const [clubsOn, setClubsOn] = useState(true);
  const [disabledModes, setDisabledModes] = useState<string[]>([]);

  useEffect(() => {
    if (catFromQuery) setCat(catFromQuery);
  }, [catFromQuery]);

  function modeOn(id: string) {
    if (id === "clubs") return clubsOn;
    if (id === "mystery") return mysteryOn;
    if (id === "higher") return higherOn && !disabledModes.includes("higher");
    return !disabledModes.includes(id);
  }

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/content/categories?market=IR&locale=fa");
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          categories?: Cat[];
        };
        const econ = await fetch("/api/economy");
        const econData = (await econ.json()) as {
          higherLowerEnabled?: boolean;
          mysteryPlayerSoloEnabled?: boolean;
          clubPathEnabled?: boolean;
          disabledSoloModes?: string[];
        };
        if (typeof econData.higherLowerEnabled === "boolean") {
          setHigherOn(econData.higherLowerEnabled);
        }
        if (typeof econData.mysteryPlayerSoloEnabled === "boolean") {
          setMysteryOn(econData.mysteryPlayerSoloEnabled);
        }
        if (typeof econData.clubPathEnabled === "boolean") {
          setClubsOn(econData.clubPathEnabled);
        }
        if (Array.isArray(econData.disabledSoloModes)) {
          setDisabledModes(econData.disabledSoloModes.map((m) => String(m).toLowerCase()));
        }
        if (res.status === 401) {
          router.push("/prototype/login?next=/prototype/solo");
          return;
        }
        if (!res.ok || !data.ok) {
          setError(data.error || "بارگذاری دسته ناموفق");
          return;
        }
        setCats(data.categories ?? []);
      } catch {
        setError("اتصال برقرار نشد");
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  const featuredCats = useMemo(() => {
    const bySlug = new Map(cats.map((c) => [c.slug, c]));
    const picked: Cat[] = [];
    for (const slug of FEATURED_SLUGS) {
      const hit = bySlug.get(slug);
      if (hit) picked.push(hit);
      if (picked.length >= 6) break;
    }
    if (picked.length < 6) {
      for (const c of cats) {
        if (picked.some((p) => p.slug === c.slug)) continue;
        picked.push(c);
        if (picked.length >= 6) break;
      }
    }
    return picked;
  }, [cats]);

  const restCats = useMemo(() => {
    const featured = new Set(featuredCats.map((c) => c.slug));
    return cats.filter((c) => !featured.has(c.slug));
  }, [cats, featuredCats]);

  const selectedCatTitle = useMemo(() => {
    if (!cat) return "همه دسته‌ها";
    return cats.find((c) => c.slug === cat)?.titleFa ?? "دسته";
  }, [cat, cats]);

  const selectedDiffLabel = useMemo(() => {
    return DIFFS.find((d) => d.value === diff)?.label ?? "همه";
  }, [diff]);

  const featuredModes = MODE_TILES.filter((m) => m.featured && modeOn(m.id));
  const moreModes = MODE_TILES.filter((m) => !m.featured && modeOn(m.id));

  function startHref() {
    const qs = new URLSearchParams({ mode: "solo" });
    if (cat) qs.set("cat", cat);
    if (diff) qs.set("diff", diff);
    return `/prototype/arena?${qs.toString()}`;
  }

  return (
    <div className="solo-hub space-y-4 pb-5">
      <header className="solo-hub-hero">
        <div className="solo-hub-hero-grid" aria-hidden />
        <div className="solo-hub-hero-row relative z-10">
          <SoloIcon className="solo-hub-hero-art" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-black text-primary">سولو</p>
            <h1 className="font-display mt-1 text-[28px] font-black leading-none text-text">
              آرنای شخصی
            </h1>
            <p className="mt-1.5 text-[12px] font-bold text-secondary">
              یک ضربه تا سوت · دسته و سختی اختیاری
            </p>
          </div>
        </div>

        <div className="solo-hub-kick relative z-10">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-black text-coin">آماده شروع</div>
            <div className="mt-0.5 truncate text-[13px] font-black text-text">
              {selectedCatTitle}
              <span className="text-secondary"> · </span>
              {selectedDiffLabel}
            </div>
          </div>
          <Link
            href={startHref()}
            className="game-btn-emerald solo-hub-cta inline-flex min-h-12 shrink-0 items-center justify-center px-5 text-[15px]"
          >
            سوت شروع
          </Link>
        </div>
      </header>

      {error ? (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      ) : null}

      <section className="solo-hub-panel" aria-label="فیلتر سولو کلاسیک">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-black text-text">سولو کلاسیک</h2>
          <span className="text-[10px] font-bold text-secondary">۱۰ سؤال</span>
        </div>

        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-black text-secondary">دسته</span>
            {restCats.length > 0 ? (
              <button
                type="button"
                onClick={() => setCatsOpen((v) => !v)}
                className="text-[10px] font-black text-primary"
              >
                {catsOpen ? "بستن" : `همه (${faNum(cats.length)})`}
              </button>
            ) : null}
          </div>

          {loading ? (
            <p className="text-xs font-bold text-secondary">بارگذاری…</p>
          ) : (
            <>
              <div className="solo-hub-chips" role="list">
                <button
                  type="button"
                  role="listitem"
                  onClick={() => setCat("")}
                  className={`solo-hub-chip ${!cat ? "is-on" : ""}`}
                >
                  همه
                </button>
                {featuredCats.map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    role="listitem"
                    onClick={() => setCat(c.slug)}
                    className={`solo-hub-chip ${cat === c.slug ? "is-on" : ""}`}
                  >
                    {c.titleFa}
                  </button>
                ))}
              </div>

              {catsOpen && restCats.length > 0 ? (
                <div className="solo-hub-chips solo-hub-chips-more mt-2" role="list">
                  {restCats.map((c) => (
                    <button
                      key={c.slug}
                      type="button"
                      role="listitem"
                      onClick={() => setCat(c.slug)}
                      className={`solo-hub-chip ${cat === c.slug ? "is-on" : ""}`}
                    >
                      {c.titleFa}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="mt-3.5">
          <div className="mb-1.5 text-[10px] font-black text-secondary">سختی</div>
          <div className="solo-hub-diff" role="list">
            {DIFFS.map((d) => (
              <button
                key={d.value || "all"}
                type="button"
                role="listitem"
                onClick={() => setDiff(d.value)}
                className={`solo-hub-diff-btn ${diff === d.value ? "is-on" : ""}`}
              >
                <span className="block text-[12px] font-black">{d.label}</span>
                {d.stars ? (
                  <span className="mt-0.5 block text-[9px] font-bold text-coin">{d.stars}</span>
                ) : (
                  <span className="mt-0.5 block text-[9px] font-bold text-secondary">میکس</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <Link
          href={startHref()}
          className="game-btn-emerald mt-3.5 inline-flex min-h-12 w-full items-center justify-center text-[15px]"
        >
          شروع سولو کلاسیک
        </Link>
      </section>

      <section aria-label="مودهای سولو" className="solo-challenge-deck space-y-2.5">
        <div className="solo-challenge-head">
          <div>
            <p className="solo-challenge-kicker">آرنا</p>
            <h2 className="font-display text-[17px] font-black leading-none text-text">
              چالش‌ها
            </h2>
          </div>
          <span className="solo-challenge-chip">بدون حریف</span>
        </div>

        <div className="solo-hub-featured">
          {featuredModes.map((m) => (
            <Link
              key={m.id}
              href={m.href}
              className={`solo-mode-tile ${m.tone} ${m.wide ? "is-wide" : ""}`}
            >
              <span className="solo-mode-pitch" aria-hidden />
              <span className="solo-mode-sheen" aria-hidden />
              {m.tag ? <span className="solo-mode-tag">{m.tag}</span> : null}
              <span className="solo-mode-body">
                <span className={`solo-mode-emblem${m.badgeSrc ? " has-art" : ""}`}>
                  {m.badgeSrc ? (
                    <Image
                      src={m.badgeSrc}
                      alt=""
                      width={56}
                      height={56}
                      className="solo-mode-badge-art"
                    />
                  ) : (
                    <ChallengeGlyph id={m.icon} className="h-6 w-6" />
                  )}
                </span>
                <span className="solo-mode-copy">
                  <span className="solo-mode-title">{m.title}</span>
                  <span className="solo-mode-blurb">{m.blurb}</span>
                </span>
              </span>
            </Link>
          ))}
        </div>

        {moreModes.length > 0 ? (
          <div className="solo-hub-more">
            <button
              type="button"
              className="solo-hub-more-toggle"
              aria-expanded={modesOpen}
              onClick={() => setModesOpen((v) => !v)}
            >
              <span className="solo-hub-more-left">
                <span className="solo-mode-emblem is-compact" aria-hidden>
                  <ChallengeGlyph id="path" className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-[12px] font-black text-text">
                    {modesOpen ? "بستن مودها" : "مودهای بیشتر"}
                  </span>
                  <span className="block text-[10px] font-bold text-secondary">
                    {faNum(moreModes.length)} حالت · کیت، لوگو، مسیر…
                  </span>
                </span>
              </span>
              <span className="text-[10px] font-black text-primary">
                {modesOpen ? "▲" : "▼"}
              </span>
            </button>
            {modesOpen ? (
              <div className="solo-hub-more-grid">
                {moreModes.map((m) => (
                  <Link key={m.id} href={m.href} className={`solo-mode-tile is-compact ${m.tone}`}>
                    <span className="solo-mode-pitch" aria-hidden />
                    <span className="solo-mode-body">
                      <span className="solo-mode-emblem is-compact">
                        <ChallengeGlyph id={m.icon} className="h-4 w-4" />
                      </span>
                      <span className="solo-mode-copy">
                        <span className="solo-mode-title">{m.title}</span>
                        <span className="solo-mode-blurb">{m.blurb}</span>
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <Link
        href="/prototype/play"
        className="block text-center text-[11px] font-bold text-secondary"
      >
        مرکز بازی
      </Link>
    </div>
  );
}

export default function SoloPickerPage() {
  return (
    <Suspense
      fallback={
        <div className="solo-hub space-y-4 pb-5" aria-busy="true">
          <div className="h-36 animate-pulse rounded-2xl bg-elevated/40" />
          <div className="h-24 animate-pulse rounded-2xl bg-elevated/30" />
        </div>
      }
    >
      <SoloPickerInner />
    </Suspense>
  );
}
