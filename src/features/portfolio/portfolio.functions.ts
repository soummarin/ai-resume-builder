import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AIError, data as block, generateStructured } from "@/lib/ai/client.server";
import { groundPortfolio, source } from "@/lib/ai/grounding";
import { PortfolioContent } from "@/lib/ai/schemas";
import { UserError } from "@/lib/errors/user-error";
import { assertDb, consumeQuota, toJson, trackServer } from "@/lib/session.server";

export const THEMES = ["aurora", "noir", "sunset"] as const;

const Links = z
  .array(
    z.object({
      label: z.string().trim().min(1).max(40),
      url: z
        .string()
        .url("must be a full web address")
        .max(500)
        .refine((url) => /^https?:\/\//i.test(url), "must start with http:// or https://"),
    }),
  )
  .max(10);
export type PortfolioLink = z.output<typeof Links>[number];

const Identity = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120),
  email: z.union([z.literal(""), z.string().trim().email("is not valid").max(200)]).default(""),
  links: Links.default([]),
  theme: z.enum(THEMES).default("aurora"),
});
const text = (max: number) => z.string().trim().max(max).default("");
const GenerateInput = Identity.extend({
  headline: text(200),
  about: text(4000),
  rawProjects: text(8000),
  rawSkills: text(2000),
  rawExperience: text(20_000),
});
export type PortfolioInput = z.output<typeof GenerateInput>;

const Id = z.object({ id: z.string().uuid() });

function slugify(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "portfolio";
}

export const generatePortfolio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => GenerateInput.parse(input))
  .handler(async ({ data, context }) => {
    const notes = [data.headline, data.about, data.rawProjects, data.rawSkills, data.rawExperience];
    if (notes.join("").length < 30)
      throw new UserError("Add some notes about yourself, your projects or your experience first.");
    await consumeQuota(context.supabase, "portfolio");
    const draft = await generateStructured({
      schema: PortfolioContent,
      role: "You are an expert portfolio writer. You structure and polish a person's own notes.",
      prompt: `Build portfolio content from these notes.
${block("name", data.fullName)}
${block("headline idea", data.headline)}
${block("about", data.about)}
${block("projects", data.rawProjects)}
${block("skills", data.rawSkills)}
${block("experience", data.rawExperience)}

Fill "impact" only when the notes state an outcome.
Return JSON: {"headline":"","about":"1-3 short paragraphs","skills":[],"projects":[{"name":"","tagline":"","description":"","tech":[],"impact":""}],"experience":[{"role":"","company":"","period":"","summary":""}]}`,
    });
    const { content, notices } = groundPortfolio(draft, source(data.fullName, ...notes));
    if (!content.about && !content.projects.length && !content.experience.length)
      throw new AIError("invalid", "nothing left after grounding", false);

    const base = slugify(data.fullName);
    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = attempt === 0 ? base : `${base}-${crypto.randomUUID().slice(0, 6)}`;
      const { data: row, error } = await context.supabase
        .from("portfolios")
        .insert({
          user_id: context.userId,
          slug,
          full_name: data.fullName,
          email: data.email || null,
          links: toJson(data.links),
          theme: data.theme,
          headline: content.headline,
          about: content.about,
          skills: toJson(content.skills),
          projects: toJson(content.projects),
          experience: toJson(content.experience),
          is_published: false,
        })
        .select("id")
        .single();
      if (error?.code === "23505") continue; // the address is taken, so try another one
      assertDb(error, "Your portfolio could not be saved. Please try again.");
      await trackServer(context.supabase, "portfolio_drafted", { theme: data.theme });
      return { id: row!.id, notices };
    }
    throw new UserError("Could not find a free address for this portfolio. Please try again.");
  });

export const listMyPortfolios = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("portfolios")
      .select(
        "id, slug, full_name, headline, about, email, links, skills, projects, experience, theme, is_published, updated_at",
      )
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    assertDb(error, "Could not load your portfolios.");
    return data ?? [];
  });
export type MyPortfolio = Awaited<ReturnType<typeof listMyPortfolios>>[number];

export const updatePortfolio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    Identity.merge(Id).extend({ content: PortfolioContent }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("portfolios")
      .update({
        full_name: data.fullName,
        email: data.email || null,
        links: toJson(data.links),
        theme: data.theme,
        headline: data.content.headline,
        about: data.content.about,
        skills: toJson(data.content.skills),
        projects: toJson(data.content.projects),
        experience: toJson(data.content.experience),
      })
      .eq("id", data.id)
      .select("id");
    assertDb(error, "Could not save your changes.");
    if (!rows?.length) throw new UserError("This portfolio no longer exists.");
    return { ok: true };
  });

export const setPortfolioPublished = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.extend({ published: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("portfolios")
      .update({ is_published: data.published })
      .eq("id", data.id)
      .select("theme");
    assertDb(error, "Could not change the visibility of this portfolio.");
    if (!rows?.length) throw new UserError("This portfolio no longer exists.");
    if (data.published)
      await trackServer(context.supabase, "portfolio_published", { theme: rows[0].theme });
    return { ok: true };
  });

export const deletePortfolio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => Id.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("portfolios").delete().eq("id", data.id);
    assertDb(error, "Could not delete this portfolio.");
    return { ok: true };
  });
