import type { AnswerTier } from "../packs/types";

/** Launch date for Daily #1 (YYYY-MM-DD) */
export const LAUNCH_DATE = "2026-12-10";

/** Emoji mapping for each tier (no spoilers — just colored squares/symbols) */
const TIER_EMOJI: Record<AnswerTier | "timeout", string> = {
  iron: "🟫",
  silver: "⬜",
  gold: "🟨",
  diamond: "💎",
  master: "🟪",
  challenger: "👑",
  timeout: "⬛",
};

interface PromptResult {
  tier: AnswerTier | null; // null = timed out
}

/**
 * Generate the shareable emoji grid text.
 * Format:
 *   Off-Meta Daily #42
 *   🟫⬜🟨💎💎🟪👑
 *   LP: 385/700 — Diamond
 *   offmeta-lol.vercel.app
 */
export function generateShareText(
  mode: "daily" | "unlimited",
  dayNumber: number | null,
  results: PromptResult[],
  totalLp: number,
  finalRank: string,
  siteUrl: string = "offmeta-lol.vercel.app"
): string {
  const header =
    mode === "daily"
      ? `Off-Meta Daily #${dayNumber}`
      : "Off-Meta Unlimited";

  const emojiRow = results
    .map((r) => {
      if (r.tier === null) return TIER_EMOJI.timeout;
      return TIER_EMOJI[r.tier];
    })
    .join("");

  return `${header}\n${emojiRow}\nLP: ${totalLp}/700 — ${finalRank}\n${siteUrl}`;
}

/**
 * Calculate the day number since launch for the daily header.
 * Day 1 = launch date.
 */
export function getDayNumber(
  date: string,
  launchDate: string = LAUNCH_DATE
): number {
  const d = new Date(date);
  const launch = new Date(launchDate);
  const diffMs = d.getTime() - launch.getTime();
  return Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1);
}

/** Get today's date string in UTC (YYYY-MM-DD), matching server daily rollover */
export function getTodayUtcDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Get yesterday's date string in UTC (YYYY-MM-DD) */
export function getYesterdayUtcDate(now: Date = new Date()): string {
  return new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
}

/** Milliseconds remaining until next 00:00:00 UTC daily rollover */
export function getMsUntilNextDailyUtc(now: Date = new Date()): number {
  const nextUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextUtcMidnight - now.getTime());
}

/** Get today's daily number in UTC (Day 1 = LAUNCH_DATE) */
export function getTodayDayNumber(
  launchDate: string = LAUNCH_DATE,
  now: Date = new Date()
): number {
  return getDayNumber(getTodayUtcDate(now), launchDate);
}
