import { NextRequest, NextResponse } from "next/server";
import { verifyRunToken } from "@/lib/anti-cheat/run-token";
import { cleanupRun } from "@/lib/anti-cheat/timing";
import { storage } from "@/lib/storage";
import { rankFromLP } from "@/lib/scoring/tiers";
import { buildRunResultPayload } from "@/lib/run-result";

function sanitizeRejectedGuesses(raw: unknown): Record<number, string[]> {
  const out: Record<number, string[]> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (let i = 0; i < 7; i++) {
    const list = (raw as Record<string, unknown>)[String(i)];
    if (!Array.isArray(list)) continue;
    out[i] = list
      .filter((v): v is string => typeof v === "string")
      .map((s) => s.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 20);
  }
  return out;
}

function sanitizeRawInputs(raw: unknown): Record<number, string> {
  const out: Record<number, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (let i = 0; i < 7; i++) {
    const val = (raw as Record<string, unknown>)[String(i)];
    if (typeof val === "string" && val.trim().length > 0) {
      out[i] = val.trim().slice(0, 120);
    }
  }
  return out;
}

export async function POST(request: NextRequest) {
  try {
    const runToken = request.headers.get("x-run-token");
    if (!runToken) {
      return NextResponse.json({ error: "Missing run token" }, { status: 401 });
    }

    const tokenData = await verifyRunToken(runToken);
    if (!tokenData) {
      return NextResponse.json({ error: "Invalid run token" }, { status: 401 });
    }

    const run = await storage.findRun(tokenData.runId);
    if (!run) {
      return NextResponse.json({ error: "Run not found" }, { status: 404 });
    }

    if (run.finishedAt) {
      return NextResponse.json(
        { error: "Run already finished" },
        { status: 409 }
      );
    }

    // Parse & bound optional client-provided rejected guesses and raw inputs
    let rejectedGuessesMap: Record<number, string[]> = {};
    let rawInputsMap: Record<number, string> = {};
    try {
      const body = await request.json();
      rejectedGuessesMap = sanitizeRejectedGuesses(body?.rejectedGuesses);
      rawInputsMap = sanitizeRawInputs(body?.rawInputs);
    } catch {
      // No body is fine — old clients send no body
    }

    const promptResults = await storage.getRunPrompts(tokenData.runId);
    const totalLp = promptResults.reduce((sum, rp) => sum + rp.lpEarned, 0);
    const finalRank = rankFromLP(totalLp);

    // Atomic finish guard prevents concurrent duplicate finish / double streak updates
    const didFinish = await storage.finishRun(tokenData.runId, totalLp, finalRank);
    if (!didFinish) {
      return NextResponse.json(
        { error: "Run already finished" },
        { status: 409 }
      );
    }

    if (tokenData.mode === "daily" && run.dailyDate) {
      await storage.upsertStreak(
        run.playerId,
        tokenData.packId,
        run.dailyDate
      );
    }

    const payload = await buildRunResultPayload({
      run: { ...run, totalLp, finalRank, finishedAt: new Date() },
      rejectedGuessesMap,
      rawInputsMap,
    });

    await cleanupRun(runToken);

    return NextResponse.json(payload);
  } catch (error) {
    console.error("Error finishing run:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
