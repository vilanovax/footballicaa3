"use client";

/**
 * Club Path hub — pick a club, walk the Seven Khans trail, press play.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeMedal } from "@/components/prototype/BadgeMedal";
import { sampleShowcaseBadges } from "@/lib/badges";
import { faNum } from "@/lib/fa-num";

type KhanRow = {
  khan: number;
  code: string;
  titleFa: string;
  difficulty: string;
  status: "cleared" | "current" | "locked";
};

type ClubRow = {
  slug: string;
  titleFa: string;
  titleEn: string | null;
  clearedKhans: number;
  currentKhan: number;
  completed: boolean;
  khans: KhanRow[];
  nextBadge: { code: string; titleFa: string; khan: number } | null;
};

type ShowcaseBadge = {
  tierCode: string;
  titleFa: string;
  khan?: number | null;
  badgeKey?: string;
  clubSlug: string;
  clubTitleFa: string;
  unlockedAt: string;
};

const CLUB_TONE: Record<string, string> = {
  "club-real-madrid": "tone-white",
  "club-barcelona": "tone-blaugrana",
  "club-man-united": "tone-red",
  "club-ac-milan": "tone-rosso",
  "club-persepolis": "tone-red",
  "club-esteghlal": "tone-blue",
  "club-liverpool": "tone-red",
};

const CLUB_MARK: Record<string, string> = {
  "club-real-madrid": "RM",
  "club-barcelona": "FCB",
  "club-man-united": "MU",
  "club-ac-milan": "ACM",
  "club-persepolis": "PRS",
  "club-esteghlal": "EST",
  "club-liverpool": "LFC",
};

function shortTitle(titleFa: string) {
  const parts = titleFa.split("·");
  return (parts[parts.length - 1] ?? titleFa).trim();
}

export default function ClubsPathPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [questionCount, setQuestionCount] = useState(10);
  const [maxWrongs, setMaxWrongs] = useState(3);
  const [clubs, setClubs] = useState<ClubRow[]>([]);
  const [showcase, setShowcase] = useState<ShowcaseBadge[]>([]);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/clubs?market=IR&locale=fa");
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          enabled?: boolean;
          questionCount?: number;
          maxWrongs?: number;
          clubs?: ClubRow[];
          showcase?: ShowcaseBadge[];
        };
        if (res.status === 401) {
          router.push("/prototype/login?next=/prototype/clubs");
          return;
        }
        if (!res.ok || !data.ok) {
          setError(data.error || "بارگذاری باشگاه‌ها ناموفق");
          return;
        }
        setEnabled(data.enabled !== false);
        setQuestionCount(data.questionCount ?? 10);
        setMaxWrongs(Math.max(1, Math.min(10, data.maxWrongs ?? 3)));
        setClubs(data.clubs ?? []);
        setShowcase(data.showcase ?? []);
        if (data.clubs?.length) {
          const hash =
            typeof window !== "undefined"
              ? decodeURIComponent(window.location.hash.replace(/^#/, ""))
              : "";
          const fromHash = hash
            ? data.clubs.find((c) => c.slug === hash)
            : null;
          const pick =
            fromHash ?? data.clubs.find((c) => !c.completed) ?? data.clubs[0]!;
          setSelected(pick.slug);
        }
      } catch {
        setError("اتصال برقرار نشد");
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  const active = useMemo(
    () => clubs.find((c) => c.slug === selected) ?? null,
    [clubs, selected],
  );

  const currentNode = useMemo(
    () => active?.khans.find((k) => k.status === "current") ?? null,
    [active],
  );

  const progressPct = useMemo(() => {
    if (!active) return 0;
    if (active.completed) return 100;
    return Math.round((active.clearedKhans / 7) * 100);
  }, [active]);

  function startHref() {
    if (!selected || !active || active.completed) return "/prototype/clubs";
    return `/prototype/arena?${new URLSearchParams({ mode: "solo", cat: selected })}`;
  }

  const canStart = Boolean(selected && enabled && active && !active.completed);
  const tone = selected ? CLUB_TONE[selected] ?? "tone-pitch" : "tone-pitch";

  return (
    <div className="club-campaign pb-6">
      <header className={`club-campaign-hero ${tone}`}>
        <div className="club-campaign-pitch" aria-hidden />
        <div className="relative z-10">
          <p className="club-campaign-kicker">مسیر باشگاه</p>
          <h1 className="font-display club-campaign-title">۷ خان تا تخصص</h1>
          <p className="club-campaign-sub">باشگاهت را انتخاب کن و خان‌ها را رد کن</p>
        </div>
      </header>

      {error ? (
        <p className="mx-1 mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      ) : null}
      {!enabled ? (
        <p className="mx-1 mt-3 rounded-xl border border-border/50 bg-bg/40 px-3 py-3 text-center text-xs font-bold text-secondary">
          مسیر باشگاه الان خاموش است
        </p>
      ) : null}

      <section className="mt-4" aria-label="انتخاب باشگاه">
        <div className="mb-2 flex items-end justify-between px-1">
          <h2 className="text-[13px] font-black text-text">تیم تو</h2>
          {!loading ? (
            <span className="text-[10px] font-bold text-secondary">
              بکش تا ببینی
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="club-team-rail" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="club-team-chip club-team-skeleton" />
            ))}
          </div>
        ) : clubs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/55 bg-bg/30 px-3 py-4 text-center text-[12px] font-bold text-secondary">
            هنوز باشگاهی آماده نیست
          </p>
        ) : (
          <div className="club-team-rail" role="list">
            {clubs.map((c) => {
              const on = selected === c.slug;
              const progress = c.completed ? 7 : Math.max(0, c.clearedKhans);
              return (
                <button
                  key={c.slug}
                  type="button"
                  role="listitem"
                  onClick={() => setSelected(c.slug)}
                  className={`club-team-chip ${CLUB_TONE[c.slug] ?? "tone-pitch"} ${on ? "is-on" : ""}`}
                >
                  <span className="club-team-mark" aria-hidden>
                    {CLUB_MARK[c.slug] ?? c.titleFa.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1 text-right">
                    <span className="block truncate text-[12px] font-black text-text">
                      {c.titleFa}
                    </span>
                    <span className="club-team-ticks" aria-hidden>
                      {Array.from({ length: 7 }, (_, i) => (
                        <i
                          key={i}
                          className={i < progress ? "is-lit" : undefined}
                        />
                      ))}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {active ? (
        <section
          key={active.slug}
          className={`club-stage ${tone}`}
          aria-label="مسیر هفت خان"
        >
          <div className="club-stage-pitch" aria-hidden />
          <div className="relative z-10">
            <div className="club-stage-head">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className={`club-stage-crest ${tone}`} aria-hidden>
                  {CLUB_MARK[active.slug] ?? active.titleFa.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <h2 className="font-display truncate text-[22px] font-black leading-none text-text">
                    {active.titleFa}
                  </h2>
                  <p className="mt-1 text-[11px] font-bold text-secondary">
                    {active.completed
                      ? "قهرمان این مسیر شدی"
                      : currentNode
                        ? `خان ${faNum(active.currentKhan)} · ${shortTitle(currentNode.titleFa)}`
                        : "آماده"}
                  </p>
                </div>
              </div>
              <div
                className="club-stage-lives"
                title={`${faNum(maxWrongs)} جان در هر خان · ${faNum(questionCount)} سؤال`}
                aria-label={`${faNum(maxWrongs)} جان · ${faNum(questionCount)} سؤال`}
              >
                {Array.from({ length: maxWrongs }, (_, i) => (
                  <span key={i} aria-hidden>
                    ♥
                  </span>
                ))}
                <span className="club-stage-lives-meta">
                  {faNum(maxWrongs)} جان · {faNum(questionCount)} سؤال
                </span>
              </div>
            </div>

            <div
              className="club-stage-meter"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="پیشرفت مسیر"
            >
              <span style={{ width: `${progressPct}%` }} />
            </div>

            <ol className="club-khan-path">
              {active.khans.map((k, i) => (
                <li key={k.code} className={`club-khan-node is-${k.status}`}>
                  {i > 0 ? <span className="club-khan-bridge" aria-hidden /> : null}
                  <div className="club-khan-orb">
                    {k.status === "cleared" ? (
                      <span aria-hidden>★</span>
                    ) : k.status === "current" ? (
                      <span aria-hidden>▶</span>
                    ) : (
                      <span>{faNum(k.khan)}</span>
                    )}
                  </div>
                  <span className="club-khan-label">{shortTitle(k.titleFa)}</span>
                </li>
              ))}
            </ol>

            <div className="club-stage-meta">
              <span className="club-chip-meta">{faNum(questionCount)} سؤال</span>
              <span className="club-chip-meta">آسان تا سخت</span>
              <span className="club-chip-meta">سیو خودکار</span>
            </div>

            <Link
              href={startHref()}
              aria-disabled={!canStart}
              className={`game-btn-emerald club-stage-cta ${!canStart ? "is-disabled" : ""}`}
            >
              {active.completed ? (
                "مسیر کامل شد ★"
              ) : (
                <>
                  <span className="club-cta-whistle" aria-hidden />
                  شروع خان {faNum(active.currentKhan)}
                </>
              )}
            </Link>
          </div>
        </section>
      ) : null}

      <section className="club-showcase-strip" aria-label="ویترین بج">
        <div className="club-showcase-head">
          <h2>ویترین بج</h2>
          <Link href="/prototype/profile" className="text-[10px] font-black text-coin">
            {showcase.length > 0
              ? `پروفایل · ${faNum(showcase.length)}`
              : "نمونه · پروفایل"}
          </Link>
        </div>
        <div className="badge-vitrin" role="list">
          {showcase.length > 0
            ? showcase.map((b) => (
                <div key={`${b.clubSlug}-${b.tierCode}-${b.unlockedAt}`} role="listitem">
                  <BadgeMedal
                    badgeKey={b.badgeKey}
                    tierCode={b.tierCode}
                    khan={b.khan}
                    titleFa={b.titleFa}
                    subtitleFa={b.clubTitleFa}
                    size="sm"
                  />
                </div>
              ))
            : null}
          {sampleShowcaseBadges()
            .filter((s) => !showcase.some((u) => u.badgeKey === s.key))
            .slice(0, showcase.length > 0 ? 5 : 16)
            .map((b) => (
              <div key={`sample-${b.key}`} role="listitem">
                <BadgeMedal
                  badgeKey={b.key}
                  titleFa={b.titleFa}
                  subtitleFa={showcase.length > 0 ? "قفل" : b.rarityFa}
                  locked
                  size="sm"
                />
              </div>
            ))}
        </div>
      </section>

      <div className="mt-3.5 flex items-center justify-center gap-4 px-1">
        <Link href="/prototype/shop" className="club-footer-link is-coin">
          شاپ کارت
        </Link>
        <Link href="/prototype/profile" className="club-footer-link is-primary">
          ویترین
        </Link>
        <Link href="/prototype/solo" className="club-footer-link">
          سولو
        </Link>
      </div>
    </div>
  );
}
