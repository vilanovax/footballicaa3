export {
  ACTIVE_DUEL_STATUSES,
  TERMINAL_DUEL_STATUSES,
  assertTransition,
  canTransition,
  canUseBot,
  isActiveDuel,
  isDuelKind,
  isTerminal,
  maxActiveDuelsForLevel,
  nextStatus,
  type DuelEvent,
} from "./transitions";

export {
  acceptDuelInvite,
  countActiveDuels,
  createDuelInvite,
  declineOrCancelDuel,
  expireMatch,
  expireOverdueDuels,
  fillFriendlyBot,
  getDuelPlayState,
  joinDuelByInviteCode,
  joinOpenDuel,
  invalidateMyDuelsCache,
  listMyDuels,
  loadGameConfig,
  processDueFriendlyBots,
  scheduleDuelMaintenance,
  submitDuelAnswer,
  type ClientQuestion,
} from "./service";

export { HIGHER_RULE, isHigherSuddenRule } from "@/lib/modes";

export {
  createTacticalDuel,
  pickTacticalCategory,
  TACTICAL_RULE,
  isTacticalRule,
} from "./tactical";

export {
  createCategoryRivalDuel,
  pickCategoryRivalCategory,
  CATEGORY_RIVAL_RULE,
  isCategoryRivalRule,
} from "./category-rival";
