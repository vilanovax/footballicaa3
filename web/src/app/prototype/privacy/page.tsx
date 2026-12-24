import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col gap-3 px-4 py-6">
      <Link href="/prototype/login" className="text-[12px] font-bold text-primary">
        بازگشت به ورود
      </Link>
      <h1 className="font-display text-2xl font-black text-text">حریم خصوصی</h1>
      <p className="text-sm font-bold leading-relaxed text-secondary">
        برای ورود، شماره موبایل گرفته می‌شود. در بازی، نام نمایشی، امتیاز و رتبه در جدول
        عمومی دیده می‌شود، مگر نام حساب آزمایشی باشد.
      </p>
      <p className="text-sm font-bold leading-relaxed text-secondary">
        شماره کامل در صفحهٔ بازی نشان داده نمی‌شود. نشست ورود با کوکی امن نگه داشته می‌شود.
      </p>
    </main>
  );
}
