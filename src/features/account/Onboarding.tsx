import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, ArrowRight, ArrowLeft, Sparkles, Check } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CvUpload } from "@/features/documents/CvUpload";
import { completeOnboarding, skipOnboarding } from "./onboarding.functions";

type Props = { defaultName?: string; onDone: () => void };

export function Onboarding({ defaultName = "", onDone }: Props) {
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(defaultName);
  const [headline, setHeadline] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [resume, setResume] = useState("");
  const [jd, setJd] = useState("");
  const [result, setResult] = useState<{ overallScore: number; verdict: string } | null>(null);

  const qc = useQueryClient();
  const skip = useServerFn(skipOnboarding);
  const complete = useServerFn(completeOnboarding);

  const submit = useMutation({
    mutationFn: () =>
      complete({ data: { displayName, headline, targetRole, resume, jobDescription: jd } }),
    onSuccess: (first) => {
      setResult(first);
      setStep(3);
      // The profile is refreshed on "Go to dashboard"; doing it now would close this dialog.
      void qc.invalidateQueries({ queryKey: ["analyses"] });
    },
  });
  const finish = () => {
    onDone();
    void qc.invalidateQueries({ queryKey: ["me"] });
  };
  const dismiss = useMutation({ mutationFn: () => skip(), onSuccess: finish });

  const canNext =
    (step === 0 && displayName.trim().length > 0) ||
    (step === 1 && resume.trim().length >= 50) ||
    (step === 2 && jd.trim().length >= 30);

  return (
    <DialogPrimitive.Root open>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="fixed inset-0 z-[100] flex items-end justify-center bg-background p-0 outline-none sm:items-center sm:p-4"
          aria-describedby={undefined}
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            if (step === 3) finish();
            else if (!submit.isPending) dismiss.mutate();
          }}
        >
          <DialogPrimitive.Title className="sr-only">CareerForge onboarding</DialogPrimitive.Title>
          <div className="glass-strong w-full max-w-2xl overflow-hidden rounded-t-lg sm:rounded-lg">
            <div className="border-b border-border p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" /> Welcome — let's estimate your
                first resume alignment
              </div>
              <div className="mt-3 flex gap-1.5">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-secondary"}`}
                  />
                ))}
              </div>
            </div>

            <div className="max-h-[70vh] overflow-y-auto p-5 sm:p-6">
              {step === 0 && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-bold">Tell us about you</h2>
                  <Field label="Full name *">
                    <input
                      className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Jane Doe"
                    />
                  </Field>
                  <Field label="Current title / headline">
                    <input
                      className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="Senior Frontend Engineer"
                    />
                  </Field>
                  <Field label="Target role">
                    <input
                      className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder="Staff Software Engineer"
                    />
                  </Field>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-bold">Your resume</h2>
                  <CvUpload
                    onText={setResume}
                    maxLength={20_000}
                    label="Upload PDF, DOCX, TXT or a photo (or paste below)"
                    className="rounded-lg border border-dashed border-border bg-secondary px-4 py-6 text-center"
                  />
                  <Field label="Resume text (min 50 chars)">
                    <textarea
                      className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary min-h-[180px] resize-y"
                      value={resume}
                      onChange={(e) => setResume(e.target.value)}
                      placeholder="Paste your full resume text here…"
                    />
                  </Field>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-bold">Target job description</h2>
                  <p className="text-sm text-muted-foreground">
                    Paste a job posting you're targeting — we'll match it against your resume.
                  </p>
                  <Field label="Job description (min 30 chars)">
                    <textarea
                      className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary min-h-[200px] resize-y"
                      value={jd}
                      onChange={(e) => setJd(e.target.value)}
                      placeholder="Paste the full job description…"
                    />
                  </Field>
                </div>
              )}

              {step === 3 && result && (
                <div className="space-y-4 text-center">
                  <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-secondary">
                    <Check className="h-10 w-10 text-primary" />
                  </div>
                  <h2 id="onboarding-title" className="text-2xl font-semibold">
                    Your estimated alignment
                  </h2>
                  <p className="text-6xl font-semibold text-primary">
                    {result.overallScore}
                    <span className="text-xl text-muted-foreground">/100</span>
                  </p>
                  <p className="text-sm leading-6 text-muted-foreground">{result.verdict}</p>
                  <p className="text-xs leading-5 text-muted-foreground">
                    This estimates alignment with your supplied job description. It does not
                    guarantee ATS acceptance or a hiring outcome.
                  </p>
                </div>
              )}
              {(submit.error || dismiss.error) && (
                <p role="alert" className="mt-4 text-sm text-destructive">
                  {(submit.error ?? dismiss.error)?.message}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border p-5 sm:p-6">
              {step === 0 ? (
                <button
                  type="button"
                  onClick={() => dismiss.mutate()}
                  disabled={dismiss.isPending}
                  className="btn-ghost text-sm disabled:opacity-50"
                >
                  Skip for now
                </button>
              ) : step < 3 ? (
                <button
                  disabled={submit.isPending}
                  onClick={() => setStep(step - 1)}
                  className="btn-ghost text-sm disabled:opacity-50"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
              ) : (
                <span />
              )}
              {step < 2 && (
                <button
                  disabled={!canNext}
                  onClick={() => setStep(step + 1)}
                  className="btn-primary hover:btn-primary-hover text-sm disabled:opacity-40"
                >
                  Next <ArrowRight className="h-4 w-4" />
                </button>
              )}
              {step === 2 && (
                <button
                  disabled={!canNext || submit.isPending}
                  onClick={() => submit.mutate()}
                  className="btn-primary hover:btn-primary-hover text-sm disabled:opacity-40"
                >
                  {submit.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {submit.isPending ? "Analyzing…" : "Estimate my alignment"}
                </button>
              )}
              {step === 3 && (
                <button
                  onClick={finish}
                  className="btn-primary hover:btn-primary-hover ml-auto text-sm"
                >
                  Go to dashboard <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
