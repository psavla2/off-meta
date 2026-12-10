import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { storage, kv } from "@/lib/storage";
import { getPrompt, isValidPackId } from "@/lib/packs/loader";

export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const packId = searchParams.get("packId");
  const promptId = searchParams.get("promptId")?.trim();

  if (!isValidPackId(packId) || !promptId) {
    return NextResponse.json(
      { error: "Invalid packId or missing promptId" },
      { status: 400 }
    );
  }

  const [{ counts: persistedCounts, totalPlayers: persistedTotal }, bufferedTotal] =
    await Promise.all([
      storage.getAllPersistedPickCounts(packId, promptId),
      kv.get<number>(`pick_buffer_total:${packId}:${promptId}`),
    ]);

  const totalPlayers = persistedTotal + (bufferedTotal || 0);
  const merged = new Map<string, number>(persistedCounts);

  // Merge any buffered counts for answers in this prompt
  const prompt = getPrompt(packId, promptId);
  if (prompt) {
    const bufferedEntries = await Promise.all(
      prompt.answers.map(async (a) => {
        const b = (await kv.get<number>(`pick_buffer:${packId}:${promptId}:${a.canonical}`)) || 0;
        return [a.canonical, b] as const;
      })
    );
    for (const [canonical, b] of bufferedEntries) {
      if (b > 0) {
        merged.set(canonical, (merged.get(canonical) ?? 0) + b);
      }
    }
  }

  const answers = Array.from(merged.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([canonical, count]) => ({
      canonical,
      count,
      pct:
        totalPlayers > 0
          ? Math.round((count / totalPlayers) * 1000) / 10
          : 0,
    }));

  return NextResponse.json({ answers, totalPlayers });
}
