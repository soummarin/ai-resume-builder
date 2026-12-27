import { z } from "zod";

/** Limits apply to model output and to the user's later edits alike. */
const line = (max = 300) => z.string().trim().max(max);
const optionalLine = (max = 300) =>
  line(max)
    .nullish()
    .transform((value) => value ?? "");
const list = (max = 40, length = 600) =>
  z
    .array(line(length))
    .max(max)
    .nullish()
    .transform((items) => (items ?? []).filter(Boolean));

/** Accepts 0-100 only. Missing, null, empty or textual values are errors, never a zero. */
export const score = z
  .union([
    z.number(),
    z
      .string()
      .regex(/^\d{1,3}(\.\d+)?$/)
      .transform(Number),
  ])
  .pipe(z.number().min(0).max(100))
  .transform(Math.round);

export const ResumeContent = z.object({
  summary: line(3000),
  experience: z
    .array(
      z.object({
        role: optionalLine(),
        company: optionalLine(),
        period: optionalLine(100),
        bullets: list(30, 1000),
      }),
    )
    .max(40),
  education: z
    .array(z.object({ degree: optionalLine(), school: optionalLine(), period: optionalLine(100) }))
    .max(20),
  skills: z.object({ technical: list(80, 120), soft: list(40, 120) }),
  projects: z
    .array(z.object({ name: optionalLine(), description: optionalLine(3000), tech: list(40, 120) }))
    .max(30),
});
export type ResumeContent = z.output<typeof ResumeContent>;

export const CoverLetterDraft = z.object({
  greeting: line().min(1),
  opening: line(3000).min(1),
  body: z.array(line(4000)).min(1).max(8),
  closing: line(3000).min(1),
  highlights: list(10),
});
export type CoverLetterDraft = z.output<typeof CoverLetterDraft>;

export const CoverLetterContent = z.object({
  text: z.string().trim().min(1, "The letter is empty").max(20_000),
  highlights: list(10),
  keywordCoverage: z.number().min(0).max(100).nullable(),
});
export type CoverLetterContent = z.output<typeof CoverLetterContent>;

export const AtsReview = z.object({
  experienceRelevance: score,
  strengths: list(10),
  weaknesses: list(10),
  recommendations: list(10),
  verdict: line(1500).min(1),
});

export const JobMatchReview = z
  .object({
    summary: line(2000).min(1),
    metRequirements: list(),
    partialRequirements: list(),
    missingRequirements: list(),
    suggestions: list(15),
  })
  .refine(
    (r) =>
      r.metRequirements.length + r.partialRequirements.length + r.missingRequirements.length > 0,
    { path: ["metRequirements"], message: "no requirements classified" },
  );

export const SkillsReview = z
  .object({
    summary: line(2000).min(1),
    strongSkills: list(),
    developingSkills: list(),
    gaps: z
      .array(z.object({ skill: line().min(1), why: line(1000), nextStep: line(1000) }))
      .max(10),
  })
  .refine((r) => r.strongSkills.length + r.developingSkills.length + r.gaps.length > 0, {
    path: ["strongSkills"],
    message: "empty analysis",
  });

export const InterviewQuestions = z.object({
  questions: z
    .array(
      z.object({
        q: line(1000).min(1),
        type: z.enum(["behavioral", "technical", "system_design"]).catch("behavioral"),
        tip: optionalLine(1000),
      }),
    )
    .min(3)
    .max(10),
});
export type InterviewQuestion = z.output<typeof InterviewQuestions>["questions"][number];

/** One review per submitted answer; a different count means the scores cannot be attributed. */
export const interviewReview = (answers: number) =>
  z.object({
    perQuestion: z
      .array(
        z.object({
          score,
          feedback: line(2000).min(1),
          strengths: list(8),
          improvements: list(8),
        }),
      )
      .length(answers),
    summary: line(2000).min(1),
    nextSteps: list(8),
  });
export type InterviewFeedback = z.output<ReturnType<typeof interviewReview>> & {
  overallScore: number;
};

export const PortfolioContent = z.object({
  headline: line(200),
  about: z.string().trim().max(6000),
  skills: list(60, 120),
  projects: z
    .array(
      z.object({
        name: optionalLine(),
        tagline: optionalLine(),
        description: optionalLine(3000),
        tech: list(40, 120),
        impact: optionalLine(600),
      }),
    )
    .max(30),
  experience: z
    .array(
      z.object({
        role: optionalLine(),
        company: optionalLine(),
        period: optionalLine(100),
        summary: optionalLine(3000),
      }),
    )
    .max(40),
});
export type PortfolioContent = z.output<typeof PortfolioContent>;

export const NextActions = z.object({
  summary: line(1500).min(1),
  actions: z
    .array(
      z.object({
        application: z.number().int(),
        title: line().min(1),
        why: line(600),
        urgency: z.enum(["high", "medium", "low"]),
      }),
    )
    .min(1)
    .max(5),
});
