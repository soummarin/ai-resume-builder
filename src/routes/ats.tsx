import { pageHead } from "@/lib/http/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Nav } from "@/components/layout/Nav";
import { CvUpload } from "@/features/documents/CvUpload";
import { SignInNotice } from "@/features/auth/SignInNotice";
import { useAuth } from "@/features/auth/auth-context";
import { useDraft } from "@/lib/drafts";
import { analyzeATS } from "@/features/analyses/analyses.functions";
import { Loader2, Target, CheckCircle2, XCircle, Lightbulb } from "lucide-react";

export const Route = createFileRoute("/ats")({
  head: () =>
    pageHead(
      "ATS Analyzer",
      "Estimate how closely your resume aligns with a specific job description and review suggested improvements.",
    ),
  component: AtsPage,
});

const EMPTY = { resume: "", jd: "" };

function AtsPage() {
  const fn = useServerFn(analyzeATS);
  const { user } = useAuth();
  const qc = useQueryClient();
  const [{ resume, jd }, setForm] = useDraft("ats", EMPTY);
  const setResume = (text: string) => setForm((now) => ({ ...now, resume: text }));
  const setJd = (text: string) => setForm((now) => ({ ...now, jd: text }));
  const mut = useMutation({
    mutationFn: () => fn({ data: { resume, jobDescription: jd } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["analyses"] }),
  });

  return (
    <div className="min-h-screen">
      <Nav />
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-8">
          <h1 className="text-4xl font-semibold">ATS Analyzer</h1>
          <p className="mt-2 text-muted-foreground">
            Compare your resume with a job description. The score estimates textual alignment, not
            ATS acceptance or hiring outcomes.
          </p>
        </div>

        <SignInNotice action="Analyzing" />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="glass rounded-lg p-5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="ats-resume" className="text-sm font-medium">
                Your resume
              </label>
              <CvUpload onText={setResume} maxLength={20_000} />
            </div>
            <textarea
              id="ats-resume"
              value={resume}
              onChange={(e) => setResume(e.target.value)}
              maxLength={20_000}
              rows={14}
              placeholder="Paste your CV plain text..."
              className="mt-2 w-full rounded-lg border border-border bg-secondary p-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <div className="glass rounded-lg p-5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="ats-jd" className="text-sm font-medium">
                Job description
              </label>
              <CvUpload onText={setJd} maxLength={15_000} label="Upload a file" />
            </div>
            <textarea
              id="ats-jd"
              value={jd}
              onChange={(e) => setJd(e.target.value)}
              maxLength={15_000}
              rows={14}
              placeholder="Paste the job description here..."
              className="mt-2 w-full rounded-lg border border-border bg-secondary p-3 text-sm outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            onClick={() => mut.mutate()}
            disabled={mut.isPending || !user || resume.trim().length < 50 || jd.trim().length < 30}
            className="btn-primary hover:btn-primary-hover disabled:opacity-50"
          >
            {mut.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Target className="h-4 w-4" />
            )}
            {mut.isPending ? "Analyzing..." : "Analyze alignment"}
          </button>
          {mut.error && (
            <span role="alert" className="text-sm text-destructive">
              {(mut.error as Error).message}
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {resume.trim().length < 50 || jd.trim().length < 30
              ? "Add at least 50 characters of resume and 30 of job description."
              : `${resume.length.toLocaleString("en")} + ${jd.length.toLocaleString("en")} characters`}
          </span>
        </div>

        <div aria-live="polite">
          {mut.data ? (
            <Results data={mut.data} />
          ) : (
            !mut.isPending && (
              <p className="mt-8 border-y border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                Results appear here after a completed analysis. No score is shown before then.
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
}

type ATSResult = Awaited<ReturnType<typeof analyzeATS>>;

function Results({ data }: { data: ATSResult }) {
  const score = Math.round(data.overallScore);
  const color = score >= 85 ? "text-success" : score >= 65 ? "text-primary" : "text-warning";
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
      <div className="glass-strong rounded-lg p-6 text-center">
        <div className="text-xs text-muted-foreground">Estimated alignment</div>
        <div className={`mt-2 text-6xl font-semibold ${color}`}>{score}</div>
        <div className="mt-1 text-xs text-muted-foreground">
          out of 100 · with this job description
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Not a guarantee of ATS acceptance or hiring outcome.
        </p>
        <p className="mt-4 text-sm">{data.verdict}</p>
        <div className="mt-5 space-y-2 text-left">
          <Bar label="Keyword match · 50%" value={data.breakdown.keywordMatch} />
          <Bar label="Experience relevance · 30%" value={data.breakdown.experienceRelevance} />
          <Bar label="Readable structure · 20%" value={data.breakdown.structure} />
        </div>
        <p className="mt-4 text-left text-xs leading-5 text-muted-foreground">
          Keywords and structure are checked by fixed rules. Experience relevance is judged by AI.
          Saved in{" "}
          <Link to="/reports" className="text-primary underline">
            Reports
          </Link>
          .
        </p>
      </div>

      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <KeywordCard
            title={
              data.breakdown.keywordMatch === null
                ? "Matched keywords"
                : `Matched keywords · ${data.breakdown.keywordMatch}% coverage`
            }
            items={data.matchedKeywords}
            tone="ok"
          />
          <KeywordCard title="Missing keywords" items={data.missingKeywords} tone="bad" />
        </div>
        <StructureCard checks={data.structureChecks} />
        <BulletCard
          icon={<CheckCircle2 className="h-4 w-4 text-success" />}
          title="Strengths"
          items={data.strengths}
        />
        <BulletCard
          icon={<XCircle className="h-4 w-4 text-warning" />}
          title="Weaknesses"
          items={data.weaknesses}
        />
        <BulletCard
          icon={<Lightbulb className="h-4 w-4 text-primary" />}
          title="Recommendations"
          items={data.recommendations}
        />
      </div>
    </div>
  );
}

function Bar({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold">{value === null ? "Not scored" : `${value}%`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-background" aria-hidden>
        <div className="h-full rounded-full bg-primary" style={{ width: `${value ?? 0}%` }} />
      </div>
    </div>
  );
}

function StructureCard({ checks }: { checks: ATSResult["structureChecks"] }) {
  return (
    <div className="glass rounded-lg p-5">
      <h3 className="mb-3 text-sm font-semibold">Structure checks</h3>
      <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {checks.map((check) => (
          <li key={check.label} className="flex gap-2">
            {check.passed ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-label="Passed" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-label="To improve" />
            )}
            <span>
              {check.label}
              {!check.passed && (
                <span className="block text-xs text-muted-foreground">{check.advice}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function KeywordCard({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "ok" | "bad";
}) {
  return (
    <div className="glass rounded-lg p-4">
      <div className="mb-2 text-xs font-medium text-muted-foreground">{title}</div>
      <div className="flex flex-wrap gap-1.5">
        {items?.length ? (
          items.map((k) => (
            <span
              key={k}
              className={`rounded-md border px-2 py-0.5 text-xs ${tone === "ok" ? "border-success/40 bg-success/10 text-success" : "border-warning/40 bg-warning/10 text-warning"}`}
            >
              {k}
            </span>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">None</span>
        )}
      </div>
    </div>
  );
}

function BulletCard({
  icon,
  title,
  items,
}: {
  icon: React.ReactNode;
  title: string;
  items: string[];
}) {
  return (
    <div className="glass rounded-lg p-5">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        {icon} {title}
      </div>
      <ul className="space-y-1.5 text-sm text-muted-foreground">
        {items?.map((s, i) => (
          <li key={i} className="leading-relaxed">
            • {s}
          </li>
        ))}
      </ul>
    </div>
  );
}
