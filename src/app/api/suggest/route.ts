import { NextRequest, NextResponse } from "next/server";
import { storage, kv } from "@/lib/storage";
import { getClientIp } from "@/lib/env";

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request.headers);
    const { success } = await kv.rateLimit(ip, "suggest");
    if (!success) {
      return NextResponse.json(
        { error: "Too many submissions. Please wait a bit before sending another." },
        { status: 429 }
      );
    }

    const { promptText, exampleAnswers } = await request.json();

    if (typeof promptText !== "string" || promptText.trim().length < 5) {
      return NextResponse.json(
        { error: "Please enter a question idea (at least 5 characters)" },
        { status: 400 }
      );
    }

    const cleanedPrompt = promptText.trim().slice(0, 240);
    const cleanedExamples =
      typeof exampleAnswers === "string" && exampleAnswers.trim().length > 0
        ? exampleAnswers.trim().slice(0, 500)
        : null;

    await storage.saveQuestionSuggestion({
      promptText: cleanedPrompt,
      exampleAnswers: cleanedExamples,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error saving question suggestion:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
