import { NextResponse, connection } from "next/server";
import { hasExternalServices } from "@/lib/env";

/**
 * Lightweight deployment health check.
 * Verifies Postgres & Redis connectivity when external services are configured,
 * without exposing connection details or internal error messages.
 */
export async function GET() {
  await connection();

  if (!hasExternalServices()) {
    return NextResponse.json({ status: "ok", storage: "mock" });
  }

  try {
    const [{ neon }, { redis }] = await Promise.all([
      import("@neondatabase/serverless"),
      import("@/lib/redis/client"),
    ]);

    const sql = neon(process.env.DATABASE_URL!);
    await Promise.all([sql`SELECT 1`, redis.ping()]);

    return NextResponse.json({ status: "ok", storage: "connected" });
  } catch (error) {
    console.error("Health check failed:", error);
    return NextResponse.json({ status: "degraded" }, { status: 503 });
  }
}
