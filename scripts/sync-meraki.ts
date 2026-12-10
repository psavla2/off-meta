/**
 * Fetches champion data from Meraki Analytics CDN and generates/updates
 * packs/league/champions.json — the fact table that powers filter-based prompts.
 *
 * Auto-derived fields (faction, positions, resource, attackType, roles, releaseDate)
 * are overwritten each run. Manual fields (aliases, fame, tags) are preserved.
 *
 * Usage: npx tsx scripts/sync-meraki.ts
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

const PACK_DIR = join(process.cwd(), "packs", "league");
const CHAMPIONS_PATH = join(PACK_DIR, "champions.json");

interface ChampionEntry {
  name: string;
  aliases: string[];
  fame: 1 | 2 | 3 | 4 | 5 | 6;
  faction: string;
  positions: string[];
  resource: string;
  attackType: string;
  roles: string[];
  releaseDate: string;
  tags: string[];
}

interface ChampionsFile {
  patch: string;
  generatedAt: string;
  champions: ChampionEntry[];
}

interface MerakiChampion {
  name: string;
  positions: string[];
  resource: string;
  attackType: string;
  roles: string[];
  faction: string;
  releaseDate: string;
}

async function sync() {
  // 1. Get latest DDragon version + champion name list
  const versionsRes = await fetch(
    "https://ddragon.leagueoflegends.com/api/versions.json"
  );
  const versions: string[] = await versionsRes.json();
  const patch = versions[0];
  console.log(`Latest patch: ${patch}`);

  const champListRes = await fetch(
    `https://ddragon.leagueoflegends.com/cdn/${patch}/data/en_US/champion.json`
  );
  const champListData = await champListRes.json();
  const champKeys = Object.keys(champListData.data) as string[];
  const champNames = new Map<string, string>();
  for (const key of champKeys) {
    champNames.set(key, champListData.data[key].name);
  }
  console.log(`Found ${champKeys.length} champions in Data Dragon`);

  // 2. Load existing champions.json if it exists (to preserve manual fields)
  const existing = new Map<string, ChampionEntry>();
  if (existsSync(CHAMPIONS_PATH)) {
    const data: ChampionsFile = JSON.parse(
      readFileSync(CHAMPIONS_PATH, "utf-8")
    );
    for (const ch of data.champions) {
      existing.set(ch.name, ch);
    }
    console.log(`Loaded ${existing.size} existing champions`);
  }

  // 3. Fetch each champion from Meraki
  const champions: ChampionEntry[] = [];
  const newChamps: string[] = [];
  const errors: string[] = [];

  // Batch in groups of 10 to avoid hammering the CDN
  for (let i = 0; i < champKeys.length; i += 10) {
    const batch = champKeys.slice(i, i + 10);
    const results = await Promise.all(
      batch.map(async (key) => {
        try {
          const res = await fetch(
            `https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/champions/${key}.json`
          );
          if (!res.ok) {
            errors.push(`${key}: HTTP ${res.status}`);
            return null;
          }
          const data: MerakiChampion = await res.json();
          return { key, data };
        } catch (err) {
          errors.push(`${key}: ${err}`);
          return null;
        }
      })
    );

    for (const result of results) {
      if (!result) continue;
      const { key, data } = result;
      const name = champNames.get(key) || data.name;
      const prev = existing.get(name);

      const entry: ChampionEntry = {
        name,
        // Preserve manual fields if they exist
        aliases: prev?.aliases ?? [],
        fame: prev?.fame ?? 3,
        tags: prev?.tags ?? [],
        // Auto-derived from Meraki
        faction: data.faction || "",
        positions: data.positions || [],
        resource: data.resource || "NONE",
        attackType: data.attackType || "MELEE",
        roles: data.roles || [],
        releaseDate: data.releaseDate || "",
      };

      champions.push(entry);

      if (!prev) {
        newChamps.push(name);
      }
    }

    // Progress indicator
    process.stdout.write(
      `\r  Fetched ${Math.min(i + 10, champKeys.length)}/${champKeys.length}`
    );
  }
  console.log();

  // 4. Sort alphabetically
  champions.sort((a, b) => a.name.localeCompare(b.name));

  // 5. Write champions.json
  const output: ChampionsFile = {
    patch,
    generatedAt: new Date().toISOString(),
    champions,
  };
  writeFileSync(CHAMPIONS_PATH, JSON.stringify(output, null, 2) + "\n");
  console.log(`\nWrote ${champions.length} champions to champions.json`);

  // 6. Report
  if (newChamps.length > 0) {
    console.log(
      `\n⚠ ${newChamps.length} NEW champion(s) need manual curation (aliases, fame, tags):`
    );
    for (const name of newChamps.sort()) {
      console.log(`  + ${name}`);
    }
  }

  if (errors.length > 0) {
    console.log(`\n✗ ${errors.length} error(s):`);
    for (const err of errors) {
      console.log(`  ${err}`);
    }
  }

  if (newChamps.length === 0 && errors.length === 0) {
    console.log("\n✓ All champions up to date");
  }
}

sync().catch(console.error);
