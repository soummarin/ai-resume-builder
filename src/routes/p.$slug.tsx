import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { PortfolioView } from "@/features/portfolio/PortfolioView";
import { socialMeta } from "@/lib/http/page-head";

const getPortfolio = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ slug: z.string().min(1).max(60) }).parse(input))
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Portfolio service unavailable");
    const supabasePublic = createClient<Database>(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
            headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
    });
    const { data: portfolio, error } = await supabasePublic
      .from("portfolios")
      .select("full_name, headline, about, links, skills, projects, experience, theme")
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (error) throw new Error(`portfolio: ${error.message}`);
    return portfolio;
  });

const opts = (slug: string) =>
  queryOptions({ queryKey: ["portfolio", slug], queryFn: () => getPortfolio({ data: { slug } }) });

export const Route = createFileRoute("/p/$slug")({
  loader: async ({ params, context }) => {
    const data = await context.queryClient.ensureQueryData(opts(params.slug));
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? socialMeta(
          `${loaderData.full_name} — Portfolio`,
          loaderData.headline || `${loaderData.full_name}'s portfolio`,
          "profile",
        )
      : [
          ...socialMeta("Portfolio unavailable — CareerForge AI", "This portfolio is unavailable."),
          { name: "robots", content: "noindex" },
        ],
  }),
  component: Page,
  notFoundComponent: () => (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <h1 className="text-2xl font-semibold">Portfolio not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This page may be private or no longer available.
        </p>
        <Link to="/" className="btn-ghost mt-5 text-sm">
          Visit CareerForge
        </Link>
      </div>
    </main>
  ),
});

function Page() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(opts(slug));
  if (!data) return null;
  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-3xl px-5 py-12 sm:px-6 sm:py-16">
        <PortfolioView data={data} />
        <footer className="mt-16 border-t border-border pt-6 text-xs text-muted-foreground">
          Built with{" "}
          <Link to="/" className="text-primary underline">
            CareerForge AI
          </Link>
        </footer>
      </div>
    </main>
  );
}
