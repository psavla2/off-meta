"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { GuessInput } from "./GuessInput";
import { TierReveal } from "./TierReveal";
import { MovingTimerBar } from "./MovingTimerBar";
import {
  playWrongSound,
  playCorrectSound,
  playTimeoutSound,
} from "@/lib/sound";
import { shouldReduceMotion } from "@/lib/settings";
import type { ScreenFeedbackEvent } from "@/components/effects/FeedbackOverlay";
import type { PromptInfo, GuessResult } from "@/hooks/useGameState";
import type { AnswerTier } from "@/lib/packs/types";

interface GameCardProps {
  prompt: PromptInfo;
  promptIndex: number;
  packId: string;
  onSubmitGuess: (guess: string) => Promise<GuessResult>;
  onTimeout: () => void;
  onAdvance: () => void;
  onScreenFeedback?: (event: ScreenFeedbackEvent) => void;
  phase: "prompt_active" | "answered" | "timed_out";
  lastResult: GuessResult | null;
  totalLp: number;
}

/** Derive a category tag from the prompt text/id */
function getCategory(prompt: PromptInfo): string {
  const t = prompt.text.toLowerCase();
  if (t.includes("lore") || t.includes("story")) return "LORE";
  if (t.includes("pro play") || t.includes("worlds") || t.includes("lcs") || t.includes("lck")) return "PRO PLAY";
  if (t.includes("item")) return "ITEMS";
  if (t.includes("ability") || t.includes("spell") || t.includes("passive") || t.includes("ultimate")) return "ABILITIES";
  if (t.includes("region") || t.includes("from ionia") || t.includes("from noxus") || t.includes("from demacia") || t.includes("from freljord") || t.includes("from shurima") || t.includes("from piltover") || t.includes("from zaun") || t.includes("from bilgewater") || t.includes("from shadow isles") || t.includes("from targon") || t.includes("from ixtal") || t.includes("from bandle") || t.includes("from the void")) {
    // Extract region name
    const match = t.match(/from\s+(?:the\s+)?(\w+)/);
    if (match) return `LORE · ${match[1].charAt(0).toUpperCase() + match[1].slice(1)}`;
    return "REGIONS";
  }
  if (t.includes("champion") || t.includes("champ")) return "CHAMPIONS";
  if (t.includes("rune") || t.includes("keystone")) return "RUNES";
  if (t.includes("skin")) return "SKINS";
  if (t.includes("role") || t.includes("lane") || t.includes("jungle") || t.includes("support") || t.includes("adc")) return "GAMEPLAY";
  return "TRIVIA";
}

/** Get rank pace label based on current LP and prompts answered */
function getRankPace(totalLp: number, promptsAnswered: number): string {
  if (promptsAnswered === 0) return "";
  const projected = Math.round((totalLp / promptsAnswered) * 7);
  if (projected >= 600) return "Challenger pace";
  if (projected >= 500) return "Master pace";
  if (projected >= 350) return "Diamond pace";
  if (projected >= 200) return "Gold pace";
  if (projected >= 100) return "Silver pace";
  return "Iron pace";
}

export function GameCard({
  prompt,
  promptIndex,
  packId,
  onSubmitGuess,
  onTimeout,
  onAdvance,
  onScreenFeedback,
  phase,
  lastResult,
  totalLp,
}: GameCardProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackType, setFeedbackType] = useState<"error" | "info" | null>(null);
  const [didYouMean, setDidYouMean] = useState<string | null>(null);
  const [flashError, setFlashError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<(() => void) | null>(null);
  const feedbackSeqRef = useRef(0);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const emitScreenFeedback = useCallback(
    (kind: ScreenFeedbackEvent["kind"], tier?: AnswerTier) => {
      feedbackSeqRef.current += 1;
      onScreenFeedback?.({ id: feedbackSeqRef.current, kind, tier });
    },
    [onScreenFeedback]
  );

  const triggerWrongEffects = useCallback(() => {
    playWrongSound();
    setFlashError(true);

    if (!shouldReduceMotion()) {
      emitScreenFeedback("wrong");
      // Re-trigger CSS shake via reflow without unmounting GuessInput
      const el = cardRef.current;
      if (el) {
        el.classList.remove("animate-card-shake");
        void el.offsetWidth;
        el.classList.add("animate-card-shake");
      }
    }

    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      setFlashError(false);
      cardRef.current?.classList.remove("animate-card-shake");
    }, 450);
  }, [emitScreenFeedback]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const handleTimerExpire = useCallback(() => {
    if (phase === "prompt_active") {
      playTimeoutSound();
      emitScreenFeedback("timeout");
      onTimeout();
    }
  }, [phase, emitScreenFeedback, onTimeout]);

  // Reset UI feedback state when prompt becomes active or ends
  useEffect(() => {
    if (phase === "prompt_active") {
      setFeedback(null);
      setFeedbackType(null);
      setDidYouMean(null);
      setFlashError(false);
      cardRef.current?.classList.remove("animate-card-shake");
    } else {
      setDidYouMean(null);
    }
  }, [phase, promptIndex]);

  // Enter key to advance after answer/timeout
  useEffect(() => {
    if (phase !== "answered" && phase !== "timed_out") return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        onAdvance();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [phase, onAdvance]);

  // No auto-advance — user clicks Next or presses Enter

  const handleGuess = useCallback(
    async (guess: string) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      let result: GuessResult;
      try {
        result = await onSubmitGuess(guess);
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }

      if (result.correct) {
        const tier = (result.tier as AnswerTier) || "gold";
        playCorrectSound(tier);
        emitScreenFeedback("correct", tier);
        setFeedback(null);
        setFeedbackType(null);
        setDidYouMean(null);
      } else if (result.timeout) {
        setDidYouMean(null);
        playTimeoutSound();
        emitScreenFeedback("timeout");
      } else if (result.didYouMean) {
        setDidYouMean(result.didYouMean);
        setFeedback(null);
        setFeedbackType(null);
      } else if (result.error) {
        setFeedback(result.error);
        setFeedbackType("error");
      } else {
        setDidYouMean(null);
        triggerWrongEffects();
        if (result.wrongEntity) {
          setFeedback(`${result.wrongEntity} doesn't fit this prompt`);
          setFeedbackType("error");
        } else {
          setFeedback("Not a match — try again");
          setFeedbackType("error");
        }
      }
    },
    [onSubmitGuess, emitScreenFeedback, triggerWrongEffects]
  );

  const handleAcceptDidYouMean = useCallback(() => {
    if (!didYouMean) return;
    const confirmed = didYouMean;
    setDidYouMean(null);
    void handleGuess(confirmed);
  }, [didYouMean, handleGuess]);

  const handleDismissDidYouMean = useCallback(() => {
    setDidYouMean(null);
  }, []);

  const isActive = phase === "prompt_active";
  const showReveal = phase === "answered" && lastResult?.correct;
  const showTimeout = phase === "timed_out";

  const category = getCategory(prompt);
  const pace = getRankPace(totalLp, promptIndex);

  return (
    <div
      ref={cardRef}
      className={`relative mx-auto w-full max-w-2xl ${
        showReveal ? "animate-correct-pop" : ""
      }`}
    >
      {/* Score panel — visible on mobile, hidden on desktop (page-level score shown there) */}
      <div className="lg:hidden flex items-center gap-2 text-sm mb-4">
        <span className="font-bold tabular-nums text-foreground">{totalLp} LP</span>
        {pace && (
          <>
            <span className="text-dim">·</span>
            <span className="text-muted">{pace}</span>
          </>
        )}
      </div>

      {/* Category chip + question counter */}
      <div className="flex items-center justify-between mb-4">
        <span className="rounded-full bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[.15em] text-accent">
          {category}
        </span>
        <span className="text-sm tabular-nums text-muted">
          <span className="text-foreground font-semibold">{promptIndex + 1}</span>
          <span className="text-dim"> / 7</span>
        </span>
      </div>

      {/* Question text — large, left-aligned */}
      <h2 className="font-title text-3xl sm:text-4xl md:text-5xl font-bold leading-tight text-foreground mb-2">
        {prompt.text}
      </h2>
      {prompt.hint && (
        <p className="text-sm text-muted mb-6">{prompt.hint}</p>
      )}

      {/* Input or result area */}
      <div className="mt-8">
        {isActive && (
          <div>
            {/* Underline input + submit arrow + circular Hextech timer */}
            <div className="flex items-start gap-2.5 sm:gap-3">
              <div className="flex-1 min-w-0">
                <GuessInput
                  packId={packId}
                  disabled={false}
                  submitting={submitting}
                  onSubmit={handleGuess}
                  submitRef={submitRef}
                  feedbackMessage={feedback}
                  feedbackType={feedbackType}
                  didYouMean={didYouMean}
                  onAcceptDidYouMean={handleAcceptDidYouMean}
                  onDismissDidYouMean={handleDismissDidYouMean}
                  underlineStyle
                  flashError={flashError}
                />
              </div>
              <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 pt-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => submitRef.current?.()}
                  disabled={submitting}
                  className={`shrink-0 w-11 h-11 rounded-full border-2 border-accent/40 flex items-center justify-center text-accent/60 hover:border-accent hover:text-accent transition-colors cursor-pointer ${
                    submitting ? "opacity-50" : ""
                  }`}
                  aria-label="Submit"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </button>
                <MovingTimerBar
                  active={isActive}
                  resetKey={`${prompt.id}-${promptIndex}`}
                  onExpire={handleTimerExpire}
                />
              </div>
            </div>
          </div>
        )}

        {showReveal && lastResult && (
          <TierReveal
            tier={lastResult.tier as AnswerTier}
            canonical={lastResult.canonical || ""}
            lp={lastResult.lp || 0}
            answerPct={lastResult.answerPct ?? null}
            onAdvance={onAdvance}
          />
        )}

        {showTimeout && (
          <div className="flex flex-col items-start gap-3 py-6">
            <span className="font-title text-2xl font-bold text-error">
              Time&apos;s up
            </span>
            <p className="text-sm text-muted">+0 LP — the minions took this one.</p>
            <button
              onClick={onAdvance}
              className="lol-btn lol-btn-dark mt-4 !w-auto !px-8"
            >
              <span className="font-semibold uppercase tracking-wide">Next</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
