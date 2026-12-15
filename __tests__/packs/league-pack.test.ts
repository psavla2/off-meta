import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { loadPrompts, clearPackCaches } from "@/lib/packs/loader";
import { getDailyPrompts } from "@/lib/packs/daily";
import type { RawPrompt } from "@/lib/packs/types";

describe("league pack prompt pools", () => {
  beforeEach(() => {
    clearPackCaches();
  });

  it("has at least 6 answers (and 8+ for all except elemental dragons) with all tiers 1-6 and exactly 1 Challenger", () => {
    const prompts = loadPrompts("league");
    expect(prompts.length).toBeGreaterThan(0);

    for (const prompt of prompts) {
      const validAnswers = prompt.answers;

      // No duplicate canonical answers
      const names = validAnswers.map((a) => a.canonical);
      expect(
        new Set(names).size,
        `[${prompt.id}] contains duplicate answers`
      ).toBe(names.length);

      // Minimum 6 answers everywhere; 8+ everywhere except elemental dragons (literally 6 exist)
      const minAnswers = prompt.id === "dragon-types" ? 6 : 8;
      expect(
        validAnswers.length,
        `[${prompt.id}] has ${validAnswers.length} answers (expected >= ${minAnswers})`
      ).toBeGreaterThanOrEqual(minAnswers);

      // Every tier Iron (1) through Challenger (6) must be present
      for (const fame of [1, 2, 3, 4, 5, 6] as const) {
        const count = validAnswers.filter((a) => a.fame === fame).length;
        expect(
          count,
          `[${prompt.id}] missing fame tier ${fame}`
        ).toBeGreaterThanOrEqual(1);
      }

      // Challenger (fame 6) must never have more than 1 answer
      const challengers = validAnswers.filter((a) => a.fame === 6);
      expect(
        challengers.length,
        `[${prompt.id}] has ${challengers.length} Challenger answers (${challengers.map((c) => c.canonical).join(", ")})`
      ).toBe(1);
    }
  });

  it("has no stale fameOverrides keys in prompts.json", () => {
    const rawPrompts: RawPrompt[] = JSON.parse(
      readFileSync(join(process.cwd(), "packs/league/prompts.json"), "utf-8")
    );
    const resolved = loadPrompts("league");

    for (const raw of rawPrompts) {
      if (!raw.fameOverrides) continue;
      const prompt = resolved.find((p) => p.id === raw.id);
      expect(prompt).toBeDefined();
      const validNames = new Set(
        prompt!.answers.map((a) => a.canonical)
      );
      for (const overrideName of Object.keys(raw.fameOverrides)) {
        expect(
          validNames.has(overrideName),
          `[${raw.id}] fameOverride "${overrideName}" does not match any valid answer`
        ).toBe(true);
      }
    }
  });

  it("includes complete accurate pools for stealth-champions and player-worlds-adc", () => {
    const prompts = loadPrompts("league");

    const stealth = prompts.find((p) => p.id === "stealth-champions")!;
    const stealthNames = new Set(stealth.answers.map((a) => a.canonical));
    for (const expected of [
      "Evelynn",
      "Twitch",
      "Shaco",
      "Akali",
      "Kha'Zix",
      "Rengar",
      "Talon",
      "Vayne",
      "Teemo",
      "Pyke",
      "Qiyana",
      "Senna",
      "Viego",
      "Wukong",
      "Kai'Sa",
      "Akshan",
      "Aurora",
      "LeBlanc",
      "Neeko",
    ]) {
      expect(stealthNames.has(expected), `stealth-champions missing ${expected}`).toBe(true);
    }

    const worldsAdc = prompts.find((p) => p.id === "player-worlds-adc")!;
    const adcNames = new Set(worldsAdc.answers.map((a) => a.canonical));
    // Every Worlds-winning ADC from S1 (2011) through S15 (2025)
    for (const expected of [
      "LaMiaZeaLoT",
      "Bebe",
      "Piglet",
      "Imp",
      "Bang",
      "Ruler",
      "JackeyLove",
      "LWX",
      "Ghost",
      "Viper",
      "Deft",
      "Gumayusi",
    ]) {
      expect(adcNames.has(expected), `player-worlds-adc missing ${expected}`).toBe(true);
    }
    expect(adcNames.has("Elk"), "Elk never won Worlds").toBe(false);
  });

  it("deals 17 consecutive dailies with zero repeated prompts, 32 days with zero champ/item/esports repeats, and never repeats back-to-back across 90 days", () => {
    const start = Date.parse("2026-12-16T00:00:00Z");
    const fmt = (offsetDays: number) =>
      new Date(start + offsetDays * 86_400_000).toISOString().slice(0, 10);

    // First 17 consecutive days (119 total prompts) must be 100% unique across all 7 slots
    const seenAll = new Set<string>();
    const seenNonManual = new Set<string>();
    for (let d = 0; d < 32; d++) {
      const daily = getDailyPrompts("league", fmt(d));
      expect(daily.length).toBe(7);
      for (const p of daily) {
        if (d < 17) {
          expect(
            seenAll.has(p.id),
            `Prompt "${p.id}" repeated within first 17 days (day ${d})`
          ).toBe(false);
          seenAll.add(p.id);
        }
        if (p.category !== "manual") {
          expect(
            seenNonManual.has(p.id),
            `Non-manual prompt "${p.id}" repeated within first 32 days (day ${d})`
          ).toBe(false);
          seenNonManual.add(p.id);
        }
      }
    }

    // Across 90 consecutive days, no prompt ever repeats on adjacent days
    let prevIds = new Set<string>();
    for (let d = 0; d < 90; d++) {
      const daily = getDailyPrompts("league", fmt(d));
      expect(daily.length).toBe(7);
      const ids = new Set(daily.map((p) => p.id));
      expect(ids.size).toBe(7);
      for (const id of ids) {
        expect(
          prevIds.has(id),
          `Prompt "${id}" repeated back-to-back on day ${d}`
        ).toBe(false);
      }
      prevIds = ids;
    }
  });
});
