import { prisma } from "@/lib/db";
import { toClientQuestion, type PlayableQuestion } from "@/lib/content";
import { isClubRule, parseClubKhan } from "@/lib/club-path";
import { getGameConfig } from "@/lib/game-config";
import { SOLO_MODE_META, type SoloContentMode } from "@/lib/modes";
import { finishSoloMatch } from "@/lib/solo-finish";
import { isVisionRule, VISION_MODE_META, type VisionMode } from "@/lib/vision";

const QUESTION_SELECT = {
  id: true,
  key: true,
  promptFa: true,
  optionA: true,
  optionB: true,
  optionC: true,
  optionD: true,
  difficulty: true,
  template: true,
  payload: true,
  categories: {
    select: {
      category: {
        select: { slug: true, titleFa: true, scope: true, sortOrder: true },
      },
    },
    orderBy: { category: { sortOrder: "asc" as const } },
  },
};

function modeFromRule(rule: string): SoloContentMode | null {
  if (isClubRule(rule) || rule.startsWith("classic")) return "classic";
  const hit = (Object.keys(SOLO_MODE_META) as SoloContentMode[]).find(
    (mode) => SOLO_MODE_META[mode].ruleVersion === rule,
  );
  return hit ?? null;
}

async function loadQuestionsByIds(ids: string[]): Promise<PlayableQuestion[]> {
  const rows = await prisma.question.findMany({
    where: { id: { in: ids } },
    select: QUESTION_SELECT,
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row) throw Object.assign(new Error("بانک سؤال ناقص"), { status: 500 });
    return row;
  });
}

export async function resumeSoloMatch(opts: { userId: string; matchId: string }) {
  const match = await prisma.match.findUnique({
    where: { id: opts.matchId },
    include: {
      players: { where: { userId: opts.userId, seat: 0 } },
      turns: { where: { seat: 0 }, orderBy: { questionIndex: "asc" } },
    },
  });
  if (!match || match.kind !== "SOLO" || match.players.length === 0) {
    throw Object.assign(new Error("مچ پیدا نشد"), { status: 404 });
  }
  if (match.ruleVersion.startsWith("daily") || match.ruleVersion.startsWith("weekly")) {
    throw Object.assign(new Error("این مچ از مسیر خودش ادامه پیدا می‌کند"), { status: 400 });
  }

  const player = match.players[0]!;
  if (match.status === "COMPLETED" || player.finished) {
    return {
      completed: true as const,
      matchId: match.id,
      score: player.score,
    };
  }
  if (match.status !== "PLAYING") {
    throw Object.assign(new Error("این مچ قابل ادامه نیست"), { status: 409 });
  }

  const mode = modeFromRule(match.ruleVersion);
  if (!mode) {
    throw Object.assign(new Error("مود این مچ شناخته نشد"), { status: 400 });
  }
  const meta = SOLO_MODE_META[mode];
  const vision = isVisionRule(match.ruleVersion)
    ? VISION_MODE_META[mode as VisionMode]
    : null;

  if (vision?.timerMode === "session" && vision.sessionSeconds) {
    const elapsed = Date.now() - match.createdAt.getTime();
    if (elapsed > (vision.sessionSeconds + 10) * 1000) {
      const finished = await finishSoloMatch({ userId: opts.userId, matchId: match.id });
      return {
        completed: true as const,
        matchId: match.id,
        score: finished.score,
      };
    }
  }

  const answered = match.turns.filter((turn) => turn.answeredAt).length;
  if (answered >= match.turns.length) {
    const finished = await finishSoloMatch({ userId: opts.userId, matchId: match.id });
    return {
      completed: true as const,
      matchId: match.id,
      score: finished.score,
    };
  }

  const playable = await loadQuestionsByIds(match.turns.map((turn) => turn.questionId));
  const wrongCount = match.turns.filter((turn) => turn.answeredAt && turn.isCorrect === false).length;
  const clubPath = isClubRule(match.ruleVersion);
  const gameConfig = clubPath || vision?.lives ? await getGameConfig() : null;
  const clubMaxWrongs = Math.max(1, Math.min(10, gameConfig?.clubMaxWrongs || 3));
  const maxLives = clubPath ? clubMaxWrongs : (vision?.lives ?? null);
  const sessionSeconds = vision?.sessionSeconds ?? null;
  const sessionLeft =
    sessionSeconds != null
      ? Math.max(0, sessionSeconds - Math.floor((Date.now() - match.createdAt.getTime()) / 1000))
      : null;

  const inventory = await prisma.user.findUnique({
    where: { id: opts.userId },
    select: { cardSkip: true, cardEliminate: true, cardExtraLife: true },
  });

  return {
    completed: false as const,
    matchId: match.id,
    mode,
    ruleVersion: match.ruleVersion,
    clubPath,
    clubKhan: clubPath ? (parseClubKhan(match.ruleVersion) ?? 1) : null,
    questionCount: match.questionCount,
    secondsPerQuestion: vision ? vision.defaultSeconds : meta.defaultSeconds,
    timerMode: vision?.timerMode ?? "question",
    sessionSeconds,
    sessionLeft,
    lives: maxLives != null ? Math.max(0, maxLives - wrongCount) : null,
    maxLives,
    nextIndex: answered,
    score: player.score,
    correctCount: match.turns.filter((turn) => turn.isCorrect).length,
    lifelines: {
      skip: inventory?.cardSkip ?? 0,
      eliminate: inventory?.cardEliminate ?? 0,
      extraLife: inventory?.cardExtraLife ?? 0,
    },
    questions: playable.map((question, index) =>
      toClientQuestion(question, index, { includeSvg: index === answered }),
    ),
  };
}
