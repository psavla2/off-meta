import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { storage } from "@/lib/storage";
import { isValidPackId } from "@/lib/packs/loader";

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { packId, promptId, canonical, alias } = await request.json();

  if (!isValidPackId(packId) || !promptId || !canonical || !alias) {
    return NextResponse.json({ error: "Invalid or missing fields" }, { status: 400 });
  }

  await storage.addAlias({
    packId,
    promptId: String(promptId).trim().slice(0, 80),
    canonical: String(canonical).trim().slice(0, 120),
    alias: String(alias).trim().slice(0, 120),
  });

  return NextResponse.json({ ok: true });
}
