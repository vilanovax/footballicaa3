# انتشار داخلی — فاز 06

**تاریخ:** ۵ دسامبر ۲۰۲۶  
**OTP:** همچنان تست ثابت `123456` (SMS واقعی بعداً)  
**ادمین:** شماره(ها) در `ADMIN_PHONES` داخل `web/.env`

## چک‌لیست قبل از دادن لینک داخلی

1. `cd web && npx prisma migrate deploy && npm run db:seed`
2. `npm run build` بدون خطا
3. `npm run start` یا `npm run dev` روی محیطی که تسترها می‌بینند
4. `npm run smoke:phase06` سبز شود
5. ورود ادمین با شماره لیست‌شده + OTP `123456` → `/admin`
6. Solo کامل ۱۰ سؤال → نتیجه/پاداش
7. Friendly: ساخت دعوت → بات پر کردن / accept
8. Ranked فقط انسان (بات خاموش مگر تست)
9. میشن claim یک بار
10. گزارش سؤال از آرنا → صف `/admin/reports`
11. تنظیمات بالانس در `/admin/config` ذخیره شود
12. `GET /api/health` **بدون** افشای OTP

## قفل‌های امنیتی Ship

- Rate limit روی OTP، Solo، Duel، گزارش
- Origin check روی mutating API (در production بدون Origin رد می‌شود)
- Security headers: `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`
- Session: حساب `isActive === false` بلاک
- Deck/grade بدون کلید درست سمت کلاینت

## بالانس

Knobها در `GameConfig` / ادمین → `lib/balance.ts`:

- Solo / Duel: پایه + هر پاسخ درست
- Ranked: بونوس XP/سکه + Fan برد/مساوی/باخت
- Elo: `eloK` + `eloProvisionalK` تا `eloProvisionalGames`

## خارج از این انتشار

- SMS واقعی
- مودهای Modes Roadmap (۰۷+)
- Vault/فروشگاه پایدار سروری
