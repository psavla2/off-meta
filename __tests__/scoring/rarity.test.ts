import { describe, it, expect } from "vitest";
import { getAnswerTier } from "@/lib/scoring/rarity";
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

  describe("fame fallback (< 15 players)", () => {
    it("uses fame when no pick data", () => {
      expect(getAnswerTier(normalAnswer, null)).toBe("iron"); // fame 1
      expect(getAnswerTier(obscureAnswer, null)).toBe("master"); // fame 5
    });

    it("uses fame when fewer than 15 total players", () => {
      expect(
        getAnswerTier(normalAnswer, {
          answerPlayerCount: 5,
          totalPlayers: 10,
        })
      ).toBe("iron"); // fame 1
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

  describe("live scoring (>= 15 players)", () => {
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
      // Even though fame is 1 (iron), live data says this is rare
      expect(
        getAnswerTier(normalAnswer, {
          answerPlayerCount: 1,
          totalPlayers: 100,
        })
      ).toBe("diamond");
    });
  });
});
