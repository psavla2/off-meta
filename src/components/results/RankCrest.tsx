"use client";

import { useId } from "react";

type RankKey =
  | "unranked"
  | "iron"
  | "silver"
  | "gold"
  | "diamond"
  | "master"
  | "challenger";

interface CrestTheme {
  outerStart: string;
  outerMid: string;
  outerEnd: string;
  innerStart: string;
  innerEnd: string;
  stroke: string;
  gem: string;
  gemGlow: string;
  labelColor: string;
  /** Controls wing complexity: 0 = minimal, 1 = iron, 2 = silver, 3 = gold, 4 = diamond, 5 = master, 6 = challenger */
  tierLevel: number;
}

const CREST_THEMES: Record<RankKey, CrestTheme> = {
  unranked: {
    outerStart: "#4a4b52",
    outerMid: "#34363d",
    outerEnd: "#22242a",
    innerStart: "#5a5c66",
    innerEnd: "#2d2f36",
    stroke: "#666973",
    gem: "#5b5a56",
    gemGlow: "#5b5a56",
    labelColor: "#7c7d85",
    tierLevel: 0,
  },
  iron: {
    outerStart: "#8c7f75",
    outerMid: "#5b524c",
    outerEnd: "#38322e",
    innerStart: "#a6988d",
    innerEnd: "#4a423d",
    stroke: "#9d9086",
    gem: "#a3948a",
    gemGlow: "#8a8580",
    labelColor: "#a8a29c",
    tierLevel: 1,
  },
  silver: {
    outerStart: "#e2ebf4",
    outerMid: "#94a6b8",
    outerEnd: "#4d5c6e",
    innerStart: "#f0f6fc",
    innerEnd: "#6f8296",
    stroke: "#d5e2ee",
    gem: "#c9e2ff",
    gemGlow: "#b9c4cf",
    labelColor: "#c9d4df",
    tierLevel: 2,
  },
  gold: {
    outerStart: "#f8dc8c",
    outerMid: "#c9963b",
    outerEnd: "#6e4b16",
    innerStart: "#ffecb3",
    innerEnd: "#a87725",
    stroke: "#f6d77e",
    gem: "#fff0b8",
    gemGlow: "#e2b85c",
    labelColor: "#e8c468",
    tierLevel: 3,
  },
  diamond: {
    outerStart: "#a9c8ff",
    outerMid: "#5579e6",
    outerEnd: "#253482",
    innerStart: "#c8f0ff",
    innerEnd: "#4060d0",
    stroke: "#9ce3ff",
    gem: "#7cf3ff",
    gemGlow: "#7d9bff",
    labelColor: "#8cb0ff",
    tierLevel: 4,
  },
  master: {
    outerStart: "#ef9eff",
    outerMid: "#a645e0",
    outerEnd: "#4b1678",
    innerStart: "#ffd1ff",
    innerEnd: "#832ec2",
    stroke: "#e99cff",
    gem: "#ff9eff",
    gemGlow: "#c06ef0",
    labelColor: "#d184fa",
    tierLevel: 5,
  },
  challenger: {
    outerStart: "#fff1b8",
    outerMid: "#d9a441",
    outerEnd: "#785316",
    innerStart: "#9cf3ff",
    innerEnd: "#2785d4",
    stroke: "#ffe8a3",
    gem: "#bff9ff",
    gemGlow: "#ffe39a",
    labelColor: "#ffe39a",
    tierLevel: 6,
  },
};

function normalizeRank(rank: string): RankKey {
  const k = rank.toLowerCase();
  if (k in CREST_THEMES) return k as RankKey;
  return "unranked";
}

interface RankCrestProps {
  rank: string;
}

/**
 * Bespoke winged V-crest rank emblem inspired by competitive tier wings,
 * scaling progressively in layered plumes and brilliance from Iron to Challenger.
 */
export function RankCrest({ rank }: RankCrestProps) {
  const uid = useId().replace(/:/g, "");
  const key = normalizeRank(rank);
  const t = CREST_THEMES[key];
  const lvl = t.tierLevel;

  const outerGradId = `crest-outer-${uid}`;
  const innerGradId = `crest-inner-${uid}`;
  const gemGradId = `crest-gem-${uid}`;

  return (
    <div className="relative flex flex-col items-center">
      <div className="relative flex items-center justify-center w-[200px] h-[126px]">
        {/* Ambient glow behind the wings */}
        <div
          className="pointer-events-none absolute inset-0 rounded-full blur-2xl"
          style={{
            background: `radial-gradient(ellipse at 50% 55%, ${t.gemGlow} 0%, transparent 70%)`,
            opacity: lvl >= 4 ? 0.34 : lvl >= 2 ? 0.24 : 0.16,
            transform: "scale(1.15)",
          }}
        />

        <svg
          viewBox="0 0 220 140"
          width="200"
          height="126"
          className="relative drop-shadow-[0_10px_22px_rgba(0,0,0,0.55)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={outerGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={t.outerStart} />
              <stop offset="52%" stopColor={t.outerMid} />
              <stop offset="100%" stopColor={t.outerEnd} />
            </linearGradient>
            <linearGradient id={innerGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={t.innerStart} />
              <stop offset="100%" stopColor={t.innerEnd} />
            </linearGradient>
            <radialGradient id={gemGradId} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor={t.gem} />
              <stop offset="100%" stopColor={t.outerEnd} />
            </radialGradient>
          </defs>

          {/* Back celestial/plume wings for Master & Challenger */}
          {lvl >= 5 && (
            <g opacity={lvl === 6 ? 0.95 : 0.85}>
              {/* Left back plume */}
              <path
                d="M110 112 L52 78 L16 20 L48 44 L36 16 L76 58 L110 88 Z"
                fill={lvl === 6 ? `url(#${innerGradId})` : `url(#${outerGradId})`}
                stroke={t.stroke}
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
              {/* Right back plume */}
              <path
                d="M110 112 L168 78 L204 20 L172 44 L184 16 L144 58 L110 88 Z"
                fill={lvl === 6 ? `url(#${innerGradId})` : `url(#${outerGradId})`}
                stroke={t.stroke}
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Secondary shoulder flare wings (Gold and above) */}
          {lvl >= 3 && (
            <g>
              <path
                d="M110 118 L54 88 L22 34 L56 54 L88 82 L110 96 Z"
                fill={`url(#${outerGradId})`}
                stroke={t.stroke}
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <path
                d="M110 118 L166 88 L198 34 L164 54 L132 82 L110 96 Z"
                fill={`url(#${outerGradId})`}
                stroke={t.stroke}
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Primary sweeping twin wings (all ranks) */}
          <g>
            {/* Left primary wing */}
            <path
              d={
                lvl <= 1
                  ? "M110 116 L60 94 L32 50 L62 66 L94 86 L110 96 Z"
                  : "M110 122 L56 95 L26 42 L60 62 L92 84 L110 96 Z"
              }
              fill={`url(#${outerGradId})`}
              stroke={t.stroke}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Right primary wing */}
            <path
              d={
                lvl <= 1
                  ? "M110 116 L160 94 L188 50 L158 66 L126 86 L110 96 Z"
                  : "M110 122 L164 95 L194 42 L160 62 L128 84 L110 96 Z"
              }
              fill={`url(#${outerGradId})`}
              stroke={t.stroke}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>

          {/* Inner beveled feather blades */}
          <g>
            <path
              d="M107 110 L68 88 L46 56 L72 71 L101 91 Z"
              fill={`url(#${innerGradId})`}
              opacity={lvl === 0 ? 0.45 : 0.88}
            />
            <path
              d="M113 110 L152 88 L174 56 L148 71 L119 91 Z"
              fill={`url(#${innerGradId})`}
              opacity={lvl === 0 ? 0.45 : 0.88}
            />
          </g>

          {/* Lower wing talons (Diamond and above) */}
          {lvl >= 4 && (
            <g>
              <path
                d="M110 126 L80 109 L62 96 L86 100 L110 112 Z"
                fill={`url(#${innerGradId})`}
                stroke={t.stroke}
                strokeWidth="1"
              />
              <path
                d="M110 126 L140 109 L158 96 L134 100 L110 112 Z"
                fill={`url(#${innerGradId})`}
                stroke={t.stroke}
                strokeWidth="1"
              />
            </g>
          )}

          {/* Central shield / V-crest housing */}
          <path
            d="M110 72 L127 89 L110 124 L93 89 Z"
            fill={`url(#${outerGradId})`}
            stroke={t.stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Crown spike for Master & Challenger */}
          {lvl >= 5 && (
            <path
              d={
                lvl === 6
                  ? "M110 42 L117 64 L128 56 L120 75 L110 80 L100 75 L92 56 L103 64 Z"
                  : "M110 50 L117 72 L110 79 L103 72 Z"
              }
              fill={lvl === 6 ? `url(#${gemGradId})` : `url(#${innerGradId})`}
              stroke={t.stroke}
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          )}

          {/* Central glowing faceted gem */}
          {lvl >= 1 && (
            <path
              d="M110 80 L119 91 L110 109 L101 91 Z"
              fill={`url(#${gemGradId})`}
              stroke="#ffffff"
              strokeOpacity={lvl >= 4 ? 0.75 : 0.35}
              strokeWidth="1"
            />
          )}

          {/* Subtle center highlight specular line */}
          <path
            d="M110 82 L110 107"
            stroke="#ffffff"
            strokeOpacity={lvl >= 3 ? 0.5 : 0.2}
            strokeWidth="1"
          />
        </svg>
      </div>

      {/* Rank title cleanly under the winged crest */}
      <span
        className="font-title text-2xl sm:text-3xl font-bold uppercase tracking-[.12em] -mt-1"
        style={{
          color: t.labelColor,
          textShadow: lvl >= 3 ? `0 0 22px ${t.gemGlow}55` : "none",
        }}
      >
        {rank}
      </span>
    </div>
  );
}
