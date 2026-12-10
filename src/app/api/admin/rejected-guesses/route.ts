import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { storage } from "@/lib/storage";

function parseLimit(raw: string | null, fallback = 50): number {
  const n = Number.parseInt(raw || String(fallback), 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(200, n);
}

export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const promptId = searchParams.get("promptId")?.trim();
  const limit = parseLimit(searchParams.get("limit"), 50);

  if (!promptId) {
    return NextResponse.json({ error: "Missing promptId" }, { status: 400 });
  }

  const guesses = await storage.getRejectedGuesses(promptId, limit);

  return NextResponse.json({ guesses });
}
