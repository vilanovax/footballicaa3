import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getGameConfig } from "@/lib/game-config";
import {
  GRID_DRY_LIMIT,
  GRID_GOAL_POINTS,
  asNames,
  asOwners,
  boardIsFull,
  normalizePlayerName,
  seatHasLine,
} from "@/lib/grid/names";

const EMPTY_OWNERS = [-1, -1, -1, -1, -1, -1, -1, -1, -1];
const EMPTY_NAMES = ["", "", "", "", "", "", "", "", ""];

export async function attachGridHandIfEnabled(opts: { matchId: string; locale: string }) {
  const config = await getGameConfig();
  if (!config.ticTacToeEnabled) return null;

  const boards = await prisma.ticTacToe.findMany({
    where: { isPublished: true, locale: opts.locale },
    select: { id: true },
    take: 30,
  });
  if (!boards.length) return null;
  const board = boards[Math.floor(Math.random() * boards.length)]!;

  return prisma.ticTacToeHand.create({
    data: {
      matchId: opts.matchId,
      boardId: board.id,
      status: "PENDING",
      nextSeat: 0,
      owners: EMPTY_OWNERS,
      claimedNames: EMPTY_NAMES,
    },
  });
}

/** Open the hand only when both seats are human. Bots skip it. */
export async function openPendingGridHand(
  tx: Prisma.TransactionClient,
  matchId: string,
  players: { isBot: boolean }[],
): Promise<boolean> {
  const hand = await tx.ticTacToeHand.findUnique({ where: { matchId } });
  if (!hand || hand.status !== "PENDING") return false;
  if (players.length < 2 || players.some((p) => p.isBot)) {
    await tx.ticTacToeHand.update({ where: { id: hand.id }, data: { status: "SKIPPED" } });
    return false;
  }
  await tx.ticTacToeHand.update({
    where: { id: hand.id },
    data: { status: "OPEN", nextSeat: 0, dryStreak: 0 },
  });
  await tx.match.updateMany({
    where: { id: matchId, status: { in: ["PLAYING", "YOUR_TURN", "WAITING"] } },
    data: { status: "PLAYING" },
  });
  return true;
}

export async function skipPendingGridHand(tx: Prisma.TransactionClient, matchId: string) {
  await tx.ticTacToeHand.updateMany({
    where: { matchId, status: "PENDING" },
    data: { status: "SKIPPED" },
  });
}

export type GridPublicCell = {
  index: number;
  row: string;
  col: string;
  owner: number;
  name: string;
};

export type GridPublicView = {
  status: "OPEN" | "SCORED";
  yourSeat: number;
  yourTurn: boolean;
  dryStreak: number;
  dryLimit: number;
  goalSeat: number | null;
  rows: string[];
  cols: string[];
  cells: GridPublicCell[];
  recent: { seat: number; cellIndex: number; rawName: string; accepted: boolean }[];
};

export async function loadGridPublic(
  matchId: string,
  yourSeat: number,
): Promise<GridPublicView | null> {
  const hand = await prisma.ticTacToeHand.findUnique({
    where: { matchId },
    include: {
      board: { select: { rowLabels: true, colLabels: true } },
      moves: { orderBy: { createdAt: "desc" }, take: 6 },
    },
  });
  if (!hand || (hand.status !== "OPEN" && hand.status !== "SCORED")) return null;
  const owners = asOwners(hand.owners);
  const names = asNames(hand.claimedNames);
  const rows = hand.board.rowLabels;
  const cols = hand.board.colLabels;
  return {
    status: hand.status,
    yourSeat,
    yourTurn: hand.status === "OPEN" && hand.nextSeat === yourSeat,
    dryStreak: hand.dryStreak,
    dryLimit: GRID_DRY_LIMIT,
    goalSeat: hand.goalSeat,
    rows,
    cols,
    cells: owners.map((owner, index) => ({
      index,
      row: rows[Math.floor(index / 3)] ?? "",
      col: cols[index % 3] ?? "",
      owner,
      name: names[index] ?? "",
    })),
    recent: hand.moves
      .slice()
      .reverse()
      .map((m) => ({
        seat: m.seat,
        cellIndex: m.cellIndex,
        rawName: m.rawName,
        accepted: m.accepted,
      })),
  };
}

export async function submitGridMove(opts: {
  matchId: string;
  userId: string;
  cellIndex: number;
  rawName: string;
}): Promise<{
  accepted: boolean;
  call: string;
  yourTurn: boolean;
  completed: boolean;
  score: number;
  grid: GridPublicView | null;
}> {
  const cellIndex = opts.cellIndex;
  const rawName = opts.rawName.trim();
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex > 8) {
    throw Object.assign(new Error("خانه نامعتبر است"), { status: 400 });
  }
  if (!rawName) {
    throw Object.assign(new Error("نام فوتبالیست را بنویس"), { status: 400 });
  }

  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: { players: true, ticTacToeHand: true },
  });
  if (!match || (match.kind !== "FRIENDLY_DUEL" && match.kind !== "RANKED_DUEL")) {
    throw Object.assign(new Error("دوئل پیدا نشد"), { status: 404 });
  }
  const me = match.players.find((p) => p.userId === opts.userId);
  if (!me) throw Object.assign(new Error("دسترسی نداری"), { status: 403 });
  const hand = match.ticTacToeHand;
  if (!hand || hand.status !== "OPEN") {
    throw Object.assign(new Error("الان دست جدول باز نیست"), { status: 400 });
  }
  if (hand.nextSeat !== me.seat) {
    throw Object.assign(new Error("نوبت حریف است"), { status: 400 });
  }

  const norm = normalizePlayerName(rawName);
  const cell = await prisma.ticTacToeCell.findUnique({
    where: { boardId_index: { boardId: hand.boardId, index: cellIndex } },
    include: { answers: true },
  });
  if (!cell) throw Object.assign(new Error("خانه جدول پیدا نشد"), { status: 500 });

  const owners = asOwners(hand.owners);
  if (owners[cellIndex] !== -1) {
    throw Object.assign(new Error("این خانه قبلاً گرفته شده"), { status: 400 });
  }

  const known = cell.answers.some((a) => a.lookupKeys.includes(norm));
  const duplicate = hand.usedNormalized.includes(norm);
  const accepted = known && !duplicate;

  let call = "این نام برای این خانه نیست";
  if (duplicate) call = "این نام قبلاً در مسابقه آمده";
  else if (accepted) call = "خانه مال تو شد";

  const nextOwners = owners.slice();
  const nextNames = asNames(hand.claimedNames);
  const used = hand.usedNormalized.slice();
  let dry = hand.dryStreak;
  let status = hand.status;
  let goalSeat: number | null = null;
  const nextSeat = me.seat === 0 ? 1 : 0;

  if (accepted) {
    nextOwners[cellIndex] = me.seat;
    nextNames[cellIndex] = rawName;
    used.push(norm);
    dry = 0;
    if (seatHasLine(nextOwners, me.seat)) {
      status = "SCORED";
      goalSeat = me.seat;
      call = "سه خانه؛ گل این دست برای تو";
    } else if (boardIsFull(nextOwners)) {
      status = "SCORED";
      goalSeat = null;
      call = "جدول پر شد؛ این دست مساوی است";
    }
  } else {
    dry += 1;
    if (dry >= GRID_DRY_LIMIT) {
      status = "SCORED";
      goalSeat = null;
      call = "چهار نوبت بدون تصاحب؛ این دست مساوی است";
    }
  }

  const claimed = await prisma.$transaction(async (tx) => {
    const updated = await tx.ticTacToeHand.updateMany({
      where: { id: hand.id, status: "OPEN", nextSeat: me.seat },
      data: {
        owners: nextOwners,
        claimedNames: nextNames,
        usedNormalized: used,
        dryStreak: dry,
        status,
        nextSeat: status === "OPEN" ? nextSeat : hand.nextSeat,
        goalSeat,
      },
    });
    if (updated.count === 0) return false;
    await tx.ticTacToeMove.create({
      data: {
        handId: hand.id,
        seat: me.seat,
        cellIndex,
        rawName,
        accepted,
      },
    });
    if (status === "SCORED" && goalSeat !== null) {
      await tx.matchPlayer.update({
        where: { matchId_seat: { matchId: match.id, seat: goalSeat } },
        data: { score: { increment: GRID_GOAL_POINTS } },
      });
    }
    return true;
  });

  if (!claimed) {
    throw Object.assign(new Error("نوبت عوض شده"), { status: 409 });
  }

  let completed = false;
  if (status === "SCORED") {
    const { finalizeClassicDuel } = await import("@/lib/duel/service");
    completed = await finalizeClassicDuel(match.id, opts.userId);
  }

  const meAfter = await prisma.matchPlayer.findUnique({
    where: { matchId_seat: { matchId: match.id, seat: me.seat } },
    select: { score: true },
  });
  const grid = await loadGridPublic(match.id, me.seat);

  return {
    accepted,
    call,
    yourTurn: status === "OPEN" && nextSeat === me.seat,
    completed,
    score: meAfter?.score ?? me.score,
    grid,
  };
}
