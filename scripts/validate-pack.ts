/**
 * Validates a pack's prompts.json for structural correctness.
 *
 * Usage: npx tsx scripts/validate-pack.ts packs/league
 */

import { readFileSync } from "fs";
import { join } from "path";

interface Answer {
  canonical: string;
  aliases: string[];
  fame: number;
}

interface Prompt {
  id: string;
  text: string;
  hint?: string;
  answers: Answer[];
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function validate(packDir: string): void {
  const promptsPath = join(packDir, "prompts.json");
  const prompts: Prompt[] = JSON.parse(readFileSync(promptsPath, "utf-8"));

  const errors: string[] = [];
  const warnings: string[] = [];
  const promptIds = new Set<string>();

  for (const prompt of prompts) {
    // Check unique prompt ID
    if (promptIds.has(prompt.id)) {
      errors.push(`Duplicate prompt ID: "${prompt.id}"`);
    }
    promptIds.add(prompt.id);

    // Check prompt has text
    if (!prompt.text || prompt.text.trim() === "") {
      errors.push(`Prompt "${prompt.id}" has empty text`);
    }

    // Check minimum answers
    if (prompt.answers.length < 5) {
      errors.push(
        `Prompt "${prompt.id}" has only ${prompt.answers.length} answers (minimum 5)`
      );
    }

    // Check each answer
    const normalizedNames = new Map<string, string>();

    for (const answer of prompt.answers) {
      // Check fame value
      if (![1, 2, 3, 4, 5, 6].includes(answer.fame)) {
        errors.push(
          `Prompt "${prompt.id}", answer "${answer.canonical}": invalid fame value ${answer.fame} (must be 1-6)`
        );
      }

      // Check canonical name uniqueness (normalized)
      const normCanonical = normalize(answer.canonical);
      if (normalizedNames.has(normCanonical)) {
        errors.push(
          `Prompt "${prompt.id}": duplicate canonical name "${answer.canonical}" (conflicts with "${normalizedNames.get(normCanonical)}")`
        );
      }
      normalizedNames.set(normCanonical, answer.canonical);

      // Check aliases don't duplicate other answers' canonical names or aliases
      for (const alias of answer.aliases) {
        const normAlias = normalize(alias);
        // Allow alias to match its own canonical (e.g. "khazix" alias on "Kha'Zix")
        if (normAlias === normCanonical) continue;
        if (normalizedNames.has(normAlias)) {
          errors.push(
            `Prompt "${prompt.id}": alias "${alias}" on "${answer.canonical}" conflicts with "${normalizedNames.get(normAlias)}"`
          );
        }
        normalizedNames.set(normAlias, `${answer.canonical} (alias: ${alias})`);
      }
    }
  }

  // Print results
  console.log(`\nValidating: ${packDir}`);
  console.log(`Prompts: ${prompts.length}`);
  console.log(
    `Total answers: ${prompts.reduce((sum, p) => sum + p.answers.length, 0)}`
  );

  if (warnings.length > 0) {
    console.log(`\n⚠ ${warnings.length} warning(s):`);
    warnings.forEach((w) => console.log(`  - ${w}`));
  }

  if (errors.length > 0) {
    console.log(`\n✗ ${errors.length} error(s):`);
    errors.forEach((e) => console.log(`  - ${e}`));
    process.exit(1);
  } else {
    console.log("\n✓ All checks passed");
  }
}

const packDir = process.argv[2];
if (!packDir) {
  console.error("Usage: npx tsx scripts/validate-pack.ts <pack-directory>");
  process.exit(1);
}

validate(packDir);
