import { normalize } from "./normalize";
import { levenshteinDistance, isTransposition } from "./levenshtein";
import { isFuzzyBlocked } from "./guardrails";
import type { Answer, Entity } from "../packs/types";

const MIN_FUZZY_LENGTH = 4;

export type MatchResult =
  | { type: "exact"; answer: Answer }
  | { type: "fuzzy"; answer: Answer }
  | { type: "wrongEntity"; entityName: string }
  | { type: "noMatch" };

/**
 * Maximum allowed Levenshtein edit distance for autocorrect based on length.
 * Slightly lenient so typos trigger a "Did you mean <X>?" confirmation prompt,
 * while very short words (<=3 chars) only allow adjacent character swaps.
 */
function maxEditDistanceFor(inputLen: number, candidateLen: number): number {
  const minLen = Math.min(inputLen, candidateLen);
  if (minLen < MIN_FUZZY_LENGTH) return 0;
  if (minLen === 4) return 1;
  if (minLen <= 8) return 2;
  if (minLen <= 12) return 3;
  return 4;
}

/**
 * Compute fuzzy similarity score between normalized input and candidate.
 * Returns Infinity if the pair exceeds allowed distance or is blocked by guardrails.
 */
function fuzzyScore(input: string, candidate: string): number {
  if (isFuzzyBlocked(input, candidate)) return Infinity;

  // Allow single adjacent transposition even for 3-char names (e.g. "zde" -> "zed")
  // without allowing 1-char substitutions like "ved" -> "zed"
  if (input.length >= 3 && candidate.length >= 3 && isTransposition(input, candidate)) {
    return 0.75;
  }

  const maxDist = maxEditDistanceFor(input.length, candidate.length);
  if (maxDist === 0) return Infinity;

  // Guard against wildly different lengths
  if (Math.abs(input.length - candidate.length) > maxDist) return Infinity;

  const dist = levenshteinDistance(input, candidate);
  if (dist <= maxDist) {
    // For 2+ edits on 5-6 char words, ensure at least half the characters align
    // (prevents matching completely unrelated 5-char strings like "asdfg")
    const maxLen = Math.max(input.length, candidate.length);
    if (dist / maxLen > 0.4) return Infinity;
    return dist;
  }

  return Infinity;
}

/**
 * Match a player's guess against a prompt's answers and the full entity list,
 * detecting close typos so the UI can ask "Did you mean <X>?".
 *
 * Priority:
 * 1. Exact match (canonical or alias)
 * 2. Exact match to another entity in the pack (wrongEntity — never autocorrect a real wrong entity into another)
 * 3. Autocorrect / fuzzy match to nearest word (length-scaled Levenshtein + transposition, with guardrails)
 * 4. No match
 */
export function matchGuess(
  rawInput: string,
  answers: Answer[],
  allEntities: Entity[]
): MatchResult {
  const input = normalize(rawInput);
  if (input.length === 0) return { type: "noMatch" };

  // Build lookup of normalized canonical names and aliases -> answer
  const exactMap = new Map<string, Answer>();
  for (const answer of answers) {
    exactMap.set(normalize(answer.canonical), answer);
    for (const alias of answer.aliases) {
      exactMap.set(normalize(alias), answer);
    }
  }

  // 1. Exact match on prompt answers
  const exactMatch = exactMap.get(input);
  if (exactMatch) {
    return { type: "exact", answer: exactMatch };
  }

  // 2. Exact match on any other pack entity -> wrongEntity immediately
  //    (prevents autocorrecting a real wrong champion like "Kayle" into "Kayn")
  for (const entity of allEntities) {
    if (normalize(entity.name) === input) {
      return { type: "wrongEntity", entityName: entity.name };
    }
  }

  // 3. Autocorrect to nearest valid answer or entity
  if (input.length >= 3) {
    let bestAnswer: Answer | null = null;
    let bestAnswerScore = Infinity;

    for (const answer of answers) {
      const candidates = [
        normalize(answer.canonical),
        ...answer.aliases.map(normalize),
      ];

      for (const candidate of candidates) {
        const score = fuzzyScore(input, candidate);
        if (score < bestAnswerScore) {
          bestAnswer = answer;
          bestAnswerScore = score;
        }
      }
    }

    let bestWrongEntity: string | null = null;
    let bestWrongScore = Infinity;

    for (const entity of allEntities) {
      const normEntity = normalize(entity.name);
      if (exactMap.has(normEntity)) continue; // already evaluated as valid answer
      const score = fuzzyScore(input, normEntity);
      if (score < bestWrongScore) {
        bestWrongEntity = entity.name;
        bestWrongScore = score;
      }
    }

    // Prefer valid answer when it is at least as close as any wrong entity
    if (bestAnswer && bestAnswerScore <= bestWrongScore) {
      return { type: "fuzzy", answer: bestAnswer };
    }

    if (bestWrongEntity) {
      return { type: "wrongEntity", entityName: bestWrongEntity };
    }
  }

  // 4. No match
  return { type: "noMatch" };
}
