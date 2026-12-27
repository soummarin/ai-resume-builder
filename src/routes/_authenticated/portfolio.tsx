import { pageHead } from "@/lib/http/page-head";
import { Nav } from "@/components/layout/Nav";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { idSearch } from "@/lib/http/search";
import { PortfolioReview } from "@/features/portfolio/PortfolioReview";
import { parseLinks } from "@/features/portfolio/portfolio-links";
import { ThemeField, type Theme } from "@/features/portfolio/ThemeField";
import { ConfirmButton } from "@/components/shared/ConfirmButton";
import { CvUpload } from "@/features/documents/CvUpload";
import { deletePortfolio, generatePortfolio } from "@/features/portfolio/portfolio.functions";
import { portfoliosOptions } from "@/lib/queries";
import { renderPortfolioHTML } from "@/features/portfolio/portfolio-html";
import {
  Loader2,
  Globe,
  Sparkles,
  Download,
  ExternalLink,
  Plus,
  Check,
  Copy,
  Pencil,
  Trash2,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/portfolio")({
  head: () => pageHead("Portfolio", "Create and manage your professional portfolio page."),
  validateSearch: idSearch,
  component: PortfolioPage,
});

type PortfolioInput = {
  fullName: string;
  headline: string;
  email: string;
  about: string;
  rawProjects: string;
  rawSkills: string;
  rawExperience: string;
  links: { label: string; url: string }[];
  theme: Theme;
};

function PortfolioPage() {
  const qc = useQueryClient();
  const gen = useServerFn(generatePortfolio);
  const remove = useServerFn(deletePortfolio);
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const open = (next?: string) => void navigate({ search: next ? { id: next } : {} });
  const [notices, setNotices] = useState<string[]>([]);
  const myQ = useQuery(portfoliosOptions);
  const selected = id ? myQ.data?.find((item) => item.id === id) : undefined;
  const [showForm, setShowForm] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (data: PortfolioInput) => gen({ data }),
    onSuccess: async (result) => {
      await qc.invalidateQueries({ queryKey: ["my-portfolios"] });
      setNotices(result.notices);
      setShowForm(false);
      open(result.id);
    },
  });

  const [copyError, setCopyError] = useState(false);
  const copyLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/p/${slug}`);
      setCopyError(false);
    } catch {
      setCopyError(true);
      return;
    }
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug((current) => (current === slug ? null : current)), 1500);
  };

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-widest text-accent">
              Public presence
            </p>
            <h1 className="text-3xl font-semibold sm:text-4xl">Portfolio</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              Structure your professional notes into a shareable page and a downloadable HTML copy.
            </p>
          </div>
          {!showForm && !selected && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="btn-primary hover:btn-primary-hover text-sm"
            >
              <Plus className="h-4 w-4" /> New portfolio
            </button>
          )}
        </header>

        {selected && (
          <PortfolioReview
            key={selected.id}
            portfolio={selected}
            notices={notices}
            onBack={() => {
              setNotices([]);
              open();
            }}
          />
        )}
        {id && myQ.data && !selected && !showForm && (
          <p role="alert" className="mb-6 text-sm text-destructive">
            This portfolio no longer exists.
          </p>
        )}
        {copyError && (
          <p role="alert" className="mb-6 text-sm text-destructive">
            Your browser blocked copying. Open the page and copy its address instead.
          </p>
        )}

        {showForm && !selected && (
          <PortfolioForm
            pending={mutation.isPending}
            error={mutation.error as Error | null}
            onCancel={() => setShowForm(false)}
            onSubmit={(data) => mutation.mutate(data)}
          />
        )}

        <section
          className="mt-8"
          aria-label="Your portfolios"
          aria-live="polite"
          hidden={Boolean(selected)}
        >
          {myQ.isLoading ? (
            <div className="flex min-h-40 items-center justify-center gap-3 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              Loading your portfolios…
            </div>
          ) : myQ.error ? (
            <p role="alert" className="border-y border-border py-8 text-sm text-destructive">
              {(myQ.error as Error).message}
            </p>
          ) : (myQ.data?.length ?? 0) > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {(myQ.data ?? []).map((portfolio) => (
                <article key={portfolio.id} className="glass rounded-lg p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-semibold">{portfolio.full_name}</h2>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">
                        {portfolio.headline || "No headline added"}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-1 text-xs ${portfolio.is_published ? "bg-success/10 text-success" : "bg-secondary text-muted-foreground"}`}
                    >
                      {portfolio.is_published ? "Published" : "Draft"}
                    </span>
                  </div>
                  <p className="mt-4 break-all text-xs text-muted-foreground">
                    /p/{portfolio.slug}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => open(portfolio.id)}
                      className="btn-ghost text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Review
                    </button>
                    {portfolio.is_published && (
                      <Link
                        to="/p/$slug"
                        params={{ slug: portfolio.slug }}
                        className="btn-ghost text-xs"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> View
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const html = renderPortfolioHTML(portfolio);
                        const blob = new Blob([html], { type: "text/html" });
                        const anchor = document.createElement("a");
                        anchor.href = URL.createObjectURL(blob);
                        anchor.download = `${portfolio.slug}.html`;
                        anchor.click();
                        setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
                      }}
                      className="btn-ghost text-xs"
                    >
                      <Download className="h-3.5 w-3.5" /> HTML
                    </button>
                    {portfolio.is_published && (
                      <button
                        type="button"
                        onClick={() => void copyLink(portfolio.slug)}
                        className="btn-ghost text-xs"
                      >
                        {copiedSlug === portfolio.slug ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedSlug === portfolio.slug ? "Copied" : "Copy link"}
                      </button>
                    )}
                    <ConfirmButton
                      trigger={
                        <button
                          type="button"
                          aria-label={`Delete portfolio ${portfolio.slug}`}
                          className="btn-ghost text-xs text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      }
                      title="Delete this portfolio?"
                      description={
                        portfolio.is_published
                          ? `The public page /p/${portfolio.slug} will go offline. This cannot be undone.`
                          : "This draft will be permanently deleted."
                      }
                      onConfirm={async () => {
                        await remove({ data: { id: portfolio.id } });
                        await qc.invalidateQueries({ queryKey: ["my-portfolios"] });
                      }}
                    />
                  </div>
                </article>
              ))}
            </div>
          ) : !showForm ? (
            <div className="flex min-h-56 flex-col items-center justify-center border-y border-dashed border-border px-4 py-10 text-center">
              <Globe className="mb-4 h-7 w-7 text-primary" />
              <h2 className="font-semibold">No portfolios yet</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                Add your own experience, projects, skills, and links. You get a private draft first
                and decide when to publish it.
              </p>
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="btn-primary hover:btn-primary-hover mt-5 text-sm"
              >
                <Plus className="h-4 w-4" /> Create portfolio
              </button>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}

function PortfolioForm({
  onSubmit,
  onCancel,
  pending,
  error,
}: {
  onSubmit: (data: PortfolioInput) => void;
  onCancel: () => void;
  pending: boolean;
  error: Error | null;
}) {
  const [form, setForm] = useState({
    fullName: "",
    headline: "",
    email: "",
    about: "",
    rawProjects: "",
    rawSkills: "",
    rawExperience: "",
    linksText: "",
    theme: "aurora" as Theme,
  });
  const [linkError, setLinkError] = useState<string | null>(null);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const { linksText, ...rest } = form;
        try {
          setLinkError(null);
          onSubmit({ ...rest, links: parseLinks(linksText) });
        } catch (reason) {
          setLinkError((reason as Error).message);
        }
      }}
      className="glass-strong space-y-5 rounded-lg p-5 sm:p-6"
    >
      <div>
        <h2 className="font-semibold">Portfolio details</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Use factual notes. CareerForge structures your content without adding employers, outcomes,
          or qualifications.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Full name"
          value={form.fullName}
          onChange={(value) => setForm({ ...form, fullName: value })}
          maxLength={120}
          required
        />
        <Field
          label="Headline (optional)"
          value={form.headline}
          onChange={(value) => setForm({ ...form, headline: value })}
          maxLength={200}
        />
        <Field
          label="Email for your HTML export (optional)"
          value={form.email}
          onChange={(value) => setForm({ ...form, email: value })}
          type="email"
          maxLength={200}
        />
        <ThemeField value={form.theme} onChange={(theme) => setForm({ ...form, theme })} />
      </div>
      <Area
        label="About you"
        value={form.about}
        onChange={(value) => setForm({ ...form, about: value })}
        rows={3}
        maxLength={4000}
      />
      <Area
        label="Projects"
        value={form.rawProjects}
        onChange={(value) => setForm({ ...form, rawProjects: value })}
        rows={4}
        maxLength={8000}
        placeholder="Project names, your contributions, technologies, and any verified outcomes…"
      />
      <CvUpload
        label="Fill Experience from a PDF, DOCX or TXT resume"
        maxLength={20_000}
        onText={(rawExperience) => setForm({ ...form, rawExperience })}
      />
      <Area
        label="Experience"
        value={form.rawExperience}
        onChange={(value) => setForm({ ...form, rawExperience: value })}
        rows={3}
        maxLength={20000}
      />
      <Area
        label="Skills"
        value={form.rawSkills}
        onChange={(value) => setForm({ ...form, rawSkills: value })}
        rows={2}
        maxLength={2000}
        placeholder="Comma-separated skills or notes…"
      />
      <Area
        label="Links — one per line: Label | https://url"
        value={form.linksText}
        onChange={(value) => setForm({ ...form, linksText: value })}
        rows={3}
      />
      {linkError && (
        <p role="alert" className="text-sm text-destructive">
          {linkError}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="btn-primary hover:btn-primary-hover text-sm disabled:opacity-50"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {pending ? "Structuring your portfolio…" : "Generate portfolio"}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}

type FieldProps = { label: string; value: string; onChange: (value: string) => void } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange"
>;
type AreaProps = { label: string; value: string; onChange: (value: string) => void } & Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  "value" | "onChange"
>;

function Field({ label, value, onChange, ...props }: FieldProps) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        {...props}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
      />
    </label>
  );
}

function Area({ label, value, onChange, ...props }: AreaProps) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      <textarea
        {...props}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-border bg-secondary p-3 text-sm leading-6 outline-none focus:border-primary"
      />
    </label>
  );
}
