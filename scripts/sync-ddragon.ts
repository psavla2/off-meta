/**
 * Fetches the latest champion list from Riot's Data Dragon and diffs
 * it against our entities.json. Flags new/removed champions.
 *
 * Usage: npx tsx scripts/sync-ddragon.ts packs/league
 */

import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

interface Entity {
  name: string;
  category: string;
}

async function sync(packDir: string) {
  // 1. Get latest version
  const versionsRes = await fetch(
    "https://ddragon.leagueoflegends.com/api/versions.json"
  );
  const versions: string[] = await versionsRes.json();
  const latest = versions[0];
  console.log(`Latest Data Dragon version: ${latest}`);

  // 2. Fetch champion data
  const champRes = await fetch(
    `https://ddragon.leagueoflegends.com/cdn/${latest}/data/en_US/champion.json`
  );
  const champData = await champRes.json();
  const ddragonChamps = new Set(
    Object.values(champData.data).map((c: any) => c.name as string)
  );

  // 3. Load our entities
  const entitiesPath = join(packDir, "entities.json");
  const entities: Entity[] = JSON.parse(readFileSync(entitiesPath, "utf-8"));
  const ourChamps = new Set(
    entities.filter((e) => e.category === "champion").map((e) => e.name)
  );

  // 4. Diff
  const newChamps = [...ddragonChamps].filter((c) => !ourChamps.has(c)).sort();
  const removedChamps = [...ourChamps]
    .filter((c) => !ddragonChamps.has(c))
    .sort();

  if (newChamps.length === 0 && removedChamps.length === 0) {
    console.log("\n✓ Champion list is up to date");
    return;
  }

  if (newChamps.length > 0) {
    console.log(`\n+ ${newChamps.length} new champion(s):`);
    newChamps.forEach((c) => console.log(`  + ${c}`));
  }

  if (removedChamps.length > 0) {
    console.log(`\n- ${removedChamps.length} removed champion(s):`);
    removedChamps.forEach((c) => console.log(`  - ${c}`));
  }

  // 5. Auto-add new champions
  if (newChamps.length > 0) {
    for (const name of newChamps) {
      entities.push({ name, category: "champion" });
    }
    // Sort entities: champions first (alphabetical), then other categories
    entities.sort((a, b) => {
      if (a.category !== b.category) {
        if (a.category === "champion") return -1;
        if (b.category === "champion") return 1;
        return a.category.localeCompare(b.category);
      }
      return a.name.localeCompare(b.name);
    });
    writeFileSync(entitiesPath, JSON.stringify(entities, null, 2) + "\n");
    console.log(`\n✓ Added ${newChamps.length} champion(s) to entities.json`);
    console.log(
      "  Remember to add them to relevant prompts in prompts.json!"
    );
  }
}

const packDir = process.argv[2];
if (!packDir) {
  console.error("Usage: npx tsx scripts/sync-ddragon.ts <pack-directory>");
  process.exit(1);
}

sync(packDir).catch(console.error);
