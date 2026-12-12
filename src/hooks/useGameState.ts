"use client";

import { useState, useCallback, useRef } from "react";
import type { AnswerTier } from "@/lib/packs/types";
import { getTodayUtcDate } from "@/lib/scoring/share";
import { loadSavedDailyResult, saveDailyResult } from "@/lib/daily-cache";
import { shouldReduceMotion } from "@/lib/settings";

export type GamePhase =
  | "idle"
  | "starting"
  | "prompt_active"
  | "answered"
  | "timed_out"
  | "traveling"
  | "reveal"
  | "run_complete";

export interface PromptInfo {
  index: number;
  id: string;
  text: string;
  hint: string | null;
}

export interface GuessResult {
  correct: boolean;
  canonical?: string;
  rawInput?: string;
  tier?: AnswerTier;
  lp?: number;
  answerPct?: number;
  didYouMean?: string;
  wrongEntity?: string;
  timeout?: boolean;
  error?: string;
}

export interface PoolAnswer {
  canonical: string;
  tier: string;  // "iron" | "silver" | "gold" | "diamond" | "master" | "challenger"
}

export interface PromptResult {
  promptId: string;
  promptText: string;
  playerAnswer: string | null;
  /** The raw input the player typed (before canonical resolution) */
  playerRawInput: string | null;
  tier: AnswerTier | null;
  lp: number;
  topAnswers: { canonical: string; pct: number }[];
  deepCuts: { canonical: string; tier: string }[];
  totalAnswers: number;
  /** Full accepted-answer pool grouped by tier */
  answerPool: PoolAnswer[];
  /** Guesses that were not accepted during this prompt */
  rejectedGuesses: string[];
}

export interface RunResult {
  totalLp: number;
  finalRank: string;
  percentile: number | null;
  totalPlayers: number | null;
  lpDistribution?: number[] | null;
  promptResults: PromptResult[];
  shareText: string;
}

interface UseGameStateReturn {
  phase: GamePhase;
  currentPrompt: PromptInfo | null;
  currentPromptIndex: number;
  prompts: PromptInfo[];
  lastGuessResult: GuessResult | null;
  runResult: RunResult | null;
  totalLpSoFar: number;
  promptResults: { tier: AnswerTier | null; lp: number }[];
  startRun: (packId: string, mode: "daily" | "unlimited") => Promise<void>;
  startPrompt: () => Promise<void>;
  submitGuess: (guess: string) => Promise<GuessResult>;
  handleTimeout: () => Promise<void>;
  advanceToNextPrompt: () => void;
  arriveAtNextPrompt: () => void;
  finishRun: () => Promise<void>;
  error: string | null;
}

export function useGameState(): UseGameStateReturn {
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [prompts, setPrompts] = useState<PromptInfo[]>([]);
  const [currentPromptIndex, setCurrentPromptIndex] = useState(0);
  const [lastGuessResult, setLastGuessResult] = useState<GuessResult | null>(null);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [promptResults, setPromptResults] = useState<{ tier: AnswerTier | null; lp: number }[]>([]);
  const [totalLpSoFar, setTotalLpSoFar] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const runTokenRef = useRef<string | null>(null);
  const packIdRef = useRef<string>("");
  const modeRef = useRef<"daily" | "unlimited">("unlimited");
  /** Rejected guesses per prompt index (accumulated during gameplay) */
  const rejectedGuessesRef = useRef<Map<number, string[]>>(new Map());
  /** Raw input text per prompt index (what the player actually typed) */
  const rawInputRef = useRef<Map<number, string>>(new Map());

  const currentPrompt = prompts[currentPromptIndex] || null;

  const startRun = useCallback(async (packId: string, mode: "daily" | "unlimited") => {
    setPhase("starting");
    setError(null);
    packIdRef.current = packId;
    modeRef.current = mode;

    // If player already completed today's Daily locally, show their saved result right away
    // and silently refresh from the server in the background (live percentiles, updated pools,
    // and any retroactive score upgrades).
    if (mode === "daily") {
      const today = getTodayUtcDate();
      const saved = loadSavedDailyResult(packId, today);
      if (saved) {
        setRunResult(saved);
        setPromptResults(
          saved.promptResults.map((pr) => ({ tier: pr.tier, lp: pr.lp }))
        );
        setTotalLpSoFar(saved.totalLp);
        setPhase("run_complete");

        // Fire-and-forget read-only server refresh
        fetch(`/api/run/daily-result?packId=${encodeURIComponent(packId)}`, {
          cache: "no-store",
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (!data?.completedResult) return;
            const fresh = data.completedResult as RunResult;
            const merged: RunResult = {
              ...fresh,
              promptResults: fresh.promptResults.map((fpr, idx) => {
                const prev = saved.promptResults[idx];
                const sameAnswer =
                  prev && prev.playerAnswer === fpr.playerAnswer;
                const acceptedNorm = fpr.playerAnswer
                  ? fpr.playerAnswer.toLowerCase().trim()
                  : null;
                const localRejected = prev?.rejectedGuesses ?? [];
                const filteredRejected = acceptedNorm
                  ? localRejected.filter(
                      (g) => g.toLowerCase().trim() !== acceptedNorm
                    )
                  : localRejected;
                return {
                  ...fpr,
                  playerRawInput: sameAnswer ? (prev?.playerRawInput ?? null) : null,
                  rejectedGuesses:
                    fpr.rejectedGuesses.length > 0
                      ? fpr.rejectedGuesses
                      : filteredRejected,
                };
              }),
            };
            saveDailyResult(packId, data.dailyDate || today, merged);
            setRunResult(merged);
            setPromptResults(
              merged.promptResults.map((pr) => ({ tier: pr.tier, lp: pr.lp }))
            );
            setTotalLpSoFar(merged.totalLp);
          })
          .catch(() => {
            // Silently keep cached result on network error
          });

        return;
      }
    }

    try {
      const res = await fetch("/api/run/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId, mode }),
      });

      if (res.status === 409) {
        const data = await res.json().catch(() => ({}));
        if (data.completedResult) {
          const restored = data.completedResult as RunResult;
          saveDailyResult(packId, data.dailyDate || getTodayUtcDate(), restored);
          setRunResult(restored);
          setPromptResults(
            restored.promptResults.map((pr) => ({ tier: pr.tier, lp: pr.lp }))
          );
          setTotalLpSoFar(restored.totalLp);
          setPhase("run_complete");
          return;
        }
        setError("You've already played today's Daily! Try Unlimited mode while you wait for tomorrow's.");
        setPhase("idle");
        return;
      }

      if (!res.ok) throw new Error("Failed to start run");

      const data = await res.json();
      const startIndex = typeof data.resumeIndex === "number" ? data.resumeIndex : 0;
      const priorResults = Array.isArray(data.existingResults)
        ? (data.existingResults as { tier: AnswerTier | null; lp: number }[])
        : [];
      const priorLp = priorResults.reduce((s, r) => s + (r.lp || 0), 0);

      runTokenRef.current = data.runToken;
      rejectedGuessesRef.current = new Map();
      rawInputRef.current = new Map();
      setPrompts(data.prompts);
      setCurrentPromptIndex(startIndex);
      setPromptResults(priorResults);
      setTotalLpSoFar(priorLp);
      setLastGuessResult(null);
      setRunResult(null);
      setPhase("prompt_active");

      // Auto-start current prompt on server
      await fetch("/api/run/prompt/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-run-token": data.runToken,
        },
        body: JSON.stringify({ promptIndex: startIndex }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start");
      setPhase("idle");
    }
  }, []);

  const startPrompt = useCallback(async () => {
    if (!runTokenRef.current) return;

    try {
      await fetch("/api/run/prompt/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-run-token": runTokenRef.current,
        },
        body: JSON.stringify({ promptIndex: currentPromptIndex }),
      });
      setPhase("prompt_active");
    } catch (err) {
      console.error("Failed to start prompt:", err);
    }
  }, [currentPromptIndex]);

  const submitGuess = useCallback(async (guess: string): Promise<GuessResult> => {
    if (!runTokenRef.current) {
      return { correct: false };
    }

    try {
      const res = await fetch("/api/run/guess", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-run-token": runTokenRef.current,
        },
        body: JSON.stringify({
          promptIndex: currentPromptIndex,
          guess,
        }),
      });

      if (res.status === 429) {
        return { correct: false, error: "Too fast — wait a second and try again" };
      }

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        return {
          correct: false,
          error:
            typeof data.error === "string"
              ? data.error
              : "Connection issue — please try again",
        };
      }

      setLastGuessResult(data);

      if (data.correct) {
        const tier = data.tier as AnswerTier;
        const lp = data.lp as number;
        rawInputRef.current.set(currentPromptIndex, guess);
        setPromptResults((prev) => [...prev, { tier, lp }]);
        setTotalLpSoFar((prev) => prev + lp);
        setPhase("answered");
      } else if (!data.timeout && !data.didYouMean) {
        // Track rejected guesses (skip pending typo confirmations)
        const existing = rejectedGuessesRef.current.get(currentPromptIndex) ?? [];
        if (!existing.includes(guess)) {
          rejectedGuessesRef.current.set(currentPromptIndex, [...existing, guess]);
        }
      }

      return data;
    } catch (err) {
      console.error("Failed to submit guess:", err);
      return { correct: false };
    }
  }, [currentPromptIndex]);

  const handleTimeout = useCallback(async () => {
    if (!runTokenRef.current) return;

    try {
      await fetch("/api/run/prompt/timeout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-run-token": runTokenRef.current,
        },
        body: JSON.stringify({ promptIndex: currentPromptIndex }),
      });
    } catch (err) {
      console.error("Failed to report timeout:", err);
    }

    setPromptResults((prev) => [...prev, { tier: null, lp: 0 }]);
    setLastGuessResult({ correct: false, timeout: true });
    setPhase("timed_out");
  }, [currentPromptIndex]);

  const advanceToNextPrompt = useCallback(() => {
    const nextIndex = currentPromptIndex + 1;
    if (nextIndex >= 7) {
      if (shouldReduceMotion()) {
        setPhase("run_complete");
        return;
      }
      setPhase("traveling");
      // Brief travel animation to enemy nexus on desktop, then complete
      setTimeout(() => setPhase("run_complete"), 1600);
      return;
    }

    // Enter traveling phase — the lane animation plays
    setPhase("traveling");
  }, [currentPromptIndex]);

  const arriveAtNextPrompt = useCallback(() => {
    const nextIndex = currentPromptIndex + 1;
    if (nextIndex >= 7) return; // already handled above

    setCurrentPromptIndex(nextIndex);
    setLastGuessResult(null);
    setPhase("prompt_active");

    // Start next prompt on server
    if (runTokenRef.current) {
      fetch("/api/run/prompt/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-run-token": runTokenRef.current,
        },
        body: JSON.stringify({ promptIndex: nextIndex }),
      }).catch(console.error);
    }
  }, [currentPromptIndex]);

  const finishRun = useCallback(async () => {
    if (!runTokenRef.current) return;

    try {
      // Convert rejectedGuesses and rawInputs maps for the API
      const rejected: Record<number, string[]> = {};
      for (const [idx, guesses] of rejectedGuessesRef.current) {
        rejected[idx] = guesses;
      }
      const rawInputs: Record<number, string> = {};
      for (const [idx, input] of rawInputRef.current) {
        rawInputs[idx] = input;
      }

      const res = await fetch("/api/run/finish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-run-token": runTokenRef.current,
        },
        body: JSON.stringify({ rejectedGuesses: rejected, rawInputs }),
      });

      if (!res.ok) throw new Error("Failed to finish run");

      const data = (await res.json()) as RunResult;
      if (modeRef.current === "daily") {
        saveDailyResult(packIdRef.current, getTodayUtcDate(), data);
      }
      setRunResult(data);
    } catch (err) {
      console.error("Failed to finish run:", err);
    }
  }, []);

  return {
    phase,
    currentPrompt,
    currentPromptIndex,
    prompts,
    lastGuessResult,
    runResult,
    totalLpSoFar,
    promptResults,
    startRun,
    startPrompt,
    submitGuess,
    handleTimeout,
    advanceToNextPrompt,
    arriveAtNextPrompt,
    finishRun,
    error,
  };
}
