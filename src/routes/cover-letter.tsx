import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { idSearch } from "@/lib/http/search";
import { Check, Copy, Loader2, Mail, Pencil, Plus, Save, Sparkles } from "lucide-react";
import { Nav } from "@/components/layout/Nav";
import { CvUpload } from "@/features/documents/CvUpload";
import { TextAreaField, TextField } from "@/components/shared/fields";
import { Notices } from "@/components/shared/Notices";
import { SavedDocuments } from "@/features/documents/SavedDocuments";
import { SignInNotice } from "@/features/auth/SignInNotice";
import { useAuth } from "@/features/auth/auth-context";
import {
  generateCoverLetter,
  updateDocument,
  type CoverLetterInput,
  type SavedDocument,
} from "@/features/documents/documents.functions";
import { clearDraft, useDraft } from "@/lib/drafts";
import { pageHead } from "@/lib/http/page-head";
import { documentOptions } from "@/lib/queries";

export const Route = createFileRoute("/cover-letter")({
  validateSearch: idSearch,
  head: () =>
    pageHead(
      "Cover Letters",
      "Draft a tailored cover letter from your experience and a job description.",
    ),
  component: CoverLetterPage,
});

type SavedLetter = Extract<SavedDocument, { kind: "cover_letter" }>;
const TONES = ["professional", "friendly", "enthusiastic", "confident"] as const;
const EMPTY: CoverLetterInput = {
  fullName: "",
  targetRole: "",
  company: "",
  hiringManager: "",
  resume: "",
  jobDescription: "",
  tone: "professional",
};

function CoverLetterPage() {
  const { id } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate({ from: Route.fullPath });
  const [notices, setNotices] = useState<string[]>([]);
  const query = useQuery({ ...documentOptions(id ?? ""), enabled: Boolean(id && user) });
  const document: SavedDocument | undefined = id ? query.data : undefined;
  const saved = document?.kind === "cover_letter" ? document : null;
  const startNew = () => {
    clearDraft("cover-letter");
    setNotices([]);
    void navigate({ search: {} });
  };

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-widest text-accent">
              Application writing
            </p>
            <h1 className="text-3xl font-semibold sm:text-4xl">Cover Letters</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              Draft a tailored letter using only the experience you provide and the requirements in
              the job description.
            </p>
          </div>
          {id && (
            <button type="button" onClick={startNew} className="btn-ghost text-sm">
              <Plus className="h-4 w-4" /> New letter
            </button>
          )}
        </header>
        <SignInNotice action="Generating" />
        {id && !saved ? (
          <div className="grid min-h-60 place-items-center border-y border-border text-sm">
            {query.error || document ? (
              <p role="alert" className="text-destructive">
                {query.error?.message ?? "This document is not a cover letter."}
              </p>
            ) : !user && !loading ? (
              <p className="text-muted-foreground">Sign in to open this letter.</p>
            ) : (
              <p className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Opening your letter…
              </p>
            )}
          </div>
        ) : (
          <Workspace
            key={id ?? "new"}
            saved={saved}
            notices={notices}
            onGenerated={(next, items) => {
              setNotices(items);
              void navigate({ search: { id: next }, resetScroll: false });
            }}
          />
        )}
        <SavedDocuments
          kind="cover_letter"
          to="/cover-letter"
          title="Your cover letters"
          currentId={id}
          onDeletedCurrent={startNew}
        />
      </main>
    </div>
  );
}

function Workspace({
  saved,
  notices,
  onGenerated,
}: {
  saved: SavedLetter | null;
  notices: string[];
  onGenerated: (id: string, notices: string[]) => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const generate = useServerFn(generateCoverLetter);
  const [draft, setDraft] = useDraft<CoverLetterInput>("cover-letter", EMPTY);
  const [reopened, setReopened] = useState<CoverLetterInput | null>(saved?.input ?? null);
  const form = reopened ?? draft;
  const setForm = (change: Partial<CoverLetterInput>) =>
    reopened ? setReopened({ ...reopened, ...change }) : setDraft((now) => ({ ...now, ...change }));
  const field = (key: Exclude<keyof CoverLetterInput, "tone">) => ({
    value: form[key],
    onChange: (value: string) => setForm({ [key]: value }),
  });
  const create = useMutation({
    mutationFn: () => generate({ data: form }),
    onSuccess: async (result) => {
      await qc.invalidateQueries({ queryKey: ["documents", "cover_letter"] });
      onGenerated(result.id, result.notices);
    },
  });
  const ready =
    form.fullName.trim() &&
    form.targetRole.trim() &&
    form.company.trim() &&
    form.resume.trim().length >= 50 &&
    form.jobDescription.trim().length >= 30;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (user && ready && !create.isPending) create.mutate();
        }}
      >
        <section className="glass rounded-lg p-5" aria-labelledby="candidate-details">
          <h2 id="candidate-details" className="mb-4 text-sm font-semibold">
            About you and the role
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Full name"
              {...field("fullName")}
              placeholder="Jane Doe"
              required
              maxLength={120}
              autoComplete="name"
            />
            <TextField
              label="Target role"
              {...field("targetRole")}
              placeholder="Senior Product Designer"
              required
              maxLength={200}
            />
            <TextField
              label="Company"
              {...field("company")}
              placeholder="Acme Inc."
              required
              maxLength={200}
            />
            <TextField
              label="Hiring manager (optional)"
              {...field("hiringManager")}
              placeholder="Alex Smith"
              maxLength={120}
            />
          </div>
          <fieldset className="mt-5">
            <legend className="text-xs font-medium text-muted-foreground">Tone</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {TONES.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={form.tone === option}
                  onClick={() => setForm({ tone: option })}
                  className={`rounded-md border px-3 py-1.5 text-xs capitalize transition-colors ${
                    form.tone === option
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
        </section>
        <section className="glass space-y-3 rounded-lg p-5">
          <CvUpload maxLength={20_000} onText={(resume) => setForm({ resume })} />
          <TextAreaField
            label="Your resume (50 characters or more)"
            {...field("resume")}
            rows={9}
            maxLength={20_000}
            required
            placeholder="Paste the plain text of your resume…"
          />
        </section>
        <section className="glass rounded-lg p-5">
          <TextAreaField
            label="Job description (30 characters or more)"
            {...field("jobDescription")}
            rows={9}
            maxLength={15_000}
            required
            placeholder="Paste the complete job description…"
          />
        </section>
        <button
          type="submit"
          disabled={!user || !ready || create.isPending}
          className="btn-primary hover:btn-primary-hover w-full disabled:opacity-50"
        >
          {create.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {create.isPending
            ? "Writing your cover letter…"
            : saved
              ? "Generate a new version"
              : "Generate cover letter"}
        </button>
        {create.error && (
          <p role="alert" className="text-sm text-destructive">
            {create.error.message}
          </p>
        )}
      </form>
      <section
        className="glass-strong h-fit rounded-lg p-5 sm:p-6 lg:sticky lg:top-24"
        aria-label="Cover letter result"
        aria-live="polite"
      >
        {create.isPending ? (
          <div className="flex min-h-96 items-center justify-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" /> Preparing your draft…
          </div>
        ) : saved ? (
          <Letter saved={saved} notices={notices} />
        ) : (
          <div className="flex min-h-96 flex-col items-center justify-center px-4 text-center">
            <Mail className="mb-4 h-8 w-8 text-primary" />
            <h2 className="font-semibold">Your draft will appear here</h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              Complete the required fields and generate a letter grounded in your own experience.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function Letter({ saved, notices }: { saved: SavedLetter; notices: string[] }) {
  const qc = useQueryClient();
  const update = useServerFn(updateDocument);
  const { content } = saved;
  const [edit, setEdit] = useState<{ title: string; text: string } | null>(null);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const save = useMutation({
    mutationFn: (value: { title: string; text: string }) =>
      update({
        data: {
          kind: "cover_letter",
          id: saved.id,
          title: value.title,
          content: { ...content, text: value.text },
        },
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["document", saved.id] }),
        qc.invalidateQueries({ queryKey: ["documents", "cover_letter"] }),
      ]);
      setEdit(null);
    },
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content.text);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied(null), 2500);
  };

  if (edit)
    return (
      <form
        aria-label="Edit cover letter"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(edit);
        }}
      >
        <TextField
          label="Saved as"
          value={edit.title}
          required
          maxLength={200}
          onChange={(title) => setEdit({ ...edit, title })}
        />
        <TextAreaField
          label="Letter"
          value={edit.text}
          required
          rows={20}
          maxLength={20_000}
          onChange={(text) => setEdit({ ...edit, text })}
        />
        {save.error && (
          <p role="alert" className="text-sm text-destructive">
            {save.error.message}
          </p>
        )}
        <div className="flex gap-2">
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
            onClick={() => setEdit(null)}
            className="btn-ghost text-sm"
          >
            Cancel
          </button>
        </div>
      </form>
    );

  return (
    <div>
      <Notices items={notices} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Keyword coverage</p>
          <p className="mt-1 text-sm font-semibold text-primary">
            {content.keywordCoverage === null ? "Not scored" : `${content.keywordCoverage}%`}{" "}
            <span className="font-normal text-muted-foreground">
              {content.keywordCoverage === null
                ? "no clear keywords in this posting"
                : "of the posting's keywords are in your resume"}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              save.reset();
              setEdit({ title: saved.title, text: content.text });
            }}
            className="btn-ghost text-xs"
          >
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
          <button type="button" onClick={() => void copy()} className="btn-ghost text-xs">
            {copied === "yes" ? (
              <Check className="h-3.5 w-3.5 text-success" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied === "yes" ? "Copied" : copied === "failed" ? "Copy failed" : "Copy letter"}
          </button>
        </div>
      </div>
      <article className="whitespace-pre-wrap break-words rounded-md border border-border bg-background p-5 text-sm leading-7 text-foreground/90">
        {content.text}
      </article>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        Saved to your account. Review every detail before sending.
      </p>
      {content.highlights.length > 0 && (
        <div className="mt-5 border-t border-border pt-5">
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Evidence highlighted
          </h2>
          <ul className="mt-3 space-y-2 text-sm leading-6">
            {content.highlights.map((highlight, index) => (
              <li key={index} className="flex gap-2">
                <span className="text-primary" aria-hidden>
                  •
                </span>
                {highlight}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
