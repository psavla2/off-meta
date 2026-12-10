import { NextRequest, NextResponse } from "next/server";
import { storage, kv } from "@/lib/storage";
import { getOrCreateDeviceId } from "@/lib/auth/device-id";
import { createRunToken } from "@/lib/anti-cheat/run-token";
import { initRunState } from "@/lib/anti-cheat/timing";
import { getDailyPrompts, getRandomPrompts } from "@/lib/packs/daily";
import { isValidPackId } from "@/lib/packs/loader";
import { getTodayUtcDate } from "@/lib/scoring/share";
import { buildRunResultPayload } from "@/lib/run-result";
import { getClientIp } from "@/lib/env";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { packId, mode } = body;

    if (!isValidPackId(packId) || !["daily", "unlimited"].includes(mode)) {
      return NextResponse.json(
        { error: "Invalid packId or mode" },
        { status: 400 }
      );
    }

    const ip = getClientIp(request.headers);
    const { success: allowed } = await kv.rateLimit(ip, "run_start");
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many runs started. Please wait a bit." },
        { status: 429 }
      );
    }

    const deviceId = await getOrCreateDeviceId();
    const player = await storage.findOrCreatePlayer(deviceId);

    const today = getTodayUtcDate();
    if (mode === "daily") {
      const existing = await storage.findDailyRun(player.id, packId, today);
      if (existing) {
        if (existing.finishedAt) {
          const completedResult = await buildRunResultPayload({ run: existing });
          return NextResponse.json(
            { error: "daily_already_played", dailyDate: today, completedResult },
            { status: 409 }
          );
        }

        // Unfinished daily run (e.g. React Strict Mode double-mount or accidental refresh before finishing)
        const existingPrompts = await storage.getRunPrompts(existing.id);
        if (existingPrompts.length >= 7) {
          // All 7 prompts were already answered — finalize and return results
          const totalLp = existingPrompts.reduce((s, rp) => s + rp.lpEarned, 0);
          const { rankFromLP } = await import("@/lib/scoring/tiers");
          const finalRank = rankFromLP(totalLp);
          await storage.finishRun(existing.id, totalLp, finalRank);
          const completedResult = await buildRunResultPayload({
            run: { ...existing, totalLp, finalRank, finishedAt: new Date() },
          });
          return NextResponse.json(
            { error: "daily_already_played", dailyDate: today, completedResult },
            { status: 409 }
          );
        }

        // Resume the in-progress daily run seamlessly
        const { getPrompt } = await import("@/lib/packs/loader");
        const resumedPrompts = existing.promptOrder.map((pid, i) => {
          const p = getPrompt(packId, pid);
          return {
            index: i,
            id: pid,
            text: p?.text || "",
            hint: p?.hint || null,
          };
        });
        await initRunState(
          existing.runToken,
          existing.id,
          existingPrompts.length - 1
        );
        return NextResponse.json({
          runToken: existing.runToken,
          prompts: resumedPrompts,
          resumeIndex: existingPrompts.length,
          existingResults: existingPrompts.map((rp) => ({
            tier: rp.tier,
            lp: rp.lpEarned,
          })),
        });
      }
    }

    const selectedPrompts =
      mode === "daily"
        ? getDailyPrompts(packId, today)
        : getRandomPrompts(packId);

    const promptIds = selectedPrompts.map((p) => p.id);
    const runId = crypto.randomUUID();
    const runToken = await createRunToken({
      runId,
      playerId: player.id,
      packId,
      mode,
      promptIds,
    });

    await storage.createRun({
      id: runId,
      playerId: player.id,
      packId,
      mode,
      dailyDate: mode === "daily" ? today : null,
      startedAt: new Date(),
      finishedAt: null,
      totalLp: null,
      finalRank: null,
      runToken,
      promptOrder: promptIds,
    });

    await initRunState(runToken, runId);

    const prompts = selectedPrompts.map((p, i) => ({
      index: i,
      id: p.id,
      text: p.text,
      hint: p.hint || null,
    }));

    return NextResponse.json({ runToken, prompts });
  } catch (error) {
    console.error("Error starting run:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
