import { describe, it, expect } from "vitest";
import { isFuzzyBlocked } from "@/lib/matching/guardrails";

describe("isFuzzyBlocked", () => {
  it("blocks Kayn -> Kayle", () => {
    expect(isFuzzyBlocked("kayn", "kayle")).toBe(true);
  });

  it("blocks Kayle -> Kayn", () => {
    expect(isFuzzyBlocked("kayle", "kayn")).toBe(true);
  });

  it("blocks Yone -> Yorick", () => {
    expect(isFuzzyBlocked("yone", "yorick")).toBe(true);
  });

  it("blocks Yorick -> Yone", () => {
    expect(isFuzzyBlocked("yorick", "yone")).toBe(true);
  });

  it("blocks Vi -> Viego", () => {
    expect(isFuzzyBlocked("vi", "viego")).toBe(true);
  });

  it("blocks Brand -> Braum", () => {
    expect(isFuzzyBlocked("brand", "braum")).toBe(true);
  });

  it("does not block unrelated pairs", () => {
    expect(isFuzzyBlocked("ahri", "yasuo")).toBe(false);
    expect(isFuzzyBlocked("jinx", "jhin")).toBe(false);
  });

  it("does not block unknown names", () => {
    expect(isFuzzyBlocked("asdfgh", "qwerty")).toBe(false);
  });
});
