import { createHash } from "crypto";
import { loadPrompts } from "./loader";
import type { Prompt } from "./types";

const DAILY_SALT = process.env.DAILY_SALT || "off-meta-daily-v1";
const PROMPTS_PER_RUN = 7;

interface Categories {
  champion: Prompt[];
  item: Prompt[];
  esports: Prompt[];
  manual: Prompt[];
}

/** Categorize prompts by ID prefix / known manual IDs. */
function categorize(prompts: Prompt[]): Categories {
  const champion: Prompt[] = [];
  const item: Prompt[] = [];
  const esports: Prompt[] = [];
  const manual: Prompt[] = [];
  const manualIds = new Set([
    "summoner-spells",
    "dragon-types",
    "objectives-on-rift",
    "keystone-runes",
    "runeterra-regions",
    "skin-lines",
    "jungle-camps",
  ]);
  for (const p of prompts) {
    if (manualIds.has(p.id)) manual.push(p);
    else if (p.id.startsWith("item-")) item.push(p);
    else if (p.id.startsWith("team-") || p.id.startsWith("player-") ||
             p.id === "worlds-winners" || p.id === "worlds-finalists" || p.id === "msi-winners") {
      esports.push(p);
    }
    else champion.push(p);
  }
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

/**
 * Deterministic daily prompt selection with category mixing.
 * Target mix: 4 champion + 1 item + 1 esports + 1 wildcard.
 */
export function getDailyPrompts(packId: string, date: string): Prompt[] {
  const prompts = loadPrompts(packId);
  if (prompts.length < PROMPTS_PER_RUN) {
    throw new Error(
      `Pack "${packId}" has only ${prompts.length} prompts, need at least ${PROMPTS_PER_RUN}`
    );
  }

  const baseSeed = `${packId}:${date}:${DAILY_SALT}`;
  const { champion, item, esports, manual } = categorize(prompts);

  // Shuffle each category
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

  // 4 champion prompts
  for (let i = 0; i < 4 && pick(shuffledChamp); i++);
  // 1 item prompt
  pick(shuffledItem);
  // 1 esports prompt
  pick(shuffledEsports);
  // 1 wildcard (manual first for variety, then esports, then item, then champion)
  pick(shuffledManual) || pick(shuffledEsports) || pick(shuffledItem) || pick(shuffledChamp);

  // If we somehow don't have 7, fill from all prompts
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

  // Final shuffle so categories aren't in predictable order
  return seededShuffle(picked, `${baseSeed}:order`);
}

/**
 * Get random prompts for unlimited mode (non-deterministic).
 */
export function getRandomPrompts(packId: string): Prompt[] {
  const prompts = loadPrompts(packId);
  const shuffled = [...prompts].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, PROMPTS_PER_RUN);
}
