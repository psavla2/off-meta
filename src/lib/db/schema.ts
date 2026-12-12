import {
  pgTable,
  uuid,
  text,
  timestamp,
  smallint,
  integer,
  date,
  jsonb,
  bigserial,
  real,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const players = pgTable("players", {
  id: uuid("id").primaryKey().defaultRandom(),
  deviceId: text("device_id").notNull().unique(),
  displayName: text("display_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const runs = pgTable(
  "runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id),
    packId: text("pack_id").notNull(),
    mode: text("mode").notNull(), // 'daily' | 'unlimited'
    dailyDate: date("daily_date"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    totalLp: smallint("total_lp"),
    finalRank: text("final_rank"),
    runToken: text("run_token").notNull().unique(),
    promptOrder: jsonb("prompt_order").notNull(), // string[] of prompt IDs
  },
  (table) => [
    uniqueIndex("idx_runs_daily_unique").on(
      table.playerId,
      table.packId,
      table.dailyDate
    ),
    index("idx_runs_daily_leaderboard").on(
      table.packId,
      table.dailyDate,
      table.totalLp
    ),
    index("idx_runs_player").on(table.playerId, table.startedAt),
  ]
);

export const runPrompts = pgTable(
  "run_prompts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    promptId: text("prompt_id").notNull(),
    promptIndex: smallint("prompt_index").notNull(), // 0-6
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    answerGiven: text("answer_given"),
    tier: text("tier"),
    lpEarned: smallint("lp_earned").notNull().default(0),
    answerPct: real("answer_pct"),
  },
  (table) => [
    uniqueIndex("idx_run_prompts_unique").on(table.runId, table.promptIndex),
  ]
);

export const pickCounts = pgTable(
  "pick_counts",
  {
    packId: text("pack_id").notNull(),
    promptId: text("prompt_id").notNull(),
    canonical: text("canonical").notNull(),
    playerCount: integer("player_count").notNull().default(0),
  },
  (table) => [
    // Composite primary key via unique index
    uniqueIndex("pk_pick_counts").on(
      table.packId,
      table.promptId,
      table.canonical
    ),
  ]
);

export const promptTotals = pgTable(
  "prompt_totals",
  {
    packId: text("pack_id").notNull(),
    promptId: text("prompt_id").notNull(),
    totalPlayers: integer("total_players").notNull().default(0),
  },
  (table) => [
    uniqueIndex("pk_prompt_totals").on(table.packId, table.promptId),
  ]
);

export const dailyStats = pgTable(
  "daily_stats",
  {
    packId: text("pack_id").notNull(),
    dailyDate: date("daily_date").notNull(),
    lpDistribution: jsonb("lp_distribution").notNull().default([]),
    playerCount: integer("player_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pk_daily_stats").on(table.packId, table.dailyDate),
  ]
);

export const streaks = pgTable(
  "streaks",
  {
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id),
    packId: text("pack_id").notNull(),
    currentStreak: smallint("current_streak").notNull().default(0),
    maxStreak: smallint("max_streak").notNull().default(0),
    lastPlayed: date("last_played"),
  },
  (table) => [
    uniqueIndex("pk_streaks").on(table.playerId, table.packId),
  ]
);

export const guessLog = pgTable(
  "guess_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    runId: uuid("run_id").notNull(),
    promptId: text("prompt_id").notNull(),
    rawInput: text("raw_input").notNull(),
    normalized: text("normalized").notNull(),
    matchResult: text("match_result").notNull(), // 'exact', 'fuzzy', 'wrongEntity', 'noMatch'
    matchedTo: text("matched_to"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_guess_log_prompt").on(table.promptId, table.matchResult),
  ]
);

export const answerReports = pgTable(
  "answer_reports",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    dailyId: integer("daily_id").notNull(),
    promptId: text("prompt_id").notNull(),
    guess: text("guess").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_answer_reports_prompt_guess").on(table.promptId, table.guess),
  ]
);

export const questionSuggestions = pgTable("question_suggestions", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  promptText: text("prompt_text").notNull(),
  exampleAnswers: text("example_answers"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const aliasAdditions = pgTable(
  "alias_additions",
  {
    packId: text("pack_id").notNull(),
    promptId: text("prompt_id").notNull(),
    canonical: text("canonical").notNull(),
    alias: text("alias").notNull(),
    addedBy: text("added_by").notNull().default("admin"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pk_alias_additions").on(
      table.packId,
      table.promptId,
      table.canonical,
      table.alias
    ),
  ]
);

export const promptAnswerAdditions = pgTable(
  "prompt_answer_additions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    packId: text("pack_id").notNull(),
    promptId: text("prompt_id").notNull(),
    canonical: text("canonical").notNull(),
    fame: smallint("fame").notNull().default(5), // 1=Iron .. 5=Master (never 6=Challenger)
    aliases: jsonb("aliases").notNull().default([]), // string[]
    addedBy: text("added_by").notNull().default("admin"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pk_prompt_answer_additions").on(
      table.packId,
      table.promptId,
      table.canonical
    ),
    index("idx_prompt_answer_additions_lookup").on(table.packId, table.promptId),
  ]
);
