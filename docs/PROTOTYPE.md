# پروتوتایپ UI — فاز 00

هدف: قبل از توسعه منطق بازی، شکل محصول و مرز Ship / بعداً دیده شود.

جهت بصری از پروتوتایپ Gemini (`football_quiz.html`) گرفته شده؛ اسکوپ روی Ship MVP مانده است.

## فلوی کلیک

1. Login OTP (`123456`)
2. Home → Matchday card + نوبت‌ها + Daily
3. Play → سولو/دوئل؛ فقط Classic قابل بازی؛ بقیه قفل «بعداً»
4. Arena → Rules sheet → تایمر ۱۵ث → ۵ سؤال Classic با فیدبک سولو / قفل محرمانه دوئل
5. Result → پاداش + (Friendly → Waiting)
6. Missions / Rankings / Profile
7. Roadmap → Ship vs Vision

## قرارداد بصری

- شل ۳۹۰px، floodlight، دکمه‌های ۳D emerald/gold/blue/dark
- کارت‌های metallic، hex badge گزینه‌ها، dock وسط برای Play
- رنگ‌های GDD: `#111B28` / `#69DDA0` / XP·Coin·Fan·Money

## محدودیت عمدی

- فقط Classic در آرنا؛ مودهای Speed/… فقط نمایش قفل
- داده mock (به‌جز `/api/health` → Postgres)
- بدون matchmaking واقعی / ادمین UI
