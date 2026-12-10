"use client";

import type { AnswerTier } from "@/lib/packs/types";
import type { Rank } from "@/components/map/LanePush";

const TIERS: { key: Rank; label: string; short: string; color: string }[] = [
  { key: "Iron",       label: "Iron",       short: "I", color: "var(--tier-iron)" },
  { key: "Silver",     label: "Silver",     short: "S", color: "var(--tier-silver)" },
  { key: "Gold",       label: "Gold",       short: "G", color: "var(--tier-gold)" },
  { key: "Diamond",    label: "Diamond",    short: "D", color: "var(--tier-diamond)" },
  { key: "Master",     label: "Master",     short: "M", color: "var(--tier-master)" },
  { key: "Challenger", label: "Challenger", short: "C", color: "var(--tier-challenger)" },
];

const FLAVOR: Record<AnswerTier, string> = {
  iron:       "So did everyone in queue.",
  silver:     "A solid pick. Nothing wrong with the basics.",
  gold:       "Okay, you actually know the game.",
  diamond:    "Starting to get spicy.",
  master:     "Deep cut. Respect.",
  challenger: "Nobody saw that coming.",
};

/** Map internal tier key to Rank display key */
const tierToRank = (t: AnswerTier): Rank | null => {
  const map: Record<string, Rank> = {
    iron: "Iron", silver: "Silver", gold: "Gold",
    diamond: "Diamond", master: "Master", challenger: "Challenger",
  };
  return map[t] ?? null;
};

const MIN_ANSWERS_FOR_PCT = 50;

interface TierRevealProps {
  tier: AnswerTier;
  canonical: string;
  lp: number;
  answerPct: number | null;
  onAdvance: () => void;
  totalAnswers?: number;
}

export function TierReveal({
  tier,
  canonical,
  lp,
  answerPct,
  onAdvance,
  totalAnswers,
}: TierRevealProps) {
  const rank = tierToRank(tier);
  const tierIndex = rank ? TIERS.findIndex((t) => t.key === rank) : -1;
  const isHighTier = tier === "master" || tier === "challenger";
  const tierColor = tierIndex >= 0 ? TIERS[tierIndex].color : "var(--accent)";
  const tierLabel = rank ?? tier;
  const flavor = FLAVOR[tier];
  const showPct = answerPct !== null && (totalAnswers ?? 0) >= MIN_ANSWERS_FOR_PCT;

  return (
    <div className="py-6">
      {/* Flash overlay for high tiers */}
      {isHighTier && (
        <div
          className="pointer-events-none absolute inset-0 animate-flash rounded-xl"
          style={{
            background: `radial-gradient(circle, color-mix(in srgb, ${tierColor} 22%, transparent), transparent 70%)`,
          }}
        />
      )}

      {/* Player's answer — big */}
      <p
        className="animate-badge-pop text-3xl sm:text-4xl font-bold font-title"
        style={{ color: tierColor }}
      >
        {canonical}
      </p>

      {/* Horizontal tier ladder */}
      <div className="flex items-center gap-1 mt-5">
        {TIERS.map((t, i) => {
          const isEarned = t.key === rank;
          const isPast = tierIndex >= 0 && i < tierIndex;
          return (
            <div key={t.key} className="flex flex-col items-center flex-1 min-w-0">
              <div
                className={`w-full h-2 rounded-full transition-all duration-500 ${
                  isEarned ? "scale-y-150" : ""
                }`}
                style={{
                  backgroundColor: isEarned
                    ? t.color
                    : isPast
                      ? `color-mix(in srgb, ${t.color} 30%, transparent)`
                      : "var(--card-border)",
                  boxShadow: isEarned ? `0 0 12px ${t.color}` : "none",
                }}
              />
              <span
                className="mt-1.5 text-[9px] font-semibold uppercase tracking-wider hidden sm:block"
                style={{
                  color: isEarned ? t.color : "var(--text-dim)",
                }}
              >
                {t.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Tier label + LP */}
      <div className="flex items-baseline gap-3 mt-4">
        <span
          className="text-lg font-bold font-title uppercase tracking-wide"
          style={{ color: tierColor }}
        >
          {tierLabel}
        </span>
        <span className="text-lg font-bold tabular-nums" style={{ color: tierColor }}>
          +{lp} LP
        </span>
      </div>

      {/* Flavor text */}
      {flavor && (
        <p className="mt-1 text-sm italic text-muted">
          {flavor}
        </p>
      )}

      {/* Percentage or info line */}
      {showPct && answerPct !== null && (
        <p className="mt-1 text-xs text-dim">
          {answerPct}% of players said this
        </p>
      )}
      {!showPct && (
        <p className="mt-1 text-xs text-dim">
          Full answer list at the end.
        </p>
      )}

      {/* Next button */}
      <button
        onClick={onAdvance}
        className="lol-btn lol-btn-gold mt-6 !w-auto !px-10"
      >
        <span className="font-semibold uppercase tracking-wide">Next</span>
      </button>
    </div>
  );
}
