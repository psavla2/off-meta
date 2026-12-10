import { describe, it, expect } from "vitest";
import { matchGuess } from "@/lib/matching/matcher";
import type { Answer, Entity } from "@/lib/packs/types";

// Test answers for an Ionia prompt
const ioniaAnswers: Answer[] = [
  { canonical: "Ahri", aliases: [], fame: 1 },
  { canonical: "Akali", aliases: [], fame: 1 },
  { canonical: "Yasuo", aliases: ["yas"], fame: 1 },
  { canonical: "Zed", aliases: [], fame: 1 },
  { canonical: "Master Yi", aliases: ["yi"], fame: 1 },
  { canonical: "Lee Sin", aliases: ["lee"], fame: 1 },
  { canonical: "Irelia", aliases: [], fame: 2 },
  { canonical: "Kayn", aliases: [], fame: 2 },
  { canonical: "Yone", aliases: [], fame: 2 },
  { canonical: "Aurelion Sol", aliases: ["asol"], fame: 4 },
  { canonical: "Mordekaiser", aliases: ["morde"], fame: 2 },
];

// All entities in the pack
const allEntities: Entity[] = [
  { name: "Ahri", category: "champion" },
  { name: "Akali", category: "champion" },
  { name: "Yasuo", category: "champion" },
  { name: "Zed", category: "champion" },
  { name: "Master Yi", category: "champion" },
  { name: "Lee Sin", category: "champion" },
  { name: "Irelia", category: "champion" },
  { name: "Kayn", category: "champion" },
  { name: "Kayle", category: "champion" },
  { name: "Yone", category: "champion" },
  { name: "Yorick", category: "champion" },
  { name: "Vi", category: "champion" },
  { name: "Jax", category: "champion" },
  { name: "Darius", category: "champion" },
  { name: "Garen", category: "champion" },
  { name: "Yuumi", category: "champion" },
  { name: "Ivern", category: "champion" },
];

describe("matchGuess", () => {
  describe("exact matching", () => {
    it("matches canonical names exactly", () => {
      const result = matchGuess("Ahri", ioniaAnswers, allEntities);
      expect(result.type).toBe("exact");
      if (result.type === "exact") {
        expect(result.answer.canonical).toBe("Ahri");
      }
    });

    it("matches case-insensitively", () => {
      const result = matchGuess("AHRI", ioniaAnswers, allEntities);
      expect(result.type).toBe("exact");
    });

    it("matches aliases", () => {
      const result = matchGuess("yas", ioniaAnswers, allEntities);
      expect(result.type).toBe("exact");
      if (result.type === "exact") {
        expect(result.answer.canonical).toBe("Yasuo");
      }
    });

    it("matches multi-word names", () => {
      const result = matchGuess("Master Yi", ioniaAnswers, allEntities);
      expect(result.type).toBe("exact");
    });

    it("matches alias 'yi' for Master Yi", () => {
      const result = matchGuess("yi", ioniaAnswers, allEntities);
      expect(result.type).toBe("exact");
      if (result.type === "exact") {
        expect(result.answer.canonical).toBe("Master Yi");
      }
    });

    it("matches alias 'lee' for Lee Sin", () => {
      const result = matchGuess("lee", ioniaAnswers, allEntities);
      expect(result.type).toBe("exact");
      if (result.type === "exact") {
        expect(result.answer.canonical).toBe("Lee Sin");
      }
    });
  });

  describe("fuzzy matching / autocorrect", () => {
    it("autocorrects Levenshtein distance 1 and transpositions for 4+ char inputs", () => {
      // "Irelai" -> "Irelia" (transposition)
      const result = matchGuess("Irelai", ioniaAnswers, allEntities);
      expect(result.type).toBe("fuzzy");
      if (result.type === "fuzzy") {
        expect(result.answer.canonical).toBe("Irelia");
      }

      // 4-char transposition: "Ahir" -> "Ahri"
      const ahriResult = matchGuess("Ahir", ioniaAnswers, allEntities);
      expect(ahriResult.type).toBe("fuzzy");
      if (ahriResult.type === "fuzzy") {
        expect(ahriResult.answer.canonical).toBe("Ahri");
      }
    });

    it("autocorrects 'Yauso' to 'Yasuo' (transposition)", () => {
      const result = matchGuess("Yauso", ioniaAnswers, allEntities);
      expect(result.type).toBe("fuzzy");
      if (result.type === "fuzzy") {
        expect(result.answer.canonical).toBe("Yasuo");
      }
    });

    it("autocorrects multi-character typos on medium and long names", () => {
      // 3-char transposition: "Zde" -> "Zed"
      const zed = matchGuess("Zde", ioniaAnswers, allEntities);
      expect(zed.type).toBe("fuzzy");
      if (zed.type === "fuzzy") {
        expect(zed.answer.canonical).toBe("Zed");
      }

      // 2 typos on 6-char name: "Ireala" -> "Irelia"
      const irelia = matchGuess("Ireala", ioniaAnswers, allEntities);
      expect(irelia.type).toBe("fuzzy");
      if (irelia.type === "fuzzy") {
        expect(irelia.answer.canonical).toBe("Irelia");
      }

      // 2 typos on 11-char name
      const morde = matchGuess("Mordekaser", ioniaAnswers, allEntities);
      expect(morde.type).toBe("fuzzy");
      if (morde.type === "fuzzy") {
        expect(morde.answer.canonical).toBe("Mordekaiser");
      }

      // 3 typos on 12-char multi-word name
      const asol = matchGuess("Aureleon Solll", ioniaAnswers, allEntities);
      expect(asol.type).toBe("fuzzy");
      if (asol.type === "fuzzy") {
        expect(asol.answer.canonical).toBe("Aurelion Sol");
      }
    });

    it("does NOT fuzzy match very short names (<= 3 chars)", () => {
      // "Ved" is distance 1 from "Zed" but Zed is 3 chars
      const result = matchGuess("Ved", ioniaAnswers, allEntities);
      expect(result.type).not.toBe("fuzzy");
    });

    it("does NOT fuzzy match 'Vi' to anything", () => {
      const shortAnswers: Answer[] = [
        { canonical: "Vi", aliases: [], fame: 2 },
      ];
      const result = matchGuess("Vii", shortAnswers, allEntities);
      expect(result.type).not.toBe("fuzzy");
      expect(result.type).not.toBe("exact");
    });
  });

  describe("guardrails", () => {
    it("does NOT fuzzy match Kayn to Kayle", () => {
      // If someone types "Kayln" (close to both Kayn and Kayle),
      // the guardrail should prevent cross-matching
      const answers: Answer[] = [
        { canonical: "Kayn", aliases: [], fame: 2 },
      ];
      const result = matchGuess("Kayle", answers, allEntities);
      // Kayle is not an answer for this prompt, should be wrongEntity
      expect(result.type).toBe("wrongEntity");
    });

    it("does NOT fuzzy match Yone to Yorick", () => {
      const answers: Answer[] = [
        { canonical: "Yone", aliases: [], fame: 2 },
      ];
      const result = matchGuess("Yorick", answers, allEntities);
      expect(result.type).toBe("wrongEntity");
    });
  });

  describe("wrong entity", () => {
    it("identifies a valid champion that doesn't fit the prompt", () => {
      const result = matchGuess("Darius", ioniaAnswers, allEntities);
      expect(result.type).toBe("wrongEntity");
      if (result.type === "wrongEntity") {
        expect(result.entityName).toBe("Darius");
      }
    });

    it("identifies fuzzy-matched wrong entities", () => {
      const result = matchGuess("Dariis", ioniaAnswers, allEntities);
      // "dariis" is distance 1 from "darius" which is a valid entity
      expect(result.type).toBe("wrongEntity");
      if (result.type === "wrongEntity") {
        expect(result.entityName).toBe("Darius");
      }
    });
  });

  describe("no match", () => {
    it("returns noMatch for completely unknown input", () => {
      const result = matchGuess("asdfghjkl", ioniaAnswers, allEntities);
      expect(result.type).toBe("noMatch");
    });

    it("returns noMatch for empty input", () => {
      const result = matchGuess("", ioniaAnswers, allEntities);
      expect(result.type).toBe("noMatch");
    });
  });

  describe("accent handling", () => {
    it("matches despite accents in input", () => {
      const answers: Answer[] = [
        { canonical: "Renata Glasc", aliases: ["renata"], fame: 4 },
      ];
      const result = matchGuess("Renatá", answers, allEntities);
      expect(result.type).toBe("exact");
    });
  });

  describe("apostrophe champions", () => {
    it("matches Cho'Gath without apostrophe", () => {
      const answers: Answer[] = [
        {
          canonical: "Cho'Gath",
          aliases: ["chogath", "cho"],
          fame: 2,
        },
      ];
      const result = matchGuess("chogath", answers, allEntities);
      expect(result.type).toBe("exact");
    });

    it("matches Cho'Gath with apostrophe", () => {
      const answers: Answer[] = [
        {
          canonical: "Cho'Gath",
          aliases: ["chogath", "cho"],
          fame: 2,
        },
      ];
      const result = matchGuess("Cho'Gath", answers, allEntities);
      expect(result.type).toBe("exact");
    });

    it("matches short alias 'cho'", () => {
      const answers: Answer[] = [
        {
          canonical: "Cho'Gath",
          aliases: ["chogath", "cho"],
          fame: 2,
        },
      ];
      const result = matchGuess("cho", answers, allEntities);
      expect(result.type).toBe("exact");
    });
  });
});
