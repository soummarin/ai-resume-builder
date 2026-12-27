import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav } from "@/components/layout/Nav";
import { Logo } from "@/components/brand/Logo";
import { socialMeta } from "@/lib/http/page-head";
import {
  ArrowRight,
  FileText,
  Target,
  Briefcase,
  GraduationCap,
  KanbanSquare,
  MessagesSquare,
  Globe,
  Mail,
  Check,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: socialMeta(
      "CareerForge AI — Resume Studio & Job Alignment Workspace",
      "Write a clear resume, check its alignment with a job description, and track your applications — free.",
    ),
  }),
  component: Landing,
});

const capabilities = [
  {
    icon: FileText,
    title: "Resume Studio",
    desc: "Turn rough notes or an existing CV into a structured, printable resume. You review every line before using it.",
    to: "/resume",
  },
  {
    icon: Target,
    title: "ATS Analyzer",
    desc: "Compare your resume with a specific job description. You get an estimated alignment, missing keywords and concrete edits.",
    to: "/ats",
  },
  {
    icon: Briefcase,
    title: "Job Matching",
    desc: "Paste a posting and compare your experience with its requirements before you spend time applying.",
    to: "/job-matching",
  },
  {
    icon: GraduationCap,
    title: "Skills Analysis",
    desc: "Compare your skills with a target role and get a focused list of gaps to work on next.",
    to: "/skills",
  },
  {
    icon: KanbanSquare,
    title: "Applications Tracker",
    desc: "Keep every application, stage, note and next step in one place.",
    to: "/applications",
  },
  {
    icon: Mail,
    title: "Cover Letters",
    desc: "Draft a tailored cover letter from your resume and the posting, in the tone you choose.",
    to: "/cover-letter",
  },
  {
    icon: MessagesSquare,
    title: "Interview Practice",
    desc: "Answer role-specific questions and get written feedback on each answer.",
    to: "/interview",
  },
  {
    icon: Globe,
    title: "Portfolio Page",
    desc: "Publish a simple public page for your projects, or download it as a standalone HTML file.",
    to: "/portfolio",
  },
] as const;

function Landing() {
  return (
    <div className="min-h-screen">
      <Nav />

      <section className="mx-auto grid max-w-6xl gap-12 px-4 pt-16 pb-20 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Free career workspace
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Prepare stronger applications, one job at a time.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            CareerForge helps you write a clear resume, check how well it aligns with a specific job
            description, and keep track of every application — without guesswork dressed up as
            certainty.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/resume" className="btn-primary hover:btn-primary-hover">
              Open Resume Studio <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/ats" className="btn-ghost hover:bg-secondary">
              Check a resume against a job
            </Link>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {["Free to use", "Print-ready PDF export", "Export or delete your data anytime"].map(
              (t) => (
                <li key={t} className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-primary" /> {t}
                </li>
              ),
            )}
          </ul>
        </div>

        <div
          className="rounded-lg border border-border bg-card p-5"
          aria-label="Example of the ATS Analyzer layout"
        >
          <div className="flex items-center justify-between border-b border-border pb-3 text-sm">
            <span className="font-medium">ATS Analyzer</span>
            <span className="text-xs text-muted-foreground">Layout preview</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-border bg-background p-3">
              <div className="text-xs text-muted-foreground">Your resume</div>
              <div className="mt-2 space-y-1.5">
                {[90, 75, 82, 60].map((w, i) => (
                  <div key={i} className="h-2 rounded bg-secondary" style={{ width: `${w}%` }} />
                ))}
              </div>
            </div>
            <div className="rounded-md border border-border bg-background p-3">
              <div className="text-xs text-muted-foreground">Job description</div>
              <div className="mt-2 space-y-1.5">
                {[70, 88, 55, 80].map((w, i) => (
                  <div key={i} className="h-2 rounded bg-secondary" style={{ width: `${w}%` }} />
                ))}
              </div>
            </div>
          </div>
          <div className="mt-3 rounded-md border border-border bg-background p-3 text-sm">
            <div className="text-xs text-muted-foreground">You receive</div>
            <ul className="mt-2 space-y-1 text-muted-foreground">
              <li>· Estimated alignment with this posting</li>
              <li>· Keywords present and missing</li>
              <li>· Specific, prioritised edits</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="features" className="border-t border-border bg-[var(--background-2)]">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="text-3xl font-semibold tracking-tight">What you can do</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Each tool works on its own. Running one needs a free account, and what you create is
            saved there.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {capabilities.map((c) => (
              <Link
                key={c.title}
                to={c.to}
                className="group rounded-lg border border-border bg-card p-5 transition hover:border-primary/60"
              >
                <c.icon className="h-5 w-5 text-primary" />
                <h3 className="mt-4 font-semibold">{c.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{c.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            [
              "Add your experience",
              "Paste notes or upload your current CV. The AI is told to use only what you provide, and claims it cannot trace back are removed.",
            ],
            [
              "Compare with a real posting",
              "Paste the job description you care about and review where your resume aligns and where it doesn't.",
            ],
            [
              "Apply and follow up",
              "Export your resume, draft a cover letter, and log the application with its next step.",
            ],
          ].map(([t, d], i) => (
            <li key={t} className="border-t border-border pt-5">
              <span className="text-sm font-semibold text-accent">0{i + 1}</span>
              <h3 className="mt-2 font-semibold">{t}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="about" className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 md:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">About the scores</h2>
            <p className="mt-4 text-muted-foreground">
              Alignment scores are estimates produced by an AI model comparing your resume with the
              job description you supply. They are a guide for editing, not a prediction of whether
              an applicant tracking system or recruiter will accept you.
            </p>
          </div>
          <div className="space-y-3">
            <Faq q="Is CareerForge free?" a="Yes. Every tool is free to use with an account." />
            <Faq
              q="What happens to my data?"
              a="Your resumes, analyses and applications are stored in your account, and other users cannot see them. Text you submit to an AI tool is sent to our AI provider to produce the result. Portfolios start as private drafts and are public only while published. You can export or delete everything in Settings."
            />
            <Faq
              q="Will it make things up?"
              a="The AI is instructed to use only the information you provide, and we remove names, numbers and qualifications that do not appear in it. No check is perfect, so always review generated text before sending it to an employer."
            />
            <Faq
              q="Which roles does it support?"
              a="Any role with a written job description — technical, creative, business, healthcare, students and freelancers."
            />
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Logo markClassName="h-7 w-7" />
            <span>© {new Date().getFullYear()}</span>
          </div>
          <nav className="flex flex-wrap gap-5">
            <Link to="/resume" className="hover:text-foreground">
              Resume Studio
            </Link>
            <Link to="/ats" className="hover:text-foreground">
              ATS Analyzer
            </Link>
            <Link to="/cover-letter" className="hover:text-foreground">
              Cover Letters
            </Link>
            <Link to="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-foreground">
              Terms
            </Link>
            <Link to="/auth" className="hover:text-foreground">
              Sign in
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <details className="group rounded-lg border border-border bg-card p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
        {q}
        <span className="text-primary transition group-open:rotate-45" aria-hidden>
          +
        </span>
      </summary>
      <p className="mt-3 text-sm text-muted-foreground">{a}</p>
    </details>
  );
}
