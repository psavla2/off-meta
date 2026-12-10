import { NextRequest, NextResponse } from "next/server";
import { storage, kv } from "@/lib/storage";
import { getClientIp } from "@/lib/env";

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request.headers);
    const { success } = await kv.rateLimit(ip, "report");
    if (!success) {
      return NextResponse.json(
        { error: "Too many reports. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const { dailyId, promptId, guess, timestamp } = await request.json();

    if (
      typeof dailyId !== "number" ||
      !Number.isFinite(dailyId) ||
      typeof promptId !== "string" ||
      promptId.trim().length === 0 ||
      typeof guess !== "string" ||
      guess.trim().length === 0
    ) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    await storage.saveAnswerReport({
      dailyId: Math.trunc(dailyId),
      promptId: promptId.trim().slice(0, 80),
      guess: guess.trim().slice(0, 120),
      timestamp: typeof timestamp === "string" ? timestamp : undefined,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error saving report:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
