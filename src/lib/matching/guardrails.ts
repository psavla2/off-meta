/**
 * Static blocklist of near-pairs that must never fuzzy-match each other.
 * If normalized input A is within edit distance 1 of candidate B,
 * but (A, B) is a blocked pair, we reject the fuzzy match.
 */

const NEAR_PAIRS: [string, string][] = [
  ["kayn", "kayle"],
  ["yone", "yorick"],
  ["nami", "nasus"],
  ["sona", "sona"], // placeholder, real pairs below
  ["vex", "vel"], // Vex vs Vel'Koz
  ["zed", "zeri"],
  ["jax", "jayce"],
  ["vi", "viego"],
  ["vi", "viktor"],
  ["vi", "vex"],
  ["sett", "shen"],
  ["brand", "braum"],
  ["ashe", "akshan"],
  ["lux", "lulu"],
  ["nunu", "nami"],
  ["gnar", "garen"],
];

// Build a lookup map: normalized name -> set of blocked matches
const blocklist = new Map<string, Set<string>>();

for (const [a, b] of NEAR_PAIRS) {
  if (!blocklist.has(a)) blocklist.set(a, new Set());
  if (!blocklist.has(b)) blocklist.set(b, new Set());
  blocklist.get(a)!.add(b);
  blocklist.get(b)!.add(a);
}

/**
 * Returns true if the fuzzy match between input and candidate should be blocked.
 */
export function isFuzzyBlocked(
  normalizedInput: string,
  normalizedCandidate: string
): boolean {
  const blocked = blocklist.get(normalizedInput);
  if (!blocked) return false;
  return blocked.has(normalizedCandidate);
}
