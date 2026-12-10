import { describe, it, expect } from "vitest";
import {
  tierFromPercentage,
  answerPercentage,
  lpForTier,
  rankFromLP,
} from "@/lib/scoring/tiers";

describe("tierFromPercentage", () => {
  it("returns challenger when no one else said it (0%)", () => {
    expect(tierFromPercentage(0, 100)).toBe("challenger");
  });

  it("returns challenger when answer count is 0", () => {
    expect(tierFromPercentage(0, 0)).toBe("challenger");
  });

  it("returns master for < 0.5%", () => {
    expect(tierFromPercentage(1, 500)).toBe("master"); // 0.2%
  });

  it("returns diamond for < 2%", () => {
    expect(tierFromPercentage(1, 100)).toBe("diamond"); // 1%
  });

  it("returns diamond at exactly 2%", () => {
    expect(tierFromPercentage(2, 100)).toBe("diamond"); // 2%
  });

  it("returns gold for < 5%", () => {
    expect(tierFromPercentage(3, 100)).toBe("gold"); // 3%
  });

  it("returns silver for < 10%", () => {
    expect(tierFromPercentage(7, 100)).toBe("silver"); // 7%
  });

  it("returns iron for < 20%", () => {
    expect(tierFromPercentage(15, 100)).toBe("iron"); // 15%
  });

  it("returns iron for >= 20%", () => {
    expect(tierFromPercentage(25, 100)).toBe("iron"); // 25%
  });

  it("returns iron for very popular answers (50%)", () => {
    expect(tierFromPercentage(50, 100)).toBe("iron"); // 50%
  });

  it("handles edge case: 1 player out of 1 = 100% = iron", () => {
    expect(tierFromPercentage(1, 1)).toBe("iron");
  });
});

describe("answerPercentage", () => {
  it("calculates percentage with 1 decimal", () => {
    expect(answerPercentage(15, 100)).toBe(15);
    expect(answerPercentage(1, 3)).toBe(33.3);
  });

  it("returns 0 for 0 total players", () => {
    expect(answerPercentage(0, 0)).toBe(0);
  });
});

describe("lpForTier", () => {
  it("returns correct LP values", () => {
    expect(lpForTier("iron")).toBe(5);
    expect(lpForTier("silver")).toBe(15);
    expect(lpForTier("gold")).toBe(25);
    expect(lpForTier("diamond")).toBe(50);
    expect(lpForTier("master")).toBe(75);
    expect(lpForTier("challenger")).toBe(100);
  });
});

describe("rankFromLP", () => {
  it("returns correct ranks for LP thresholds", () => {
    expect(rankFromLP(0)).toBe("Iron");
    expect(rankFromLP(50)).toBe("Iron");
    expect(rankFromLP(100)).toBe("Silver");
    expect(rankFromLP(200)).toBe("Gold");
    expect(rankFromLP(350)).toBe("Diamond");
    expect(rankFromLP(500)).toBe("Master");
    expect(rankFromLP(600)).toBe("Challenger");
    expect(rankFromLP(700)).toBe("Challenger");
  });
});
