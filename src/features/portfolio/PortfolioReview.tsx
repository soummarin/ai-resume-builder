import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, EyeOff, ExternalLink, Globe, Loader2, Pencil, Save } from "lucide-react";
import { ListField, RepeatedFields, TextAreaField, TextField } from "@/components/shared/fields";
import { Notices } from "@/components/shared/Notices";
import type { PortfolioContent } from "@/lib/ai/schemas";
import {
  setPortfolioPublished,
  updatePortfolio,
  type MyPortfolio,
  type PortfolioLink,
} from "./portfolio.functions";
import { PortfolioView } from "./PortfolioView";
import { linksToText, parseLinks } from "./portfolio-links";
import { ThemeField, type Theme } from "./ThemeField";

/** Review, edit and publish one portfolio. */
export function PortfolioReview({
  portfolio,
  notices,
  onBack,
}: {
  portfolio: MyPortfolio;
  notices: string[];
  onBack: () => void;
}) {
  const qc = useQueryClient();
  const publish = useServerFn(setPortfolioPublished);
  const [editing, setEditing] = useState(false);
  const visibility = useMutation({
    mutationFn: (published: boolean) => publish({ data: { id: portfolio.id, published } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-portfolios"] }),
  });
  const live = portfolio.is_published;
  return (
    <div>
      <button type="button" onClick={onBack} className="btn-ghost mb-5 text-sm">
        <ArrowLeft className="h-4 w-4" /> All portfolios
      </button>
      <Notices items={notices} />
      <div className="glass mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg p-4">
        <div className="min-w-0" role="status">
          <p className="text-sm font-semibold">{live ? "Published" : "Private draft"}</p>
          <p className="mt-1 break-all text-xs text-muted-foreground">
            {live
              ? `Anyone with the link can see it: /p/${portfolio.slug}`
              : "Only you can see this. Read it through, then publish it."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!editing && (
            <button type="button" onClick={() => setEditing(true)} className="btn-ghost text-sm">
              <Pencil className="h-4 w-4" /> Edit
            </button>
          )}
          {live && (
            <Link to="/p/$slug" params={{ slug: portfolio.slug }} className="btn-ghost text-sm">
              <ExternalLink className="h-4 w-4" /> View page
            </Link>
          )}
          <button
            type="button"
            disabled={visibility.isPending || editing}
            onClick={() => visibility.mutate(!live)}
            className={`text-sm disabled:opacity-50 ${live ? "btn-ghost" : "btn-primary hover:btn-primary-hover"}`}
          >
            {visibility.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : live ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Globe className="h-4 w-4" />
            )}
            {live ? "Unpublish" : "Publish"}
          </button>
        </div>
        {visibility.error && (
          <p role="alert" className="w-full text-sm text-destructive">
            {visibility.error.message}
          </p>
        )}
      </div>
      {editing ? (
        <Editor portfolio={portfolio} onDone={() => setEditing(false)} />
      ) : (
        <section
          aria-label="Preview"
          className="rounded-lg border border-border px-5 py-8 sm:px-10 sm:py-12"
        >
          <PortfolioView data={portfolio} />
        </section>
      )}
    </div>
  );
}

const list = <T,>(value: unknown) => (Array.isArray(value) ? value : []) as T[];

function Editor({ portfolio, onDone }: { portfolio: MyPortfolio; onDone: () => void }) {
  const qc = useQueryClient();
  const update = useServerFn(updatePortfolio);
  const [identity, setIdentity] = useState({
    fullName: portfolio.full_name,
    email: portfolio.email ?? "",
    links: linksToText(list<PortfolioLink>(portfolio.links)),
    theme: portfolio.theme as Theme,
  });
  const [content, setContent] = useState<PortfolioContent>({
    headline: portfolio.headline ?? "",
    about: portfolio.about ?? "",
    skills: list(portfolio.skills),
    projects: list(portfolio.projects),
    experience: list(portfolio.experience),
  });
  const set = <K extends keyof PortfolioContent>(key: K, value: PortfolioContent[K]) =>
    setContent((now) => ({ ...now, [key]: value }));
  const save = useMutation({
    mutationFn: () =>
      update({
        data: { ...identity, links: parseLinks(identity.links), id: portfolio.id, content },
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["my-portfolios"] });
      void qc.invalidateQueries({ queryKey: ["portfolio", portfolio.slug] });
      onDone();
    },
  });
  return (
    <form
      aria-label="Edit portfolio"
      className="glass-strong space-y-5 rounded-lg p-5 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      {portfolio.is_published && (
        <p className="text-sm text-warning">This page is public. Saving updates it immediately.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Full name"
          required
          maxLength={120}
          value={identity.fullName}
          onChange={(fullName) => setIdentity({ ...identity, fullName })}
        />
        <TextField
          label="Headline"
          maxLength={200}
          value={content.headline}
          onChange={(value) => set("headline", value)}
        />
        <TextField
          label="Email for your HTML export (never shown on the public page)"
          type="email"
          maxLength={200}
          value={identity.email}
          onChange={(email) => setIdentity({ ...identity, email })}
        />
        <ThemeField
          value={identity.theme}
          onChange={(theme) => setIdentity({ ...identity, theme })}
        />
      </div>
      <TextAreaField
        label="About"
        rows={5}
        maxLength={6000}
        value={content.about}
        onChange={(value) => set("about", value)}
      />
      <ListField
        label="Skills, separated by commas"
        by="commas"
        items={content.skills}
        onChange={(value) => set("skills", value)}
      />
      <RepeatedFields
        title="Projects"
        itemName="project"
        items={content.projects}
        onChange={(value) => set("projects", value)}
        empty={{ name: "", tagline: "", description: "", tech: [] as string[], impact: "" }}
        fields={[
          { key: "name", label: "Name" },
          { key: "tagline", label: "Tagline" },
          { key: "description", label: "Description", type: "area" },
          { key: "tech", label: "Technologies, separated by commas", type: "commas" },
          { key: "impact", label: "Outcome" },
        ]}
      />
      <RepeatedFields
        title="Experience"
        itemName="role"
        items={content.experience}
        onChange={(value) => set("experience", value)}
        empty={{ role: "", company: "", period: "", summary: "" }}
        fields={[
          { key: "role", label: "Job title" },
          { key: "company", label: "Company" },
          { key: "period", label: "Dates" },
          { key: "summary", label: "Summary", type: "area" },
        ]}
      />
      <TextAreaField
        label="Links, one per line: Label | https://address"
        rows={3}
        value={identity.links}
        onChange={(links) => setIdentity({ ...identity, links })}
      />
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {save.error.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={save.isPending}
          className="btn-primary hover:btn-primary-hover text-sm disabled:opacity-50"
        >
          {save.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save changes
        </button>
        <button
          type="button"
          disabled={save.isPending}
          onClick={onDone}
          className="btn-ghost text-sm"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
