"use client";

import type { AnswerTier } from "@/lib/packs/types";
import { shouldReduceMotion } from "@/lib/settings";

export interface ScreenFeedbackEvent {
  id: number;
  kind: "wrong" | "correct" | "timeout";
  tier?: AnswerTier;
}

const TIER_GLOW_COLOR: Record<AnswerTier, string> = {
  iron: "var(--success)",
  silver: "var(--success)",
  gold: "var(--tier-gold)",
  diamond: "var(--tier-diamond)",
  master: "var(--tier-master)",
  challenger: "var(--tier-challenger)",
};

const TIER_RING_COLOR: Record<AnswerTier, string> = {
  iron: "var(--tier-iron)",
  silver: "var(--tier-silver)",
  gold: "var(--tier-gold)",
  diamond: "var(--tier-diamond)",
  master: "var(--tier-master)",
  challenger: "var(--tier-challenger)",
};

/**
 * Full-viewport ambient visual feedback overlay for wrong guesses, correct answers, and timeouts.
 * Pointer-events-none and keyed by event id so rapid consecutive events always re-animate.
 * Automatically disabled when No Animation / Low Power / prefers-reduced-motion is active.
 */
export function FeedbackOverlay({ event }: { event: ScreenFeedbackEvent | null }) {
  if (!event || shouldReduceMotion()) return null;

  if (event.kind === "wrong" || event.kind === "timeout") {
    return (
      <div
        key={`wrong-${event.id}`}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 animate-wrong-screen-glow"
        style={{
          boxShadow: "inset 0 0 120px 28px color-mix(in srgb, var(--error) 55%, transparent)",
          background:
            "radial-gradient(ellipse at center, transparent 48%, color-mix(in srgb, var(--error) 24%, transparent) 100%)",
        }}
      />
    );
  }

  const tier = event.tier ?? "gold";
  const glowColor = TIER_GLOW_COLOR[tier];
  const ringColor = TIER_RING_COLOR[tier];
  const isHighTier = tier === "diamond" || tier === "master" || tier === "challenger";

  return (
    <div
      key={`correct-${event.id}`}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      {/* Screen-edge & ambient celebratory glow */}
      <div
        className="absolute inset-0 animate-correct-screen-glow"
        style={{
          boxShadow: `inset 0 0 ${isHighTier ? "140px 32px" : "95px 18px"} color-mix(in srgb, ${glowColor} ${isHighTier ? "48%" : "36%"}, transparent)`,
          background: `radial-gradient(ellipse at 32% 50%, color-mix(in srgb, ${glowColor} ${isHighTier ? "22%" : "14%"}, transparent) 0%, transparent 65%)`,
        }}
      />

      {/* Expanding Hextech pulse ring */}
      <div
        className="absolute left-[28%] top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full animate-correct-ring"
        style={{
          width: isHighTier ? "420px" : "300px",
          height: isHighTier ? "420px" : "300px",
          border: `2px solid ${ringColor}`,
          boxShadow: `0 0 36px ${glowColor}`,
        }}
      />
    </div>
  );
}
