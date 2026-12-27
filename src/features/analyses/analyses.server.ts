import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { checkStructure, matchKeywords, overallScore } from "@/lib/ai/ats";
import { data as block, generateStructured } from "@/lib/ai/client.server";
import { AtsReview } from "@/lib/ai/schemas";
import { assertDb, consumeQuota, toJson, trackServer } from "@/lib/session.server";

type Db = SupabaseClient<Database>;

/** Saves a finished, validated analysis. There is no code path that saves a failed one. */
export async function saveAnalysis(
  db: Db,
  row: { userId: string; kind: string; title: string; score: number | null; result: unknown },
) {
  const { error } = await db.from("analyses").insert({
    user_id: row.userId,
    kind: row.kind,
    title: row.title.slice(0, 160),
    score: row.score,
    result: toJson(row.result),
  });
  assertDb(error, "The analysis finished but could not be saved. Please try again.");
}

/** Used by both the ATS page and onboarding, so the first score follows the same rules. */
export async function runAts(
  db: Db,
  userId: string,
  input: { resume: string; jobDescription: string },
  origin: "ats_page" | "onboarding",
) {
  await consumeQuota(db, "ats");
  const keywords = matchKeywords(input.resume, input.jobDescription);
  const structureChecks = checkStructure(input.resume);
  const structure = Math.round(
    (structureChecks.filter((check) => check.passed).length / structureChecks.length) * 100,
  );
  const review = await generateStructured({
    schema: AtsReview,
    role: "You review how well a resume fits a job description. You are precise and fair, and you quote evidence.",
    prompt: `${block("resume", input.resume)}
${block("job description", input.jobDescription)}

Keywords already checked by software. Found: ${JSON.stringify(keywords.matched)}. Not found: ${JSON.stringify(keywords.missing)}.

Rate only how relevant the candidate's actual experience is to the duties and seniority in the job description, 0-100. Do not judge fonts or layout: you only see plain text. Suggest adding a missing keyword only "if you have this experience".
Return JSON: {"experienceRelevance":0,"strengths":[],"weaknesses":[],"recommendations":[],"verdict":"1-2 sentences"}`,
  });
  const breakdown = {
    keywordMatch: keywords.coverage,
    experienceRelevance: review.experienceRelevance,
    structure,
  };
  const result = {
    overallScore: overallScore(breakdown),
    breakdown,
    matchedKeywords: keywords.matched,
    missingKeywords: keywords.missing,
    structureChecks,
    strengths: review.strengths,
    weaknesses: review.weaknesses,
    recommendations: review.recommendations,
    verdict: review.verdict,
  };
  const firstLine = input.jobDescription.split("\n").find((line) => line.trim());
  await saveAnalysis(db, {
    userId,
    kind: "ats",
    title: firstLine?.trim() || "ATS check",
    score: result.overallScore,
    result,
  });
  await trackServer(db, "ats_analyze", { score: result.overallScore, source: origin });
  return result;
}
