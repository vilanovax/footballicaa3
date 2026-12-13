"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminGuide,
  AdminInput,
  AdminLabel,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";
import { adminGet, invalidateAdminCache, peekAdminCache } from "@/lib/admin-client";

type KhanDef = {
  khan: number;
  code: string;
  titleFa: string;
  difficulty: string;
  sortOrder: number;
};

type KhanPool = {
  khan: number;
  code: string;
  titleFa: string;
  difficulty: string;
  preferredPool: number;
  preferredNeeded?: number;
  status: "ready" | "fallback" | "blocked";
};

type ClubRow = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  scope: string;
  isActive: boolean;
  sortOrder: number;
  poolTotal: number;
  byDifficulty: Record<string, number>;
  playable: boolean;
  khanPools: KhanPool[];
};

type Settings = {
  clubPathEnabled: boolean;
  clubMinPool: number;
  clubQuestionCount: number;
  clubMaxWrongs: number;
};

type ClubsRes = {
  ok?: boolean;
  error?: string;
  settings?: Settings;
  khans?: KhanDef[];
  clubs?: ClubRow[];
  preferredNeeded?: number;
  howTo?: { summary: string; steps: string[] };
};

const CLUBS_API = "/api/admin/clubs";

type TabId = "clubs" | "ladder";

const DIFF_OPTS = [
  { value: "EASY", label: "آسان" },
  { value: "MEDIUM", label: "متوسط" },
  { value: "HARD", label: "سخت" },
  { value: "EXPERT", label: "خبره" },
  { value: "LEGENDARY", label: "افسانه‌ای" },
] as const;

const DIFF_FA: Record<string, string> = {
  EASY: "آ",
  MEDIUM: "م",
  HARD: "س",
  EXPERT: "خ",
  LEGENDARY: "اف",
};

const DIFF_FA_FULL: Record<string, string> = {
  EASY: "آسان",
  MEDIUM: "متوسط",
  HARD: "سخت",
  EXPERT: "خبره",
  LEGENDARY: "افسانه‌ای",
};

const STATUS_FA: Record<KhanPool["status"], { label: string; tone: "ok" | "warn" | "danger" }> = {
  ready: { label: "آماده", tone: "ok" },
  fallback: { label: "از کل بانک", tone: "warn" },
  blocked: { label: "کمبود", tone: "danger" },
};

const DOT: Record<KhanPool["status"], string> = {
  ready: "bg-primary",
  fallback: "bg-coin",
  blocked: "bg-danger",
};

function khansEqual(a: KhanDef[], b: KhanDef[]) {
  if (a.length !== b.length) return false;
  return a.every(
    (k, i) =>
      k.khan === b[i]?.khan &&
      k.code === b[i]?.code &&
      k.titleFa === b[i]?.titleFa &&
      k.difficulty === b[i]?.difficulty,
  );
}

function readyCount(club: ClubRow) {
  return club.khanPools.filter((k) => k.status === "ready").length;
}

function poolShort(club: ClubRow) {
  return (["EASY", "MEDIUM", "HARD"] as const)
    .map((d) => {
      const n = club.byDifficulty[d] ?? 0;
      return n > 0 ? `${DIFF_FA[d]}${faNum(n)}` : null;
    })
    .filter(Boolean)
    .join(" · ");
}

export default function AdminClubsPage() {
  const boot = peekAdminCache<ClubsRes>(CLUBS_API);
  const [tab, setTab] = useState<TabId>("clubs");
  const [settings, setSettings] = useState<Settings>(
    boot?.settings ?? {
      clubPathEnabled: true,
      clubMinPool: 5,
      clubQuestionCount: 10,
      clubMaxWrongs: 3,
    },
  );
  const [baselineSettings, setBaselineSettings] = useState<Settings | null>(
    boot?.settings ?? null,
  );
  const [khans, setKhans] = useState<KhanDef[]>(boot?.khans ?? []);
  const [baselineKhans, setBaselineKhans] = useState<KhanDef[]>(boot?.khans ?? []);
  const [clubs, setClubs] = useState<ClubRow[]>(boot?.clubs ?? []);
  const [howTo, setHowTo] = useState<{ summary: string; steps: string[] } | null>(
    boot?.howTo ?? null,
  );
  const [preferredNeeded, setPreferredNeeded] = useState(boot?.preferredNeeded ?? 5);
  const [loading, setLoading] = useState(!boot?.settings || !boot?.khans);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const dirty =
    !!baselineSettings &&
    (settings.clubPathEnabled !== baselineSettings.clubPathEnabled ||
      settings.clubMinPool !== baselineSettings.clubMinPool ||
      settings.clubQuestionCount !== baselineSettings.clubQuestionCount ||
      settings.clubMaxWrongs !== baselineSettings.clubMaxWrongs ||
      !khansEqual(khans, baselineKhans));

  const applyClubs = useCallback((data: ClubsRes) => {
    if (!data.settings || !data.khans) return false;
    setSettings(data.settings);
    setBaselineSettings(data.settings);
    setKhans(data.khans);
    setBaselineKhans(data.khans);
    setClubs(data.clubs ?? []);
    setPreferredNeeded(data.preferredNeeded ?? 5);
    setHowTo(data.howTo ?? null);
    return true;
  }, []);

  const load = useCallback(
    async (opts?: { soft?: boolean; bust?: boolean }) => {
      const cached = peekAdminCache<ClubsRes>(CLUBS_API);
      if (cached?.settings && cached.khans && !opts?.bust) {
        applyClubs(cached);
        if (!opts?.soft) setLoading(false);
      } else if (!opts?.soft && !cached?.settings) {
        setLoading(true);
      }
      setError("");
      try {
        const data = await adminGet<ClubsRes>(CLUBS_API, {
          bust: opts?.bust || Boolean(cached),
        });
        if (!data.ok || !applyClubs(data)) {
          setError(data.error || "بارگذاری ناموفق");
          return;
        }
        setOkMsg("");
      } catch {
        setError("اتصال به سرور قطع شد");
      } finally {
        setLoading(false);
      }
    },
    [applyClubs],
  );

  useEffect(() => {
    void load({ soft: Boolean(boot?.settings) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const playableCount = useMemo(() => clubs.filter((c) => c.playable).length, [clubs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clubs;
    return clubs.filter(
      (c) => c.titleFa.includes(q) || c.slug.toLowerCase().includes(q),
    );
  }, [clubs, query]);

  async function save() {
    setSaving(true);
    setError("");
    setOkMsg("");
    try {
      const res = await fetch("/api/admin/clubs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings, khans }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        settings?: Settings;
        khans?: KhanDef[];
        clubs?: ClubRow[];
        preferredNeeded?: number;
      };
      if (!res.ok || !data.ok || !data.settings || !data.khans) {
        setError(data.error || "ذخیره ناموفق");
        return;
      }
      invalidateAdminCache(CLUBS_API);
      setSettings(data.settings);
      setBaselineSettings(data.settings);
      setKhans(data.khans);
      setBaselineKhans(data.khans);
      setClubs(data.clubs ?? []);
      if (typeof data.preferredNeeded === "number") setPreferredNeeded(data.preferredNeeded);
      setOkMsg("ذخیره شد");
    } catch {
      setError("ذخیره شکست خورد");
    } finally {
      setSaving(false);
    }
  }

  async function toggleClub(club: ClubRow) {
    setError("");
    try {
      const res = await fetch("/api/admin/clubs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ club: { id: club.id, isActive: !club.isActive } }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; clubs?: ClubRow[] };
      if (!res.ok || !data.ok) {
        setError(data.error || "تغییر وضعیت ناموفق");
        return;
      }
      invalidateAdminCache(CLUBS_API);
      setClubs(data.clubs ?? []);
      setOkMsg(club.isActive ? "باشگاه غیرفعال شد" : "باشگاه فعال شد");
    } catch {
      setError("تغییر وضعیت شکست خورد");
    }
  }

  async function createClub() {
    if (!newTitle.trim()) {
      setError("نام باشگاه لازم است");
      return;
    }
    setCreating(true);
    setError("");
    try {
      const res = await fetch("/api/admin/clubs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: newSlug.trim() || undefined,
          titleFa: newTitle.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "ساخت باشگاه ناموفق");
        return;
      }
      invalidateAdminCache(CLUBS_API);
      setNewSlug("");
      setNewTitle("");
      setShowCreate(false);
      setOkMsg("باشگاه ساخته شد");
      await load({ soft: true, bust: true });
    } catch {
      setError("ساخت باشگاه شکست خورد");
    } finally {
      setCreating(false);
    }
  }

  function updateKhan(index: number, patch: Partial<KhanDef>) {
    setKhans((prev) => prev.map((k, i) => (i === index ? { ...k, ...patch } : k)));
  }

  return (
    <div className="space-y-3">
      <AdminPageHeader
        title="هفت خان باشگاهی"
        subtitle={`${faNum(playableCount)}/${faNum(clubs.length)} قابل بازی · آستانه سختی ${faNum(preferredNeeded)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {dirty ? <AdminBadge tone="warn">ذخیره‌نشده</AdminBadge> : null}
            <AdminButton type="button" disabled={!dirty || saving} onClick={() => void save()}>
              {saving ? "…" : "ذخیره"}
            </AdminButton>
            <Link
              href="/prototype/clubs"
              className="rounded-xl border border-border/60 bg-elevated/40 px-3 py-2 text-[11px] font-black text-secondary"
            >
              پیش‌نمایش
            </Link>
          </div>
        }
      />

      {howTo ? (
        <AdminGuide
          title="راهنما"
          summary={howTo.summary}
          steps={howTo.steps}
          defaultOpen={false}
        />
      ) : null}

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      <div className="flex gap-1 rounded-xl border border-border/50 bg-[#0f1824] p-1">
        {(
          [
            { id: "clubs" as const, label: "باشگاه‌ها" },
            { id: "ladder" as const, label: "نردبان و تنظیمات" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-lg px-3 py-2 text-[12px] font-black transition ${
              tab === t.id
                ? "bg-primary/15 text-primary"
                : "text-secondary hover:bg-elevated/40 hover:text-text"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <AdminSkeleton rows={5} />
      ) : tab === "ladder" ? (
        <AdminPanel className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-[12px] font-black text-text">
              <input
                type="checkbox"
                checked={settings.clubPathEnabled}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, clubPathEnabled: e.target.checked }))
                }
                className="h-4 w-4 accent-[var(--primary)]"
              />
              هفت خان فعال
            </label>
            <AdminBadge tone={settings.clubPathEnabled ? "ok" : "warn"}>
              {settings.clubPathEnabled ? "روشن" : "خاموش"}
            </AdminBadge>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <AdminLabel label="حداقل بانک">
              <AdminInput
                type="number"
                min={1}
                max={50}
                value={String(settings.clubMinPool)}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    clubMinPool: Number(e.target.value) || 1,
                  }))
                }
              />
            </AdminLabel>
            <AdminLabel label="سؤال هر خان">
              <AdminInput
                type="number"
                min={5}
                max={30}
                value={String(settings.clubQuestionCount)}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    clubQuestionCount: Number(e.target.value) || 5,
                  }))
                }
              />
            </AdminLabel>
            <AdminLabel label="حداکثر غلط">
              <AdminInput
                type="number"
                min={1}
                max={10}
                value={String(settings.clubMaxWrongs)}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    clubMaxWrongs: Number(e.target.value) || 1,
                  }))
                }
              />
            </AdminLabel>
          </div>

          <div className="border-t border-border/30 pt-3">
            <h2 className="mb-2 text-sm font-black text-text">نردبان سراسری ۷ خان</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-border/40 text-right text-[11px] text-secondary">
                    <th className="py-1.5 pe-2 font-black">#</th>
                    <th className="py-1.5 pe-2 font-black">کد</th>
                    <th className="py-1.5 pe-2 font-black">عنوان بج</th>
                    <th className="py-1.5 pe-2 font-black">سختی</th>
                  </tr>
                </thead>
                <tbody>
                  {khans.map((k, i) => (
                    <tr key={k.khan} className="border-b border-border/20">
                      <td className="py-1.5 pe-2 font-bold text-text">{faNum(k.khan)}</td>
                      <td className="py-1.5 pe-2">
                        <AdminInput
                          value={k.code}
                          className="!py-1.5"
                          onChange={(e) =>
                            updateKhan(i, {
                              code: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""),
                            })
                          }
                        />
                      </td>
                      <td className="py-1.5 pe-2">
                        <AdminInput
                          value={k.titleFa}
                          className="!py-1.5"
                          onChange={(e) => updateKhan(i, { titleFa: e.target.value })}
                        />
                      </td>
                      <td className="py-1.5 pe-2">
                        <AdminSelect
                          value={k.difficulty}
                          className="!py-1.5"
                          onChange={(e) => updateKhan(i, { difficulty: e.target.value })}
                        >
                          {DIFF_OPTS.map((d) => (
                            <option key={d.value} value={d.value}>
                              {d.label}
                            </option>
                          ))}
                        </AdminSelect>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </AdminPanel>
      ) : (
        <AdminPanel className="space-y-2 !p-0 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-border/40 px-3 py-2.5">
            <AdminInput
              value={query}
              placeholder="جستجوی باشگاه…"
              className="!py-1.5 max-w-[220px]"
              onChange={(e) => setQuery(e.target.value)}
            />
            <span className="text-[11px] font-bold text-secondary">
              {faNum(filtered.length)} باشگاه
            </span>
            <div className="ms-auto flex items-center gap-2">
              <Link
                href="/admin/questions"
                className="rounded-lg border border-border/60 px-2.5 py-1.5 text-[10px] font-black text-secondary hover:bg-elevated/40"
              >
                بانک سؤال
              </Link>
              <AdminButton
                type="button"
                variant="soft"
                className="!px-2.5 !py-1.5 !text-[11px]"
                onClick={() => setShowCreate((v) => !v)}
              >
                {showCreate ? "بستن" : "+ باشگاه"}
              </AdminButton>
            </div>
          </div>

          {showCreate ? (
            <div className="flex flex-wrap items-end gap-2 border-b border-border/30 bg-primary/[0.04] px-3 py-2.5">
              <AdminLabel label="نام" className="min-w-[140px] flex-1">
                <AdminInput
                  value={newTitle}
                  placeholder="پرسپولیس"
                  className="!py-1.5"
                  onChange={(e) => setNewTitle(e.target.value)}
                />
              </AdminLabel>
              <AdminLabel label="slug" className="min-w-[140px] flex-1">
                <AdminInput
                  value={newSlug}
                  placeholder="club-persepolis"
                  className="!py-1.5"
                  onChange={(e) => setNewSlug(e.target.value)}
                />
              </AdminLabel>
              <AdminButton
                type="button"
                disabled={creating}
                className="!py-1.5"
                onClick={() => void createClub()}
              >
                {creating ? "…" : "ساخت"}
              </AdminButton>
            </div>
          ) : null}

          {filtered.length === 0 ? (
            <ul>
              <AdminEmpty>
                {clubs.length === 0 ? "باشگاهی نیست — یکی بساز" : "نتیجه‌ای نیست"}
              </AdminEmpty>
            </ul>
          ) : (
            <ul className="divide-y divide-border/25">
              {filtered.map((club) => {
                const open = expandedId === club.id;
                const ready = readyCount(club);
                const short = poolShort(club);
                return (
                  <li key={club.id}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2 text-right"
                        onClick={() => setExpandedId(open ? null : club.id)}
                      >
                        <span className="w-4 shrink-0 text-[10px] text-secondary">
                          {open ? "▾" : "▸"}
                        </span>
                        <span className="truncate text-[13px] font-black text-text">
                          {club.titleFa}
                        </span>
                        {!club.isActive ? <AdminBadge tone="warn">خاموش</AdminBadge> : null}
                        {!club.playable ? (
                          <AdminBadge tone="danger">غیرقابل</AdminBadge>
                        ) : ready < 7 ? (
                          <AdminBadge tone="warn">
                            {faNum(ready)}/۷ آماده
                          </AdminBadge>
                        ) : (
                          <AdminBadge tone="ok">کامل</AdminBadge>
                        )}
                      </button>

                      <span
                        className="font-mono text-[10px] text-secondary"
                        title="بانک به‌تفکیک سختی"
                      >
                        {faNum(club.poolTotal)}
                        {short ? ` · ${short}` : ""}
                      </span>

                      <div
                        className="flex items-center gap-0.5"
                        title="وضعیت خان ۱→۷"
                        aria-label="وضعیت هفت خان"
                      >
                        {club.khanPools.map((kp) => (
                          <span
                            key={kp.khan}
                            className={`h-2 w-2 rounded-full ${DOT[kp.status]}`}
                            title={`خان ${kp.khan}: ${STATUS_FA[kp.status].label}`}
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        <Link
                          href="/admin/questions"
                          className="rounded-md px-2 py-1 text-[10px] font-black text-secondary hover:bg-elevated/50"
                          onClick={(e) => e.stopPropagation()}
                        >
                          سؤال
                        </Link>
                        <button
                          type="button"
                          className="rounded-md px-2 py-1 text-[10px] font-black text-secondary hover:bg-elevated/50"
                          onClick={() => void toggleClub(club)}
                        >
                          {club.isActive ? "خاموش" : "روشن"}
                        </button>
                      </div>
                    </div>

                    {open ? (
                      <div className="border-t border-border/20 bg-[#0c141f] px-3 py-2">
                        <div className="mb-1.5 flex flex-wrap gap-2 text-[10px] font-bold text-secondary">
                          <span className="font-mono">{club.slug}</span>
                          {Object.entries(club.byDifficulty)
                            .filter(([, n]) => n > 0)
                            .map(([d, n]) => (
                              <span key={d}>
                                {DIFF_FA_FULL[d] ?? d}: {faNum(n)}
                              </span>
                            ))}
                        </div>
                        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-7">
                          {club.khanPools.map((kp) => {
                            const st = STATUS_FA[kp.status];
                            return (
                              <div
                                key={kp.khan}
                                className="rounded-lg border border-border/40 px-2 py-1.5"
                              >
                                <div className="text-[10px] font-black text-text">
                                  {faNum(kp.khan)}. {DIFF_FA_FULL[kp.difficulty] ?? kp.difficulty}
                                </div>
                                <div className="mt-0.5 font-mono text-[10px] text-secondary">
                                  {faNum(kp.preferredPool)}/
                                  {faNum(kp.preferredNeeded ?? preferredNeeded)}
                                </div>
                                <div className="mt-1">
                                  <AdminBadge tone={st.tone}>{st.label}</AdminBadge>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </AdminPanel>
      )}
    </div>
  );
}
