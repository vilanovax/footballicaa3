"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminGuide,
  AdminInput,
  AdminList,
  AdminPageHeader,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminStatChip,
  AdminSuccess,
  faNum,
  useDebouncedValue,
} from "@/components/admin/adminUi";

type MissionStats = {
  periodKey: string;
  started: number;
  inProgress: number;
  completed: number;
  claimed: number;
  completionRate: number;
  claimRate: number;
};

type Mission = {
  id: string;
  code: string;
  titleFa: string;
  period: string;
  metric: string;
  metricValue: number;
  target: number;
  xpReward: number;
  coinReward: number;
  moneyReward: number;
  isActive: boolean;
  stats: MissionStats;
};

type Draft = {
  titleFa: string;
  target: number;
  metricValue: number;
  xpReward: number;
  coinReward: number;
  moneyReward: number;
};

type Summary = {
  total: number;
  active: number;
  inactive: number;
  daily: number;
  weekly: number;
  periodKeys: { daily: string; weekly: string };
  started: number;
  completed: number;
  claimed: number;
  rewardsPaid: { xp: number; coin: number; money: number };
};

const METRIC_LABEL: Record<string, string> = {
  classic_match: "بازی کلاسیک",
  ranked_match: "دوئل رنکد",
  ranked_win: "برد رنکد",
  correct_answers: "پاسخ صحیح",
  solo_score_ge: "رکورد سولو ≥",
};

function emptyDraft(m: Mission): Draft {
  return {
    titleFa: m.titleFa,
    target: m.target,
    metricValue: m.metricValue,
    xpReward: m.xpReward,
    coinReward: m.coinReward,
    moneyReward: m.moneyReward,
  };
}

export default function AdminMissionsPage() {
  const [rows, setRows] = useState<Mission[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 200);
  const [periodFilter, setPeriodFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState<"code" | "completion" | "claimed" | "reward">("code");

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    if (!opts?.soft) setLoading(true);
    try {
      const res = await fetch("/api/admin/missions");
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        missions?: Mission[];
        summary?: Summary;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "بارگذاری ناموفق");
        return;
      }
      setError("");
      const missions = data.missions ?? [];
      setRows(missions);
      setSummary(data.summary ?? null);
      setDrafts((prev) => {
        const next: Record<string, Draft> = {};
        for (const m of missions) {
          const baseline = emptyDraft(m);
          const old = prev[m.id];
          next[m.id] =
            old &&
            (old.titleFa !== baseline.titleFa ||
              old.target !== baseline.target ||
              old.metricValue !== baseline.metricValue ||
              old.xpReward !== baseline.xpReward ||
              old.coinReward !== baseline.coinReward ||
              old.moneyReward !== baseline.moneyReward)
              ? old
              : baseline;
        }
        return next;
      });
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function isDirty(m: Mission) {
    const d = drafts[m.id];
    if (!d) return false;
    return (
      d.titleFa !== m.titleFa ||
      d.target !== m.target ||
      d.metricValue !== m.metricValue ||
      d.xpReward !== m.xpReward ||
      d.coinReward !== m.coinReward ||
      d.moneyReward !== m.moneyReward
    );
  }

  const dirtyCount = useMemo(
    () => rows.filter((m) => isDirty(m)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, drafts],
  );

  const filtered = useMemo(() => {
    const needle = debouncedQ.trim().toLowerCase();
    let list = rows;
    if (periodFilter) list = list.filter((m) => m.period === periodFilter);
    if (statusFilter === "active") list = list.filter((m) => m.isActive);
    if (statusFilter === "inactive") list = list.filter((m) => !m.isActive);
    if (needle) {
      list = list.filter(
        (m) =>
          m.titleFa.includes(debouncedQ.trim()) ||
          m.code.toLowerCase().includes(needle) ||
          m.metric.toLowerCase().includes(needle),
      );
    }
    return [...list].sort((a, b) => {
      if (sort === "completion") return b.stats.completionRate - a.stats.completionRate;
      if (sort === "claimed") return b.stats.claimed - a.stats.claimed;
      if (sort === "reward") {
        const ra = a.xpReward + a.coinReward + a.moneyReward;
        const rb = b.xpReward + b.coinReward + b.moneyReward;
        return rb - ra;
      }
      return a.code.localeCompare(b.code);
    });
  }, [rows, debouncedQ, periodFilter, statusFilter, sort]);

  async function patch(
    id: string,
    body: Record<string, unknown>,
    successMsg = "ذخیره شد",
    opts?: { resetDraft?: boolean },
  ) {
    setBusyId(id);
    setOkMsg("");
    try {
      const res = await fetch("/api/admin/missions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...body }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        mission?: Partial<Mission> & { id: string };
      };
      if (!res.ok || !data.ok || !data.mission) {
        setError(data.error || "ذخیره ناموفق");
        return false;
      }
      setError("");
      setOkMsg(successMsg);
      const mission = data.mission;
      const current = rows.find((m) => m.id === id);
      const merged: Mission | null = current
        ? { ...current, ...mission, stats: current.stats }
        : null;
      if (merged) {
        setRows((prev) => prev.map((m) => (m.id === id ? merged : m)));
        if (opts?.resetDraft) setDrafts((d) => ({ ...d, [id]: emptyDraft(merged) }));
      }
      if (typeof body.isActive === "boolean") {
        setSummary((s) =>
          s
            ? {
                ...s,
                active: Math.max(0, s.active + (body.isActive ? 1 : -1)),
                inactive: Math.max(0, s.inactive + (body.isActive ? -1 : 1)),
              }
            : s,
        );
      }
      return true;
    } finally {
      setBusyId(null);
    }
  }

  async function saveDraft(m: Mission) {
    const d = drafts[m.id];
    if (!d) return;
    await patch(
      m.id,
      {
        titleFa: d.titleFa,
        target: d.target,
        metricValue: d.metricValue,
        xpReward: d.xpReward,
        coinReward: d.coinReward,
        moneyReward: d.moneyReward,
      },
      "تغییرات مأموریت ذخیره شد",
      { resetDraft: true },
    );
  }

  async function saveAllDirty() {
    const dirty = rows.filter((m) => isDirty(m));
    if (!dirty.length) return;
    setOkMsg("");
    let ok = 0;
    for (const m of dirty) {
      const d = drafts[m.id];
      if (!d) continue;
      const success = await patch(
        m.id,
        {
          titleFa: d.titleFa,
          target: d.target,
          metricValue: d.metricValue,
          xpReward: d.xpReward,
          coinReward: d.coinReward,
          moneyReward: d.moneyReward,
        },
        "ذخیره شد",
        { resetDraft: true },
      );
      if (success) ok += 1;
    }
    if (ok) setOkMsg(`${faNum(ok)} مأموریت ذخیره شد`);
  }

  function updateDraft(id: string, patchBody: Partial<Draft>) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? emptyDraft(rows.find((r) => r.id === id)!)), ...patchBody },
    }));
  }

  function resetDraft(m: Mission) {
    setDrafts((prev) => ({ ...prev, [m.id]: emptyDraft(m) }));
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="مأموریت‌ها"
        subtitle="ویرایش تعاریف، پاداش و گزارش دوره جاری"
        action={
          dirtyCount > 0 ? (
            <AdminButton disabled={Boolean(busyId)} onClick={() => void saveAllDirty()}>
              ذخیره همه ({faNum(dirtyCount)})
            </AdminButton>
          ) : null
        }
      />

      <AdminGuide
        summary="تعریف مأموریت‌ها، پاداش‌ها و گزارش دوره جاری (روزانه/هفتگی تهران) را اینجا مدیریت کن."
        steps={[
          "کارت‌های بالا آمار کلی شروع، تکمیل، دریافت و پاداش پرداخت‌شده را نشان می‌دهند.",
          "با جستجو، دوره و وضعیت فیلتر کن؛ سورت بر اساس تکمیل یا دریافت است.",
          "«ویرایش» را باز کن، عنوان/هدف/پاداش را عوض کن و «ذخیره تغییرات» بزن؛ تغییرات ذخیره‌نشده زرد می‌مانند.",
          "فعال/غیرفعال فوری است؛ «ذخیره همه» همه پیش‌نویس‌های باز را یک‌جا می‌نویسد.",
        ]}
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {summary ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ReportCard
            label="فعال / کل"
            value={`${faNum(summary.active)} / ${faNum(summary.total)}`}
            hint={`${faNum(summary.daily)} روزانه · ${faNum(summary.weekly)} هفتگی`}
          />
          <ReportCard
            label="شروع‌شده (دوره)"
            value={faNum(summary.started)}
            hint={`روزانه ${summary.periodKeys.daily} · هفتگی ${summary.periodKeys.weekly}`}
          />
          <ReportCard
            label="تکمیل / دریافت"
            value={`${faNum(summary.completed)} / ${faNum(summary.claimed)}`}
            hint={
              summary.completed
                ? `نرخ دریافت ${faNum(Math.round((summary.claimed / summary.completed) * 100))}٪`
                : "هنوز تکمیل نشده"
            }
          />
          <ReportCard
            label="پاداش پرداخت‌شده"
            value={`${faNum(summary.rewardsPaid.xp)} XP`}
            hint={`سکه ${faNum(summary.rewardsPaid.coin)} · پول ${faNum(summary.rewardsPaid.money)}`}
          />
        </div>
      ) : null}

      <AdminPanel className="space-y-3 !p-3">
        <div className="flex flex-wrap gap-2">
          <AdminInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو عنوان / کد / متریک…"
            className="min-w-[12rem] flex-1"
          />
          <AdminSelect
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="w-auto min-w-[8rem]"
          >
            <option value="">همه دوره‌ها</option>
            <option value="daily">روزانه</option>
            <option value="weekly">هفتگی</option>
          </AdminSelect>
          <AdminSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-auto min-w-[8rem]"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="active">فعال</option>
            <option value="inactive">خاموش</option>
          </AdminSelect>
          <AdminSelect
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="w-auto min-w-[9rem]"
          >
            <option value="code">سورت: کد</option>
            <option value="completion">سورت: تکمیل</option>
            <option value="claimed">سورت: دریافت</option>
            <option value="reward">سورت: پاداش</option>
          </AdminSelect>
        </div>
      </AdminPanel>

      {loading && rows.length === 0 ? <AdminSkeleton rows={4} /> : null}

      <ul className="space-y-3">
        {filtered.map((m) => {
          const d = drafts[m.id] ?? emptyDraft(m);
          const dirty = isDirty(m);
          const busy = busyId === m.id;
          const open = expandedId === m.id || dirty;

          return (
            <li key={m.id}>
              <AdminPanel className={`${dirty ? "border-coin/40" : ""} ${m.isActive ? "" : "opacity-80"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-text">{m.titleFa}</span>
                      <AdminBadge tone={m.period === "daily" ? "info" : "warn"}>
                        {m.period === "daily" ? "روزانه" : "هفتگی"}
                      </AdminBadge>
                      <AdminBadge tone={m.isActive ? "ok" : "muted"}>
                        {m.isActive ? "فعال" : "خاموش"}
                      </AdminBadge>
                      {dirty ? <AdminBadge tone="warn">ذخیره‌نشده</AdminBadge> : null}
                    </div>
                    <div className="mt-1 text-[11px] font-bold text-secondary" dir="ltr">
                      {m.code} · {m.metric}
                      {m.metricValue ? ` ≥${m.metricValue}` : ""} · {m.stats.periodKey}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <AdminStatChip
                        label="شروع"
                        value={faNum(m.stats.started)}
                        tone="text-rating"
                      />
                      <AdminStatChip
                        label="در حال"
                        value={faNum(m.stats.inProgress)}
                        tone="text-coin"
                      />
                      <AdminStatChip
                        label="تکمیل"
                        value={`${faNum(m.stats.completed)} (${faNum(m.stats.completionRate)}٪)`}
                        tone="text-primary"
                      />
                      <AdminStatChip
                        label="دریافت"
                        value={`${faNum(m.stats.claimed)} (${faNum(m.stats.claimRate)}٪)`}
                        tone="text-money"
                      />
                      <AdminStatChip label="هدف" value={faNum(m.target)} />
                      <AdminStatChip label="XP" value={faNum(m.xpReward)} tone="text-xp" />
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <AdminButton
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setExpandedId(open && !dirty ? null : m.id)}
                      className="px-3 py-1.5 text-xs"
                    >
                      {open ? "بستن" : "ویرایش"}
                    </AdminButton>
                    <AdminButton
                      variant={m.isActive ? "soft" : "ghost"}
                      disabled={busy}
                      onClick={() =>
                        void patch(
                          m.id,
                          { isActive: !m.isActive },
                          m.isActive ? "خاموش شد" : "فعال شد",
                        )
                      }
                      className="px-3 py-1.5 text-xs"
                    >
                      {m.isActive ? "غیرفعال" : "فعال"}
                    </AdminButton>
                  </div>
                </div>

                {open ? (
                  <div className="mt-3 space-y-2.5 border-t border-border/35 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] font-black text-secondary">
                        ویرایش ·{" "}
                        <span className="text-text" dir="ltr">
                          {m.code}
                        </span>
                        {" · "}
                        {METRIC_LABEL[m.metric] ?? m.metric}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <AdminButton
                          disabled={busy || !dirty}
                          onClick={() => void saveDraft(m)}
                          className="px-3 py-1.5 text-xs"
                        >
                          ذخیره
                        </AdminButton>
                        <AdminButton
                          variant="ghost"
                          disabled={busy || !dirty}
                          onClick={() => {
                            resetDraft(m);
                            setExpandedId(null);
                          }}
                          className="px-3 py-1.5 text-xs"
                        >
                          لغو
                        </AdminButton>
                      </div>
                    </div>

                    <AdminInput
                      value={d.titleFa}
                      disabled={busy}
                      onChange={(e) => updateDraft(m.id, { titleFa: e.target.value })}
                      placeholder="عنوان فارسی"
                      aria-label="عنوان فارسی"
                    />

                    <div
                      className={`grid gap-2 ${
                        m.metric === "solo_score_ge"
                          ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
                          : "grid-cols-2 sm:grid-cols-4"
                      }`}
                    >
                      <CompactNum
                        label="هدف"
                        value={d.target}
                        disabled={busy}
                        dirty={d.target !== m.target}
                        onChange={(n) => updateDraft(m.id, { target: n })}
                      />
                      {m.metric === "solo_score_ge" ? (
                        <CompactNum
                          label="آستانه رکورد"
                          value={d.metricValue}
                          disabled={busy}
                          dirty={d.metricValue !== m.metricValue}
                          onChange={(n) => updateDraft(m.id, { metricValue: n })}
                        />
                      ) : null}
                      <CompactNum
                        label="XP"
                        value={d.xpReward}
                        disabled={busy}
                        dirty={d.xpReward !== m.xpReward}
                        tone="text-xp"
                        onChange={(n) => updateDraft(m.id, { xpReward: n })}
                      />
                      <CompactNum
                        label="سکه"
                        value={d.coinReward}
                        disabled={busy}
                        dirty={d.coinReward !== m.coinReward}
                        tone="text-coin"
                        onChange={(n) => updateDraft(m.id, { coinReward: n })}
                      />
                      <CompactNum
                        label="پول"
                        value={d.moneyReward}
                        disabled={busy}
                        dirty={d.moneyReward !== m.moneyReward}
                        tone="text-money"
                        onChange={(n) => updateDraft(m.id, { moneyReward: n })}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-secondary">
                      <span dir="ltr">{m.stats.periodKey}</span>
                      <span>·</span>
                      <span>شروع {faNum(m.stats.started)}</span>
                      <span>·</span>
                      <span>تکمیل {faNum(m.stats.completed)} ({faNum(m.stats.completionRate)}٪)</span>
                      <span>·</span>
                      <span>دریافت {faNum(m.stats.claimed)} ({faNum(m.stats.claimRate)}٪)</span>
                    </div>
                  </div>
                ) : null}
              </AdminPanel>
            </li>
          );
        })}
      </ul>

      {!loading && filtered.length === 0 ? (
        <AdminList>
          <AdminEmpty>مأموریتی پیدا نشد</AdminEmpty>
        </AdminList>
      ) : null}
    </div>
  );
}

function ReportCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-border/50 bg-[#152032] p-4">
      <div className="text-[11px] font-bold text-secondary">{label}</div>
      <div className="mt-1.5 text-xl font-black tabular-nums text-text">{value}</div>
      {hint ? (
        <div className="mt-1 text-[10px] font-bold text-secondary" dir="auto">
          {hint}
        </div>
      ) : null}
    </div>
  );
}

function CompactNum({
  label,
  value,
  onChange,
  disabled,
  dirty,
  tone = "text-text",
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
  dirty?: boolean;
  tone?: string;
}) {
  function step(delta: number) {
    if (disabled) return;
    onChange(Math.max(0, Math.floor(value) + delta));
  }

  return (
    <div>
      <div className="mb-1 flex items-center gap-1 text-[10px] font-black text-secondary">
        {dirty ? <span className="h-1.5 w-1.5 rounded-full bg-coin" /> : null}
        <span className={tone}>{label}</span>
      </div>
      <div
        className={`flex items-stretch overflow-hidden rounded-xl border bg-[#0f1824] ${
          dirty ? "border-coin/45" : "border-border/60"
        } ${disabled ? "opacity-50" : ""}`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => step(-1)}
          className="w-8 shrink-0 text-sm font-black text-secondary hover:bg-elevated/40 hover:text-text disabled:cursor-not-allowed"
          aria-label={`کاهش ${label}`}
        >
          −
        </button>
        <input
          type="number"
          min={0}
          disabled={disabled}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(Math.max(0, n));
          }}
          className="min-w-0 flex-1 border-x border-border/40 bg-transparent px-1 py-1.5 text-center text-sm font-black tabular-nums text-text outline-none disabled:cursor-not-allowed"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => step(1)}
          className="w-8 shrink-0 text-sm font-black text-secondary hover:bg-elevated/40 hover:text-text disabled:cursor-not-allowed"
          aria-label={`افزایش ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}
