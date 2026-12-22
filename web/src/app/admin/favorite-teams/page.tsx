"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  AdminBadge,
  AdminButton,
  AdminEmpty,
  AdminError,
  AdminInput,
  AdminList,
  AdminListItem,
  AdminPageHeader,
  AdminSkeleton,
  AdminSuccess,
  faNum,
} from "@/components/admin/adminUi";
import { adminGet, invalidateAdminCache, peekAdminCache } from "@/lib/admin-client";

type Team = {
  id: string;
  slug: string;
  titleFa: string;
  sortOrder: number;
  isActive: boolean;
  pickCount?: number;
};

type TeamsRes = { ok?: boolean; error?: string; teams?: Team[] };
type StatusFilter = "all" | "active" | "hidden";

const API = "/api/admin/favorite-teams";

const rowBtn =
  "inline-flex min-h-8 items-center justify-center rounded-lg border px-2.5 text-[11px] font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:border-border/30 disabled:bg-transparent disabled:text-secondary/45";

function MoveArrow({ dir }: { dir: "up" | "down" }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      className="block"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {dir === "up" ? <path d="M8 12.5V3.5M4.5 7 8 3.5 11.5 7" /> : <path d="M8 3.5v9M4.5 9 8 12.5 11.5 9" />}
    </svg>
  );
}

function GripIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" className="block" fill="currentColor">
      <circle cx="5" cy="4" r="1.15" />
      <circle cx="11" cy="4" r="1.15" />
      <circle cx="5" cy="8" r="1.15" />
      <circle cx="11" cy="8" r="1.15" />
      <circle cx="5" cy="12" r="1.15" />
      <circle cx="11" cy="12" r="1.15" />
    </svg>
  );
}

function placeTeam(list: Team[], fromId: string, toId: string) {
  const from = list.findIndex((team) => team.id === fromId);
  const to = list.findIndex((team) => team.id === toId);
  if (from < 0 || to < 0 || from === to) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}

function normalizeName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ");
}

export default function AdminFavoriteTeamsPage() {
  const cached = peekAdminCache<TeamsRes>(API);
  const [teams, setTeams] = useState<Team[]>(cached?.teams ?? []);
  const [loading, setLoading] = useState(!cached?.teams);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [titleFa, setTitleFa] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const dragIdRef = useRef<string | null>(null);
  const overIdRef = useRef<string | null>(null);
  const teamsRef = useRef(teams);
  teamsRef.current = teams;

  const load = useCallback(async () => {
    try {
      const data = await adminGet<TeamsRes>(API);
      if (!data.ok || !data.teams) {
        setError(data.error || "بارگذاری ناموفق");
        return;
      }
      setTeams(data.teams);
    } catch {
      setError("اتصال برقرار نشد");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!ok) return;
    const timer = window.setTimeout(() => setOk(""), 3500);
    return () => window.clearTimeout(timer);
  }, [ok]);

  useEffect(() => {
    if (!dragId) return;
    function onMove(event: PointerEvent) {
      if (!dragIdRef.current) return;
      const next = rowIdFromPoint(event.clientX, event.clientY);
      if (!next || next === overIdRef.current) return;
      overIdRef.current = next;
      setOverId(next);
    }
    function onUp() {
      void onGripPointerUp();
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragId]);

  useEffect(() => {
    if (!editingId) return;
    const input = document.getElementById(`favorite-team-edit-${editingId}`);
    if (input instanceof HTMLInputElement) {
      input.focus();
      input.select();
    }
  }, [editingId]);

  async function mutate(path: string, init: RequestInit) {
    const res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "ذخیره نشد");
    }
    invalidateAdminCache(API);
    await load();
  }

  async function addTeam() {
    const title = titleFa.trim();
    if (adding || title.length < 2) return;
    setAdding(true);
    setError("");
    setOk("");
    try {
      await mutate(API, {
        method: "POST",
        body: JSON.stringify({ titleFa: title }),
      });
      setTitleFa("");
      setQuery("");
      setStatus("all");
      setOk(`«${title}» به انتهای فهرست اضافه شد`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "افزودن ناموفق");
    } finally {
      setAdding(false);
    }
  }

  async function patchTeam(id: string, body: Record<string, unknown>, success: string) {
    if (busyId) return false;
    setBusyId(id);
    setError("");
    setOk("");
    try {
      await mutate(API, { method: "PATCH", body: JSON.stringify({ id, ...body }) });
      setOk(success);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره نشد");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function saveTitle(team: Team) {
    const next = draftTitle.trim();
    if (next.length < 2) {
      setError("نام تیم باید حداقل دو حرف باشد");
      const input = document.getElementById(`favorite-team-edit-${team.id}`);
      if (input instanceof HTMLInputElement) input.focus();
      return;
    }
    if (next === team.titleFa) {
      setEditingId(null);
      return;
    }
    const saved = await patchTeam(team.id, { titleFa: next }, "نام تیم به‌روز شد");
    if (saved) setEditingId(null);
  }

  function clearDrag() {
    dragIdRef.current = null;
    overIdRef.current = null;
    setDragId(null);
    setOverId(null);
  }

  function rowIdFromPoint(x: number, y: number) {
    const node = document.elementFromPoint(x, y);
    const row = node instanceof Element ? node.closest("[data-team-id]") : null;
    return row?.getAttribute("data-team-id") ?? null;
  }

  function onGripPointerDown(event: ReactPointerEvent<HTMLButtonElement>, id: string) {
    if (filtered || busyId || adding || editingId) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* capture is optional; window listeners finish the drag */
    }
    dragIdRef.current = id;
    overIdRef.current = id;
    setDragId(id);
    setOverId(id);
  }

  function onGripPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!dragIdRef.current) return;
    const next = rowIdFromPoint(event.clientX, event.clientY);
    if (!next || next === overIdRef.current) return;
    overIdRef.current = next;
    setOverId(next);
  }

  async function onGripPointerUp() {
    const fromId = dragIdRef.current;
    const toId = overIdRef.current;
    clearDrag();
    if (!fromId || !toId || fromId === toId || busyId) return;
    const current = teamsRef.current;
    const next = placeTeam(current, fromId, toId);
    if (next === current) return;
    const moveTo = next.findIndex((team) => team.id === fromId);
    const title = current.find((team) => team.id === fromId)?.titleFa ?? "تیم";
    setTeams(next);
    setBusyId(fromId);
    setError("");
    setOk("");
    try {
      await mutate(API, {
        method: "PATCH",
        body: JSON.stringify({ id: fromId, moveTo }),
      });
      setOk(`«${title}» به جایگاه ${faNum(moveTo + 1)} رفت`);
    } catch (err) {
      setTeams(current);
      setError(err instanceof Error ? err.message : "ترتیب ذخیره نشد");
    } finally {
      setBusyId(null);
    }
  }

  async function removeTeam(team: Team) {
    if (busyId) return;
    const picks = team.pickCount ?? 0;
    const warning =
      picks > 0
        ? `حذف «${team.titleFa}»؟ ${faNum(picks)} بازیکن این تیم را انتخاب کرده‌اند. برای برداشتن از فهرست بازیکن، مخفی کردن کافی است.`
        : `حذف «${team.titleFa}» از فهرست تیم محبوب؟`;
    if (!window.confirm(warning)) return;
    setBusyId(team.id);
    setError("");
    setOk("");
    try {
      await mutate(`${API}?id=${encodeURIComponent(team.id)}`, { method: "DELETE" });
      setOk("تیم حذف شد");
      if (editingId === team.id) setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حذف نشد");
    } finally {
      setBusyId(null);
    }
  }

  const activeCount = teams.filter((team) => team.isActive).length;
  const hiddenCount = teams.length - activeCount;
  const needle = normalizeName(query);
  const filtered = Boolean(needle) || status !== "all";
  const visible = useMemo(() => {
    return teams
      .map((team, index) => ({ team, index }))
      .filter(({ team }) => {
        if (status === "active" && !team.isActive) return false;
        if (status === "hidden" && team.isActive) return false;
        if (!needle) return true;
        return normalizeName(team.titleFa).includes(needle);
      });
  }, [teams, needle, status]);

  const filters: { id: StatusFilter; label: string; count: number }[] = [
    { id: "all", label: "همه", count: teams.length },
    { id: "active", label: "فعال", count: activeCount },
    { id: "hidden", label: "مخفی", count: hiddenCount },
  ];

  return (
    <div className="space-y-3 pb-8">
      <AdminPageHeader
        title="تیم‌های محبوب"
        subtitle={`${faNum(teams.length)} تیم · ${faNum(activeCount)} فعال · ${faNum(hiddenCount)} مخفی`}
      />

      {error ? <AdminError message={error} /> : null}
      {ok ? (
        <div aria-live="polite">
          <AdminSuccess message={ok} />
        </div>
      ) : null}

      <div className="space-y-2 rounded-2xl border border-border/50 bg-[#121c2a] p-2.5">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void addTeam();
          }}
        >
          <AdminInput
            value={titleFa}
            onChange={(e) => setTitleFa(e.target.value)}
            placeholder="نام تیم جدید، مثلاً سپاهان…"
            aria-label="نام تیم جدید"
            autoComplete="off"
            className="min-w-0 flex-1"
          />
          <AdminButton
            type="submit"
            disabled={adding || titleFa.trim().length < 2}
            className="shrink-0 px-3! py-2! text-xs"
          >
            {adding ? "در حال افزودن…" : "افزودن تیم"}
          </AdminButton>
        </form>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <AdminInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در نام تیم…"
            aria-label="جستجو"
            autoComplete="off"
            className="min-w-0 flex-1"
          />
          <div className="flex flex-wrap gap-1" role="group" aria-label="وضعیت تیم">
            {filters.map((filter) => {
              const selected = status === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setStatus(filter.id)}
                  className={`min-h-8 rounded-lg px-2.5 text-[11px] font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                    selected
                      ? "bg-primary/15 text-primary"
                      : "border border-border/50 text-secondary hover:border-primary/40 hover:text-primary"
                  }`}
                >
                  {filter.label} {faNum(filter.count)}
                </button>
              );
            })}
          </div>
        </div>
        <p className="px-0.5 text-[11px] font-bold leading-relaxed text-secondary">
          ردیف را از دستگیره بکشید تا ترتیب نمایش به بازیکن عوض شود. فلش‌ها یک پله جابه‌جا می‌کنند. مخفی کردن، تیم را از انتخاب بازیکن برمی‌دارد.
          {filtered ? " برای جابه‌جایی ترتیب، جستجو و فیلتر را پاک کنید." : ""}
        </p>
      </div>

      {loading && teams.length === 0 ? (
        <AdminSkeleton rows={6} />
      ) : (
        <AdminList>
          {visible.map(({ team, index }) => {
            const busy = busyId === team.id;
            const locked = Boolean(busyId) || adding;
            const editing = editingId === team.id;
            const picks = team.pickCount ?? 0;
            const canReorder = !filtered && !locked;
            return (
              <AdminListItem
                key={team.id}
                data-team-id={team.id}
                first={team.id === visible[0]?.team.id}
                className={`items-start gap-x-3 gap-y-2 py-2.5 transition hover:bg-white/[0.02] sm:items-center ${
                  busy ? "bg-primary/[0.04]" : ""
                } ${dragId === team.id ? "bg-primary/10" : ""} ${
                  overId === team.id && dragId && dragId !== team.id ? "bg-primary/[0.07] ring-1 ring-inset ring-primary/35" : ""
                }`}
              >
                <button
                  type="button"
                  disabled={!canReorder}
                  aria-label={`جابه‌جایی ${team.titleFa}`}
                  title={`جابه‌جایی ${team.titleFa}`}
                  onPointerDown={(event) => onGripPointerDown(event, team.id)}
                  onPointerMove={onGripPointerMove}
                  onPointerUp={() => void onGripPointerUp()}
                  onPointerCancel={clearDrag}
                  className={`${rowBtn} min-w-8 touch-none border-border/50 px-0 text-secondary hover:border-primary/40 hover:text-primary ${
                    canReorder ? "cursor-grab active:cursor-grabbing" : ""
                  }`}
                >
                  <GripIcon />
                </button>
                <div className="flex h-8 w-7 shrink-0 items-center justify-center text-sm font-black tabular-nums text-secondary">
                  {faNum(index + 1)}
                </div>
                <div className={`min-w-0 flex-1 sm:w-44 sm:flex-none ${team.isActive ? "" : "opacity-70"}`}>
                  {editing ? (
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                      <AdminInput
                        id={`favorite-team-edit-${team.id}`}
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        aria-label={`نام ${team.titleFa}`}
                        autoComplete="off"
                        className="min-w-0 flex-1"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void saveTitle(team);
                          }
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                      <div className="flex gap-1.5">
                        <AdminButton
                          disabled={locked}
                          onClick={() => void saveTitle(team)}
                          className="px-2.5! py-1! text-[11px]"
                        >
                          {busy ? "در حال ذخیره…" : "ذخیره"}
                        </AdminButton>
                        <AdminButton
                          variant="ghost"
                          disabled={busy}
                          onClick={() => setEditingId(null)}
                          className="px-2.5! py-1! text-[11px]"
                        >
                          انصراف
                        </AdminButton>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-black text-text" title={team.titleFa}>
                          {team.titleFa}
                        </span>
                        <AdminBadge tone={team.isActive ? "ok" : "muted"}>
                          {team.isActive ? "فعال" : "مخفی"}
                        </AdminBadge>
                      </div>
                      <p className="mt-0.5 text-[11px] font-bold text-secondary">
                        {picks > 0 ? `${faNum(picks)} بازیکن انتخاب کرده‌اند` : "هنوز انتخاب نشده"}
                      </p>
                    </>
                  )}
                </div>
                {editing ? null : (
                  <div className="flex w-full flex-wrap items-center gap-1 sm:w-auto">
                    <div className="flex gap-1" role="group" aria-label={`ترتیب ${team.titleFa}`}>
                      <button
                        type="button"
                        disabled={!canReorder || index === 0}
                        aria-label={`بالا بردن ${team.titleFa}`}
                        title={`بالا بردن ${team.titleFa}`}
                        onClick={() => void patchTeam(team.id, { move: "up" }, `«${team.titleFa}» یک پله بالاتر رفت`)}
                        className={`${rowBtn} min-w-8 border-border/50 px-0 text-secondary hover:border-primary/40 hover:text-primary`}
                      >
                        <MoveArrow dir="up" />
                      </button>
                      <button
                        type="button"
                        disabled={!canReorder || index === teams.length - 1}
                        aria-label={`پایین بردن ${team.titleFa}`}
                        title={`پایین بردن ${team.titleFa}`}
                        onClick={() =>
                          void patchTeam(team.id, { move: "down" }, `«${team.titleFa}» یک پله پایین‌تر رفت`)
                        }
                        className={`${rowBtn} min-w-8 border-border/50 px-0 text-secondary hover:border-primary/40 hover:text-primary`}
                      >
                        <MoveArrow dir="down" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={locked}
                      aria-label={`ویرایش ${team.titleFa}`}
                      onClick={() => {
                        setEditingId(team.id);
                        setDraftTitle(team.titleFa);
                        setOk("");
                        setError("");
                      }}
                      className={`${rowBtn} border-border/50 text-secondary hover:border-primary/40 hover:text-primary`}
                    >
                      ویرایش
                    </button>
                    <button
                      type="button"
                      disabled={locked}
                      aria-label={team.isActive ? `مخفی کردن ${team.titleFa}` : `نمایش ${team.titleFa}`}
                      onClick={() =>
                        void patchTeam(
                          team.id,
                          { isActive: !team.isActive },
                          team.isActive
                            ? `«${team.titleFa}» از انتخاب بازیکن مخفی شد`
                            : `«${team.titleFa}» دوباره به بازیکن نشان داده می‌شود`,
                        )
                      }
                      className={`${rowBtn} ${
                        team.isActive
                          ? "border-transparent bg-primary/15 text-primary hover:bg-primary/25"
                          : "border-border/50 bg-elevated text-text hover:border-primary/40"
                      }`}
                    >
                      {busy ? "…" : team.isActive ? "مخفی" : "نمایش"}
                    </button>
                    <button
                      type="button"
                      disabled={locked}
                      aria-label={`حذف ${team.titleFa}`}
                      onClick={() => void removeTeam(team)}
                      className={`${rowBtn} border-danger/40 bg-danger/10 text-danger hover:bg-danger/20`}
                    >
                      حذف
                    </button>
                  </div>
                )}
              </AdminListItem>
            );
          })}
          {!loading && teams.length === 0 ? <AdminEmpty>هنوز تیمی ثبت نشده.</AdminEmpty> : null}
          {!loading && teams.length > 0 && visible.length === 0 ? (
            <AdminEmpty>
              {status === "hidden" && !needle ? "تیم مخفی‌ای نیست." : "تیمی با این مشخصات پیدا نشد."}
            </AdminEmpty>
          ) : null}
        </AdminList>
      )}
    </div>
  );
}
