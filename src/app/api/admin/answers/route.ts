import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { storage } from "@/lib/storage";
import { getPrompt, isValidPackId } from "@/lib/packs/loader";

export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const packId = searchParams.get("packId") || "league";
  if (!isValidPackId(packId)) {
    return NextResponse.json({ error: "Invalid packId" }, { status: 400 });
  }

  const answers = await storage.listAddedAnswers(packId);
  return NextResponse.json({ answers });
}

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    const body = await request.json();
    const packId = typeof body?.packId === "string" ? body.packId.trim() : "league";
    const promptId = typeof body?.promptId === "string" ? body.promptId.trim() : "";
    const canonical = typeof body?.canonical === "string" ? body.canonical.trim() : "";
    const rawFame = Number(body?.fame ?? 5);
    const rawAliases = Array.isArray(body?.aliases) ? body.aliases : [];

    if (!isValidPackId(packId)) {
      return NextResponse.json({ error: "Invalid packId" }, { status: 400 });
    }
    if (!promptId || !getPrompt(packId, promptId)) {
      return NextResponse.json({ error: "Prompt not found" }, { status: 404 });
    }
    if (!canonical || canonical.length > 100) {
      return NextResponse.json(
        { error: "Canonical answer name is required (max 100 chars)" },
        { status: 400 }
      );
    }
    if (!Number.isFinite(rawFame) || rawFame < 1 || rawFame > 5) {
      return NextResponse.json(
        { error: "Tier fame must be between 1 (Iron) and 5 (Master)" },
        { status: 400 }
      );
    }

    const aliases = rawAliases
      .filter((a: unknown): a is string => typeof a === "string")
      .map((a: string) => a.trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 10);

    const record = await storage.addPromptAnswer({
      packId,
      promptId,
      canonical,
      fame: Math.round(rawFame),
      aliases,
    });

    return NextResponse.json({ ok: true, answer: record });
  } catch (error) {
    console.error("Error adding prompt answer:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    const body = await request.json();
    const id = Number(body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Valid id is required" }, { status: 400 });
    }

    const deleted = await storage.deletePromptAnswer(id);
    if (!deleted) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting prompt answer:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
