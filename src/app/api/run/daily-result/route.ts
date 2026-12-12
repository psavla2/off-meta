import { NextRequest, NextResponse } from "next/server";
import { storage, kv } from "@/lib/storage";
import { getDeviceId } from "@/lib/auth/device-id";
import { isValidPackId } from "@/lib/packs/loader";
import { getTodayUtcDate } from "@/lib/scoring/share";
import { buildRunResultPayload } from "@/lib/run-result";
import { getClientIp } from "@/lib/env";

/**
 * Read-only endpoint to fetch the current player's completed Daily result
 * from the server (used to silently refresh cached localStorage results with
 * live percentiles, updated answer pools, and any retroactive score fixes).
 * Never creates a player or run.
 */
export async function GET(request: NextRequest) {
  try {
    const packId = request.nextUrl.searchParams.get("packId") || "league";
    if (!isValidPackId(packId)) {
      return NextResponse.json({ error: "Invalid packId" }, { status: 400 });
    }

    const ip = getClientIp(request.headers);
    const { success: allowed } = await kv.rateLimit(ip, "guess");
    if (!allowed) {
      return NextResponse.json({ error: "Rate limited" }, { status: 429 });
    }

    const deviceId = await getDeviceId();
    if (!deviceId) {
      return NextResponse.json({ found: false }, { status: 404 });
    }

    const player = await storage.findPlayerByDeviceId(deviceId);
    if (!player) {
      return NextResponse.json({ found: false }, { status: 404 });
    }

    const today = getTodayUtcDate();
    const existing = await storage.findDailyRun(player.id, packId, today);
    if (!existing || !existing.finishedAt) {
      return NextResponse.json({ found: false }, { status: 404 });
    }

    const completedResult = await buildRunResultPayload({ run: existing });
    return NextResponse.json({
      found: true,
      dailyDate: today,
      completedResult,
    });
  } catch (error) {
    console.error("Error fetching daily result:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
