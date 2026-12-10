import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { hasExternalServices } from "@/lib/env";

function verifyBearer(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice(7);
  const a = createHash("sha256").update(token).digest();
  const b = createHash("sha256").update(expectedSecret).digest();
  return timingSafeEqual(a, b);
}

/**
 * Vercel Cron endpoint to flush buffered Redis pick counters into Neon Postgres.
 * Authenticated via `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 503 }
    );
  }

  if (!verifyBearer(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasExternalServices()) {
    return NextResponse.json({ ok: true, flushed: 0, mode: "mock" });
  }

  try {
    const { redis } = await import("@/lib/redis/client");
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(process.env.DATABASE_URL!);

    let cursor: string | number = 0;
    const keys: string[] = [];

    do {
      const result = await redis.scan(cursor as number, {
        match: "pick_buffer:*:*:*",
        count: 100,
      });
      cursor = result[0] as string | number;
      const batch = result[1] as string[];
      keys.push(...batch.filter((k) => !k.startsWith("pick_buffer_total:")));
    } while (cursor !== 0 && cursor !== "0");

    if (keys.length === 0) {
      return NextResponse.json({ ok: true, flushed: 0 });
    }

    const flushedTotals = new Map<string, number>();
    let flushedKeys = 0;

    for (const key of keys) {
      const count = await redis.getdel<number>(key);
      if (!count || count <= 0) continue;

      const parts = key.split(":");
      if (parts.length < 4) continue;
      const [, packId, promptId, ...canonicalParts] = parts;
      const canonical = canonicalParts.join(":");

      await sql`
        INSERT INTO pick_counts (pack_id, prompt_id, canonical, player_count)
        VALUES (${packId}, ${promptId}, ${canonical}, ${count})
        ON CONFLICT (pack_id, prompt_id, canonical)
        DO UPDATE SET player_count = pick_counts.player_count + ${count}
      `;

      await sql`
        INSERT INTO prompt_totals (pack_id, prompt_id, total_players)
        VALUES (${packId}, ${promptId}, ${count})
        ON CONFLICT (pack_id, prompt_id)
        DO UPDATE SET total_players = prompt_totals.total_players + ${count}
      `;

      const totalKey = `pick_buffer_total:${packId}:${promptId}`;
      flushedTotals.set(totalKey, (flushedTotals.get(totalKey) ?? 0) + count);
      flushedKeys++;
    }

    for (const [totalKey, flushedCount] of flushedTotals) {
      const remaining = await redis.decrby(totalKey, flushedCount);
      if (remaining <= 0) {
        await redis.del(totalKey);
      }
    }

    return NextResponse.json({ ok: true, flushed: flushedKeys });
  } catch (error) {
    console.error("Cron flush-picks error:", error);
    return NextResponse.json({ error: "Flush failed" }, { status: 500 });
  }
}
