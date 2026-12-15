/**
 * Validates every prompt pool in the Off-Meta trivia game:
 * 1. No answer appears in two different ranks (fame tiers)
 * 2. No duplicate answers within a prompt
 * 3. Every pool has at least 6 answers (target 8+)
 * 4. Every pool has at least one answer at each fame tier (1-6)
 * 5. Every pool has at most one Challenger (fame 6) answer
 *
 * Usage: node scripts/validate-pools.mjs
 */

import { readFileSync } from "fs";
import { createHash } from "crypto";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const champions = JSON.parse(readFileSync(join(root, "packs/league/champions.json"), "utf8")).champions;
const items = JSON.parse(readFileSync(join(root, "packs/league/items.json"), "utf8")).items;
const teams = JSON.parse(readFileSync(join(root, "packs/league/teams.json"), "utf8")).teams;
const players = JSON.parse(readFileSync(join(root, "packs/league/players.json"), "utf8")).players;
const prompts = JSON.parse(readFileSync(join(root, "packs/league/prompts.json"), "utf8"));

function matchChamp(c, f) {
  if (f.faction) {
    const cFacs = Array.isArray(c.faction) ? c.faction : [c.faction];
    const facs = Array.isArray(f.faction) ? f.faction : [f.faction];
    if (!cFacs.some((cf) => facs.includes(cf))) return false;
  }
  if (f.position && !c.positions.includes(f.position)) return false;
  if (f.champRole && !c.roles.includes(f.champRole)) return false;
  if (f.attackType && c.attackType !== f.attackType) return false;
  if (f.tag && !c.tags.includes(f.tag)) return false;
  if (f.tags && !f.tags.every((t) => c.tags.includes(t))) return false;
  if (f.resourceNot && c.resource === f.resourceNot) return false;
  if (f.releasedBetween) {
    if (c.releaseDate < f.releasedBetween[0] || c.releaseDate > f.releasedBetween[1]) return false;
  }
  return true;
}

function matchItem(i, f) {
  if (f.itemTag && !i.tags.includes(f.itemTag)) return false;
  if (f.itemTags && !f.itemTags.every((t) => i.tags.includes(t))) return false;
  if (f.isCompleted !== undefined && i.isCompleted !== f.isCompleted) return false;
  if (f.isBoots !== undefined && i.isBoots !== f.isBoots) return false;
  if (f.hasActive !== undefined && i.hasActive !== f.hasActive) return false;
  if (f.minGold !== undefined && i.goldTotal < f.minGold) return false;
  if (f.maxGold !== undefined && i.goldTotal > f.maxGold) return false;
  if (f.buildsFrom && !(i.buildsFrom || []).includes(f.buildsFrom)) return false;
  return true;
}

function matchTeam(t, f) {
  if (f.tag && !t.tags.includes(f.tag)) return false;
  if (f.tags && !f.tags.every((tag) => t.tags.includes(tag))) return false;
  if (f.region) {
    const tRegions = Array.isArray(t.region) ? t.region : [t.region];
    const targetRegions = Array.isArray(f.region) ? f.region : [f.region];
    if (!tRegions.some((r) => targetRegions.includes(r))) return false;
  }
  return true;
}

function matchPlayer(p, f) {
  if (f.tag && !p.tags.includes(f.tag)) return false;
  if (f.tags && !f.tags.every((tag) => p.tags.includes(tag))) return false;
  if (f.role && !p.roles.includes(f.role)) return false;
  if (f.region && !p.tags.includes(f.region)) return false;
  if (f.country && p.country.toLowerCase() !== f.country.toLowerCase()) return false;
  return true;
}

let failures = 0;
let warnings = 0;

for (const p of prompts) {
  let answers;

  if (p.answers) {
    answers = p.answers.map((a) => ({ name: a.canonical, fame: a.fame }));
  } else if (p.filter) {
    const src = p.source || "champions";
    let pool;
    if (src === "items") pool = items.filter((i) => matchItem(i, p.filter));
    else if (src === "teams") pool = teams.filter((t) => matchTeam(t, p.filter));
    else if (src === "players") pool = players.filter((pl) => matchPlayer(pl, p.filter));
    else pool = champions.filter((c) => matchChamp(c, p.filter));

    answers = pool.map((e) => ({ name: e.name, fame: p.fameOverrides?.[e.name] ?? e.fame }));
  }

  if (!answers) {
    console.error(`FAIL [${p.id}]: No answers resolved`);
    failures++;
    continue;
  }

  // Check 1: No duplicates
  const names = answers.map((a) => a.name);
  const uniqueNames = new Set(names);
  if (uniqueNames.size !== names.length) {
    const dupes = names.filter((n, i) => names.indexOf(n) !== i);
    console.error(`FAIL [${p.id}]: Duplicate answers: ${[...new Set(dupes)].join(", ")}`);
    failures++;
  }

  // Check 2: No answer in two ranks (by definition each entity has one fame, so this is always true
  // for filter-based prompts. For manual prompts, check if same canonical appears twice.)
  const nameCount = new Map();
  for (const a of answers) {
    nameCount.set(a.name, (nameCount.get(a.name) || 0) + 1);
  }
  for (const [name, count] of nameCount) {
    if (count > 1) {
      console.error(`FAIL [${p.id}]: "${name}" appears ${count} times (would be in multiple ranks)`);
      failures++;
    }
  }

  // Check 3: At least 8 answers
  if (answers.length < 8) {
    if (answers.length < 6) {
      console.error(`FAIL [${p.id}]: Only ${answers.length} answers (need at least 8)`);
      failures++;
    } else {
      console.warn(`WARN [${p.id}]: Only ${answers.length} answers (target: 8+)`);
      warnings++;
    }
  }

  // Check 4: Every fame tier 1-6 present
  const tiers = new Set(answers.map((a) => a.fame));
  const missing = [1, 2, 3, 4, 5, 6].filter((t) => !tiers.has(t));
  if (missing.length > 0) {
    console.error(`FAIL [${p.id}]: Missing fame tiers: ${missing.join(", ")} (count=${answers.length})`);
    failures++;
  }

  // Check 5: Challenger (fame 6) never has more than 1 answer
  const challengers = answers.filter((a) => a.fame === 6);
  if (challengers.length > 1) {
    console.error(
      `FAIL [${p.id}]: ${challengers.length} Challenger answers (${challengers.map((c) => c.name).join(", ")}) — max 1 allowed`
    );
    failures++;
  }
}

// ── Validate 365 days of published dailies ──────────────────────────────
const DAILY_SALT = process.env.DAILY_SALT || "off-meta-daily-v1";
function seededRandom(seed, index) {
  const hash = createHash("sha256").update(`${seed}:${index}`).digest();
  return hash.readUInt32BE(0) / 0x100000000;
}
function seededShuffle(arr, seed) {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(seededRandom(seed, i) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
const manualIds = new Set(["summoner-spells", "dragon-types", "objectives-on-rift"]);
const cats = { champion: [], item: [], esports: [], manual: [] };
for (const p of prompts) {
  if (manualIds.has(p.id)) cats.manual.push(p);
  else if (p.id.startsWith("item-")) cats.item.push(p);
  else if (
    p.id.startsWith("team-") ||
    p.id.startsWith("player-") ||
    p.id === "worlds-winners" ||
    p.id === "worlds-finalists" ||
    p.id === "msi-winners"
  ) {
    cats.esports.push(p);
  } else {
    cats.champion.push(p);
  }
}

let dailiesChecked = 0;
const startDate = new Date("2025-01-01T00:00:00Z");
for (let d = 0; d < 365; d++) {
  const dt = new Date(startDate.getTime() + d * 86400000).toISOString().slice(0, 10);
  const baseSeed = `league:${dt}:${DAILY_SALT}`;
  const sChamp = seededShuffle(cats.champion, `${baseSeed}:champ`);
  const sItem = seededShuffle(cats.item, `${baseSeed}:item`);
  const sEsports = seededShuffle(cats.esports, `${baseSeed}:esports`);
  const sManual = seededShuffle(cats.manual, `${baseSeed}:manual`);

  const picked = [];
  const used = new Set();
  const pick = (pool) => {
    for (const p of pool) {
      if (!used.has(p.id)) {
        picked.push(p);
        used.add(p.id);
        return true;
      }
    }
    return false;
  };
  for (let i = 0; i < 4; i++) pick(sChamp);
  pick(sItem);
  pick(sEsports);
  pick(sManual) || pick(sEsports) || pick(sItem) || pick(sChamp);

  if (picked.length !== 7 || used.size !== 7) {
    console.error(`FAIL [daily ${dt}]: Expected 7 unique prompts, got ${picked.length} (${used.size} unique)`);
    failures++;
  }
  dailiesChecked++;
}

console.log("");
console.log(`Checked ${prompts.length} prompts and ${dailiesChecked} published dailies.`);
if (failures === 0 && warnings === 0) {
  console.log("ALL CHECKS PASSED");
} else {
  if (failures > 0) console.log(`${failures} failure(s)`);
  if (warnings > 0) console.log(`${warnings} warning(s)`);
  if (failures > 0) process.exit(1);
}
