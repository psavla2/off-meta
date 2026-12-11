import type { Metadata } from "next";
import Link from "next/link";
import { FaqAccordion, type FaqItem } from "@/components/faq/FaqAccordion";

export const metadata: Metadata = {
  title: "FAQ — How Off-Meta Works",
  description:
    "Learn how Off-Meta's League of Legends rare-answer scoring, Daily vs Unlimited modes, typo confirmation, and answer reporting work.",
  alternates: { canonical: "/faq" },
};

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "How does Off-Meta work?",
    answer:
      "Each run gives you 7 League of Legends prompts with 25 seconds per prompt. Any correct answer locks in your score for that round — but the rarer your answer is compared to other players, the higher your rank tier and LP earned (up to 700 LP total).",
  },
  {
    question: "How are rank tiers and LP calculated?",
    answer:
      "Every valid answer earns Iron (+5 LP), Silver (+15 LP), Gold (+25 LP), Diamond (+50 LP), Master (+75 LP), or Challenger (+100 LP). Each prompt uses fixed obscurity tiers — with every rank Iron through Challenger represented and at most one Challenger answer per prompt — so tiers never shift mid-day and every player on the same Daily is scored fairly on the exact same table.",
  },
  {
    question: "What happens if I misspell an answer?",
    answer:
      'Off-Meta includes lenient typo detection. If your guess is a close misspelling of a valid answer, the game asks "Did you mean <answer>?" so you can press Enter or click Yes to confirm it — without penalizing you or showing a hint dropdown while you type.',
  },
  {
    question: "What if I think my rejected guess should have counted?",
    answer:
      'At the end of your run, expand any prompt in the Breakdown panel. Any guesses that weren\'t accepted are listed with a "This should count" button. Clicking it submits the prompt and guess to our review queue so we can add missing aliases or fix edge cases.',
  },
  {
    question: "What is the difference between Daily and Unlimited mode?",
    answer:
      "Daily mode gives everyone the exact same 7 prompts for the day, tracks your daily streak, and compares your LP against other players who finished today's puzzle. Daily resets at 00:00 UTC. Unlimited mode deals 7 random prompts so you can keep playing as many runs as you want.",
  },
  {
    question: "Can I suggest a new trivia prompt?",
    answer:
      'Yes! At the bottom of the end-screen Breakdown panel, open "Got an idea for a question?" to send us a prompt idea along with optional example answers.',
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

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function FaqPage() {
  return (
    <main className="min-h-dvh flex flex-col px-6 py-10 max-w-2xl mx-auto w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />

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

      {/* Interactive accordion (all answers rendered in HTML for SEO/GEO crawlers) */}
      <FaqAccordion items={FAQ_ITEMS} />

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
        <span>·</span>
        <a
          href="https://ko-fi.com/psavla2"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent/80 hover:text-accent transition-colors"
        >
          Support ☕
        </a>
      </footer>
    </main>
  );
}
