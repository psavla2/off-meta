"use client";

import { useState } from "react";
import Link from "next/link";

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "How does Off-Meta work?",
    answer:
      "Each run gives you 7 League of Legends prompts with 25 seconds per prompt. Any correct answer locks in your score for that round — but the rarer your answer is compared to other players, the higher your rank tier and LP earned (up to 700 LP total).",
  },
  {
    question: "How are rank tiers and LP calculated?",
    answer:
      "Every valid answer earns Iron (+5 LP), Silver (+15 LP), Gold (+25 LP), Diamond (+50 LP), Master (+75 LP), or Challenger (+100 LP). Once at least 15 players have answered a prompt, tiers reflect live player pick percentages. Before that, each prompt uses curated obscurity tiers with every rank Iron through Challenger represented and at most one Challenger answer per prompt.",
  },
  {
    question: "What happens if I misspell an answer?",
    answer:
      "Off-Meta includes lenient typo detection. If your guess is a close misspelling of a valid answer, the game asks \"Did you mean <answer>?\" so you can press Enter or click Yes to confirm it — without penalizing you or showing a hint dropdown while you type.",
  },
  {
    question: "What if I think my rejected guess should have counted?",
    answer:
      "At the end of your run, expand any prompt in the Breakdown panel. Any guesses that weren't accepted are listed with a \"This should count\" button. Clicking it submits the prompt and guess to our review queue so we can add missing aliases or fix edge cases.",
  },
  {
    question: "What is the difference between Daily and Unlimited mode?",
    answer:
      "Daily mode gives everyone the exact same 7 prompts for the day, tracks your daily streak, and compares your LP against other players who finished today's puzzle. Daily resets at midnight local time. Unlimited mode deals 7 random prompts so you can keep playing as many runs as you want.",
  },
  {
    question: "Can I suggest a new trivia prompt?",
    answer:
      "Yes! At the bottom of the end-screen Breakdown panel, open \"Got an idea for a question?\" to send us a prompt idea along with optional example answers.",
  },
  {
    question: "Are there accessibility or low-power display options?",
    answer:
      "Yes. Visit the Settings page to enable No Animation Mode, Low Power Mode, Color Blind Mode (Okabe-Ito high-contrast palette), or to mute/unmute sound effects.",
  },
  {
    question: "Is Off-Meta affiliated with Riot Games?",
    answer:
      "No. Off-Meta is an unofficial, fan-made trivia game and is not endorsed by, sponsored by, or affiliated with Riot Games. All champion, item, and esports facts are used as text only.",
  },
];

export default function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <main className="min-h-dvh flex flex-col px-6 py-10 max-w-2xl mx-auto w-full">
      {/* Top nav */}
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-foreground transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              d="M19 12H5M11 6l-6 6 6 6"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back to Off-Meta
        </Link>
      </div>

      {/* Title */}
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-accent mb-2">
          Help Center
        </p>
        <h1 className="font-title text-3xl sm:text-4xl font-bold text-foreground">
          Frequently Asked Questions
        </h1>
        <p className="mt-2 text-sm text-muted">
          Everything you need to know about scoring, daily runs, and reporting answers.
        </p>
      </div>

      {/* Accordion */}
      <div className="space-y-2.5">
        {FAQ_ITEMS.map((item, i) => {
          const isOpen = openIndex === i;
          return (
            <div
              key={item.question}
              className="rounded-xl border border-card-border bg-card/70 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? null : i)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <span className="text-sm sm:text-base font-semibold text-foreground">
                  {item.question}
                </span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 12 12"
                  className={`shrink-0 text-muted transition-transform duration-200 ${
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
                <div className="px-5 pb-4 pt-0 text-sm text-muted leading-relaxed border-t border-white/[0.05]">
                  <p className="pt-3">{item.answer}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Quick link to settings */}
      <div className="mt-8 rounded-xl border border-accent/30 bg-accent/5 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Looking for No Animation, Low Power, or Color Blind mode?
        </p>
        <Link
          href="/settings"
          className="text-xs font-semibold uppercase tracking-wider text-accent hover:underline"
        >
          Open Settings →
        </Link>
      </div>

      {/* Footer nav */}
      <footer className="mt-auto pt-12 pb-4 flex flex-wrap items-center justify-center gap-4 text-xs text-dim">
        <Link href="/" className="hover:text-muted transition-colors">Home</Link>
        <span>·</span>
        <Link href="/settings" className="hover:text-muted transition-colors">Settings</Link>
        <span>·</span>
        <Link href="/privacy" className="hover:text-muted transition-colors">Privacy</Link>
      </footer>
    </main>
  );
}
