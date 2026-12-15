-- P2: lifetime starter onboarding missions

INSERT INTO "MissionDefinition" (
  "id", "code", "titleFa", "period", "metric", "metricValue",
  "target", "xpReward", "coinReward", "moneyReward", "isActive"
)
VALUES
  (
    'mission_starter_first_match',
    'starter_first_match',
    'اولین بازی رسمی را کامل کن',
    'starter',
    'classic_match',
    0,
    1,
    40,
    10,
    80,
    true
  ),
  (
    'mission_starter_correct_5',
    'starter_correct_5',
    '۵ پاسخ صحیح بده',
    'starter',
    'correct_answers',
    0,
    5,
    35,
    8,
    60,
    true
  ),
  (
    'mission_starter_favorite',
    'starter_favorite',
    'تیم محبوبت را انتخاب کن',
    'starter',
    'favorite_club',
    0,
    1,
    25,
    5,
    40,
    true
  ),
  (
    'mission_starter_mystery',
    'starter_mystery',
    'یک «من کی‌ام؟» بازی کن',
    'starter',
    'mystery_match',
    0,
    1,
    45,
    12,
    90,
    true
  ),
  (
    'mission_starter_duel',
    'starter_duel',
    'اولین دوئل را تمام کن',
    'starter',
    'duel_match',
    0,
    1,
    60,
    15,
    120,
    true
  ),
  (
    'mission_starter_return_d2',
    'starter_return_d2',
    'روز بعد برگرد و وارد شو',
    'starter',
    'return_day',
    0,
    1,
    50,
    12,
    100,
    true
  )
ON CONFLICT ("code") DO UPDATE SET
  "titleFa" = EXCLUDED."titleFa",
  "period" = EXCLUDED."period",
  "metric" = EXCLUDED."metric",
  "metricValue" = EXCLUDED."metricValue",
  "target" = EXCLUDED."target",
  "xpReward" = EXCLUDED."xpReward",
  "coinReward" = EXCLUDED."coinReward",
  "moneyReward" = EXCLUDED."moneyReward",
  "isActive" = EXCLUDED."isActive";
