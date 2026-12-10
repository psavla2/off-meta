/**
 * Flush pick_buffer counters from Redis to Postgres.
 * Run as a Vercel Cron every 60 seconds.
 *
 * Usage: npx tsx scripts/flush-redis-to-db.ts
 */

import { Redis } from "@upstash/redis";
import { neon } from "@neondatabase/serverless";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

const sql = neon(process.env.DATABASE_URL!);

async function flush() {
  // Scan for all pick_buffer keys
  let cursor: string | number = 0;
  const keys: string[] = [];

  do {
    const result = await redis.scan(cursor as number, {
      match: "pick_buffer:*:*:*",
      count: 100,
    });
    cursor = result[0] as string | number;
    const batch = result[1] as string[];
    keys.push(
      ...batch.filter(
        (k) => !k.startsWith("pick_buffer_total:")
      )
    );
  } while (cursor !== 0 && cursor !== "0");

  if (keys.length === 0) {
    console.log("No buffered picks to flush");
    return;
  }

  console.log(`Flushing ${keys.length} pick counters...`);

  // Track exact flushed totals per prompt so concurrent in-flight picks aren't lost
  const flushedTotals = new Map<string, number>();

  for (const key of keys) {
    // Atomically read and delete
    const count = await redis.getdel<number>(key);
    if (!count || count <= 0) continue;

    // Parse key: pick_buffer:{packId}:{promptId}:{canonical}
    const parts = key.split(":");
    if (parts.length < 4) continue;
    const [, packId, promptId, ...canonicalParts] = parts;
    const canonical = canonicalParts.join(":");

    // Upsert into pick_counts
    await sql`
      INSERT INTO pick_counts (pack_id, prompt_id, canonical, player_count)
      VALUES (${packId}, ${promptId}, ${canonical}, ${count})
      ON CONFLICT (pack_id, prompt_id, canonical)
      DO UPDATE SET player_count = pick_counts.player_count + ${count}
    `;

    // Update prompt totals
    await sql`
      INSERT INTO prompt_totals (pack_id, prompt_id, total_players)
      VALUES (${packId}, ${promptId}, ${count})
      ON CONFLICT (pack_id, prompt_id)
      DO UPDATE SET total_players = prompt_totals.total_players + ${count}
    `;

    const totalKey = `pick_buffer_total:${packId}:${promptId}`;
    flushedTotals.set(totalKey, (flushedTotals.get(totalKey) ?? 0) + count);
  }

  // Subtract only the exact flushed deltas from pick_buffer_total keys
  for (const [totalKey, flushedCount] of flushedTotals) {
    const remaining = await redis.decrby(totalKey, flushedCount);
    if (remaining <= 0) {
      await redis.del(totalKey);
    }
  }

  console.log(`Flushed ${keys.length} pick counters to Postgres`);
}

flush().catch(console.error);
