/**
 * In-memory mock database for local development without Postgres.
 * Stores everything in Maps — resets on server restart.
 */

interface Player {
  id: string;
  deviceId: string;
  displayName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface Run {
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

interface RunPrompt {
  id: string;
  runId: string;
  promptId: string;
  promptIndex: number;
  startedAt: Date;
  answeredAt: Date | null;
  answerGiven: string | null;
  tier: string | null;
  lpEarned: number;
  answerPct: number | null;
}

interface Streak {
  playerId: string;
  packId: string;
  currentStreak: number;
  maxStreak: number;
  lastPlayed: string | null;
}

interface GuessLogEntry {
  id: number;
  runId: string;
  promptId: string;
  rawInput: string;
  normalized: string;
  matchResult: string;
  matchedTo: string | null;
  createdAt: Date;
}

interface AnswerReportEntry {
  id: number;
  dailyId: number;
  promptId: string;
  guess: string;
  createdAt: Date;
}

interface QuestionSuggestionEntry {
  id: number;
  promptText: string;
  exampleAnswers: string | null;
  createdAt: Date;
}

interface AliasAdditionEntry {
  packId: string;
  promptId: string;
  canonical: string;
  alias: string;
  createdAt: Date;
}

interface PromptAnswerAdditionEntry {
  id: number;
  packId: string;
  promptId: string;
  canonical: string;
  fame: number;
  aliases: string[];
  createdAt: Date;
}

class MockDB {
  players = new Map<string, Player>();
  playersByDevice = new Map<string, Player>();
  runs = new Map<string, Run>();
  runPrompts = new Map<string, RunPrompt[]>();
  streaks = new Map<string, Streak>();
  guessLog: GuessLogEntry[] = [];
  answerReports: AnswerReportEntry[] = [];
  questionSuggestions: QuestionSuggestionEntry[] = [];
  aliasAdditions: AliasAdditionEntry[] = [];
  promptAnswerAdditions: PromptAnswerAdditionEntry[] = [];
  private nextGuessId = 1;
  private nextReportId = 1;
  private nextSuggestionId = 1;
  private nextAnswerAdditionId = 1;

  findPlayerByDevice(deviceId: string): Player | undefined {
    return this.playersByDevice.get(deviceId);
  }

  createPlayer(deviceId: string): Player {
    const player: Player = {
      id: crypto.randomUUID(),
      deviceId,
      displayName: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.players.set(player.id, player);
    this.playersByDevice.set(deviceId, player);
    return player;
  }

  findRun(id: string): Run | undefined {
    return this.runs.get(id);
  }

  findDailyRun(playerId: string, packId: string, dailyDate: string): Run | undefined {
    for (const run of this.runs.values()) {
      if (
        run.playerId === playerId &&
        run.packId === packId &&
        run.dailyDate === dailyDate
      ) {
        return run;
      }
    }
    return undefined;
  }

  createRun(run: Run): Run {
    this.runs.set(run.id, run);
    this.runPrompts.set(run.id, []);
    return run;
  }

  updateRun(id: string, updates: Partial<Run>): void {
    const run = this.runs.get(id);
    if (run) {
      Object.assign(run, updates);
    }
  }

  getRunPrompts(runId: string): RunPrompt[] {
    return (this.runPrompts.get(runId) || []).sort(
      (a, b) => a.promptIndex - b.promptIndex
    );
  }

  addRunPrompt(rp: RunPrompt): void {
    const list = this.runPrompts.get(rp.runId) || [];
    // Idempotent on (runId, promptIndex) — mirrors Postgres unique index
    if (list.some((existing) => existing.promptIndex === rp.promptIndex)) {
      return;
    }
    list.push(rp);
    this.runPrompts.set(rp.runId, list);
  }

  finishRunAtomic(id: string, totalLp: number, finalRank: string): boolean {
    const run = this.runs.get(id);
    if (!run || run.finishedAt) return false;
    run.finishedAt = new Date();
    run.totalLp = totalLp;
    run.finalRank = finalRank;
    return true;
  }

  getRejectedGuesses(
    promptId: string,
    limit = 50
  ): { raw: string; normalized: string; count: number; matchResult: string }[] {
    const grouped = new Map<
      string,
      { raw: string; normalized: string; count: number; matchResult: string }
    >();
    for (const g of this.guessLog) {
      if (g.promptId !== promptId || g.matchResult !== "noMatch") continue;
      const key = `${g.normalized}\0${g.rawInput}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        grouped.set(key, {
          raw: g.rawInput,
          normalized: g.normalized,
          count: 1,
          matchResult: g.matchResult,
        });
      }
    }
    return Array.from(grouped.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  upsertStreak(playerId: string, packId: string, dailyDate: string): void {
    const key = `${playerId}:${packId}`;
    const existing = this.streaks.get(key);

    if (!existing) {
      this.streaks.set(key, {
        playerId,
        packId,
        currentStreak: 1,
        maxStreak: 1,
        lastPlayed: dailyDate,
      });
      return;
    }

    // Check if consecutive day
    const lastDate = existing.lastPlayed ? new Date(existing.lastPlayed) : null;
    const thisDate = new Date(dailyDate);
    const diffDays = lastDate
      ? Math.round(
          (thisDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24)
        )
      : 999;

    if (diffDays === 1) {
      existing.currentStreak += 1;
      existing.maxStreak = Math.max(existing.maxStreak, existing.currentStreak);
    } else if (diffDays > 1) {
      existing.currentStreak = 1;
    }
    existing.lastPlayed = dailyDate;
  }

  addGuessLog(entry: Omit<GuessLogEntry, "id" | "createdAt">): void {
    this.guessLog.push({
      ...entry,
      id: this.nextGuessId++,
      createdAt: new Date(),
    });
  }

  countRunsWithLowerLP(
    packId: string,
    dailyDate: string,
    totalLp: number
  ): number {
    let count = 0;
    for (const run of this.runs.values()) {
      if (
        run.packId === packId &&
        run.dailyDate === dailyDate &&
        run.mode === "daily" &&
        run.finishedAt &&
        run.totalLp !== null &&
        run.totalLp < totalLp
      ) {
        count++;
      }
    }
    return count;
  }

  countFinishedDailyRuns(packId: string, dailyDate: string): number {
    let count = 0;
    for (const run of this.runs.values()) {
      if (
        run.packId === packId &&
        run.dailyDate === dailyDate &&
        run.mode === "daily" &&
        run.finishedAt
      ) {
        count++;
      }
    }
    return count;
  }

  getDailyLpScores(packId: string, dailyDate: string): number[] {
    const scores: number[] = [];
    for (const run of this.runs.values()) {
      if (
        run.packId === packId &&
        run.dailyDate === dailyDate &&
        run.mode === "daily" &&
        run.finishedAt &&
        run.totalLp !== null
      ) {
        scores.push(run.totalLp);
      }
    }
    return scores;
  }

  addAnswerReport(entry: {
    dailyId: number;
    promptId: string;
    guess: string;
    createdAt?: Date;
  }): void {
    this.answerReports.push({
      id: this.nextReportId++,
      dailyId: entry.dailyId,
      promptId: entry.promptId,
      guess: entry.guess,
      createdAt: entry.createdAt ?? new Date(),
    });
  }

  deleteAnswerReport(promptId: string, guess: string): number {
    const before = this.answerReports.length;
    this.answerReports = this.answerReports.filter(
      (r) => !(r.promptId === promptId && r.guess === guess)
    );
    return before - this.answerReports.length;
  }

  getGroupedReports(limit = 100): {
    promptId: string;
    guess: string;
    count: number;
    lastReported: string;
  }[] {
    const grouped = new Map<
      string,
      { promptId: string; guess: string; count: number; lastReported: Date }
    >();
    for (const r of this.answerReports) {
      const key = `${r.promptId}\0${r.guess.toLowerCase()}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.count += 1;
        if (r.createdAt > existing.lastReported) {
          existing.lastReported = r.createdAt;
        }
      } else {
        grouped.set(key, {
          promptId: r.promptId,
          guess: r.guess,
          count: 1,
          lastReported: r.createdAt,
        });
      }
    }
    return Array.from(grouped.values())
      .sort((a, b) => b.count - a.count || b.lastReported.getTime() - a.lastReported.getTime())
      .slice(0, limit)
      .map((r) => ({
        promptId: r.promptId,
        guess: r.guess,
        count: r.count,
        lastReported: r.lastReported.toISOString(),
      }));
  }

  addQuestionSuggestion(entry: {
    promptText: string;
    exampleAnswers: string | null;
    createdAt?: Date;
  }): void {
    this.questionSuggestions.push({
      id: this.nextSuggestionId++,
      promptText: entry.promptText,
      exampleAnswers: entry.exampleAnswers,
      createdAt: entry.createdAt ?? new Date(),
    });
  }

  getQuestionSuggestions(limit = 100): {
    id: number;
    promptText: string;
    exampleAnswers: string | null;
    createdAt: string;
  }[] {
    return [...this.questionSuggestions]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((s) => ({
        id: s.id,
        promptText: s.promptText,
        exampleAnswers: s.exampleAnswers,
        createdAt: s.createdAt.toISOString(),
      }));
  }

  addAlias(entry: {
    packId: string;
    promptId: string;
    canonical: string;
    alias: string;
  }): void {
    const exists = this.aliasAdditions.some(
      (a) =>
        a.packId === entry.packId &&
        a.promptId === entry.promptId &&
        a.canonical === entry.canonical &&
        a.alias.toLowerCase() === entry.alias.toLowerCase()
    );
    if (!exists) {
      this.aliasAdditions.push({ ...entry, createdAt: new Date() });
    }
  }

  getAliasesForPrompt(packId: string, promptId: string): Map<string, string[]> {
    const map = new Map<string, string[]>();
    for (const a of this.aliasAdditions) {
      if (a.packId !== packId || a.promptId !== promptId) continue;
      const list = map.get(a.canonical) ?? [];
      list.push(a.alias);
      map.set(a.canonical, list);
    }
    return map;
  }

  addPromptAnswer(entry: {
    packId: string;
    promptId: string;
    canonical: string;
    fame: number;
    aliases: string[];
  }): PromptAnswerAdditionEntry {
    const existing = this.promptAnswerAdditions.find(
      (a) =>
        a.packId === entry.packId &&
        a.promptId === entry.promptId &&
        a.canonical.toLowerCase() === entry.canonical.toLowerCase()
    );
    if (existing) {
      existing.fame = entry.fame;
      existing.aliases = Array.from(new Set([...existing.aliases, ...entry.aliases]));
      return existing;
    }
    const created: PromptAnswerAdditionEntry = {
      id: this.nextAnswerAdditionId++,
      packId: entry.packId,
      promptId: entry.promptId,
      canonical: entry.canonical,
      fame: entry.fame,
      aliases: entry.aliases,
      createdAt: new Date(),
    };
    this.promptAnswerAdditions.push(created);
    return created;
  }

  getAddedAnswersForPrompt(packId: string, promptId: string): {
    id: number;
    packId: string;
    promptId: string;
    canonical: string;
    fame: number;
    aliases: string[];
    createdAt: string;
  }[] {
    return this.promptAnswerAdditions
      .filter((a) => a.packId === packId && a.promptId === promptId)
      .map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      }));
  }

  listAddedAnswers(packId: string): {
    id: number;
    packId: string;
    promptId: string;
    canonical: string;
    fame: number;
    aliases: string[];
    createdAt: string;
  }[] {
    return [...this.promptAnswerAdditions]
      .filter((a) => a.packId === packId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      }));
  }

  deletePromptAnswer(id: number): { packId: string; promptId: string } | null {
    const idx = this.promptAnswerAdditions.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const [removed] = this.promptAnswerAdditions.splice(idx, 1);
    return { packId: removed.packId, promptId: removed.promptId };
  }

  getAdminPlayStats(days = 14) {
    const byDay = new Map<
      string,
      {
        players: Set<string>;
        dailyStarted: number;
        dailyCompleted: number;
        unlimitedStarted: number;
        unlimitedCompleted: number;
        lpSum: number;
        lpCount: number;
      }
    >();

    let totalRuns = 0;
    let totalCompletedRuns = 0;

    for (const run of this.runs.values()) {
      totalRuns += 1;
      if (run.finishedAt) totalCompletedRuns += 1;
      const day = run.dailyDate || run.startedAt.toISOString().slice(0, 10);
      let entry = byDay.get(day);
      if (!entry) {
        entry = {
          players: new Set(),
          dailyStarted: 0,
          dailyCompleted: 0,
          unlimitedStarted: 0,
          unlimitedCompleted: 0,
          lpSum: 0,
          lpCount: 0,
        };
        byDay.set(day, entry);
      }
      entry.players.add(run.playerId);
      if (run.mode === "daily") {
        entry.dailyStarted += 1;
        if (run.finishedAt) {
          entry.dailyCompleted += 1;
          if (typeof run.totalLp === "number") {
            entry.lpSum += run.totalLp;
            entry.lpCount += 1;
          }
        }
      } else {
        entry.unlimitedStarted += 1;
        if (run.finishedAt) entry.unlimitedCompleted += 1;
      }
    }

    const daily = Array.from(byDay.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, days)
      .map(([date, e]) => ({
        date,
        uniquePlayers: e.players.size,
        dailyStarted: e.dailyStarted,
        dailyCompleted: e.dailyCompleted,
        unlimitedStarted: e.unlimitedStarted,
        unlimitedCompleted: e.unlimitedCompleted,
        avgDailyLp: e.lpCount > 0 ? Math.round(e.lpSum / e.lpCount) : null,
      }));

    return {
      totalUniquePlayers: this.players.size,
      totalRuns,
      totalCompletedRuns,
      daily,
    };
  }
}

const globalForMockDB = globalThis as unknown as {
  __offMetaMockDB?: MockDB;
};

function getMockDB(): MockDB {
  const existing = globalForMockDB.__offMetaMockDB;
  // Re-instantiate if missing or stale after HMR added new methods/fields
  if (
    existing &&
    typeof existing.getAliasesForPrompt === "function" &&
    typeof existing.getQuestionSuggestions === "function" &&
    typeof existing.finishRunAtomic === "function" &&
    typeof existing.getRejectedGuesses === "function" &&
    typeof existing.getAdminPlayStats === "function" &&
    Array.isArray(existing.aliasAdditions)
  ) {
    return existing;
  }
  const fresh = new MockDB();
  if (existing) {
    // Preserve existing maps/arrays across HMR
    fresh.players = existing.players ?? fresh.players;
    fresh.playersByDevice = existing.playersByDevice ?? fresh.playersByDevice;
    fresh.runs = existing.runs ?? fresh.runs;
    fresh.runPrompts = existing.runPrompts ?? fresh.runPrompts;
    fresh.streaks = existing.streaks ?? fresh.streaks;
    fresh.guessLog = existing.guessLog ?? fresh.guessLog;
    fresh.answerReports = existing.answerReports ?? fresh.answerReports;
    fresh.questionSuggestions = existing.questionSuggestions ?? fresh.questionSuggestions;
    fresh.aliasAdditions = existing.aliasAdditions ?? fresh.aliasAdditions;
  }
  globalForMockDB.__offMetaMockDB = fresh;
  return fresh;
}

export const mockDB = getMockDB();
