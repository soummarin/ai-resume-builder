import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirementAlignment } from "@/lib/ai/ats";
import { data as block, generateStructured } from "@/lib/ai/client.server";
import { JobMatchReview, SkillsReview } from "@/lib/ai/schemas";
import { runAts, saveAnalysis } from "./analyses.server";
import { assertDb, consumeQuota, trackServer } from "@/lib/session.server";

const Resume = z.string().trim().min(50, "Add at least 50 characters").max(20_000);
const Posting = z.string().trim().min(30, "Add at least 30 characters").max(15_000);

export const analyzeATS = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ resume: Resume, jobDescription: Posting }).parse(input))
  .handler(({ data, context }) => runAts(context.supabase, context.userId, data, "ats_page"));

export const runJobMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        title: z.string().trim().max(160).default(""),
        profile: Resume,
        jobDescription: Posting,
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await consumeQuota(context.supabase, "job_match");
    const review = await generateStructured({
      schema: JobMatchReview,
      role: "You compare a candidate's profile with the requirements of a job.",
      prompt: `${block("profile", data.profile)}
${block("job description", data.jobDescription)}

List each explicit requirement of the job once, as met, partial or missing, judged only on evidence in the profile. If unsure, use partial or missing.
Return JSON: {"summary":"","metRequirements":[],"partialRequirements":[],"missingRequirements":[],"suggestions":[]}`,
    });
    const result = {
      // Calculated from the lists the user sees, so the number can always be explained.
      alignment: requirementAlignment(
        review.metRequirements.length,
        review.partialRequirements.length,
        review.missingRequirements.length,
      ),
      ...review,
    };
    await saveAnalysis(context.supabase, {
      userId: context.userId,
      kind: "job_match",
      title: data.title || "Job match",
      score: result.alignment,
      result,
    });
    await trackServer(context.supabase, "job_match", { score: result.alignment });
    return result;
  });

export const runSkillsAnalysis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        targetRole: z.string().trim().min(2, "Enter a role").max(160),
        skills: z.string().trim().min(30, "Add at least 30 characters").max(20_000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await consumeQuota(context.supabase, "skills");
    const result = await generateStructured({
      schema: SkillsReview,
      role: "You are a careful career advisor.",
      prompt: `${block("target role", data.targetRole)}
${block("skills and experience", data.skills)}

Identify skills the candidate clearly demonstrates, skills mentioned with little evidence, and the most important gaps for this role (at most 6), each with one concrete next step. Do not name specific courses, providers or prices.
Return JSON: {"summary":"","strongSkills":[],"developingSkills":[],"gaps":[{"skill":"","why":"","nextStep":""}]}`,
    });
    await saveAnalysis(context.supabase, {
      userId: context.userId,
      kind: "skills",
      title: data.targetRole,
      score: null,
      result,
    });
    await trackServer(context.supabase, "skills_analyze", { gaps: result.gaps.length });
    return result;
  });

export const listAnalyses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("analyses")
      .select("id, kind, title, score, result, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    assertDb(error, "Could not load your analyses.");
    return (data ?? []).map((row) => ({ ...row, result: JSON.stringify(row.result) }));
  });

export const deleteAnalysis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("analyses").delete().eq("id", data.id);
    assertDb(error, "Could not delete this analysis.");
    return { ok: true };
  });
