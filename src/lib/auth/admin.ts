import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { getClientIp, requireSecret } from "../env";
import { kv } from "../storage";

function safeCompare(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

/**
 * Verify admin password from Authorization header (Basic auth).
 * - Fails closed in production if ADMIN_PASSWORD is not configured.
 * - Uses constant-time comparison and preserves colons in passwords.
 * - Rate-limits failed attempts per client IP.
 * Returns null if authorized, or an error response if not.
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  let adminPassword: string;
  try {
    adminPassword = requireSecret("ADMIN_PASSWORD", "dev-admin-password", 8);
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "Admin authentication is not configured" },
      { status: 503 }
    );
  }

  const headerStore = await headers();
  const auth = headerStore.get("authorization");

  if (!auth || !auth.startsWith("Basic ")) {
    return NextResponse.json(
      { error: "Unauthorized" },
      {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="Off-Meta Admin"' },
      }
    );
  }

  const ip = getClientIp(headerStore);
  const decoded = Buffer.from(auth.slice(6), "base64").toString("utf8");
  const colonIdx = decoded.indexOf(":");
  const password = colonIdx >= 0 ? decoded.slice(colonIdx + 1) : "";

  if (!safeCompare(password, adminPassword)) {
    const { success } = await kv.rateLimit(ip, "admin_auth");
    if (!success) {
      return NextResponse.json(
        { error: "Too many failed login attempts. Try again later." },
        { status: 429 }
      );
    }
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return null; // authorized
}
