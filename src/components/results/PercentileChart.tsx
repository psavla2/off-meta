"use client";

import { useMemo } from "react";

interface PercentileChartProps {
  totalLp: number;
  rankColor: string;
  percentile: number | null;
  totalPlayers: number | null;
  lpDistribution?: number[] | null;
}

/**
 * Realistic baseline distribution across 14 bins of 50 LP (0–49 ... 650–700)
 * used when live daily sample size is below 15 players or in unlimited mode.
 */
const BASELINE_BINS = [
  3, 6, 11, 17, 23, 28, 30, 26, 20, 14, 9, 6, 4, 2,
];

const MIN_LIVE_PLAYERS = 15;

export function PercentileChart({
  totalLp,
  rankColor,
  percentile,
  totalPlayers,
  lpDistribution,
}: PercentileChartProps) {
  const isLive =
    (totalPlayers ?? 0) >= MIN_LIVE_PLAYERS &&
    Array.isArray(lpDistribution) &&
    lpDistribution.length === 14 &&
    lpDistribution.some((v) => v > 0);

  const { bins, playerBin, displayPercentile, maxBin } = useMemo(() => {
    const activeBins = isLive && lpDistribution ? lpDistribution : BASELINE_BINS;
    const clampedLp = Math.max(0, Math.min(700, totalLp));
    const binIdx = Math.min(activeBins.length - 1, Math.floor(clampedLp / 50));
    const peak = Math.max(1, ...activeBins);

    let computedPct: number;
    if (isLive && percentile !== null) {
      computedPct = percentile;
    } else {
      const totalWeight = activeBins.reduce((s, n) => s + n, 0);
      let below = 0;
      for (let i = 0; i < binIdx; i++) below += activeBins[i];
      // Add proportional share within the player's own 50-LP bin
      const intraBinFraction =
        binIdx === activeBins.length - 1
          ? Math.min(1, (clampedLp - 650) / 50)
          : (clampedLp - binIdx * 50) / 50;
      below += activeBins[binIdx] * intraBinFraction;
      computedPct = Math.max(
        1,
        Math.min(99, Math.round((below / Math.max(1, totalWeight)) * 100))
      );
    }

    return {
      bins: activeBins,
      playerBin: binIdx,
      displayPercentile: computedPct,
      maxBin: peak,
    };
  }, [isLive, lpDistribution, totalLp, percentile]);

  const markerLeftPct = ((playerBin + 0.5) / bins.length) * 100;

  return (
    <div
      className="mt-5 w-full max-w-[360px] rounded-xl px-4 py-3.5"
      style={{
        background: "rgba(16,23,40,.85)",
        border: "1px solid #263252",
      }}
    >
      {/* Header */}
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <p className="text-sm font-semibold text-foreground">
          Better than{" "}
          <span style={{ color: rankColor }} className="font-bold tabular-nums">
            {displayPercentile}%
          </span>{" "}
          of players
        </p>
        <span className="text-[10px] uppercase tracking-wider text-dim shrink-0">
          {isLive ? `${totalPlayers} today` : "Estimated"}
        </span>
      </div>

      {/* Histogram bars + player marker */}
      <div className="relative pt-5">
        {/* Floating "YOU" tag aligned over the player's bin */}
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 flex flex-col items-center"
          style={{
            left: `clamp(16px, ${markerLeftPct}%, calc(100% - 16px))`,
          }}
        >
          <span
            className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider leading-none"
            style={{
              backgroundColor: `color-mix(in srgb, ${rankColor} 22%, #0a1628)`,
              color: rankColor,
              border: `1px solid color-mix(in srgb, ${rankColor} 55%, transparent)`,
            }}
          >
            You
          </span>
        </div>

        {/* Bars */}
        <div
          className="flex items-end gap-[3px] h-[64px]"
          role="img"
          aria-label={`Score distribution: ${totalLp} LP is better than ${displayPercentile}% of players`}
        >
          {bins.map((count, i) => {
            const heightPct = Math.max(8, Math.round((count / maxBin) * 100));
            const isPlayer = i === playerBin;
            const isBelow = i < playerBin;
            return (
              <div
                key={i}
                className="flex-1 h-full flex items-end"
                title={`${i * 50}–${i === bins.length - 1 ? 700 : i * 50 + 49} LP`}
              >
                <div
                  className="w-full rounded-t-[3px] transition-all duration-500"
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: isPlayer
                      ? rankColor
                      : isBelow
                        ? `color-mix(in srgb, ${rankColor} 42%, transparent)`
                        : "rgba(148, 163, 184, 0.16)",
                    boxShadow: isPlayer
                      ? `0 0 12px color-mix(in srgb, ${rankColor} 70%, transparent)`
                      : "none",
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Baseline axis */}
        <div className="mt-1.5 flex items-center justify-between text-[10px] tabular-nums text-dim border-t border-white/10 pt-1">
          <span>0</span>
          <span>200</span>
          <span>350</span>
          <span>500</span>
          <span>700 LP</span>
        </div>
      </div>
    </div>
  );
}
