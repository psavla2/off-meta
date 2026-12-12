import { getPrompt } from "./loader";
import type { Answer } from "./types";
import { normalize } from "../matching/normalize";
import { storage } from "../storage";

/**
 * Return a prompt's full effective answer list by merging:
 * 1. Static curated pack answers
 * 2. Dynamic admin-added aliases (`alias_additions`)
 * 3. Dynamic admin-added full answers (`prompt_answer_additions`)
 */
export async function getEffectivePromptAnswers(
  packId: string,
  promptId: string
): Promise<Answer[] | null> {
  const prompt = getPrompt(packId, promptId);
  if (!prompt) return null;

  const [extraAliases, addedAnswers] = await Promise.all([
    storage.getAliasesForPrompt(packId, promptId),
    storage.getAddedAnswersForPrompt(packId, promptId),
  ]);

  const seenNorm = new Set<string>();
  const merged: Answer[] = prompt.answers.map((a) => {
    seenNorm.add(normalize(a.canonical));
    const added = extraAliases.get(a.canonical);
    return added && added.length > 0
      ? { ...a, aliases: Array.from(new Set([...a.aliases, ...added])) }
      : a;
  });

  for (const added of addedAnswers) {
    const norm = normalize(added.canonical);
    const aliasFromMap = extraAliases.get(added.canonical) ?? [];
    const combinedAliases = Array.from(
      new Set([...added.aliases, ...aliasFromMap])
    );

    if (seenNorm.has(norm)) {
      // Already in static pack — just merge any extra aliases
      const existing = merged.find((a) => normalize(a.canonical) === norm);
      if (existing && combinedAliases.length > 0) {
        existing.aliases = Array.from(
          new Set([...existing.aliases, ...combinedAliases])
        );
      }
      continue;
    }

    seenNorm.add(norm);
    merged.push({
      canonical: added.canonical,
      aliases: combinedAliases,
      fame: Math.max(1, Math.min(5, Math.round(added.fame))) as 1 | 2 | 3 | 4 | 5,
    });
  }

  return merged;
}
