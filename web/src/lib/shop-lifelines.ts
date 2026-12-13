import type { GameConfig, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getGameConfig } from "@/lib/game-config";

export type LifelineKind = "skip" | "eliminate" | "extra_life";
export type LifelineAction = "BUY" | "USE" | "GRANT" | "ADMIN_ADJUST";

export const LIFELINE_META: Record<
  LifelineKind,
  {
    titleFa: string;
    blurbFa: string;
    useFa: string;
    inventoryKey: "cardSkip" | "cardEliminate" | "cardExtraLife";
    accent: string;
  }
> = {
  skip: {
    titleFa: "رد کردن سؤال",
    blurbFa: "این سؤال را بدون جریمه رد کن و برو بعدی",
    useFa: "سولو کلاسیک و مسیر باشگاه",
    inventoryKey: "cardSkip",
    accent: "#69dda0",
  },
  eliminate: {
    titleFa: "حذف دو گزینه",
    blurbFa: "دو گزینهٔ غلط را حذف می‌کند — شانس دو برابر",
    useFa: "سولو کلاسیک و مسیر باشگاه",
    inventoryKey: "cardEliminate",
    accent: "#e8c45f",
  },
  extra_life: {
    titleFa: "جان اضافه",
    blurbFa: "یک جان اضافه برای مود بقا / استریک سخت",
    useFa: "مود بقا و استریک",
    inventoryKey: "cardExtraLife",
    accent: "#a78bfa",
  },
};

export function shopPricesFromConfig(cfg: GameConfig) {
  return {
    skip: { coin: Math.max(0, cfg.shopSkipCoinCost ?? 40) },
    eliminate: { coin: Math.max(0, cfg.shopEliminateCoinCost ?? 30) },
    extra_life: { coin: Math.max(0, cfg.shopExtraLifeCoinCost ?? 55) },
  };
}

export function shopEnabledFromConfig(cfg: GameConfig) {
  return cfg.shopEnabled !== false;
}

export type ShopPackId = "warmup" | "tactician" | "survivor";

export type ShopPackDef = {
  id: ShopPackId;
  titleFa: string;
  blurbFa: string;
  badgeFa: string;
  accent: string;
  contents: Partial<Record<LifelineKind, number>>;
  /** Discount vs sum of unit prices, 0–0.4 */
  discount: number;
};

export const SHOP_PACKS: ShopPackDef[] = [
  {
    id: "warmup",
    titleFa: "بسته گرم‌کردن",
    blurbFa: "دو رد + دو حذف — شروع مطمئن برای سولو",
    badgeFa: "محبوب",
    accent: "#69dda0",
    contents: { skip: 2, eliminate: 2 },
    discount: 0.12,
  },
  {
    id: "tactician",
    titleFa: "بسته تاکتیک‌دان",
    blurbFa: "سه رد + سه حذف — برای مسیر باشگاه طولانی",
    badgeFa: "صرفه‌جو",
    accent: "#e8c45f",
    contents: { skip: 3, eliminate: 3 },
    discount: 0.18,
  },
  {
    id: "survivor",
    titleFa: "بسته بازمانده",
    blurbFa: "یک رد + یک حذف + دو جان اضافه",
    badgeFa: "بقا",
    accent: "#a78bfa",
    contents: { skip: 1, eliminate: 1, extra_life: 2 },
    discount: 0.15,
  },
];

function packListPrice(
  pack: ShopPackDef,
  prices: ReturnType<typeof shopPricesFromConfig>,
) {
  let sum = 0;
  for (const kind of Object.keys(LIFELINE_META) as LifelineKind[]) {
    const qty = pack.contents[kind] ?? 0;
    if (qty <= 0) continue;
    const unit = prices[kind].coin;
    if (unit <= 0) return null;
    sum += unit * qty;
  }
  return sum;
}

function packSalePrice(list: number, discount: number) {
  return Math.max(1, Math.round(list * (1 - discount)));
}

export async function getShopCatalog(userId?: string | null) {
  const cfg = await getGameConfig();
  const prices = shopPricesFromConfig(cfg);
  const enabled = shopEnabledFromConfig(cfg);
  let inventory = { skip: 0, eliminate: 0, extra_life: 0 };
  let coin = 0;
  let fan = 0;
  let money = 0;
  let avatarKey: string | null = null;
  if (userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        coin: true,
        fan: true,
        money: true,
        avatarKey: true,
        cardSkip: true,
        cardEliminate: true,
        cardExtraLife: true,
      },
    });
    if (user) {
      coin = user.coin;
      fan = user.fan;
      money = user.money;
      avatarKey = user.avatarKey;
      inventory = {
        skip: user.cardSkip,
        eliminate: user.cardEliminate,
        extra_life: user.cardExtraLife,
      };
    }
  }

  const items = (Object.keys(LIFELINE_META) as LifelineKind[]).map((kind) => ({
    kind,
    titleFa: LIFELINE_META[kind].titleFa,
    blurbFa: LIFELINE_META[kind].blurbFa,
    useFa: LIFELINE_META[kind].useFa,
    accent: LIFELINE_META[kind].accent,
    coinCost: prices[kind].coin,
    owned: inventory[kind],
    buyable: enabled && prices[kind].coin > 0,
  }));

  const packs = SHOP_PACKS.map((pack) => {
    const list = packListPrice(pack, prices);
    const available =
      enabled && list !== null && Object.values(pack.contents).some((q) => (q ?? 0) > 0);
    const sale = list !== null ? packSalePrice(list, pack.discount) : 0;
    return {
      id: pack.id,
      titleFa: pack.titleFa,
      blurbFa: pack.blurbFa,
      badgeFa: pack.badgeFa,
      accent: pack.accent,
      contents: pack.contents,
      listCoin: list ?? 0,
      coinCost: sale,
      savePct: list ? Math.round(pack.discount * 100) : 0,
      buyable: available && sale > 0,
    };
  });

  return {
    enabled,
    prices,
    inventory,
    coin,
    fan,
    money,
    avatarKey,
    wallet: { coin, fan, money },
    items,
    packs,
  };
}

export async function buyShopPack(opts: {
  userId: string;
  packId: string;
}): Promise<{ coin: number }> {
  const pack = SHOP_PACKS.find((p) => p.id === opts.packId);
  if (!pack) {
    throw Object.assign(new Error("بسته پیدا نشد"), { status: 404 });
  }
  const cfg = await getGameConfig();
  if (!shopEnabledFromConfig(cfg)) {
    throw Object.assign(new Error("شاپ فعلاً تعطیل است"), { status: 403 });
  }
  const prices = shopPricesFromConfig(cfg);
  const list = packListPrice(pack, prices);
  if (list === null) {
    throw Object.assign(new Error("این بسته الان قابل خرید نیست"), { status: 403 });
  }
  const total = packSalePrice(list, pack.discount);

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: opts.userId },
      select: { coin: true },
    });
    if (!user) {
      throw Object.assign(new Error("کاربر پیدا نشد"), { status: 404 });
    }
    if (user.coin < total) {
      throw Object.assign(new Error("سکه کافی نیست"), { status: 400 });
    }

    const data: Prisma.UserUpdateInput = {
      coin: { decrement: total },
    };
    for (const kind of Object.keys(LIFELINE_META) as LifelineKind[]) {
      const qty = pack.contents[kind] ?? 0;
      if (qty <= 0) continue;
      const key = LIFELINE_META[kind].inventoryKey;
      if (key === "cardSkip") data.cardSkip = { increment: qty };
      else if (key === "cardEliminate") data.cardEliminate = { increment: qty };
      else data.cardExtraLife = { increment: qty };
    }

    const updated = await tx.user.update({
      where: { id: opts.userId },
      data,
      select: { coin: true },
    });

    for (const kind of Object.keys(LIFELINE_META) as LifelineKind[]) {
      const qty = pack.contents[kind] ?? 0;
      if (qty <= 0) continue;
      const unit = prices[kind].coin;
      await logLifelineEvent(tx, {
        userId: opts.userId,
        kind,
        action: "BUY",
        qty,
        coinSpent: Math.round((unit * qty * total) / list),
        meta: { packId: pack.id, packList: list, packTotal: total },
      });
    }

    return { coin: updated.coin };
  });
}

async function logLifelineEvent(
  tx: Prisma.TransactionClient,
  opts: {
    userId: string;
    kind: LifelineKind;
    action: LifelineAction;
    qty: number;
    coinSpent?: number;
    matchId?: string | null;
    meta?: Prisma.InputJsonValue;
  },
) {
  await tx.shopLifelineEvent.create({
    data: {
      userId: opts.userId,
      kind: opts.kind,
      action: opts.action,
      qty: opts.qty,
      coinSpent: opts.coinSpent ?? 0,
      matchId: opts.matchId ?? null,
      meta: opts.meta,
    },
  });
}

export async function buyLifeline(opts: {
  userId: string;
  kind: LifelineKind;
  qty?: number;
}): Promise<{ coin: number; owned: number }> {
  const qty = Math.max(1, Math.min(20, Math.floor(opts.qty ?? 1)));
  const cfg = await getGameConfig();
  if (!shopEnabledFromConfig(cfg)) {
    throw Object.assign(new Error("شاپ فعلاً تعطیل است"), { status: 403 });
  }
  const prices = shopPricesFromConfig(cfg);
  const unit = prices[opts.kind].coin;
  if (unit <= 0) {
    throw Object.assign(new Error("این کارت الان قابل خرید نیست"), { status: 403 });
  }
  const total = unit * qty;
  const invKey = LIFELINE_META[opts.kind].inventoryKey;

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: opts.userId },
      select: {
        coin: true,
        cardSkip: true,
        cardEliminate: true,
        cardExtraLife: true,
      },
    });
    if (!user) {
      throw Object.assign(new Error("کاربر پیدا نشد"), { status: 404 });
    }
    if (user.coin < total) {
      throw Object.assign(new Error("سکه کافی نیست"), { status: 400 });
    }
    const updated = await tx.user.update({
      where: { id: opts.userId },
      data: {
        coin: { decrement: total },
        ...(invKey === "cardSkip"
          ? { cardSkip: { increment: qty } }
          : invKey === "cardEliminate"
            ? { cardEliminate: { increment: qty } }
            : { cardExtraLife: { increment: qty } }),
      },
      select: {
        coin: true,
        cardSkip: true,
        cardEliminate: true,
        cardExtraLife: true,
      },
    });
    await logLifelineEvent(tx, {
      userId: opts.userId,
      kind: opts.kind,
      action: "BUY",
      qty,
      coinSpent: total,
      meta: { unitCost: unit },
    });
    return {
      coin: updated.coin,
      owned: updated[invKey],
    };
  });
}

const OPTION_KEYS = ["A", "B", "C", "D"] as const;

/**
 * Consume one eliminate card and return two wrong keys to hide.
 */
export async function useEliminateLifeline(opts: {
  userId: string;
  matchId: string;
  questionIndex: number;
}): Promise<{ hiddenKeys: string[]; remaining: number }> {
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: { where: { userId: opts.userId, seat: 0 } },
    },
  });
  if (!match || match.kind !== "SOLO" || match.players.length === 0) {
    throw Object.assign(new Error("مچ پیدا نشد"), { status: 404 });
  }
  if (match.status !== "PLAYING") {
    throw Object.assign(new Error("مچ تمام شده"), { status: 400 });
  }

  const turn = await prisma.matchTurn.findUnique({
    where: {
      matchId_seat_questionIndex: {
        matchId: opts.matchId,
        seat: 0,
        questionIndex: opts.questionIndex,
      },
    },
  });
  if (!turn || turn.answeredAt) {
    throw Object.assign(new Error("سؤال قابل حذف گزینه نیست"), { status: 400 });
  }

  const question = await prisma.question.findUnique({
    where: { id: turn.questionId },
    select: { correctKey: true },
  });
  if (!question) {
    throw Object.assign(new Error("بانک سؤال ناقص"), { status: 500 });
  }

  const wrong = OPTION_KEYS.filter((k) => k !== question.correctKey.toUpperCase());
  const seed = turn.questionId.charCodeAt(0) + turn.questionId.charCodeAt(1);
  const shuffled = [...wrong].sort(
    (a, b) => ((a.charCodeAt(0) + seed) % 7) - ((b.charCodeAt(0) + seed) % 7),
  );
  const hiddenKeys = shuffled.slice(0, 2);

  const remaining = await prisma.$transaction(async (tx) => {
    const claimed = await tx.user.updateMany({
      where: { id: opts.userId, cardEliminate: { gte: 1 } },
      data: { cardEliminate: { decrement: 1 } },
    });
    if (claimed.count === 0) {
      throw Object.assign(new Error("کارت حذف گزینه نداری"), { status: 400 });
    }
    await logLifelineEvent(tx, {
      userId: opts.userId,
      kind: "eliminate",
      action: "USE",
      qty: 1,
      matchId: opts.matchId,
      meta: { questionIndex: opts.questionIndex, hiddenKeys },
    });
    const user = await tx.user.findUnique({
      where: { id: opts.userId },
      select: { cardEliminate: true },
    });
    return user?.cardEliminate ?? 0;
  });

  return { hiddenKeys, remaining };
}

/**
 * Consume skip card: mark turn answered as SKIP (not correct), advance.
 */
export async function useSkipLifeline(opts: {
  userId: string;
  matchId: string;
  questionIndex: number;
}): Promise<{
  remaining: number;
  score: number;
  done: boolean;
  lastQuestion: boolean;
}> {
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: { where: { userId: opts.userId, seat: 0 } },
    },
  });
  if (!match || match.kind !== "SOLO" || match.players.length === 0) {
    throw Object.assign(new Error("مچ پیدا نشد"), { status: 404 });
  }
  if (match.status !== "PLAYING") {
    throw Object.assign(new Error("مچ تمام شده"), { status: 400 });
  }

  const player = match.players[0]!;
  const turn = await prisma.matchTurn.findUnique({
    where: {
      matchId_seat_questionIndex: {
        matchId: opts.matchId,
        seat: 0,
        questionIndex: opts.questionIndex,
      },
    },
  });
  if (!turn || turn.answeredAt) {
    throw Object.assign(new Error("سؤال قابل رد نیست"), { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const spent = await tx.user.updateMany({
      where: { id: opts.userId, cardSkip: { gte: 1 } },
      data: { cardSkip: { decrement: 1 } },
    });
    if (spent.count === 0) {
      throw Object.assign(new Error("کارت رد سؤال نداری"), { status: 400 });
    }

    const claimed = await tx.matchTurn.updateMany({
      where: { id: turn.id, answeredAt: null },
      data: {
        selectedKey: "SKIP",
        isCorrect: false,
        answeredAt: new Date(),
      },
    });
    if (claimed.count === 0) {
      await tx.user.update({
        where: { id: opts.userId },
        data: { cardSkip: { increment: 1 } },
      });
      throw Object.assign(new Error("سؤال قبلاً پاسخ داده شده"), { status: 400 });
    }

    await logLifelineEvent(tx, {
      userId: opts.userId,
      kind: "skip",
      action: "USE",
      qty: 1,
      matchId: opts.matchId,
      meta: { questionIndex: opts.questionIndex },
    });

    const answeredCount = await tx.matchTurn.count({
      where: { matchId: opts.matchId, seat: 0, answeredAt: { not: null } },
    });
    const user = await tx.user.findUnique({
      where: { id: opts.userId },
      select: { cardSkip: true },
    });
    return {
      remaining: user?.cardSkip ?? 0,
      score: player.score,
      lastQuestion: answeredCount >= match.questionCount,
    };
  });

  return {
    remaining: result.remaining,
    score: result.score,
    done: result.lastQuestion,
    lastQuestion: result.lastQuestion,
  };
}

export function parseLifelineKind(raw: unknown): LifelineKind | null {
  if (raw === "skip" || raw === "eliminate" || raw === "extra_life") return raw;
  return null;
}

export type ShopAdminSettings = {
  shopEnabled: boolean;
  shopSkipCoinCost: number;
  shopEliminateCoinCost: number;
  shopExtraLifeCoinCost: number;
  shopStarterSkip: number;
  shopStarterEliminate: number;
  shopStarterExtraLife: number;
};

export type ShopKindStats = {
  kind: LifelineKind;
  titleFa: string;
  coinCost: number;
  buyable: boolean;
  bought: number;
  used: number;
  coinRevenue: number;
  inventoryHeld: number;
  holders: number;
  useRate: number;
};

export type ShopAdminReport = {
  settings: ShopAdminSettings;
  summary: {
    buyers: number;
    users: number;
    purchases: number;
    uses: number;
    coinRevenue: number;
    inventoryHeld: number;
    useRate: number;
    windowDays: number;
  };
  byKind: ShopKindStats[];
  daily: Array<{
    day: string;
    buys: number;
    uses: number;
    coin: number;
  }>;
  recent: Array<{
    id: string;
    kind: string;
    action: string;
    qty: number;
    coinSpent: number;
    createdAt: string;
    displayName: string;
    phone: string;
  }>;
};

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

type EventAggRow = {
  kind: string;
  action: string;
  _sum: { qty: number | null; coinSpent: number | null };
};

type RecentEventRow = {
  id: string;
  kind: string;
  action: string;
  qty: number;
  coinSpent: number;
  createdAt: Date;
  user: { displayName: string; phone: string };
};

type DailyEventRow = {
  action: string;
  qty: number;
  coinSpent: number;
  createdAt: Date;
};

/** Avoid crash when HMR left a Prisma client without ShopLifelineEvent. */
function shopEventDelegate() {
  const bag = prisma as unknown as Record<string, unknown>;
  const delegate = bag.shopLifelineEvent as
    | {
        groupBy: (args: unknown) => Promise<EventAggRow[]>;
        findMany: (args: unknown) => Promise<unknown>;
      }
    | undefined;
  return delegate && typeof delegate.groupBy === "function" ? delegate : null;
}

export async function getShopAdminReport(windowDays = 30): Promise<ShopAdminReport> {
  const days = Math.max(1, Math.min(90, Math.floor(windowDays)));
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const cfg = await getGameConfig();
  const prices = shopPricesFromConfig(cfg);
  const enabled = shopEnabledFromConfig(cfg);
  const events = shopEventDelegate();

  const emptyAgg: EventAggRow[] = [];
  const emptyBuyers: { userId: string }[] = [];
  const emptyRecent: RecentEventRow[] = [];
  const emptyDaily: DailyEventRow[] = [];

  const [agg, inventory, buyers, users, recentRaw, dailyRaw, holders] = await Promise.all([
    events
      ? events.groupBy({
          by: ["kind", "action"],
          where: { createdAt: { gte: since } },
          _sum: { qty: true, coinSpent: true },
          _count: { _all: true },
        })
      : Promise.resolve(emptyAgg),
    prisma.user.aggregate({
      _sum: {
        cardSkip: true,
        cardEliminate: true,
        cardExtraLife: true,
      },
      _count: {
        _all: true,
      },
    }),
    events
      ? (events.findMany({
          where: { action: "BUY", createdAt: { gte: since } },
          distinct: ["userId"],
          select: { userId: true },
        }) as Promise<{ userId: string }[]>)
      : Promise.resolve(emptyBuyers),
    prisma.user.count({ where: { isActive: true } }),
    events
      ? (events.findMany({
          where: { createdAt: { gte: since } },
          orderBy: { createdAt: "desc" },
          take: 40,
          include: {
            user: { select: { displayName: true, phone: true } },
          },
        }) as Promise<RecentEventRow[]>)
      : Promise.resolve(emptyRecent),
    events
      ? (events.findMany({
          where: { createdAt: { gte: since }, action: { in: ["BUY", "USE"] } },
          select: { action: true, qty: true, coinSpent: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        }) as Promise<DailyEventRow[]>)
      : Promise.resolve(emptyDaily),
    Promise.all(
      (["cardSkip", "cardEliminate", "cardExtraLife"] as const).map((field) =>
        prisma.user.count({ where: { [field]: { gt: 0 } } }),
      ),
    ),
  ]);

  const byKindMap = new Map<string, { bought: number; used: number; coin: number }>();
  for (const kind of Object.keys(LIFELINE_META) as LifelineKind[]) {
    byKindMap.set(kind, { bought: 0, used: 0, coin: 0 });
  }
  for (const row of agg as EventAggRow[]) {
    const bucket = byKindMap.get(row.kind) ?? { bought: 0, used: 0, coin: 0 };
    const qty = row._sum.qty ?? 0;
    if (row.action === "BUY") {
      bucket.bought += qty;
      bucket.coin += row._sum.coinSpent ?? 0;
    } else if (row.action === "USE") {
      bucket.used += qty;
    }
    byKindMap.set(row.kind, bucket);
  }

  const invHeld = {
    skip: inventory._sum.cardSkip ?? 0,
    eliminate: inventory._sum.cardEliminate ?? 0,
    extra_life: inventory._sum.cardExtraLife ?? 0,
  };

  const byKind: ShopKindStats[] = (Object.keys(LIFELINE_META) as LifelineKind[]).map(
    (kind, i) => {
      const row = byKindMap.get(kind)!;
      return {
        kind,
        titleFa: LIFELINE_META[kind].titleFa,
        coinCost: prices[kind].coin,
        buyable: enabled && prices[kind].coin > 0,
        bought: row.bought,
        used: row.used,
        coinRevenue: row.coin,
        inventoryHeld: invHeld[kind],
        holders: holders[i] ?? 0,
        useRate: row.bought > 0 ? Math.round((row.used / row.bought) * 1000) / 10 : 0,
      };
    },
  );

  const dailyMap = new Map<string, { buys: number; uses: number; coin: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    dailyMap.set(dayKey(d), { buys: 0, uses: 0, coin: 0 });
  }
  for (const ev of dailyRaw as DailyEventRow[]) {
    const key = dayKey(ev.createdAt);
    const bucket = dailyMap.get(key);
    if (!bucket) continue;
    if (ev.action === "BUY") {
      bucket.buys += ev.qty;
      bucket.coin += ev.coinSpent;
    } else if (ev.action === "USE") {
      bucket.uses += ev.qty;
    }
  }

  const purchases = byKind.reduce((s, k) => s + k.bought, 0);
  const uses = byKind.reduce((s, k) => s + k.used, 0);
  const coinRevenue = byKind.reduce((s, k) => s + k.coinRevenue, 0);
  const inventoryHeld = byKind.reduce((s, k) => s + k.inventoryHeld, 0);

  return {
    settings: {
      shopEnabled: enabled,
      shopSkipCoinCost: prices.skip.coin,
      shopEliminateCoinCost: prices.eliminate.coin,
      shopExtraLifeCoinCost: prices.extra_life.coin,
      shopStarterSkip: cfg.shopStarterSkip ?? 1,
      shopStarterEliminate: cfg.shopStarterEliminate ?? 1,
      shopStarterExtraLife: cfg.shopStarterExtraLife ?? 0,
    },
    summary: {
      buyers: buyers.length,
      users,
      purchases,
      uses,
      coinRevenue,
      inventoryHeld,
      useRate: purchases > 0 ? Math.round((uses / purchases) * 1000) / 10 : 0,
      windowDays: days,
    },
    byKind,
    daily: [...dailyMap.entries()].map(([day, v]) => ({ day, ...v })),
    recent: (recentRaw as RecentEventRow[]).map((ev) => ({
      id: ev.id,
      kind: ev.kind,
      action: ev.action,
      qty: ev.qty,
      coinSpent: ev.coinSpent,
      createdAt: ev.createdAt.toISOString(),
      displayName: ev.user.displayName,
      phone: ev.user.phone,
    })),
  };
}

export async function updateShopAdminSettings(
  patch: Partial<ShopAdminSettings>,
): Promise<ShopAdminSettings> {
  const data: Prisma.GameConfigUpdateInput = {};
  if (typeof patch.shopEnabled === "boolean") data.shopEnabled = patch.shopEnabled;
  if (typeof patch.shopSkipCoinCost === "number") {
    data.shopSkipCoinCost = Math.max(0, Math.min(500, Math.floor(patch.shopSkipCoinCost)));
  }
  if (typeof patch.shopEliminateCoinCost === "number") {
    data.shopEliminateCoinCost = Math.max(
      0,
      Math.min(500, Math.floor(patch.shopEliminateCoinCost)),
    );
  }
  if (typeof patch.shopExtraLifeCoinCost === "number") {
    data.shopExtraLifeCoinCost = Math.max(
      0,
      Math.min(500, Math.floor(patch.shopExtraLifeCoinCost)),
    );
  }
  if (typeof patch.shopStarterSkip === "number") {
    data.shopStarterSkip = Math.max(0, Math.min(20, Math.floor(patch.shopStarterSkip)));
  }
  if (typeof patch.shopStarterEliminate === "number") {
    data.shopStarterEliminate = Math.max(
      0,
      Math.min(20, Math.floor(patch.shopStarterEliminate)),
    );
  }
  if (typeof patch.shopStarterExtraLife === "number") {
    data.shopStarterExtraLife = Math.max(
      0,
      Math.min(20, Math.floor(patch.shopStarterExtraLife)),
    );
  }

  const row = await prisma.gameConfig.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      otpDevCode: "123456",
      ...(typeof patch.shopEnabled === "boolean" ? { shopEnabled: patch.shopEnabled } : {}),
      ...(typeof patch.shopSkipCoinCost === "number"
        ? { shopSkipCoinCost: Math.max(0, Math.min(500, Math.floor(patch.shopSkipCoinCost))) }
        : {}),
      ...(typeof patch.shopEliminateCoinCost === "number"
        ? {
            shopEliminateCoinCost: Math.max(
              0,
              Math.min(500, Math.floor(patch.shopEliminateCoinCost)),
            ),
          }
        : {}),
      ...(typeof patch.shopExtraLifeCoinCost === "number"
        ? {
            shopExtraLifeCoinCost: Math.max(
              0,
              Math.min(500, Math.floor(patch.shopExtraLifeCoinCost)),
            ),
          }
        : {}),
      ...(typeof patch.shopStarterSkip === "number"
        ? { shopStarterSkip: Math.max(0, Math.min(20, Math.floor(patch.shopStarterSkip))) }
        : {}),
      ...(typeof patch.shopStarterEliminate === "number"
        ? {
            shopStarterEliminate: Math.max(
              0,
              Math.min(20, Math.floor(patch.shopStarterEliminate)),
            ),
          }
        : {}),
      ...(typeof patch.shopStarterExtraLife === "number"
        ? {
            shopStarterExtraLife: Math.max(
              0,
              Math.min(20, Math.floor(patch.shopStarterExtraLife)),
            ),
          }
        : {}),
    },
    update: data,
  });

  return {
    shopEnabled: row.shopEnabled !== false,
    shopSkipCoinCost: row.shopSkipCoinCost,
    shopEliminateCoinCost: row.shopEliminateCoinCost,
    shopExtraLifeCoinCost: row.shopExtraLifeCoinCost,
    shopStarterSkip: row.shopStarterSkip,
    shopStarterEliminate: row.shopStarterEliminate,
    shopStarterExtraLife: row.shopStarterExtraLife,
  };
}
