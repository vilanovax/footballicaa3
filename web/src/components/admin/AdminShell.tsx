"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type NavItem = { href: string; label: string; exact?: boolean };
type NavGroup = { id: string; label?: string; items: NavItem[] };

/** Ordered admin IA: overview → bank → modes → ops → system */
const NAV_GROUPS: NavGroup[] = [
  {
    id: "home",
    items: [{ href: "/admin", label: "داشبورد", exact: true }],
  },
  {
    id: "bank",
    label: "بانک سؤال",
    items: [
      { href: "/admin/questions", label: "سؤالات" },
      { href: "/admin/categories", label: "دسته‌ها" },
      { href: "/admin/content", label: "ورود / بک‌آپ" },
    ],
  },
  {
    id: "modes",
    label: "مودها",
    items: [
      { href: "/admin/mystery", label: "من کی هستم؟" },
      { href: "/admin/tic-tac-toe", label: "جدول XO" },
      { href: "/admin/clubs", label: "هفت خان باشگاهی" },
    ],
  },
  {
    id: "ops",
    label: "پایش",
    items: [
      { href: "/admin/reports", label: "گزارش سؤال" },
      { href: "/admin/matches", label: "گزارش بازی" },
      { href: "/admin/shop", label: "شاپ کارت" },
    ],
  },
  {
    id: "system",
    label: "سیستم",
    items: [
      { href: "/admin/users", label: "کاربران" },
      { href: "/admin/bots", label: "بات‌ها" },
      { href: "/admin/missions", label: "مأموریت‌ها" },
      { href: "/admin/config", label: "تنظیمات" },
    ],
  },
];

const ME_CACHE_KEY = "footballica_admin_me_v1";

type MeCache = { displayName: string; phone: string; at: number };

function readMeCache(): MeCache | null {
  try {
    const raw = sessionStorage.getItem(ME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MeCache;
    // 10 minutes
    if (!parsed?.displayName || Date.now() - parsed.at > 10 * 60_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeMeCache(user: { displayName: string; phone: string }) {
  try {
    sessionStorage.setItem(
      ME_CACHE_KEY,
      JSON.stringify({ ...user, at: Date.now() } satisfies MeCache),
    );
  } catch {
    /* ignore quota */
  }
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [adminName, setAdminName] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  /** Avoid SSR/client nav-active mismatch from usePathname during hydrate. */
  const [navReady, setNavReady] = useState(false);

  useEffect(() => {
    setNavReady(true);
  }, []);

  useEffect(() => {
    const cached = readMeCache();
    if (cached) {
      setAdminName(cached.displayName || cached.phone);
      setChecking(false);
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/me", { cache: "no-store" });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          user?: { displayName: string; phone: string };
        };
        if (cancelled) return;
        if (res.status === 401) {
          try {
            sessionStorage.removeItem(ME_CACHE_KEY);
          } catch {
            /* ignore */
          }
          router.replace("/prototype/login?next=/admin");
          return;
        }
        if (!res.ok || !data.ok || !data.user) {
          setError(data.error || "دسترسی ادمین نداری");
          setChecking(false);
          return;
        }
        const name = data.user.displayName || data.user.phone || "ادمین";
        setAdminName(name);
        setError("");
        writeMeCache({
          displayName: data.user.displayName,
          phone: data.user.phone,
        });
        setChecking(false);
      } catch {
        if (!cancelled) {
          if (!cached) setError("اتصال برقرار نشد");
          setChecking(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (error && !adminName) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-bg px-4 text-center">
        <p className="text-base font-black text-danger">{error}</p>
        <p className="max-w-md text-xs font-bold text-secondary">
          شماره باید در <code className="text-primary">ADMIN_PHONES</code> باشد و با OTP وارد شده باشی.
        </p>
        <Link href="/prototype/login?next=/admin" className="text-sm font-black text-primary">
          ورود دوباره
        </Link>
        <Link href="/prototype/home2" className="text-xs font-bold text-secondary">
          بازگشت به بازی
        </Link>
        <div hidden>{children}</div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#0b121c] text-text">
      <div className="mx-auto flex min-h-dvh max-w-6xl flex-col md:flex-row">
        <aside className="sticky top-0 z-20 border-b border-border/50 bg-[#101926]/95 backdrop-blur-md md:flex md:h-dvh md:w-56 md:shrink-0 md:flex-col md:border-b-0 md:border-l md:border-border/50">
          <div className="px-4 py-4">
            <div className="font-[family-name:var(--font-display)] text-2xl tracking-wide text-primary">
              ADMIN
            </div>
            <div className="mt-1 text-[11px] font-bold text-secondary">فوتبالیکا · Ship</div>
            <div className="mt-3 truncate text-xs font-black text-text" title={adminName}>
              {checking && !adminName ? "…" : adminName || "ادمین"}
            </div>
          </div>
          <nav
            className="flex gap-1 overflow-x-auto px-2 pb-3 md:flex-1 md:flex-col md:gap-0 md:overflow-y-auto md:overflow-x-visible md:px-3 md:pb-4"
            aria-label="منوی ادمین"
          >
            {NAV_GROUPS.map((group) => (
              <div key={group.id} className="contents md:block md:pb-2">
                {group.label ? (
                  <div className="hidden px-3 pb-1 pt-3 text-[10px] font-black tracking-wide text-secondary/70 md:block">
                    {group.label}
                  </div>
                ) : null}
                <div className="contents md:flex md:flex-col md:gap-0.5">
                  {group.items.map((item) => {
                    const active =
                      navReady &&
                      (item.exact
                        ? pathname === item.href
                        : pathname === item.href || pathname.startsWith(`${item.href}/`));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch
                        aria-current={active ? "page" : undefined}
                        className={`relative whitespace-nowrap rounded-lg px-3 py-2 text-sm font-black transition ${
                          active
                            ? "border-s-[3px] border-s-primary bg-primary/20 text-primary"
                            : "border-s-[3px] border-s-transparent text-secondary hover:bg-elevated/60 hover:text-text"
                        }`}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
          <div className="border-t border-border/40 px-4 py-3">
            <Link
              href="/prototype/home2"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-secondary transition hover:text-primary"
            >
              <span aria-hidden>←</span>
              بازگشت به اپ
            </Link>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-5 md:px-6 md:py-6">{children}</main>
      </div>
    </div>
  );
}
