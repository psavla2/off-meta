import { describe, it, expect } from "vitest";
import { getAnswerTier, computePromptTiers } from "@/lib/scoring/rarity";
import type { Answer } from "@/lib/packs/types";

describe("getAnswerTier", () => {
  const normalAnswer: Answer = {
    canonical: "Ahri",
    aliases: [],
    fame: 1,
  };

  const obscureAnswer: Answer = {
    canonical: "Kalista",
    aliases: [],
    fame: 5,
  };

  describe("fame fallback (< 50 players)", () => {
    it("uses fame when no pick data", () => {
      expect(getAnswerTier(normalAnswer, null)).toBe("iron"); // fame 1
      expect(getAnswerTier(obscureAnswer, null)).toBe("master"); // fame 5
    });

    it("uses fame when fewer than 50 total players", () => {
      expect(
        getAnswerTier(obscureAnswer, {
          answerPlayerCount: 5,
          totalPlayers: 30,
        })
      ).toBe("master"); // fame 5 preserved under threshold
    });

    it("maps fame values to correct tiers", () => {
      const makeFame = (fame: 1 | 2 | 3 | 4 | 5 | 6): Answer => ({
        canonical: "Test",
        aliases: [],
        fame,
      });
      expect(getAnswerTier(makeFame(1), null)).toBe("iron");
      expect(getAnswerTier(makeFame(2), null)).toBe("silver");
      expect(getAnswerTier(makeFame(3), null)).toBe("gold");
      expect(getAnswerTier(makeFame(4), null)).toBe("diamond");
      expect(getAnswerTier(makeFame(5), null)).toBe("master");
      expect(getAnswerTier(makeFame(6), null)).toBe("challenger");
    });
  });

  describe("live scoring (>= 50 players)", () => {
    it("returns challenger for unique answers", () => {
      expect(
        getAnswerTier(normalAnswer, {
          answerPlayerCount: 0,
          totalPlayers: 100,
        })
      ).toBe("challenger");
    });

    it("returns iron for very popular answers", () => {
      expect(
        getAnswerTier(normalAnswer, {
          answerPlayerCount: 50,
          totalPlayers: 100,
        })
      ).toBe("iron");
    });

    it("returns gold for 3% answers", () => {
      expect(
        getAnswerTier(normalAnswer, {
          answerPlayerCount: 3,
          totalPlayers: 100,
        })
      ).toBe("gold");
    });

    it("overrides fame with live data when enough players", () => {
      expect(
        getAnswerTier(normalAnswer, {
          answerPlayerCount: 1,
          totalPlayers: 100,
        })
      ).toBe("diamond");
    });
  });
});

describe("computePromptTiers", () => {
  const dragons: Answer[] = [
    { canonical: "Infernal", aliases: [], fame: 1 },
    { canonical: "Ocean", aliases: [], fame: 2 },
    { canonical: "Mountain", aliases: [], fame: 3 },
    { canonical: "Cloud", aliases: [], fame: 4 },
    { canonical: "Hextech", aliases: [], fame: 5 },
    { canonical: "Chemtech", aliases: [], fame: 6 },
  ];

  it("uses curated fame tiers below 50 players", () => {
    const counts = new Map([
      ["Infernal", 10],
      ["Chemtech", 5],
    ]);
    const tiers = computePromptTiers(dragons, counts, 25);
    expect(tiers.get("Chemtech")).toBe("challenger");
    expect(tiers.get("Hextech")).toBe("master");
    expect(tiers.get("Infernal")).toBe("iron");
  });

  it("ranks a 6-answer pool fairly by live picks at >= 50 players (never all Iron)", () => {
    // Even if every dragon has > 8% of picks, rarest still gets Challenger!
    const counts = new Map([
      ["Infernal", 30],
      ["Ocean", 20],
      ["Mountain", 15],
      ["Cloud", 12],
      ["Hextech", 13],
      ["Chemtech", 10],
    ]);
    const tiers = computePromptTiers(dragons, counts, 100);
    expect(tiers.get("Chemtech")).toBe("challenger");
    expect(tiers.get("Cloud")).toBe("master");
    expect(tiers.get("Hextech")).toBe("diamond");
    expect(tiers.get("Mountain")).toBe("gold");
    expect(tiers.get("Ocean")).toBe("silver");
    expect(tiers.get("Infernal")).toBe("iron");
  });

  it("guarantees exactly 1 Challenger and all 6 tiers populated on larger pools", () => {
    const pool: Answer[] = Array.from({ length: 12 }, (_, i) => ({
      canonical: `ADC_${i + 1}`,
      aliases: [],
      fame: (Math.min(6, Math.floor(i / 2) + 1) as 1 | 2 | 3 | 4 | 5 | 6),
    }));
    const counts = new Map<string, number>();
    pool.forEach((a, i) => counts.set(a.canonical, (12 - i) * 5));

    const tiers = computePromptTiers(pool, counts, 200);
    const values = Array.from(tiers.values());
    expect(values.filter((t) => t === "challenger")).toHaveLength(1);
    expect(tiers.get("ADC_12")).toBe("challenger");
    expect(tiers.get("ADC_1")).toBe("iron");
    for (const required of ["iron", "silver", "gold", "diamond", "master", "challenger"]) {
      expect(values).toContain(required);
    }
  });
});
