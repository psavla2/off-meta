import type { Answer, AnswerTier } from "../packs/types";
import { FAME_TO_TIER } from "../packs/types";
import { tierFromPercentage, MIN_PLAYERS_FOR_LIVE } from "./tiers";

interface PickData {
  answerPlayerCount: number;
  totalPlayers: number;
}

/**
 * Determine the tier for a given answer.
 *
 * - If we have >= 15 total players, use live percentage-based tiers
 * - Otherwise, fall back to the hand-set fame value
 */
export function getAnswerTier(
  answer: Answer,
  pickData: PickData | null
): AnswerTier {
  // Live scoring if enough data
  if (pickData && pickData.totalPlayers >= MIN_PLAYERS_FOR_LIVE) {
    return tierFromPercentage(
      pickData.answerPlayerCount,
      pickData.totalPlayers
    );
  }

  // Fallback to fame
  return FAME_TO_TIER[answer.fame] ?? "iron";
}
