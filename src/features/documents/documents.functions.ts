import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CoverLetterContent, ResumeContent } from "@/lib/ai/schemas";
import { writeCoverLetter, writeResume } from "./documents.server";
import { UserError } from "@/lib/errors/user-error";
import { assertDb, consumeQuota, toJson, trackServer } from "@/lib/session.server";

const text = (max: number) => z.string().trim().max(max).default("");

const ResumeInput = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120),
  title: text(200),
  email: text(200),
  location: text(200),
  targetRole: text(200),
  experience: text(20_000),
  education: text(4000),
  skills: text(3000),
  projects: text(6000),
  certifications: text(2000),
});
export type ResumeInput = z.output<typeof ResumeInput>;

const CoverLetterInput = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120),
  targetRole: z.string().trim().min(1, "Enter the role").max(200),
  company: z.string().trim().min(1, "Enter the company").max(200),
  hiringManager: text(120),
  resume: z.string().trim().min(50, "Add more of your resume").max(20_000),
  jobDescription: z.string().trim().min(30, "Add more of the job description").max(15_000),
  tone: z.enum(["professional", "friendly", "enthusiastic", "confident"]).default("professional"),
});
export type CoverLetterInput = z.output<typeof CoverLetterInput>;

export type SavedDocument =
  | { id: string; kind: "resume"; title: string; input: ResumeInput; content: ResumeContent }
  | {
      id: string;
      kind: "cover_letter";
      title: string;
      input: CoverLetterInput;
      content: CoverLetterContent;
    };

const Id = z.object({ id: z.string().uuid() });

export const generateResume = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => ResumeInput.parse(input))
  .handler(async ({ data, context }) => {
    const facts = [data.experience, data.education, data.skills, data.projects];
    if (facts.join("").length < 20)
      throw new UserError("Add some experience, education, skills or projects first.");
    await consumeQuota(context.supabase, "resume");
    const { content, notices } = await writeResume(data);
    const title = [data.fullName, data.targetRole || data.title].filter(Boolean).join(" · ");
    const { data: row, error } = await context.supabase
      .from("documents")
      .insert({
        user_id: context.userId,
        kind: "resume",
        title: title.slice(0, 200),
        input: toJson(data),
        content: toJson(content),
      })
      .select("id")
      .single();
    assertDb(error, "Your resume could not be saved. Please try again.");
    await trackServer(context.supabase, "resume_generate", { removedClaims: notices.length > 0 });
    return { id: row!.id, notices };
  });

export const generateCoverLetter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => CoverLetterInput.parse(input))
  .handler(async ({ data, context }) => {
    await consumeQuota(context.supabase, "cover_letter");
    const { content, notices } = await writeCoverLetter(data);
    const { data: row, error } = await context.supabase
      .from("documents")
      .insert({
        user_id: context.userId,
        kind: "cover_letter",
        title: `${data.targetRole} · ${data.company}`.slice(0, 200),
        input: toJson(data),
        content: toJson(content),
      })
      .select("id")
      .single();
    assertDb(error, "Your letter could not be saved. Please try again.");
    await trackServer(context.supabase, "cover_letter_generate", { tone: data.tone });
    return { id: row!.id, notices };
  });

export const listDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ kind: z.enum(["resume", "cover_letter"]) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("documents")
      .select("id, title, updated_at")
      .eq("kind", data.kind)
      .order("updated_at", { ascending: false })
      .limit(100);
    assertDb(error, "Could not load your saved documents.");
    return rows ?? [];
  });

export const getDocument = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.parse(input))
  .handler(async ({ data, context }): Promise<SavedDocument> => {
    const { data: row, error } = await context.supabase
      .from("documents")
      .select("id, kind, title, input, content")
      .eq("id", data.id)
      .maybeSingle();
    assertDb(error, "Could not load this document.");
    if (!row) throw new UserError("This document no longer exists.");
    const { id, title } = row;
    return row.kind === "resume"
      ? {
          id,
          title,
          kind: "resume",
          input: ResumeInput.parse(row.input),
          content: ResumeContent.parse(row.content),
        }
      : {
          id,
          title,
          kind: "cover_letter",
          input: CoverLetterInput.parse(row.input),
          content: CoverLetterContent.parse(row.content),
        };
  });

const Title = z.string().trim().min(1, "Enter a title").max(200);
const DocumentUpdate = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("resume"),
    id: z.string().uuid(),
    title: Title,
    content: ResumeContent,
    details: ResumeInput.pick({
      fullName: true,
      title: true,
      email: true,
      location: true,
      certifications: true,
    }),
  }),
  z.object({
    kind: z.literal("cover_letter"),
    id: z.string().uuid(),
    title: Title,
    content: CoverLetterContent,
  }),
]);

export const updateDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => DocumentUpdate.parse(input))
  .handler(async ({ data, context }) => {
    let input: ReturnType<typeof toJson> | undefined;
    if (data.kind === "resume") {
      const { data: current, error } = await context.supabase
        .from("documents")
        .select("input")
        .eq("id", data.id)
        .eq("kind", "resume")
        .maybeSingle();
      assertDb(error, "Could not save your changes.");
      if (!current) throw new UserError("This document no longer exists.");
      input = toJson({ ...ResumeInput.parse(current.input), ...data.details });
    }
    const { data: rows, error } = await context.supabase
      .from("documents")
      .update({ title: data.title, content: toJson(data.content), ...(input ? { input } : {}) })
      .eq("id", data.id)
      .eq("kind", data.kind)
      .select("id");
    assertDb(error, "Could not save your changes.");
    if (!rows?.length) throw new UserError("This document no longer exists.");
    return { ok: true };
  });

export const deleteDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("documents").delete().eq("id", data.id);
    assertDb(error, "Could not delete this document.");
    return { ok: true };
  });
