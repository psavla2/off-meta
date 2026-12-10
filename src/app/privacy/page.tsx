"use client";

import { useState } from "react";
import Link from "next/link";
import { resetSettings } from "@/lib/settings";
import { setSoundMuted } from "@/lib/sound";

export default function PrivacyPage() {
  const [cleared, setCleared] = useState(false);

  const handleClearLocalData = () => {
    try {
      localStorage.removeItem("offmeta_streak");
      localStorage.removeItem("offmeta_settings");
      localStorage.removeItem("offmeta_muted");
      localStorage.removeItem("offmeta_daily_result");
    } catch {
      // ignore storage errors
    }
    resetSettings();
    setSoundMuted(false);
    setCleared(true);
  };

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
          Legal &amp; Data
        </p>
        <h1 className="font-title text-3xl sm:text-4xl font-bold text-foreground">
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-muted">
          Plain-English summary of what Off-Meta stores and why.
        </p>
      </div>

      {/* Sections */}
      <div className="space-y-4">
        <PolicySection title="1. No Accounts or Personal Profiles">
          Off-Meta does not require registration, logins, emails, or passwords. We never ask for your name, Riot account, or contact information.
        </PolicySection>

        <PolicySection title="2. Anonymous Device Cookie">
          When you start a game, we set a single randomly generated, signed HTTP-only cookie to identify your browser session anonymously. This is used strictly to enforce one Daily run per day, prevent abuse through rate limiting, and calculate daily streaks.
        </PolicySection>

        <PolicySection title="3. Browser Local Storage">
          Your preferences — including No Animation Mode, Low Power Mode, Color Blind Mode, sound mute state, and your local streak display — are stored exclusively in your browser&apos;s local storage and are never sent to third parties.
        </PolicySection>

        <PolicySection title="4. Anonymous Gameplay Data &amp; Submissions">
          To make rarity scoring work, we record aggregate pick counts per prompt and anonymous run totals (LP and rank) for daily score distributions. Typed guesses may be logged anonymously so we can improve typo matching and aliases. If you voluntarily click &ldquo;This should count&rdquo; or submit a question idea, we store the submitted text for review.
        </PolicySection>

        <PolicySection title="5. Privacy-Friendly Analytics &amp; No Ads">
          We do not sell your data, run behavioral advertising networks, or embed cross-site tracking pixels. We use cookie-less Vercel Web Analytics and Speed Insights to measure aggregate page views and page load performance without storing personal identifiers.
        </PolicySection>

        <PolicySection title="6. Clearing Your Data">
          You can clear your local Off-Meta preferences and streak at any time using the button below, or by clearing cookies and site data for this domain in your browser settings.
          <div className="mt-3">
            {cleared ? (
              <span className="text-xs font-medium text-success">
                Local browser preferences and streak cleared.
              </span>
            ) : (
              <button
                type="button"
                onClick={handleClearLocalData}
                className="rounded-lg border border-card-border bg-background/60 px-3.5 py-2 text-xs font-semibold text-foreground hover:border-accent hover:text-accent transition-colors cursor-pointer"
              >
                Clear local browser data
              </button>
            )}
          </div>
        </PolicySection>
      </div>

      {/* Footer nav */}
      <footer className="mt-auto pt-12 pb-4 flex flex-wrap items-center justify-center gap-4 text-xs text-dim">
        <Link href="/" className="hover:text-muted transition-colors">Home</Link>
        <span>·</span>
        <Link href="/faq" className="hover:text-muted transition-colors">FAQ</Link>
        <span>·</span>
        <Link href="/settings" className="hover:text-muted transition-colors">Settings</Link>
      </footer>
    </main>
  );
}

function PolicySection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-card-border bg-card/70 p-5">
      <h2 className="font-title text-base font-bold text-foreground mb-2">
        {title}
      </h2>
      <div className="text-sm text-muted leading-relaxed">{children}</div>
    </section>
  );
}
