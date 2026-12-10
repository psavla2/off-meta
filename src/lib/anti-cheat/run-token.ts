import { SignJWT, jwtVerify } from "jose";
import { requireSecret } from "../env";

function getRunSecret(): Uint8Array {
  return new TextEncoder().encode(
    requireSecret("RUN_TOKEN_SECRET", "dev-run-secret-change-in-production", 32)
  );
}

export interface RunTokenPayload {
  runId: string;
  playerId: string;
  packId: string;
  mode: "daily" | "unlimited";
  promptIds: string[];
}

/**
 * Create a signed run token containing run metadata.
 * Prompt start times are tracked server-side in Redis, not in the token.
 */
export async function createRunToken(
  payload: RunTokenPayload
): Promise<string> {
  return new SignJWT({
    runId: payload.runId,
    playerId: payload.playerId,
    packId: payload.packId,
    mode: payload.mode,
    promptIds: payload.promptIds,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m") // runs should finish within 10 minutes
    .sign(getRunSecret());
}

/**
 * Verify and decode a run token.
 */
export async function verifyRunToken(
  token: string
): Promise<RunTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getRunSecret());
    return {
      runId: payload.runId as string,
      playerId: payload.playerId as string,
      packId: payload.packId as string,
      mode: payload.mode as "daily" | "unlimited",
      promptIds: payload.promptIds as string[],
    };
  } catch {
    return null;
  }
}
