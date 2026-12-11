import { storage, kv, type RunRecord } from "./storage";
import { getPrompt } from "./packs/loader";
import { rankFromLP, answerPercentage } from "./scoring/tiers";
import { computePromptTiers } from "./scoring/rarity";
import { generateShareText, getDayNumber } from "./scoring/share";
import type { AnswerTier } from "./packs/types";

export async function buildRunResultPayload(params: {
  run: RunRecord;
  rejectedGuessesMap?: Record<number, string[]>;
  rawInputsMap?: Record<number, string>;
}) {
  const { run, rejectedGuessesMap = {}, rawInputsMap = {} } = params;
  const promptResults = await storage.getRunPrompts(run.id);
  const totalLp =
    run.totalLp ?? promptResults.reduce((sum, rp) => sum + rp.lpEarned, 0);
  const finalRank = run.finalRank ?? rankFromLP(totalLp);

  const detailedResults = await Promise.all(
    run.promptOrder.map(async (promptId, i) => {
      const prompt = getPrompt(run.packId, promptId);
      const rp = promptResults.find((r) => r.promptIndex === i);

      const topAnswers: { canonical: string; pct: number }[] = [];
      const deepCuts: { canonical: string; tier: string }[] = [];
      const answerPool: { canonical: string; tier: string }[] = [];

      let promptTotalAnswers = 0;
      if (prompt) {
        const [{ counts: persistedCounts, totalPlayers: persistedTotal }, bufferedTotal] =
          await Promise.all([
            storage.getAllPersistedPickCounts(run.packId, promptId),
            kv.get<number>(`pick_buffer_total:${run.packId}:${promptId}`),
          ]);

        const total = Math.max(1, persistedTotal + (bufferedTotal || 0));
        promptTotalAnswers = persistedTotal + (bufferedTotal || 0);

        const bufferedCounts = await kv.mget<number>(
          prompt.answers.map(
            (answer) => `pick_buffer:${run.packId}:${promptId}:${answer.canonical}`
          )
        );

        const combinedCounts = new Map<string, number>();
        for (let idx = 0; idx < prompt.answers.length; idx++) {
          const answer = prompt.answers[idx];
          const count =
            (persistedCounts.get(answer.canonical) ?? 0) +
            Number(bufferedCounts[idx] ?? 0);
          combinedCounts.set(answer.canonical, count);
        }

        const tierMap = computePromptTiers(
          prompt.answers,
          combinedCounts,
          promptTotalAnswers
        );

        for (let idx = 0; idx < prompt.answers.length; idx++) {
          const answer = prompt.answers[idx];
          const resolvedTier = tierMap.get(answer.canonical) ?? "iron";
          answerPool.push({ canonical: answer.canonical, tier: resolvedTier });

          const count = combinedCounts.get(answer.canonical) ?? 0;
          const pct = answerPercentage(count, total);

          if (count > 0) {
            topAnswers.push({ canonical: answer.canonical, pct });
          }

          if (
            (resolvedTier === "diamond" ||
              resolvedTier === "master" ||
              resolvedTier === "challenger") &&
            rp?.answerGiven !== answer.canonical
          ) {
            deepCuts.push({
              canonical: answer.canonical,
              tier:
                resolvedTier === "challenger"
                  ? "Challenger"
                  : resolvedTier === "master"
                    ? "Master"
                    : "Diamond",
            });
          }
        }

        topAnswers.sort((a, b) => b.pct - a.pct);
      }

      return {
        promptId,
        promptText: prompt?.text || "",
        playerAnswer: rp?.answerGiven || null,
        playerRawInput: rawInputsMap[i] ?? null,
        tier: (rp?.tier as AnswerTier | null) || null,
        lp: rp?.lpEarned || 0,
        topAnswers: topAnswers.slice(0, 5),
        deepCuts: deepCuts.slice(0, 3),
        totalAnswers: promptTotalAnswers,
        answerPool,
        rejectedGuesses: rejectedGuessesMap[i] ?? [],
      };
    })
  );

  const dayNumber =
    run.mode === "daily" && run.dailyDate ? getDayNumber(run.dailyDate) : null;

  const shareResults = detailedResults.map((r) => ({ tier: r.tier }));
  const shareText = generateShareText(
    run.mode as "daily" | "unlimited",
    dayNumber,
    shareResults,
    totalLp,
    finalRank
  );

  let percentile: number | null = null;
  let totalPlayers: number | null = null;
  let lpDistribution: number[] | null = null;
  if (run.mode === "daily" && run.dailyDate) {
    const [pData, dist] = await Promise.all([
      storage.getPercentile(run.packId, run.dailyDate, totalLp),
      storage.getLpDistribution(run.packId, run.dailyDate),
    ]);
    percentile = pData.percentile;
    totalPlayers = pData.totalPlayers;
    lpDistribution = dist;
  }

  return {
    totalLp,
    finalRank,
    percentile,
    totalPlayers,
    lpDistribution,
    promptResults: detailedResults,
    shareText,
  };
}
