"use client";

/**
 * Solo hub — one kickoff path + compact filters + curated modes.
 * Categories stay available without dumping the whole bank as chips.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { faNum } from "@/lib/fa-num";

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

type ModeTile = {
  id: string;
  href: string;
  title: string;
  blurb: string;
  tone: string;
  featured?: boolean;
  wide?: boolean;
};

const MODE_TILES: ModeTile[] = [
  {
    id: "clubs",
    href: "/prototype/clubs",
    title: "مسیر باشگاه",
    blurb: "بج تخصصی",
    tone: "solo-mode-coin",
    featured: true,
    wide: true,
  },
  {
    id: "mystery",
    href: "/prototype/mystery",
    title: "من کی هستم؟",
    blurb: "سرنخ تدریجی",
    tone: "solo-mode-xp",
    featured: true,
  },
  {
    id: "speed",
    href: "/prototype/arena?mode=speed",
    title: "سرعت",
    blurb: "۶۰ ثانیه",
    tone: "solo-mode-danger",
    featured: true,
  },
  {
    id: "survival",
    href: "/prototype/arena?mode=survival",
    title: "بقا",
    blurb: "۳ جان",
    tone: "solo-mode-fan",
    featured: true,
  },
  {
    id: "streak",
    href: "/prototype/arena?mode=streak",
    title: "استریک",
    blurb: "یک غلط = تمام",
    tone: "solo-mode-money",
    featured: true,
  },
  {
    id: "career",
    href: "/prototype/arena?mode=career",
    title: "مسیر",
    blurb: "باشگاهی",
    tone: "solo-mode-xp",
  },
  {
    id: "higher",
    href: "/prototype/arena?mode=higher",
    title: "بیشتر/کمتر",
    blurb: "H / L",
    tone: "solo-mode-fan",
  },
  {
    id: "missing",
    href: "/prototype/arena?mode=missing",
    title: "ترکیب",
    blurb: "جای خالی",
    tone: "solo-mode-money",
  },
  {
    id: "kit",
    href: "/prototype/arena?mode=kit",
    title: "کیت",
    blurb: "پیراهن",
    tone: "solo-mode-coin",
  },
  {
    id: "logo",
    href: "/prototype/arena?mode=logo",
    title: "لوگو",
    blurb: "نشان",
    tone: "solo-mode-rating",
  },
  {
    id: "silhouette",
    href: "/prototype/arena?mode=silhouette",
    title: "سایه",
    blurb: "بازیکن",
    tone: "solo-mode-fan",
  },
  {
    id: "stadium",
    href: "/prototype/arena?mode=stadium",
    title: "استادیوم",
    blurb: "نمای هوایی",
    tone: "solo-mode-primary",
  },
  {
    id: "penalty",
    href: "/prototype/arena?mode=penalty",
    title: "پنالتی",
    blurb: "۵ ضربه",
    tone: "solo-mode-coin",
  },
  {
    id: "marathon",
    href: "/prototype/arena?mode=marathon",
    title: "ماراتن",
    blurb: "تا ۹۰ سؤال",
    tone: "solo-mode-rating",
  },
  {
    id: "practice",
    href: "/prototype/arena?mode=practice",
    title: "تمرین",
    blurb: "بدون جایزه",
    tone: "solo-mode-muted",
  },
];

export default function SoloPickerPage() {
  const router = useRouter();
  const [cats, setCats] = useState<Cat[]>([]);
  const [cat, setCat] = useState("");
  const [diff, setDiff] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [catsOpen, setCatsOpen] = useState(false);
  const [modesOpen, setModesOpen] = useState(false);
  const [higherOn, setHigherOn] = useState(true);
  const [mysteryOn, setMysteryOn] = useState(true);
  const [clubsOn, setClubsOn] = useState(true);
  const [disabledModes, setDisabledModes] = useState<string[]>([]);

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
        <div className="relative z-10">
          <p className="text-[11px] font-black text-primary">سولو</p>
          <h1 className="font-display mt-1 text-[28px] font-black leading-none text-text">
            آرنای شخصی
          </h1>
          <p className="mt-1.5 text-[12px] font-bold text-secondary">
            یک ضربه تا سوت · دسته و سختی اختیاری
          </p>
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

      <section aria-label="مودهای سولو" className="space-y-2.5">
        <div className="flex items-baseline justify-between px-0.5">
          <h2 className="font-display text-sm font-black text-text">چالش‌ها</h2>
          <p className="text-[10px] font-bold text-secondary">بدون حریف</p>
        </div>

        <div className="solo-hub-featured">
          {featuredModes.map((m) => (
            <Link
              key={m.id}
              href={m.href}
              className={`solo-mode-tile ${m.tone} ${m.wide ? "is-wide" : ""}`}
            >
              <span className="text-[13px] font-black text-text">{m.title}</span>
              <span className="text-[10px] font-bold text-secondary">{m.blurb}</span>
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
              <span>
                <span className="block text-[12px] font-black text-text">
                  {modesOpen ? "بستن مودها" : "مودهای بیشتر"}
                </span>
                <span className="block text-[10px] font-bold text-secondary">
                  {faNum(moreModes.length)} حالت · کیت، لوگو، مسیر…
                </span>
              </span>
              <span className="text-[10px] font-black text-primary">
                {modesOpen ? "▲" : "▼"}
              </span>
            </button>
            {modesOpen ? (
              <div className="solo-hub-more-grid">
                {moreModes.map((m) => (
                  <Link key={m.id} href={m.href} className={`solo-mode-tile ${m.tone}`}>
                    <span className="text-[12px] font-black text-text">{m.title}</span>
                    <span className="text-[10px] font-bold text-secondary">{m.blurb}</span>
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
