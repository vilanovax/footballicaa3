# فوتبالیکا (Footballica) — Ship MVP v1.1

کوییز فوتبال موبایل‌وب با دوئل نوبتی. فاز فعلی: **پروتوتایپ UI** قبل از توسعه کامل منطق بازی.

## ساختار

```
├── docker-compose.yml          # Postgres جدا برای این پروژه (پورت 15433)
├── docs/
│   ├── GDD-Ship-MVP-v1.1.md    # سند برش لانچ
│   └── GDD-CHANGELOG-v1.1.md
└── web/                        # Next.js + Prisma
```

## پیش‌نیاز

- Node 20+
- Docker Desktop

## دیتابیس

الان پروتوتایپ به Postgres موجود روی `localhost:15432` و دیتابیس **`footballica_v3`** وصل است (جدا از دیتابیس قدیمی `footballica`).

برای استک کاملاً جدا:

```bash
docker compose up -d
# سپس در web/.env:
# DATABASE_URL="postgresql://footballica:footballica@localhost:15433/footballica_v3?schema=public"
cd web && npx prisma migrate deploy
```

## اجرای پروتوتایپ

```bash
cd web
cp .env.example .env   # اگر لازم بود
npm install
npm run dev
```

باز کن: [http://localhost:3000](http://localhost:3000) → ریدایرکت به `/prototype/login`

کد OTP تست: **`123456`**

سلامت DB: [http://localhost:3000/api/health](http://localhost:3000/api/health)

## صفحات پروتوتایپ

| مسیر | محتوا |
|------|--------|
| `/prototype/login` | OTP |
| `/prototype/home` | خانه + کیف دارایی + نوبت‌ها |
| `/prototype/play` | Solo / Friendly / Ranked |
| `/prototype/arena` | صفحه سؤال |
| `/prototype/result` | نتیجه و پاداش |
| `/prototype/waiting` | انتظار دوئل |
| `/prototype/missions` | مأموریت |
| `/prototype/rankings` | لیدربورد |
| `/prototype/profile` | پروفایل |
| `/prototype/roadmap` | Ship vs بعداً |

برچسب **Ship** = داخل لانچ · برچسب **بعداً** = Vision / خارج از MVP

## فاز بعدی توسعه

1. Auth واقعی OTP + سشن  
2. Classic Solo با بانک سوال  
3. Duel state machine + مهلت ۲۴س  
4. Ranked + Elo  
5. میشن / XP / لیدربورد  
6. ادمین‌پنل  

جزئیات: `docs/GDD-Ship-MVP-v1.1.md`
