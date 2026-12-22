"use client";

import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type LiHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

export function useDebouncedValue<T>(value: T, delayMs = 280): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export function AdminPageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-black tracking-tight text-text">{title}</h1>
        {subtitle ? (
          <p className="mt-1 text-xs font-bold text-secondary">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </header>
  );
}

/** Collapsible how-to guide for admin pages. */
export function AdminGuide({
  title = "راهنمای عملیات",
  summary,
  steps,
  defaultOpen = true,
}: {
  title?: string;
  summary: string;
  steps: string[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="overflow-hidden rounded-2xl border border-primary/25 bg-primary/[0.06]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-right transition hover:bg-primary/10"
        aria-expanded={open}
      >
        <div className="min-w-0">
          <div className="text-[11px] font-black text-primary">{title}</div>
          {!open ? (
            <p className="mt-0.5 truncate text-[11px] font-bold text-secondary">{summary}</p>
          ) : null}
        </div>
        <span className="shrink-0 text-xs font-black text-primary" aria-hidden>
          {open ? "▲" : "▼"}
        </span>
      </button>
      {open ? (
        <div className="space-y-2 border-t border-primary/15 px-3.5 pb-3.5 pt-2">
          <p className="text-[12px] font-bold leading-relaxed text-secondary">{summary}</p>
          <ol className="space-y-1.5 pr-1">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-2 text-[12px] font-bold leading-relaxed text-text">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary/15 text-[10px] font-black text-primary">
                  {faNum(i + 1)}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

export function AdminError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm font-bold text-danger"
    >
      {message}
    </p>
  );
}

export function AdminSuccess({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-sm font-bold text-primary">
      {message}
    </p>
  );
}

const fieldClass =
  "w-full rounded-xl border border-border/60 bg-[#0f1824] px-3 py-2 text-sm text-text outline-none transition placeholder:text-secondary/70 focus:border-primary/50 focus:ring-1 focus:ring-primary/25 disabled:opacity-50";

export function AdminInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className = "", ...rest } = props;
  return <input {...rest} className={`${fieldClass} ${className}`} />;
}

export function AdminTextarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className = "", ...rest } = props;
  return <textarea {...rest} className={`${fieldClass} resize-y ${className}`} />;
}

export function AdminSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = "", ...rest } = props;
  return <select {...rest} className={`${fieldClass} ${className}`} />;
}

export function AdminLabel({
  label,
  children,
  className = "",
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-[11px] font-bold text-secondary ${className}`}>
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

type BtnVariant = "primary" | "ghost" | "danger" | "soft";

export function AdminButton({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  const styles: Record<BtnVariant, string> = {
    primary:
      "bg-primary text-bg hover:brightness-110 disabled:opacity-60",
    ghost:
      "border border-border/60 bg-transparent text-text hover:border-border hover:bg-elevated/40 disabled:opacity-60",
    soft: "border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-60",
    danger:
      "border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20 disabled:opacity-60",
  };
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center rounded-xl px-3.5 py-2 text-sm font-black transition ${styles[variant]} ${className}`}
    />
  );
}

export function AdminBadge({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "ok" | "warn" | "muted" | "info" | "danger";
}) {
  const tones = {
    ok: "bg-primary/15 text-primary",
    warn: "bg-coin/15 text-coin",
    muted: "bg-elevated text-secondary",
    info: "bg-rating/15 text-rating",
    danger: "bg-danger/15 text-danger",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function AdminPanel({
  children,
  className = "",
  accent,
}: {
  children: ReactNode;
  className?: string;
  accent?: boolean;
}) {
  return (
    <section
      className={`rounded-2xl border bg-[#152032] p-4 ${
        accent ? "border-primary/35" : "border-border/50"
      } ${className}`}
    >
      {children}
    </section>
  );
}

export function AdminList({ children }: { children: ReactNode }) {
  return (
    <ul className="overflow-hidden rounded-2xl border border-border/50 bg-[#121c2a]">
      {children}
    </ul>
  );
}

export function AdminListItem({
  children,
  first,
  className = "",
  ...props
}: {
  children: ReactNode;
  first?: boolean;
  className?: string;
} & LiHTMLAttributes<HTMLLIElement>) {
  return (
    <li
      {...props}
      className={`flex flex-wrap items-center gap-3 px-3 py-3 ${
        first ? "" : "border-t border-border/35"
      } ${className}`}
    >
      {children}
    </li>
  );
}

export function AdminEmpty({ children }: { children: ReactNode }) {
  return (
    <li className="px-4 py-10 text-center text-sm font-bold text-secondary">{children}</li>
  );
}

export function AdminSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-elevated/35" />
      ))}
    </div>
  );
}

export function AdminStatChip({
  label,
  value,
  tone = "text-secondary",
}: {
  label: string;
  value: string | number;
  tone?: string;
}) {
  return (
    <span className="inline-flex items-baseline gap-1 rounded-lg border border-border/40 bg-[#0f1824]/80 px-2 py-1 text-[10px] font-bold">
      <span className="text-secondary">{label}</span>
      <span className={`tabular-nums font-black ${tone}`}>{value}</span>
    </span>
  );
}

export function faNum(n: number) {
  return n.toLocaleString("fa-IR");
}

export function AdminPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(total, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/50 bg-[#121c2a] px-3 py-2.5">
      <div className="text-[11px] font-bold text-secondary">
        {total === 0
          ? "موردی نیست"
          : `${faNum(from)}–${faNum(to)} از ${faNum(total)}`}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onPageSizeChange ? (
          <AdminSelect
            value={String(pageSize)}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="w-auto min-w-[5.5rem] py-1.5 text-xs"
            aria-label="تعداد در صفحه"
          >
            {pageSizeOptions.map((n) => (
              <option key={n} value={n}>
                {faNum(n)} / صفحه
              </option>
            ))}
          </AdminSelect>
        ) : null}
        <div className="flex items-center gap-1">
          <AdminButton
            variant="ghost"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="px-2.5 py-1.5 text-xs"
            aria-label="صفحه قبل"
          >
            قبلی
          </AdminButton>
          <span className="min-w-[4.5rem] text-center text-[11px] font-black tabular-nums text-text">
            {faNum(safePage)} / {faNum(totalPages)}
          </span>
          <AdminButton
            variant="ghost"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="px-2.5 py-1.5 text-xs"
            aria-label="صفحه بعد"
          >
            بعدی
          </AdminButton>
        </div>
      </div>
    </div>
  );
}
