# فوتبالیکا (Footballica) — Ship MVP v1.1

کوییز فوتبال موبایل‌وب با دوئل نوبتی.  
**فاز فعلی:** موج ۰۸ Daily Challenge روشن — OTP تست هنوز `123456`.

اسناد: `docs/GDD-Ship-MVP-v1.1.md` · `docs/PROTOTYPE.md` · `docs/Modes-Roadmap.md` · `docs/CONTENT-SPEC.md` · `docs/INTERNAL-RELEASE.md`

## ساختار

```
├── docker-compose.yml          # Postgres جدا (پورت میزبان 15433)
├── docs/
│   ├── GDD-Ship-MVP-v1.1.md
│   ├── GDD-CHANGELOG-v1.1.md
│   ├── PROTOTYPE.md            # قرارداد UI فاز 00
│   ├── Modes-Roadmap.md        # مودهای پس از Ship
│   ├── CONTENT-SPEC.md         # فرمت JSON تولید/ایمپورت محتوا برای تیم محتوا
│   └── INTERNAL-RELEASE.md     # چک‌لیست انتشار داخلی فاز 06
└── web/                        # Next.js + Prisma
```

## پیش‌نیاز

- Node **20.19+** (پیشنهادی: 22 LTS) — استک: Next.js 16.5 · React 19 · Prisma 6 · Tailwind 4 · Postgres 16
- Docker Desktop (برای DB؛ پروتوتایپ UI بدون DB هم بالا می‌آید)

## دیتابیس

**Ship فاز 01:** Postgres آنلاین `footballica3` روی `pgsql.feedban.ir` (جزئیات فقط در `web/.env` — commit نشود).

```bash
cd web
# .env را با DATABASE_URL واقعی پر کن
npx prisma migrate deploy
npm run db:seed
```

اختیاری — Docker لوکال: `docker compose up -d` + URL روی پورت compose.

## اجرای پروتوتایپ

```bash
cd web
cp .env.example .env   # اگر لازم بود
npm install
npm run dev
```

باز کن: [http://localhost:3000](http://localhost:3000) → `/prototype/login`  
OTP تست (فقط وقتی `ALLOW_OTP_HINT=true` / غیر production): معمولاً **`123456`**  
سلامت: [http://localhost:3000/api/health](http://localhost:3000/api/health) — **بدون** افشای OTP

## صفحات Ship (تولبار)

| مسیر | نقش |
|------|------|
| `/prototype/login` | OTP |
| `/prototype/home2` | خانه — نوبت‌اول یا لابی |
| `/prototype/play` | مرکز بازی — یک قلاب |
| `/prototype/arena` | سوت شروع → LIVE ۱۰×۱۵ث |
| `/prototype/result` | نتیجه و پاداش |
| `/prototype/waiting` | انتظار دوئل |
| `/prototype/missions2` | مأموریت |
| `/prototype/rankings2` | رتبه — سکو + chase |
| `/prototype/profile` | پروفایل + گاوصندوق نمایشی |
| `/prototype/roadmap` | Ship vs Vision |

آرشیو: `/home` · `/missions` · `/rankings`  
ریدایرکت: `/play2` → play · `/profile2` → profile

## وضعیت

- UI Ship با اصل **یک قلاب فولد** قفل بصری شده (۵ دسامبر ۲۰۲۶)
- آرنا: ۱۰ سؤال · ۱۵ ثانیه؛ kickoff بدون اسپویلر سؤال
- فاز 01: Auth OTP + Solo/content API + seed M2M/`ContentScope` + آرنا آنلاین
- قفل امنیتی: health بدون OTP · grade/deck با session · rate limit OTP · solo/answer اتمیک
- فاز 02: دوئل async — create/join → play → waiting → accept/fill-bot → complete
- بات Friendly خودکار بعد از `friendlyBotAfterSeconds` (پیش‌فرض ۲۰ث)
- تیِر سختی بات (EASY/FAIR/HARD) از سطح/ریتینگ میزبان · دقت در GameConfig · seat-bot بدون User · `npm run smoke:bot`
- `BotPersona` در `/admin/bots` (فعال/آواتار/تیِر) · گزارش مچ در `/admin/matches` · جدا از گزارش سؤال
- بانک Classic ≈۱۰۰۰ (`questions` + `questions-extra` + `questions-extra-2`)
- دوئل کاستوم/دعوت دوست: `isPrivate` + کد ۶حرفی · بدون صف عمومی/بات خودکار · `npm run smoke:invite`
- فاز 03: Elo رنکد روی `ratingClassic` (K=32) + نتیجه + `/api/leaderboard` + rankings2 زنده
- فاز 04: میشن روزانه/هفتگی پایدار · claim · `soloBestScore` · missions2 زنده
- فاز 05: ادمین UI در `/admin` (سؤال، دسته، کاربر، میشن، GameConfig) با `ADMIN_PHONES`
- فاز 06: بالانس GameConfig · امنیت (origin/rate/headers) · گزارش سؤال · Elo provisional · `npm run smoke:phase06` · `docs/INTERNAL-RELEASE.md`
- موج ۰۷: `QuestionTemplate` + payload · فیلتر دسته/سختی Solo (`/prototype/solo`) · Career Path · Higher/Lower · میشن‌های content · `npm run smoke:phase07`
- موج ۰۸: Daily Challenge (۱ تلاش/روز تهران) · چرخش Career/Higher/Missing/Classic · کارت Home · `DailyAttempt` · `npm run smoke:phase08`
- Missing XI: ترکیب ناقص · `mode=missing` · seed ≈۳۰ ترکیب · میشن `missing_match`
- موج ۰۹ Kit Quiz: پیراهن SVG · `mode=kit` · seed ≈۳۶ کیت · میشن `kit_match` · چرخش Daily
- Logo Quiz: نشان SVG · `mode=logo` · seed ≈۳۶ لوگو · زوم سخت · میشن `logo_match`
- Silhouette: سایه بازیکن · `mode=silhouette` · seed ≈۳۵ · میشن `silhouette_match`
- Stadium: نمای هوایی · `mode=stadium` · seed ≈۳۴ · میشن `stadium_match` · Visual Pack کامل
- Career / Higher sample: هر کدام ≈۳۶ · sync سبک: `npx tsx scripts/sync-mode-samples.mjs`
- موج ۱۰ Vision: Speed / Survival / Streak / Marathon / Penalty / Practice · Classic seed + ماتریس دسته (`content-matrix.json` · کف ۲۵/دسته · چندتگ بدون تکرار) · `npm run smoke:phase10`

ادمین: `/admin` · گزارش‌ها: `/admin/reports` · تنظیم بالانس: `/admin/config`  
مود محتوا: `/prototype/solo` · `/prototype/arena?mode=career|higher|missing|kit|logo|silhouette|stadium|speed|survival|daily`

```bash
cd web
npm run smoke:phase06
npm run smoke:phase07
npm run smoke:phase08
```

## ورود محتوای تیمی

- هاب یکپارچه: `/admin/content` (بک‌آپ / ایمپورت / حذف / مود و دسته)
- API: `/api/admin/content` · `…/export` · `…/import` · `…/purge` · `…/modes`
- نمونه‌ها: `web/content-samples/` · دمو: `cd web && npm run content:import-sample`

## قدم پیشنهادی بعدی

1. دوستان کامل / Player Card (فراتر از کد دعوت)  
2. کیفیت‌سنجی و غنی‌سازی بیشتر بانک Classic (دسته/سختی)  
3. SMS OTP واقعی وقتی لازم شد (عمداً فعلاً نه)

جزئیات: `docs/Modes-Roadmap.md` · `docs/INTERNAL-RELEASE.md`
