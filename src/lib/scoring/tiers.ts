import type { AnswerTier, Tier } from "../packs/types";
import { TIER_LP } from "../packs/types";

/** Minimum distinct players before live rarity kicks in */
export const MIN_PLAYERS_FOR_LIVE = 50;

/** Thresholds: percentage of players → tier (checked in order, first match wins) */
const LIVE_THRESHOLDS: { maxPct: number; tier: Tier }[] = [
  { maxPct: 0, tier: "challenger" },   // nobody else said it
  { maxPct: 0.5, tier: "master" },     // under 0.5%
  { maxPct: 2, tier: "diamond" },      // under 2%
  { maxPct: 5, tier: "gold" },         // under 5%
  { maxPct: 10, tier: "silver" },      // under 10%
  { maxPct: 20, tier: "iron" },        // under 20% (still iron, but matched)
];

/**
 * Determine the tier of an answer based on live pick data.
 *
 * @param answerPlayerCount - distinct players who gave this specific answer
 * @param totalPlayers - total distinct players for this prompt
 * @returns tier
 */
export function tierFromPercentage(
  answerPlayerCount: number,
  totalPlayers: number
): Tier {
  if (totalPlayers === 0 || answerPlayerCount === 0) return "challenger";

  const pct = (answerPlayerCount / totalPlayers) * 100;

  for (const { maxPct, tier } of LIVE_THRESHOLDS) {
    if (pct <= maxPct) return tier;
  }

  return "iron";
}

/**
 * Calculate the percentage of players who gave this answer.
 */
export function answerPercentage(
  answerPlayerCount: number,
  totalPlayers: number
): number {
  if (totalPlayers === 0) return 0;
  return Math.round((answerPlayerCount / totalPlayers) * 1000) / 10; // 1 decimal
}

/**
 * Get LP value for a tier.
 */
export function lpForTier(tier: AnswerTier): number {
  return TIER_LP[tier];
}

/**
 * Determine the final rank from total LP (out of 700).
 */
export function rankFromLP(totalLp: number): string {
  if (totalLp >= 600) return "Challenger";
  if (totalLp >= 500) return "Master";
  if (totalLp >= 350) return "Diamond";
  if (totalLp >= 200) return "Gold";
  if (totalLp >= 100) return "Silver";
  return "Iron";
}
