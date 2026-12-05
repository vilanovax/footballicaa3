# پروتوتایپ UI — فاز 00 (فاینال بصری)

**وضعیت:** ۵ دسامبر ۲۰۲۶ — اسکین‌های Ship با اصل **یک قلاب روی فولد** قفل بصری شدند.  
**هدف:** قبل از منطق سرور، شکل محصول و مرز Ship / بعداً دیده و قابل کلیک باشد.

جهت بصری از پروتوتایپ Gemini گرفته شده؛ اسکوپ روی Ship MVP مانده است.

---

## اصل طراحی (Ship UI)

1. **یک قلاب فولد** — فقط یک CTA سبز/اصلی در اولین ویوپورت  
2. **نوبت تو اول** — اگر دوئل باز داری، آن هیرو است (نه داشبورد مودها)  
3. **مسیرهای فرعی ساکت** — سولو/دوستانه/انتظار/قفل Vision پشت disclosure یا نوار کم‌صدا  
4. **بدون اسپویلر آرنا** — صفحه سوت شروع سؤال/گزینه واقعی نشان نمی‌دهد  
5. **LIVE خلوت** — تایمر + سؤال + گزینه‌های لمسی؛ بدون چیپ «انتخاب» و برچسب اضافه

---

## شل و ناوبری

| تب | مسیر Ship |
|----|-----------|
| خانه | `/prototype/home2` |
| مأموریت | `/prototype/missions2` |
| ▶ بازی جدید | `/prototype/play` |
| رتبه | `/prototype/rankings2` |
| پروفایل | `/prototype/profile` |

آرشیو A/B (فقط مرجع): `/prototype/home`, `/missions`, `/rankings`  
ریدایرکت: `/prototype/play2` → play · `/prototype/profile2` → profile

---

## فلوی کلیک

1. **Login** OTP (`123456`)  
2. **خانه** — اگر نوبت داری: کارت VS فوری؛ وگرنه سولو/لابی ساکت  
3. **بازی** — نوبت فوری یا رنکد صعود؛ «بازی جدید و وضعیت» جمع‌شونده  
4. **آرنا** — سوت شروع (بریفینگ) → زنده ۱۰ سؤال · ۱۵ث  
5. **نتیجه** — پاداش؛ Money → لینک گاوصندوق پروفایل  
6. **مأموریت** — Claim آماده بلند؛ وگرنه نزدیک‌ترین quest  
7. **رتبه** — سکو اول + chase تا رقیب + یک CTA صعود  
8. **پروفایل** — کارت بازیکن → گاوصندوق → کارنامه ساکت  
9. **نقشه راه** — Ship vs Vision  

---

## قرارداد بصری

- شل موبایل RTL، floodlight/grid، دکمه‌های ۳D emerald/gold/blue/dark  
- کارت‌های metallic، hex badge گزینه‌ها، dock وسط Play  
- رنگ‌های GDD: `#111B28` / `#69DDA0` / XP · Coin · Fan · Money  

---

## فاز 01 (شروع شده)

- DB آنلاین `footballica3` + migrate + seed JSON (`categories` / `questions`)  
- Auth: request/verify OTP · me · logout (کوکی سشن)  
- Content: Category↔Question چندبه‌چند + `ContentScope` (`IRAN_ONLY` | `GLOBAL`)  
- Content API: categories · deck · grade (deck/grade نیاز به session)  
- Solo API: start + answer اتمیک با فیلتر market/locale  
- آرنا: Solo از `/api/solo/*`؛ Friendly/Ranked از duel API؛ Daily هنوز deck/grade  
- OTP: `GameConfig.otpDevCode`؛ hint فقط با `ALLOW_OTP_HINT` (نه در health)  
- Duel: create · answer · accept · join · fill-bot · cancel · mine · `[id]` + play/waiting/arena  
- Friendly auto-bot بعد از `friendlyBotAfterSeconds` · Ranked Elo (K=32) روی `ratingClassic`  
- Leaderboard: `/api/leaderboard` · rankings2 زنده  
- Missions: `/api/missions` + claim · bump از Solo/Duel · missions2 زنده · `soloBestScore`  
- Admin UI: `/admin` · سؤال/دسته/کاربر/میشن/تنظیمات (نیاز `ADMIN_PHONES`)  

## محدودیت عمدی

- فقط Classic در آرنا؛ مودهای timed فقط قفل «بعداً»  
- خانه هنوز بخشی mock  
- بدون SMS / گزارش سؤال بازیکن / season reset  

---

## چک‌لیست فاز 00 (بستهٔ بصری)

- [x] فریم موبایل RTL تم فوتبال حرفه‌ای  
- [x] فلو OTP → خانه → بازی → آرنا → نتیجه  
- [x] تب‌های پنج‌گانه + Play مرکزی  
- [x] خانه / بازی / مأموریت / رتبه / پروفایل با اصل یک‌قلاب  
- [x] آرنا: سوت شروع بدون اسپویلر + LIVE خلوت  
- [x] گاوصندوق نمایشی روی پروفایل  
- [x] نقشه راه Ship vs Vision  
- [ ] پاکسازی مسیرهای آرشیو یا ریدایرکت خانه/مأموریت/رتبه به *2 (اختیاری)  
- [ ] Prisma/Docker سلامت در CI (جدا از UI)  
