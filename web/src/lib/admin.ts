import { getSessionUser } from "@/lib/auth";

export type AdminSessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

export function adminPhones() {
  return (process.env.ADMIN_PHONES ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\D/g, ""))
    .map((digits) => {
      if (digits.startsWith("98") && digits.length === 12) return `0${digits.slice(2)}`;
      if (digits.startsWith("9") && digits.length === 10) return `0${digits}`;
      return digits;
    })
    .filter((p) => /^09\d{9}$/.test(p));
}

export function isAdminPhone(phone: string) {
  const allow = adminPhones();
  return allow.length > 0 && allow.includes(phone);
}

export async function requireAdmin(): Promise<AdminSessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw Object.assign(new Error("وارد شو"), { status: 401 });
  }
  if (!isAdminPhone(user.phone)) {
    throw Object.assign(new Error("دسترسی ادمین نداری"), { status: 403 });
  }
  return user;
}

export function adminErrorResponse(error: unknown) {
  const status =
    typeof error === "object" && error && "status" in error
      ? Number((error as { status: number }).status)
      : 500;
  return {
    body: {
      ok: false as const,
      error: error instanceof Error ? error.message : "unknown",
    },
    status: Number.isFinite(status) ? status : 500,
  };
}
