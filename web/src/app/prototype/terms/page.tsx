import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col gap-3 px-4 py-6">
      <Link href="/prototype/login" className="text-[12px] font-bold text-primary">
        بازگشت به ورود
      </Link>
      <h1 className="font-display text-2xl font-black text-text">قوانین استفاده</h1>
      <p className="text-sm font-bold leading-relaxed text-secondary">
        فوتبالیکا یک بازی دانستنی فوتبال است. با ورود، حساب با شماره موبایل ساخته می‌شود و
        امتیاز، مأموریت و موجودی همان حساب ثبت می‌شود.
      </p>
      <p className="text-sm font-bold leading-relaxed text-secondary">
        در دوئل دوستانه، اگر حریف واقعی پیدا نشود ممکن است یک حریف تمرینی جای او بنشیند.
        نتیجه و پاداش از سرور خوانده می‌شود.
      </p>
      <p className="text-sm font-bold leading-relaxed text-secondary">
        حساب را برای آزار دیگران، تقلب در جدول، یا ساختن حساب‌های ساختگی به کار نبر.
      </p>
    </main>
  );
}
