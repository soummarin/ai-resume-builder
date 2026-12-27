import { pageHead } from "@/lib/http/page-head";
import { Nav } from "@/components/layout/Nav";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  createApplication,
  deleteApplication,
  moveApplication,
  STAGES,
  suggestNextActions,
  updateApplication,
  type ApplicationRow,
  type Stage,
} from "@/features/applications/applications.functions";
import { applicationsOptions } from "@/lib/queries";
import { TextAreaField, TextField } from "@/components/shared/fields";
import { ConfirmButton } from "@/components/shared/ConfirmButton";
import { Plus, Trash2, ExternalLink, Loader2, Briefcase, Pencil, Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/applications")({
  head: () =>
    pageHead(
      "Applications Tracker",
      "Organize job opportunities, application stages, and follow-up notes.",
    ),
  component: AppsPage,
});

const STAGE_COLOR: Record<Stage, string> = {
  saved: "bg-secondary text-muted-foreground",
  applied: "bg-primary/10 text-primary",
  interview: "bg-accent/10 text-accent",
  assessment: "bg-accent/10 text-accent",
  offer: "bg-success/10 text-success",
  rejected: "bg-destructive/10 text-destructive",
  withdrawn: "bg-secondary text-muted-foreground",
};

function AppsPage() {
  const qc = useQueryClient();
  const create = useServerFn(createApplication);
  const update = useServerFn(updateApplication);
  const del = useServerFn(deleteApplication);

  const move = useServerFn(moveApplication);

  const q = useQuery(applicationsOptions);
  /** The application in the form: a saved one, "new", or none. */
  const [editing, setEditing] = useState<ApplicationRow | "new" | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["apps"] });

  const saveM = useMutation({
    mutationFn: (form: FormValues) =>
      editing && editing !== "new"
        ? update({ data: { ...form, id: editing.id } })
        : create({ data: form }),
    onSuccess: async () => {
      await refresh();
      setEditing(null);
    },
  });
  const moveM = useMutation({
    mutationFn: (data: { id: string; status: Stage }) => move({ data }),
    onSettled: refresh,
  });
  const edit = (next: ApplicationRow | "new" | null) => {
    saveM.reset();
    setEditing(next);
  };

  const grouped = STAGES.map((s) => ({
    stage: s,
    items: (q.data ?? []).filter((a) => a.status === s),
  }));

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-7xl px-4 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-md bg-secondary">
              <Briefcase className="h-5 w-5 text-primary" />
            </span>
            <div>
              <h1 className="text-3xl font-semibold">Applications Tracker</h1>
              <p className="text-sm text-muted-foreground">
                Track every role, stage, and next action.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => edit("new")}
            className="btn-primary hover:btn-primary-hover text-sm"
          >
            <Plus className="h-4 w-4" /> Add application
          </button>
        </div>

        {editing && (
          <ApplicationForm
            key={editing === "new" ? "new" : editing.id}
            initial={editing === "new" ? null : editing}
            onCancel={() => edit(null)}
            onSubmit={(form) => saveM.mutate(form)}
            pending={saveM.isPending}
            error={saveM.error}
          />
        )}
        {moveM.error && (
          <p role="alert" className="mb-4 text-sm text-destructive">
            {moveM.error.message}
          </p>
        )}
        {(q.data?.length ?? 0) > 0 && <NextActions />}

        {q.isLoading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : q.error ? (
          <div className="border-y border-border py-10 text-center text-sm">
            <p role="alert" className="text-destructive">
              {q.error.message}
            </p>
            <button type="button" onClick={() => void q.refetch()} className="btn-ghost mt-4">
              Try again
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {grouped.map((col) => (
              <div key={col.stage} className="glass rounded-lg p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold capitalize">{col.stage}</h2>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">
                    {col.items.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {col.items.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-md border border-border bg-background p-3 text-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{a.role}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {a.company}
                            {a.location ? ` · ${a.location}` : ""}
                            {a.salary ? ` · ${a.salary}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          {a.job_url && (
                            <a
                              href={a.job_url}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open ${a.role} job posting`}
                              className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              edit(a);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                            aria-label={`Edit ${a.role} at ${a.company}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <ConfirmButton
                            trigger={
                              <button
                                type="button"
                                className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-destructive"
                                aria-label={`Delete ${a.role} at ${a.company}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            }
                            title="Delete this application?"
                            description={`${a.role} at ${a.company}, with its notes, will be permanently deleted.`}
                            onConfirm={async () => {
                              await del({ data: { id: a.id } });
                              if (editing !== "new" && editing?.id === a.id) edit(null);
                              await refresh();
                            }}
                          />
                        </div>
                      </div>
                      {(a.applied_at || a.resume_version) && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {a.applied_at ? `Applied ${a.applied_at}` : ""}
                          {a.applied_at && a.resume_version ? " · " : ""}
                          {a.resume_version ? `Resume: ${a.resume_version}` : ""}
                        </p>
                      )}
                      {a.notes && (
                        <p className="mt-2 line-clamp-3 text-xs text-muted-foreground">{a.notes}</p>
                      )}
                      {a.next_action && (
                        <p className="mt-2 rounded-md bg-secondary px-2 py-1 text-xs text-foreground/80">
                          ➜ {a.next_action}
                          {a.next_action_at ? ` · ${a.next_action_at}` : ""}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between">
                        <select
                          value={a.status}
                          aria-label={`Stage for ${a.role}`}
                          disabled={moveM.isPending}
                          onChange={(e) =>
                            moveM.mutate({ id: a.id, status: e.target.value as Stage })
                          }
                          className={`rounded-md px-2 py-0.5 text-xs ${STAGE_COLOR[a.status as Stage]} border border-border outline-none`}
                        >
                          {STAGES.map((s) => (
                            <option key={s} value={s} className="bg-background">
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                  {col.items.length === 0 && <p className="text-xs text-muted-foreground">Empty</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

const URGENCY = {
  high: "bg-destructive/10 text-destructive",
  medium: "bg-accent/10 text-accent",
  low: "bg-secondary text-muted-foreground",
} as const;

/** Runs only when asked, because every suggestion uses one of the user's AI requests. */
function NextActions() {
  const suggest = useServerFn(suggestNextActions);
  const run = useMutation({ mutationFn: () => suggest() });
  return (
    <section className="glass mb-6 rounded-lg p-4 sm:p-5" aria-label="Suggested next actions">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">What should I do next?</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            AI suggestions based on your active applications.
          </p>
        </div>
        <button
          type="button"
          onClick={() => run.mutate()}
          disabled={run.isPending}
          className="btn-ghost text-sm disabled:opacity-50"
        >
          {run.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {run.isPending ? "Thinking…" : run.data ? "Suggest again" : "Suggest next actions"}
        </button>
      </div>
      {run.error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {run.error.message}
        </p>
      )}
      {run.data && !run.isPending && (
        <div className="mt-4 border-t border-border pt-4" aria-live="polite">
          <p className="text-sm leading-6">{run.data.summary}</p>
          <ul className="mt-3 space-y-3">
            {run.data.actions.map((action, index) => (
              <li key={index} className="flex gap-3 text-sm">
                <span
                  className={`h-fit shrink-0 rounded-md px-2 py-0.5 text-xs capitalize ${URGENCY[action.urgency]}`}
                >
                  {action.urgency}
                </span>
                <span>
                  <span className="font-medium">{action.title}</span>
                  <span className="block text-xs text-muted-foreground">{action.about}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                    {action.why}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const TEXT_FIELDS = [
  "company",
  "role",
  "job_url",
  "location",
  "salary",
  "next_action",
  "next_action_at",
  "applied_at",
  "resume_version",
  "notes",
] as const;
type FormValues = Record<(typeof TEXT_FIELDS)[number], string> & { status: Stage };

function ApplicationForm({
  initial,
  onCancel,
  onSubmit,
  pending,
  error,
}: {
  initial: ApplicationRow | null;
  onCancel: () => void;
  onSubmit: (form: FormValues) => void;
  pending: boolean;
  error: Error | null;
}) {
  const [form, setForm] = useState<FormValues>(
    () =>
      ({
        ...Object.fromEntries(TEXT_FIELDS.map((key) => [key, initial?.[key] ?? ""])),
        status: initial?.status ?? "saved",
      }) as FormValues,
  );
  const field = (key: (typeof TEXT_FIELDS)[number]) => ({
    value: form[key],
    onChange: (value: string) => setForm((now) => ({ ...now, [key]: value })),
  });
  return (
    <form
      aria-label={initial ? "Edit application" : "Add application"}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(form);
      }}
      className="glass-strong mb-6 grid gap-3 rounded-lg p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <TextField label="Company" {...field("company")} required maxLength={200} autoFocus />
      <TextField label="Role" {...field("role")} required maxLength={200} />
      <TextField label="Location" {...field("location")} maxLength={200} />
      <label className="block text-sm">
        <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Stage</span>
        <select
          value={form.status}
          onChange={(event) => setForm({ ...form, status: event.target.value as Stage })}
          className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm capitalize outline-none focus:border-primary"
        >
          {STAGES.map((stage) => (
            <option key={stage} value={stage} className="bg-background">
              {stage}
            </option>
          ))}
        </select>
      </label>
      <div className="sm:col-span-2">
        <TextField
          label="Job URL"
          type="url"
          placeholder="https://"
          {...field("job_url")}
          maxLength={500}
        />
      </div>
      <TextField label="Salary" {...field("salary")} maxLength={100} />
      <TextField label="Application date" type="date" {...field("applied_at")} />
      <div className="sm:col-span-2">
        <TextField label="Next action" {...field("next_action")} maxLength={300} />
      </div>
      <TextField label="Next action date" type="date" {...field("next_action_at")} />
      <TextField
        label="Resume version"
        placeholder="e.g. Frontend v2"
        {...field("resume_version")}
        maxLength={200}
      />
      <div className="sm:col-span-2 lg:col-span-4">
        <TextAreaField label="Notes" {...field("notes")} rows={3} maxLength={4000} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2 lg:col-span-4">
          {error.message}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <button
          type="submit"
          disabled={pending}
          className="btn-primary hover:btn-primary-hover text-sm disabled:opacity-50"
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {initial ? "Save changes" : "Save"}
        </button>
        <button type="button" onClick={onCancel} disabled={pending} className="btn-ghost text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
