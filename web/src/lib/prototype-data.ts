/** پنج سطح گاوصندوق — ظرفیت ذخیره Money با ارتقا بیشتر می‌شود */
export const VAULT_TIERS = [
  {
    level: 1,
    id: "iron",
    nameEn: "Iron Safe",
    nameFa: "آهنین",
    capacity: 2_000,
    upgradeCost: 0,
    accent: "#8FA3B8",
  },
  {
    level: 2,
    id: "steel",
    nameEn: "Steel Safe",
    nameFa: "فولادی",
    capacity: 5_000,
    upgradeCost: 5_000,
    accent: "#69DDA0",
  },
  {
    level: 3,
    id: "titanium",
    nameEn: "Titanium Safe",
    nameFa: "تیتانیوم",
    capacity: 15_000,
    upgradeCost: 15_000,
    accent: "#91B7ED",
  },
  {
    level: 4,
    id: "platinum",
    nameEn: "Platinum Vault",
    nameFa: "پلاتینیوم",
    capacity: 40_000,
    upgradeCost: 40_000,
    accent: "#C4ADF2",
  },
  {
    level: 5,
    id: "legendary",
    nameEn: "Legendary Vault",
    nameFa: "افسانه‌ای",
    capacity: 100_000,
    upgradeCost: 100_000,
    accent: "#E8C45F",
  },
] as const;

export type VaultTier = (typeof VAULT_TIERS)[number];

export function getVaultTier(level: number): VaultTier {
  return VAULT_TIERS.find((t) => t.level === level) ?? VAULT_TIERS[0];
}

export const demoPlayer = {
  displayName: "امیررامتین",
  username: "@ramtin_fc",
  phone: "0912•••••••",
  level: 12,
  xp: 2350,
  xpNext: 2700,
  coin: 145,
  fan: 1240,
  /** پول نقد قابل خرج / قابل واریز به گاوصندوق */
  money: 6450,
  /** پول قفل‌شده داخل گاوصندوق */
  vaultStored: 3200,
  vaultLevel: 2,
  fanTier: "Fan Favorite",
  rating: 1480,
  league: "Gold II",
  title: "استراتژیست خط میانی",
  activeDuels: 2,
  maxDuels: 3,
  wins: 18,
  losses: 11,
  streakBest: 9,
  classicRecord: 700,
  medals: ["🏅 رکورددار کلاسیک", "⚡ سرعتی‌ترین پاسخ", "🔥 زنجیره ۹تایی"],
};

export const QUESTIONS = [
  {
    q: "کدام بازیکن بیشترین تعداد گل را در تاریخ مرحله حذفی لیگ قهرمانان اروپا به ثمر رسانده است؟",
    options: ["لیونل مسی", "کریستیانو رونالدو", "کریم بنزما", "روبرت لواندوفسکی"],
    correct: 1,
    category: "لیگ قهرمانان اروپا",
  },
  {
    q: "تیم ملی ایران اولین برد تاریخ خود در جام جهانی فوتبال را برابر کدام تیم به دست آورد؟",
    options: ["اسکاتلند", "مراکش", "ایالات متحده آمریکا", "ولز"],
    correct: 2,
    category: "فوتبال ایران",
  },
  {
    q: "کدام کشور میزبان و قهرمان نخستین دوره جام جهانی فوتبال در سال ۱۹۳۰ بود؟",
    options: ["برزیل", "ایتالیا", "آرژانتین", "اروگوئه"],
    correct: 3,
    category: "جام جهانی",
  },
  {
    q: "لقب «جنتلمن فوتبال» و اسطوره خط دفاعی باشگاه آث میلان کیست؟",
    options: ["پائولو مالدینی", "فابیو کاناوارو", "آلساندرو نستا", "فرانکو بارزی"],
    correct: 0,
    category: "اسطوره‌ها",
  },
  {
    q: "کدام باشگاه انگلیسی در فصل ۲۰۰۳-۲۰۰۴ بدون شکست قهرمان لیگ برتر شد؟",
    options: ["منچستریونایتد", "چلسی", "آرسنال", "لیورپول"],
    correct: 2,
    category: "لیگ‌های اروپایی",
  },
  {
    q: "سریع‌ترین گل تاریخ جام جهانی (ثانیه ۱۱) توسط کدام بازیکن زده شد؟",
    options: ["هاکان شوکور", "کلینت دمپسی", "رونالدو نازاریو", "کیلیان امباپه"],
    correct: 0,
    category: "جام جهانی",
  },
  {
    q: "کدام بازیکن ایرانی با بایرن مونیخ در لیگ قهرمانان گل زده است؟",
    options: ["مهدی مهدوی‌کیا", "علی دایی", "علی کریمی", "وحید هاشمیان"],
    correct: 2,
    category: "فوتبال ایران",
  },
  {
    q: "کدام سرمربی بیشترین قهرمانی لیگ قهرمانان اروپا را دارد؟",
    options: ["پپ گواردیولا", "زین‌الدین زیدان", "کارلو آنچلوتی", "الکس فرگوسن"],
    correct: 2,
    category: "مربیان",
  },
  {
    q: "برنده اولین توپ طلای تاریخ فوتبال در سال ۱۹۵۶ کیست؟",
    options: ["آلفردو دی‌استفانو", "استنلی متیوز", "فرانس پوشکاش", "پله"],
    correct: 1,
    category: "جوایز",
  },
  {
    q: "ایران در جام ملت‌های آسیا ۱۹۷۶ با شکست کدام تیم قهرمان شد؟",
    options: ["کویت", "کره جنوبی", "عراق", "ژاپن"],
    correct: 0,
    category: "فوتبال آسیا",
  },
];

export const homeTurns = [
  {
    id: "d1",
    mode: "Classic",
    type: "Ranked",
    opponent: "حریف ناشناس",
    timeLeft: "۱۸ ساعت مانده",
    hoursLeft: 18,
    status: "yourTurn" as const,
    /** وضعیت مچ برای کارت هوم — انگیزه روایی کنار تایمر */
    matchStatus: "نوبت شما · سؤال ۶ از ۱۰",
    stakeNote: "تأثیر روی Elo",
  },
  {
    id: "d2",
    mode: "Classic",
    type: "Friendly",
    opponent: "علیرضا",
    timeLeft: "۴ ساعت مانده",
    hoursLeft: 4,
    status: "yourTurn" as const,
    matchStatus: "نوبت شما · سؤال ۳ از ۱۰",
    stakeNote: "بدون Elo",
  },
  {
    id: "d3",
    mode: "Classic",
    type: "Ranked",
    opponent: "حریف ناشناس",
    timeLeft: "۲۱ ساعت مانده",
    hoursLeft: 21,
    status: "waiting" as const,
    matchStatus: "در انتظار حریف · سؤال ۱–۵ زده شد",
    stakeNote: "تأثیر روی Elo",
  },
];

export type MissionItem = {
  id: string;
  title: string;
  hint: string;
  progress: number;
  target: number;
  xp: number;
  coin: number;
  money: number;
  done?: boolean;
  claimed?: boolean;
};

export const dailyMissions: MissionItem[] = [
  {
    id: "m1",
    title: "۳ بازی کلاسیک انجام بده",
    hint: "سولو یا دوئل کلاسیک",
    progress: 2,
    target: 3,
    xp: 50,
    coin: 15,
    money: 125,
  },
  {
    id: "m2",
    title: "یک دوئل رتبه‌ای تکمیل کن",
    hint: "نتیجه معتبر رنکد",
    progress: 0,
    target: 1,
    xp: 100,
    coin: 30,
    money: 250,
  },
  {
    id: "m3",
    title: "به ۱۰ سؤال صحیح پاسخ بده",
    hint: "در هر مود رسمی",
    progress: 10,
    target: 10,
    xp: 25,
    coin: 6,
    money: 50,
    done: true,
    claimed: false,
  },
];

export const weeklyMissions: MissionItem[] = [
  {
    id: "w1",
    title: "۵ برد در دوئل Ranked",
    hint: "بردهای معتبر این هفته",
    progress: 3,
    target: 5,
    xp: 300,
    coin: 90,
    money: 750,
  },
  {
    id: "w2",
    title: "رکورد بالای ۶۰۰ در Classic",
    hint: "سولو رسمی",
    progress: 1,
    target: 1,
    xp: 150,
    coin: 60,
    money: 500,
    done: true,
    claimed: true,
  },
  {
    id: "w3",
    title: "۳ چالش روزانه را کامل کن",
    hint: "حداقل ۳ روز این هفته",
    progress: 1,
    target: 3,
    xp: 200,
    coin: 60,
    money: 500,
  },
];

export const leaderboard = [
  { rank: 1, name: "شهاب", rating: 1620, xp: 18400, league: "Platinum III", delta: "+28" },
  { rank: 2, name: "نیکا", rating: 1550, xp: 16220, league: "Gold I", delta: "+12" },
  { rank: 3, name: "امیررامتین", rating: 1480, xp: 2350, league: "Gold II", delta: "+16", me: true },
  { rank: 4, name: "کیان", rating: 1410, xp: 2310, league: "Gold III", delta: "-8" },
  { rank: 5, name: "آوا", rating: 1360, xp: 2105, league: "Silver I", delta: "+4" },
  { rank: 6, name: "مهرداد", rating: 1320, xp: 1980, league: "Silver I", delta: "0" },
  { rank: 7, name: "کسری", rating: 1285, xp: 1760, league: "Silver II", delta: "-14" },
];

export const shipModes = [
  {
    id: "classic-solo",
    title: "سولو کلاسیک",
    subtitle: "۱۰ سؤال · ۱۵ ثانیه · رکورد رسمی",
    href: "/prototype/solo",
    ship: true,
    accent: "#69DDA0",
  },
  {
    id: "classic-friendly",
    title: "دوئل دوستانه",
    subtitle: "نوبتی · بات نامحسوس در صورت نبود حریف",
    href: "/prototype/arena?mode=friendly",
    ship: true,
    accent: "#91B7ED",
  },
  {
    id: "classic-ranked",
    title: "رنکد کلاسیک",
    subtitle: "Elo · بدون بات · تأثیر روی Rating",
    href: "/prototype/arena?mode=ranked",
    ship: true,
    accent: "#EBA65A",
  },
  {
    id: "career-path",
    title: "مسیر باشگاهی",
    subtitle: "ترتیب باشگاه · حدس بازیکن",
    href: "/prototype/arena?mode=career",
    ship: true,
    accent: "#C4ADF2",
  },
  {
    id: "higher-lower",
    title: "بیشتر یا کمتر",
    subtitle: "دو کارت آمار",
    href: "/prototype/arena?mode=higher",
    ship: true,
    accent: "#E8C45F",
  },
  {
    id: "missing-xi",
    title: "ترکیب ناقص",
    subtitle: "۱۰ نفر پر · یک جای خالی",
    href: "/prototype/arena?mode=missing",
    ship: true,
    accent: "#69DDA0",
  },
  {
    id: "kit-quiz",
    title: "کیت کوئیز",
    subtitle: "پیراهن مینیمال SVG",
    href: "/prototype/arena?mode=kit",
    ship: true,
    accent: "#E8C45F",
  },
  {
    id: "logo-quiz",
    title: "لوگو کوئیز",
    subtitle: "نشان مینیمال · زوم سخت",
    href: "/prototype/arena?mode=logo",
    ship: true,
    accent: "#91B7ED",
  },
  {
    id: "silhouette",
    title: "سایه بازیکن",
    subtitle: "Who's That? · سخت بدون راهنما",
    href: "/prototype/arena?mode=silhouette",
    ship: true,
    accent: "#E8C45F",
  },
  {
    id: "stadium",
    title: "استادیوم",
    subtitle: "نمای هوایی مینیمال",
    href: "/prototype/arena?mode=stadium",
    ship: true,
    accent: "#69DDA0",
  },
  {
    id: "speed",
    title: "سرعت",
    subtitle: "۶۰ ثانیه رگباری",
    href: "/prototype/arena?mode=speed",
    ship: true,
    accent: "#ED8B91",
  },
  {
    id: "survival",
    title: "بقا",
    subtitle: "۳ جان · تا جایی که بمانی",
    href: "/prototype/arena?mode=survival",
    ship: true,
    accent: "#E8C45F",
  },
  {
    id: "streak",
    title: "استریک",
    subtitle: "یک اشتباه = پایان",
    href: "/prototype/arena?mode=streak",
    ship: true,
    accent: "#ED8B91",
  },
  {
    id: "marathon",
    title: "ماراتن",
    subtitle: "تا ۹۰ سؤال استقامتی",
    href: "/prototype/arena?mode=marathon",
    ship: true,
    accent: "#91B7ED",
  },
  {
    id: "penalty",
    title: "پنالتی",
    subtitle: "۵ ضربه · ۸ ثانیه",
    href: "/prototype/arena?mode=penalty",
    ship: true,
    accent: "#E8C45F",
  },
];

export const laterModes = [
  { id: "practice", title: "Practice", subtitle: "تمرین بدون جایزه" },
];

export const roadmapItems = [
  {
    phase: "Ship + موج ۰۷–۱۰",
    status: "now" as const,
    items: [
      "ورود OTP",
      "Classic Solo / Friendly / Ranked",
      "Content + Visual Pack",
      "Daily + میشن + لیدربورد",
      "Vision timed: Speed / Survival / Streak / Marathon / Penalty",
    ],
  },
  {
    phase: "بعداً — مودها",
    status: "later" as const,
    items: ["Practice"],
  },
  {
    phase: "بعداً — اجتماعی و اقتصاد",
    status: "later" as const,
    items: [
      "Clan",
      "دوستان کامل",
      "Vault سروری (واریز/برداشت پایدار)",
      "فروشگاه بزرگ",
      "Player Card",
    ],
  },
];
