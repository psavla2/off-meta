import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { storage } from "@/lib/storage";
import { getPrompt, isValidPackId, loadEntities } from "@/lib/packs/loader";
import { matchGuess } from "@/lib/matching/matcher";
import type { Answer } from "@/lib/packs/types";

function parseLimit(raw: string | null, fallback = 200): number {
  const n = Number.parseInt(raw || String(fallback), 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(500, n);
}

async function classifyReports(
  packId: string,
  reports: { promptId: string; guess: string; count: number; lastReported: string }[]
) {
  const entities = loadEntities(packId);
  const answersByPrompt = new Map<string, Answer[] | null>();

  const unresolved: typeof reports = [];
  const resolved: typeof reports = [];

  for (const r of reports) {
    let answers = answersByPrompt.get(r.promptId);
    if (answers === undefined) {
      const prompt = getPrompt(packId, r.promptId);
      if (!prompt) {
        answers = null;
      } else {
        const extraAliases = await storage.getAliasesForPrompt(packId, r.promptId);
        answers =
          extraAliases.size > 0
            ? prompt.answers.map((a) => {
                const added = extraAliases.get(a.canonical);
                return added && added.length > 0
                  ? { ...a, aliases: [...a.aliases, ...added] }
                  : a;
              })
            : prompt.answers;
      }
      answersByPrompt.set(r.promptId, answers);
    }

    if (answers) {
      const match = matchGuess(r.guess, answers, entities);
      if (match.type === "exact") {
        resolved.push(r);
        continue;
      }
    }
    unresolved.push(r);
  }

  return { unresolved, resolved };
}

export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const packId = searchParams.get("packId") || "league";
  if (!isValidPackId(packId)) {
    return NextResponse.json({ error: "Invalid packId" }, { status: 400 });
  }
  const limit = parseLimit(searchParams.get("limit"), 200);
  const includeResolved = searchParams.get("includeResolved") === "true";

  const allReports = await storage.getGroupedReports(limit);
  const { unresolved, resolved } = await classifyReports(packId, allReports);

  return NextResponse.json({
    reports: includeResolved ? allReports : unresolved,
    resolvedCount: resolved.length,
  });
}

export async function DELETE(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Option A: purge all reports that are already accepted by the live pack
  if (body.purgeResolved === true) {
    const packId = typeof body.packId === "string" ? body.packId : "league";
    if (!isValidPackId(packId)) {
      return NextResponse.json({ error: "Invalid packId" }, { status: 400 });
    }
    const allReports = await storage.getGroupedReports(500);
    const { resolved } = await classifyReports(packId, allReports);
    let deletedRows = 0;
    for (const r of resolved) {
      deletedRows += await storage.deleteAnswerReport(r.promptId, r.guess);
    }
    return NextResponse.json({
      purgedGroups: resolved.length,
      deletedRows,
    });
  }

  // Option B: dismiss a specific (promptId, guess) report
  const promptId = typeof body.promptId === "string" ? body.promptId.trim() : "";
  const guess = typeof body.guess === "string" ? body.guess : "";
  if (!promptId || !guess) {
    return NextResponse.json(
      { error: "promptId and guess are required" },
      { status: 400 }
    );
  }

  const deletedRows = await storage.deleteAnswerReport(promptId, guess);
  return NextResponse.json({ ok: true, deletedRows });
}
