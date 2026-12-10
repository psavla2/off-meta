"use client";

interface ModeSelectorProps {
  onSelect: (mode: "daily" | "unlimited") => void;
  dailyAvailable: boolean;
}

export function ModeSelector({ onSelect, dailyAvailable }: ModeSelectorProps) {
  return (
    <div className="flex flex-col gap-4 w-full max-w-sm">
      {/* Daily — gold LoL-style play button */}
      <button
        onClick={() => onSelect("daily")}
        disabled={!dailyAvailable}
        className="lol-btn lol-btn-gold group disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
      >
        <div className="flex items-center gap-4">
          {/* Play triangle */}
          <svg width="20" height="22" viewBox="0 0 20 22" fill="none" className="shrink-0">
            <path d="M2 1.5L18 11L2 20.5V1.5Z" fill="currentColor" />
          </svg>
          <div className="text-left">
            <div className="flex items-center gap-3">
              <span className="text-lg font-bold uppercase tracking-wide">
                Daily Challenge
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[.15em]">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-current" />
                Live
              </span>
            </div>
            <p className="mt-0.5 text-xs opacity-70">
              Same 7 prompts for everyone today
            </p>
          </div>
        </div>
        {!dailyAvailable && (
          <p className="mt-2 text-xs opacity-50">Already played today</p>
        )}
      </button>

      {/* Unlimited — darker secondary button */}
      <button
        onClick={() => onSelect("unlimited")}
        className="lol-btn lol-btn-dark group"
      >
        <div className="flex items-center gap-4">
          <svg width="20" height="22" viewBox="0 0 20 22" fill="none" className="shrink-0">
            <path d="M2 1.5L18 11L2 20.5V1.5Z" fill="currentColor" />
          </svg>
          <div className="text-left">
            <span className="text-lg font-bold uppercase tracking-wide">
              Unlimited
            </span>
            <p className="mt-0.5 text-xs opacity-70">
              Random prompts, play anytime
            </p>
          </div>
        </div>
      </button>
    </div>
  );
}
