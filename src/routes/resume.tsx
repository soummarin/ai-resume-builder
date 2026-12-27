import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { idSearch } from "@/lib/http/search";
import { Download, Loader2, Pencil, Plus, Sparkles } from "lucide-react";
import { Nav } from "@/components/layout/Nav";
import { ResumeEditor } from "@/features/documents/ResumeEditor";
import { ResumeView } from "@/features/documents/ResumeView";
import { CvUpload } from "@/features/documents/CvUpload";
import { TextAreaField, TextField } from "@/components/shared/fields";
import { Notices } from "@/components/shared/Notices";
import { SavedDocuments } from "@/features/documents/SavedDocuments";
import { SignInNotice } from "@/features/auth/SignInNotice";
import { useAuth } from "@/features/auth/auth-context";
import {
  generateResume,
  updateDocument,
  type ResumeInput,
  type SavedDocument,
} from "@/features/documents/documents.functions";
import { clearDraft, useDraft } from "@/lib/drafts";
import { pageHead } from "@/lib/http/page-head";
import { documentOptions } from "@/lib/queries";

export const Route = createFileRoute("/resume")({
  validateSearch: idSearch,
  head: () =>
    pageHead(
      "Resume Studio",
      "Create and refine a structured resume from your professional experience.",
    ),
  component: ResumePage,
});

type SavedResume = Extract<SavedDocument, { kind: "resume" }>;

const EMPTY: ResumeInput = {
  fullName: "",
  title: "",
  email: "",
  location: "",
  targetRole: "",
  experience: "",
  education: "",
  skills: "",
  projects: "",
  certifications: "",
};

function ResumePage() {
  const { id } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate({ from: Route.fullPath });
  const [notices, setNotices] = useState<string[]>([]);
  const query = useQuery({ ...documentOptions(id ?? ""), enabled: Boolean(id && user) });
  const document: SavedDocument | undefined = id ? query.data : undefined;
  const saved = document?.kind === "resume" ? document : null;
  const startNew = () => {
    clearDraft("resume");
    setNotices([]);
    void navigate({ search: {} });
  };

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-semibold">Resume Studio</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Add your details, then review and edit the result. Claims that cannot be traced to
              what you wrote are removed.
            </p>
          </div>
          {id && (
            <button type="button" onClick={startNew} className="btn-ghost text-sm">
              <Plus className="h-4 w-4" /> New resume
            </button>
          )}
        </div>
        <SignInNotice action="Generating" />
        {id && !saved ? (
          <div className="grid min-h-60 place-items-center border-y border-border text-sm">
            {query.error || document ? (
              <p role="alert" className="text-destructive">
                {query.error?.message ?? "This document is not a resume."}
              </p>
            ) : !user && !loading ? (
              <p className="text-muted-foreground">Sign in to open this resume.</p>
            ) : (
              <p className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Opening your resume…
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
          kind="resume"
          to="/resume"
          title="Your resumes"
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
  saved: SavedResume | null;
  notices: string[];
  onGenerated: (id: string, notices: string[]) => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const generate = useServerFn(generateResume);
  const update = useServerFn(updateDocument);
  const [draft, setDraft] = useDraft<ResumeInput>("resume", EMPTY);
  const [reopened, setReopened] = useState<ResumeInput | null>(saved?.input ?? null);
  const [editing, setEditing] = useState(false);
  const form = reopened ?? draft;
  const setForm = (change: Partial<ResumeInput>) =>
    reopened ? setReopened({ ...reopened, ...change }) : setDraft((now) => ({ ...now, ...change }));
  const field = (key: keyof ResumeInput) => ({
    value: form[key],
    onChange: (value: string) => setForm({ [key]: value }),
  });

  const create = useMutation({
    mutationFn: () => generate({ data: form }),
    onSuccess: async (result) => {
      await qc.invalidateQueries({ queryKey: ["documents", "resume"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
      onGenerated(result.id, result.notices);
    },
  });
  const save = useMutation({
    mutationFn: (value: Pick<SavedResume, "title" | "content"> & { details: Details }) =>
      update({ data: { kind: "resume", id: saved!.id, ...value } }),
    onSuccess: async (_, value) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["document", saved!.id] }),
        qc.invalidateQueries({ queryKey: ["documents", "resume"] }),
      ]);
      setReopened((now) => (now ? { ...now, ...value.details } : now));
      setEditing(false);
    },
  });

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.1fr]">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (user && !create.isPending) create.mutate();
        }}
        className="glass space-y-4 rounded-lg p-6"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Full name *"
            {...field("fullName")}
            placeholder="Jane Doe"
            required
            maxLength={120}
            autoComplete="name"
          />
          <TextField
            label="Current title"
            {...field("title")}
            placeholder="Senior Engineer"
            maxLength={200}
          />
          <TextField
            label="Email"
            {...field("email")}
            type="email"
            placeholder="jane@example.com"
            maxLength={200}
            autoComplete="email"
          />
          <TextField
            label="Location"
            {...field("location")}
            placeholder="Berlin, DE"
            maxLength={200}
          />
        </div>
        <TextField
          label="Target role"
          {...field("targetRole")}
          placeholder="Staff Frontend Engineer"
          maxLength={200}
        />
        <CvUpload
          label="Fill Experience from a PDF, DOCX or TXT resume"
          maxLength={20_000}
          onText={(experience) => setForm({ experience })}
        />
        <TextAreaField
          label="Experience (raw notes or a full resume)"
          {...field("experience")}
          placeholder="Acme Corp, 2021–now, built dashboards, led migration to React..."
          rows={6}
          maxLength={20_000}
        />
        <TextAreaField
          label="Education"
          {...field("education")}
          placeholder="BSc CS, TU Munich, 2018"
          rows={2}
          maxLength={4000}
        />
        <TextAreaField
          label="Skills"
          {...field("skills")}
          placeholder="TypeScript, React, AWS, leadership"
          rows={2}
          maxLength={3000}
        />
        <TextAreaField
          label="Projects"
          {...field("projects")}
          placeholder="Open-source CLI for X..."
          rows={3}
          maxLength={6000}
        />
        <TextAreaField
          label="Certifications"
          {...field("certifications")}
          placeholder="AWS Certified Cloud Practitioner, 2024"
          rows={2}
          maxLength={2000}
        />
        <button
          type="submit"
          disabled={!user || create.isPending || !form.fullName.trim()}
          className="btn-primary hover:btn-primary-hover w-full disabled:opacity-50"
        >
          {create.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {create.isPending
            ? "Generating..."
            : saved
              ? "Generate a new version"
              : "Generate resume"}
        </button>
        {create.error && (
          <p role="alert" className="text-sm text-destructive">
            {create.error.message}
          </p>
        )}
      </form>

      <section
        className="glass-strong rounded-lg p-4 sm:p-6"
        aria-label="Resume preview"
        aria-live="polite"
      >
        {create.isPending ? (
          <div className="grid min-h-[400px] place-items-center text-muted-foreground">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Crafting your resume...
            </div>
          </div>
        ) : !saved ? (
          <article className="min-h-[400px] rounded-md bg-white p-8 text-slate-900">
            <h2 className="text-2xl font-bold">{form.fullName || "Your name"}</h2>
            <p className="text-sm text-slate-600">
              {[form.title, form.email, form.location].filter(Boolean).join(" · ") ||
                "Title · Email · Location"}
            </p>
            <p className="mt-8 border-t border-slate-200 pt-6 text-sm text-slate-600">
              Your structured resume appears here once you generate it. Your header updates as you
              type.
            </p>
          </article>
        ) : editing ? (
          <ResumeEditor
            initial={{ title: saved.title, details: saved.input, content: saved.content }}
            pending={save.isPending}
            error={save.error}
            onSave={({ title, content, details }) => save.mutate({ title, content, details })}
            onCancel={() => {
              save.reset();
              setEditing(false);
            }}
          />
        ) : (
          <>
            <Notices items={notices} />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Saved to your account. Read it through before you send it, or{" "}
                <Link to="/ats" className="text-primary underline">
                  check it against a job
                </Link>
                .
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="btn-ghost text-xs"
                >
                  <Pencil className="h-3 w-3" /> Edit
                </button>
                <button type="button" onClick={() => window.print()} className="btn-ghost text-xs">
                  <Download className="h-3 w-3" /> Print / PDF
                </button>
              </div>
            </div>
            <ResumeView details={saved.input} content={saved.content} />
          </>
        )}
      </section>
    </div>
  );
}

type Details = React.ComponentProps<typeof ResumeView>["details"];
