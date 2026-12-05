"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminGuide,
  AdminInput,
  AdminLabel,
  AdminList,
  AdminListItem,
  AdminPageHeader,
  AdminPagination,
  AdminPanel,
  AdminSelect,
  AdminSkeleton,
  AdminStatChip,
  faNum,
  useDebouncedValue,
} from "@/components/admin/adminUi";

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

export default function AdminMatchesPage() {
  const [rows, setRows] = useState<MatchListRow[]>([]);
  const [total, setTotal] = useState(0);
  const [botMatches, setBotMatches] = useState(0);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [bot, setBot] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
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
      const params = new URLSearchParams({
        take: String(pageSize),
        skip: String((pageForFetch - 1) * pageSize),
      });
      if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
      if (kind) params.set("kind", kind);
      if (status) params.set("status", status);
      if (bot) params.set("bot", bot);
      const res = await fetch(`/api/admin/matches?${params}`, { signal });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        total?: number;
        botMatches?: number;
        matches?: MatchListRow[];
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "بارگذاری ناموفق");
      setRows(data.matches ?? []);
      setTotal(data.total ?? 0);
      setBotMatches(data.botMatches ?? 0);
    },
    [debouncedQ, kind, status, bot, pageSize, pageForFetch],
  );

  useEffect(() => {
    const ac = new AbortController();
    if (rows.length === 0) setLoading(true);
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
  }, [load, rows.length]);

  async function openDetail(id: string) {
    setDetailBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/matches?id=${encodeURIComponent(id)}`);
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        match?: MatchDetail;
      };
      if (!res.ok || !data.ok || !data.match) {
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
    <div className="space-y-5">
      <AdminPageHeader title="گزارش بازی" subtitle="تاریخچه مچ‌ها · انسان و بات" />
      <AdminGuide
        summary="لیست مچ‌ها برای دیباگ دوئل و عملکرد بات. گزارش سؤال جدا در «گزارش‌ها» است."
        steps={[
          "فیلتر بات/انسان، نوع و وضعیت را بزن.",
          "روی جزئیات بزن تا جواب‌های هر seat را ببینی.",
          "جستجو روی نام بازیکن، تلفن، slug بات یا id مچ کار می‌کند.",
        ]}
      />

      <div className="flex flex-wrap gap-2">
        <AdminStatChip label="کل" value={faNum(total)} />
        <AdminStatChip label="بات‌مچ" value={faNum(botMatches)} tone="text-coin" />
      </div>

      <AdminError message={error} />

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[10rem] flex-1">
          <AdminLabel>جستجو</AdminLabel>
          <AdminInput
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="نام / تلفن / slug / id"
          />
        </div>
        <div className="w-40">
          <AdminLabel>نوع</AdminLabel>
          <AdminSelect value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">همه</option>
            <option value="FRIENDLY_DUEL">دوستانه</option>
            <option value="RANKED_DUEL">رنکد</option>
            <option value="SOLO">سولو</option>
          </AdminSelect>
        </div>
        <div className="w-40">
          <AdminLabel>وضعیت</AdminLabel>
          <AdminSelect value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">همه</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="WAITING">WAITING</option>
            <option value="PLAYING">PLAYING</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="EXPIRED">EXPIRED</option>
          </AdminSelect>
        </div>
        <div className="w-36">
          <AdminLabel>حریف</AdminLabel>
          <AdminSelect value={bot} onChange={(e) => setBot(e.target.value)}>
            <option value="">همه</option>
            <option value="1">بات</option>
            <option value="0">انسان</option>
          </AdminSelect>
        </div>
      </div>

      {detail ? (
        <AdminPanel className="space-y-3 !p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-text">
              جزئیات · {detail.id.slice(0, 10)}…
            </h2>
            <AdminButton type="button" variant="ghost" onClick={() => setDetail(null)}>
              بستن
            </AdminButton>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-bold text-secondary">
            <AdminBadge>{KIND_FA[detail.kind] ?? detail.kind}</AdminBadge>
            <AdminBadge tone="info">{detail.status}</AdminBadge>
            {detail.isBotMatch ? <AdminBadge tone="warn">بات</AdminBadge> : null}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {detail.players.map((p) => (
              <div
                key={p.seat}
                className="rounded-xl border border-border/40 bg-[#0f1824]/60 px-3 py-2"
              >
                <div className="text-xs font-black text-text">
                  Seat {p.seat} ·{" "}
                  {p.user?.displayName ??
                    (p.botPersona
                      ? `${p.botPersona.avatarKey} ${p.botPersona.displayName}`
                      : p.isBot
                        ? "بات"
                        : "—")}
                </div>
                <div className="mt-0.5 text-[10px] font-bold text-secondary">
                  امتیاز {faNum(p.score)}
                  {p.botTier ? ` · ${p.botTier}` : ""}
                  {p.user ? ` · L${faNum(p.user.level)} · Elo ${faNum(p.user.ratingClassic)}` : ""}
                  {p.botPersona ? ` · ${p.botPersona.slug}` : ""}
                </div>
              </div>
            ))}
          </div>
          <div className="max-h-80 space-y-1.5 overflow-y-auto">
            {detail.turns.map((t) => (
              <div
                key={`${t.seat}-${t.questionIndex}`}
                className="rounded-lg border border-border/30 px-2.5 py-1.5 text-[11px]"
              >
                <span className="font-black text-secondary">
                  S{t.seat} Q{t.questionIndex + 1}
                </span>{" "}
                <span className="font-bold text-text">
                  {t.question?.promptFa?.slice(0, 60) ?? t.question?.key ?? "—"}
                </span>
                <span className="text-secondary">
                  {" "}
                  → {t.selectedKey ?? "—"}
                  {t.isCorrect == null ? "" : t.isCorrect ? " ✓" : " ✗"}
                  {t.timeMs != null ? ` · ${faNum(t.timeMs)}ms` : ""}
                </span>
              </div>
            ))}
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
            return (
              <AdminListItem key={m.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <AdminBadge>{KIND_FA[m.kind] ?? m.kind}</AdminBadge>
                      <AdminBadge tone="info">{m.status}</AdminBadge>
                      {m.isBotMatch ? <AdminBadge tone="warn">بات</AdminBadge> : null}
                    </div>
                    <div className="mt-1 text-sm font-black text-text">
                      {host?.displayName ?? "میزبان"}{" "}
                      <span className="text-secondary">
                        ({faNum(host?.score ?? 0)})
                      </span>{" "}
                      vs{" "}
                      {opp?.avatarKey ? `${opp.avatarKey} ` : ""}
                      {opp?.displayName ?? "—"}{" "}
                      <span className="text-secondary">
                        ({faNum(opp?.score ?? 0)})
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold text-secondary">
                      {m.id} · {new Date(m.updatedAt).toLocaleString("fa-IR")}
                    </div>
                  </div>
                  <AdminButton
                    type="button"
                    variant="ghost"
                    disabled={detailBusy}
                    onClick={() => void openDetail(m.id)}
                  >
                    جزئیات
                  </AdminButton>
                </div>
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
