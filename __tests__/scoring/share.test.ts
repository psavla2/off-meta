import { describe, it, expect } from "vitest";
import {
  generateShareText,
  getDayNumber,
  getTodayUtcDate,
  getMsUntilNextDailyUtc,
  getTodayDayNumber,
} from "@/lib/scoring/share";
import { buildShareText } from "@/lib/share";

describe("generateShareText", () => {
  it("generates correct daily share text", () => {
    const results = [
      { tier: "iron" as const },
      { tier: "silver" as const },
      { tier: "gold" as const },
      { tier: "gold" as const },
      { tier: "diamond" as const },
      { tier: "diamond" as const },
      { tier: "challenger" as const },
    ];
    const text = generateShareText("daily", 42, results, 355, "Diamond");
    expect(text).toBe(
      "Off-Meta Daily #42\n🟫⬜🟨🟨💎💎👑\nLP: 355/700 — Diamond\noffmeta-lol.vercel.app"
    );
  });

  it("generates correct unlimited share text", () => {
    const results = [
      { tier: "iron" as const },
      { tier: null }, // timeout
      { tier: "master" as const },
      { tier: "challenger" as const },
      { tier: "gold" as const },
      { tier: "silver" as const },
      { tier: "diamond" as const },
    ];
    const text = generateShareText(
      "unlimited",
      null,
      results,
      270,
      "Gold"
    );
    expect(text).toContain("Off-Meta Unlimited");
    expect(text).toContain("⬛"); // timeout
    expect(text).toContain("👑"); // challenger
    expect(text).toContain("LP: 270/700");
  });

  it("does not spoil any answers", () => {
    const results = [
      { tier: "iron" as const },
      { tier: "silver" as const },
      { tier: "gold" as const },
      { tier: "diamond" as const },
      { tier: "master" as const },
      { tier: "challenger" as const },
      { tier: null },
    ];
    const text = generateShareText("daily", 1, results, 270, "Gold");
    // Should not contain any champion names — only game name, mode, rank, and URL
    const allowedWords = ["Off", "Meta", "Daily", "Unlimited", "Diamond",
      "Master", "Challenger", "Gold", "Silver", "Iron", "offmeta"];
    const properNouns = text.match(/[A-Z][a-z]{2,}/g) || [];
    const unexpected = properNouns.filter(w => !allowedWords.includes(w));
    expect(unexpected).toEqual([]);
  });
});

describe("getDayNumber", () => {
  it("returns 1 on launch day", () => {
    expect(getDayNumber("2026-12-10")).toBe(1);
  });

  it("returns correct day number", () => {
    expect(getDayNumber("2026-12-11")).toBe(2);
    expect(getDayNumber("2026-12-17")).toBe(8);
    expect(getDayNumber("2027-01-09")).toBe(31);
  });

  it("computes UTC date, day number, and countdown consistently", () => {
    const sample = new Date("2026-12-10T23:30:00.000Z");
    expect(getTodayUtcDate(sample)).toBe("2026-12-10");
    expect(getTodayDayNumber("2026-12-10", sample)).toBe(1);
    expect(getMsUntilNextDailyUtc(sample)).toBe(30 * 60 * 1000);
  });
});

describe("buildShareText (Wordle-style)", () => {
  it("formats daily results as Wordle-style emoji squares", () => {
    const text = buildShareText({
      mode: "daily",
      daily: 1,
      results: ["Master", "Silver", "Gold", "Diamond", "Iron", "Challenger", null],
      lp: 270,
      finalRank: "Gold",
    });
    expect(text).toBe("Off-Meta #1\n🟪⬜🟨🟦🟫🟧⬛\n270/700 LP · Gold\nhttps://offmeta-lol.vercel.app");
  });

  it("formats unlimited results without a daily number", () => {
    const text = buildShareText({
      mode: "unlimited",
      daily: 1,
      results: ["Iron", null, null, null, null, null, null],
      lp: 5,
      finalRank: "Iron",
    });
    expect(text).toBe("Off-Meta Unlimited\n🟫⬛⬛⬛⬛⬛⬛\n5/700 LP · Iron\nhttps://offmeta-lol.vercel.app");
  });
});
