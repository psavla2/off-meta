import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { storage } from "@/lib/storage";
import { getTodayUtcDate } from "@/lib/scoring/share";

function parseDays(raw: string | null, fallback = 14): number {
  const n = Number.parseInt(raw || String(fallback), 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(90, n);
}

export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const days = parseDays(searchParams.get("days"), 14);

  const stats = await storage.getAdminPlayStats(days);

  return NextResponse.json({
    todayUtc: getTodayUtcDate(),
    ...stats,
  });
}
