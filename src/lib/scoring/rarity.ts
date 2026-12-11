import type { Answer, AnswerTier, Tier } from "../packs/types";
import { FAME_TO_TIER } from "../packs/types";
import { tierFromPercentage, MIN_PLAYERS_FOR_LIVE } from "./tiers";

interface PickData {
  answerPlayerCount: number;
  totalPlayers: number;
}

/**
 * Determine the tier for a single answer when only its own pick count is available.
 * Prefer `computePromptTiers()` when scoring a prompt so small pools (e.g. 6 dragons)
 * and the End Screen tier dropdown stay 100% consistent.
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

/**
 * Compute consistent tiers for every answer in a prompt.
 *
 * - Below `MIN_PLAYERS_FOR_LIVE` (50): uses each answer's curated `fame` tier
 *   so early players get accurate, balanced Iron–Challenger scoring.
 * - At >= 50 players: ranks all answers in the pool from rarest (lowest pick count)
 *   to most common (highest pick count), tie-breaking by curated `fame` descending.
 *   Assigns exactly 1 Challenger (the rarest pick) and distributes the rest across
 *   Master, Diamond, Gold, Silver, and Iron proportionally — so both 6-answer pools
 *   (e.g. Elemental Dragons) and 40-answer pools always have reachable, fair tiers,
 *   and the score awarded on guess always matches the End Screen tier dropdown.
 */
export function computePromptTiers(
  answers: Answer[],
  pickCounts: ReadonlyMap<string, number>,
  totalPlayers: number
): Map<string, Tier> {
  const result = new Map<string, Tier>();

  if (answers.length === 0) return result;

  if (totalPlayers < MIN_PLAYERS_FOR_LIVE) {
    for (const a of answers) {
      result.set(a.canonical, FAME_TO_TIER[a.fame] ?? "iron");
    }
    return result;
  }

  // Sort from rarest (lowest live pick count) to most popular (highest live pick count).
  // Ties break toward higher curated fame (more obscure), then canonical name for determinism.
  const sorted = [...answers].sort((a, b) => {
    const countA = pickCounts.get(a.canonical) ?? 0;
    const countB = pickCounts.get(b.canonical) ?? 0;
    if (countA !== countB) return countA - countB;
    if (a.fame !== b.fame) return b.fame - a.fame;
    return a.canonical.localeCompare(b.canonical);
  });

  const n = sorted.length;

  // Guaranteed 1 slot per tier (exact 1 Challenger), distribute any extra slots
  // across Master -> Iron using weights [0.14, 0.18, 0.22, 0.22, 0.24].
  const extra = Math.max(0, n - 6);
  const masterExtra = Math.floor(extra * 0.14);
  const diamondExtra = Math.floor(extra * 0.18);
  const goldExtra = Math.floor(extra * 0.22);
  const silverExtra = Math.floor(extra * 0.22);
  const ironExtra = extra - (masterExtra + diamondExtra + goldExtra + silverExtra);

  const buckets: { tier: Tier; count: number }[] = [
    { tier: "challenger", count: 1 },
    { tier: "master", count: 1 + masterExtra },
    { tier: "diamond", count: 1 + diamondExtra },
    { tier: "gold", count: 1 + goldExtra },
    { tier: "silver", count: 1 + silverExtra },
    { tier: "iron", count: 1 + ironExtra },
  ];

  let cursor = 0;
  for (const { tier, count } of buckets) {
    for (let i = 0; i < count && cursor < n; i++) {
      result.set(sorted[cursor].canonical, tier);
      cursor += 1;
    }
  }

  return result;
}
