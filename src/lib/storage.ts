/**
 * Unified storage layer that switches between real (Postgres+Redis) and
 * in-memory mock depending on whether DATABASE_URL is configured.
 *
 * All API routes use this module instead of importing db/redis directly.
 */

import { hasExternalServices } from "./env";
import { mockDB } from "./db/mock";
import { mockRedis, mockGuessRateLimit } from "./redis/mock";
import type { RateLimitScope } from "./redis/rate-limit";

// ---- Types ----

export interface PlayerRecord {
  id: string;
  deviceId: string;
}

export interface RunRecord {
  id: string;
  playerId: string;
  packId: string;
  mode: string;
  dailyDate: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  totalLp: number | null;
  finalRank: string | null;
  runToken: string;
  promptOrder: string[];
}

export interface RunPromptRecord {
  promptIndex: number;
  answerGiven: string | null;
  tier: string | null;
  lpEarned: number;
  answerPct: number | null;
}

export interface AddedAnswerRecord {
  id: number;
  packId: string;
  promptId: string;
  canonical: string;
  fame: number;
  aliases: string[];
  createdAt: string;
}

// ---- Alias & Answer Addition caches (60s TTL per pack:prompt, invalidated immediately on write) ----
const ALIAS_CACHE_TTL_MS = 60_000;
const aliasCache = new Map<string, { expiresAt: number; map: Map<string, string[]> }>();
const addedAnswerCache = new Map<string, { expiresAt: number; rows: AddedAnswerRecord[] }>();

// ---- Storage API ----

export const storage = {
  // Players
  async findPlayerByDeviceId(deviceId: string): Promise<PlayerRecord | null> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { players } = await import("./db/schema");
      const { eq } = await import("drizzle-orm");

      const player = await db.query.players.findFirst({
        where: eq(players.deviceId, deviceId),
      });
      return player ? { id: player.id, deviceId: player.deviceId } : null;
    }

    const player = mockDB.findPlayerByDevice(deviceId);
    return player ? { id: player.id, deviceId: player.deviceId } : null;
  },

  async findOrCreatePlayer(deviceId: string): Promise<PlayerRecord> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { players } = await import("./db/schema");
      const { eq } = await import("drizzle-orm");

      let player = await db.query.players.findFirst({
        where: eq(players.deviceId, deviceId),
      });
      if (!player) {
        const [newPlayer] = await db
          .insert(players)
          .values({ deviceId })
          .returning();
        player = newPlayer;
      }
      return { id: player.id, deviceId: player.deviceId };
    }

    let player = mockDB.findPlayerByDevice(deviceId);
    if (!player) {
      player = mockDB.createPlayer(deviceId);
    }
    return { id: player.id, deviceId: player.deviceId };
  },

  // Runs
  async findDailyRun(
    playerId: string,
    packId: string,
    dailyDate: string
  ): Promise<RunRecord | null> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { runs } = await import("./db/schema");
      const { eq, and } = await import("drizzle-orm");

      const run = await db.query.runs.findFirst({
        where: and(
          eq(runs.playerId, playerId),
          eq(runs.packId, packId),
          eq(runs.dailyDate, dailyDate)
        ),
      });
      if (!run) return null;
      return {
        ...run,
        promptOrder: run.promptOrder as string[],
      };
    }

    const run = mockDB.findDailyRun(playerId, packId, dailyDate);
    return run ? { ...run, promptOrder: run.promptOrder } : null;
  },

  async createRun(run: RunRecord): Promise<void> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { runs } = await import("./db/schema");

      await db.insert(runs).values({
        id: run.id,
        playerId: run.playerId,
        packId: run.packId,
        mode: run.mode,
        dailyDate: run.dailyDate,
        runToken: run.runToken,
        promptOrder: run.promptOrder,
      });
      return;
    }

    mockDB.createRun(run);
  },

  async findRun(id: string): Promise<RunRecord | null> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { runs } = await import("./db/schema");
      const { eq } = await import("drizzle-orm");

      const run = await db.query.runs.findFirst({
        where: eq(runs.id, id),
      });
      if (!run) return null;
      return { ...run, promptOrder: run.promptOrder as string[] };
    }

    const run = mockDB.findRun(id);
    return run ? { ...run } : null;
  },

  async finishRun(
    id: string,
    totalLp: number,
    finalRank: string
  ): Promise<boolean> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { runs } = await import("./db/schema");
      const { eq, and, isNull } = await import("drizzle-orm");

      const updated = await db
        .update(runs)
        .set({ finishedAt: new Date(), totalLp, finalRank })
        .where(and(eq(runs.id, id), isNull(runs.finishedAt)))
        .returning({ id: runs.id });
      return updated.length > 0;
    }

    return mockDB.finishRunAtomic(id, totalLp, finalRank);
  },

  async saveRunPrompt(entry: {
    runId: string;
    promptId?: string;
    promptIndex: number;
    answerGiven: string | null;
    tier: string | null;
    lpEarned: number;
    answerPct: number | null;
  }): Promise<void> {
    const now = new Date();
    const promptId = entry.promptId ?? "";
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { runPrompts } = await import("./db/schema");

      await db
        .insert(runPrompts)
        .values({
          runId: entry.runId,
          promptId,
          promptIndex: entry.promptIndex,
          startedAt: now,
          answeredAt: now,
          answerGiven: entry.answerGiven,
          tier: entry.tier,
          lpEarned: entry.lpEarned,
          answerPct: entry.answerPct,
        })
        .onConflictDoNothing();
      return;
    }

    mockDB.addRunPrompt({
      id: crypto.randomUUID(),
      runId: entry.runId,
      promptId,
      promptIndex: entry.promptIndex,
      startedAt: now,
      answeredAt: now,
      answerGiven: entry.answerGiven,
      tier: entry.tier,
      lpEarned: entry.lpEarned,
      answerPct: entry.answerPct,
    });
  },

  async getRunPrompts(runId: string): Promise<RunPromptRecord[]> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { runPrompts } = await import("./db/schema");
      const { eq } = await import("drizzle-orm");

      const results = await db.query.runPrompts.findMany({
        where: eq(runPrompts.runId, runId),
        orderBy: (rp, { asc }) => [asc(rp.promptIndex)],
      });
      return results.map((rp) => ({
        promptIndex: rp.promptIndex,
        answerGiven: rp.answerGiven,
        tier: rp.tier,
        lpEarned: rp.lpEarned,
        answerPct: rp.answerPct,
      }));
    }

    return mockDB.getRunPrompts(runId).map((rp) => ({
      promptIndex: rp.promptIndex,
      answerGiven: rp.answerGiven,
      tier: rp.tier,
      lpEarned: rp.lpEarned,
      answerPct: rp.answerPct,
    }));
  },

  // Streaks
  async upsertStreak(
    playerId: string,
    packId: string,
    dailyDate: string
  ): Promise<void> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { streaks } = await import("./db/schema");
      const { sql } = await import("drizzle-orm");

      await db
        .insert(streaks)
        .values({
          playerId,
          packId,
          currentStreak: 1,
          maxStreak: 1,
          lastPlayed: dailyDate,
        })
        .onConflictDoUpdate({
          target: [streaks.playerId, streaks.packId],
          set: {
            currentStreak: sql`
              CASE
                WHEN ${streaks.lastPlayed} = (${dailyDate}::date - INTERVAL '1 day')::date
                THEN ${streaks.currentStreak} + 1
                ELSE 1
              END
            `,
            maxStreak: sql`
              GREATEST(${streaks.maxStreak},
                CASE
                  WHEN ${streaks.lastPlayed} = (${dailyDate}::date - INTERVAL '1 day')::date
                  THEN ${streaks.currentStreak} + 1
                  ELSE 1
                END
              )
            `,
            lastPlayed: dailyDate,
          },
        });
      return;
    }

    mockDB.upsertStreak(playerId, packId, dailyDate);
  },

  // Guess log
  async logGuess(entry: {
    runId: string;
    promptId: string;
    rawInput: string;
    normalized: string;
    matchResult: string;
    matchedTo: string | null;
  }): Promise<void> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { guessLog } = await import("./db/schema");

      await db.insert(guessLog).values(entry).catch(console.error);
      return;
    }

    mockDB.addGuessLog(entry);
  },

  // Percentile
  async getPercentile(
    packId: string,
    dailyDate: string,
    totalLp: number
  ): Promise<{ percentile: number; totalPlayers: number }> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { runs } = await import("./db/schema");
      const { eq, and, sql } = await import("drizzle-orm");

      const lowerCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(runs)
        .where(
          and(
            eq(runs.packId, packId),
            eq(runs.dailyDate, dailyDate),
            eq(runs.mode, "daily"),
            sql`${runs.totalLp} < ${totalLp}`
          )
        );
      const totalCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(runs)
        .where(
          and(
            eq(runs.packId, packId),
            eq(runs.dailyDate, dailyDate),
            eq(runs.mode, "daily"),
            sql`${runs.finishedAt} IS NOT NULL`
          )
        );

      const lower = Number(lowerCount[0]?.count || 0);
      const total = Number(totalCount[0]?.count || 1);
      return { percentile: Math.round((lower / total) * 100), totalPlayers: total };
    }

    const lower = mockDB.countRunsWithLowerLP(packId, dailyDate, totalLp);
    const total = Math.max(1, mockDB.countFinishedDailyRuns(packId, dailyDate));
    return { percentile: Math.round((lower / total) * 100), totalPlayers: total };
  },

  // LP Distribution histogram (14 bins of 50 LP: 0-49, 50-99, ..., 650-700)
  async getLpDistribution(
    packId: string,
    dailyDate: string
  ): Promise<number[]> {
    const BIN_COUNT = 14;
    const bins = new Array<number>(BIN_COUNT).fill(0);

    const addScore = (lp: number) => {
      const clamped = Math.max(0, Math.min(700, lp));
      const idx = Math.min(BIN_COUNT - 1, Math.floor(clamped / 50));
      bins[idx] += 1;
    };

    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { runs } = await import("./db/schema");
      const { eq, and, sql } = await import("drizzle-orm");

      const rows = await db
        .select({ totalLp: runs.totalLp })
        .from(runs)
        .where(
          and(
            eq(runs.packId, packId),
            eq(runs.dailyDate, dailyDate),
            eq(runs.mode, "daily"),
            sql`${runs.finishedAt} IS NOT NULL`,
            sql`${runs.totalLp} IS NOT NULL`
          )
        );
      for (const r of rows) {
        if (typeof r.totalLp === "number") addScore(r.totalLp);
      }
      return bins;
    }

    for (const lp of mockDB.getDailyLpScores(packId, dailyDate)) {
      addScore(lp);
    }
    return bins;
  },

  // Answer reports ("This should count")
  async saveAnswerReport(entry: {
    dailyId: number;
    promptId: string;
    guess: string;
    timestamp?: string;
  }): Promise<void> {
    const createdAt = entry.timestamp ? new Date(entry.timestamp) : new Date();
    const validDate = Number.isNaN(createdAt.getTime()) ? new Date() : createdAt;

    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { answerReports } = await import("./db/schema");

      await db.insert(answerReports).values({
        dailyId: entry.dailyId,
        promptId: entry.promptId,
        guess: entry.guess,
        createdAt: validDate,
      });
      return;
    }

    mockDB.addAnswerReport({
      dailyId: entry.dailyId,
      promptId: entry.promptId,
      guess: entry.guess,
      createdAt: validDate,
    });
  },

  async getGroupedReports(limit = 100): Promise<
    { promptId: string; guess: string; count: number; lastReported: string }[]
  > {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { answerReports } = await import("./db/schema");
      const { sql, desc } = await import("drizzle-orm");

      const results = await db
        .select({
          promptId: answerReports.promptId,
          guess: answerReports.guess,
          count: sql<number>`count(*)`.as("count"),
          lastReported: sql<string>`max(${answerReports.createdAt})`.as(
            "last_reported"
          ),
        })
        .from(answerReports)
        .groupBy(answerReports.promptId, answerReports.guess)
        .orderBy(desc(sql`count(*)`))
        .limit(limit);

      return results.map((r) => ({
        promptId: r.promptId,
        guess: r.guess,
        count: Number(r.count),
        lastReported: r.lastReported,
      }));
    }

    return mockDB.getGroupedReports(limit);
  },

  async deleteAnswerReport(promptId: string, guess: string): Promise<number> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { answerReports } = await import("./db/schema");
      const { and, eq } = await import("drizzle-orm");

      const deleted = await db
        .delete(answerReports)
        .where(
          and(
            eq(answerReports.promptId, promptId),
            eq(answerReports.guess, guess)
          )
        )
        .returning({ id: answerReports.id });
      return deleted.length;
    }

    return mockDB.deleteAnswerReport(promptId, guess);
  },

  // Question suggestions ("Got an idea for a question?")
  async saveQuestionSuggestion(entry: {
    promptText: string;
    exampleAnswers?: string | null;
  }): Promise<void> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { questionSuggestions } = await import("./db/schema");

      await db.insert(questionSuggestions).values({
        promptText: entry.promptText,
        exampleAnswers: entry.exampleAnswers ?? null,
      });
      return;
    }

    mockDB.addQuestionSuggestion({
      promptText: entry.promptText,
      exampleAnswers: entry.exampleAnswers ?? null,
    });
  },

  async getQuestionSuggestions(limit = 100): Promise<
    {
      id: number;
      promptText: string;
      exampleAnswers: string | null;
      createdAt: string;
    }[]
  > {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { questionSuggestions } = await import("./db/schema");
      const { desc } = await import("drizzle-orm");

      const rows = await db
        .select()
        .from(questionSuggestions)
        .orderBy(desc(questionSuggestions.createdAt))
        .limit(limit);

      return rows.map((r) => ({
        id: r.id,
        promptText: r.promptText,
        exampleAnswers: r.exampleAnswers,
        createdAt: r.createdAt.toISOString(),
      }));
    }

    return mockDB.getQuestionSuggestions(limit);
  },

  // Persisted pick counts (combined with Redis pick_buffer for accurate live rarity)
  async getPersistedPickCount(
    packId: string,
    promptId: string,
    canonical: string
  ): Promise<{ answerCount: number; totalPlayers: number }> {
    if (!hasExternalServices()) {
      return { answerCount: 0, totalPlayers: 0 };
    }

    const { db } = await import("./db/client");
    const { pickCounts, promptTotals } = await import("./db/schema");
    const { eq, and } = await import("drizzle-orm");

    const [answerRows, totalRows] = await Promise.all([
      db
        .select({ playerCount: pickCounts.playerCount })
        .from(pickCounts)
        .where(
          and(
            eq(pickCounts.packId, packId),
            eq(pickCounts.promptId, promptId),
            eq(pickCounts.canonical, canonical)
          )
        ),
      db
        .select({ totalPlayers: promptTotals.totalPlayers })
        .from(promptTotals)
        .where(
          and(
            eq(promptTotals.packId, packId),
            eq(promptTotals.promptId, promptId)
          )
        ),
    ]);

    return {
      answerCount: answerRows[0]?.playerCount ?? 0,
      totalPlayers: totalRows[0]?.totalPlayers ?? 0,
    };
  },

  async getAllPersistedPickCounts(
    packId: string,
    promptId: string
  ): Promise<{ counts: Map<string, number>; totalPlayers: number }> {
    const counts = new Map<string, number>();
    if (!hasExternalServices()) {
      return { counts, totalPlayers: 0 };
    }

    const { db } = await import("./db/client");
    const { pickCounts, promptTotals } = await import("./db/schema");
    const { eq, and } = await import("drizzle-orm");

    const [rows, totals] = await Promise.all([
      db
        .select({
          canonical: pickCounts.canonical,
          playerCount: pickCounts.playerCount,
        })
        .from(pickCounts)
        .where(
          and(eq(pickCounts.packId, packId), eq(pickCounts.promptId, promptId))
        ),
      db
        .select({ totalPlayers: promptTotals.totalPlayers })
        .from(promptTotals)
        .where(
          and(
            eq(promptTotals.packId, packId),
            eq(promptTotals.promptId, promptId)
          )
        ),
    ]);

    for (const r of rows) {
      counts.set(r.canonical, r.playerCount);
    }
    return { counts, totalPlayers: totals[0]?.totalPlayers ?? 0 };
  },

  async getRejectedGuesses(
    promptId: string,
    limit = 50
  ): Promise<
    { raw: string; normalized: string; count: number; matchResult: string }[]
  > {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { guessLog } = await import("./db/schema");
      const { eq, and, sql, desc } = await import("drizzle-orm");

      const results = await db
        .select({
          normalized: guessLog.normalized,
          rawInput: guessLog.rawInput,
          matchResult: guessLog.matchResult,
          count: sql<number>`count(*)`.as("count"),
        })
        .from(guessLog)
        .where(
          and(
            eq(guessLog.promptId, promptId),
            eq(guessLog.matchResult, "noMatch")
          )
        )
        .groupBy(guessLog.normalized, guessLog.rawInput, guessLog.matchResult)
        .orderBy(desc(sql`count(*)`))
        .limit(limit);

      return results.map((r) => ({
        raw: r.rawInput,
        normalized: r.normalized,
        count: Number(r.count),
        matchResult: r.matchResult,
      }));
    }

    return mockDB.getRejectedGuesses(promptId, limit);
  },

  // Dynamic admin-added aliases (merged into prompt answers at match time)
  async addAlias(entry: {
    packId: string;
    promptId: string;
    canonical: string;
    alias: string;
  }): Promise<void> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { aliasAdditions } = await import("./db/schema");

      await db
        .insert(aliasAdditions)
        .values(entry)
        .onConflictDoNothing();
    } else {
      mockDB.addAlias(entry);
    }

    aliasCache.delete(`${entry.packId}:${entry.promptId}`);
  },

  async getAliasesForPrompt(
    packId: string,
    promptId: string
  ): Promise<Map<string, string[]>> {
    const cacheKey = `${packId}:${promptId}`;
    const cached = aliasCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.map;
    }

    let map: Map<string, string[]>;
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { aliasAdditions } = await import("./db/schema");
      const { eq, and } = await import("drizzle-orm");

      const rows = await db
        .select({
          canonical: aliasAdditions.canonical,
          alias: aliasAdditions.alias,
        })
        .from(aliasAdditions)
        .where(
          and(
            eq(aliasAdditions.packId, packId),
            eq(aliasAdditions.promptId, promptId)
          )
        );

      map = new Map<string, string[]>();
      for (const r of rows) {
        const list = map.get(r.canonical) ?? [];
        list.push(r.alias);
        map.set(r.canonical, list);
      }
    } else {
      map = mockDB.getAliasesForPrompt(packId, promptId);
    }

    aliasCache.set(cacheKey, {
      expiresAt: Date.now() + ALIAS_CACHE_TTL_MS,
      map,
    });
    return map;
  },

  // Dynamic admin-added full answers (merged into prompt answers at match & display time)
  async addPromptAnswer(entry: {
    packId: string;
    promptId: string;
    canonical: string;
    fame: number;
    aliases: string[];
  }): Promise<AddedAnswerRecord> {
    const safeFame = Math.max(1, Math.min(5, Math.round(entry.fame)));
    const cleanAliases = Array.from(
      new Set(
        entry.aliases
          .map((a) => a.trim())
          .filter((a) => a.length > 0 && a.toLowerCase() !== entry.canonical.toLowerCase())
      )
    );

    let record: AddedAnswerRecord;
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { promptAnswerAdditions } = await import("./db/schema");
      const { sql } = await import("drizzle-orm");

      const [row] = await db
        .insert(promptAnswerAdditions)
        .values({
          packId: entry.packId,
          promptId: entry.promptId,
          canonical: entry.canonical,
          fame: safeFame,
          aliases: cleanAliases,
        })
        .onConflictDoUpdate({
          target: [
            promptAnswerAdditions.packId,
            promptAnswerAdditions.promptId,
            promptAnswerAdditions.canonical,
          ],
          set: {
            fame: safeFame,
            aliases: sql`COALESCE(${promptAnswerAdditions.aliases}, '[]'::jsonb) || ${JSON.stringify(cleanAliases)}::jsonb`,
          },
        })
        .returning();

      record = {
        id: row.id,
        packId: row.packId,
        promptId: row.promptId,
        canonical: row.canonical,
        fame: row.fame,
        aliases: Array.isArray(row.aliases)
          ? Array.from(new Set((row.aliases as unknown[]).map(String)))
          : [],
        createdAt: row.createdAt.toISOString(),
      };
    } else {
      const created = mockDB.addPromptAnswer({
        ...entry,
        fame: safeFame,
        aliases: cleanAliases,
      });
      record = {
        ...created,
        createdAt: created.createdAt.toISOString(),
      };
    }

    addedAnswerCache.delete(`${entry.packId}:${entry.promptId}`);
    return record;
  },

  async getAddedAnswersForPrompt(
    packId: string,
    promptId: string
  ): Promise<AddedAnswerRecord[]> {
    const cacheKey = `${packId}:${promptId}`;
    const cached = addedAnswerCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.rows;
    }

    let rows: AddedAnswerRecord[];
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { promptAnswerAdditions } = await import("./db/schema");
      const { and, eq } = await import("drizzle-orm");

      const dbRows = await db
        .select()
        .from(promptAnswerAdditions)
        .where(
          and(
            eq(promptAnswerAdditions.packId, packId),
            eq(promptAnswerAdditions.promptId, promptId)
          )
        );
      rows = dbRows.map((r) => ({
        id: r.id,
        packId: r.packId,
        promptId: r.promptId,
        canonical: r.canonical,
        fame: r.fame,
        aliases: Array.isArray(r.aliases)
          ? Array.from(new Set((r.aliases as unknown[]).map(String)))
          : [],
        createdAt: r.createdAt.toISOString(),
      }));
    } else {
      rows = mockDB.getAddedAnswersForPrompt(packId, promptId);
    }

    addedAnswerCache.set(cacheKey, {
      expiresAt: Date.now() + ALIAS_CACHE_TTL_MS,
      rows,
    });
    return rows;
  },

  async listAddedAnswers(packId: string): Promise<AddedAnswerRecord[]> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { promptAnswerAdditions } = await import("./db/schema");
      const { desc, eq } = await import("drizzle-orm");

      const dbRows = await db
        .select()
        .from(promptAnswerAdditions)
        .where(eq(promptAnswerAdditions.packId, packId))
        .orderBy(desc(promptAnswerAdditions.createdAt));
      return dbRows.map((r) => ({
        id: r.id,
        packId: r.packId,
        promptId: r.promptId,
        canonical: r.canonical,
        fame: r.fame,
        aliases: Array.isArray(r.aliases)
          ? Array.from(new Set((r.aliases as unknown[]).map(String)))
          : [],
        createdAt: r.createdAt.toISOString(),
      }));
    }

    return mockDB.listAddedAnswers(packId);
  },

  async deletePromptAnswer(id: number): Promise<boolean> {
    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { promptAnswerAdditions } = await import("./db/schema");
      const { eq } = await import("drizzle-orm");

      const deleted = await db
        .delete(promptAnswerAdditions)
        .where(eq(promptAnswerAdditions.id, id))
        .returning({
          packId: promptAnswerAdditions.packId,
          promptId: promptAnswerAdditions.promptId,
        });
      if (deleted.length === 0) return false;
      addedAnswerCache.delete(`${deleted[0].packId}:${deleted[0].promptId}`);
      return true;
    }

    const removed = mockDB.deletePromptAnswer(id);
    if (!removed) return false;
    addedAnswerCache.delete(`${removed.packId}:${removed.promptId}`);
    return true;
  },

  async getAdminPlayStats(days = 14): Promise<{
    totalUniquePlayers: number;
    totalRuns: number;
    totalCompletedRuns: number;
    daily: {
      date: string;
      uniquePlayers: number;
      dailyStarted: number;
      dailyCompleted: number;
      unlimitedStarted: number;
      unlimitedCompleted: number;
      avgDailyLp: number | null;
    }[];
  }> {
    const safeDays = Math.max(1, Math.min(90, Math.floor(days)));

    if (hasExternalServices()) {
      const { db } = await import("./db/client");
      const { players, runs } = await import("./db/schema");
      const { sql } = await import("drizzle-orm");

      const [playerTotals, runTotals, perDayRows] = await Promise.all([
        db.select({ count: sql<number>`count(*)` }).from(players),
        db
          .select({
            totalRuns: sql<number>`count(*)`,
            completedRuns: sql<number>`count(*) filter (where ${runs.finishedAt} is not null)`,
          })
          .from(runs),
        db.execute(sql`
          SELECT
            COALESCE(daily_date::text, to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')) AS day,
            COUNT(DISTINCT player_id)::int AS unique_players,
            COUNT(*) FILTER (WHERE mode = 'daily')::int AS daily_started,
            COUNT(*) FILTER (WHERE mode = 'daily' AND finished_at IS NOT NULL)::int AS daily_completed,
            COUNT(*) FILTER (WHERE mode = 'unlimited')::int AS unlimited_started,
            COUNT(*) FILTER (WHERE mode = 'unlimited' AND finished_at IS NOT NULL)::int AS unlimited_completed,
            ROUND(AVG(total_lp) FILTER (WHERE mode = 'daily' AND finished_at IS NOT NULL))::int AS avg_daily_lp
          FROM runs
          GROUP BY 1
          ORDER BY 1 DESC
          LIMIT ${safeDays}
        `),
      ]);

      const rawRows = (
        Array.isArray(perDayRows)
          ? perDayRows
          : (perDayRows as { rows?: Record<string, unknown>[] }).rows ?? []
      ) as Record<string, unknown>[];

      return {
        totalUniquePlayers: Number(playerTotals[0]?.count ?? 0),
        totalRuns: Number(runTotals[0]?.totalRuns ?? 0),
        totalCompletedRuns: Number(runTotals[0]?.completedRuns ?? 0),
        daily: rawRows.map((r) => ({
          date: String(r.day ?? ""),
          uniquePlayers: Number(r.unique_players ?? 0),
          dailyStarted: Number(r.daily_started ?? 0),
          dailyCompleted: Number(r.daily_completed ?? 0),
          unlimitedStarted: Number(r.unlimited_started ?? 0),
          unlimitedCompleted: Number(r.unlimited_completed ?? 0),
          avgDailyLp: r.avg_daily_lp === null || r.avg_daily_lp === undefined ? null : Number(r.avg_daily_lp),
        })),
      };
    }

    return mockDB.getAdminPlayStats(safeDays);
  },
};

// ---- Redis operations ----

export const kv = {
  async get<T = string>(key: string): Promise<T | null> {
    if (hasExternalServices()) {
      const { redis } = await import("./redis/client");
      return redis.get<T>(key);
    }
    return mockRedis.get<T>(key);
  },

  async mget<T = number>(keys: string[]): Promise<(T | null)[]> {
    if (keys.length === 0) return [];
    if (hasExternalServices()) {
      const { redis } = await import("./redis/client");
      const res = await redis.mget<T[]>(...keys);
      return Array.isArray(res) ? res : keys.map(() => null);
    }
    return mockRedis.mget<T>(keys);
  },

  async set(
    key: string,
    value: string | number | object,
    opts?: { ex?: number }
  ): Promise<void> {
    if (hasExternalServices()) {
      const { redis } = await import("./redis/client");
      if (opts?.ex) {
        await redis.set(key, value, { ex: opts.ex });
      } else {
        await redis.set(key, value);
      }
      return;
    }
    await mockRedis.set(key, value, opts);
  },

  async incr(key: string): Promise<number> {
    if (hasExternalServices()) {
      const { redis } = await import("./redis/client");
      return redis.incr(key);
    }
    return mockRedis.incr(key);
  },

  async del(key: string): Promise<void> {
    if (hasExternalServices()) {
      const { redis } = await import("./redis/client");
      await redis.del(key);
      return;
    }
    await mockRedis.del(key);
  },

  async rateLimit(
    key: string,
    scope: RateLimitScope = "guess"
  ): Promise<{ success: boolean }> {
    if (hasExternalServices()) {
      const { getRateLimiter } = await import("./redis/rate-limit");
      return getRateLimiter(scope).limit(key);
    }
    return mockGuessRateLimit.limit(key);
  },
};
