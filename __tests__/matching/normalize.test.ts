import { describe, it, expect } from "vitest";
import { normalize } from "@/lib/matching/normalize";

describe("normalize", () => {
  it("lowercases input", () => {
    expect(normalize("AHRI")).toBe("ahri");
    expect(normalize("Kai'Sa")).toBe("kaisa");
  });

  it("strips diacritics/accents", () => {
    expect(normalize("Renée")).toBe("renee");
    expect(normalize("Séraphine")).toBe("seraphine");
  });

  it("strips non-alphanumeric characters", () => {
    expect(normalize("Cho'Gath")).toBe("chogath");
    expect(normalize("K'Sante")).toBe("ksante");
    expect(normalize("Dr. Mundo")).toBe("drmundo");
    expect(normalize("Nunu & Willump")).toBe("nunuwillump");
    expect(normalize("Rek'Sai")).toBe("reksai");
  });

  it("drops leading articles", () => {
    expect(normalize("The Collector")).toBe("collector");
    expect(normalize("a champion")).toBe("champion");
  });

  it("does not drop 'the' or 'a' in the middle of words", () => {
    expect(normalize("Thresh")).toBe("thresh");
    expect(normalize("Ahri")).toBe("ahri");
  });

  it("handles empty and whitespace input", () => {
    expect(normalize("")).toBe("");
    expect(normalize("   ")).toBe("");
  });

  it("handles Jarvan IV alias", () => {
    expect(normalize("Jarvan IV")).toBe("jarvaniv");
    expect(normalize("J4")).toBe("j4");
  });
});
