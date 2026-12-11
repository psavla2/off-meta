"use client";

import { useState } from "react";

const TIERS = [
  { name: "Challenger", lp: 100, color: "var(--tier-challenger)", desc: "Nobody else said it" },
  { name: "Master", lp: 85, color: "var(--tier-master)", desc: "Under 2% of players" },
  { name: "Diamond", lp: 65, color: "var(--tier-diamond)", desc: "Under 5% of players" },
  { name: "Platinum", lp: 45, color: "var(--tier-platinum)", desc: "Under 10% of players" },
  { name: "Gold", lp: 25, color: "var(--tier-gold)", desc: "Under 20% of players" },
  { name: "Iron", lp: 10, color: "var(--tier-iron)", desc: "Common answer" },
];

export function RarityLadder() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="w-full max-w-sm">
      <button
        onClick={() => setExpanded(!expanded)}
        className="glass-card flex w-full items-center justify-between rounded-xl px-5 py-3 text-left transition-all duration-300 hover:scale-[1.01]"
      >
        <span className="text-sm font-medium text-muted tracking-wide">
          How scoring works
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          className={`text-dim transition-transform duration-300 ${expanded ? "rotate-180" : ""}`}
        >
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <div
        className={`grid transition-all duration-400 ease-[cubic-bezier(.16,1,.3,1)] ${
          expanded ? "grid-rows-[1fr] opacity-100 mt-3" : "grid-rows-[0fr] opacity-0 mt-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="glass-card rounded-xl p-4 space-y-2">
            <p className="text-xs text-muted mb-3 leading-relaxed">
              Rarer answers score more LP. Tiers stay locked all day so every player on the Daily is scored fairly.
            </p>
            {TIERS.map((tier) => (
              <div
                key={tier.name}
                className="flex items-center justify-between rounded-lg px-3 py-2 transition-colors"
                style={{ backgroundColor: `color-mix(in srgb, ${tier.color} 8%, transparent)` }}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: tier.color }}
                  />
                  <span
                    className="font-title text-sm font-bold"
                    style={{ color: tier.color }}
                  >
                    {tier.name}
                  </span>
                  <span className="text-xs text-dim">{tier.desc}</span>
                </div>
                <span
                  className="text-sm font-semibold tabular-nums"
                  style={{ color: tier.color }}
                >
                  {tier.lp}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
