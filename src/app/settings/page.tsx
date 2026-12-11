"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_SETTINGS,
  isMobileDevice,
  loadSettings,
  resetSettings,
  updateSetting,
  type UserSettings,
} from "@/lib/settings";
import { isSoundMuted, setSoundMuted } from "@/lib/sound";

const TIER_PREVIEW = [
  { key: "iron", label: "Iron", short: "I", color: "var(--tier-iron)" },
  { key: "silver", label: "Silver", short: "S", color: "var(--tier-silver)" },
  { key: "gold", label: "Gold", short: "G", color: "var(--tier-gold)" },
  { key: "diamond", label: "Diamond", short: "D", color: "var(--tier-diamond)" },
  { key: "master", label: "Master", short: "M", color: "var(--tier-master)" },
  { key: "challenger", label: "Challenger", short: "C", color: "var(--tier-challenger)" },
];

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [savedNote, setSavedNote] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsMobile(isMobileDevice());
    setSettings(loadSettings());
    setSoundEnabled(!isSoundMuted());
  }, []);

  const flashSaved = () => {
    setSavedNote(true);
    setTimeout(() => setSavedNote(false), 1800);
  };

  const handleToggle = <K extends keyof UserSettings>(key: K) => {
    const next = updateSetting(key, !settings[key]);
    setSettings(next);
    flashSaved();
  };

  const handleToggleSound = () => {
    const nextEnabled = !soundEnabled;
    setSoundEnabled(nextEnabled);
    setSoundMuted(!nextEnabled);
    flashSaved();
  };

  const handleReset = () => {
    setSettings(resetSettings());
    setSoundEnabled(true);
    setSoundMuted(false);
    flashSaved();
  };

  return (
    <main className="min-h-dvh flex flex-col px-6 py-10 max-w-2xl mx-auto w-full">
      {/* Top nav */}
      <div className="flex items-center justify-between gap-4 mb-8">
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
        {savedNote && (
          <span className="text-xs font-medium text-success">Saved</span>
        )}
      </div>

      {/* Title */}
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-accent mb-2">
          Preferences
        </p>
        <h1 className="font-title text-3xl sm:text-4xl font-bold text-foreground">
          Settings
        </h1>
        <p className="mt-2 text-sm text-muted">
          Saved automatically in your browser. Changes take effect immediately.
        </p>
      </div>

      {/* Settings list */}
      {isMobile && (
        <div className="mb-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-xs text-muted leading-relaxed">
          <strong className="text-foreground">Mobile optimization active by default:</strong>{" "}
          No Animation Mode and Low Power Mode start enabled on phones for smoother gameplay. You can toggle either off below anytime.
        </div>
      )}
      <div className="space-y-3">
        <SettingRow
          title="No Animation Mode"
          description="Turns off card shakes, screen flashes, transitions, shooting stars, and count-up motion."
          checked={settings.noAnimations}
          onChange={() => handleToggle("noAnimations")}
        />

        <SettingRow
          title="Low Power Mode"
          description="Reduces GPU and battery usage by disabling background particles, blur effects, glows, and ambient motion."
          checked={settings.lowPower}
          onChange={() => handleToggle("lowPower")}
        />

        <div className="rounded-xl border border-card-border bg-card/70 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                Color Blind Mode
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-muted leading-relaxed">
                Uses a high-contrast Okabe-Ito colorblind-safe palette for ranks, timer urgency, and feedback states.
              </p>
            </div>
            <ToggleSwitch
              label="Color Blind Mode"
              checked={settings.colorBlind}
              onChange={() => handleToggle("colorBlind")}
            />
          </div>

          {/* Live tier swatch preview */}
          <div className="mt-4 pt-3 border-t border-white/10">
            <p className="text-[11px] uppercase tracking-wider text-dim mb-2">
              Live tier palette preview
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {TIER_PREVIEW.map((t) => (
                <div
                  key={t.key}
                  className="rounded-lg px-2 py-1.5 text-center border border-white/10"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${t.color} 16%, transparent)`,
                  }}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full mr-1 align-middle"
                    style={{ backgroundColor: t.color }}
                  />
                  <span
                    className="text-[11px] font-bold align-middle"
                    style={{ color: t.color }}
                  >
                    {settings.colorBlind ? `${t.short} · ${t.label}` : t.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <SettingRow
          title="Sound Effects"
          description="Plays synthesized chimes on right answers and muted feedback tones on wrong guesses or timeouts."
          checked={soundEnabled}
          onChange={handleToggleSound}
        />
      </div>

      {/* Reset button */}
      <div className="mt-6 flex items-center justify-between">
        <button
          type="button"
          onClick={handleReset}
          className="text-xs text-muted hover:text-foreground underline underline-offset-4 transition-colors cursor-pointer"
        >
          Reset all settings to defaults
        </button>
      </div>

      {/* Footer nav */}
      <footer className="mt-auto pt-12 pb-4 flex flex-wrap items-center justify-center gap-4 text-xs text-dim">
        <Link href="/" className="hover:text-muted transition-colors">Home</Link>
        <span>·</span>
        <Link href="/faq" className="hover:text-muted transition-colors">FAQ</Link>
        <span>·</span>
        <Link href="/privacy" className="hover:text-muted transition-colors">Privacy</Link>
      </footer>
    </main>
  );
}

function SettingRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="rounded-xl border border-card-border bg-card/70 p-4 sm:p-5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-xs sm:text-sm text-muted leading-relaxed">
          {description}
        </p>
      </div>
      <ToggleSwitch label={title} checked={checked} onChange={onChange} />
    </div>
  );
}

function ToggleSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative shrink-0 inline-flex h-6 w-11 items-center rounded-full border transition-colors cursor-pointer ${
        checked
          ? "bg-accent border-accent"
          : "bg-background/80 border-card-border"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full transition-transform ${
          checked
            ? "translate-x-5.5 bg-[#1a1400]"
            : "translate-x-1 bg-muted"
        }`}
      />
    </button>
  );
}
