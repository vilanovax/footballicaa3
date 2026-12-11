import type { MatchKind, MatchStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getGameConfig } from "@/lib/game-config";
import { pickActiveBotPersona, resolveBotLabel } from "@/lib/bot-persona";
import {
  pickBotTierKnobs,
  selectBotTier,
  type BotTierId,
} from "@/lib/bot-tiers";
import { invalidateMyDuelsCache } from "@/lib/duel/cache";
import {
  ACTIVE_DUEL_STATUSES,
  canUseBot,
  isDuelKind,
  maxActiveDuelsForLevel,
  nextStatus,
} from "@/lib/duel/transitions";
import { mysteryTables } from "./db";
import {
  assertMysteryDuelEnabled,
  freshSeatProgress,
  pickMysteryPuzzlePool,
  pickRandom,
  settleMysteryDuel,
  simulateMysteryBotProgress,
} from "./engine";
import { isHandStatesV2 } from "./hand-state";
import {
  MYSTERY_PUZZLES_PER_MATCH,
  MYSTERY_RULE,
  type MysteryHandStatesV2,
} from "./types";

function randomInviteCode(len = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]!;
  }
  return out;
}

async function allocateInviteCode() {
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = randomInviteCode(6);
    const hit = await prisma.match.findUnique({
      where: { inviteCode: code },
      select: { id: true },
    });
    if (!hit) return code;
  }
  throw Object.assign(new Error("ساخت کد دعوت ناموفق"), { status: 500 });
}

async function countActiveDuels(userId: string) {
  return prisma.matchPlayer.count({
    where: {
      userId,
      match: {
        kind: { in: ["FRIENDLY_DUEL", "RANKED_DUEL"] },
        status: { in: [...ACTIVE_DUEL_STATUSES] },
      },
    },
  });
}

async function expireMatch(matchId: string, from: MatchStatus) {
  const to = nextStatus(from, { type: "EXPIRE" });
  await prisma.match.updateMany({
    where: { id: matchId, status: from },
    data: { status: to },
  });
  return to;
}

async function loadPuzzleVersions(ids: string[]) {
  const { mysteryPuzzle } = mysteryTables();
  const rows = await mysteryPuzzle.findMany({
    where: { id: { in: ids } },
    select: { id: true, version: true },
  });
  return new Map(rows.map((r) => [r.id, r.version]));
}

export async function createMysteryDuel(opts: {
  hostUserId: string;
  hostLevel: number;
  kind: MatchKind;
  isPrivate?: boolean;
  categorySlug?: string;
  difficulty?: string;
}) {
  if (!isDuelKind(opts.kind)) {
    throw Object.assign(new Error("نوع مچ دوئل نیست"), { status: 400 });
  }
  if (opts.kind === "RANKED_DUEL" && opts.isPrivate === true) {
    throw Object.assign(new Error("رتبه‌ای خصوصی نیست — دوستانه را انتخاب کن"), {
      status: 400,
    });
  }

  const config = await assertMysteryDuelEnabled();
  invalidateMyDuelsCache(opts.hostUserId);

  const game = await getGameConfig();
  const cap = maxActiveDuelsForLevel(opts.hostLevel, game);
  const active = await countActiveDuels(opts.hostUserId);
  if (active >= cap) {
    throw Object.assign(new Error(`سقف دوئل فعال (${cap}) پر است`), { status: 400 });
  }

  const privateMatch = opts.kind !== "RANKED_DUEL" && opts.isPrivate === true;
  const unique = await pickMysteryPuzzlePool({
    categorySlug: opts.categorySlug,
    difficulty: opts.difficulty,
  });
  if (unique.length < 1) {
    throw Object.assign(new Error("معمای منتشرشده‌ای برای این فیلتر نیست"), {
      status: 400,
    });
  }

  const count = Math.min(MYSTERY_PUZZLES_PER_MATCH, unique.length);
  const picked = pickRandom(unique, count);
  const seat0 = freshSeatProgress(picked);
  const statesV2: MysteryHandStatesV2 = {
    v: 2,
    bySeat: { "0": seat0 },
  };

  const deadlineHours = game.secondPlayerDeadlineHours;
  const deadlineAt = new Date(Date.now() + deadlineHours * 60 * 60 * 1000);
  const playing = nextStatus("CREATED", { type: "START_PLAYING" });
  const inviteCode = await allocateInviteCode();

  const match = await prisma.match.create({
    data: {
      kind: opts.kind,
      status: playing,
      ruleVersion: MYSTERY_RULE,
      questionCount: count,
      deadlineAt,
      isBotMatch: false,
      isPrivate: privateMatch,
      inviteCode,
      players: {
        create: {
          userId: opts.hostUserId,
          seat: 0,
          isBot: false,
        },
      },
      mysteryHand: {
        create: {
          puzzleIds: picked.map((p) => p.id),
          currentIndex: 0,
          status: "PLAYING",
          states: statesV2,
          totalScore: 0,
        },
      },
    },
    include: { mysteryHand: true, players: true },
  });

  return {
    match,
    deadlineHours,
    seat: 0,
    inviteCode: match.inviteCode,
    isPrivate: match.isPrivate,
    ruleVersion: match.ruleVersion,
    questionCount: count,
    handId: match.mysteryHand!.id,
    wrongPenalty: config.mysteryWrongPenalty,
  };
}

export async function acceptMysteryDuel(opts: {
  matchId: string;
  guestUserId: string;
  guestLevel: number;
}) {
  await assertMysteryDuelEnabled();
  invalidateMyDuelsCache(opts.guestUserId);

  const game = await getGameConfig();
  const cap = maxActiveDuelsForLevel(opts.guestLevel, game);
  const active = await countActiveDuels(opts.guestUserId);
  if (active >= cap) {
    throw Object.assign(new Error(`سقف دوئل فعال (${cap}) پر است`), { status: 400 });
  }

  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: { players: true, mysteryHand: true },
  });

  if (!match || !isDuelKind(match.kind) || match.ruleVersion !== MYSTERY_RULE) {
    throw Object.assign(new Error("دوئل پیدا نشد"), { status: 404 });
  }
  if (match.status !== "WAITING") {
    throw Object.assign(
      new Error(
        match.status === "PLAYING" || match.status === "YOUR_TURN"
          ? "اول باید نفر اول تمام کند"
          : "این دعوت قابل پذیرش نیست",
      ),
      { status: 400 },
    );
  }
  if (match.deadlineAt && match.deadlineAt.getTime() < Date.now()) {
    await expireMatch(match.id, match.status);
    throw Object.assign(new Error("مهلت دعوت تمام شده"), { status: 410 });
  }
  if (match.players.some((p) => p.userId === opts.guestUserId)) {
    throw Object.assign(new Error("خودت عضو این دوئل هستی"), { status: 400 });
  }
  if (match.players.length >= 2 || match.players.some((p) => p.seat === 1)) {
    throw Object.assign(new Error("جای خالی نیست"), { status: 409 });
  }
  const host = match.players.find((p) => p.seat === 0);
  if (!host?.finished) {
    throw Object.assign(new Error("نفر اول هنوز تمام نکرده"), { status: 400 });
  }
  if (!match.mysteryHand || match.mysteryHand.puzzleIds.length < 1) {
    throw Object.assign(new Error("دست معما ناقص است"), { status: 500 });
  }

  const versions = await loadPuzzleVersions(match.mysteryHand.puzzleIds);
  const seat1 = freshSeatProgress(
    match.mysteryHand.puzzleIds.map((id) => ({
      id,
      version: versions.get(id) ?? 1,
    })),
  );

  const existing = isHandStatesV2(match.mysteryHand.states)
    ? match.mysteryHand.states
    : ({ v: 2, bySeat: {} } satisfies MysteryHandStatesV2);
  const nextStates: MysteryHandStatesV2 = {
    v: 2,
    bySeat: { ...existing.bySeat, "1": seat1 },
  };

  const playing = nextStatus(match.status, { type: "ACCEPT" });

  await prisma.$transaction(async (tx) => {
    await tx.matchPlayer.create({
      data: {
        matchId: match.id,
        userId: opts.guestUserId,
        seat: 1,
        isBot: false,
      },
    });
    await tx.mysteryHand.update({
      where: { id: match.mysteryHand!.id },
      data: {
        states: nextStates,
        status: "PLAYING",
      },
    });
    const statusUpdate = await tx.match.updateMany({
      where: { id: match.id, status: "WAITING" },
      data: { status: playing },
    });
    if (statusUpdate.count === 0) {
      throw Object.assign(new Error("وضعیت دوئل عوض شد"), { status: 409 });
    }
  });

  return {
    matchId: match.id,
    kind: match.kind,
    status: playing,
    ruleVersion: match.ruleVersion,
    questionCount: match.questionCount,
    seat: 1,
    inviteCode: match.inviteCode,
    isPrivate: match.isPrivate,
  };
}

export async function fillMysteryBot(opts: {
  matchId: string;
  hostUserId: string;
}) {
  const config = await getGameConfig();
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: { players: true, mysteryHand: true },
  });

  if (!match || !isDuelKind(match.kind) || match.ruleVersion !== MYSTERY_RULE) {
    throw Object.assign(new Error("دوئل پیدا نشد"), { status: 404 });
  }
  if (!canUseBot(match.kind, config.rankedBotEnabled)) {
    throw Object.assign(new Error("این مود جستجوی سریع ندارد"), { status: 400 });
  }
  if (match.status !== "WAITING") {
    throw Object.assign(new Error("فقط در انتظار حریف می‌توان جستجوی سریع زد"), {
      status: 400,
    });
  }
  if (match.deadlineAt && match.deadlineAt.getTime() < Date.now()) {
    await expireMatch(match.id, match.status);
    throw Object.assign(new Error("مهلت دعوت تمام شده"), { status: 410 });
  }

  const host = match.players.find((p) => p.seat === 0);
  if (!host || host.userId !== opts.hostUserId) {
    throw Object.assign(new Error("فقط میزبان می‌تواند جستجوی سریع بزند"), {
      status: 403,
    });
  }
  if (!host.finished) {
    throw Object.assign(new Error("اول باید تلاشت تمام شود"), { status: 400 });
  }
  if (match.players.some((p) => p.seat === 1)) {
    throw Object.assign(new Error("حریف از قبل نشسته"), { status: 409 });
  }
  if (!match.mysteryHand) {
    throw Object.assign(new Error("دست معما نیست"), { status: 404 });
  }

  const hostUser = await prisma.user.findUnique({
    where: { id: opts.hostUserId },
    select: { level: true, ratingClassic: true },
  });
  const knobs = pickBotTierKnobs(config);
  const botTier: BotTierId = selectBotTier(
    {
      level: hostUser?.level ?? 1,
      ratingClassic: hostUser?.ratingClassic ?? 1000,
    },
    knobs,
  );
  const persona = await pickActiveBotPersona(botTier);
  const accuracy =
    persona?.accuracyPct ??
    (botTier === "HARD"
      ? knobs.botHardAccuracyPct
      : botTier === "FAIR"
        ? knobs.botFairAccuracyPct
        : knobs.botEasyAccuracyPct);

  const versions = await loadPuzzleVersions(match.mysteryHand.puzzleIds);
  const botProgress = simulateMysteryBotProgress(
    match.mysteryHand.puzzleIds.map((id) => ({
      id,
      version: versions.get(id) ?? 1,
    })),
    accuracy,
    config.mysteryWrongPenalty,
  );

  const existing = isHandStatesV2(match.mysteryHand.states)
    ? match.mysteryHand.states
    : ({ v: 2, bySeat: {} } satisfies MysteryHandStatesV2);
  const nextStates: MysteryHandStatesV2 = {
    v: 2,
    bySeat: { ...existing.bySeat, "1": botProgress },
  };

  const label = resolveBotLabel({
    botTier,
    personaName: persona?.displayName,
  });

  await prisma.$transaction(async (tx) => {
    await tx.matchPlayer.create({
      data: {
        matchId: match.id,
        userId: null,
        seat: 1,
        isBot: true,
        botTier,
        botPersonaId: persona?.id ?? null,
        score: botProgress.totalScore,
        finished: true,
      },
    });
    await tx.mysteryHand.update({
      where: { id: match.mysteryHand!.id },
      data: {
        states: nextStates,
        status: "PLAYING",
      },
    });
    const done = await tx.match.updateMany({
      where: { id: match.id, status: "WAITING" },
      data: { status: "PLAYING", isBotMatch: true },
    });
    if (done.count === 0) {
      throw Object.assign(new Error("وضعیت دوئل عوض شد"), { status: 409 });
    }
  });

  const settled = await settleMysteryDuel({
    matchId: match.id,
    handId: match.mysteryHand.id,
    actorUserId: opts.hostUserId,
    ranked: false,
  });

  return {
    matchId: match.id,
    status: "COMPLETED" as const,
    isBotMatch: true,
    botTier,
    botPersonaId: persona?.id ?? null,
    botSlug: persona?.slug ?? null,
    botDisplayName: label,
    botAvatarKey: persona?.avatarKey ?? null,
    botAccuracyPct: accuracy,
    hostScore: host.score,
    botScore: botProgress.totalScore,
    rewards: settled.rewards,
    questionCount: match.questionCount,
    ruleVersion: match.ruleVersion,
  };
}
