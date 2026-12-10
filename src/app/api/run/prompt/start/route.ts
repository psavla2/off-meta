import { NextRequest, NextResponse } from "next/server";
import { verifyRunToken } from "@/lib/anti-cheat/run-token";
import { startPrompt } from "@/lib/anti-cheat/timing";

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

    const timing = await startPrompt(runToken, promptIndex);
    if (!timing) {
      return NextResponse.json(
        { error: "Invalid prompt progression" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      promptId: tokenData.promptIds[promptIndex],
      startedAt: new Date(timing.startedAt).toISOString(),
      expiresAt: new Date(timing.expiresAt).toISOString(),
    });
  } catch (error) {
    console.error("Error starting prompt:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
