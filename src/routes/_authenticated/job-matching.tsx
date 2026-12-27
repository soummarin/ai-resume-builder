import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Briefcase, Loader2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CvUpload } from "@/features/documents/CvUpload";
import { WorkspacePage, EmptyState, ResultList } from "@/components/layout/Page";
import { runJobMatch } from "@/features/analyses/analyses.functions";
import { pageHead } from "@/lib/http/page-head";

export const Route = createFileRoute("/_authenticated/job-matching")({
  head: () =>
    pageHead(
      "Job Matching",
      "Compare your experience with a real job posting and review evidence, missing requirements, and next steps.",
    ),
  component: JobMatching,
});
function JobMatching() {
  const run = useServerFn(runJobMatch);
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [profile, setProfile] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const mutation = useMutation({
    mutationFn: () => run({ data: { title, profile, jobDescription } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["analyses"] }),
  });
  return (
    <WorkspacePage
      title="Job Matching"
      description="Compare the evidence in your resume with the requirements of a specific opportunity."
    >
      <div className="grid gap-8 xl:grid-cols-2">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <div>
            <label htmlFor="job-title" className="mb-2 block text-sm font-medium">
              Opportunity name
            </label>
            <Input
              id="job-title"
              value={title}
              maxLength={160}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Frontend Engineer · Acme"
            />
          </div>
          <div>
            <label htmlFor="match-profile" className="mb-2 block text-sm font-medium">
              Resume or professional experience
            </label>
            <CvUpload className="mb-2" onText={setProfile} maxLength={20_000} />
            <Textarea
              id="match-profile"
              className="min-h-56"
              value={profile}
              minLength={50}
              maxLength={20000}
              required
              onChange={(e) => setProfile(e.target.value)}
              placeholder="Paste your experience, projects, education, and skills…"
            />
          </div>
          <div>
            <label htmlFor="match-job" className="mb-2 block text-sm font-medium">
              Job description
            </label>
            <Textarea
              id="match-job"
              className="min-h-56"
              value={jobDescription}
              minLength={30}
              maxLength={15000}
              required
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the requirements and responsibilities…"
            />
          </div>
          {mutation.error && (
            <p role="alert" className="text-sm text-destructive">
              {mutation.error.message}
            </p>
          )}
          <Button
            disabled={
              mutation.isPending || profile.trim().length < 50 || jobDescription.trim().length < 30
            }
            type="submit"
          >
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Briefcase />}
            {mutation.isPending ? "Comparing requirements…" : "Analyze job match"}
            <ArrowRight />
          </Button>
        </form>
        <div aria-live="polite">
          {mutation.isPending ? (
            <div className="flex min-h-56 items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Comparing your experience…
            </div>
          ) : mutation.data ? (
            <>
              <div className="mb-5 flex items-end gap-4 border-b border-border pb-5">
                <span className="text-5xl font-semibold text-primary">
                  {mutation.data.alignment}
                  <span className="text-lg text-muted-foreground">/100</span>
                </span>
                <div>
                  <h2 className="font-semibold">Estimated alignment</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Not a prediction of hiring outcomes
                  </p>
                </div>
              </div>
              <p className="mb-4 text-sm leading-6 text-muted-foreground">
                {mutation.data.summary}
              </p>
              <ResultList
                title="Requirements supported by your experience"
                items={mutation.data.metRequirements}
              />
              <ResultList
                title="Partially supported requirements"
                items={mutation.data.partialRequirements}
                tone="accent"
              />
              <ResultList
                title="Missing evidence"
                items={mutation.data.missingRequirements}
                tone="destructive"
              />
              <ResultList title="Recommended next steps" items={mutation.data.suggestions} />
            </>
          ) : (
            <EmptyState
              title="Your match analysis will appear here"
              description="Add your experience and a job description to compare the requirements. No scores are shown until an analysis is complete."
            />
          )}
        </div>
      </div>
    </WorkspacePage>
  );
}
