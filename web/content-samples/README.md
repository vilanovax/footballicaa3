# نمونه‌های ورود محتوا (Content Import)

قرارداد: **version 2** · upsert با `key` · چند دسته با `categories[]`.

## فایل‌ها

| فایل | قالب |
|------|------|
| `classic.sample.json` | CLASSIC_MCQ |
| `career.sample.json` | CAREER_PATH + payload |
| `visual-kit.sample.json` | VISUAL_ASSET / kit |

این‌ها **فقط نمونه**‌اند؛ بانک واقعی از seed یا فایل تیم محتوا می‌آید.

## API

```http
GET  /api/admin/content/import          → راهنمای schema
POST /api/admin/content/import?dryRun=1 → فقط گزارش
POST /api/admin/content/import          → نوشتن (نیاز session ادمین)
```

یا از UI: `/admin/content`

## اسکریپت دمو

```bash
cd web
npm run content:import-sample
# dry-run:
DRY_RUN=1 npm run content:import-sample
```

نیاز به سرور در حال اجرا و کاربر ادمین (OTP تست).
