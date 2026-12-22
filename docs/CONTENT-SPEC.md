# فوتبالیکا | مشخصات تولید محتوا (Content Spec)

**مخاطب:** تیم محتوا  
**تاریخ:** ۱۱ دسامبر ۲۰۲۶  
**هدف:** تولید سؤال در فرمت استاندارد JSON تا بدون تبدیل دستی، با API ایمپورت شود.

---

## ۱. خلاصه برای تیم محتوا

1. هر بسته سؤال یک فایل JSON است.
2. قالب همه مودها یکسان است؛ فقط `template` و `payload` فرق می‌کند.
3. `key` یکتا و پایدار است (upsert). تغییر `key` = سؤال جدید.
4. ورود جمعی: `isPublished: false`؛ ادمین بعداً publish می‌کند.
5. هر درخواست ایمپورت حداکثر **۵۰۰** سؤال.
6. قبل از ورود واقعی: `dryRun: true`.

### API تیم محتوا (بدون پنل ادمین) — ترجیحی

احراز هویت: هدر `Authorization: Bearer <token>` یا `x-content-api-key: <token>`  
پیکربندی سرور: `CONTENT_API_TOKENS=quizica:SECRET` (یا `CONTENT_API_TOKEN`).

| متد | مسیر | کاربرد |
|-----|------|--------|
| `GET` | `/api/content/v1/schema` | راهنمای زنده اسکیما + قوانین |
| `POST` | `/api/content/v1/import?dryRun=1` | اعتبارسنجی بدون نوشتن |
| `POST` | `/api/content/v1/import` | upsert واقعی |
| `GET` | `/api/content/v1/export?category=slug&published=false` | دانلود JSON برای retag/QA |
| `GET` | `/api/content/v1/questions?keyPrefix=qz-cp-&limit=100` | لیست کلیدها برای جلوگیری از تکراری |
| `GET` | `/api/content/v1/questions?key=QUESTION_KEY` | خواندن کامل یک سؤال برای اصلاح |
| `PATCH` | `/api/content/v1/questions` | اصلاح متن/گزینه/جواب سؤال گزارش‌شده |
| `POST` | `/api/content/v1/delete` | حذف سمپل/پیش‌نویس unpublished |
| `POST` | `/api/content/v1/publish` | انتشار unpublished → playable |
| `GET` | `/api/content/v1/reports?status=OPEN` | صف گزارش بازیکنان |
| `GET` | `/api/content/v1/reports?status=REVIEWED` | تاریخچه گزارش‌های بررسی‌شده |
| `PATCH` | `/api/content/v1/reports` | رسیدگی گزارش (+ اصلاح سؤال یا unpublish) |
| `GET` | `/api/content/v1/stats` | آمار بانک و همه دسته‌ها: تعداد، پیش‌نویس، گزارش باز، تاریخ ساخت و به‌روزرسانی |
| `GET` | `/api/content/v1/stats?category=iran` | همان آمار برای یک دسته |

قوانین این API:

- سؤال جدید با import همیشه `isPublished: false` (حتی اگر JSON بگوید `true`)
- آپدیت import روی سؤال publish‌شدهٔ قبلی، وضعیت publish را عوض نمی‌کند
- ساخت دستهٔ جدید مجاز نیست — فقط slugهای موجود
- حذف فقط unpublished با `keys` و/یا `keyPrefix`؛ برای حذف واقعی `confirm: "DELETE"`
- انتشار با همان فیلترها و `confirm: "PUBLISH"` (فقط unpublished → published)
- سؤال publish‌شده با delete پاک نمی‌شود؛ purge گسترده فقط از پنل ادمین

جریان پیشنهادی: `dryRun import` → `import` → QA → `dryRun publish` → `publish`

نمونهٔ حذف سمپل:

```bash
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"keyPrefix":"prs-cp-","dryRun":true}' \
  "https://game.footballica.ir/api/content/v1/delete"

curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"keyPrefix":"prs-cp-","confirm":"DELETE"}' \
  "https://game.footballica.ir/api/content/v1/delete"
```

نمونهٔ انتشار بچ:

```bash
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"keyPrefix":"qz-cp-","dryRun":true}' \
  "https://game.footballica.ir/api/content/v1/publish"

curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"keyPrefix":"qz-cp-","confirm":"PUBLISH"}' \
  "https://game.footballica.ir/api/content/v1/publish"
```

نمونهٔ صف گزارش سؤال:

```bash
# لیست باز
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  "https://game.footballica.ir/api/content/v1/reports?status=OPEN&take=40"

# تاریخچه بررسی‌شده
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  "https://game.footballica.ir/api/content/v1/reports?status=REVIEWED&take=40"

# خواندن سؤال گزارش‌شده
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  "https://game.footballica.ir/api/content/v1/questions?key=QUESTION_KEY"

# اصلاح سؤال غلط، بعد بستن گزارش
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"key":"QUESTION_KEY","prompt":"متن درست؟","options":["الف","ب","ج","د"],"correct":"B"}' \
  "https://game.footballica.ir/api/content/v1/questions"

curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"id":"REPORT_ID","status":"REVIEWED"}' \
  "https://game.footballica.ir/api/content/v1/reports"

# یا اصلاح + بررسی در یک درخواست
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"id":"REPORT_ID","status":"REVIEWED","question":{"correct":"B"}}' \
  "https://game.footballica.ir/api/content/v1/reports"

# آمار بانک و دسته‌ها
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  "https://game.footballica.ir/api/content/v1/stats"

# آمار یک دسته
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  "https://game.footballica.ir/api/content/v1/stats?category=iran"
```

`GET /stats` برای هر دسته و کل بانک این‌ها را می‌دهد: `total`، `published`، `draft`، `openReports`، تعداد ساخته یا ویرایش‌شده در ۷ و ۳۰ روز اخیر، و تاریخ‌های `oldestCreatedAt`، `newestCreatedAt`، `oldestUpdatedAt`، `newestUpdatedAt`. تفکیک سختی، قالب و زبان هم هست. `active=1` فقط دسته‌های فعال را برمی‌گرداند. یک سؤال می‌تواند چند دسته داشته باشد، پس جمع دسته‌ها با کل بانک یکی نیست.

وضعیت‌ها: `OPEN` · `REVIEWED` · `DISMISSED`  
دلایل: `wrong_answer` · `typo` · `outdated` · `unclear` · `offensive` · `duplicate` · `other`

نمونهٔ curl:

```bash
curl -sS -H "Authorization: Bearer $CONTENT_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @club-path-batch-001.json \
  "https://YOUR_HOST/api/content/v1/import?dryRun=1"
```

### API ادمین (سشن OTP)

| متد | مسیر | کاربرد |
|-----|------|--------|
| `GET` | `/api/admin/content/import` | راهنمای اسکیما |
| `POST` | `/api/admin/content/import?dryRun=true` | dryRun |
| `POST` | `/api/admin/content/import` | upsert (+ امکان publish و ساخت دسته) |

نیاز به سشن ادمین (`ADMIN_PHONES`).

نسخه ایمپورت: **v2** · `mode: "upsert"`.

---

## ۱.۱ تصمیم‌های شروع کار (پاسخ به تیم محتوا)

### مورد ۱ — seed و ماتریس: از صفر شروع نکنید

- فایل‌های فعلی seed و ماتریس **مرجع رسمی** هستند؛ تولید جدید باید روی آن‌ها سوار شود (نه بازنویسی از صفر).
- مسیرها:
  - ماتریس کف: `web/prisma/seed/content-matrix.json`
  - سمپل‌ها: `web/prisma/seed/questions*.json`, `career.json`, `higher.json`, `missing-xi.json`, `kit.json`, `logo.json`, `silhouette.json`, `stadium.json`
- قبل از ساخت سؤال جدید، `key`های موجود را چک کنید تا تکراری ساخته نشود.
- کف فعلی Classic: **حداقل ۲۵ سؤال playable به ازای هر دستهٔ لایه A** (لینک چندتگ یک‌بار در هر دسته شمرده می‌شود).

### مورد ۲ — اولویت مود / دسته / تعداد / سختی (اسپرینت اول)

**نسبت سختی همه بچ‌ها (تا اطلاع ثانوی):**  
`EASY 40%` · `MEDIUM 40%` · `HARD 20%`  
(مطابق `difficultyMixHint` در ماتریس)

**اسپرینت ۱ — هدف کمی (حدود ۴ هفته محتوا):**

| اولویت | مود / قالب | هدف تعداد جدید | دسته‌های اولویت |
|--:|--|--:|--|
| ۱ | Classic `CLASSIC_MCQ` | **۳۰۰** | `iran`, `team-melli`, `pgpl`, `asia`, `world-cup`, `ucl` |
| ۲ | Classic (لیگ‌ها) | **۲۰۰** | `premier-league`, `la-liga`, `serie-a`, `bundesliga` (+ در صورت نیاز `euro-leagues`) |
| ۳ | Classic (تم) | **۱۰۰** | `legends`, `coaches`, `awards`, `goalkeepers`, `derbies` |
| ۴ | Career `CAREER_PATH` | **۴۰** | iran/team-melli/legends/euro |
| ۵ | Higher `HIGHER_LOWER` | **۴۰** | آمار قابل‌تأیید با منبع |
| ۶ | Missing XI `MISSING_XI` | **۳۰** | ترکیبات معروف ایران + اروپا |
| ۷ | Visual Kit/Logo | **۴۰** (۲۰+۲۰) | باشگاه‌های آشنای مخاطب فارسی |
| ۸ | Visual Silhouette/Stadium | **۳۰** (۱۵+۱۵) | بعد از Kit/Logo |

جمع تقریبی اسپرینت ۱: **~۷۸۰ سؤال جدید** (علاوه بر seed موجود).

لایه B کامل فعلاً تولید نشود: `transfers`, `laws`, `nations`، نوستالژی دهه‌ها، و دستهٔ ترکیبی ورزشگاه/شهر/لقب.  
برای موج موازی تگ‌های ثانویه → بخش **۱.۲** پایین.

### مورد ۳ — Visual / SVG

- **اسپرینت ۱:** برای Visual فقط متن + گزینه‌ها + متادیتا؛  
  `payload.needsSvg: true` بگذارید و فیلد `svg` را خالی بگذارید.
- تیم دیزاین/فنی بعداً SVG مینیمال را وصل می‌کند (یا در بچ جداگانه upsert می‌شود).
- اگر طراح محتوا SVG مینیمال آماده دارد: همان را داخل `payload.svg` بگذارد (ترجیح با فایل‌های کوچک و بدون اسکریپت).
- اولویت Visual: **Kit → Logo → Silhouette → Stadium**.

نمونه Visual بدون دارایی:

```json
"payload": {
  "kind": "kit",
  "season": "۲۰۲۳/۲۴",
  "leagueFa": "لیگ برتر ایران",
  "needsSvg": true
}
```

### مورد ۴ — نحوه تحویل

- **تحویل اصلی:** فایل JSON آماده ایمپورت (نسخه ۲) — همین کافی برای API.
- **همراه اجباری:** یک شیت/CSV داخلی برای QA با ستون‌های پیشنهادی:

| ستون | توضیح |
|------|--------|
| `key` | همان key فایل JSON |
| `template` | قالب |
| `categories` | slugها |
| `difficulty` | سختی |
| `source` | منبع تأیید (سایت/کتاب/آمار) |
| `source_url` | لینک در صورت وجود |
| `notes` | توضیح ادیتوریال |
| `verified_by` | نام تأییدکننده |
| `verified_at` | تاریخ |

- **ایمپورت API:** تیم محتوا با توکن Content API مستقیم `dryRun`، `upsert`، `delete` و `publish` می‌زند (بدون پنل ادمین).  
  جریان: JSON + شیت QA → `import?dryRun=1` → `import` → ریویو → `publish?` dryRun → `publish` با `confirm=PUBLISH`.  
- به تیم محتوا دسترسی ادمین ندهید؛ توکن Content API کافی است.

### تأیید نمونهٔ راستی‌آزمایی (dev-sample-001)

- فایل مرجع: `docs/content-samples/dev-sample-001.json` + `dev-sample-001-qa.csv`
- `dryRun` ایمپورتر: **قبول** (۵/۵ create، ۰ error)
- نسبت سختی ۲/۲/۱ و پوشش ۵ قالب: تأیید شد
- `pgpl`: در `categories.json` هست؛ از ۱۱ دسامبر ۲۰۲۶ در `content-matrix.json` هم داخل `categories` و `iranOnlySlugs` است — برای اسپرینت ۱ قابل استفاده

نکتهٔ محتوایی برای بچ‌های بعدی: قبل از ساخت Classic، نزدیک‌ترین `key`/موضوع را در seed جستجو کنید تا سؤال تقریباً تکراری نسازید (نمونهٔ `iran-wc1998-first-win-usa` از نظر معنایی نزدیک `iran-wc-first-win` و `iran-wc-1998-usa` است؛ برای smoke قالب قابل قبول، برای بانک نهایی بهتر است زاویهٔ جدید باشد).

### ۱.۲ موج موازی تگ‌های ثانویه (از ۱۱ دسامبر ۲۰۲۶ — تا شنبه ۱۰:۰۰)

سه خط موازی، بدون قفل کردن Classic اسپرینت ۱:

| خط | کار | هدف |
|--|--|--|
| **A** | ادامه Classic لایه A | طبق جدول اسپرینت ۱ |
| **B** | retag بانک موجود | `finals` + `records` + ۶ باشگاه محبوب (upsert با **آبجکت کامل** سؤال؛ نه فقط `key`+`categories`) |
| **C** | سؤال جدید محدود | `euro` ≈۴۰ · `copa-america` ≈۴۰ |

**retag / upsert (خط B):** فایل ورودی باید کل فیلدهای سؤال را داشته باشد (`key`, `template`, `categories`, `difficulty`, `locale`, `isPublished`, `prompt`, `options`, `correct`, `payload`). فقط `key`+`categories` کافی نیست — اعتبارسنجی رد می‌کند، و در صورت عبور فرضی، `update` همهٔ فیلدها را با مقدار ارسالی بازنویسی می‌کند.  
اگر سؤال از قبل publish شده، در فایل retag حتماً `isPublished: true` بگذارید وگرنه unpublished می‌شود. `payload` مودهای غیرClassic را هم عیناً حفظ کنید.

**شش باشگاه محبوب (فقط این موج):**

| slug | عنوان | scope |
|------|--------|--------|
| `club-real-madrid` | رئال مادرید | GLOBAL |
| `club-barcelona` | بارسلونا | GLOBAL |
| `club-man-united` | منچستریونایتد | GLOBAL |
| `club-ac-milan` | آث میلان | GLOBAL |
| `club-persepolis` | پرسپولیس | IRAN_ONLY |
| `club-esteghlal` | استقلال | IRAN_ONLY |

**قوانین تگ این موج**

- دستهٔ اصلی همان موضوع اصلی بماند (`world-cup`, `ucl`, `team-melli`، …).
- `finals` / `records` / باشگاه‌ها معمولاً تگ ۲ یا ۳ باشند.
- حداکثر ۳ تگ.
- باشگاه محبوب فقط وقتی موضوع واقعاً همان باشگاه است.
- مثال: فینال UCL ۲۰۰۶ بارسا → `ucl` + `finals` + `club-barcelona`.

**فعلاً نه (فاز ۲ بعد از شنبه)**

- `transfers` (زود کهنه می‌شود؛ تاریخ در متن/`key`)
- نوستالژی دهه‌ها (`era-90s` / …)
- `laws` (+ حاشیه/داوری)
- دستهٔ ترکیبی «ورزشگاه + شهر + لقب» — استادیوم در مود Visual `stadium`؛ لقب/شهر در صورت نیاز بعداً به‌صورت تگ جدا

**کف ماتریس:** این slugهای جدید هنوز داخل `content-matrix.json → categories` (کف ۲۵) نیستند؛ فقط در `categories.json` ثبت شده‌اند تا ایمپورت/retag بدون خطای «دسته ناشناخته» کار کند.

---

## ۲. پاکت فایل (Envelope)

```json
{
  "version": 2,
  "mode": "upsert",
  "dryRun": true,
  "questions": []
}
```

اختیاری:

```json
{
  "defaultCategorySlugs": ["iran"],
  "categories": [
    {
      "slug": "my-new-cat",
      "titleFa": "دسته جدید",
      "titleEn": "New Category",
      "scope": "GLOBAL",
      "allowedLocales": ["fa", "en", "ar"],
      "sortOrder": 200,
      "isActive": true
    }
  ]
}
```

پیشنهاد نام فایل:

- `classic-batch-001.json`
- `career-batch-001.json`
- `higher-batch-001.json`
- `missing-batch-001.json`
- `kit-batch-001.json`
- `logo-batch-001.json`
- `silhouette-batch-001.json`
- `stadium-batch-001.json`

---

## ۳. فیلدهای مشترک هر سؤال

| فیلد | نوع | الزام | توضیح |
|------|-----|-------|--------|
| `key` | string | بله | یکتا، لاتین/kebab، پایدار |
| `template` | string | بله | یکی از قالب‌های بخش ۴ |
| `categories` | string[] | بله | ۱ تا ۳ slug |
| `difficulty` | string | بله | `EASY` \| `MEDIUM` \| `HARD` |
| `locale` | string | بله | فعلاً `"fa"` |
| `isPublished` | boolean | توصیه | ورود جمعی: `false` |
| `prompt` | string | بله | متن فارسی سؤال |
| `options` | string[4] | بله | دقیقاً چهار گزینه |
| `correct` | string | بله | `A` \| `B` \| `C` \| `D` |
| `payload` | object \| null | بستگی به مود | ساختار مخصوص مود |

هم‌نام‌های پذیرفته‌شده توسط ایمپورتر:

- `prompt` یا `promptFa`
- `correct` یا `correctKey`
- `options: [...]` یا `optionA`…`optionD`
- `categories` یا `categorySlugs`

### قوانین `key`

- فقط لاتین کوچک، عدد، `-`
- پیشوند مود پیشنهاد می‌شود: `wc-…`, `career-…`, `hl-…`, `mxi-…`, `kit-…`, `logo-…`, `sil-…`, `std-…`
- بعد از انتشار عوض نشود

### چنددسته بودن

- یک سؤال می‌تواند چند دسته داشته باشد.
- در یک مسابقه بر اساس `questionId` یکتا sample می‌شود؛ تکرار نمی‌شود.
- پیشنهاد: حداکثر ۳ تگ.

### IRAN_ONLY در برابر GLOBAL

| slug | scope |
|------|--------|
| `iran`, `team-melli`, `pgpl`, `club-persepolis`, `club-esteghlal` | `IRAN_ONLY` |
| بقیه (از جمله `finals`, `records`, `euro`, `copa-america`, باشگاه‌های اروپایی) | `GLOBAL` |

**قانون واقعی (نه ممنوعیت ایمپورت):** ایمپورتر ترکیب تگ‌ها را رد نمی‌کند. فیلتر بازی (`findPlayableQuestions`) برای `market=GLOBAL` هر سؤالی را که **حتی یک** دستهٔ `IRAN_ONLY` داشته باشد حذف می‌کند (`categories.every`).

| ترکیب | `market=IR` | `market=GLOBAL` |
|--------|:-----------:|:---------------:|
| فقط GLOBAL (مثلاً `ucl` + `finals`) | ✓ | ✓ |
| IRAN_ONLY + GLOBAL (مثلاً `iran` + `finals`، یا `club-persepolis` + `records`) | ✓ | ✕ حذف کل سؤال |
| فقط IRAN_ONLY | ✓ | ✕ |

**باشگاه‌های ایرانی:** `club-persepolis` و `club-esteghlal` مثل `iran` / `team-melli` / `pgpl` داخلی‌اند (`IRAN_ONLY`).

**`finals` و `records`:** GLOBAL هستند و **روی سؤال‌های ایران هم مجاز**؛ برای محصول فارسی (`market=IR`) عالی‌اند. فقط اگر همان سؤال باید در بازار جهانی هم بیاید، هیچ تگ IRAN_ONLY نزنید.

مثال OK برای ایران: `team-melli` + `finals` + `asia`  
مثال برای GLOBAL-safe: `world-cup` + `finals` + `records`

---

## ۴. فهرست دسته‌ها (slug)

| slug | عنوان فارسی | scope |
|------|-------------|--------|
| `iran` | فوتبال ایران | IRAN_ONLY |
| `team-melli` | تیم ملی | IRAN_ONLY |
| `pgpl` | لیگ برتر ایران | IRAN_ONLY |
| `asia` | فوتبال آسیا | GLOBAL |
| `world-cup` | جام جهانی | GLOBAL |
| `ucl` | لیگ قهرمانان اروپا | GLOBAL |
| `euro-leagues` | لیگ‌های اروپایی | GLOBAL |
| `premier-league` | پریمیرلیگ | GLOBAL |
| `la-liga` | لالیگا | GLOBAL |
| `serie-a` | سری‌آ | GLOBAL |
| `bundesliga` | بوندس‌لیگا | GLOBAL |
| `legends` | اسطوره‌ها | GLOBAL |
| `coaches` | مربیان | GLOBAL |
| `awards` | جوایز | GLOBAL |
| `goalkeepers` | دروازه‌بان‌ها | GLOBAL |
| `derbies` | دربی‌ها | GLOBAL |
| `transfers` | نقل‌وانتقالات | GLOBAL |
| `records` | رکوردها | GLOBAL |
| `laws` | قوانین بازی | GLOBAL |
| `nations` | تیم‌های ملی | GLOBAL |
| `finals` | فینال‌ها | GLOBAL |
| `euro` | یورو | GLOBAL |
| `copa-america` | کوپا آمریکا | GLOBAL |
| `club-real-madrid` | رئال مادرید | GLOBAL |
| `club-barcelona` | بارسلونا | GLOBAL |
| `club-man-united` | منچستریونایتد | GLOBAL |
| `club-ac-milan` | آث میلان | GLOBAL |
| `club-persepolis` | پرسپولیس | IRAN_ONLY |
| `club-esteghlal` | استقلال | IRAN_ONLY |

---

## ۵. مدل هر مود

### ۵.۱ Classic — `CLASSIC_MCQ`

**مودهای بازی:** Solo / Friendly / Ranked / Daily classic / Speed / Survival / Streak / Marathon / Penalty / Practice  
**payload:** `null`

```json
{
  "key": "wc-final-2022-winner",
  "template": "CLASSIC_MCQ",
  "categories": ["world-cup"],
  "difficulty": "EASY",
  "locale": "fa",
  "isPublished": false,
  "prompt": "قهرمان جام جهانی ۲۰۲۲ قطر کدام تیم بود؟",
  "options": ["فرانسه", "برزیل", "آرژانتین", "کرواسی"],
  "correct": "C",
  "payload": null
}
```

چک‌لیست:

- [ ] چهار گزینه واقعی و متمایز
- [ ] `correct` با گزینه درست هم‌خوان
- [ ] بدون نیاز به تصویر/آمار ساختاری

---

### ۵.۲ Career Path — `CAREER_PATH`

**مود بازی:** `mode=career`  
**payload:**

```ts
{
  hint?: string;
  clubs: { name: string; years?: string; flag?: string }[];
}
```

```json
{
  "key": "career-salah",
  "template": "CAREER_PATH",
  "categories": ["legends", "premier-league"],
  "difficulty": "EASY",
  "locale": "fa",
  "isPublished": false,
  "prompt": "این مسیر باشگاهی مال کیست؟",
  "options": ["صلاح", "مَنِه", "محرز", "النی"],
  "correct": "A",
  "payload": {
    "hint": "فرعون مصری",
    "clubs": [
      { "name": "بازل", "years": "۱۲–۱۴", "flag": "🇨🇭" },
      { "name": "چلسی", "years": "۱۴–۱۶", "flag": "🏴󠁧󠁢󠁥󠁮󠁧󠁿" },
      { "name": "رما", "years": "۱۵–۱۷", "flag": "🇮🇹" },
      { "name": "لیورپول", "years": "۱۷–", "flag": "🏴󠁧󠁢󠁥󠁮󠁧󠁿" }
    ]
  }
}
```

چک‌لیست:

- [ ] حداقل ۱ باشگاه در `clubs`
- [ ] ترتیب زمانی درست
- [ ] پاسخ درست بین `options` است

---

### ۵.۳ Higher / Lower — `HIGHER_LOWER`

**مود بازی:** `mode=higher`  
**options ثابت:** `["بیشتر", "کمتر", "—", "—"]`  
**payload:**

```ts
{
  statLabelFa: string;
  anchor: { name: string; value: number };
  challenge: { name: string; value: number };
}
```

قاعده `correct`:

- اگر `challenge.value > anchor.value` → `"A"` (بیشتر)
- در غیر این صورت → `"B"` (کمتر)

```json
{
  "key": "hl-ucl-messi-ronaldo",
  "template": "HIGHER_LOWER",
  "categories": ["ucl", "legends"],
  "difficulty": "EASY",
  "locale": "fa",
  "isPublished": false,
  "prompt": "گل لیگ قهرمانان — چالش نسبت به لنگر؟",
  "options": ["بیشتر", "کمتر", "—", "—"],
  "correct": "A",
  "payload": {
    "statLabelFa": "گل UCL",
    "anchor": { "name": "لیونل مسی", "value": 129 },
    "challenge": { "name": "کریستیانو رونالدو", "value": 140 }
  }
}
```

نکته محصول: عددها در UI چالش مخفی می‌مانند؛ فقط برای تصحیح سروری لازم‌اند. منبع آمار را در شیت داخلی تیم نگه دارید.

---

### ۵.۴ Missing XI — `MISSING_XI`

**مود بازی:** `mode=missing`  
**payload:**

```ts
{
  teamName: string;
  formation?: string;
  blankIndex: number;
  slots: { pos: string; name: string | null }[];
}
```

```json
{
  "key": "mxi-barca-2009-st",
  "template": "MISSING_XI",
  "categories": ["ucl", "legends"],
  "difficulty": "EASY",
  "locale": "fa",
  "isPublished": false,
  "prompt": "جای خالی این ترکیب کیست؟",
  "options": ["مسی", "اینیستا", "ژاوی", "هنری"],
  "correct": "A",
  "payload": {
    "teamName": "بارسلونا · ۲۰۰۹",
    "formation": "۴-۳-۳",
    "blankIndex": 10,
    "slots": [
      { "pos": "GK", "name": "والدیس" },
      { "pos": "RB", "name": "آلوس" },
      { "pos": "CB", "name": "پیکه" },
      { "pos": "CB", "name": "پویول" },
      { "pos": "LB", "name": "آبی‌دال" },
      { "pos": "CM", "name": "بوسکتس" },
      { "pos": "CM", "name": "ژاوی" },
      { "pos": "CM", "name": "اینیستا" },
      { "pos": "RW", "name": "پدرو" },
      { "pos": "LW", "name": "هنری" },
      { "pos": "ST", "name": null }
    ]
  }
}
```

چک‌لیست:

- [ ] `slots` حداقل ۵ (معمولاً ۱۱)
- [ ] دقیقاً یک `name: null`
- [ ] `blankIndex` = ایندکس همان اسلات خالی (۰-based)
- [ ] گزینه درست همان جای خالی است

---

### ۵.۵ Visual Pack — `VISUAL_ASSET`

یک `template` برای چهار مود؛ مود با `payload.kind` مشخص می‌شود.

```ts
{
  kind: "kit" | "logo" | "silhouette" | "stadium";
  svg?: string;          // SVG معتبر، یا
  needsSvg?: boolean;    // اگر دارایی جداگانه است
  season?: string;       // kit
  leagueFa?: string;     // kit / logo
  hardZoom?: boolean;    // logo · معمولاً HARD
  hintFa?: string;       // silhouette
  showHint?: boolean;    // silhouette
  cityFa?: string;       // stadium
  eraFa?: string;        // stadium
  showCity?: boolean;    // stadium
}
```

#### Kit · `kind: "kit"` · `mode=kit`

```json
{
  "key": "kit-liverpool-home",
  "template": "VISUAL_ASSET",
  "categories": ["premier-league", "ucl"],
  "difficulty": "EASY",
  "locale": "fa",
  "isPublished": false,
  "prompt": "این پیراهن مال کدام باشگاه است؟",
  "options": ["لیورپول", "منچستریونایتد", "آرسنال", "چلسی"],
  "correct": "A",
  "payload": {
    "kind": "kit",
    "season": "۲۰۲۳/۲۴",
    "leagueFa": "پریمیرلیگ",
    "svg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 140'><!-- ... --></svg>"
  }
}
```

#### Logo · `kind: "logo"` · `mode=logo`

```json
{
  "key": "logo-barcelona",
  "template": "VISUAL_ASSET",
  "categories": ["la-liga", "ucl"],
  "difficulty": "MEDIUM",
  "locale": "fa",
  "isPublished": false,
  "prompt": "این نشان مینیمال مال کدام باشگاه است؟",
  "options": ["بارسلونا", "اسپانیول", "اتلتیکو", "سویا"],
  "correct": "A",
  "payload": {
    "kind": "logo",
    "leagueFa": "لالیگا",
    "hardZoom": false,
    "svg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'><!-- ... --></svg>"
  }
}
```

HARD: `hardZoom: true`.

#### Silhouette · `kind: "silhouette"` · `mode=silhouette`

```json
{
  "key": "sil-messi",
  "template": "VISUAL_ASSET",
  "categories": ["legends", "world-cup"],
  "difficulty": "EASY",
  "locale": "fa",
  "isPublished": false,
  "prompt": "این سایه کیست؟",
  "options": ["مسی", "مارادونا", "آگوئرو", "دی‌ماریا"],
  "correct": "A",
  "payload": {
    "kind": "silhouette",
    "hintFa": "آرژانتین · مهاجم",
    "showHint": true,
    "svg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 160'><!-- ... --></svg>"
  }
}
```

HARD: معمولاً `showHint: false`.

#### Stadium · `kind: "stadium"` · `mode=stadium`

```json
{
  "key": "std-bernabeu",
  "template": "VISUAL_ASSET",
  "categories": ["la-liga", "ucl"],
  "difficulty": "EASY",
  "locale": "fa",
  "isPublished": false,
  "prompt": "این استادیوم کدام است؟",
  "options": ["برنابئو", "نوکمپ", "متروپولیتانو", "مه‌ستایا"],
  "correct": "A",
  "payload": {
    "kind": "stadium",
    "cityFa": "مادرید",
    "eraFa": "۱۹۴۷",
    "showCity": true,
    "svg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 110'><!-- ... --></svg>"
  }
}
```

HARD: معمولاً `showCity: false`.

قواعد Visual:

- `svg` باید با `<svg` شروع شود و `</svg>` داشته باشد.
- بدون `<script>` و event handler.
- اگر فعلاً SVG ندارید: `"needsSvg": true` و بدون `svg` (بعداً دارایی وصل می‌شود).

---

## ۶. نمونه پاکت کامل آماده ایمپورت

```json
{
  "version": 2,
  "mode": "upsert",
  "dryRun": true,
  "questions": [
    {
      "key": "sample-classic-iran-derby",
      "template": "CLASSIC_MCQ",
      "categories": ["iran", "derbies"],
      "difficulty": "EASY",
      "locale": "fa",
      "isPublished": false,
      "prompt": "دربی بزرگ تهران بین کدام دو باشگاه است؟",
      "options": ["سپاهان و ذوب‌آهن", "پرسپولیس و استقلال", "تراکتور و ملوان", "فولاد و صنعت نفت"],
      "correct": "B",
      "payload": null
    },
    {
      "key": "sample-hl-ballon-messi-ronaldo",
      "template": "HIGHER_LOWER",
      "categories": ["awards", "legends"],
      "difficulty": "EASY",
      "locale": "fa",
      "isPublished": false,
      "prompt": "تعداد توپ طلا — چالش نسبت به لنگر؟",
      "options": ["بیشتر", "کمتر", "—", "—"],
      "correct": "B",
      "payload": {
        "statLabelFa": "توپ طلا",
        "anchor": { "name": "لیونل مسی", "value": 8 },
        "challenge": { "name": "کریستیانو رونالدو", "value": 5 }
      }
    }
  ]
}
```

---

## ۷. گردش کار پیشنهادی تیم محتوا

1. شیت داخلی را پر کنید (متن، گزینه‌ها، دسته، سختی، منبع).
2. به JSON مطابق این سند تبدیل کنید (یا از قالب فایل‌های `web/prisma/seed/*.json` کپی بگیرید).
3. فایل را به بچ‌های ≤۵۰۰ سؤال بشکنید.
4. `dryRun: true` بزنید و خطاها را رفع کنید.
5. ورود واقعی (`dryRun` برداشته شود).
6. در ادمین سؤال‌ها را review و `isPublished: true` کنید.
7. در Solo / Arena هر مود را smoke تست کنید.

### کنترل کیفیت کوتاه

- املای فارسی یکدست
- گزینه‌های گمراه‌کننده واقعی (نه بی‌ربط)
- بدون اسپویلر در `prompt` برای Higher (عدد چالش در متن نیاید)
- Visual: SVG مینیمال و قابل تشخیص
- Missing XI: ترکیب تأییدشده تاریخی

---

## ۸. ارجاع فنی در ریپو

| منبع | مسیر |
|------|------|
| ایمپورتر | `web/src/lib/content-import.ts` |
| Auth تیم محتوا | `web/src/lib/content-api-auth.ts` |
| API تیم محتوا | `web/src/app/api/content/v1/*` |
| API ایمپورت ادمین | `web/src/app/api/admin/content/import/route.ts` |
| تایپ payload مودها | `web/src/lib/modes.ts` |
| سمپل seed | `web/prisma/seed/*.json` |
| ماتریس کف دسته | `web/prisma/seed/content-matrix.json` |
| نقشه مودها | `docs/Modes-Roadmap.md` |

اگر اسکیما عوض شد، اول `GET /api/admin/content/import` و این سند را هم‌تراز کنید.
