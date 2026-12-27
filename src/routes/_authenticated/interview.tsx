import { pageHead } from "@/lib/http/page-head";
import { Nav } from "@/components/layout/Nav";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { idSearch } from "@/lib/http/search";
import { useState } from "react";
import {
  deleteInterview,
  getInterview,
  gradeInterview,
  saveInterviewAnswers,
  startInterview,
} from "@/features/interview/interview.functions";
import { interviewOptions, interviewsOptions } from "@/lib/queries";
import { ConfirmButton } from "@/components/shared/ConfirmButton";
import { Loader2, Sparkles, ChevronRight, Trash2, Trophy, Lightbulb } from "lucide-react";

export const Route = createFileRoute("/_authenticated/interview")({
  head: () =>
    pageHead(
      "Interview Practice",
      "Practice role-specific interview questions and review feedback on your answers.",
    ),
  validateSearch: idSearch,
  component: InterviewPage,
});

type Level = "intern" | "junior" | "mid" | "senior" | "lead";
type Focus = "mixed" | "behavioral" | "technical" | "system_design";

type Session = Awaited<ReturnType<typeof getInterview>>;

function InterviewPage() {
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const query = useQuery({ ...interviewOptions(id ?? ""), enabled: Boolean(id) });
  const open = (next?: string) =>
    void navigate({ search: next ? { id: next } : {}, resetScroll: true });

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
        <header className="mb-8">
          <p className="mb-2 text-xs font-medium uppercase tracking-widest text-accent">
            Practice workspace
          </p>
          <h1 className="text-3xl font-semibold sm:text-4xl">Interview Practice</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            Answer role-specific questions, then review structured feedback on the answers you
            submit.
          </p>
        </header>

        {id ? (
          query.data ? (
            <SessionView key={id} session={query.data} onNew={() => open()} />
          ) : (
            <div className="grid min-h-60 place-items-center gap-4 border-y border-border text-sm">
              {query.error ? (
                <div className="text-center">
                  <p role="alert" className="text-destructive">
                    {query.error.message}
                  </p>
                  <button type="button" onClick={() => open()} className="btn-ghost mt-4 text-sm">
                    Start a new session
                  </button>
                </div>
              ) : (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Opening your session…
                </p>
              )}
            </div>
          )
        ) : (
          <>
            <SetupForm onStarted={open} />
            <PastSessions />
          </>
        )}
      </main>
    </div>
  );
}

function SetupForm({ onStarted }: { onStarted: (id: string) => void }) {
  const startFn = useServerFn(startInterview);
  const qc = useQueryClient();
  const [role, setRole] = useState("");
  const [level, setLevel] = useState<Level>("mid");
  const [focus, setFocus] = useState<Focus>("mixed");
  const startM = useMutation({
    mutationFn: () => startFn({ data: { role, level, focus } }),
    onSuccess: ({ id }) => {
      void qc.invalidateQueries({ queryKey: ["interviews"] });
      onStarted(id);
    },
  });
  return (
    <form
      className="glass rounded-lg p-5 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (role.trim() && !startM.isPending) startM.mutate();
      }}
    >
      <h2 className="mb-5 text-sm font-semibold">Configure your session</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm sm:col-span-3">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Role</span>
          <input
            value={role}
            onChange={(event) => setRole(event.target.value)}
            required
            maxLength={200}
            placeholder="Senior Frontend Engineer"
            className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </label>
        <Select
          label="Level"
          value={level}
          onChange={(value) => setLevel(value as Level)}
          options={["intern", "junior", "mid", "senior", "lead"]}
        />
        <Select
          label="Focus"
          value={focus}
          onChange={(value) => setFocus(value as Focus)}
          options={["mixed", "behavioral", "technical", "system_design"]}
        />
        <div className="flex items-end">
          <button
            type="submit"
            disabled={!role.trim() || startM.isPending}
            className="btn-primary hover:btn-primary-hover w-full text-sm disabled:opacity-50"
          >
            {startM.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {startM.isPending ? "Preparing questions…" : "Start interview"}
          </button>
        </div>
      </div>
      {startM.error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {(startM.error as Error).message}
        </p>
      )}
    </form>
  );
}

function PastSessions() {
  const qc = useQueryClient();
  const remove = useServerFn(deleteInterview);
  const { data, error, isPending } = useQuery(interviewsOptions);
  return (
    <section className="mt-10 border-t border-border pt-6" aria-label="Your sessions">
      <h2 className="text-lg font-semibold">Your sessions</h2>
      {isPending ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : error ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error.message}
        </p>
      ) : !data.length ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No sessions yet. Your questions, answers and feedback are saved here.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {data.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-3">
              <Link
                to="/interview"
                search={{ id: item.id }}
                className="min-w-0 flex-1 hover:text-primary"
              >
                <span className="block truncate text-sm font-medium">{item.role}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {[item.level, item.focus?.replace("_", " ")].filter(Boolean).join(" · ")} ·{" "}
                  {new Date(item.created_at).toLocaleDateString("en", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </Link>
              <span className="shrink-0 text-sm text-primary">
                {item.score === null ? "In progress" : `${item.score}/100`}
              </span>
              <ConfirmButton
                trigger={
                  <button
                    type="button"
                    aria-label={`Delete ${item.role} session`}
                    className="rounded p-2 text-muted-foreground hover:bg-secondary hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                }
                title="Delete this session?"
                description="Its questions, your answers and the feedback will be permanently deleted."
                onConfirm={async () => {
                  await remove({ data: { id: item.id } });
                  qc.removeQueries({ queryKey: ["interview", item.id] });
                  await qc.invalidateQueries({ queryKey: ["interviews"] });
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SessionView({ session, onNew }: { session: Session; onNew: () => void }) {
  const gradeFn = useServerFn(gradeInterview);
  const saveFn = useServerFn(saveInterviewAnswers);
  const qc = useQueryClient();
  const [answers, setAnswers] = useState(session.answers);
  const [step, setStep] = useState(() => {
    const next = session.answers.findIndex((answer) => !answer.trim());
    return next === -1 ? 0 : next;
  });
  const saveM = useMutation({
    mutationFn: (next: string[]) => saveFn({ data: { id: session.id, answers: next } }),
    onSuccess: (_, next) =>
      qc.setQueryData(interviewOptions(session.id).queryKey, (now) =>
        now ? { ...now, answers: next } : now,
      ),
  });
  const gradeM = useMutation({
    mutationFn: () => gradeFn({ data: { id: session.id, answers } }),
    onSuccess: (feedback) => {
      qc.setQueryData(interviewOptions(session.id).queryKey, (now) =>
        now ? { ...now, answers, feedback } : now,
      );
      void qc.invalidateQueries({ queryKey: ["interviews"] });
    },
  });
  const feedback = session.feedback;
  const total = session.questions.length;
  const question = session.questions[step];
  const persist = () => {
    if (answers.some((answer, index) => answer !== session.answers[index])) saveM.mutate(answers);
  };
  const goTo = (next: number) => {
    setStep(next);
    persist();
  };

  if (!question)
    return (
      <p role="alert" className="text-sm text-destructive">
        This session has no questions.
      </p>
    );
  return (
    <>
      {!feedback && (
        <section
          className="glass rounded-lg p-5 sm:p-6"
          aria-label={`Interview question ${step + 1} of ${total}`}
        >
          <div className="mb-5 flex items-center justify-between gap-4">
            <p className="text-xs text-muted-foreground">
              Question {step + 1} of {total}
            </p>
            <div
              className="h-1.5 w-32 overflow-hidden rounded-full bg-secondary"
              role="progressbar"
              aria-label="Interview progress"
              aria-valuemin={1}
              aria-valuemax={total}
              aria-valuenow={step + 1}
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${((step + 1) / total) * 100}%` }}
              />
            </div>
          </div>
          <h2 className="max-w-3xl text-xl font-semibold leading-7">{question.q}</h2>
          <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-muted-foreground">
            <Lightbulb className="mt-1 h-4 w-4 shrink-0 text-accent" />
            {question.tip}
          </p>
          <label className="mt-5 block text-sm">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Your answer
            </span>
            <textarea
              value={answers[step] ?? ""}
              maxLength={5000}
              onChange={(event) => {
                const next = [...answers];
                next[step] = event.target.value;
                setAnswers(next);
              }}
              rows={9}
              onBlur={persist}
              placeholder="Structure your answer with context, your actions, and the result…"
              className="w-full rounded-md border border-border bg-secondary p-3 text-sm leading-6 outline-none focus:border-primary"
            />
          </label>
          <div className="mt-5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => goTo(Math.max(0, step - 1))}
              disabled={step === 0 || gradeM.isPending}
              className="btn-ghost text-sm disabled:opacity-50"
            >
              Previous
            </button>
            {step < total - 1 ? (
              <button
                type="button"
                onClick={() => goTo(step + 1)}
                className="btn-primary hover:btn-primary-hover text-sm"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => gradeM.mutate()}
                disabled={gradeM.isPending || !answers.some((answer) => answer.trim())}
                className="btn-primary hover:btn-primary-hover text-sm disabled:opacity-50"
              >
                {gradeM.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trophy className="h-4 w-4" />
                )}
                {gradeM.isPending ? "Reviewing answers…" : "Get feedback"}
              </button>
            )}
          </div>
          <p className="mt-4 text-xs text-muted-foreground" role="status">
            {saveM.error
              ? saveM.error.message
              : saveM.isPending
                ? "Saving…"
                : "Your answers are saved as you go. Unanswered questions count as 0."}
          </p>
          {gradeM.error && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {(gradeM.error as Error).message}
            </p>
          )}
        </section>
      )}

      {feedback && (
        <div className="space-y-6" aria-live="polite">
          <section className="glass-strong rounded-lg p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Overall feedback score</p>
                <p className="mt-1 text-5xl font-semibold text-primary">
                  {feedback.overallScore}
                  <span className="text-xl text-muted-foreground">/100</span>
                </p>
              </div>
              <Trophy className="h-10 w-10 text-accent" />
            </div>
            <p className="mt-5 text-sm leading-6">{feedback.summary}</p>
            <div className="mt-5 border-t border-border pt-5">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Next steps
              </h2>
              <ul className="space-y-2 text-sm leading-6">
                {feedback.nextSteps.map((nextStep, index) => (
                  <li key={`${index}-${nextStep}`} className="flex gap-2">
                    <span className="text-primary" aria-hidden>
                      →
                    </span>
                    {nextStep}
                  </li>
                ))}
              </ul>
            </div>
          </section>
          {feedback.perQuestion.map((review, index) => (
            <section key={index} className="glass rounded-lg p-5">
              <div className="mb-3 flex items-start justify-between gap-4">
                <h2 className="text-sm font-semibold leading-6">
                  Q{index + 1}: {session.questions[index]?.q ?? `Question ${index + 1}`}
                </h2>
                <span className="shrink-0 rounded-md bg-secondary px-3 py-1 text-xs font-medium text-primary">
                  {review.score}/100
                </span>
              </div>
              <p className="text-sm leading-6 text-muted-foreground">{review.feedback}</p>
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-medium text-success">Strengths</h3>
                  <ul className="mt-2 space-y-1.5 text-xs leading-5">
                    {review.strengths.map((strength, itemIndex) => (
                      <li key={itemIndex}>+ {strength}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-medium text-warning">Improvements</h3>
                  <ul className="mt-2 space-y-1.5 text-xs leading-5">
                    {review.improvements.map((improvement, itemIndex) => (
                      <li key={itemIndex}>· {improvement}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ))}
          <button type="button" onClick={onNew} className="btn-ghost text-sm">
            Start a new session
          </button>
        </div>
      )}
    </>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm capitalize outline-none focus:border-primary"
      >
        {options.map((option) => (
          <option key={option} value={option} className="bg-background">
            {option.replace("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
}
