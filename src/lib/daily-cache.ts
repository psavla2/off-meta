"use client";

import type { RunResult } from "@/hooks/useGameState";

const DAILY_CACHE_KEY = "offmeta_daily_result";

interface CachedDailyResult {
  packId: string;
  dailyDate: string; // YYYY-MM-DD (UTC)
  result: RunResult;
}

export function saveDailyResult(
  packId: string,
  dailyDate: string,
  result: RunResult
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: CachedDailyResult = { packId, dailyDate, result };
    localStorage.setItem(DAILY_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function loadSavedDailyResult(
  packId: string,
  dailyDate: string
): RunResult | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DAILY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedDailyResult>;
    if (
      parsed.packId === packId &&
      parsed.dailyDate === dailyDate &&
      parsed.result
    ) {
      return parsed.result;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSavedDailyResult(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(DAILY_CACHE_KEY);
  } catch {
    // ignore
  }
}
