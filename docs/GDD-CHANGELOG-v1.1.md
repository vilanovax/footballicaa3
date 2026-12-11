# Footballica GDD Changelog — v1.1

نسبت به Master/Executive GDD v1.0 (۲۸ نوامبر ۲۰۲۶)

## خلاصه

برش **Ship MVP** از روی Full Core Vision؛ نام محصول، Auth، مودهای لانچ، بات، و هدف محتوا قفل شد.

## تغییرات

| شناسه | موضوع | تصمیم v1.1 |
|-------|--------|------------|
| O-01 | نام | فوتبالیکا / Footballica |
| O-01 | احراز هویت | فقط موبایل + OTP؛ مهمان حذف |
| O-01 | OTP توسعه | کد ثابت `123456` تا اتصال SMS |
| — | مود لانچ | Classic Solo + Friendly Duel + Ranked Duel |
| — | بات | فقط غیر‌Ranked؛ Ranked ممنوع |
| O-05 | مهلت نفر دوم | ۲۴ ساعت |
| — | سقف همزمانی | پایه ۳؛ رشد با Level؛ کانفیگ ادمین |
| — | Money | در UI نمایش داده شود؛ Vault مصرفی بعداً |
| O-09 | بانک سوال لانچ | ≈۱۰۰۰ تأییدشده (نه ۱۲٬۰۰۰) |
| — | لایه‌بندی سند | Vision = Full Core \| Ship = v1.1 |
| O-02 | زیرساخت | Next.js + Postgres Docker + Prisma |

## بدون تغییر از Vision

- بدون Clan / چت زنده / تورنمنت در MVP
- بدون Energy برای ورود به مودهای اصلی
- Rating با Elo برای Ranked
- پاسخ و امتیاز مرجع سرور
- RTL فارسی، تم Professional Football

## مکمل مودها (۴ دسامبر ۲۰۲۶)

- سند `docs/Modes-Roadmap.md` اضافه شد: موج‌های پس از Ship (Content Modes → Daily → Visual Pack → Vision timed).
- `GDD-Ship-MVP-v1.1` به لایه Modes Roadmap، فاز ۰۷+، و تصمیم قفل #۹ ارجاع می‌دهد.
- محدوده لانچ Classic تغییر نکرد.

## فاینال بصری فاز 00 (۵ دسامبر ۲۰۲۶)

- اصل UI: یک قلاب فولد · نوبت‌اول · مسیرهای فرعی ساکت (`docs/PROTOTYPE.md`).
- Ship routes: `home2` · `play` · `missions2` · `rankings2` · `profile`؛ A/B بسته (play2/profile2 ریدایرکت).
- آرنا: kickoff بدون اسپویلر سؤال؛ LIVE خلوت (تایمر + سؤال + گزینه لمسی).
- پروفایل: گاوصندوق نمایشی (mock) روی Ship surface؛ اقتصاد سروری Vault همچنان Vision.
- Money در نتیجه → لینک پروفایل/گاوصندوق.
- معیار پذیرش بصری فاز 00 در GDD تیک خورد؛ قدم بعدی = فاز 01 Auth + Solo.

## فاز 06 — انتشار داخلی (۵ دسامبر ۲۰۲۶)

- بالانس متمرکز `lib/balance.ts` + knobهای GameConfig (Solo/Duel/Ranked Fan/Elo provisional)
- امنیت: same-origin روی mutating API، rate limit Solo/Duel/گزارش، security headers
- گزارش سؤال بازیکن → `/admin/reports`
- smoke: `web/scripts/smoke-phase06.mjs` · چک‌لیست `docs/INTERNAL-RELEASE.md`
- OTP تست عمداً همان `123456` (SMS واقعی بعداً)

## موج ۰۷ — Content Modes (۵ دسامبر ۲۰۲۶)

- `QuestionTemplate` + `payload` روی Question
- فیلتر دسته/سختی Solo در `/prototype/solo`
- Career Path و Higher/Lower در آرنا (`mode=career|higher`)
- میشن‌های `career_match` / `higher_match` / `content_mode_match`
- smoke: `npm run smoke:phase07`

## موج ۰۸ — Daily / Special (۵ دسامبر ۲۰۲۶)

- `DailyAttempt` یک‌بار در روز (تقویم تهران)
- چرخش قالب: Career / Higher / Classic تماتیک
- API: `GET /api/daily` · `POST /api/daily/start`
- کارت Daily روی Home (`home2`) · آرنا `mode=daily`
- پاداش بونوس روزانه + میشن `daily_challenge`
- smoke: `npm run smoke:phase08`

## Missing XI (۵ دسامبر ۲۰۲۶)

- قالب `MISSING_XI` + payload ترکیب · seed ۱۲ سؤال
- Solo `mode=missing` · چرخش Daily lane · میشن `missing_match`
- UI گرید ترکیب در آرنا

## موج ۰۹ Kit Quiz (۵ دسامبر ۲۰۲۶)

- قالب `VISUAL_ASSET` · `kind=kit` · SVG مینیمال (ایران + اروپا)
- Solo `mode=kit` · چرخش Daily lane · میشن `kit_match`
- UI پیراهن در آرنا · Logo/Silhouette/Stadium هنوز قفل

## Logo Quiz (۵ دسامبر ۲۰۲۶)

- `mode=logo` · `kind=logo` · seed ۱۶ نشان مینیمال (زوم سخت روی HARD)
- چرخش Daily lane · میشن `logo_match` · UI آرنا با `logo-mark-zoom`

## Silhouette / Who's That? (۵ دسامبر ۲۰۲۶)

- `mode=silhouette` · seed ۱۶ سایه · راهنما روی آسان/متوسط · HARD بدون hint
- Daily lane · میشن `silhouette_match`

## Stadium View (۵ دسامبر ۲۰۲۶)

- `mode=stadium` · seed ۱۶ نمای هوایی SVG · HARD بدون شهر
- Daily lane · میشن `stadium_match`
- Visual Pack موج ۰۹ کامل شد

## موج ۱۰ Vision timed — Speed + Survival (۵ دسامبر ۲۰۲۶)

- Speed: تایمر جلسه ۶۰ث · استخر کلاسیک · `POST /api/solo/complete`
- Survival: ۳ جان · تایمر ۱۰ث/سؤال · اتمام زودهنگام
- میشن `speed_match` / `survival_match` / `vision_match`
- SMS هنوز عمداً دست‌نخورده (OTP=123456)

## اقدام بعدی

مودهای اجتماعی / کاستوم · یا SMS وقتی لازم شد.

### Retention / Daily (۵ دسامبر ۲۰۲۶)
- استریک ورود تهران‌روز + چک‌این جایزه
- جایزه برگشت بعد از ≥۳ روز غیبت
- کارت Daily واضح‌تر + یادآوری ریست روی Home

### Vault سروری (۵ دسامبر ۲۰۲۶)
- `User.vaultStored` / `vaultLevel` روی DB
- API `/api/vault` — واریز / برداشت / ارتقا با ظرفیت و هزینه از GameConfig
- UI پروفایل به API واقعی وصل شد · `npm run smoke:vault`

### Content Import v2 (۶ دسامبر ۲۰۲۶)
- `/api/admin/content/import` · dry-run · upsert با `key` · template/payload
- UI `/admin/content` · نمونه‌ها در `web/content-samples/` · `npm run content:import-sample`

### Content Hub (۱۱ دسامبر ۲۰۲۶)
- کنسول یکپارچه `/admin/content`: نمای کلی · بک‌آپ · ایمپورت · حذف · مودها
- `GameConfig.disabledSoloModes` · export/purge با محدوده دسته/مود
- غیرفعال‌سازی دسته (`isActive`) و مود از همان پنل
