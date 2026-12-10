import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { randomUUID } from "crypto";
import { requireSecret } from "../env";

const COOKIE_NAME = "off-meta-device";

function getCookieSecret(): Uint8Array {
  return new TextEncoder().encode(
    requireSecret("COOKIE_SECRET", "dev-secret-change-in-production", 32)
  );
}

/**
 * Get or create a device ID from a signed HttpOnly cookie.
 * Returns the device ID string.
 */
export async function getOrCreateDeviceId(): Promise<string> {
  const secret = getCookieSecret();
  const cookieStore = await cookies();
  const existing = cookieStore.get(COOKIE_NAME);

  if (existing) {
    try {
      const { payload } = await jwtVerify(existing.value, secret);
      if (typeof payload.deviceId === "string") {
        return payload.deviceId;
      }
    } catch {
      // Invalid cookie, create new one
    }
  }

  // Create new device ID
  const deviceId = randomUUID();
  const token = await new SignJWT({ deviceId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("365d")
    .sign(secret);

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 365 * 24 * 60 * 60, // 1 year
    path: "/",
  });

  return deviceId;
}

/**
 * Get device ID from cookie, returning null if not set.
 */
export async function getDeviceId(): Promise<string | null> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(COOKIE_NAME);
  if (!existing) return null;

  try {
    const { payload } = await jwtVerify(existing.value, getCookieSecret());
    return typeof payload.deviceId === "string" ? payload.deviceId : null;
  } catch {
    return null;
  }
}
