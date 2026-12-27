import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { data as block, generateStructured } from "@/lib/ai/client.server";
import { NextActions } from "@/lib/ai/schemas";
import { UserError } from "@/lib/errors/user-error";
import { assertDb, consumeQuota, trackServer } from "@/lib/session.server";

export const STAGES = [
  "saved",
  "applied",
  "interview",
  "assessment",
  "offer",
  "rejected",
  "withdrawn",
] as const;
export type Stage = (typeof STAGES)[number];

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);
const day = z
  .union([z.literal(""), z.string().date("is not a valid date")])
  .nullish()
  .transform((value) => value || null);

const Application = z.object({
  company: z.string().trim().min(1, "Enter the company").max(200),
  role: z.string().trim().min(1, "Enter the role").max(200),
  status: z.enum(STAGES),
  job_url: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .max(500)
        .regex(/^https?:\/\/\S+$/i, "must start with http:// or https://"),
    ])
    .nullish()
    .transform((value) => value || null),
  location: optional(200),
  salary: optional(100),
  notes: optional(4000),
  next_action: optional(300),
  next_action_at: day,
  applied_at: day,
  resume_version: optional(200),
});
export type ApplicationInput = z.output<typeof Application>;
const Id = z.object({ id: z.string().uuid() });

export const listApplications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("applications")
      .select("*")
      .order("updated_at", { ascending: false });
    assertDb(error, "Could not load your applications.");
    return data ?? [];
  });
export type ApplicationRow = Awaited<ReturnType<typeof listApplications>>[number];

export const createApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Application.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("applications")
      .insert({ ...data, user_id: context.userId });
    assertDb(error, "Could not save this application.");
    await trackServer(context.supabase, "application_created", { status: data.status });
    return { ok: true };
  });

async function applyUpdate(
  db: Parameters<typeof trackServer>[0],
  id: string,
  changes: ApplicationInput | { status: Stage },
) {
  const before = await db.from("applications").select("status").eq("id", id).maybeSingle();
  assertDb(before.error, "Could not update this application.");
  if (!before.data) throw new UserError("This application no longer exists.");
  const { error } = await db.from("applications").update(changes).eq("id", id);
  assertDb(error, "Could not update this application.");
  if (before.data.status !== changes.status)
    await trackServer(db, "application_stage_changed", {
      from: before.data.status,
      to: changes.status,
    });
  return { ok: true };
}

export const updateApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Application.merge(Id).parse(input))
  .handler(({ data: { id, ...changes }, context }) => applyUpdate(context.supabase, id, changes));

export const moveApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.extend({ status: z.enum(STAGES) }).parse(input))
  .handler(({ data, context }) => applyUpdate(context.supabase, data.id, { status: data.status }));

export const deleteApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("applications").delete().eq("id", data.id);
    assertDb(error, "Could not delete this application.");
    return { ok: true };
  });

export const suggestNextActions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: rows, error } = await context.supabase
      .from("applications")
      .select("company, role, status, next_action, next_action_at, applied_at, updated_at")
      .in("status", ["saved", "applied", "interview", "assessment", "offer"])
      .order("next_action_at", { ascending: true, nullsFirst: false })
      .limit(20);
    assertDb(error, "Could not load your applications.");
    if (!rows?.length) throw new UserError("Add an active application first.");
    await consumeQuota(context.supabase, "next_actions");
    const result = await generateStructured({
      schema: NextActions,
      role: "You are a practical career coach.",
      prompt: `Today is ${new Date().toISOString().slice(0, 10)}. Suggest the 3-5 most useful next actions for these applications, most urgent first.
${block("applications", JSON.stringify(rows.map((row, index) => ({ application: index + 1, ...row }))))}
"application" is the number of the application the action is about.
Return JSON: {"summary":"1-2 sentences","actions":[{"application":1,"title":"","why":"","urgency":"high|medium|low"}]}`,
    });
    return {
      summary: result.summary,
      // Actions that point at an application that does not exist are dropped, not guessed.
      actions: result.actions.flatMap(({ application, ...action }) => {
        const row = rows[application - 1];
        return row ? [{ ...action, about: `${row.role} · ${row.company}` }] : [];
      }),
    };
  });
