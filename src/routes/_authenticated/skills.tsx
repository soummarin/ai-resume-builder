import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { GraduationCap, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CvUpload } from "@/features/documents/CvUpload";
import { WorkspacePage, EmptyState, ResultList } from "@/components/layout/Page";
import { runSkillsAnalysis } from "@/features/analyses/analyses.functions";
import { pageHead } from "@/lib/http/page-head";

export const Route = createFileRoute("/_authenticated/skills")({
  head: () =>
    pageHead(
      "Skills Analysis",
      "Review demonstrated skills, missing evidence, and practical learning priorities for your target role.",
    ),
  component: Skills,
});
function Skills() {
  const run = useServerFn(runSkillsAnalysis);
  const qc = useQueryClient();
  const [targetRole, setTargetRole] = useState("");
  const [skills, setSkills] = useState("");
  const mutation = useMutation({
    mutationFn: () => run({ data: { targetRole, skills } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["analyses"] }),
  });
  return (
    <WorkspacePage
      title="Skills Analysis"
      description="Understand the skills you demonstrate and choose what to develop for your next role."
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
            <label htmlFor="target-role" className="mb-2 block text-sm font-medium">
              Target role
            </label>
            <Input
              id="target-role"
              required
              minLength={2}
              maxLength={160}
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Data Analyst"
            />
          </div>
          <div>
            <label htmlFor="skills-input" className="mb-2 block text-sm font-medium">
              Your skills and experience
            </label>
            <CvUpload className="mb-2" onText={setSkills} maxLength={20_000} />
            <Textarea
              id="skills-input"
              className="min-h-80"
              required
              minLength={30}
              maxLength={20000}
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="Include skills, examples of how you used them, projects, and qualifications…"
            />
          </div>
          {mutation.error && (
            <p role="alert" className="text-sm text-destructive">
              {mutation.error.message}
            </p>
          )}
          <Button
            type="submit"
            disabled={
              mutation.isPending || targetRole.trim().length < 2 || skills.trim().length < 30
            }
          >
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <GraduationCap />}
            {mutation.isPending ? "Reviewing your skills…" : "Analyze skills"}
          </Button>
        </form>
        <div aria-live="polite">
          {mutation.isPending ? (
            <div className="flex min-h-56 items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Reviewing your experience…
            </div>
          ) : mutation.data ? (
            <>
              <h2 className="mb-3 text-xl font-semibold">Your skills outlook</h2>
              <p className="mb-5 text-sm leading-6 text-muted-foreground">
                {mutation.data.summary}
              </p>
              <ResultList title="Demonstrated skills" items={mutation.data.strongSkills} />
              <ResultList
                title="Skills needing stronger evidence"
                items={mutation.data.developingSkills}
                tone="accent"
              />
              <section className="border-t border-border pt-5">
                <h3 className="mb-4 font-semibold">Learning priorities</h3>
                {mutation.data.gaps.length ? (
                  <ol className="space-y-5">
                    {mutation.data.gaps.map((gap, i) => (
                      <li key={gap.skill} className="flex gap-4">
                        <span className="pt-1 text-xs font-semibold text-accent">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <h4 className="text-sm font-semibold">{gap.skill}</h4>
                          <p className="mt-1 text-sm leading-6 text-muted-foreground">{gap.why}</p>
                          <p className="mt-2 text-sm leading-6">
                            <span className="font-medium text-primary">Next step: </span>
                            {gap.nextStep}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No additional gaps were identified.
                  </p>
                )}
              </section>
            </>
          ) : (
            <EmptyState
              title="A focused plan, grounded in your experience"
              description="Add your skills and a target role to see demonstrated strengths and recommended learning priorities."
            />
          )}
        </div>
      </div>
    </WorkspacePage>
  );
}
