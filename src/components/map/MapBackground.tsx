"use client";

import { useMemo } from "react";

interface MapBackgroundProps {
  /** LP progress 0-700, controls camera pan and color shift */
  lpProgress: number;
}

/**
 * Original blurred top-down three-lane map background.
 * Camera pans from base (bottom) toward enemy nexus (top) as LP climbs.
 * Color shifts from teal (safe) to red (enemy territory).
 * No Riot art — this is an original abstract representation.
 */
export function MapBackground({ lpProgress }: MapBackgroundProps) {
  const progress = Math.min(1, lpProgress / 700);

  const style = useMemo(() => {
    // Camera pan: translate Y from 0% (base) to -30% (enemy nexus)
    const translateY = -progress * 30;
    // Color shift: teal -> red
    const redAmount = Math.round(progress * 40);
    const tealAmount = Math.round((1 - progress) * 20);

    return {
      transform: `translateY(${translateY}%)`,
      transition: "transform 1.5s ease-out",
      filter: `blur(3px) saturate(${0.6 + progress * 0.4})`,
      background: `
        linear-gradient(
          180deg,
          hsl(${0 + tealAmount}, ${30 + redAmount}%, ${8 + redAmount * 0.3}%) 0%,
          hsl(${190 - progress * 190}, ${20 + progress * 15}%, ${10}%) 30%,
          hsl(${190 - progress * 100}, ${15 + progress * 10}%, ${8}%) 50%,
          hsl(${200 - progress * 50}, ${20}%, ${6}%) 70%,
          hsl(${200}, ${25}%, ${5}%) 100%
        )
      `,
    };
  }, [progress]);

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden">
      {/* Map gradient layer */}
      <div className="absolute inset-0 h-[140%] w-full" style={style}>
        {/* Lane lines — abstract three-lane representation */}
        <svg
          className="absolute inset-0 h-full w-full opacity-[0.04]"
          viewBox="0 0 400 600"
          preserveAspectRatio="xMidYMid slice"
        >
          {/* Top lane */}
          <path
            d="M 50 0 L 50 200 Q 50 250 100 250 L 350 250 L 350 600"
            stroke="currentColor"
            strokeWidth="12"
            fill="none"
          />
          {/* Mid lane */}
          <path
            d="M 200 0 L 200 600"
            stroke="currentColor"
            strokeWidth="12"
            fill="none"
          />
          {/* Bot lane */}
          <path
            d="M 350 0 L 350 350 Q 350 400 300 400 L 50 400 L 50 600"
            stroke="currentColor"
            strokeWidth="12"
            fill="none"
          />
          {/* Jungle areas — abstract shapes */}
          <circle cx="130" cy="180" r="20" fill="currentColor" opacity="0.5" />
          <circle cx="270" cy="420" r="20" fill="currentColor" opacity="0.5" />
          <circle cx="200" cy="300" r="15" fill="currentColor" opacity="0.5" />
        </svg>
      </div>

      {/* Vignette overlay */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 30%, rgba(10, 22, 40, 0.8) 100%)",
        }}
      />

      {/* Milestone banners */}
      {lpProgress >= 150 && (
        <MilestoneBanner lp={150} label="Gold" color="var(--tier-gold)" visible={lpProgress >= 150} />
      )}
      {lpProgress >= 300 && (
        <MilestoneBanner lp={300} label="Platinum" color="var(--tier-platinum)" visible={lpProgress >= 300} />
      )}
      {lpProgress >= 450 && (
        <MilestoneBanner lp={450} label="Diamond" color="var(--tier-diamond)" visible={lpProgress >= 450} />
      )}
      {lpProgress >= 600 && (
        <MilestoneBanner lp={600} label="Master" color="var(--tier-master)" visible={lpProgress >= 600} />
      )}
    </div>
  );
}

function MilestoneBanner({
  label,
  color,
  visible,
}: {
  lp: number;
  label: string;
  color: string;
  visible: boolean;
}) {
  if (!visible) return null;

  return (
    <div className="pointer-events-none absolute left-0 right-0 top-4 flex justify-center animate-deep-cut-slide">
      <div
        className="rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-widest opacity-60"
        style={{ backgroundColor: `${color}20`, color, borderColor: `${color}40`, borderWidth: 1 }}
      >
        {label}
      </div>
    </div>
  );
}
