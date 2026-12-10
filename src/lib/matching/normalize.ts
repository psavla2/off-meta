/**
 * Normalizes a string for matching:
 * 1. Lowercase
 * 2. Strip diacritics/accents
 * 3. Drop leading "the " or "a " (with space, before stripping)
 * 4. Strip non-alphanumeric characters
 */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents
    .replace(/^(the|a)\s+/g, "") // drop leading articles (must have trailing space)
    .replace(/[^a-z0-9]/g, ""); // strip non-alphanumeric
}
