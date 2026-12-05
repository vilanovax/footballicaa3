import { prisma } from "@/lib/db";
import { getGameConfig } from "@/lib/game-config";
import {
  getVaultTierFromList,
  mergeVaultTiers,
  parseVaultTiersJson,
  type VaultTier,
} from "@/lib/vault";

export type VaultSnapshot = {
  money: number;
  vaultStored: number;
  vaultLevel: number;
  capacity: number;
  freeSpace: number;
  tier: VaultTier;
  nextTier: VaultTier | null;
  tiers: VaultTier[];
};

async function loadTiers(): Promise<VaultTier[]> {
  const cfg = await getGameConfig();
  return mergeVaultTiers(parseVaultTiersJson(cfg.vaultTiers));
}

function clampLevel(level: number, tiers: VaultTier[]) {
  const max = tiers[tiers.length - 1]?.level ?? 5;
  return Math.min(max, Math.max(1, Math.floor(level) || 1));
}

function snapshotFrom(
  user: { money: number; vaultStored: number; vaultLevel: number },
  tiers: VaultTier[],
): VaultSnapshot {
  const vaultLevel = clampLevel(user.vaultLevel, tiers);
  const tier = getVaultTierFromList(tiers, vaultLevel);
  const vaultStored = Math.max(0, Math.min(user.vaultStored, tier.capacity));
  const nextTier = tiers.find((t) => t.level === vaultLevel + 1) ?? null;
  return {
    money: Math.max(0, user.money),
    vaultStored,
    vaultLevel,
    capacity: tier.capacity,
    freeSpace: Math.max(0, tier.capacity - vaultStored),
    tier,
    nextTier,
    tiers,
  };
}

export async function getVaultSnapshot(userId: string): Promise<VaultSnapshot> {
  const [tiers, user] = await Promise.all([
    loadTiers(),
    prisma.user.findUnique({
      where: { id: userId },
      select: { money: true, vaultStored: true, vaultLevel: true },
    }),
  ]);
  if (!user) {
    throw Object.assign(new Error("کاربر پیدا نشد"), { status: 404 });
  }

  const snap = snapshotFrom(user, tiers);
  // Heal overflow if admin lowered capacity
  if (snap.vaultStored !== user.vaultStored || snap.vaultLevel !== user.vaultLevel) {
    await prisma.user.update({
      where: { id: userId },
      data: { vaultStored: snap.vaultStored, vaultLevel: snap.vaultLevel },
    });
  }
  return snap;
}

export async function depositToVault(
  userId: string,
  amount: number | "all",
): Promise<VaultSnapshot & { moved: number }> {
  const tiers = await loadTiers();

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { money: true, vaultStored: true, vaultLevel: true },
    });
    if (!user) {
      throw Object.assign(new Error("کاربر پیدا نشد"), { status: 404 });
    }

    const level = clampLevel(user.vaultLevel, tiers);
    const tier = getVaultTierFromList(tiers, level);
    const stored = Math.max(0, Math.min(user.vaultStored, tier.capacity));
    const free = Math.max(0, tier.capacity - stored);
    if (free <= 0) {
      throw Object.assign(new Error("گاوصندوق پر است — ارتقا بده"), { status: 400 });
    }
    if (user.money <= 0) {
      throw Object.assign(new Error("پول نقد نداری"), { status: 400 });
    }

    const requested =
      amount === "all"
        ? user.money
        : Math.floor(Number(amount));
    if (!Number.isFinite(requested) || requested <= 0) {
      throw Object.assign(new Error("مبلغ واریز نامعتبر است"), { status: 400 });
    }

    const moved = Math.min(requested, user.money, free);
    if (moved <= 0) {
      throw Object.assign(new Error("چیزی برای واریز نیست"), { status: 400 });
    }

    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        money: { decrement: moved },
        vaultStored: stored + moved,
        vaultLevel: level,
      },
      select: { money: true, vaultStored: true, vaultLevel: true },
    });

    return { moved, snap: snapshotFrom(updated, tiers) };
  });

  return { ...result.snap, moved: result.moved };
}

export async function withdrawFromVault(
  userId: string,
  amount: number | "all",
): Promise<VaultSnapshot & { moved: number }> {
  const tiers = await loadTiers();

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { money: true, vaultStored: true, vaultLevel: true },
    });
    if (!user) {
      throw Object.assign(new Error("کاربر پیدا نشد"), { status: 404 });
    }

    const level = clampLevel(user.vaultLevel, tiers);
    const stored = Math.max(0, user.vaultStored);
    if (stored <= 0) {
      throw Object.assign(new Error("داخل صندوق چیزی نیست"), { status: 400 });
    }

    const requested =
      amount === "all"
        ? stored
        : Math.floor(Number(amount));
    if (!Number.isFinite(requested) || requested <= 0) {
      throw Object.assign(new Error("مبلغ برداشت نامعتبر است"), { status: 400 });
    }

    const moved = Math.min(requested, stored);
    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        money: { increment: moved },
        vaultStored: stored - moved,
        vaultLevel: level,
      },
      select: { money: true, vaultStored: true, vaultLevel: true },
    });

    return { moved, snap: snapshotFrom(updated, tiers) };
  });

  return { ...result.snap, moved: result.moved };
}

export async function upgradeVault(
  userId: string,
): Promise<VaultSnapshot & { paid: number }> {
  const tiers = await loadTiers();

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { money: true, vaultStored: true, vaultLevel: true },
    });
    if (!user) {
      throw Object.assign(new Error("کاربر پیدا نشد"), { status: 404 });
    }

    const level = clampLevel(user.vaultLevel, tiers);
    const next = tiers.find((t) => t.level === level + 1) ?? null;
    if (!next) {
      throw Object.assign(new Error("حداکثر سطح گاوصندوق"), { status: 400 });
    }

    const cost = next.upgradeCost;
    if (user.money < cost) {
      throw Object.assign(
        new Error(`${(cost - user.money).toLocaleString("en-US")} Money دیگر لازم است`),
        { status: 400 },
      );
    }

    const currentTier = getVaultTierFromList(tiers, level);
    const stored = Math.max(0, Math.min(user.vaultStored, currentTier.capacity));

    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        money: { decrement: cost },
        vaultLevel: next.level,
        vaultStored: Math.min(stored, next.capacity),
      },
      select: { money: true, vaultStored: true, vaultLevel: true },
    });

    return { paid: cost, snap: snapshotFrom(updated, tiers) };
  });

  return { ...result.snap, paid: result.paid };
}
