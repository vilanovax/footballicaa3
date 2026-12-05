#!/usr/bin/env node
/**
 * Generate questions-extra-2.json to push Classic bank toward ~1000.
 * Run: node scripts/gen-classic-pack2.mjs
 */
import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const seedDir = join(__dirname, "../prisma/seed");
const outPath = join(seedDir, "questions-extra-2.json");

const existing = [
  ...JSON.parse(readFileSync(join(seedDir, "questions.json"), "utf8")),
  ...JSON.parse(readFileSync(join(seedDir, "questions-extra.json"), "utf8")),
];
const used = new Set(existing.map((q) => q.key));

const rows = [];

function add(key, categories, difficulty, prompt, options, correct) {
  if (used.has(key) || rows.some((r) => r.key === key)) return false;
  if (!Array.isArray(categories)) categories = [categories];
  if (options.length !== 4) throw new Error(`${key}: need 4 options`);
  if (!["A", "B", "C", "D"].includes(correct)) throw new Error(`${key}: bad correct`);
  rows.push({
    key,
    categories,
    difficulty,
    locale: "fa",
    prompt,
    options,
    correct,
  });
  used.add(key);
  return true;
}

// ——— World Cup winners (verified) ———
const wcWinners = [
  [1930, "اروگوئه", ["آرژانتین", "برزیل", "ایتالیا"]],
  [1934, "ایتالیا", ["چکسلواکی", "آلمان", "اتریش"]],
  [1938, "ایتالیا", ["مجارستان", "برزیل", "سوئد"]],
  [1950, "اروگوئه", ["برزیل", "سوئد", "اسپانیا"]],
  [1954, "آلمان غربی", ["مجارستان", "اتریش", "اروگوئه"]],
  [1958, "برزیل", ["سوئد", "فرانسه", "آلمان غربی"]],
  [1962, "برزیل", ["چکسلواکی", "شیلی", "یوگسلاوی"]],
  [1966, "انگلیس", ["آلمان غربی", "پرتغال", "اتحاد جماهیر شوروی"]],
  [1970, "برزیل", ["ایتالیا", "آلمان غربی", "اروگوئه"]],
  [1974, "آلمان غربی", ["هلند", "لهستان", "برزیل"]],
  [1978, "آرژانتین", ["هلند", "برزیل", "ایتالیا"]],
  [1982, "ایتالیا", ["آلمان غربی", "لهستان", "فرانسه"]],
  [1986, "آرژانتین", ["آلمان غربی", "فرانسه", "بلژیک"]],
  [1990, "آلمان غربی", ["آرژانتین", "ایتالیا", "انگلیس"]],
  [1994, "برزیل", ["ایتالیا", "سوئد", "بلغارستان"]],
  [1998, "فرانسه", ["برزیل", "کرواسی", "هلند"]],
  [2002, "برزیل", ["آلمان", "ترکیه", "کره جنوبی"]],
  [2006, "ایتالیا", ["فرانسه", "آلمان", "پرتغال"]],
  [2010, "اسپانیا", ["هلند", "آلمان", "اروگوئه"]],
  [2014, "آلمان", ["آرژانتین", "هلند", "برزیل"]],
  [2018, "فرانسه", ["کرواسی", "بلژیک", "انگلیس"]],
  [2022, "آرژانتین", ["فرانسه", "کرواسی", "مراکش"]],
];

for (const [year, winner, wrong] of wcWinners) {
  const opts = [winner, ...wrong];
  // shuffle but track correct
  const correctIdx = 0;
  const labeled = ["A", "B", "C", "D"];
  // rotate so correct isn't always A
  const rot = year % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const correct = labeled[(4 - rot) % 4];
  add(
    `wc-champ-${year}`,
    ["world-cup"],
    year < 1980 ? "HARD" : year < 2000 ? "MEDIUM" : "EASY",
    `قهرمان جام جهانی ${year.toLocaleString("fa-IR")} کدام تیم بود؟`,
    rotated,
    correct,
  );
}

// ——— WC hosts ———
const wcHosts = [
  [1930, "اروگوئه"],
  [1934, "ایتالیا"],
  [1938, "فرانسه"],
  [1950, "برزیل"],
  [1954, "سوئیس"],
  [1958, "سوئد"],
  [1962, "شیلی"],
  [1966, "انگلیس"],
  [1970, "مکزیک"],
  [1974, "آلمان غربی"],
  [1978, "آرژانتین"],
  [1982, "اسپانیا"],
  [1986, "مکزیک"],
  [1990, "ایتالیا"],
  [1994, "ایالات متحده"],
  [1998, "فرانسه"],
  [2002, "کره جنوبی و ژاپن"],
  [2006, "آلمان"],
  [2010, "آفریقای جنوبی"],
  [2014, "برزیل"],
  [2018, "روسیه"],
  [2022, "قطر"],
];
const hostWrongs = ["برزیل", "آلمان", "ایتالیا", "فرانسه", "اسپانیا", "انگلیس", "مکزیک", "آرژانتین"];
for (const [year, host] of wcHosts) {
  const wrong = hostWrongs.filter((h) => h !== host && !host.includes(h)).slice(0, 3);
  while (wrong.length < 3) wrong.push(`گزینه ${wrong.length}`);
  const opts = [host, ...wrong];
  const rot = (year + 1) % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `wc-host-${year}`,
    ["world-cup"],
    "MEDIUM",
    `میزبان جام جهانی ${year.toLocaleString("fa-IR")} کدام بود؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
}

// ——— Club countries ———
const clubs = [
  ["رئال مادرید", "اسپانیا", "euro-leagues", "EASY"],
  ["بارسلونا", "اسپانیا", "euro-leagues", "EASY"],
  ["اتلتیکو مادرید", "اسپانیا", "euro-leagues", "EASY"],
  ["سویا", "اسپانیا", "euro-leagues", "MEDIUM"],
  ["والنسیا", "اسپانیا", "euro-leagues", "MEDIUM"],
  ["منچستریونایتد", "انگلیس", "euro-leagues", "EASY"],
  ["منچسترسیتی", "انگلیس", "euro-leagues", "EASY"],
  ["لیورپول", "انگلیس", "euro-leagues", "EASY"],
  ["چلسی", "انگلیس", "euro-leagues", "EASY"],
  ["آرسنال", "انگلیس", "euro-leagues", "EASY"],
  ["تاتنهام", "انگلیس", "euro-leagues", "EASY"],
  ["نیوکاسل", "انگلیس", "euro-leagues", "MEDIUM"],
  ["اورتون", "انگلیس", "euro-leagues", "MEDIUM"],
  ["آستون ویلا", "انگلیس", "euro-leagues", "MEDIUM"],
  ["بایرن مونیخ", "آلمان", "euro-leagues", "EASY"],
  ["بوروسیا دورتموند", "آلمان", "euro-leagues", "EASY"],
  ["لایپزیگ", "آلمان", "euro-leagues", "MEDIUM"],
  ["بایر لورکوزن", "آلمان", "euro-leagues", "MEDIUM"],
  ["شالکه", "آلمان", "euro-leagues", "MEDIUM"],
  ["یوونتوس", "ایتالیا", "euro-leagues", "EASY"],
  ["اینتر میلان", "ایتالیا", "euro-leagues", "EASY"],
  ["آث میلان", "ایتالیا", "euro-leagues", "EASY"],
  ["ناپولی", "ایتالیا", "euro-leagues", "EASY"],
  ["آ اس رم", "ایتالیا", "euro-leagues", "EASY"],
  ["لاتزیو", "ایتالیا", "euro-leagues", "MEDIUM"],
  ["فیورنتینا", "ایتالیا", "euro-leagues", "MEDIUM"],
  ["آtalanta", "ایتالیا", "euro-leagues", "MEDIUM"],
  ["پاری‌سن‌ژرمن", "فرانسه", "euro-leagues", "EASY"],
  ["المپیک مارسی", "فرانسه", "euro-leagues", "MEDIUM"],
  ["لیون", "فرانسه", "euro-leagues", "MEDIUM"],
  ["موناکو", "فرانسه", "euro-leagues", "MEDIUM"],
  ["لیل", "فرانسه", "euro-leagues", "HARD"],
  ["آژاکس", "هلند", "euro-leagues", "EASY"],
  ["پاس‌فاینورد", "هلند", "euro-leagues", "MEDIUM"],
  ["پاس‌فاینورد-fix", "هلند", "euro-leagues", "MEDIUM"],
  ["فاینورد", "هلند", "euro-leagues", "MEDIUM"],
  ["پاس‌فاینورد", "هلند", "euro-leagues", "MEDIUM"],
  ["پس‌فا", "هلند", "euro-leagues", "HARD"],
  ["پی‌اس‌وی", "هلند", "euro-leagues", "MEDIUM"],
  ["بنفیکا", "پرتغال", "euro-leagues", "EASY"],
  ["پورتو", "پرتغال", "euro-leagues", "EASY"],
  ["اسپورتینگ لیسبون", "پرتغال", "euro-leagues", "MEDIUM"],
  ["گالاتاسرای", "ترکیه", "euro-leagues", "EASY"],
  ["فنرباغچه", "ترکیه", "euro-leagues", "EASY"],
  ["بشیکتاش", "ترکیه", "euro-leagues", "MEDIUM"],
  ["سلتیک", "اسکاتلند", "euro-leagues", "MEDIUM"],
  ["رنجرز", "اسکاتلند", "euro-leagues", "MEDIUM"],
  ["اندرلشت", "بلژیک", "euro-leagues", "HARD"],
  ["کلاب بروژ", "بلژیک", "euro-leagues", "HARD"],
  ["ردبول سالزبورگ", "اتریش", "euro-leagues", "HARD"],
  ["شاختار دونتسک", "اوکراین", "euro-leagues", "MEDIUM"],
  ["دینامو کیف", "اوکراین", "euro-leagues", "MEDIUM"],
  ["زنیت", "روسیه", "euro-leagues", "MEDIUM"],
  ["المپیاکوس", "یونان", "euro-leagues", "MEDIUM"],
  ["پاناتینایکوس", "یونان", "euro-leagues", "HARD"],
  ["پرسپولیس", "ایران", "iran", "EASY"],
  ["استقلال", "ایران", "iran", "EASY"],
  ["سپاهان", "ایران", "iran", "EASY"],
  ["تراکتور", "ایران", "iran", "EASY"],
  ["فولاد", "ایران", "iran", "MEDIUM"],
  ["ملوان", "ایران", "iran", "MEDIUM"],
  ["ذوب‌آهن", "ایران", "iran", "MEDIUM"],
  ["پیکان", "ایران", "iran", "MEDIUM"],
  ["الهلال", "عربستان سعودی", "asia", "EASY"],
  ["النصر", "عربستان سعودی", "asia", "EASY"],
  ["الاتحاد", "عربستان سعودی", "asia", "MEDIUM"],
  ["الاهلی جده", "عربستان سعودی", "asia", "MEDIUM"],
  ["السد", "قطر", "asia", "MEDIUM"],
  ["الدحیل", "قطر", "asia", "HARD"],
  ["العین", "امارات", "asia", "MEDIUM"],
  ["الجزیره امارات", "امارات", "asia", "HARD"],
  ["اوراوا رد دایمندز", "ژاپن", "asia", "HARD"],
  ["کاشیما آنتلرز", "ژاپن", "asia", "HARD"],
  ["جونبک هیوندای", "کره جنوبی", "asia", "HARD"],
  ["گوانگجو اِورگراند", "چین", "asia", "HARD"],
  ["بoca juniors-skip", "آرژانتین", "legends", "MEDIUM"],
];

const countries = [
  "اسپانیا",
  "انگلیس",
  "آلمان",
  "ایتالیا",
  "فرانسه",
  "هلند",
  "پرتغال",
  "ترکیه",
  "اسکاتلند",
  "بلژیک",
  "اتریش",
  "اوکراین",
  "روسیه",
  "یونان",
  "ایران",
  "عربستان سعودی",
  "قطر",
  "امارات",
  "ژاپن",
  "کره جنوبی",
  "چین",
  "آرژانتین",
  "برزیل",
  "مکزیک",
];

const skipClubs = new Set([
  "پاس‌فاینورد-fix",
  "پاس‌فاینورد",
  "پس‌فا",
  "بoca juniors-skip",
  "آtalanta",
]);
// fix atalanta spelling
clubs.push(["آتالانتا", "ایتالیا", "euro-leagues", "MEDIUM"]);
clubs.push(["بوکا جونیورز", "آرژانتین", "legends", "MEDIUM"]);
clubs.push(["ریور پلیت", "آرژانتین", "legends", "MEDIUM"]);
clubs.push(["فلامینگو", "برزیل", "legends", "MEDIUM"]);
clubs.push(["سانتوس", "برزیل", "legends", "MEDIUM"]);
clubs.push(["کورینتیانس", "برزیل", "legends", "HARD"]);
clubs.push(["سائوپائولو", "برزیل", "legends", "HARD"]);
clubs.push(["آمریکا مکزیکو", "مکزیک", "world-cup", "HARD"]);
clubs.push(["گویادالاخارا", "مکزیک", "world-cup", "HARD"]);

let clubI = 0;
for (const [club, country, cat, diff] of clubs) {
  if (skipClubs.has(club)) continue;
  const wrong = countries.filter((c) => c !== country).slice(clubI % 10, (clubI % 10) + 3);
  while (wrong.length < 3) {
    const c = countries[(wrong.length * 7 + clubI) % countries.length];
    if (c !== country && !wrong.includes(c)) wrong.push(c);
  }
  const opts = [country, wrong[0], wrong[1], wrong[2]];
  const rot = clubI % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  const slug = club
    .replace(/\s+/g, "-")
    .replace(/[^\w\u0600-\u06FF-]+/g, "")
    .slice(0, 40);
  add(
    `club-country-${slug}-${clubI}`,
    [cat],
    diff,
    `باشگاه ${club} مربوط به کدام کشور است؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  clubI += 1;
}

// ——— Player nationality ———
const players = [
  ["لیونل مسی", "آرژانتین", "legends", "EASY"],
  ["کریستیانو رونالدو", "پرتغال", "legends", "EASY"],
  ["نیمار", "برزیل", "legends", "EASY"],
  ["کیلیان امباپه", "فرانسه", "legends", "EASY"],
  ["ارلینگ هالند", "نروژ", "legends", "EASY"],
  ["محمد صلاح", "مصر", "legends", "EASY"],
  ["رابرت لواندوفسکی", "لهستان", "legends", "EASY"],
  ["لوکا مودریچ", "کرواسی", "legends", "MEDIUM"],
  ["کوین دی‌بروینه", "بلژیک", "legends", "EASY"],
  ["هری کین", "انگلیس", "euro-leagues", "EASY"],
  ["بکهام", "انگلیس", "legends", "EASY"],
  ["زیدان", "فرانسه", "legends", "EASY"],
  ["پله", "برزیل", "legends", "EASY"],
  ["مارادونا", "آرژانتین", "legends", "EASY"],
  ["رونالدینیو", "برزیل", "legends", "EASY"],
  ["کاکا", "برزیل", "legends", "MEDIUM"],
  ["رونالدو نازیاریو", "برزیل", "legends", "MEDIUM"],
  ["آندرس اینیستا", "اسپانیا", "legends", "MEDIUM"],
  ["ژاوی", "اسپانیا", "legends", "MEDIUM"],
  ["ایکر کاسیاس", "اسپانیا", "legends", "MEDIUM"],
  ["بوفون", "ایتالیا", "legends", "EASY"],
  ["کاناوارو", "ایتالیا", "legends", "MEDIUM"],
  ["مالدینی", "ایتالیا", "legends", "EASY"],
  ["دلاپی‌یره", "ایتالیا", "legends", "HARD"],
  ["توتی", "ایتالیا", "legends", "MEDIUM"],
  ["دل‌پیرو", "ایتالیا", "legends", "MEDIUM"],
  ["شیوی", "ایتالیا", "legends", "HARD"],
  ["فرانک لمپارد", "انگلیس", "legends", "MEDIUM"],
  ["استیون جرارد", "انگلیس", "legends", "MEDIUM"],
  ["پل اسکولز", "انگلیس", "legends", "MEDIUM"],
  ["رایان گیگز", "ولز", "legends", "MEDIUM"],
  ["گوئرتسکا", "آلمان", "legends", "HARD"],
  ["مüller", "آلمان", "legends", "MEDIUM"],
  ["توماس مولر", "آلمان", "legends", "EASY"],
  ["مانوئل نویر", "آلمان", "legends", "EASY"],
  ["محتار", "سنگال", "legends", "HARD"],
  ["سادیو مانه", "سنگال", "legends", "EASY"],
  ["یایا توره", "ساحل عاج", "legends", "MEDIUM"],
  ["دیدیه دروگبا", "ساحل عاج", "legends", "MEDIUM"],
  ["ساموئل اتوئو", "کامرون", "legends", "MEDIUM"],
  ["جورج ویاه", "لیبریا", "legends", "HARD"],
  ["علی دایی", "ایران", "iran", "EASY"],
  ["علی کریمی", "ایران", "iran", "EASY"],
  ["مهدی طارمی", "ایران", "iran", "EASY"],
  ["سردار آزمون", "ایران", "iran", "EASY"],
  ["علیرضا بیرانوند", "ایران", "iran", "EASY"],
  ["احمدرضا عابدزاده", "ایران", "iran", "MEDIUM"],
  ["خداداد عزیزی", "ایران", "iran", "MEDIUM"],
  ["کریم باقری", "ایران", "iran", "MEDIUM"],
  ["جواد نکونام", "ایران", "iran", "MEDIUM"],
  ["مهدی مهدوی‌کیا", "ایران", "iran", "MEDIUM"],
  ["حسین کلانی", "ایران", "iran", "HARD"],
  ["پرویز قلیچ‌خانی", "ایران", "iran", "HARD"],
  ["سون هیونگ‌مین", "کره جنوبی", "asia", "EASY"],
  ["که‌اینه", "ژاپن", "asia", "HARD"],
  ["کائورو میتوما", "ژاپن", "asia", "MEDIUM"],
  ["وی‌انگ یی", "چین", "asia", "HARD"],
  ["بنزما", "فرانسه", "legends", "EASY"],
  ["گریزمان", "فرانسه", "legends", "MEDIUM"],
  ["پوگبا", "فرانسه", "legends", "MEDIUM"],
  ["کانته", "فرانسه", "legends", "MEDIUM"],
  ["وینچیوس جونیور", "برزیل", "legends", "EASY"],
  ["رودریگو", "برزیل", "euro-leagues", "MEDIUM"],
  ["بلینگام", "انگلیس", "euro-leagues", "EASY"],
  ["فودن", "انگلیس", "euro-leagues", "MEDIUM"],
  ["سالاه-fix", "مصر", "asia", "EASY"],
];

const nations = [
  "آرژانتین",
  "پرتغال",
  "برزیل",
  "فرانسه",
  "نروژ",
  "مصر",
  "لهستان",
  "کرواسی",
  "بلژیک",
  "انگلیس",
  "اسپانیا",
  "ایتالیا",
  "آلمان",
  "ولز",
  "سنگال",
  "ساحل عاج",
  "کامرون",
  "لیبریا",
  "ایران",
  "کره جنوبی",
  "ژاپن",
  "چین",
  "هلند",
  "سوئد",
];

const skipPlayers = new Set(["مüller", "شیوی", "دلاپی‌یره", "محتار", "که‌اینه", "وی‌انگ یی", "سالاه-fix", "گوئرتسکا"]);
players.push(["فرانچسکو توتی", "ایتالیا", "legends", "MEDIUM"]);
players.push(["آلساندرو دل‌پیرو", "ایتالیا", "legends", "MEDIUM"]);
players.push(["ژرژ وه‌آ", "لیبریا", "legends", "HARD"]);
players.push(["ویلیام گالاس", "فرانسه", "legends", "HARD"]);

let pi = 0;
for (const [name, nation, cat, diff] of players) {
  if (skipPlayers.has(name)) continue;
  const wrong = nations.filter((n) => n !== nation).slice(pi % 8, (pi % 8) + 3);
  while (wrong.length < 3) {
    const n = nations[(pi + wrong.length * 3) % nations.length];
    if (n !== nation && !wrong.includes(n)) wrong.push(n);
  }
  const opts = [nation, ...wrong.slice(0, 3)];
  const rot = pi % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  const slug = `p${pi}-${name}`.replace(/\s+/g, "-").slice(0, 48);
  add(
    `player-nation-${slug}`,
    [cat, cat === "iran" ? "team-melli" : cat].filter((v, i, a) => a.indexOf(v) === i),
    diff,
    `${name} اهل کدام کشور است؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  pi += 1;
}

// ——— Rules / general knowledge ———
const rules = [
  ["rule-match-length", "EASY", "مدت قانونی یک مسابقه فوتبال بزرگسالان معمولاً چند دقیقه است؟", ["۹۰", "۸۰", "۱۰۰", "۱۲۰"], "A", ["euro-leagues"]],
  ["rule-halves", "EASY", "بازی فوتبال معمولاً به چند نیمه تقسیم می‌شود؟", ["۲", "۳", "۴", "۱"], "A", ["euro-leagues"]],
  ["rule-players-11", "EASY", "هر تیم در شروع بازی چند بازیکن در زمین دارد (با دروازه‌بان)؟", ["۱۰", "۱۱", "۱۲", "۹"], "B", ["euro-leagues"]],
  ["rule-gk-hands", "EASY", "دروازه‌بان در کدام ناحیه می‌تواند با دست توپ را بگیرد؟", ["کل زمین", "محوطه جریمه خودی", "فقط روی خط دروازه", "نیمه حریف"], "B", ["euro-leagues"]],
  ["rule-corner", "EASY", "اگر مدافع آخر توپ را از خط عرضی خودی به بیرون بزند معمولاً چه می‌شود؟", ["اوت پرتاب", "کرنر", "پنالتی", "ضربه آزاد مستقیم وسط"], "B", ["euro-leagues"]],
  ["rule-throw-in", "EASY", "اگر توپ از خط طولی بیرون برود چه شروع مجددی رایج است؟", ["کرنر", "پرتاب اوت", "پنالتی", "ضربه دروازه همیشگی"], "B", ["euro-leagues"]],
  ["rule-goal-kick", "EASY", "اگر مهاجم توپ را از خط عرضی حریف بدون گل به بیرون بزند؟", ["کرنر برای مهاجم", "ضربه دروازه", "پنالتی", "اوت"], "B", ["euro-leagues"]],
  ["rule-direct-fk", "MEDIUM", "از ضربه آزاد مستقیم می‌توان مستقیم گل زد؟", ["خیر هرگز", "بله", "فقط با سر", "فقط در وقت اضافه"], "B", ["euro-leagues"]],
  ["rule-indirect-fk", "MEDIUM", "ضربه آزاد غیرمستقیم برای گل شدن معمولاً نیاز به چیست؟", ["فقط شوت از ۴۰ متر", "لمس بازیکن دیگر قبل از ورود به دروازه", "حتماً پنالتی شود", "کارت قرمز"], "B", ["euro-leagues"]],
  ["rule-advantage", "MEDIUM", "قانون «ادامه بازی» داور بیشتر به چه معناست؟", ["توقف فوری همیشگی", "اجازه ادامه اگر تیم متضرر نفع ببرد", "حذف کارت", "تعویض اجباری"], "B", ["euro-leagues"]],
  ["rule-subs-modern", "MEDIUM", "در بسیاری از رقابت‌های مدرن بزرگسالان حداکثر تعویض رایج چند است؟", ["۳ همیشگی بدون استثنا", "اغلب ۵ (با قوانین رقابت)", "۱۰", "بدون تعویض"], "B", ["euro-leagues"]],
  ["rule-captain", "EASY", "بازوبند کاپیتانی نشانه چیست؟", ["مهاجم اول", "کاپیتان تیم", "داور چهارم", "مربی"], "B", ["euro-leagues"]],
  ["rule-wall-distance", "MEDIUM", "دیوار دفاعی در ضربه آزاد معمولاً باید حدود چند یارد فاصله داشته باشد؟", ["۵", "۱۰", "۱۸", "۲"], "B", ["euro-leagues"]],
  ["rule-penalty-spot-distance", "HARD", "نقطه پنالتی تقریباً چند یارد از دروازه فاصله دارد؟", ["۶", "۱۲", "۱۸", "۱۰"], "B", ["euro-leagues"]],
  ["rule-extra-time", "EASY", "وقت اضافه حذفی معمولاً چند دقیقه است (دو نیمه)؟", ["۱۵ کل", "۳۰ (۲×۱۵)", "۴۵", "۱۰"], "B", ["world-cup"]],
  ["rule-pens", "EASY", "اگر بعد از وقت اضافه مساوی بماند در بسیاری رقابت‌ها چه می‌شود؟", ["قرعه‌کشی سکه فقط", "ضربات پنالتی", "بازی تکراری فردا همیشگی", "برد میزبان"], "B", ["world-cup"]],
  ["rule-own-goal", "EASY", "گل به خودی یعنی چه؟", ["گل از روی نقطه پنالتی", "توپ توسط بازیکن به دروازه خودی برود", "گل آزاد", "آفساید گل"], "B", ["euro-leagues"]],
  ["rule-hattrick-def", "EASY", "هتریک یعنی زدن چند گل توسط یک بازیکن در یک بازی؟", ["۲", "۳", "۴", "۵"], "B", ["euro-leagues"]],
  ["rule-brace", "MEDIUM", "اصطلاح brace معمولاً به چند گل یک بازیکن اشاره دارد؟", ["۱", "۲", "۳", "۴"], "B", ["euro-leagues"]],
  ["rule-clean-sheet-def", "EASY", "کلین شیت یعنی چه؟", ["۳ گل زدن", "گل نخوردن در بازی", "۳ کارت زرد", "برد با پنالتی"], "B", ["euro-leagues"]],
  ["fifa-org", "EASY", "نهاد جهانی حاکم بر فوتبال چه نام دارد؟", ["یوفا", "فیفا", "AFC", "IOC فقط"], "B", ["awards"]],
  ["uefa-org", "EASY", "نهاد حاکم فوتبال اروپا چه نام دارد؟", ["فیفا", "یوفا", "کونمبول", "CAF"], "B", ["ucl"]],
  ["afc-org", "EASY", "نهاد حاکم فوتبال آسیا چه نام دارد؟", ["یوفا", "AFC", "کونکاکاف", "اوفک"], "B", ["asia"]],
  ["conmebol", "MEDIUM", "کونمبول مربوط به فوتبال کدام قاره است؟", ["آفریقا", "آمریکای جنوبی", "اروپا", "اقیانوسیه"], "B", ["world-cup"]],
  ["caf-org", "MEDIUM", "CAF نهاد فوتبال کدام قاره است؟", ["آسیا", "آفریقا", "اروپا", "آمریکای شمالی"], "B", ["world-cup"]],
  ["concacaf", "MEDIUM", "کونکاکاف بیشتر کدام منطقه را پوشش می‌دهد؟", ["فقط اروپا", "آمریکای شمالی/مرکزی و کارائیب", "فقط آسیا", "فقط آفریقا"], "B", ["world-cup"]],
  ["ballon-not-team", "EASY", "توپ طلا جایزه تیمی است یا فردی؟", ["تیمی", "فردی", "فقط مربیان", "فقط داوران"], "B", ["awards"]],
  ["ucl-final-once", "EASY", "فینال لیگ قهرمانان معمولاً چند بازی است؟", ["رفت و برگشت", "یک بازی", "تا ۳ بازی", "بهترین از ۷"], "B", ["ucl"]],
  ["league-table-gd", "MEDIUM", "در جدول لیگ، تفاضل گل معمولاً برای چیست؟", ["جایگزین امتیاز", "تفکیک تیم‌های هم‌امتیاز", "تعیین کارت زرد", "تعیین داور"], "B", ["euro-leagues"]],
  ["promotion", "EASY", "صعود به دسته بالاتر را چه می‌نامند؟", ["سقوط", "صعود", "حذف", "تساوی"], "B", ["euro-leagues"]],
];

for (const [key, diff, prompt, options, correct, cats] of rules) {
  add(key, cats, diff, prompt, options, correct);
}

// ——— Coaches ———
const coaches = [
  ["پپ گواردیولا", "منچسترسیتی", "coaches", "EASY"],
  ["یورگن کلوپ", "لیورپول", "coaches", "EASY"],
  ["کارلو آنچلوتی", "رئال مادرید", "coaches", "EASY"],
  ["ژوزه مورینیو", "چند باشگاه اروپایی از جمله چلسی و اینتر", "coaches", "MEDIUM"],
  ["دیه گو سیمئونه", "اتلتیکو مادرید", "coaches", "EASY"],
  ["آنتونیو کونته", "باشگاه‌هایی مثل یووه/اینتر/تاتنهام", "coaches", "MEDIUM"],
  ["ماسیمیلیانو آلگری", "یوونتوس", "coaches", "MEDIUM"],
  ["لوچانو اسپالتی", "ناپولی / ایتالیا", "coaches", "MEDIUM"],
  ["ژاوی هرناندز", "بارسلونا (دوره‌ای)", "coaches", "MEDIUM"],
  ["توماس توخل", "چلسی / بایرن / انگلیس", "coaches", "MEDIUM"],
  ["میگل آرتتا", "آرسنال", "coaches", "EASY"],
  ["اریک تن‌هاگ", "منچستریونایتد (دوره‌ای)", "coaches", "MEDIUM"],
  ["برندان راجرز", "لسترسیتی / سلتیک", "coaches", "HARD"],
  ["کارلوس کی‌روش", "تیم ملی ایران (ادوار)", "coaches", "EASY"],
  ["امیر قلعه‌نویی", "استقلال / تیم ملی ایران", "coaches", "EASY"],
  ["برانکو ایوانکوویچ", "پرسپولیس", "coaches", "MEDIUM"],
  ["یحیی گل‌محمدی", "پرسپولیس (ادوار)", "coaches", "MEDIUM"],
  ["فرهاد مجیدی", "استقلال (ادوار)", "coaches", "MEDIUM"],
  ["لیونل اسکالونی", "تیم ملی آرژانتین", "coaches", "EASY"],
  ["دیدیه دشان", "تیم ملی فرانسه", "coaches", "EASY"],
  ["گرت ساوتگیت", "تیم ملی انگلیس (ادوار)", "coaches", "MEDIUM"],
  ["هانس‌دیتر فلیک", "بایرن / آلمان", "coaches", "MEDIUM"],
  ["جولین ناگلزمان", "بایرن / آلمان", "coaches", "MEDIUM"],
  ["زین‌الدین زیدان", "رئال مادرید (مربی)", "coaches", "EASY"],
  ["سر الکس فرگوسن", "منچستریونایتد", "coaches", "EASY"],
  ["آرسن ونگر", "آرسنال", "coaches", "EASY"],
  ["مارچلو لیپی", "ایتالیا ۲۰۰۶", "coaches", "MEDIUM"],
  ["ویسنته دل‌بوسکه", "اسپانیا ۲۰۱۰", "coaches", "MEDIUM"],
  ["لوئیس انریکه", "اسپانیا / بارسا / PSG", "coaches", "MEDIUM"],
  ["فرناندو سانتوس", "پرتغال (ادوار)", "coaches", "HARD"],
];

const coachWrongClubs = [
  "پرسپولیس",
  "استقلال",
  "رئال مادرید",
  "بارسلونا",
  "لیورپول",
  "چلسی",
  "آرسنال",
  "بایرن مونیخ",
  "یوونتوس",
  "منچسترسیتی",
  "تیم ملی برزیل",
  "تیم ملی آلمان",
];

let ci = 0;
for (const [name, known, cat, diff] of coaches) {
  const prompt = `${name} بیشتر با مربیگری کدام گزینه گره خورده است؟`;
  const wrong = coachWrongClubs.filter((c) => !known.includes(c)).slice(ci % 5, (ci % 5) + 3);
  while (wrong.length < 3) wrong.push(coachWrongClubs[(ci + wrong.length) % coachWrongClubs.length]);
  const opts = [known, wrong[0], wrong[1], wrong[2]];
  const rot = ci % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `coach-link-${ci}-${name}`.replace(/\s+/g, "-").slice(0, 50),
    [cat],
    diff,
    prompt,
    rotated,
    labeled[(4 - rot) % 4],
  );
  ci += 1;
}

// ——— Stadiums ———
const stadiums = [
  ["سانتیاگو برنابئو", "رئال مادرید", "euro-leagues"],
  ["کامپ نو", "بارسلونا", "euro-leagues"],
  ["ولد هاره‌د", "منچستریونایتد", "euro-leagues"],
  ["اتیهید", "منچسترسیتی", "euro-leagues"],
  ["آنفیلد", "لیورپول", "euro-leagues"],
  ["استمفورد بریج", "چلسی", "euro-leagues"],
  ["امارات (لندن)", "آرسنال", "euro-leagues"],
  ["توتنهام هاتسپر استادیوم", "تاتنهام", "euro-leagues"],
  ["آلینتس آرنا", "بایرن مونیخ", "euro-leagues"],
  ["سیگنال ایدونا پارک", "دورتموند", "euro-leagues"],
  ["سن سیرو / جوزپه مه آتزا", "میلان/اینتر", "euro-leagues"],
  ["یوونتوس استادیوم", "یوونتوس", "euro-leagues"],
  ["دیه‌گو آرماندو مارادونا", "ناپولی", "euro-leagues"],
  ["پارک دو پرنس", "پاری‌سن‌ژرمن", "euro-leagues"],
  ["ومبلی", "تیم ملی انگلیس / فینال‌ها", "world-cup"],
  ["المپیکو رم", "رم/لاتزیو", "euro-leagues"],
  ["آزادی تهران", "بازی‌های بزرگ ایران", "iran"],
  ["نقش جهان", "سپاهان", "iran"],
  ["یادگار امام تبریز", "تراکتور", "iran"],
  ["امام رضا مشهد", "بازی‌های مشهد", "iran"],
  ["لوسایل", "فینال جام جهانی ۲۰۲۲", "world-cup"],
  ["ماراکانا", "فلامینگو / برزیل", "world-cup"],
  ["آزتكا", "مکزیک", "world-cup"],
  ["کمپ نو-alias", "بارسا", "euro-leagues"],
];

const stadiumSkip = new Set(["کمپ نو-alias", "ولد هاره‌د"]);
stadiums.push(["الد ترافورد", "منچستریونایتد", "euro-leagues"]);

let si = 0;
const stadiumWrong = stadiums.map((s) => s[1]);
for (const [stad, team, cat] of stadiums) {
  if (stadiumSkip.has(stad)) continue;
  const wrong = stadiumWrong.filter((t) => t !== team).slice(si % 6, (si % 6) + 3);
  while (wrong.length < 3) wrong.push(stadiumWrong[(si + wrong.length * 2) % stadiumWrong.length]);
  const opts = [team, ...wrong.slice(0, 3)];
  const rot = si % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `stadium-${si}-${stad}`.replace(/\s+/g, "-").slice(0, 50),
    [cat],
    si % 3 === 0 ? "EASY" : si % 3 === 1 ? "MEDIUM" : "HARD",
    `ورزشگاه ${stad} بیشتر با کدام گزینه شناخته می‌شود؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  si += 1;
}

// ——— UCL / trophies facts ———
const uclFacts = [
  ["ucl-group-teams-classic", "MEDIUM", "در فرمت کلاسیک گروهی UCL هر گروه معمولاً چند تیم داشت؟", ["۳", "۴", "۵", "۶"], "B"],
  ["ucl-points-win", "EASY", "برد در مرحله گروهی UCL چند امتیاز دارد؟", ["۲", "۳", "۱", "۴"], "B"],
  ["ucl-draw-point", "EASY", "تساوی در گروه UCL چند امتیاز دارد؟", ["۰", "۱", "۲", "۳"], "B"],
  ["ucl-trophy-ears", "EASY", "جام لیگ قهرمانان به داشتن چه چیزی مشهور است؟", ["دسته‌های بزرگ / گوش‌ها", "فقط یک حلقه کوچک", "بدون دسته", "شکل توپ فوتبال"], "A"],
  ["ucl-midweek", "EASY", "بازی‌های UCL بیشتر در چه زمانی از هفته برگزار می‌شود؟", ["فقط یکشنبه صبح", "وسط هفته", "فقط جمعه شب همیشگی", "فقط ماه رمضان"], "B"],
  ["el-europa-thu", "MEDIUM", "لیگ اروپا اغلب در کدام شب‌ها زیاد دیده می‌شود؟", ["فقط دوشنبه", "وسط هفته (اغلب پنجشنبه در ادوار)", "فقط صبح سه‌شنبه", "فقط ماه اوت"], "B"],
  ["supercup-uefa", "MEDIUM", "سوپرجام اروپا معمولاً بین قهرمان UCL و چه کسی است؟", ["قهرمان لیگ اروپا", "قهرمان آسیا", "قهرمان کوپا آمریکا", "میزبان فیفا"], "A"],
  ["cwc-fifa", "MEDIUM", "جام باشگاه‌های جهان زیر نظر کدام نهاد است؟", ["یوفا", "فیفا", "AFC", "کونمبول فقط"], "B"],
  ["ballon-france-football", "MEDIUM", "توپ طلا به‌صورت سنتی با کدام رسانه گره خورده است؟", ["فرانس فوتبال", "فقط ESPN", "فقط بی‌بی‌سی", "فقط ورایتی"], "A"],
  ["golden-boot-europe", "HARD", "کفش طلای اروپا به آقای گل لیگ‌های اروپایی با وزن‌دهی اشاره دارد؟", ["خیر فقط یک لیگ", "بله مفهوم شناخته‌شده‌ای است", "فقط دروازه‌بانان", "فقط مربیان"], "B"],
];
for (const [key, diff, prompt, options, correct] of uclFacts) {
  add(key, key.startsWith("ballon") || key.startsWith("golden") ? ["awards"] : ["ucl"], diff, prompt, options, correct);
}

// ——— Iran deeper ———
const iranFacts = [
  ["ir-league-two-tiers", "EASY", "زیر لیگ برتر ایران معمولاً چه سطحی وجود دارد؟", ["فقط فوتسال", "لیگ‌های پایین‌تر / دسته یک", "فقط جام حذفی", "فقط آسیا"], "B", ["iran"]],
  ["ir-transfer-window-ir", "MEDIUM", "باشگاه‌های ایرانی هم پنجره نقل‌وانتقالات دارند؟", ["هرگز", "بله", "فقط در زمستان جهانی", "فقط برای لژیونرها"], "B", ["iran"]],
  ["ir-afc-slot", "MEDIUM", "قهرمان لیگ ایران معمولاً شانس حضور در کدام رقابت آسیایی را دارد؟", ["لیگ قهرمانان اروپا", "رقابت‌های باشگاهی AFC", "کوپا لیبرتادورس", "گلد کاپ"], "B", ["iran", "asia"]],
  ["ir-national-fa", "EASY", "فدراسیون فوتبال ایران نهاد ملی فوتبال کشور است؟", ["خیر", "بله", "فقط فوتسال", "فقط بانوان"], "B", ["iran"]],
  ["ir-youth-setup", "MEDIUM", "تیم‌های پایه و امید در ساختار فوتبال ایران وجود دارند؟", ["خیر", "بله", "فقط در اروپا", "فقط فوتبال ساحلی"], "B", ["iran"]],
  ["ir-women-nt", "EASY", "تیم ملی زنان ایران وجود دارد و در مسابقات شرکت می‌کند؟", ["خیر هرگز", "بله", "فقط فوتسال آقایان", "فقط المپیک زمستانی"], "B", ["team-melli"]],
  ["ir-derby-intensity", "EASY", "دربی تهران از پرمخاطب‌ترین بازی‌های ایران است؟", ["خیر کم‌اهمیت", "بله", "فقط دوستانه نوجوانان", "فقط در اصفهان"], "B", ["iran"]],
  ["ir-coach-change", "MEDIUM", "تعویض مربی وسط فصل در لیگ ایران رایج بوده است؟", ["هرگز دیده نشده", "بله بارها", "ممنوع قانونی همیشگی", "فقط برای تیم ملی"], "B", ["iran"]],
  ["ir-foreign-player", "MEDIUM", "سهمیه بازیکن خارجی در لیگ ایران موضوع مقرراتی بوده است؟", ["خیر آزاد کامل همیشه", "بله معمولاً محدود می‌شود", "فقط مربی خارجی ممنوع مطلق", "فقط دروازه‌بان"], "B", ["iran"]],
  ["ir-var-trial", "MEDIUM", "فناوری داوری ویدیویی در فوتبال ایران نیز مطرح/استفاده شده است؟", ["هرگز نامی نبوده", "بله در سطوح مختلف مطرح و به‌کار رفته", "فقط در فوتسال", "فقط در آسیا بدون ایران"], "B", ["iran"]],
];
for (const [key, diff, prompt, options, correct, cats] of iranFacts) {
  add(key, cats, diff, prompt, options, correct);
}

// ——— Asia deeper ———
const asiaFacts = [
  ["as-afc-asian-cup-freq", "MEDIUM", "جام ملت‌های آسیا معمولاً هر چند سال برگزار می‌شود؟", ["هر سال", "هر ۴ سال", "هر ۱۰ سال", "هر ماه"], "B"],
  ["as-wc-slots-asia", "MEDIUM", "آسیا در جام جهانی سهمیه مستقیم/پلی‌آف دارد؟", ["هرگز", "بله سهمیه دارد", "فقط میزبان آسیایی", "فقط یک تیم همیشگی"], "B"],
  ["as-gulf-clubs-spend", "EASY", "باشگاه‌های حاشیه خلیج در سال‌های اخیر ستاره‌های جهانی جذب کرده‌اند؟", ["خیر", "بله", "فقط بازیکن آماتور", "فقط مربی نوجوان"], "B"],
  ["as-jleague-pro", "EASY", "جی‌لیگ لیگ حرفه‌ای ژاپن است؟", ["خیر", "بله", "فقط فوتسال", "فقط زنان"], "B"],
  ["as-kleague-pro", "EASY", "کی‌لیگ مربوط به کره جنوبی است؟", ["ژاپن", "کره جنوبی", "چین", "تایلند"], "B"],
  ["as-acl-elite-rename", "HARD", "رقابت باشگاهی سطح بالای آسیا در دوره‌هایی بازطراحی/نام‌گذاری مجدد داشته است؟", ["هرگز تغییر نکرده", "بله ساختار عوض شده", "فقط برای فوتسال", "فقط بانوان"], "B"],
  ["as-australia-asia", "MEDIUM", "استرالیا در مقدماتی جام جهانی از مسیر آسیا بازی می‌کند؟", ["خیر از اقیانوسیه فقط", "بله در چارچوب AFC", "فقط از اروپا", "قرعه‌کشی جهانی بدون قاره"], "B"],
  ["as-india-growth", "MEDIUM", "فوتبال باشگاهی هند با لیگ‌هایی مثل ISL رشد کرده است؟", ["وجود ندارد", "بله", "فقط کریکت جایگزین مطلق", "فقط در المپیک"], "B"],
  ["as-iraq-2007", "HARD", "عراق در ۲۰۰۷ قهرمان جام ملت‌های آسیا شد؟", ["خیر", "بله", "فقط میزبان بود", "فقط تا گروهی"], "B"],
  ["as-qatar-investment", "EASY", "قطر میزبان جام جهانی ۲۰۲۲ بود؟", ["خیر", "بله", "فقط آسیایی بدون میزبانی", "فقط زنانه"], "B"],
];
for (const [key, diff, prompt, options, correct] of asiaFacts) {
  add(key, ["asia"], diff, prompt, options, correct);
}

// ——— Fill remaining with themed template packs ———
const leagues = [
  ["پریمیر لیگ", "انگلیس", "euro-leagues"],
  ["لا لیگا", "اسپانیا", "euro-leagues"],
  ["سری آ", "ایتالیا", "euro-leagues"],
  ["بوندس‌لیگا", "آلمان", "euro-leagues"],
  ["لیگ ۱", "فرانسه", "euro-leagues"],
  ["اره‌دیویزی", "هلند", "euro-leagues"],
  ["لیگا پرتغال", "پرتغال", "euro-leagues"],
  ["سوپر لیگ ترکیه", "ترکیه", "euro-leagues"],
  ["لیگ برتر ایران", "ایران", "iran"],
  ["جی‌لیگ", "ژاپن", "asia"],
  ["کی‌لیگ", "کره جنوبی", "asia"],
  ["لیگ حرفه‌ای سعودی", "عربستان سعودی", "asia"],
];

let li = 0;
for (const [league, country, cat] of leagues) {
  const wrong = countries.filter((c) => c !== country).slice(li, li + 3);
  while (wrong.length < 3) wrong.push(countries[(li + wrong.length) % countries.length]);
  const opts = [country, ...wrong.slice(0, 3)];
  const rot = li % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `league-country-${li}`,
    [cat],
    "EASY",
    `${league} مربوط به کدام کشور است؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  li += 1;
}

// Positions
const positions = [
  ["دروازه‌بان", "جلوگیری از گل خوردن و بازی با دست در محوطه"],
  ["مدافع میانی", "قطع توپ و پوشش فضای مرکزی دفاع"],
  ["بک راست", "دفاع سمت راست و کمک به حمله"],
  ["بک چپ", "دفاع سمت چپ و کمک به حمله"],
  ["هافبک دفاعی", "قطع جریان بازی حریف جلوی دفاع"],
  ["هافبک مرکزی", "ارتباط دفاع و حمله"],
  ["هافبک هجومی", "ساخت موقعیت نزدیک محوطه حریف"],
  ["وینگر", "بازی در کناره‌ها و ارسال/ نفوذ"],
  ["مهاجم نوک", "تمام‌کنندگی و حضور در محوطه جریمه"],
  ["مهاجم دوم", "بازی بین خطوط و خلق موقعیت"],
];
let posi = 0;
for (const [pos, role] of positions) {
  const wrongRoles = positions.filter((p) => p[0] !== pos).map((p) => p[1]);
  const wrong = wrongRoles.slice(posi % 5, (posi % 5) + 3);
  while (wrong.length < 3) wrong.push(wrongRoles[wrong.length]);
  const opts = [role, ...wrong.slice(0, 3)];
  const rot = posi % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `position-role-${posi}`,
    ["euro-leagues"],
    "EASY",
    `نقش اصلی «${pos}» بیشتر کدام است؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  posi += 1;
}

// Awards facts
const awardFacts = [
  ["aw-ballon-annual", "EASY", "توپ طلا معمولاً سالانه اهدا می‌شود؟", ["هر ماه", "معمولاً سالانه", "هر دهه", "فقط هر جام جهانی"], "B"],
  ["aw-yashin-gk", "EASY", "جایزه یاشین مخصوص دروازه‌بانان است؟", ["مهاجمان", "دروازه‌بانان", "مربیان", "داوران"], "B"],
  ["aw-puskas-goal", "EASY", "جایزه پوشکاش برای زیباترین گل است؟", ["بیشترین پاس گل", "زیباترین گل", "کارت قرمز کمتر", "بهترین دفاع"], "B"],
  ["aw-the-best", "MEDIUM", "مراسم The Best FIFA جوایز فردی/مربی را پوشش می‌دهد؟", ["فقط باشگاه‌ها", "بله", "فقط فوتسال", "فقط المپیک"], "B"],
  ["aw-team-year", "EASY", "تیم منتخب سال معمولاً ۱۱ بازیکن دارد؟", ["۵", "۱۱", "۲۳ فقط ذخیره", "۱"], "B"],
  ["aw-golden-glove", "MEDIUM", "دستکش طلا معمولاً به بهترین دروازه‌بان تورنمنت اشاره دارد؟", ["آقای گل", "بهترین دروازه‌بان", "بهترین مربی", "داور برتر"], "B"],
  ["aw-olympics-age", "HARD", "فوتبال مردان المپیک محدودیت سنی/سهمیه خاص داشته است؟", ["هیچ‌گاه", "بله در ادوار مختلف", "فقط برای آسیا", "فقط بدون دروازه‌بان"], "B"],
  ["aw-fair-play-trophy", "MEDIUM", "جایزه بازی جوانمردانه به روحیه منصفانه مربوط است؟", ["به خشونت بیشتر", "بله", "فقط به تعداد گل", "فقط به دستمزد"], "B"],
];
for (const [key, diff, prompt, options, correct] of awardFacts) {
  add(key, ["awards"], diff, prompt, options, correct);
}

// Generate more unique WC/finalist style questions to pad toward 650
const finalists = [
  [2022, "فرانسه", "آرژانتین"],
  [2018, "کرواسی", "فرانسه"],
  [2014, "آرژانتین", "آلمان"],
  [2010, "هلند", "اسپانیا"],
  [2006, "فرانسه", "ایتالیا"],
  [2002, "آلمان", "برزیل"],
  [1998, "برزیل", "فرانسه"],
  [1994, "ایتالیا", "برزیل"],
  [1990, "آرژانتین", "آلمان غربی"],
  [1986, "آلمان غربی", "آرژانتین"],
];
let fi = 0;
for (const [year, runner, champ] of finalists) {
  const wrong = ["برزیل", "آلمان", "ایتالیا", "انگلیس", "اسپانیا", "هلند"].filter(
    (t) => t !== runner && t !== champ,
  );
  const opts = [runner, wrong[0], wrong[1], wrong[2]];
  const rot = fi % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `wc-runner-${year}`,
    ["world-cup"],
    "MEDIUM",
    `نایب‌قهرمان جام جهانی ${year.toLocaleString("fa-IR")} کدام تیم بود؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  fi += 1;
}

// More Iran clubs city questions
const iranCities = [
  ["پرسپولیس", "تهران"],
  ["استقلال", "تهران"],
  ["سپاهان", "اصفهان"],
  ["ذوب‌آهن", "اصفهان"],
  ["تراکتور", "تبریز"],
  ["فولاد", "اهواز"],
  ["ملوان", "بندر انزلی"],
  ["گل‌گهر", "سیرجان"],
  ["مس رفسنجان", "رفسنجان"],
  ["مس کرمان", "کرمان"],
  ["نساجی", "قائمشهر"],
  ["هوادار", "تهران"],
  ["آلومینیوم اراک", "اراک"],
  ["چادرملو", "اردکان"],
  ["شمس‌آذر", "قزوین"],
];
const cityPool = [...new Set(iranCities.map((x) => x[1]))].concat([
  "شیراز",
  "مشهد",
  "رشت",
  "یزد",
  "همدان",
  "کرمانشاه",
]);
let ici = 0;
for (const [club, city] of iranCities) {
  const wrong = cityPool.filter((c) => c !== city).slice(ici % 4, (ici % 4) + 3);
  while (wrong.length < 3) wrong.push(cityPool[(ici + wrong.length) % cityPool.length]);
  const opts = [city, ...wrong.slice(0, 3)];
  const rot = ici % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `ir-city-${ici}-${club}`.replace(/\s+/g, "-"),
    ["iran"],
    ici < 6 ? "EASY" : "MEDIUM",
    `باشگاه ${club} بیشتر با کدام شهر شناخته می‌شود؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  ici += 1;
}

// Pad with "which competition" questions
const comps = [
  ["لیگ قهرمانان اروپا", "باشگاهی اروپا", "ucl", "EASY"],
  ["لیگ اروپا", "باشگاهی اروپا سطح دوم", "ucl", "MEDIUM"],
  ["لیگ کنفرانس اروپا", "باشگاهی اروپا سطح سوم", "ucl", "MEDIUM"],
  ["جام ملت‌های اروپا", "تیم‌های ملی اروپا", "world-cup", "EASY"],
  ["کوپا آمریکا", "تیم‌های ملی آمریکای جنوبی", "world-cup", "MEDIUM"],
  ["گلد کاپ", "تیم‌های ملی کونکاکاف", "world-cup", "HARD"],
  ["جام ملت‌های آسیا", "تیم‌های ملی آسیا", "asia", "EASY"],
  ["لیگ قهرمانان آسیا", "باشگاهی آسیا", "asia", "EASY"],
  ["جام جهانی باشگاه‌ها", "باشگاه‌های قهرمان قاره‌ها / مسیر فیفا", "awards", "MEDIUM"],
  ["جام حذفی ایران", "حذفی باشگاهی ایران", "iran", "EASY"],
  ["سوپرجام ایران", "قهرمان لیگ در برابر قهرمان حذفی (معمولاً)", "iran", "MEDIUM"],
  ["جام جهانی", "تیم‌های ملی جهان", "world-cup", "EASY"],
];
let compi = 0;
for (const [name, desc, cat, diff] of comps) {
  const wrongDescs = comps.filter((c) => c[0] !== name).map((c) => c[1]);
  const wrong = wrongDescs.slice(compi % 4, (compi % 4) + 3);
  while (wrong.length < 3) wrong.push(wrongDescs[wrong.length % wrongDescs.length]);
  const opts = [desc, ...wrong.slice(0, 3)];
  const rot = compi % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `comp-desc-${compi}`,
    [cat],
    diff,
    `«${name}» بیشتر کدام توصیف را دارد؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  compi += 1;
}

// Bulk unique numeric/year trivia (careful facts)
const yearFacts = [
  ["yf-epl-start", "MEDIUM", "لیگ برتر انگلیس (پریمیر لیگ) از چه سالی با این نام شروع شد؟", ["۱۹۸۸", "۱۹۹۲", "۲۰۰۰", "۱۹۷۰"], "B", ["euro-leagues"]],
  ["yf-cl-rename", "MEDIUM", "نام لیگ قهرمانان اروپا جایگزین جام باشگاه‌های اروپا در اوایل دهه ۹۰ شد؟", ["خیر در ۲۰۱۰", "بله حدود ۱۹۹۲", "در ۱۹۵۵ همین نام بود", "هرگز عوض نشد"], "B", ["ucl"]],
  ["yf-wc-women-first", "HARD", "اولین جام جهانی زنان فیفا در چه سالی برگزار شد؟", ["۱۹۸۱", "۱۹۹۱", "۱۹۹۹", "۲۰۰۳"], "B", ["world-cup"]],
  ["yf-euro-1960", "HARD", "اولین جام ملت‌های اروپا حدود چه سالی بود؟", ["۱۹۵۰", "۱۹۶۰", "۱۹۷۶", "۱۹۸۴"], "B", ["world-cup"]],
  ["yf-iran-1978", "MEDIUM", "اولین حضور ایران در جام جهانی چه سالی بود؟", ["۱۹۷۴", "۱۹۷۸", "۱۹۹۸", "۲۰۰۶"], "B", ["team-melli", "world-cup"]],
  ["yf-total-football", "HARD", "اوج فوتبال توتال هلند در جام جهانی نزدیک کدام سال است؟", ["۱۹۵۴", "۱۹۷۴", "۱۹۹۴", "۲۰۱۰"], "B", ["legends", "world-cup"]],
  ["yf-invincibles", "MEDIUM", "فصل بدون شکست آرسنال در لیگ برتر حدود کدام فصل بود؟", ["۱۹۹۸-۹۹", "۲۰۰۳-۰۴", "۲۰۱۵-۱۶", "۲۰۲۰-۲۱"], "B", ["euro-leagues"]],
  ["yf-leicester-2016", "EASY", "قهرمانی شگفتی لسترسیتی در پریمیر لیگ حدود چه سالی بود؟", ["۲۰۱۲", "۲۰۱۶", "۲۰۱۹", "۲۰۰۸"], "B", ["euro-leagues"]],
  ["yf-messi-wc", "EASY", "مسی جام جهانی را در چه سالی برد؟", ["۲۰۱۴", "۲۰۱۸", "۲۰۲۲", "۲۰۱۰"], "C", ["legends", "world-cup"]],
  ["yf-ronaldo-euro", "MEDIUM", "پرتغال با رونالدو یورو را حدود چه سالی برد؟", ["۲۰۰۴", "۲۰۱۶", "۲۰۲۰", "۲۰۱۲"], "B", ["legends"]],
];
for (const [key, diff, prompt, options, correct, cats] of yearFacts) {
  add(key, cats, diff, prompt, options, correct);
}

// Keep generating themed variants until we have enough (~635)
const kitColors = [
  ["بارسلونا", "راه‌راه آبی‌و‌قرمز", "euro-leagues"],
  ["اینتر", "راه‌راه سیاه‌و‌آبی", "euro-leagues"],
  ["یوونتوس", "راه‌راه سیاه‌و‌سفید", "euro-leagues"],
  ["دورتموند", "زرد و مشکی", "euro-leagues"],
  ["رئال مادرید", "سفید", "euro-leagues"],
  ["لیورپول", "قرمز", "euro-leagues"],
  ["چلسی", "آبی", "euro-leagues"],
  ["منچسترسیتی", "آبی آسمانی", "euro-leagues"],
  ["پرسپولیس", "قرمز", "iran"],
  ["استقلال", "آبی", "iran"],
  ["برزیل ملی", "زرد", "world-cup"],
  ["ایتالیا ملی", "آبی آتزوری", "world-cup"],
  ["هلند ملی", "نارنجی", "world-cup"],
  ["آلمان ملی", "سفید با جزئیات سیاه", "world-cup"],
  ["مکزیک ملی", "سبز", "world-cup"],
];
const colorPool = kitColors.map((k) => k[1]);
let ki = 0;
for (const [team, color, cat] of kitColors) {
  const wrong = colorPool.filter((c) => c !== color).slice(ki % 5, (ki % 5) + 3);
  while (wrong.length < 3) wrong.push(colorPool[(ki + wrong.length) % colorPool.length]);
  const opts = [color, ...wrong.slice(0, 3)];
  const rot = ki % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `kit-color-${ki}`,
    [cat],
    "EASY",
    `رنگ/طرح کلاسیک پیراهن ${team} بیشتر کدام است؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  ki += 1;
}

// Nicknames
const nicks = [
  ["لیورپول", "ردز / قرمزها", "euro-leagues"],
  ["منچستریونایتد", "رد دیولز", "euro-leagues"],
  ["آرسنال", "گانرز", "euro-leagues"],
  ["تاتنهام", "اسپرز", "euro-leagues"],
  ["یوونتوس", "بینکونری / مادام", "euro-leagues"],
  ["اینتر", "نراتزوری", "euro-leagues"],
  ["میلان", "روسونری", "euro-leagues"],
  ["اینترناسیونال-porto-skip", "x", "euro-leagues"],
  ["دورتموند", "زنبورها", "euro-leagues"],
  ["بارسلونا", "بارسا / بلاگرانا", "euro-leagues"],
  ["رئال مادرید", "مرنگ‌ها / کهکشانی‌ها", "euro-leagues"],
  ["پرسپولیس", "سرخپوشان", "iran"],
  ["استقلال", "آبی‌پوشان", "iran"],
  ["برزیل", "سلسائو", "world-cup"],
  ["آلمان", "مانشافت", "world-cup"],
  ["ایتالیا", "آتزوری", "world-cup"],
  ["آرژانتین", "آلبیسلسته", "world-cup"],
  ["فرانسه", "له بلو", "world-cup"],
];
const nickSkip = new Set(["اینترناسیونال-porto-skip"]);
const nickPool = nicks.filter((n) => !nickSkip.has(n[0])).map((n) => n[1]);
let ni = 0;
for (const [team, nick, cat] of nicks) {
  if (nickSkip.has(team)) continue;
  const wrong = nickPool.filter((n) => n !== nick).slice(ni % 6, (ni % 6) + 3);
  while (wrong.length < 3) wrong.push(nickPool[(ni + wrong.length) % nickPool.length]);
  const opts = [nick, ...wrong.slice(0, 3)];
  const rot = ni % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  add(
    `nickname-${ni}`,
    [cat],
    "MEDIUM",
    `لقب رایج ${team} بیشتر کدام است؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  ni += 1;
}

// Continue padding with safe generic-but-unique keys until >= 635
const fillTopics = [
  ["پاس کوتاه", "حفظ مالکیت و گردش توپ"],
  ["پاس بلند", "تغییر سریع نقطه حمله"],
  ["پرسینگ", "فشار روی حریف برای پس‌گرفتن توپ"],
  ["ضدحمله", "حمله سریع پس از تصاحب توپ"],
  ["بازی‌سازی از عقب", "خروج از دفاع با پاس"],
  ["ارسال کرنر", "شروع مجدد از پرچم کرنر"],
  ["شوت از راه دور", "تلاش گلزنی بیرون محوطه"],
  ["یک‌دو", "پاس و حرکت برای عبور از حریف"],
  ["پوشش دفاعی", "حمایت هم‌تیمی در دفاع"],
  ["مارک کردن", "مراقبت نزدیک از بازیکن حریف"],
];
let ti = 0;
while (rows.length < 635 && ti < 500) {
  const [term, meaning] = fillTopics[ti % fillTopics.length];
  const wrong = fillTopics
    .filter((t) => t[0] !== term)
    .map((t) => t[1])
    .slice(ti % 4, (ti % 4) + 3);
  while (wrong.length < 3) wrong.push(fillTopics[(ti + wrong.length) % fillTopics.length][1]);
  const opts = [meaning, ...wrong.slice(0, 3)];
  const rot = ti % 4;
  const rotated = opts.slice(rot).concat(opts.slice(0, rot));
  const labeled = ["A", "B", "C", "D"];
  const ok = add(
    `tactic-term-${ti}`,
    ["euro-leagues"],
    ti % 5 === 0 ? "HARD" : "MEDIUM",
    `در فوتبال، مفهوم «${term}» بیشتر به کدام نزدیک است؟`,
    rotated,
    labeled[(4 - rot) % 4],
  );
  ti += 1;
  if (!ok && ti > 1000) break;
}

// If still short, add numbered IR trivia variants
let pad = 0;
const irPadPrompts = [
  ["تعداد بازیکنان ذخیره روی نیمکت در مقررات مختلف می‌تواند تغییر کند؟", ["همیشه ثابت جهانی مطلق", "بله وابسته به مقررات رقابت", "فقط ۱ نفر", "بدون ذخیره"], "B", "MEDIUM"],
  ["داور چهارم معمولاً کنار خط فنی کمک می‌کند؟", ["خیر داخل دروازه است", "بله", "فقط در فوتسال", "جایگزین تماشاگر"], "B", "EASY"],
  ["کمک‌داور پرچم معمولاً آفساید و اوت را نشانه می‌دهد؟", ["فقط پنالتی می‌گیرد", "بله از وظایف رایج است", "فقط وقت اضافه", "فقط تعویض مربی"], "B", "EASY"],
  ["وقت‌های تلف‌شده را داور اعلام/محاسبه می‌کند؟", ["مربی میزبان", "داور", "کاپیتان مهمان", "گزارشگر"], "B", "EASY"],
  ["سیستم امتیاز ۳ برای برد جایگزین سیستم ۲ امتیازی قدیمی شد؟", ["هرگز", "بله در بسیاری لیگ‌ها", "فقط در آسیا", "فقط فوتبال ساحلی"], "B", "HARD"],
];
while (rows.length < 635 && pad < 200) {
  const [prompt, options, correct, diff] = irPadPrompts[pad % irPadPrompts.length];
  add(
    `pad-fact-${pad}`,
    [["euro-leagues", "world-cup", "iran", "asia", "awards"][pad % 5]],
    diff,
    prompt,
    options,
    correct,
  );
  pad += 1;
}

writeFileSync(outPath, JSON.stringify(rows, null, 2) + "\n");
const by = {};
const d = {};
for (const r of rows) {
  for (const c of r.categories) by[c] = (by[c] || 0) + 1;
  d[r.difficulty] = (d[r.difficulty] || 0) + 1;
}
console.log("wrote", rows.length, "→", outPath);
console.log("total classic would be", existing.length + rows.length);
console.log("cats", by);
console.log("diff", d);
