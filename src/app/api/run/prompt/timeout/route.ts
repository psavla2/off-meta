import { NextRequest, NextResponse } from "next/server";
import { verifyRunToken } from "@/lib/anti-cheat/run-token";
import {
  isPromptCompleted,
  markPromptCompleted,
} from "@/lib/anti-cheat/timing";
import { storage } from "@/lib/storage";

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

    const body = await request.json();
    const { promptIndex } = body;

    if (typeof promptIndex !== "number" || promptIndex < 0 || promptIndex > 6) {
      return NextResponse.json({ error: "Invalid prompt index" }, { status: 400 });
    }

    if (await isPromptCompleted(runToken, promptIndex)) {
      return NextResponse.json(
        { error: "Prompt already completed" },
        { status: 409 }
      );
    }

    const locked = await markPromptCompleted(runToken, promptIndex);
    if (!locked) {
      return NextResponse.json(
        { error: "Prompt already completed" },
        { status: 409 }
      );
    }

    // Await persistence so question 7 timeout never races /api/run/finish
    await storage.saveRunPrompt({
      runId: tokenData.runId,
      promptId: tokenData.promptIds[promptIndex],
      promptIndex,
      answerGiven: null,
      tier: null,
      lpEarned: 0,
      answerPct: null,
    });

    return NextResponse.json({ timedOut: true });
  } catch (error) {
    console.error("Error handling timeout:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
