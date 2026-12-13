"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminInput,
  AdminList,
  AdminPageHeader,
  AdminSelect,
  AdminSkeleton,
  AdminSuccess,
  faNum,
  useDebouncedValue,
} from "@/components/admin/adminUi";
import { adminGet, peekAdminCache } from "@/lib/admin-client";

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

type MissionsRes = {
  ok?: boolean;
  error?: string;
  missions?: Mission[];
  summary?: Summary;
};
const MISSIONS_URL = "/api/admin/missions";

export default function AdminMissionsPage() {
  const boot = peekAdminCache<MissionsRes>(MISSIONS_URL);
  const [rows, setRows] = useState<Mission[]>(boot?.missions ?? []);
  const [summary, setSummary] = useState<Summary | null>(boot?.summary ?? null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!boot?.missions?.length);

  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 200);
  const [periodFilter, setPeriodFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState<"code" | "completion" | "claimed" | "reward">("code");

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    const has = Boolean(peekAdminCache<MissionsRes>(MISSIONS_URL)?.missions?.length);
    if (!opts?.soft && !has) setLoading(true);
    try {
      const data = await adminGet<MissionsRes>(MISSIONS_URL, { bust: has });
      if (!data.ok) {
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
      if (!has) setError("اتصال برقرار نشد");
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
      "ذخیره شد",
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
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="مأموریت‌ها"
        subtitle="تعریف · پاداش · گزارش دوره"
        action={
          dirtyCount > 0 ? (
            <AdminButton
              disabled={Boolean(busyId)}
              className="px-2.5! py-1.5! text-[11px]"
              onClick={() => void saveAllDirty()}
            >
              ذخیره همه ({faNum(dirtyCount)})
            </AdminButton>
          ) : null
        }
      />

      <AdminError message={error} />
      <AdminSuccess message={okMsg} />

      {summary ? (
        <div className="flex flex-wrap gap-1.5">
          <Chip>
            فعال <b>{faNum(summary.active)}</b>/{faNum(summary.total)}
          </Chip>
          <Chip>
            روزانه <b>{faNum(summary.daily)}</b> · هفتگی <b>{faNum(summary.weekly)}</b>
          </Chip>
          <Chip>
            شروع <b>{faNum(summary.started)}</b>
          </Chip>
          <Chip>
            تکمیل <b>{faNum(summary.completed)}</b> · دریافت <b>{faNum(summary.claimed)}</b>
          </Chip>
          <Chip>
            پاداش <b className="text-xp">{faNum(summary.rewardsPaid.xp)} XP</b>
          </Chip>
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <AdminInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو: عنوان · کد"
          aria-label="جستجو"
          className="sm:col-span-2 lg:col-span-1"
        />
        <AdminSelect
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          aria-label="دوره"
        >
          <option value="">دوره: همه</option>
          <option value="daily">روزانه</option>
          <option value="weekly">هفتگی</option>
        </AdminSelect>
        <AdminSelect
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="وضعیت"
        >
          <option value="">وضعیت: همه</option>
          <option value="active">فعال</option>
          <option value="inactive">خاموش</option>
        </AdminSelect>
        <AdminSelect
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label="سورت"
        >
          <option value="code">سورت: کد</option>
          <option value="completion">سورت: تکمیل</option>
          <option value="claimed">سورت: دریافت</option>
          <option value="reward">سورت: پاداش</option>
        </AdminSelect>
      </div>

      {loading && rows.length === 0 ? <AdminSkeleton rows={4} /> : null}

      <ul className="overflow-hidden divide-y divide-border/30 rounded-2xl border border-border/50 bg-[#152032]">
        {filtered.map((m) => {
          const d = drafts[m.id] ?? emptyDraft(m);
          const dirty = isDirty(m);
          const busy = busyId === m.id;
          const open = expandedId === m.id || dirty;

          return (
            <li
              key={m.id}
              className={`px-3 py-2.5 ${dirty ? "bg-coin/5" : ""} ${m.isActive ? "" : "opacity-60"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-black text-text">{m.titleFa}</span>
                    <AdminBadge tone={m.period === "daily" ? "info" : "warn"}>
                      {m.period === "daily" ? "روزانه" : "هفتگی"}
                    </AdminBadge>
                    <AdminBadge tone={m.isActive ? "ok" : "muted"}>
                      {m.isActive ? "فعال" : "خاموش"}
                    </AdminBadge>
                    {dirty ? <AdminBadge tone="warn">ذخیره‌نشده</AdminBadge> : null}
                  </div>
                  <p className="mt-0.5 text-[10px] font-bold text-secondary" dir="ltr">
                    {m.code}
                    <span className="mx-1 opacity-40">·</span>
                    {m.metric}
                    {m.metricValue ? `≥${m.metricValue}` : ""}
                    <span className="mx-1 opacity-40">·</span>
                    {m.stats.periodKey}
                  </p>
                  <p className="mt-1 text-[10px] font-bold tabular-nums text-secondary">
                    شروع {faNum(m.stats.started)}
                    <span className="mx-1 opacity-30">·</span>
                    تکمیل {faNum(m.stats.completed)} ({faNum(m.stats.completionRate)}٪)
                    <span className="mx-1 opacity-30">·</span>
                    دریافت {faNum(m.stats.claimed)}
                    <span className="mx-1 opacity-30">·</span>
                    هدف {faNum(m.target)}
                    <span className="mx-1 opacity-30">·</span>
                    <span className="text-xp">{faNum(m.xpReward)} XP</span>
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setExpandedId(open && !dirty ? null : m.id)}
                    className="rounded-lg border border-border/50 px-2.5 py-1 text-[10px] font-black text-secondary transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
                  >
                    {open ? "بستن" : "ویرایش"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void patch(
                        m.id,
                        { isActive: !m.isActive },
                        m.isActive ? "خاموش شد" : "روشن شد",
                      )
                    }
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-black transition disabled:opacity-50 ${
                      m.isActive
                        ? "bg-primary/15 text-primary hover:bg-primary/25"
                        : "bg-elevated text-secondary hover:text-text"
                    }`}
                  >
                    {m.isActive ? "خاموش" : "روشن"}
                  </button>
                </div>
              </div>

              {open ? (
                <div className="mt-2.5 space-y-2 border-t border-border/30 pt-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-secondary">
                      {METRIC_LABEL[m.metric] ?? m.metric}
                    </span>
                    <div className="flex gap-1">
                      <AdminButton
                        disabled={busy || !dirty}
                        className="px-2.5! py-1! text-[10px]"
                        onClick={() => void saveDraft(m)}
                      >
                        ذخیره
                      </AdminButton>
                      <AdminButton
                        variant="ghost"
                        disabled={busy || !dirty}
                        className="px-2.5! py-1! text-[10px]"
                        onClick={() => {
                          resetDraft(m);
                          setExpandedId(null);
                        }}
                      >
                        لغو
                      </AdminButton>
                    </div>
                  </div>
                  <AdminInput
                    value={d.titleFa}
                    disabled={busy}
                    onChange={(e) => updateDraft(m.id, { titleFa: e.target.value })}
                    placeholder="عنوان"
                    aria-label="عنوان"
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
                        label="آستانه"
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
                </div>
              ) : null}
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

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary [&_b]:font-black [&_b]:text-text">
      {children}
    </span>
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
