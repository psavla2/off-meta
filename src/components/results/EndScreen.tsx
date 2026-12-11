"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import type { RunResult } from "@/hooks/useGameState";
import { buildShareImageUrl, downloadCard, shareResult } from "@/lib/share";
import type { ShareInput } from "@/lib/share";
import type { CardRank } from "@/components/ShareCard";
import { RankCrest } from "./RankCrest";
import { PercentileChart } from "./PercentileChart";
import {
  getTodayDayNumber,
  getTodayUtcDate,
  getYesterdayUtcDate,
  getMsUntilNextDailyUtc,
} from "@/lib/scoring/share";
import { shouldReduceMotion } from "@/lib/settings";

/* ---- Rank colors & helpers (CSS vars automatically adapt in Color Blind mode) ---- */
const RANK_COLORS: Record<string, string> = {
  iron: "var(--tier-iron)",
  silver: "var(--tier-silver)",
  gold: "var(--tier-gold)",
  diamond: "var(--tier-diamond)",
  master: "var(--tier-master)",
  challenger: "var(--tier-challenger)",
};
const tierColor = (t: string | null) => {
  if (!t) return "#5b5a56";
  return RANK_COLORS[t.toLowerCase()] ?? "#a09b8c";
};

const RANK_LABELS: Record<string, string> = {
  iron: "Iron", silver: "Silver", gold: "Gold",
  diamond: "Diamond", master: "Master", challenger: "Challenger",
};
const tierLabel = (t: string | null) => (t ? (RANK_LABELS[t.toLowerCase()] ?? t) : null);

/* ---- Daily number ---- */
function dailyNumber() {
  return getTodayDayNumber();
}

/* ---- Streak (localStorage, aligned to UTC daily date) ---- */
function useStreak(mode: "daily" | "unlimited") {
  const [streak, setStreak] = useState(0);
  useEffect(() => {
    try {
      const key = "offmeta_streak";
      const raw = localStorage.getItem(key);
      const data = raw ? JSON.parse(raw) : { count: 0, lastDay: "" };
      if (mode !== "daily") {
        setStreak(data.count || 0);
        return;
      }
      const today = getTodayUtcDate();
      const yesterday = getYesterdayUtcDate();
      if (data.lastDay === today) {
        setStreak(data.count);
      } else if (data.lastDay === yesterday) {
        const next = data.count + 1;
        localStorage.setItem(key, JSON.stringify({ count: next, lastDay: today }));
        setStreak(next);
      } else {
        localStorage.setItem(key, JSON.stringify({ count: 1, lastDay: today }));
        setStreak(1);
      }
    } catch { /* SSR or private browsing */ }
  }, [mode]);
  return streak;
}

/* ---- Countdown (to next 00:00 UTC daily rollover) ---- */
function DailyCountdown() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => {
      const diff = getMsUntilNextDailyUtc();
      const h = String(Math.floor(diff / 3600000)).padStart(2, "0");
      const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
      const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
      setTime(`${h}:${m}:${s}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="font-semibold tabular-nums text-foreground">{time}</span>
  );
}

/* ---- LP count-up ---- */
function useLpCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (shouldReduceMotion()) {
      setValue(target);
      return;
    }
    setValue(0);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
      setValue(Math.round(eased * target));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

/* ---- Toast ---- */
function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-card px-4 py-2 text-sm font-medium text-foreground shadow-lg border border-card-border animate-badge-pop">
      {message}
    </div>
  );
}

/* ---- Map tier string to CardRank ---- */
const TIER_TO_CARD_RANK: Record<string, CardRank> = {
  iron: "Iron", silver: "Silver", gold: "Gold",
  diamond: "Diamond", master: "Master", challenger: "Challenger",
};
function tierToCardRank(tier: string | null): CardRank | null {
  if (!tier) return null;
  return TIER_TO_CARD_RANK[tier.toLowerCase()] ?? null;
}

/* ================================================================
   MAIN COMPONENT
   ================================================================ */
interface EndScreenProps {
  result: RunResult;
  mode: "daily" | "unlimited";
  onPlayAgain?: () => void;
}

export function EndScreen({ result, mode, onPlayAgain }: EndScreenProps) {
  const [toast, setToast] = useState<string | null>(null);
  const streak = useStreak(mode);
  const lp = useLpCountUp(result.totalLp);

  const isUnranked = result.promptResults.every((pr) => !pr.tier);
  const rankLower = result.finalRank.toLowerCase();
  const color = isUnranked ? "#5b5a56" : tierColor(rankLower);
  const displayRank = isUnranked ? "Unranked" : result.finalRank;
  const dn = dailyNumber();

  // Build Wordle-style share text
  const shareInput: ShareInput = useMemo(() => ({
    mode,
    daily: dn,
    results: result.promptResults.map((pr) => tierToCardRank(pr.tier)),
    lp: result.totalLp,
    finalRank: isUnranked ? null : (tierToCardRank(rankLower) ?? null),
    percentile: (result.totalPlayers ?? 0) >= 20 && result.percentile !== null && result.percentile > 0
      ? result.percentile : null,
    streak: streak > 1 ? streak : null,
  }), [mode, dn, result, isUnranked, rankLower, streak]);

  const imageUrl = useMemo(
    () => (typeof window !== "undefined" ? buildShareImageUrl(shareInput) : ""),
    [shareInput]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }, []);

  const handleShare = useCallback(async () => {
    const outcome = await shareResult(shareInput);
    if (outcome === "shared") showToast("Shared!");
    else if (outcome === "copied") showToast("Results copied!");
    else showToast("Couldn\u2019t copy results");
  }, [shareInput, showToast]);

  const handleDownload = useCallback(() => {
    void downloadCard(shareInput);
  }, [shareInput]);

  return (
    <>
      <Toast message={toast} />

      {/* Two-column on desktop, stacked on mobile */}
      <div className="w-full flex flex-col lg:flex-row gap-8 lg:gap-10 py-8 lg:py-0 lg:min-h-dvh">

        {/* ---- LEFT: Summary ---- */}
        <div className="flex flex-col justify-center items-center lg:items-start w-full lg:max-w-[480px] shrink-0 lg:pl-[clamp(32px,6vw,120px)] lg:py-12">

          {/* Daily label */}
          {mode === "daily" && (
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-muted mb-6">
              Daily #{dn}
            </p>
          )}

          {/* Rank winged crest */}
          <RankCrest rank={displayRank} />

          {/* LP */}
          <p className="mt-3 text-4xl font-bold tabular-nums text-foreground">
            {lp}
            <span className="text-lg text-muted"> / 700 LP</span>
          </p>

          {/* Unranked flavor */}
          {isUnranked && (
            <p className="mt-2 text-sm text-muted italic">
              The minions did the work.
            </p>
          )}

          {/* Streak */}
          {streak > 0 && (
            <p className="mt-1.5 text-sm text-muted">
              {"\uD83D\uDD25"} {streak}-day streak
            </p>
          )}

          {/* Better than X% of players distribution graph */}
          {!isUnranked && (
            <PercentileChart
              totalLp={result.totalLp}
              rankColor={color}
              percentile={result.percentile}
              totalPlayers={result.totalPlayers}
              lpDistribution={result.lpDistribution}
            />
          )}

          {/* Share card preview */}
          {imageUrl && (
            <div className="mt-6 w-full max-w-[360px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt="Share card preview"
                width={1200}
                height={630}
                className="w-full h-auto rounded-xl"
                style={{ boxShadow: "0 8px 30px rgba(0,0,0,.4)" }}
              />
            </div>
          )}

          {/* Buttons */}
          <div className="flex gap-3 mt-5 w-full max-w-xs">
            <button
              onClick={handleShare}
              className="lol-btn lol-btn-gold btn-sheen flex-1"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0 mr-2">
                <path d="M5 7H3v6h10V7h-2M8 1v8M5 4l3-3 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <span className="font-semibold uppercase tracking-wide">Share</span>
            </button>

            {onPlayAgain && (
              <button
                onClick={onPlayAgain}
                className="lol-btn lol-btn-dark flex-1"
              >
                <span className="font-semibold uppercase tracking-wide text-sm">
                  {mode === "daily" ? "Play Unlimited" : "Play Again"}
                </span>
              </button>
            )}
          </div>

          {/* Save image link */}
          <button
            onClick={handleDownload}
            className="mt-2 text-xs text-muted hover:text-foreground transition-colors cursor-pointer"
          >
            Save image
          </button>

          {/* Daily countdown */}
          <p className="mt-4 text-sm text-muted">
            Next daily in <DailyCountdown />
          </p>
        </div>

        {/* ---- RIGHT: Breakdown ---- */}
        <div className="flex-1 flex flex-col justify-center lg:py-12 lg:pr-[clamp(32px,6vw,120px)] min-w-0">
          <div
            className="rounded-[14px] p-5 sm:p-6 max-w-[620px] w-full"
            style={{
              background: "rgba(16,23,40,.92)",
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
              border: "1px solid #263252",
            }}
          >
            <h3 className="text-xs font-bold uppercase tracking-[.2em] text-muted mb-4">
              Breakdown
            </h3>
            <div className="space-y-1">
              {result.promptResults.map((pr, i) => (
                <PromptRow key={pr.promptId} result={pr} index={i} dailyId={dn} />
              ))}
            </div>

            {/* Got an idea for a question? */}
            <QuestionIdeaForm />

            {/* Subtle voluntary tip jar */}
            <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted">
                Free, no ads — enjoyed today&apos;s Daily?
              </span>
              <a
                href="https://ko-fi.com/psavla2"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/20 hover:border-accent transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M17 8h1a4 4 0 010 8h-1M3 8h14v9a4 4 0 01-4 4H7a4 4 0 01-4-4V8zM6 2v2M10 2v2M14 2v2"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Buy me a coffee
              </a>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ---- Flavor lines (same as TierReveal) ---- */
const FLAVOR: Record<string, string> = {
  iron: "So did everyone in queue.",
  silver: "A solid pick. Nothing wrong with the basics.",
  gold: "Okay, you actually know the game.",
  diamond: "Starting to get spicy.",
  master: "Deep cut. Respect.",
  challenger: "Nobody saw that coming.",
};

/** Rank tiers from Challenger (top) down to Iron (bottom) */
const TIER_ORDER: { key: string; label: string }[] = [
  { key: "challenger", label: "Challenger" },
  { key: "master", label: "Master" },
  { key: "diamond", label: "Diamond" },
  { key: "gold", label: "Gold" },
  { key: "silver", label: "Silver" },
  { key: "iron", label: "Iron" },
];

/* ---- Prompt breakdown row ---- */
function PromptRow({
  result,
  index,
  dailyId,
}: {
  result: RunResult["promptResults"][number];
  index: number;
  dailyId: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const [openTiers, setOpenTiers] = useState<Set<string>>(new Set());
  const [reportedGuesses, setReportedGuesses] = useState<Set<string>>(new Set());
  const color = tierColor(result.tier);
  const label = tierLabel(result.tier);

  const toggleTier = useCallback((tierKey: string) => {
    setOpenTiers((prev) => {
      const next = new Set(prev);
      if (next.has(tierKey)) next.delete(tierKey);
      else next.add(tierKey);
      return next;
    });
  }, []);

  // Show alias/typo note if canonical differs from raw input
  const rawInput = result.playerRawInput;
  const showTypedNote =
    result.playerAnswer &&
    rawInput &&
    rawInput.toLowerCase() !== result.playerAnswer.toLowerCase();

  // Group answer pool by tier
  const poolByTier = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of result.answerPool ?? []) {
      const list = map.get(a.tier) ?? [];
      list.push(a.canonical);
      map.set(a.tier, list);
    }
    return map;
  }, [result.answerPool]);

  const handleReport = useCallback(async (guess: string) => {
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyId,
          promptId: result.promptId,
          guess,
          timestamp: new Date().toISOString(),
        }),
      });
      if (res.ok) {
        setReportedGuesses((prev) => new Set(prev).add(guess));
      }
    } catch {
      // Silently fail
    }
  }, [dailyId, result.promptId]);

  return (
    <div
      className="rounded-lg px-3 py-3 cursor-pointer transition-colors hover:bg-white/[.03]"
      onClick={() => setExpanded(!expanded)}
    >
      {/* ---- Collapsed header row ---- */}
      <div className="flex items-center gap-3">
        <span className="text-xs tabular-nums text-dim w-4 shrink-0 text-right">
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-muted truncate">{result.promptText}</p>
          {result.playerAnswer ? (
            <p className="text-sm text-foreground font-medium truncate mt-0.5">
              {result.playerAnswer}
              {showTypedNote && (
                <span className="text-xs text-dim font-normal ml-1.5">
                  (typed &ldquo;{rawInput}&rdquo;)
                </span>
              )}
            </p>
          ) : (
            <p className="text-sm text-dim italic mt-0.5">No answer</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {/* Rank chip */}
          {result.tier ? (
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`,
                color,
              }}
            >
              {label}
            </span>
          ) : (
            <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-white/5 text-dim">
              Timed out
            </span>
          )}
          <span className="text-xs tabular-nums text-muted w-8 text-right">
            +{result.lp}
          </span>
          <svg
            width="12" height="12" viewBox="0 0 12 12"
            className={`text-dim transition-transform ${expanded ? "rotate-180" : ""}`}
          >
            <path d="M3 4.5l3 3 3-3" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
          </svg>
        </div>
      </div>

      {/* ---- Expanded detail ---- */}
      {expanded && (
        <div
          className="mt-3 ml-7 space-y-3 border-t border-white/5 pt-3"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Flavor line for the player's rank */}
          {result.tier && FLAVOR[result.tier.toLowerCase()] && (
            <p className="text-xs italic" style={{ color }}>
              {FLAVOR[result.tier.toLowerCase()]}
            </p>
          )}

          {/* Full answer pool — clickable dropdown per tier */}
          {(result.answerPool?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-dim mb-1.5">
                Possible answers by tier (click a tier to view)
              </p>
              <div className="space-y-1">
                {TIER_ORDER.map(({ key, label: rankLabel }) => {
                  const answers = poolByTier.get(key);
                  if (!answers || answers.length === 0) return null;
                  const rankColor = RANK_COLORS[key] ?? "#a09b8c";
                  const isOpen = openTiers.has(key);
                  const hasPlayerAnswer =
                    !!result.playerAnswer && answers.includes(result.playerAnswer);

                  return (
                    <div
                      key={key}
                      className="rounded-lg border border-white/[0.06] bg-white/[0.02] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleTier(key)}
                        aria-expanded={isOpen}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-white/[0.03] transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: rankColor,
                              boxShadow: `0 0 6px ${rankColor}`,
                            }}
                          />
                          <span
                            className="text-[11px] font-bold uppercase tracking-wider"
                            style={{ color: rankColor }}
                          >
                            {rankLabel}
                          </span>
                          <span className="text-[11px] text-dim tabular-nums">
                            ({answers.length})
                          </span>
                          {hasPlayerAnswer && (
                            <span
                              className="rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
                              style={{
                                backgroundColor: `color-mix(in srgb, ${rankColor} 18%, transparent)`,
                                color: rankColor,
                              }}
                            >
                              Your pick
                            </span>
                          )}
                        </div>
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          className={`text-dim shrink-0 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        >
                          <path
                            d="M3 4.5l3 3 3-3"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            fill="none"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>

                      {isOpen && (
                        <div className="px-3 pb-2.5 pt-1 flex flex-wrap gap-1.5 border-t border-white/[0.04]">
                          {answers.map((name) => {
                            const isPlayer = name === result.playerAnswer;
                            return (
                              <span
                                key={name}
                                className={`rounded px-2 py-0.5 text-xs ${
                                  isPlayer ? "font-semibold" : ""
                                }`}
                                style={{
                                  backgroundColor: isPlayer
                                    ? `color-mix(in srgb, ${rankColor} 20%, transparent)`
                                    : "rgba(255,255,255,.04)",
                                  color: isPlayer ? rankColor : "var(--text-muted)",
                                  boxShadow: isPlayer
                                    ? "0 0 0 1.5px #e2b85c"
                                    : "none",
                                }}
                              >
                                {name}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rejected guesses */}
          {result.rejectedGuesses && result.rejectedGuesses.length > 0 && (
            <div className="pt-1">
              <p className="text-[11px] text-dim">
                Not accepted:{" "}
                {result.rejectedGuesses.map((g, gi) => (
                  <span key={g}>
                    {gi > 0 && ", "}
                    <span className="text-muted">{g}</span>
                    {" "}
                    {reportedGuesses.has(g) ? (
                      <span className="text-xs text-accent-secondary/70">
                        Thanks, we&apos;ll review it
                      </span>
                    ) : (
                      <button
                        className="text-xs text-accent-secondary hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleReport(g);
                        }}
                      >
                        This should count
                      </button>
                    )}
                  </span>
                ))}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---- "Got an idea for a question?" collapsible form ---- */
function QuestionIdeaForm() {
  const [open, setOpen] = useState(false);
  const [promptText, setPromptText] = useState("");
  const [exampleAnswers, setExampleAnswers] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (promptText.trim().length < 5) {
      setError("Please enter a prompt idea (at least 5 characters).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptText: promptText.trim(),
          exampleAnswers: exampleAnswers.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not submit your idea.");
        return;
      }
      setSubmitted(true);
      setPromptText("");
      setExampleAnswers("");
    } catch {
      setError("Network error — please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-5 pt-4 border-t border-white/10">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setSubmitted(false);
          setError(null);
        }}
        className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold uppercase tracking-[.14em] text-accent hover:text-foreground transition-colors"
      >
        <span>Got an idea for a question?</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <path
            d="M3 4.5l3 3 3-3"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {open && (
        <div className="mt-3">
          {submitted ? (
            <div className="rounded-lg bg-accent-secondary/10 border border-accent-secondary/30 px-3.5 py-2.5 text-xs text-accent-secondary flex items-center justify-between gap-3">
              <span>Thanks! Your question idea was sent for review.</span>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="underline hover:text-foreground shrink-0"
              >
                Send another
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-2.5">
              <input
                type="text"
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder='e.g. "Name a champion with a global taunt or fear"'
                maxLength={240}
                className="w-full rounded-lg border border-card-border bg-card/70 px-3 py-2 text-xs text-foreground placeholder:text-dim focus:border-accent focus:outline-none"
              />
              <input
                type="text"
                value={exampleAnswers}
                onChange={(e) => setExampleAnswers(e.target.value)}
                placeholder="Example answers (optional, e.g. Shen, Rammus, Galio...)"
                maxLength={500}
                className="w-full rounded-lg border border-card-border bg-card/70 px-3 py-2 text-xs text-foreground placeholder:text-dim focus:border-accent focus:outline-none"
              />
              {error && <p className="text-xs text-error">{error}</p>}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting || promptText.trim().length < 5}
                  className="rounded-lg bg-accent/20 border border-accent/40 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-accent hover:bg-accent/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {submitting ? "Sending..." : "Submit idea"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
