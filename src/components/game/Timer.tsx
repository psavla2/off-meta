"use client";

interface TimerProps {
  fraction: number;
  remaining: number;
}

export function Timer({ fraction, remaining }: TimerProps) {
  const seconds = Math.ceil(remaining / 1000);
  const urgent = seconds <= 5;
  const critical = seconds <= 3;

  // Circle SVG parameters
  const size = 56;
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - fraction);

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--card-border)"
          strokeWidth={strokeWidth}
        />
        {/* Progress arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={critical ? "var(--error)" : urgent ? "var(--tier-gold)" : "var(--accent-secondary)"}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke] duration-300"
        />
      </svg>
      <span
        className={`absolute text-sm font-semibold tabular-nums ${
          critical
            ? "text-error animate-timer-pulse"
            : urgent
              ? "text-tier-gold"
              : "text-foreground"
        }`}
      >
        {seconds}
      </span>
    </div>
  );
}
