"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdminBadge,
  AdminEmpty,
  AdminError,
  AdminInput,
  AdminList,
  AdminListItem,
  AdminPageHeader,
  AdminPagination,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  faNum,
  useDebouncedValue,
} from "@/components/admin/adminUi";
import { adminGet, peekAdminCache } from "@/lib/admin-client";

type MatchListRow = {
  id: string;
  kind: string;
  status: string;
  isBotMatch: boolean;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
  players: {
    seat: number;
    isBot: boolean;
    botTier: string | null;
    score: number;
    finished: boolean;
    displayName: string;
    phone: string | null;
    botPersonaId: string | null;
    avatarKey: string | null;
  }[];
};

type MatchDetail = {
  id: string;
  kind: string;
  status: string;
  isBotMatch: boolean;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
  players: {
    seat: number;
    isBot: boolean;
    botTier: string | null;
    score: number;
    finished: boolean;
    user: {
      id: string;
      phone: string;
      displayName: string;
      level: number;
      ratingClassic: number;
    } | null;
    botPersona: {
      id: string;
      slug: string;
      displayName: string;
      avatarKey: string;
      tier: string;
    } | null;
  }[];
  turns: {
    seat: number;
    questionIndex: number;
    selectedKey: string | null;
    isCorrect: boolean | null;
    timeMs: number | null;
    question: {
      id: string;
      key: string;
      promptFa: string;
      correctKey: string;
    } | null;
  }[];
};

const PAGE_SIZES = [10, 20, 50];

const KIND_FA: Record<string, string> = {
  FRIENDLY_DUEL: "دوستانه",
  RANKED_DUEL: "رنکد",
  SOLO: "سولو",
};

const STATUS_FA: Record<string, { label: string; tone: "ok" | "warn" | "info" | "muted" | "danger" }> = {
  COMPLETED: { label: "تمام", tone: "ok" },
  PLAYING: { label: "در حال", tone: "info" },
  WAITING: { label: "انتظار", tone: "warn" },
  CANCELLED: { label: "لغو", tone: "muted" },
  EXPIRED: { label: "منقضی", tone: "muted" },
};

function statusTone(status: string) {
  return STATUS_FA[status]?.tone ?? "muted";
}

function statusLabel(status: string) {
  return STATUS_FA[status]?.label ?? status;
}

type MatchesRes = {
  ok?: boolean;
  error?: string;
  total?: number;
  botMatches?: number;
  matches?: MatchListRow[];
};

function matchesUrl(opts: {
  take: number;
  skip: number;
  q: string;
  kind: string;
  status: string;
  bot: string;
}) {
  const params = new URLSearchParams({
    take: String(opts.take),
    skip: String(opts.skip),
  });
  if (opts.q.trim()) params.set("q", opts.q.trim());
  if (opts.kind) params.set("kind", opts.kind);
  if (opts.status) params.set("status", opts.status);
  if (opts.bot) params.set("bot", opts.bot);
  return `/api/admin/matches?${params}`;
}

export default function AdminMatchesPage() {
  const bootUrl = matchesUrl({
    take: 20,
    skip: 0,
    q: "",
    kind: "",
    status: "",
    bot: "",
  });
  const boot = peekAdminCache<MatchesRes>(bootUrl);
  const [rows, setRows] = useState<MatchListRow[]>(boot?.matches ?? []);
  const [total, setTotal] = useState(boot?.total ?? 0);
  const [botMatches, setBotMatches] = useState(boot?.botMatches ?? 0);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [bot, setBot] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!boot?.matches?.length);
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);

  const filterKey = `${debouncedQ}|${kind}|${status}|${bot}|${pageSize}`;
  const prevFilterKey = useRef(filterKey);
  const pageForFetch = prevFilterKey.current !== filterKey ? 1 : page;

  useEffect(() => {
    if (prevFilterKey.current !== filterKey) {
      prevFilterKey.current = filterKey;
      if (page !== 1) setPage(1);
    }
  }, [filterKey, page]);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const url = matchesUrl({
        take: pageSize,
        skip: (pageForFetch - 1) * pageSize,
        q: debouncedQ,
        kind,
        status,
        bot,
      });
      const cached = peekAdminCache<MatchesRes>(url);
      if (cached?.matches) {
        setRows(cached.matches);
        setTotal(cached.total ?? 0);
        setBotMatches(cached.botMatches ?? 0);
      }
      const data = await adminGet<MatchesRes>(url, {
        signal,
        bust: Boolean(cached),
      });
      if (!data.ok) throw new Error(data.error || "بارگذاری ناموفق");
      setRows(data.matches ?? []);
      setTotal(data.total ?? 0);
      setBotMatches(data.botMatches ?? 0);
    },
    [debouncedQ, kind, status, bot, pageSize, pageForFetch],
  );

  useEffect(() => {
    const ac = new AbortController();
    const url = matchesUrl({
      take: pageSize,
      skip: (pageForFetch - 1) * pageSize,
      q: debouncedQ,
      kind,
      status,
      bot,
    });
    if (!peekAdminCache<MatchesRes>(url)?.matches?.length && rows.length === 0) {
      setLoading(true);
    }
    void (async () => {
      try {
        await load(ac.signal);
        if (!ac.signal.aborted) setError("");
      } catch (e) {
        if (!ac.signal.aborted) {
          setError(e instanceof Error ? e.message : "اتصال برقرار نشد");
        }
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    })();
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  async function openDetail(id: string) {
    setDetailBusy(true);
    setError("");
    try {
      const data = await adminGet<{
        ok?: boolean;
        error?: string;
        match?: MatchDetail;
      }>(`/api/admin/matches?id=${encodeURIComponent(id)}`, { bust: true });
      if (!data.ok || !data.match) {
        throw new Error(data.error || "جزئیات ناموفق");
      }
      setDetail(data.match);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setDetailBusy(false);
    }
  }

  return (
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="گزارش بازی"
        subtitle="تاریخچه مچ"
        action={
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
              کل <span className="font-black text-text">{faNum(total)}</span>
            </span>
            <span className="rounded-lg border border-border/40 bg-[#152032] px-2 py-1 text-[10px] font-bold text-secondary">
              بات <span className="font-black text-coin">{faNum(botMatches)}</span>
            </span>
          </div>
        }
      />

      <AdminError message={error} />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <AdminInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو: نام · تلفن · id"
          aria-label="جستجو"
        />
        <AdminSelect value={kind} onChange={(e) => setKind(e.target.value)} aria-label="نوع">
          <option value="">نوع: همه</option>
          <option value="FRIENDLY_DUEL">دوستانه</option>
          <option value="RANKED_DUEL">رنکد</option>
          <option value="SOLO">سولو</option>
        </AdminSelect>
        <AdminSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="وضعیت">
          <option value="">وضعیت: همه</option>
          <option value="COMPLETED">تمام</option>
          <option value="WAITING">انتظار</option>
          <option value="PLAYING">در حال</option>
          <option value="CANCELLED">لغو</option>
          <option value="EXPIRED">منقضی</option>
        </AdminSelect>
        <AdminSelect value={bot} onChange={(e) => setBot(e.target.value)} aria-label="حریف">
          <option value="">حریف: همه</option>
          <option value="1">بات</option>
          <option value="0">انسان</option>
        </AdminSelect>
      </div>

      {detail ? (
        <AdminPanel className="space-y-2.5 p-3!">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-sm font-black text-text">جزئیات</h2>
              <AdminBadge>{KIND_FA[detail.kind] ?? detail.kind}</AdminBadge>
              <AdminBadge tone={statusTone(detail.status)}>{statusLabel(detail.status)}</AdminBadge>
              {detail.isBotMatch ? <AdminBadge tone="warn">بات</AdminBadge> : null}
            </div>
            <button
              type="button"
              onClick={() => setDetail(null)}
              className="rounded-lg border border-border/50 px-2.5 py-1 text-[10px] font-black text-secondary hover:text-primary"
            >
              بستن
            </button>
          </div>
          <p className="font-mono text-[10px] text-secondary" dir="ltr">
            {detail.id}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {detail.players.map((p) => (
              <div
                key={p.seat}
                className="rounded-xl border border-border/40 bg-[#0f1824]/60 px-3 py-2"
              >
                <div className="text-xs font-black text-text">
                  صندلی {faNum(p.seat)} ·{" "}
                  {p.user?.displayName ??
                    (p.botPersona
                      ? `${p.botPersona.avatarKey} ${p.botPersona.displayName}`
                      : p.isBot
                        ? "بات"
                        : "—")}
                </div>
                <div className="mt-0.5 text-[10px] font-bold text-secondary">
                  {faNum(p.score)} امتیاز
                  {p.botTier ? ` · ${p.botTier}` : ""}
                  {p.user ? ` · L${faNum(p.user.level)} · Elo ${faNum(p.user.ratingClassic)}` : ""}
                  {p.botPersona ? ` · ${p.botPersona.slug}` : ""}
                </div>
              </div>
            ))}
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {detail.turns.length === 0 ? (
              <p className="text-[11px] font-bold text-secondary">نوبتی ثبت نشده</p>
            ) : (
              detail.turns.map((t) => (
                <div
                  key={`${t.seat}-${t.questionIndex}`}
                  className="rounded-lg border border-border/30 px-2 py-1.5 text-[11px]"
                >
                  <span className="font-black text-secondary">
                    ص{faNum(t.seat)} س{faNum(t.questionIndex + 1)}
                  </span>{" "}
                  <span className="font-bold text-text">
                    {t.question?.promptFa?.slice(0, 56) ?? t.question?.key ?? "—"}
                  </span>
                  <span className="text-secondary">
                    {" "}
                    → {t.selectedKey ?? "—"}
                    {t.isCorrect == null ? "" : t.isCorrect ? " ✓" : " ✗"}
                    {t.timeMs != null ? ` · ${faNum(t.timeMs)}ms` : ""}
                  </span>
                </div>
              ))
            )}
          </div>
        </AdminPanel>
      ) : null}

      {loading && rows.length === 0 ? (
        <AdminSkeleton rows={5} />
      ) : (
        <AdminList>
          {rows.map((m) => {
            const host = m.players.find((p) => p.seat === 0);
            const opp = m.players.find((p) => p.seat === 1);
            const open = detail?.id === m.id;
            return (
              <AdminListItem key={m.id} className={open ? "bg-primary/5!" : ""}>
                <button
                  type="button"
                  disabled={detailBusy}
                  onClick={() => void openDetail(m.id)}
                  className="flex w-full flex-wrap items-start justify-between gap-2 text-right disabled:opacity-60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AdminBadge>{KIND_FA[m.kind] ?? m.kind}</AdminBadge>
                      <AdminBadge tone={statusTone(m.status)}>{statusLabel(m.status)}</AdminBadge>
                      {m.isBotMatch ? <AdminBadge tone="warn">بات</AdminBadge> : null}
                    </div>
                    <div className="mt-1 text-sm font-black text-text">
                      {host?.displayName ?? "میزبان"}{" "}
                      <span className="text-secondary">({faNum(host?.score ?? 0)})</span>
                      {m.kind === "SOLO" ? null : (
                        <>
                          {" "}
                          vs {opp?.avatarKey ? `${opp.avatarKey} ` : ""}
                          {opp?.displayName ?? "—"}{" "}
                          <span className="text-secondary">({faNum(opp?.score ?? 0)})</span>
                        </>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold text-secondary">
                      <span dir="ltr">{m.id.slice(0, 12)}…</span>
                      <span className="mx-1 opacity-40">·</span>
                      {new Date(m.updatedAt).toLocaleString("fa-IR")}
                      <span className="mx-1 opacity-40">·</span>
                      {faNum(m.questionCount)} سؤال
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg border border-border/50 px-2.5 py-1 text-[10px] font-black text-secondary">
                    {open ? "باز" : "جزئیات"}
                  </span>
                </button>
              </AdminListItem>
            );
          })}
          {!loading && rows.length === 0 ? <AdminEmpty>مچی نیست</AdminEmpty> : null}
        </AdminList>
      )}

      <AdminPagination
        page={page}
        pageSize={pageSize}
        total={total}
        pageSizeOptions={PAGE_SIZES}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
