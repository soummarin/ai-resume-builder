import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Onboarding } from "@/features/account/Onboarding";
import { WorkspacePage, EmptyState } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";
import { FileText, Target, Briefcase, GraduationCap, ArrowRight, Plus } from "lucide-react";
import { analysesOptions, applicationsOptions, profileOptions } from "@/lib/queries";
import { pageHead } from "@/lib/http/page-head";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () =>
    pageHead(
      "Overview",
      "Your career workspace: recent analyses, skills reviews, and application progress.",
    ),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(profileOptions),
      context.queryClient.ensureQueryData(analysesOptions),
      context.queryClient.ensureQueryData(applicationsOptions),
    ]),
  component: Dashboard,
});
const tools = [
  {
    title: "Resume Studio",
    description: "Build and refine your resume",
    to: "/resume",
    icon: FileText,
  },
  {
    title: "ATS Analyzer",
    description: "Compare with a job description",
    to: "/ats",
    icon: Target,
  },
  {
    title: "Job Matching",
    description: "Review an opportunity's requirements",
    to: "/job-matching",
    icon: Briefcase,
  },
  {
    title: "Skills Analysis",
    description: "Plan your next learning priorities",
    to: "/skills",
    icon: GraduationCap,
  },
] as const;
function Dashboard() {
  const { data: me } = useSuspenseQuery(profileOptions);
  const { data: analyses } = useSuspenseQuery(analysesOptions);
  const { data: apps } = useSuspenseQuery(applicationsOptions);
  const profile = me.profile;
  // Decided once, so a background refresh cannot close the dialog on its result step.
  const [onboarding, setOnboarding] = useState(Boolean(profile && !profile.onboarded_at));
  const recent = analyses.slice(0, 5);
  const usage = me.usage;
  const stages = [
    { id: "saved", label: "Saved" },
    { id: "applied", label: "Applied" },
    { id: "interview", label: "Interview" },
    { id: "assessment", label: "Assessment" },
    { id: "offer", label: "Offer" },
    { id: "rejected", label: "Rejected" },
    { id: "withdrawn", label: "Withdrawn" },
  ];
  return (
    <WorkspacePage
      title={profile?.display_name ? `Welcome back, ${profile.display_name}` : "Welcome back"}
      description="Your experience, your opportunities, and your next steps — together in one workspace."
      action={
        <Button asChild>
          <Link to="/ats">
            <Plus />
            New analysis
          </Link>
        </Button>
      }
    >
      {onboarding && (
        <Onboarding defaultName={profile?.display_name ?? ""} onDone={() => setOnboarding(false)} />
      )}
      <div className="mb-10 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tools.map((tool) => (
          <Link
            to={tool.to}
            key={tool.to}
            className="group rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary"
          >
            <div className="flex items-center justify-between">
              <tool.icon className="h-5 w-5 text-primary" />
              <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
            </div>
            <h2 className="mt-5 text-sm font-semibold">{tool.title}</h2>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{tool.description}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-10 xl:grid-cols-[1.3fr_1fr]">
        <section>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent analyses</h2>
            <Button asChild variant="link" size="sm">
              <Link to="/reports">
                All reports
                <ArrowRight />
              </Link>
            </Button>
          </div>
          {recent.length ? (
            <ul className="divide-y divide-border border-y border-border">
              {recent.map((row) => (
                <li key={row.id}>
                  <Link
                    to="/reports"
                    search={{ id: row.id }}
                    className="flex items-center justify-between gap-4 py-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{row.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {row.kind === "ats"
                          ? "ATS analysis"
                          : row.kind === "job_match"
                            ? "Job match"
                            : "Skills analysis"}{" "}
                        ·{" "}
                        {new Date(row.created_at).toLocaleDateString("en", {
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                    {row.score !== null && (
                      <span className="shrink-0 text-sm font-semibold text-primary">
                        {row.score}
                        <span className="font-normal text-muted-foreground">/100</span>
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Your first analysis starts here"
              description="Check your resume or compare a job posting to build your analysis history."
            />
          )}
          <div className="mt-7 grid gap-6 sm:grid-cols-2">
            <div className="border-t border-border pt-5">
              <h3 className="text-sm font-semibold">Resume activity</h3>
              <p className="mt-3 text-2xl font-semibold text-primary">{usage["resume"] ?? 0}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Resume generation requests this month
              </p>
              <Button asChild variant="link" className="mt-3 h-auto p-0">
                <Link to="/resume">
                  Open Resume Studio
                  <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className="border-t border-border pt-5">
              <h3 className="text-sm font-semibold">Skills overview</h3>
              <p className="mt-3 text-sm text-muted-foreground">
                {analyses.some((row) => row.kind === "skills")
                  ? "Your skills review is ready in Reports."
                  : "No skills review yet."}
              </p>
              <Button asChild variant="link" className="mt-3 h-auto p-0">
                <Link to="/skills">
                  Review skills
                  <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </section>
        <section>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Application progress</h2>
            <Button asChild variant="link" size="sm">
              <Link to="/applications">
                Tracker
                <ArrowRight />
              </Link>
            </Button>
          </div>
          {apps.length ? (
            <>
              <div className="mb-6 space-y-3">
                {stages.map((stage) => {
                  const count = apps.filter((app) => app.status === stage.id).length;
                  return (
                    <div key={stage.id}>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="text-muted-foreground">{stage.label}</span>
                        <span>{count}</span>
                      </div>
                      <meter
                        className="h-2 w-full"
                        min={0}
                        max={apps.length}
                        value={count}
                        aria-label={`${stage.label} applications`}
                      >
                        {count} of {apps.length}
                      </meter>
                    </div>
                  );
                })}
              </div>
              <h3 className="mb-3 text-sm font-medium">Recent opportunities</h3>
              <ul className="divide-y divide-border">
                {apps.slice(0, 4).map((app) => (
                  <li key={app.id} className="py-3">
                    <p className="text-sm font-medium">{app.role}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {app.company} · {app.status}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState
              title="No tracked applications yet"
              description="Save an opportunity to see your pipeline take shape."
            >
              <Button asChild variant="outline">
                <Link to="/applications">
                  <Plus />
                  Add an application
                </Link>
              </Button>
            </EmptyState>
          )}
        </section>
      </div>
    </WorkspacePage>
  );
}
