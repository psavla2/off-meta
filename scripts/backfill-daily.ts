/**
 * Upgrade-only retroactive backfill for Daily runs after pack/scoring fixes.
 *
 * Defaults to DRY RUN (no writes). Pass `--apply` to persist changes to Postgres.
 *
 * Usage:
 *   npx tsx scripts/backfill-daily.ts                   # Dry run for today (UTC)
 *   npx tsx scripts/backfill-daily.ts --date 2026-12-12 # Dry run for specific UTC date
 *   npx tsx scripts/backfill-daily.ts --date 2026-12-12 --apply
 */

import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import * as schema from "../src/lib/db/schema";
import { getPrompt, loadEntities } from "../src/lib/packs/loader";
import { matchGuess } from "../src/lib/matching/matcher";
import { FAME_TO_TIER, type AnswerTier } from "../src/lib/packs/types";
import { lpForTier, rankFromLP } from "../src/lib/scoring/tiers";
import { getTodayUtcDate } from "../src/lib/scoring/share";

function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv: string[]) {
  let date = getTodayUtcDate();
  let packId = "league";
  let apply = false;
  let allDates = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--apply") {
      apply = true;
    } else if (arg === "--all-dates") {
      allDates = true;
    } else if (arg === "--date" && argv[i + 1]) {
      date = argv[++i];
    } else if (arg === "--pack" && argv[i + 1]) {
      packId = argv[++i];
    }
  }

  return { date, packId, apply, allDates };
}

type UpgradeReason = "timeout_rescued" | "fallback_upgraded" | "curated_tier_fix";

interface PromptUpgrade {
  promptIndex: number;
  promptId: string;
  existingRowId: string | null;
  oldAnswer: string | null;
  oldTier: string | null;
  oldLp: number;
  newAnswer: string;
  newTier: AnswerTier;
  newLp: number;
  reason: UpgradeReason;
}

interface RunUpgrade {
  runId: string;
  dailyDate: string;
  oldTotalLp: number;
  newTotalLp: number;
  oldFinalRank: string | null;
  newFinalRank: string;
  promptUpgrades: PromptUpgrade[];
}

async function main() {
  loadEnvLocal();
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("ERROR: DATABASE_URL is not set (checked env and .env.local).");
    process.exit(1);
  }

  const { date, packId, apply, allDates } = parseArgs(process.argv.slice(2));
  const client = neon(dbUrl);
  const db = drizzle(client, { schema });

  // Show daily run volume by date for context
  const dateSummary = await db
    .select({
      dailyDate: schema.runs.dailyDate,
      count: sql<number>`count(*)`,
    })
    .from(schema.runs)
    .where(
      and(
        eq(schema.runs.packId, packId),
        eq(schema.runs.mode, "daily"),
        isNotNull(schema.runs.finishedAt)
      )
    )
    .groupBy(schema.runs.dailyDate)
    .orderBy(asc(schema.runs.dailyDate));

  console.log("=== Finished Daily Runs by UTC Date ===");
  for (const row of dateSummary) {
    console.log(`  ${row.dailyDate}: ${row.count} finished runs`);
  }
  console.log("");

  const targetCondition = allDates
    ? and(
        eq(schema.runs.packId, packId),
        eq(schema.runs.mode, "daily"),
        isNotNull(schema.runs.finishedAt)
      )
    : and(
        eq(schema.runs.packId, packId),
        eq(schema.runs.mode, "daily"),
        eq(schema.runs.dailyDate, date),
        isNotNull(schema.runs.finishedAt)
      );

  const finishedRuns = await db
    .select()
    .from(schema.runs)
    .where(targetCondition)
    .orderBy(asc(schema.runs.startedAt));

  console.log(
    `Mode: ${apply ? "APPLY (WRITING TO DB)" : "DRY RUN (no DB writes)"}`
  );
  console.log(
    `Scope: pack=${packId}, ${allDates ? "ALL dates" : `date=${date}`} (${finishedRuns.length} finished daily runs)\n`
  );

  if (finishedRuns.length === 0) {
    console.log("No finished daily runs found for target scope.");
    return;
  }

  // Load dynamic admin aliases & added answers for this pack
  const [aliasRows, addedAnswerRows] = await Promise.all([
    db
      .select()
      .from(schema.aliasAdditions)
      .where(eq(schema.aliasAdditions.packId, packId)),
    db
      .select()
      .from(schema.promptAnswerAdditions)
      .where(eq(schema.promptAnswerAdditions.packId, packId)),
  ]);
  const dynamicAliasesByPrompt = new Map<string, Map<string, string[]>>();
  for (const row of aliasRows) {
    let promptMap = dynamicAliasesByPrompt.get(row.promptId);
    if (!promptMap) {
      promptMap = new Map();
      dynamicAliasesByPrompt.set(row.promptId, promptMap);
    }
    const list = promptMap.get(row.canonical) ?? [];
    list.push(row.alias);
    promptMap.set(row.canonical, list);
  }
  const addedAnswersByPrompt = new Map<
    string,
    (typeof schema.promptAnswerAdditions.$inferSelect)[]
  >();
  for (const row of addedAnswerRows) {
    const list = addedAnswersByPrompt.get(row.promptId) ?? [];
    list.push(row);
    addedAnswersByPrompt.set(row.promptId, list);
  }

  const entities = loadEntities(packId);

  // Load run_prompts and guess_log via JOIN against target runs (avoids large IN (...) clauses)
  const runPromptsByRun = new Map<
    string,
    Map<number, typeof schema.runPrompts.$inferSelect>
  >();
  const guessLogsByRunPrompt = new Map<
    string,
    (typeof schema.guessLog.$inferSelect)[]
  >();

  const rpJoined = await db
    .select({ rp: schema.runPrompts })
    .from(schema.runPrompts)
    .innerJoin(schema.runs, eq(schema.runPrompts.runId, schema.runs.id))
    .where(targetCondition);

  for (const { rp } of rpJoined) {
    let byIdx = runPromptsByRun.get(rp.runId);
    if (!byIdx) {
      byIdx = new Map();
      runPromptsByRun.set(rp.runId, byIdx);
    }
    byIdx.set(rp.promptIndex, rp);
  }

  const glJoined = await db
    .select({ gl: schema.guessLog })
    .from(schema.guessLog)
    .innerJoin(schema.runs, eq(schema.guessLog.runId, schema.runs.id))
    .where(targetCondition)
    .orderBy(asc(schema.guessLog.id));

  for (const { gl } of glJoined) {
    const key = `${gl.runId}:${gl.promptId}`;
    const list = guessLogsByRunPrompt.get(key) ?? [];
    list.push(gl);
    guessLogsByRunPrompt.set(key, list);
  }

  // Cache merged answers per promptId
  const answersCache = new Map<
    string,
    NonNullable<ReturnType<typeof getPrompt>>["answers"]
  >();
  function getMergedAnswers(promptId: string) {
    if (answersCache.has(promptId)) return answersCache.get(promptId)!;
    const prompt = getPrompt(packId, promptId);
    if (!prompt) return null;
    const extra = dynamicAliasesByPrompt.get(promptId);
    const merged =
      extra && extra.size > 0
        ? prompt.answers.map((a) => {
            const added = extra.get(a.canonical);
            return added && added.length > 0
              ? { ...a, aliases: [...a.aliases, ...added] }
              : a;
          })
        : [...prompt.answers];
    const existingLower = new Set(merged.map((a) => a.canonical.toLowerCase()));
    for (const added of addedAnswersByPrompt.get(promptId) ?? []) {
      if (existingLower.has(added.canonical.toLowerCase())) continue;
      existingLower.add(added.canonical.toLowerCase());
      merged.push({
        canonical: added.canonical,
        aliases: Array.isArray(added.aliases) ? added.aliases.map(String) : [],
        fame: Math.max(1, Math.min(5, Math.round(added.fame))) as 1 | 2 | 3 | 4 | 5,
      });
    }
    answersCache.set(promptId, merged);
    return merged;
  }

  const upgrades: RunUpgrade[] = [];
  const reasonCounts: Record<UpgradeReason, number> = {
    timeout_rescued: 0,
    fallback_upgraded: 0,
    curated_tier_fix: 0,
  };
  const answerUpgradeCounts = new Map<string, number>();

  for (const run of finishedRuns) {
    const promptOrder = run.promptOrder as string[];
    const rpMap = runPromptsByRun.get(run.id) ?? new Map();
    const promptUpgrades: PromptUpgrade[] = [];
    let newTotalLp = 0;

    for (let idx = 0; idx < promptOrder.length; idx++) {
      const promptId = promptOrder[idx];
      const rp = rpMap.get(idx);
      const oldAnswer = rp?.answerGiven ?? null;
      const oldTier = rp?.tier ?? null;
      const oldLp = rp?.lpEarned ?? 0;

      const answers = getMergedAnswers(promptId);
      if (!answers) {
        newTotalLp += oldLp;
        continue;
      }

      let bestAnswer: string | null = oldAnswer;
      let bestTier: AnswerTier | null = (oldTier as AnswerTier | null) ?? null;
      let bestLp = oldLp;
      let bestReason: UpgradeReason | null = null;

      // 1. Check if the player's already-accepted answer was under-scored (early-day Iron bug)
      if (oldAnswer) {
        const matchedExisting = answers.find((a) => a.canonical === oldAnswer);
        if (matchedExisting) {
          const curatedTier = FAME_TO_TIER[matchedExisting.fame] ?? "iron";
          const curatedLp = lpForTier(curatedTier);
          if (curatedLp > bestLp) {
            bestAnswer = matchedExisting.canonical;
            bestTier = curatedTier;
            bestLp = curatedLp;
            bestReason = "curated_tier_fix";
          }
        }
      }

      // 2. Check every logged guess for this run + prompt against the updated answer pool
      const guesses = guessLogsByRunPrompt.get(`${run.id}:${promptId}`) ?? [];
      for (const g of guesses) {
        const match = matchGuess(g.rawInput, answers, entities);
        if (match.type !== "exact") continue;
        const tier = FAME_TO_TIER[match.answer.fame] ?? "iron";
        const lp = lpForTier(tier);
        if (lp > bestLp) {
          bestAnswer = match.answer.canonical;
          bestTier = tier;
          bestLp = lp;
          if (oldAnswer === null) {
            bestReason = "timeout_rescued";
          } else if (match.answer.canonical === oldAnswer) {
            bestReason = "curated_tier_fix";
          } else {
            bestReason = "fallback_upgraded";
          }
        }
      }

      newTotalLp += bestLp;

      if (bestReason && bestAnswer && bestTier && bestLp > oldLp) {
        promptUpgrades.push({
          promptIndex: idx,
          promptId,
          existingRowId: rp?.id ?? null,
          oldAnswer,
          oldTier,
          oldLp,
          newAnswer: bestAnswer,
          newTier: bestTier,
          newLp: bestLp,
          reason: bestReason,
        });
        reasonCounts[bestReason] += 1;
        const statKey = `${promptId} -> ${bestAnswer} (${bestTier})`;
        answerUpgradeCounts.set(
          statKey,
          (answerUpgradeCounts.get(statKey) ?? 0) + 1
        );
      }
    }

    const oldTotalLp = run.totalLp ?? 0;
    const newFinalRank = rankFromLP(newTotalLp);
    const runNeedsUpdate =
      promptUpgrades.length > 0 ||
      newTotalLp > oldTotalLp ||
      (newTotalLp === oldTotalLp && newFinalRank !== run.finalRank);

    if (runNeedsUpdate && newTotalLp >= oldTotalLp) {
      upgrades.push({
        runId: run.id,
        dailyDate: run.dailyDate ?? date,
        oldTotalLp,
        newTotalLp,
        oldFinalRank: run.finalRank,
        newFinalRank,
        promptUpgrades,
      });
    }
  }

  // Report summary
  const pctAffected = ((upgrades.length / finishedRuns.length) * 100).toFixed(1);
  const rankPromotions = upgrades.filter(
    (u) => u.oldFinalRank !== u.newFinalRank
  ).length;
  const totalLpDelta = upgrades.reduce(
    (sum, u) => sum + (u.newTotalLp - u.oldTotalLp),
    0
  );
  const avgLpGain =
    upgrades.length > 0 ? (totalLpDelta / upgrades.length).toFixed(1) : "0";

  console.log("=== Backfill Summary ===");
  console.log(
    `Affected runs: ${upgrades.length} / ${finishedRuns.length} (${pctAffected}%)`
  );
  console.log(`Rank promotions: ${rankPromotions}`);
  console.log(`Avg LP gain per affected run: +${avgLpGain} LP`);
  console.log("Upgraded prompts by reason:");
  console.log(`  - curated_tier_fix (early-day Iron bug): ${reasonCounts.curated_tier_fix}`);
  console.log(`  - timeout_rescued (previously missed, now valid): ${reasonCounts.timeout_rescued}`);
  console.log(`  - fallback_upgraded (rare answer rejected -> settled for lower LP): ${reasonCounts.fallback_upgraded}`);

  const topUpgrades = [...answerUpgradeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25);
  if (topUpgrades.length > 0) {
    console.log("\nTop upgraded answers:");
    for (const [label, count] of topUpgrades) {
      console.log(`  ${String(count).padStart(4)}x  ${label}`);
    }
  }

  if (!apply) {
    console.log(
      "\nDRY RUN complete — no rows modified. Re-run with --apply to commit these upgrades."
    );
    return;
  }

  console.log(`\nApplying ${upgrades.length} run upgrades to Postgres...`);
  let appliedRuns = 0;
  let appliedPrompts = 0;

  for (const u of upgrades) {
    for (const pu of u.promptUpgrades) {
      if (pu.existingRowId) {
        await db
          .update(schema.runPrompts)
          .set({
            answerGiven: pu.newAnswer,
            tier: pu.newTier,
            lpEarned: pu.newLp,
          })
          .where(eq(schema.runPrompts.id, pu.existingRowId));
      } else {
        const now = new Date();
        await db
          .insert(schema.runPrompts)
          .values({
            runId: u.runId,
            promptId: pu.promptId,
            promptIndex: pu.promptIndex,
            startedAt: now,
            answeredAt: now,
            answerGiven: pu.newAnswer,
            tier: pu.newTier,
            lpEarned: pu.newLp,
            answerPct: null,
          })
          .onConflictDoNothing();
      }
      appliedPrompts += 1;
    }

    await db
      .update(schema.runs)
      .set({
        totalLp: u.newTotalLp,
        finalRank: u.newFinalRank,
      })
      .where(eq(schema.runs.id, u.runId));

    appliedRuns += 1;
  }

  console.log(
    `DONE: Updated ${appliedRuns} runs and ${appliedPrompts} prompt rows.`
  );
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
