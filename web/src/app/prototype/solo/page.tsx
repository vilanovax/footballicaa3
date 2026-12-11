"use client";

/**
 * Phase 07 — Classic Solo picker: category + difficulty → arena.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Cat = { slug: string; titleFa: string; questionLinks: number };

const DIFFS = [
  { value: "", label: "همه سطوح" },
  { value: "EASY", label: "آسان ★" },
  { value: "MEDIUM", label: "متوسط ★★" },
  { value: "HARD", label: "سخت ★★★" },
] as const;

export default function SoloPickerPage() {
  const router = useRouter();
  const [cats, setCats] = useState<Cat[]>([]);
  const [cat, setCat] = useState("");
  const [diff, setDiff] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [higherOn, setHigherOn] = useState(true);
  const [mysteryOn, setMysteryOn] = useState(true);
  const [disabledModes, setDisabledModes] = useState<string[]>([]);

  function modeOn(id: string) {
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
          disabledSoloModes?: string[];
        };
        if (typeof econData.higherLowerEnabled === "boolean") {
          setHigherOn(econData.higherLowerEnabled);
        }
        if (typeof econData.mysteryPlayerSoloEnabled === "boolean") {
          setMysteryOn(econData.mysteryPlayerSoloEnabled);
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

  function startHref() {
    const qs = new URLSearchParams({ mode: "solo" });
    if (cat) qs.set("cat", cat);
    if (diff) qs.set("diff", diff);
    return `/prototype/arena?${qs.toString()}`;
  }

  return (
    <div className="space-y-4 pb-4">
      <div>
        <p className="text-[11px] font-bold text-primary">سولو کلاسیک</p>
        <h1 className="text-xl font-black text-text">تخصصی / لیگ‌ها</h1>
        <p className="mt-1 text-xs font-bold text-secondary">
          دسته و سختی را انتخاب کن، بعد وارد آرنا شو
        </p>
      </div>

      {error ? <p className="text-xs font-bold text-danger">{error}</p> : null}

      <section className="rounded-2xl border border-border/50 bg-bg/35 p-3">
        <h2 className="mb-2 text-[11px] font-black text-secondary">دسته</h2>
        {loading ? (
          <p className="text-xs font-bold text-secondary">بارگذاری…</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCat("")}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black transition ${
                !cat
                  ? "border-primary/50 bg-primary/15 text-primary"
                  : "border-border/50 text-secondary"
              }`}
            >
              همه
            </button>
            {cats.map((c) => (
              <button
                key={c.slug}
                type="button"
                onClick={() => setCat(c.slug)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black transition ${
                  cat === c.slug
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-border/50 text-secondary"
                }`}
              >
                {c.titleFa}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border/50 bg-bg/35 p-3">
        <h2 className="mb-2 text-[11px] font-black text-secondary">سختی</h2>
        <div className="flex flex-wrap gap-1.5">
          {DIFFS.map((d) => (
            <button
              key={d.value || "all"}
              type="button"
              onClick={() => setDiff(d.value)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black transition ${
                diff === d.value
                  ? "border-coin/50 bg-coin/15 text-coin"
                  : "border-border/50 text-secondary"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </section>

      <Link
        href={startHref()}
        className="game-btn-emerald inline-flex min-h-12 w-full items-center justify-center text-base"
      >
        شروع سولو
      </Link>

      <div className="grid grid-cols-2 gap-2">
        {mysteryOn ? (
          <Link
            href="/prototype/mystery"
            className="col-span-2 rounded-xl border border-coin/45 bg-coin/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">من کی هستم؟</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">
              Mystery Player · سرنخ تدریجی
            </div>
          </Link>
        ) : null}
        {modeOn("career") ? (
          <Link
            href="/prototype/arena?mode=career"
            className="rounded-xl border border-xp/40 bg-xp/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">مسیر</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">Career</div>
          </Link>
        ) : null}
        {higherOn && modeOn("higher") ? (
          <Link
            href="/prototype/arena?mode=higher"
            className="rounded-xl border border-fan/40 bg-fan/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">بیشتر</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">H / L</div>
          </Link>
        ) : null}
        {modeOn("missing") ? (
          <Link
            href="/prototype/arena?mode=missing"
            className="rounded-xl border border-money/40 bg-money/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">ترکیب</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">Missing XI</div>
          </Link>
        ) : null}
        {modeOn("kit") ? (
          <Link
            href="/prototype/arena?mode=kit"
            className="rounded-xl border border-coin/40 bg-coin/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">کیت</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">Kit Quiz</div>
          </Link>
        ) : null}
        {modeOn("logo") ? (
          <Link
            href="/prototype/arena?mode=logo"
            className="rounded-xl border border-rating/40 bg-rating/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">لوگو</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">Logo Quiz</div>
          </Link>
        ) : null}
        {modeOn("silhouette") ? (
          <Link
            href="/prototype/arena?mode=silhouette"
            className="rounded-xl border border-fan/40 bg-fan/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">سایه</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">Who&apos;s That?</div>
          </Link>
        ) : null}
        {modeOn("stadium") ? (
          <Link
            href="/prototype/arena?mode=stadium"
            className="rounded-xl border border-primary/40 bg-primary/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">استادیوم</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">Stadium</div>
          </Link>
        ) : null}
        {modeOn("speed") ? (
          <Link
            href="/prototype/arena?mode=speed"
            className="rounded-xl border border-danger/40 bg-danger/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">سرعت</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">Speed 60s</div>
          </Link>
        ) : null}
        {modeOn("survival") ? (
          <Link
            href="/prototype/arena?mode=survival"
            className="col-span-2 rounded-xl border border-fan/40 bg-fan/10 px-2 py-3 text-center"
          >
            <div className="text-[11px] font-black text-text">بقا</div>
            <div className="mt-0.5 text-[9px] font-bold text-secondary">Survival · ۳ جان</div>
          </Link>
        ) : null}
      </div>

      <Link href="/prototype/play" className="block text-center text-[11px] font-bold text-secondary">
        بازگشت به مرکز بازی
      </Link>
    </div>
  );
}
