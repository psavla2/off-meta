import { readFileSync } from "fs";
import { join } from "path";
import type {
  Pack,
  Prompt,
  Answer,
  Entity,
  ChampionEntry,
  ItemEntry,
  TeamEntry,
  PlayerEntry,
  FilterSpec,
  RawPrompt,
} from "./types";

const PACKS_DIR = join(process.cwd(), "packs");
const USE_CACHE = process.env.NODE_ENV === "production";

/** Explicit allowlist of valid pack IDs to prevent path traversal */
export const ALLOWED_PACK_IDS = new Set(["league"]);

export function isValidPackId(packId: unknown): packId is string {
  return typeof packId === "string" && ALLOWED_PACK_IDS.has(packId);
}

function assertValidPackId(packId: string): void {
  if (!isValidPackId(packId)) {
    throw new Error(`Invalid packId: "${packId}"`);
  }
}

// In-memory cache (enabled in production; bypassed in dev so pack JSON edits reload immediately)
const packCache = new Map<string, Pack>();
const promptsCache = new Map<string, Prompt[]>();
const entitiesCache = new Map<string, Entity[]>();
const championsCache = new Map<string, ChampionEntry[]>();
const itemsCache = new Map<string, ItemEntry[]>();
const teamsCache = new Map<string, TeamEntry[]>();
const playersCache = new Map<string, PlayerEntry[]>();

/** Load pack config */
export function loadPack(packId: string): Pack {
  assertValidPackId(packId);
  if (USE_CACHE && packCache.has(packId)) return packCache.get(packId)!;

  const packPath = join(PACKS_DIR, packId, "pack.json");
  const pack: Pack = JSON.parse(readFileSync(packPath, "utf-8"));
  if (USE_CACHE) packCache.set(packId, pack);
  return pack;
}

/** Load the champion fact table */
export function loadChampions(packId: string): ChampionEntry[] {
  assertValidPackId(packId);
  if (USE_CACHE && championsCache.has(packId)) return championsCache.get(packId)!;

  const champPath = join(PACKS_DIR, packId, "champions.json");
  const data = JSON.parse(readFileSync(champPath, "utf-8"));
  if (USE_CACHE) championsCache.set(packId, data.champions);
  return data.champions;
}

/** Check if a champion matches a filter spec */
function matchesFilter(ch: ChampionEntry, filter: FilterSpec): boolean {
  if (filter.faction !== undefined) {
    const chFactions = Array.isArray(ch.faction) ? ch.faction : [ch.faction];
    const targetFactions = Array.isArray(filter.faction)
      ? filter.faction
      : [filter.faction];
    if (!chFactions.some((f) => targetFactions.includes(f))) return false;
  }
  if (filter.position !== undefined) {
    if (!ch.positions.includes(filter.position)) return false;
  }
  if (filter.champRole !== undefined) {
    if (!ch.roles.includes(filter.champRole)) return false;
  }
  if (filter.attackType !== undefined) {
    if (ch.attackType !== filter.attackType) return false;
  }
  if (filter.tag !== undefined) {
    if (!ch.tags.includes(filter.tag)) return false;
  }
  if (filter.tags !== undefined) {
    if (!filter.tags.every((t) => ch.tags.includes(t))) return false;
  }
  if (filter.resourceNot !== undefined) {
    if (ch.resource === filter.resourceNot) return false;
  }
  if (filter.releasedBetween !== undefined) {
    const [from, to] = filter.releasedBetween;
    if (ch.releaseDate < from || ch.releaseDate > to) return false;
  }
  return true;
}

/** Load the item fact table */
export function loadItems(packId: string): ItemEntry[] {
  assertValidPackId(packId);
  if (USE_CACHE && itemsCache.has(packId)) return itemsCache.get(packId)!;

  const itemsPath = join(PACKS_DIR, packId, "items.json");
  const data = JSON.parse(readFileSync(itemsPath, "utf-8"));
  if (USE_CACHE) itemsCache.set(packId, data.items);
  return data.items;
}

/** Check if an item matches a filter spec */
function matchesItemFilter(item: ItemEntry, filter: FilterSpec): boolean {
  if (filter.itemTag !== undefined) {
    if (!item.tags.includes(filter.itemTag)) return false;
  }
  if (filter.itemTags !== undefined) {
    if (!filter.itemTags.every((t) => item.tags.includes(t))) return false;
  }
  if (filter.minGold !== undefined) {
    if (item.goldTotal < filter.minGold) return false;
  }
  if (filter.maxGold !== undefined) {
    if (item.goldTotal > filter.maxGold) return false;
  }
  if (filter.isCompleted !== undefined) {
    if (item.isCompleted !== filter.isCompleted) return false;
  }
  if (filter.isBoots !== undefined) {
    if (item.isBoots !== filter.isBoots) return false;
  }
  if (filter.hasActive !== undefined) {
    if (item.hasActive !== filter.hasActive) return false;
  }
  if (filter.buildsFrom !== undefined) {
    if (!item.buildsFrom.includes(filter.buildsFrom)) return false;
  }
  if (filter.itemStat !== undefined) {
    if (!item.stats.includes(filter.itemStat)) return false;
  }
  return true;
}


/** Load the teams fact table */
export function loadTeams(packId: string): TeamEntry[] {
  assertValidPackId(packId);
  if (USE_CACHE && teamsCache.has(packId)) return teamsCache.get(packId)!;

  const teamsPath = join(PACKS_DIR, packId, "teams.json");
  const data = JSON.parse(readFileSync(teamsPath, "utf-8"));
  if (USE_CACHE) teamsCache.set(packId, data.teams);
  return data.teams;
}

/** Load the players fact table */
export function loadPlayers(packId: string): PlayerEntry[] {
  assertValidPackId(packId);
  if (USE_CACHE && playersCache.has(packId)) return playersCache.get(packId)!;

  const playersPath = join(PACKS_DIR, packId, "players.json");
  const data = JSON.parse(readFileSync(playersPath, "utf-8"));
  if (USE_CACHE) playersCache.set(packId, data.players);
  return data.players;
}

/** Check if a team matches a filter spec */
function matchesTeamFilter(team: TeamEntry, filter: FilterSpec): boolean {
  if (filter.tag !== undefined) {
    if (!team.tags.includes(filter.tag)) return false;
  }
  if (filter.tags !== undefined) {
    if (!filter.tags.every((t) => team.tags.includes(t))) return false;
  }
  if (filter.region !== undefined) {
    const teamRegions = Array.isArray(team.region) ? team.region : [team.region];
    const targetRegions = Array.isArray(filter.region)
      ? filter.region
      : [filter.region];
    if (!teamRegions.some((r) => targetRegions.includes(r))) return false;
  }
  return true;
}

/** Check if a player matches a filter spec */
function matchesPlayerFilter(player: PlayerEntry, filter: FilterSpec): boolean {
  if (filter.tag !== undefined) {
    if (!player.tags.includes(filter.tag)) return false;
  }
  if (filter.tags !== undefined) {
    if (!filter.tags.every((t) => player.tags.includes(t))) return false;
  }
  if (filter.region !== undefined) {
    if (Array.isArray(filter.region)) {
      if (!filter.region.some((r) => player.tags.includes(r))) return false;
    } else {
      if (!player.tags.includes(filter.region)) return false;
    }
  }
  if (filter.role !== undefined) {
    if (!player.roles.includes(filter.role)) return false;
  }
  if (filter.country !== undefined) {
    if (player.country.toLowerCase() !== filter.country.toLowerCase()) return false;
  }
  return true;
}

/** Generic filter prompt resolver for any entity with name/aliases/fame */
function resolveGenericFilterPrompt<T extends { name: string; aliases: string[]; fame: 1|2|3|4|5|6 }>(
  raw: RawPrompt,
  entities: T[],
  matchFn: (entity: T, filter: FilterSpec) => boolean,
  category: "champion" | "item" | "esports",
): Prompt {
  const matched = entities.filter((e) => matchFn(e, raw.filter!));
  const answers: Answer[] = matched.map((e) => ({
    canonical: e.name,
    aliases: e.aliases,
    fame: raw.fameOverrides?.[e.name] ?? e.fame,
  }));

  return { id: raw.id, text: raw.text, hint: raw.hint, category, answers };
}

/** Load all prompts for a pack, resolving filters against fact tables */
export function loadPrompts(packId: string): Prompt[] {
  assertValidPackId(packId);
  if (USE_CACHE && promptsCache.has(packId)) return promptsCache.get(packId)!;

  const promptsPath = join(PACKS_DIR, packId, "prompts.json");
  const rawPrompts: RawPrompt[] = JSON.parse(
    readFileSync(promptsPath, "utf-8")
  );
  const champions = loadChampions(packId);
  const items = loadItems(packId);
  const teams = loadTeams(packId);
  const players = loadPlayers(packId);

  const prompts: Prompt[] = rawPrompts.map((raw) => {
    // Manual prompts pass through as-is
    if (raw.answers) {
      return {
        id: raw.id,
        text: raw.text,
        hint: raw.hint,
        category: "manual",
        answers: raw.answers,
      };
    }

    // Route filter prompts to the correct fact table
    const source = raw.source ?? "champions";
    switch (source) {
      case "items":
        return resolveGenericFilterPrompt(raw, items, matchesItemFilter, "item");
      case "teams":
        return resolveGenericFilterPrompt(raw, teams, matchesTeamFilter, "esports");
      case "players":
        return resolveGenericFilterPrompt(raw, players, matchesPlayerFilter, "esports");
      default:
        return resolveGenericFilterPrompt(raw, champions, matchesFilter, "champion");
    }
  });

  if (USE_CACHE) promptsCache.set(packId, prompts);
  return prompts;
}

/** Load all entity names for autocomplete */
export function loadEntities(packId: string): Entity[] {
  assertValidPackId(packId);
  if (USE_CACHE && entitiesCache.has(packId)) return entitiesCache.get(packId)!;

  const entitiesPath = join(PACKS_DIR, packId, "entities.json");
  const entities: Entity[] = JSON.parse(readFileSync(entitiesPath, "utf-8"));
  if (USE_CACHE) entitiesCache.set(packId, entities);
  return entities;
}

/** Get a specific prompt by ID */
export function getPrompt(
  packId: string,
  promptId: string
): Prompt | undefined {
  return loadPrompts(packId).find((p) => p.id === promptId);
}

/** Clear caches (useful for testing or admin updates) */
export function clearPackCaches(): void {
  packCache.clear();
  promptsCache.clear();
  entitiesCache.clear();
  championsCache.clear();
  itemsCache.clear();
  teamsCache.clear();
  playersCache.clear();
}
