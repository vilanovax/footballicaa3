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

## اقدام بعدی

فاز 01–04: Auth/Solo/Content؛ Duel ۲۴س؛ Ranked Elo؛ میشن/رکورد سولو پایدار + لیدربورد؛ admin questions API.  
بعد از پایدار شدن Classic: فاز 02–03 Duel/Elo؛ سپس موج ۰۷ طبق Modes Roadmap.
