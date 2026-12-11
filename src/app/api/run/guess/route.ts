import { NextRequest, NextResponse } from "next/server";
import { verifyRunToken } from "@/lib/anti-cheat/run-token";
import {
  isPromptCompleted,
  markPromptCompleted,
  validateGuessTiming,
} from "@/lib/anti-cheat/timing";
import { getDeviceId } from "@/lib/auth/device-id";
import { matchGuess } from "@/lib/matching/matcher";
import { computePromptTiers } from "@/lib/scoring/rarity";
import {
  lpForTier,
  answerPercentage,
  MIN_PLAYERS_FOR_LIVE,
} from "@/lib/scoring/tiers";
import { getPrompt, loadEntities } from "@/lib/packs/loader";
import { FAME_TO_TIER } from "@/lib/packs/types";
import { normalize } from "@/lib/matching/normalize";
import { storage, kv } from "@/lib/storage";

export async function POST(request: NextRequest) {
  try {
    const runToken = request.headers.get("x-run-token");
    if (!runToken) {
      return NextResponse.json({ error: "Missing run token" }, { status: 401 });
    }

    const tokenData = await verifyRunToken(runToken);
    if (!tokenData) {
      return NextResponse.json({ error: "Invalid run token" }, { status: 401 });
    }

    // Use device cookie if present, otherwise fall back to signed JWT playerId
    const deviceId = (await getDeviceId()) ?? tokenData.playerId;

    const { success } = await kv.rateLimit(deviceId);
    if (!success) {
      return NextResponse.json({ error: "Rate limited" }, { status: 429 });
    }

    const body = await request.json();
    const { promptIndex, guess } = body;

    if (
      typeof promptIndex !== "number" ||
      promptIndex < 0 ||
      promptIndex > 6 ||
      typeof guess !== "string" ||
      guess.trim().length === 0
    ) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    if (await isPromptCompleted(runToken, promptIndex)) {
      return NextResponse.json(
        { error: "Prompt already completed" },
        { status: 409 }
      );
    }

    const timingValid = await validateGuessTiming(runToken, promptIndex);
    if (!timingValid) {
      return NextResponse.json({ correct: false, timeout: true });
    }

    const promptId = tokenData.promptIds[promptIndex];
    const prompt = getPrompt(tokenData.packId, promptId);
    if (!prompt) {
      return NextResponse.json({ error: "Prompt not found" }, { status: 500 });
    }

    const entities = loadEntities(tokenData.packId);

    // Merge any admin-added runtime aliases for this prompt
    const extraAliases = await storage.getAliasesForPrompt(
      tokenData.packId,
      promptId
    );
    const answersWithDynamicAliases =
      extraAliases.size > 0
        ? prompt.answers.map((a) => {
            const added = extraAliases.get(a.canonical);
            return added && added.length > 0
              ? { ...a, aliases: [...a.aliases, ...added] }
              : a;
          })
        : prompt.answers;

    const result = matchGuess(guess, answersWithDynamicAliases, entities);

    // Log guess asynchronously
    storage
      .logGuess({
        runId: tokenData.runId,
        promptId,
        rawInput: guess,
        normalized: normalize(guess),
        matchResult: result.type,
        matchedTo:
          result.type === "exact" ||
          result.type === "fuzzy"
            ? result.answer.canonical
            : result.type === "wrongEntity"
              ? result.entityName
              : null,
      })
      .catch(console.error);

    switch (result.type) {
      case "exact": {
        // Lock prompt before incrementing pick counters to prevent replay / rarity poisoning
        const locked = await markPromptCompleted(runToken, promptIndex);
        if (!locked) {
          return NextResponse.json(
            { error: "Prompt already completed" },
            { status: 409 }
          );
        }

        const pickKey = `pick_buffer:${tokenData.packId}:${promptId}:${result.answer.canonical}`;
        const totalKey = `pick_buffer_total:${tokenData.packId}:${promptId}`;

        const [bufferedAnswerCount, bufferedTotalCount, persisted] =
          await Promise.all([
            kv.incr(pickKey),
            kv.incr(totalKey),
            storage.getPersistedPickCount(
              tokenData.packId,
              promptId,
              result.answer.canonical
            ),
          ]);

        const answerCount = persisted.answerCount + (bufferedAnswerCount || 1);
        const totalCount = persisted.totalPlayers + (bufferedTotalCount || 1);

        let tier = FAME_TO_TIER[result.answer.fame] ?? "iron";
        if (totalCount >= MIN_PLAYERS_FOR_LIVE) {
          const [persistedAll, bufferedList] = await Promise.all([
            storage.getAllPersistedPickCounts(tokenData.packId, promptId),
            kv.mget<number>(
              prompt.answers.map(
                (a) => `pick_buffer:${tokenData.packId}:${promptId}:${a.canonical}`
              )
            ),
          ]);
          const combinedCounts = new Map<string, number>();
          for (let i = 0; i < prompt.answers.length; i++) {
            const canonical = prompt.answers[i].canonical;
            const c =
              (persistedAll.counts.get(canonical) ?? 0) +
              Number(bufferedList[i] ?? 0);
            combinedCounts.set(canonical, c);
          }
          const tierMap = computePromptTiers(
            prompt.answers,
            combinedCounts,
            totalCount
          );
          tier = tierMap.get(result.answer.canonical) ?? tier;
        }
        const lp = lpForTier(tier);
        const pct = answerPercentage(answerCount, totalCount);

        // Await persistence so question 7 never races /api/run/finish
        await storage.saveRunPrompt({
          runId: tokenData.runId,
          promptId,
          promptIndex,
          answerGiven: result.answer.canonical,
          tier,
          lpEarned: lp,
          answerPct: pct,
        });

        return NextResponse.json({
          correct: true,
          canonical: result.answer.canonical,
          rawInput: guess,
          tier,
          lp,
          answerPct: pct,
        });
      }

      case "fuzzy": {
        return NextResponse.json({
          correct: false,
          didYouMean: result.answer.canonical,
        });
      }

      case "wrongEntity": {
        return NextResponse.json({
          correct: false,
          wrongEntity: result.entityName,
        });
      }

      case "noMatch":
      default: {
        return NextResponse.json({ correct: false });
      }
    }
  } catch (error) {
    console.error("Error processing guess:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
