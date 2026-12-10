"use client";

import { useEffect, useRef } from "react";


interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handler = () => onClose();
    dialog.addEventListener("close", handler);
    return () => dialog.removeEventListener("close", handler);
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 m-auto backdrop:bg-black/65 backdrop:backdrop-blur-sm bg-transparent p-0 max-w-md w-[90vw] rounded-2xl overflow-visible"
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 sm:p-8 text-[var(--text)]">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-title text-xl font-bold text-[var(--text)]">How to Play</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/5 transition-colors"
            aria-label="Close"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* Steps */}
        <div className="space-y-4 mb-6">
          <div className="flex gap-3">
            <span className="shrink-0 w-6 h-6 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] text-xs font-bold flex items-center justify-center">1</span>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              You get <span className="text-[var(--text)] font-semibold">7 prompts</span>, 25 seconds each. Example: &ldquo;Name a champion from Ionia.&rdquo;
            </p>
          </div>
          <div className="flex gap-3">
            <span className="shrink-0 w-6 h-6 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] text-xs font-bold flex items-center justify-center">2</span>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Popular answers score <span className="font-semibold" style={{ color: "var(--tier-iron)" }}>Iron</span>. Rarer answers climb through <span className="font-semibold" style={{ color: "var(--tier-gold)" }}>Gold</span> to <span className="font-semibold" style={{ color: "var(--tier-challenger)" }}>Challenger</span>.
            </p>
          </div>
          <div className="flex gap-3">
            <span className="shrink-0 w-6 h-6 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] text-xs font-bold flex items-center justify-center">3</span>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Wrong guesses are <span className="text-[var(--text)] font-semibold">free</span> — keep trying until time runs out or you lock in a valid answer.
            </p>
          </div>
        </div>

        {/* Tier ladder */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-dim)] mb-2">LP by Tier</p>
          {[
            { name: "Challenger", lp: 100, color: "var(--tier-challenger)" },
            { name: "Master",     lp: 75,  color: "var(--tier-master)" },
            { name: "Diamond",    lp: 50,  color: "var(--tier-diamond)" },
            { name: "Gold",       lp: 25,  color: "var(--tier-gold)" },
            { name: "Silver",     lp: 15,  color: "var(--tier-silver)" },
            { name: "Iron",       lp: 5,   color: "var(--tier-iron)" },
          ].map((t) => (
            <div
              key={t.name}
              className="flex items-center justify-between rounded-lg px-3 py-1.5"
              style={{ backgroundColor: `color-mix(in srgb, ${t.color} 8%, transparent)` }}
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                <span className="font-title text-sm font-bold" style={{ color: t.color }}>
                  {t.name}
                </span>
              </div>
              <span className="text-sm font-semibold tabular-nums" style={{ color: t.color }}>
                +{t.lp} LP
              </span>
            </div>
          ))}
        </div>

        {/* Close CTA */}
        <button
          onClick={onClose}
          className="lol-btn lol-btn-gold mt-6 justify-center"
        >
          <span className="font-semibold uppercase tracking-wide">Got it</span>
        </button>
      </div>
    </dialog>
  );
}
