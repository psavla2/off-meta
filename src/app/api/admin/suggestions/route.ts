import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { storage } from "@/lib/storage";

function parseLimit(raw: string | null, fallback = 100): number {
  const n = Number.parseInt(raw || String(fallback), 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(200, n);
}

export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const limit = parseLimit(searchParams.get("limit"), 100);

  const suggestions = await storage.getQuestionSuggestions(limit);

  return NextResponse.json({ suggestions });
}
