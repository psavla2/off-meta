import { describe, it, expect, afterEach } from "vitest";
import { isValidPackId, loadPack, loadPrompts, loadEntities } from "@/lib/packs/loader";
import { requireSecret } from "@/lib/env";
import {
  initRunState,
  startPrompt,
  isPromptCompleted,
  markPromptCompleted,
  validateGuessTiming,
  cleanupRun,
} from "@/lib/anti-cheat/timing";
import { storage } from "@/lib/storage";

describe("packId path traversal protection", () => {
  it("allows only known pack IDs", () => {
    expect(isValidPackId("league")).toBe(true);
    expect(isValidPackId("../league")).toBe(false);
    expect(isValidPackId("../../etc/passwd")).toBe(false);
    expect(isValidPackId("league/../../secret")).toBe(false);
    expect(isValidPackId("")).toBe(false);
    expect(isValidPackId(null)).toBe(false);
  });

  it("throws when loaders receive traversal or unknown packIds", () => {
    expect(() => loadPack("../league")).toThrow(/Invalid packId/);
    expect(() => loadPrompts("../../etc")).toThrow(/Invalid packId/);
    expect(() => loadEntities("unknown-pack")).toThrow(/Invalid packId/);
  });
});

describe("requireSecret fail-closed production guard", () => {
  const origEnv = process.env.NODE_ENV;
  const origTestSecret = process.env.TEST_AUDIT_SECRET;

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = origEnv;
    if (origTestSecret === undefined) delete process.env.TEST_AUDIT_SECRET;
    else process.env.TEST_AUDIT_SECRET = origTestSecret;
  });

  it("falls back in development/test", () => {
    delete process.env.TEST_AUDIT_SECRET;
    expect(requireSecret("TEST_AUDIT_SECRET", "dev-fallback", 32)).toBe("dev-fallback");
  });

  it("throws in production when secret is missing or too short", () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.TEST_AUDIT_SECRET;
    expect(() => requireSecret("TEST_AUDIT_SECRET", "dev-fallback", 32)).toThrow(
      /Missing required environment variable/
    );

    process.env.TEST_AUDIT_SECRET = "too-short";
    expect(() => requireSecret("TEST_AUDIT_SECRET", "dev-fallback", 32)).toThrow(
      /at least 32 characters/
    );

    process.env.TEST_AUDIT_SECRET = "a".repeat(32);
    expect(requireSecret("TEST_AUDIT_SECRET", "dev-fallback", 32)).toBe("a".repeat(32));
  });
});

describe("replay and race-condition guards", () => {
  it("locks a prompt after first completion to block guess/timeout replays", async () => {
    const token = `test-token-${crypto.randomUUID()}`;
    await initRunState(token, "run-1");
    const started = await startPrompt(token, 0);
    expect(started).not.toBeNull();
    expect(await isPromptCompleted(token, 0)).toBe(false);
    expect(await validateGuessTiming(token, 0)).toBe(true);

    // First completion succeeds
    expect(await markPromptCompleted(token, 0)).toBe(true);
    expect(await isPromptCompleted(token, 0)).toBe(true);

    // Replay attempts fail
    expect(await markPromptCompleted(token, 0)).toBe(false);
    expect(await validateGuessTiming(token, 0)).toBe(false);

    await cleanupRun(token);
  });

  it("makes finishRun atomic and saveRunPrompt idempotent on duplicate promptIndex", async () => {
    const player = await storage.findOrCreatePlayer(`sec-dev-${crypto.randomUUID()}`);
    const runId = crypto.randomUUID();
    await storage.createRun({
      id: runId,
      playerId: player.id,
      packId: "league",
      mode: "unlimited",
      dailyDate: null,
      startedAt: new Date(),
      finishedAt: null,
      totalLp: null,
      finalRank: null,
      runToken: `tok-${runId}`,
      promptOrder: ["ionia-champions"],
    });

    await storage.saveRunPrompt({
      runId,
      promptId: "ionia-champions",
      promptIndex: 0,
      answerGiven: "Ahri",
      tier: "iron",
      lpEarned: 5,
      answerPct: 50,
    });
    // Duplicate insert for same promptIndex is ignored
    await storage.saveRunPrompt({
      runId,
      promptId: "ionia-champions",
      promptIndex: 0,
      answerGiven: "Ivern",
      tier: "challenger",
      lpEarned: 100,
      answerPct: 1,
    });

    const saved = await storage.getRunPrompts(runId);
    expect(saved).toHaveLength(1);
    expect(saved[0].answerGiven).toBe("Ahri");

    // Atomic finish succeeds once, rejects second concurrent finish
    expect(await storage.finishRun(runId, 5, "Iron")).toBe(true);
    expect(await storage.finishRun(runId, 5, "Iron")).toBe(false);
  });
});
