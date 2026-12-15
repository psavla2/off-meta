/** A single acceptable answer to a prompt */
export interface Answer {
  /** Display name, e.g. "Dr. Mundo" */
  canonical: string;
  /** Alternative accepted spellings/names, e.g. ["Mundo"] */
  aliases: string[];
  /** Hand-set rarity fallback 1 (most famous) to 6 (obscure). Used when < 15 players. */
  fame: 1 | 2 | 3 | 4 | 5 | 6;
}

/** A single trivia prompt */
export interface Prompt {
  /** Unique identifier, e.g. "ionia-champions" */
  id: string;
  /** The question text shown to the player */
  text: string;
  /** Optional hint shown after some time or on the home screen */
  hint?: string;
  /** Category for daily deck balancing */
  category?: "champion" | "item" | "esports" | "manual";
  /** All valid answers for this prompt */
  answers: Answer[];
}

/** Pack-level theme configuration */
export interface PackPalette {
  /** Primary background color */
  bg: string;
  /** Card/surface background */
  cardBg: string;
  /** Primary accent (e.g. hextech gold) */
  accent: string;
  /** Secondary accent (e.g. arcane teal) */
  accentSecondary: string;
  /** Text color */
  text: string;
  /** Muted text color */
  textMuted: string;
}

/** Tier display names (can be customized per pack) */
export interface TierNames {
  iron: string;
  silver: string;
  gold: string;
  diamond: string;
  master: string;
  challenger: string;
}

/** Pack configuration */
export interface Pack {
  /** Unique pack identifier, e.g. "league" */
  id: string;
  /** Display title, e.g. "League of Legends" */
  title: string;
  /** Custom tier names for this pack */
  tierNames: TierNames;
  /** Visual theme */
  palette: PackPalette;
  /** Background variant identifier */
  background: string;
  /** Spritesheet config (optional) */
  spritesheet?: {
    src: string;
    mapSrc: string;
  };
}

/** A single champion in the fact table */
export interface ChampionEntry {
  name: string;
  aliases: string[];
  fame: 1 | 2 | 3 | 4 | 5 | 6;
  faction: string | string[];
  positions: string[];
  resource: string;
  attackType: string;
  roles: string[];
  releaseDate: string;
  tags: string[];
}

/** A single item in the fact table */
export interface ItemEntry {
  name: string;
  id: string;
  aliases: string[];
  fame: 1 | 2 | 3 | 4 | 5 | 6;
  goldTotal: number;
  tags: string[];
  stats: string[];
  isCompleted: boolean;
  isBoots: boolean;
  hasActive: boolean;
  buildsFrom: string[];
  buildsInto: string[];
}

/** A single esports team in the fact table */
export interface TeamEntry {
  name: string;
  aliases: string[];
  fame: 1 | 2 | 3 | 4 | 5 | 6;
  region: string | string[];
  tags: string[];
}

/** A single pro player in the fact table */
export interface PlayerEntry {
  name: string;
  aliases: string[];
  fame: 1 | 2 | 3 | 4 | 5 | 6;
  country: string;
  roles: string[];
  tags: string[];
}

/** Filter spec that resolves a subset from a fact table */
export interface FilterSpec {
  // Champion filters
  faction?: string | string[];
  position?: string;
  champRole?: string;
  attackType?: "MELEE" | "RANGED";
  tag?: string;
  tags?: string[];
  resourceNot?: string;
  releasedBetween?: [string, string];
  // Item filters
  itemTag?: string;
  itemTags?: string[];
  minGold?: number;
  maxGold?: number;
  isCompleted?: boolean;
  isBoots?: boolean;
  hasActive?: boolean;
  buildsFrom?: string;
  itemStat?: string;
  // Esports filters (teams + players)
  region?: string | string[];
  role?: string;
  country?: string;
}

/** Which fact table a filter prompt resolves against */
export type PromptSource = "champions" | "items" | "teams" | "players";

/** A prompt as stored on disk (before filter resolution) */
export interface RawPrompt {
  id: string;
  text: string;
  hint?: string;
  /** Which fact table to resolve against (default: "champions") */
  source?: PromptSource;
  /** Manual answer list (non-champion prompts) */
  answers?: Answer[];
  /** Filter to resolve answers from a fact table */
  filter?: FilterSpec;
  /** Per-prompt fame overrides (entity canonical name -> fame 1..6) */
  fameOverrides?: Record<string, 1 | 2 | 3 | 4 | 5 | 6>;
}

/** An entity name used for autocomplete (all champions, items, regions, etc.) */
export interface Entity {
  /** Display name */
  name: string;
  /** Category for grouping, e.g. "champion", "region", "item" */
  category: string;
}

/** Tier identifiers used internally */
export type Tier =
  | "iron"
  | "silver"
  | "gold"
  | "diamond"
  | "master"
  | "challenger";

/** All possible answer result types */
export type AnswerTier = Tier;

/** LP values for each tier */
export const TIER_LP: Record<AnswerTier, number> = {
  iron: 5,
  silver: 15,
  gold: 25,
  diamond: 50,
  master: 75,
  challenger: 100,
};

/** Fame value to tier mapping (fallback when < 15 players) */
export const FAME_TO_TIER: Record<number, Tier> = {
  1: "iron",
  2: "silver",
  3: "gold",
  4: "diamond",
  5: "master",
  6: "challenger",
};
