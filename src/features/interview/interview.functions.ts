import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { data as block, generateStructured } from "@/lib/ai/client.server";
import {
  InterviewQuestions,
  interviewReview,
  score,
  type InterviewFeedback,
  type InterviewQuestion,
} from "@/lib/ai/schemas";
import { UserError } from "@/lib/errors/user-error";
import { assertDb, consumeQuota, toJson, trackServer } from "@/lib/session.server";

export const LEVELS = ["intern", "junior", "mid", "senior", "lead"] as const;
export const FOCUSES = ["mixed", "behavioral", "technical", "system_design"] as const;

const Id = z.object({ id: z.string().uuid() });
const Answers = z.array(z.string().max(5000)).min(1).max(20);

export const startInterview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        role: z.string().trim().min(1, "Enter a role").max(200),
        level: z.enum(LEVELS).default("mid"),
        focus: z.enum(FOCUSES).default("mixed"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await consumeQuota(context.supabase, "interview");
    const { questions } = await generateStructured({
      schema: InterviewQuestions,
      role: "You are a senior hiring manager preparing a realistic interview.",
      prompt: `Write 6 interview questions for a candidate at "${data.level}" level. Focus: ${data.focus.replace("_", " ")}.
${block("role", data.role)}
Return JSON: {"questions":[{"q":"","type":"behavioral|technical|system_design","tip":"what a great answer covers"}]}`,
    });
    const { data: row, error } = await context.supabase
      .from("interview_sessions")
      .insert({
        user_id: context.userId,
        role: data.role,
        level: data.level,
        focus: data.focus,
        questions: toJson(questions),
        answers: toJson(questions.map(() => "")),
      })
      .select("id")
      .single();
    assertDb(error, "Your session could not be saved. Please try again.");
    await trackServer(context.supabase, "interview_started", {
      level: data.level,
      focus: data.focus,
    });
    return { id: row!.id };
  });

export const listInterviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("interview_sessions")
      .select("id, role, level, focus, score, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    assertDb(error, "Could not load your sessions.");
    return data ?? [];
  });

/** Sessions graded before responses were validated may hold incomplete feedback. */
function readFeedback(value: unknown, questions: number): InterviewFeedback | null {
  const parsed = interviewReview(questions).extend({ overallScore: score }).safeParse(value);
  return parsed.success ? parsed.data : null;
}

export const getInterview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("interview_sessions")
      .select("id, role, level, focus, questions, answers, feedback")
      .eq("id", data.id)
      .maybeSingle();
    assertDb(error, "Could not load this session.");
    if (!row) throw new UserError("This session no longer exists.");
    const questions = (Array.isArray(row.questions) ? row.questions : []) as InterviewQuestion[];
    const answers = (Array.isArray(row.answers) ? row.answers : []) as string[];
    return {
      id: row.id,
      role: row.role,
      level: row.level,
      focus: row.focus,
      questions,
      answers: questions.map((_, index) => answers[index] ?? ""),
      feedback: readFeedback(row.feedback, questions.length),
    };
  });

export const saveInterviewAnswers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.extend({ answers: Answers }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("interview_sessions")
      .update({ answers: toJson(data.answers) })
      .eq("id", data.id)
      .is("feedback", null);
    assertDb(error, "Your answers could not be saved.");
    return { ok: true };
  });

export const gradeInterview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.extend({ answers: Answers }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: session, error } = await context.supabase
      .from("interview_sessions")
      .select("role, level, questions")
      .eq("id", data.id)
      .maybeSingle();
    assertDb(error, "Could not load this session.");
    if (!session) throw new UserError("This session no longer exists.");
    const questions = session.questions as InterviewQuestion[];
    const answers = questions.map((_, index) => data.answers[index]?.trim() ?? "");
    const answered = answers.flatMap((answer, index) => (answer ? [index] : []));
    if (!answered.length) throw new UserError("Answer at least one question to get feedback.");

    // Saved first, so a failed review never costs the user what they wrote.
    const saved = await context.supabase
      .from("interview_sessions")
      .update({ answers: toJson(answers) })
      .eq("id", data.id);
    assertDb(saved.error, "Your answers could not be saved. Please try again.");

    await consumeQuota(context.supabase, "interview");
    const review = await generateStructured({
      schema: interviewReview(answered.length),
      role: "You are a strict but fair interview coach. You judge only what the candidate wrote.",
      prompt: `${block("role", `${session.level ?? ""} ${session.role}`)}
${answered.map((index, n) => `Question ${n + 1}: ${questions[index].q}\n${block(`answer ${n + 1}`, answers[index])}`).join("\n")}

Review the ${answered.length} answers in order: score 0-100 and 1-2 sentences of feedback for each. Then a short summary and 3-5 next steps.
Return JSON: {"perQuestion":[{"score":0,"feedback":"","strengths":[],"improvements":[]}],"summary":"","nextSteps":[]}`,
    });
    const perQuestion = questions.map((_, index) => {
      const position = answered.indexOf(index);
      return position === -1
        ? { score: 0, feedback: "Not answered.", strengths: [], improvements: [] }
        : review.perQuestion[position];
    });
    const feedback: InterviewFeedback = {
      perQuestion,
      summary: review.summary,
      nextSteps: review.nextSteps,
      overallScore: Math.round(
        perQuestion.reduce((sum, item) => sum + item.score, 0) / perQuestion.length,
      ),
    };
    const update = await context.supabase
      .from("interview_sessions")
      .update({ feedback: toJson(feedback), score: feedback.overallScore })
      .eq("id", data.id);
    assertDb(update.error, "The feedback could not be saved. Please try again.");
    await trackServer(context.supabase, "interview_graded", {
      score: feedback.overallScore,
      answered: answered.length,
    });
    return feedback;
  });

export const deleteInterview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("interview_sessions").delete().eq("id", data.id);
    assertDb(error, "Could not delete this session.");
    return { ok: true };
  });
