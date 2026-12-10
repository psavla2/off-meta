import { distance } from "fastest-levenshtein";

export { distance as levenshteinDistance };

/**
 * Check if two strings differ by a single adjacent character swap (transposition).
 * Only for strings of equal length.
 */
export function isTransposition(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diffCount = 0;
  let firstDiff = -1;

  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      diffCount++;
      if (diffCount === 1) firstDiff = i;
      if (diffCount > 2) return false;
    }
  }

  if (diffCount !== 2) return false;

  // Check it's an adjacent swap
  return (
    firstDiff + 1 < a.length &&
    a[firstDiff] === b[firstDiff + 1] &&
    a[firstDiff + 1] === b[firstDiff]
  );
}
