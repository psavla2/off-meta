/**
 * Fetches item data from Data Dragon and generates/updates
 * packs/league/items.json — the fact table that powers item filter prompts.
 *
 * Auto-derived fields (goldTotal, tags, stats, isCompleted, isBoots, hasActive,
 * buildsFrom, buildsInto) are overwritten each run. Manual fields (aliases, fame)
 * are preserved.
 *
 * Usage: npx tsx scripts/sync-items.ts
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

const PACK_DIR = join(process.cwd(), "packs", "league");
const ITEMS_PATH = join(PACK_DIR, "items.json");

interface ItemEntry {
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

interface ItemsFile {
  patch: string;
  generatedAt: string;
  items: ItemEntry[];
}

interface DDragonItem {
  name: string;
  description: string;
  colloq: string;
  plaintext: string;
  gold: { base: number; purchasable: boolean; total: number; sell: number };
  tags: string[];
  maps: Record<string, boolean>;
  stats: Record<string, number>;
  into?: string[];
  from?: string[];
  hideFromAll?: boolean;
  requiredChampion?: string;
  requiredAlly?: string;
  inStore?: boolean;
}

// Well-known aliases for popular items
const KNOWN_ALIASES: Record<string, string[]> = {
  "Infinity Edge": ["ie"],
  "Zhonya's Hourglass": ["zhonyas", "zhonya's", "zhonya"],
  "Rabadon's Deathcap": ["deathcap", "dcap", "rabadons"],
  "Bloodthirster": ["bt"],
  "Guardian Angel": ["ga"],
  "Blade of the Ruined King": ["bork", "botrk", "ruined king"],
  "Morellonomicon": ["morellos", "morello"],
  "Void Staff": ["void"],
  "Banshee's Veil": ["banshees", "banshee's"],
  "Warmog's Armor": ["warmogs", "warmog's"],
  "Thornmail": [],
  "Dead Man's Plate": ["deadmans", "dead man's", "dmp"],
  "Randuin's Omen": ["randuins", "randuin's"],
  "Spirit Visage": ["sv"],
  "Force of Nature": ["fon"],
  "Sunfire Aegis": ["sunfire"],
  "Hextech Rocketbelt": ["rocketbelt", "protobelt"],
  "Luden's Companion": ["ludens", "luden's"],
  "Rod of Ages": ["roa"],
  "Nashor's Tooth": ["nashors", "nashor's"],
  "Lich Bane": [],
  "Mejai's Soulstealer": ["mejais", "mejai's", "dark seal upgrade"],
  "The Dark Seal": ["dark seal"],
  "Liandry's Torment": ["liandrys", "liandry's"],
  "Rylai's Crystal Scepter": ["rylais", "rylai's"],
  "Frozen Heart": ["fh"],
  "Iceborn Gauntlet": ["iceborn", "ibg"],
  "Redemption": [],
  "Locket of the Iron Solari": ["locket"],
  "Mikael's Blessing": ["mikaels", "mikael's"],
  "Knight's Vow": [],
  "Rapid Firecannon": ["rfc"],
  "Phantom Dancer": ["pd"],
  "Stormrazor": [],
  "Statikk Shiv": ["shiv", "statikk"],
  "Wit's End": ["wits end"],
  "Guinsoo's Rageblade": ["guinsoos", "guinsoo's", "rageblade"],
  "Kraken Slayer": ["kraken"],
  "Immortal Shieldbow": ["shieldbow"],
  "Galeforce": [],
  "Eclipse": [],
  "Duskblade of Draktharr": ["duskblade"],
  "Youmuu's Ghostblade": ["youmuus", "youmuu's", "ghostblade"],
  "Edge of Night": ["eon"],
  "Serpent's Fang": [],
  "Umbral Glaive": ["umbral"],
  "Black Cleaver": ["bc", "cleaver"],
  "Sterak's Gage": ["steraks", "sterak's"],
  "Trinity Force": ["triforce", "tf item"],
  "Titanic Hydra": ["titanic"],
  "Ravenous Hydra": ["ravenous"],
  "Death's Dance": ["dd", "deaths dance"],
  "Maw of Malmortius": ["maw"],
  "Spear of Shojin": ["shojin"],
  "Hullbreaker": [],
  "Runaan's Hurricane": ["runaans", "runaan's", "hurricane"],
  "Berserker's Greaves": ["zerks", "berserkers", "berserker's"],
  "Sorcerer's Shoes": ["sorcs", "sorc shoes"],
  "Mercury's Treads": ["mercs"],
  "Plated Steelcaps": ["steelcaps", "tabis", "ninja tabi"],
  "Ionian Boots of Lucidity": ["lucidity boots", "cdr boots", "ionians"],
  "Boots of Swiftness": ["swifties"],
  "Mobility Boots": ["mobis", "mobi boots"],
  "Terminus": [],
  "Opportunity": [],
  "Profane Hydra": ["profane"],
  "Experimental Hexplate": ["hexplate"],
  "Hollow Radiance": [],
  "Unending Despair": [],
  "Kaenic Rookern": ["rookern"],
  "Cryptbloom": [],
  "Malignance": [],
  "Stormsurge": [],
  "Blackfire Torch": ["blackfire"],
  "Hubris": [],
  "Voltaic Cyclosword": ["cyclosword"],
  "Axiom Arc": ["axiom"],
  "Collector": ["the collector"],
  "Mortal Reminder": [],
  "Lord Dominik's Regards": ["ldr", "lord doms"],
  "Serylda's Grudge": ["seryldas", "serylda's"],
  "Chempunk Chainsword": ["chempunk"],
  "Oblivion Orb": [],
  "Executioner's Calling": ["exec"],
  "Bramble Vest": ["bramble"],
  "Jak'Sho, The Protean": ["jaksho", "jak'sho"],
  "Abyssal Mask": ["abyssal"],
};

// Fame ratings for well-known items (1 = everyone knows, 6 = obscure)
const KNOWN_FAME: Record<string, 1 | 2 | 3 | 4 | 5 | 6> = {
  "Infinity Edge": 1, "Zhonya's Hourglass": 1, "Rabadon's Deathcap": 1,
  "Bloodthirster": 1, "Guardian Angel": 1, "Blade of the Ruined King": 2,
  "Morellonomicon": 2, "Void Staff": 2, "Thornmail": 2, "Warmog's Armor": 2,
  "Banshee's Veil": 2, "Dead Man's Plate": 3, "Randuin's Omen": 3,
  "Spirit Visage": 2, "Force of Nature": 3, "Sunfire Aegis": 2,
  "Luden's Companion": 1, "Rod of Ages": 2, "Nashor's Tooth": 3,
  "Lich Bane": 3, "Mejai's Soulstealer": 3, "The Dark Seal": 3,
  "Liandry's Torment": 2, "Rylai's Crystal Scepter": 3,
  "Frozen Heart": 3, "Iceborn Gauntlet": 3, "Redemption": 3,
  "Locket of the Iron Solari": 3, "Rapid Firecannon": 3,
  "Phantom Dancer": 2, "Statikk Shiv": 2, "Wit's End": 3,
  "Guinsoo's Rageblade": 3, "Kraken Slayer": 2, "Eclipse": 2,
  "Duskblade of Draktharr": 2, "Youmuu's Ghostblade": 2,
  "Black Cleaver": 2, "Sterak's Gage": 2, "Trinity Force": 1,
  "Death's Dance": 2, "Maw of Malmortius": 3, "Runaan's Hurricane": 2,
  "Berserker's Greaves": 1, "Sorcerer's Shoes": 2, "Mercury's Treads": 1,
  "Plated Steelcaps": 2, "Ionian Boots of Lucidity": 2,
  "Boots of Swiftness": 3, "Mobility Boots": 3,
  "Collector": 2, "Mortal Reminder": 3, "Lord Dominik's Regards": 2,
  "Hullbreaker": 3, "Spear of Shojin": 3,
  "Terminus": 4, "Opportunity": 4, "Profane Hydra": 4,
  "Experimental Hexplate": 4, "Hollow Radiance": 4, "Unending Despair": 4,
  "Kaenic Rookern": 4, "Cryptbloom": 5, "Malignance": 4,
  "Stormsurge": 3, "Blackfire Torch": 4, "Hubris": 4,
  "Voltaic Cyclosword": 5, "Axiom Arc": 3, "Abyssal Mask": 3,
  "Jak'Sho, The Protean": 3, "Mikael's Blessing": 4, "Knight's Vow": 4,
  "Titanic Hydra": 2, "Ravenous Hydra": 2,
  "Serylda's Grudge": 3, "Chempunk Chainsword": 4,
};

// Normalize DDragon stat names to readable short names
function normalizeStats(stats: Record<string, number>): string[] {
  const MAP: Record<string, string> = {
    FlatPhysicalDamageMod: "ad",
    FlatMagicDamageMod: "ap",
    FlatHPPoolMod: "health",
    FlatMPPoolMod: "mana",
    FlatArmorMod: "armor",
    FlatSpellBlockMod: "mr",
    FlatCritChanceMod: "crit",
    PercentAttackSpeedMod: "attackSpeed",
    FlatMovementSpeedMod: "moveSpeed",
    PercentMovementSpeedMod: "moveSpeed",
    FlatHPRegenMod: "healthRegen",
    FlatMPRegenMod: "manaRegen",
    PercentLifeStealMod: "lifeSteal",
  };
  const result: string[] = [];
  for (const [key, val] of Object.entries(stats)) {
    if (val !== 0 && MAP[key]) {
      if (!result.includes(MAP[key])) result.push(MAP[key]);
    }
  }
  return result.sort();
}

// Check if item description mentions an active effect
function hasActiveEffect(desc: string): boolean {
  // DDragon descriptions use HTML-like tags
  const plain = desc.replace(/<[^>]+>/g, "");
  return /\bActive\b/i.test(plain);
}

async function sync() {
  // 1. Get latest DDragon version
  const versionsRes = await fetch("https://ddragon.leagueoflegends.com/api/versions.json");
  const versions: string[] = await versionsRes.json();
  const patch = versions[0];
  console.log(`Latest patch: ${patch}`);

  // 2. Fetch item data
  const itemRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${patch}/data/en_US/item.json`);
  const itemData = await itemRes.json();
  const allItems: Record<string, DDragonItem> = itemData.data;

  // Build name lookup for build paths
  const idToName = new Map<string, string>();
  for (const [id, item] of Object.entries(allItems)) {
    idToName.set(id, item.name);
  }

  console.log(`Found ${Object.keys(allItems).length} total items in Data Dragon`);

  // 3. Load existing items.json to preserve manual fields
  const existing = new Map<string, ItemEntry>();
  if (existsSync(ITEMS_PATH)) {
    const data: ItemsFile = JSON.parse(readFileSync(ITEMS_PATH, "utf-8"));
    for (const item of data.items) {
      existing.set(item.name, item);
    }
    console.log(`Loaded ${existing.size} existing items`);
  }

  // 4. Filter to purchasable Summoner's Rift items
  const items: ItemEntry[] = [];
  const skipped: string[] = [];

  for (const [id, raw] of Object.entries(allItems)) {
    // Must be purchasable
    if (!raw.gold.purchasable) { skipped.push(`${raw.name}: not purchasable`); continue; }
    if (raw.inStore === false) { skipped.push(`${raw.name}: not in store`); continue; }
    if (raw.hideFromAll) { skipped.push(`${raw.name}: hidden`); continue; }

    // Must be on Summoner's Rift (map 11). Map 30 = Arena, not SR.
    if (!raw.maps["11"]) { skipped.push(`${raw.name}: not on SR`); continue; }

    // Skip champion-specific items (Kalista's Black Spear, etc.)
    if (raw.requiredChampion) { skipped.push(`${raw.name}: champion-specific`); continue; }
    if (raw.requiredAlly) { skipped.push(`${raw.name}: ally-specific`); continue; }

    // Skip consumables and trinkets that aren't interesting for trivia
    const isConsumable = raw.tags.includes("Consumable") || raw.tags.includes("Trinket");
    if (isConsumable && raw.gold.total < 500) { skipped.push(`${raw.name}: cheap consumable/trinket`); continue; }

    // Skip very cheap components (< 300g) — not trivia-worthy
    if (raw.gold.total < 300 && !raw.tags.includes("Boots")) { skipped.push(`${raw.name}: too cheap (${raw.gold.total}g)`); continue; }

    const isBoots = raw.tags.includes("Boots") && raw.gold.total > 300; // upgraded boots, not base
    const isCompleted = !raw.into || raw.into.length === 0;

    const buildsFrom = (raw.from ?? [])
      .map((fid) => idToName.get(fid))
      .filter((n): n is string => !!n);

    const buildsInto = (raw.into ?? [])
      .map((tid) => idToName.get(tid))
      .filter((n): n is string => !!n);

    const prev = existing.get(raw.name);
    const entry: ItemEntry = {
      name: raw.name,
      id,
      // Preserve manual fields
      aliases: prev?.aliases ?? KNOWN_ALIASES[raw.name] ?? [],
      fame: prev?.fame ?? KNOWN_FAME[raw.name] ?? 3,
      // Auto-derived
      goldTotal: raw.gold.total,
      tags: raw.tags,
      stats: normalizeStats(raw.stats),
      isCompleted,
      isBoots,
      hasActive: raw.tags.includes("Active") || hasActiveEffect(raw.description),
      buildsFrom,
      buildsInto,
    };

    items.push(entry);
  }

  // Deduplicate by name (some items appear as both old and new IDs)
  const seen = new Map<string, ItemEntry>();
  for (const item of items) {
    const existing = seen.get(item.name);
    if (!existing || item.goldTotal >= existing.goldTotal) {
      seen.set(item.name, item);
    }
  }
  const deduped = Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));

  // 5. Write items.json
  const output: ItemsFile = {
    patch,
    generatedAt: new Date().toISOString(),
    items: deduped,
  };
  writeFileSync(ITEMS_PATH, JSON.stringify(output, null, 2) + "\n");

  const completed = deduped.filter((i) => i.isCompleted).length;
  const boots = deduped.filter((i) => i.isBoots).length;
  const actives = deduped.filter((i) => i.hasActive).length;

  console.log(`\nWrote ${deduped.length} items to items.json`);
  console.log(`  ${completed} completed items, ${boots} boots, ${actives} with actives`);
  console.log(`  Skipped ${skipped.length} items`);

  // 6. Report new items needing curation
  const newItems = deduped.filter((i) => !existing.has(i.name) && !KNOWN_ALIASES[i.name]);
  if (newItems.length > 0) {
    console.log(`\n⚠ ${newItems.length} item(s) may need alias/fame curation:`);
    for (const item of newItems.slice(0, 20)) {
      console.log(`  + ${item.name} (${item.goldTotal}g, ${item.isCompleted ? "completed" : "component"})`);
    }
    if (newItems.length > 20) console.log(`  ... and ${newItems.length - 20} more`);
  }
}

sync().catch(console.error);
