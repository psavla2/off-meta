import { kv } from "../storage";

const PROMPT_DURATION_MS = 25_000; // 25 seconds
const GRACE_MS = 1_000; // 1 second network grace
const RUN_TTL_S = 300; // 5 minutes max run lifetime

interface RunState {
  runId: string;
  currentIndex: number;
  promptStartTimes: Record<number, number>; // index -> timestamp ms
  completedPrompts: Record<number, boolean>; // index -> locked after answer or timeout
}

function runKey(runToken: string): string {
  return `run:${runToken}`;
}

async function readRunState(runToken: string): Promise<RunState | null> {
  const raw = await kv.get<string>(runKey(runToken));
  if (!raw) return null;
  const parsed: RunState =
    typeof raw === "string" ? JSON.parse(raw) : (raw as unknown as RunState);
  if (!parsed.completedPrompts) parsed.completedPrompts = {};
  if (!parsed.promptStartTimes) parsed.promptStartTimes = {};
  return parsed;
}

/**
 * Initialize a run in Redis with TTL.
 * Optional `initialIndex` (default -1) supports resuming an unfinished run cleanly.
 */
export async function initRunState(
  runToken: string,
  runId: string,
  initialIndex = -1
): Promise<void> {
  const completedPrompts: Record<number, boolean> = {};
  for (let i = 0; i <= initialIndex; i++) {
    completedPrompts[i] = true;
  }
  const state: RunState = {
    runId,
    currentIndex: initialIndex,
    promptStartTimes: {},
    completedPrompts,
  };
  await kv.set(runKey(runToken), JSON.stringify(state), {
    ex: RUN_TTL_S,
  });
}

/**
 * Record the start of a prompt. Returns the server timestamp.
 */
export async function startPrompt(
  runToken: string,
  promptIndex: number
): Promise<{ startedAt: number; expiresAt: number } | null> {
  const state = await readRunState(runToken);
  if (!state) return null;

  // Idempotent if called again for the same prompt (e.g. Strict Mode / retry)
  if (promptIndex === state.currentIndex && state.promptStartTimes[promptIndex]) {
    const existingStart = state.promptStartTimes[promptIndex];
    return {
      startedAt: existingStart,
      expiresAt: existingStart + PROMPT_DURATION_MS,
    };
  }

  // Must be the next prompt in sequence
  if (promptIndex !== state.currentIndex + 1) return null;

  const now = Date.now();
  state.currentIndex = promptIndex;
  state.promptStartTimes[promptIndex] = now;

  await kv.set(runKey(runToken), JSON.stringify(state), {
    ex: RUN_TTL_S,
  });

  return {
    startedAt: now,
    expiresAt: now + PROMPT_DURATION_MS,
  };
}

/**
 * Check whether a prompt has already been answered or timed out.
 */
export async function isPromptCompleted(
  runToken: string,
  promptIndex: number
): Promise<boolean> {
  const state = await readRunState(runToken);
  if (!state) return false;
  return Boolean(state.completedPrompts[promptIndex]);
}

/**
 * Lock a prompt as completed (answered or timed out).
 * Returns false if it was already completed (prevents replay / rarity poisoning).
 */
export async function markPromptCompleted(
  runToken: string,
  promptIndex: number
): Promise<boolean> {
  const state = await readRunState(runToken);
  if (!state) return false;
  if (state.completedPrompts[promptIndex]) return false;

  state.completedPrompts[promptIndex] = true;
  await kv.set(runKey(runToken), JSON.stringify(state), {
    ex: RUN_TTL_S,
  });
  return true;
}

/**
 * Validate that a guess is within the time window and not already completed.
 * Returns true if the guess is valid (within 25s + grace).
 */
export async function validateGuessTiming(
  runToken: string,
  promptIndex: number
): Promise<boolean> {
  const state = await readRunState(runToken);
  if (!state) return false;
  if (state.completedPrompts[promptIndex]) return false;

  const startTime = state.promptStartTimes[promptIndex];
  if (!startTime) return false;

  const elapsed = Date.now() - startTime;
  return elapsed <= PROMPT_DURATION_MS + GRACE_MS;
}

/**
 * Clean up run state from Redis.
 */
export async function cleanupRun(runToken: string): Promise<void> {
  await kv.del(runKey(runToken));
}
