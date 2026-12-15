import { createHash } from "crypto";
import { loadPrompts } from "./loader";
import type { Prompt } from "./types";

const DAILY_SALT = process.env.DAILY_SALT || "off-meta-daily-v1";
const PROMPTS_PER_RUN = 7;
/**
 * Anchor date for the non-repeating deck scheduler.
 * Dates before this keep the legacy selector so already-live dailies never shift mid-day.
 */
const DECK_START_DATE = "2026-12-16";

interface Categories {
  champion: Prompt[];
  item: Prompt[];
  esports: Prompt[];
  manual: Prompt[];
}

/** Categorize prompts using their loader category (with ID-prefix fallback). */
function categorize(prompts: Prompt[]): Categories {
  const champion: Prompt[] = [];
  const item: Prompt[] = [];
  const esports: Prompt[] = [];
  const manual: Prompt[] = [];

  for (const p of prompts) {
    if (p.category === "manual") manual.push(p);
    else if (p.category === "item" || p.id.startsWith("item-")) item.push(p);
    else if (
      p.category === "esports" ||
      p.id.startsWith("team-") ||
      p.id.startsWith("player-") ||
      p.id === "worlds-winners" ||
      p.id === "worlds-finalists" ||
      p.id === "msi-winners"
    ) {
      esports.push(p);
    } else {
      champion.push(p);
    }
  }

  // Sort by ID for deterministic deck ordering independent of file order
  const byId = (a: Prompt, b: Prompt) => a.id.localeCompare(b.id);
  champion.sort(byId);
  item.sort(byId);
  esports.sort(byId);
  manual.sort(byId);

  return { champion, item, esports, manual };
}

/** Deterministic seeded random number from hash */
function seededRandom(seed: string, index: number): number {
  const hash = createHash("sha256").update(`${seed}:${index}`).digest();
  return hash.readUInt32BE(0) / 0x100000000;
}

/** Seeded Fisher-Yates shuffle */
function seededShuffle<T>(arr: T[], seed: string): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(seededRandom(seed, i) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Whole UTC days elapsed since `fromDate` (YYYY-MM-DD). */
function daysBetweenUtc(fromDate: string, toDate: string): number {
  const a = Date.parse(`${fromDate}T00:00:00Z`);
  const b = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return -1;
  return Math.floor((b - a) / 86_400_000);
}

/**
 * Build a deterministically shuffled deck for `cycle`, ensuring its opening
 * `boundaryGuard` cards do not collide with the closing `boundaryGuard` cards
 * of the previous cycle (so even across deck reshuffles, no prompt repeats
 * back-to-back days).
 */
function getCycleDeck(
  pool: Prompt[],
  cycle: number,
  seedPrefix: string,
  boundaryGuard: number
): Prompt[] {
  const deck = seededShuffle(pool, `${seedPrefix}:cycle:${cycle}`);
  if (cycle <= 0 || pool.length <= boundaryGuard * 2) {
    return deck;
  }

  const prevDeck = seededShuffle(pool, `${seedPrefix}:cycle:${cycle - 1}`);
  const prevTailIds = new Set(
    prevDeck.slice(-boundaryGuard).map((p) => p.id)
  );

  // Swap any opening card that appeared in the previous cycle's tail with a safe card further in
  let swapCursor = deck.length - 1;
  for (let i = 0; i < boundaryGuard; i++) {
    if (!prevTailIds.has(deck[i].id)) continue;
    while (swapCursor >= boundaryGuard && prevTailIds.has(deck[swapCursor].id)) {
      swapCursor--;
    }
    if (swapCursor >= boundaryGuard) {
      [deck[i], deck[swapCursor]] = [deck[swapCursor], deck[i]];
      swapCursor--;
    }
  }

  return deck;
}

/** Deal `count` cards starting at global `startSlot` from an endlessly cycling shuffled deck. */
function dealFromDeck(
  pool: Prompt[],
  startSlot: number,
  count: number,
  seedPrefix: string
): Prompt[] {
  if (pool.length === 0) return [];
  const dealt: Prompt[] = [];
  const deckCache = new Map<number, Prompt[]>();

  for (let i = 0; i < count; i++) {
    const slot = startSlot + i;
    const cycle = Math.floor(slot / pool.length);
    const pos = slot % pool.length;
    let deck = deckCache.get(cycle);
    if (!deck) {
      deck = getCycleDeck(pool, cycle, seedPrefix, count);
      deckCache.set(cycle, deck);
    }
    dealt.push(deck[pos]);
  }
  return dealt;
}

/** Legacy independent daily selector (preserved for dates before DECK_START_DATE). */
function getLegacyDailyPrompts(
  prompts: Prompt[],
  packId: string,
  date: string
): Prompt[] {
  const baseSeed = `${packId}:${date}:${DAILY_SALT}`;
  const { champion, item, esports, manual } = categorize(prompts);

  const shuffledChamp = seededShuffle(champion, `${baseSeed}:champ`);
  const shuffledItem = seededShuffle(item, `${baseSeed}:item`);
  const shuffledEsports = seededShuffle(esports, `${baseSeed}:esports`);
  const shuffledManual = seededShuffle(manual, `${baseSeed}:manual`);

  const picked: Prompt[] = [];
  const used = new Set<string>();

  function pick(pool: Prompt[]): boolean {
    for (const p of pool) {
      if (!used.has(p.id)) {
        picked.push(p);
        used.add(p.id);
        return true;
      }
    }
    return false;
  }

  for (let i = 0; i < 4 && pick(shuffledChamp); i++);
  pick(shuffledItem);
  pick(shuffledEsports);
  pick(shuffledManual) ||
    pick(shuffledEsports) ||
    pick(shuffledItem) ||
    pick(shuffledChamp);

  if (picked.length < PROMPTS_PER_RUN) {
    const allShuffled = seededShuffle(prompts, `${baseSeed}:fill`);
    for (const p of allShuffled) {
      if (picked.length >= PROMPTS_PER_RUN) break;
      if (!used.has(p.id)) {
        picked.push(p);
        used.add(p.id);
      }
    }
  }

  return seededShuffle(picked, `${baseSeed}:order`);
}

/**
 * Deterministic daily prompt selection with category mixing and zero back-to-back repeats.
 * Target mix: 4 champion + 1 item + 1 esports + 1 trivia/manual.
 *
 * Starting DECK_START_DATE, each category is dealt from a shuffled deck so every
 * prompt in a category is used once before any prompt repeats.
 */
export function getDailyPrompts(packId: string, date: string): Prompt[] {
  const prompts = loadPrompts(packId);
  if (prompts.length < PROMPTS_PER_RUN) {
    throw new Error(
      `Pack "${packId}" has only ${prompts.length} prompts, need at least ${PROMPTS_PER_RUN}`
    );
  }

  const dayIndex = daysBetweenUtc(DECK_START_DATE, date);
  if (dayIndex < 0) {
    return getLegacyDailyPrompts(prompts, packId, date);
  }

  const { champion, item, esports, manual } = categorize(prompts);
  const deckSeedBase = `${packId}:deck-v2:${DAILY_SALT}`;

  const candidates: Prompt[] = [
    ...dealFromDeck(champion, dayIndex * 4, 4, `${deckSeedBase}:champ`),
    ...dealFromDeck(item, dayIndex, 1, `${deckSeedBase}:item`),
    ...dealFromDeck(esports, dayIndex, 1, `${deckSeedBase}:esports`),
    ...dealFromDeck(manual, dayIndex, 1, `${deckSeedBase}:manual`),
  ];

  const picked: Prompt[] = [];
  const used = new Set<string>();
  for (const p of candidates) {
    if (!used.has(p.id)) {
      picked.push(p);
      used.add(p.id);
    }
  }

  // Fallback fill if any category was unexpectedly empty
  if (picked.length < PROMPTS_PER_RUN) {
    const fill = seededShuffle(prompts, `${packId}:${date}:${DAILY_SALT}:fill`);
    for (const p of fill) {
      if (picked.length >= PROMPTS_PER_RUN) break;
      if (!used.has(p.id)) {
        picked.push(p);
        used.add(p.id);
      }
    }
  }

  // Shuffle the 7 prompts so category positions vary each day
  return seededShuffle(picked, `${packId}:${date}:${DAILY_SALT}:order`);
}

/**
 * Get random prompts for unlimited mode (non-deterministic).
 */
export function getRandomPrompts(packId: string): Prompt[] {
  const prompts = loadPrompts(packId);
  const shuffled = [...prompts].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, PROMPTS_PER_RUN);
}
