import { pageHead } from "@/lib/http/page-head";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { authSearch } from "@/lib/http/search";
import { supabase } from "@/integrations/supabase/client";
import { Nav } from "@/components/layout/Nav";
import { Loader2, Mail, MailCheck, Lock, UserRound, ArrowRight } from "lucide-react";
import { trackSignIn } from "@/features/analytics/analytics";
import { useAuth } from "@/features/auth/auth-context";
import { safeRedirect } from "@/features/auth/redirect";

export const Route = createFileRoute("/auth")({
  validateSearch: authSearch,
  head: () => pageHead("Sign in", "Sign in or create your free CareerForge account."),
  component: AuthPage,
});

const MIN_PASSWORD = 8;
const OAUTH_DESTINATION = "careerforge-after-sign-in";
const COPY = {
  signin: { title: "Welcome back", submit: "Sign in" },
  signup: { title: "Create your account", submit: "Create free account" },
  forgot: { title: "Reset your password", submit: "Send reset link" },
} as const;

/** Supabase returns failed confirmation and OAuth links here with the reason in the URL. */
function linkError(): string | null {
  const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
  if (!params.get("error") && !params.get("error_code")) return null;
  return params.get("error_code") === "otp_expired"
    ? "This link has expired or was already used. Sign in, or request a new one."
    : "Sign-in was not completed. Please try again.";
}

function AuthPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { redirect, mode = "signin" } = useSearch({ from: "/auth" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<"confirm" | "reset" | null>(null);
  const [resent, setResent] = useState(false);
  // Set when the form is used, so an abandoned Google attempt is not counted as one.
  const usedForm = useRef(false);
  const leaving = useRef(false);

  useEffect(() => setErr(linkError()), []);

  useEffect(() => {
    // The session can be reported twice; the second pass would find no stored destination.
    if (!user || leaving.current) return;
    leaving.current = true;
    // An OAuth round trip loses the query string, so the destination is kept aside.
    const stored = sessionStorage.getItem(OAUTH_DESTINATION);
    sessionStorage.removeItem(OAUTH_DESTINATION);
    if (stored !== null && !usedForm.current) trackSignIn("google");
    void navigate({ href: safeRedirect(redirect ?? stored), replace: true });
  }, [user, redirect, navigate]);

  const setMode = (next: "signin" | "signup" | "forgot") => {
    setErr(null);
    setSent(null);
    void navigate({ to: "/auth", search: { redirect, mode: next }, replace: true });
  };

  const confirmUrl = () => `${window.location.origin}/auth`;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    usedForm.current = true;
    setLoading(true);
    setErr(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent("reset");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name }, emailRedirectTo: confirmUrl() },
        });
        if (error) throw error;
        if (!data.session) setSent("confirm");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error?.code === "email_not_confirmed") setSent("confirm");
        else if (error) throw error;
        else trackSignIn("email");
      }
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setLoading(true);
    setErr(null);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: confirmUrl() },
    });
    setLoading(false);
    if (error) setErr(error.message);
    else setResent(true);
  };

  const signInWithGoogle = async () => {
    setErr(null);
    setLoading(true);
    sessionStorage.setItem(OAUTH_DESTINATION, redirect ?? "");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: confirmUrl() },
    });
    // On success the browser is already leaving for Google.
    if (!error) return;
    sessionStorage.removeItem(OAUTH_DESTINATION);
    setErr("Sign-in was not completed. Please try again.");
    setLoading(false);
  };

  if (sent)
    return (
      <div className="min-h-screen">
        <Nav />
        <main className="mx-auto flex max-w-md flex-col px-4 py-12 sm:py-16">
          <div className="glass-strong rounded-lg p-6 sm:p-8" role="status">
            <MailCheck className="h-8 w-8 text-primary" aria-hidden />
            <h1 className="mt-4 text-2xl font-semibold">Check your email</h1>
            <p className="mt-3 break-words text-sm leading-6 text-muted-foreground">
              {sent === "confirm"
                ? `We sent a confirmation link to ${email}. Open it to activate your account, then sign in.`
                : `If ${email} has an account, a link to choose a new password is on its way.`}
            </p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Nothing after a few minutes? Check your spam folder
              {sent === "confirm" ? ", or send it again." : "."}
            </p>
            {err && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {err}
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              {sent === "confirm" && (
                <button
                  type="button"
                  disabled={loading || resent}
                  onClick={() => void resend()}
                  className="btn-ghost text-sm disabled:opacity-50"
                >
                  {resent ? "Sent again" : "Send again"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setMode("signin")}
                className="btn-primary hover:btn-primary-hover text-sm"
              >
                Back to sign in
              </button>
            </div>
          </div>
        </main>
      </div>
    );

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto flex max-w-md flex-col px-4 py-12 sm:py-16">
        <div className="glass-strong rounded-lg p-6 sm:p-8">
          <header className="mb-7">
            <p className="mb-2 text-xs font-medium uppercase tracking-widest text-accent">
              Free career workspace
            </p>
            <h1 className="text-2xl font-semibold">{COPY[mode].title}</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {mode === "forgot"
                ? "Enter your email and we will send you a link to choose a new password."
                : "Keep your analyses, applications, and portfolios together."}
            </p>
          </header>

          {mode !== "forgot" && (
            <>
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void signInWithGoogle()}
                  className="btn-ghost w-full disabled:opacity-50"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
                    <path
                      fill="currentColor"
                      d="M21.35 11.1H12v3.2h5.35c-.23 1.46-1.7 4.3-5.35 4.3-3.22 0-5.85-2.67-5.85-5.95s2.63-5.95 5.85-5.95c1.83 0 3.05.78 3.75 1.45l2.55-2.45C16.85 4.2 14.65 3.2 12 3.2 6.93 3.2 2.85 7.28 2.85 12.35S6.93 21.5 12 21.5c6.9 0 9.45-4.83 9.45-7.3 0-.5-.05-.88-.1-1.1z"
                    />
                  </svg>
                  Continue with Google
                </button>
              </div>

              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                <div className="h-px flex-1 bg-border" /> or use email{" "}
                <div className="h-px flex-1 bg-border" />
              </div>
            </>
          )}

          <form onSubmit={submit} className="space-y-3">
            {mode === "signup" && (
              <Input
                label="Full name"
                icon={<UserRound className="h-4 w-4" />}
                autoComplete="name"
                placeholder="Your full name"
                value={name}
                onChange={setName}
                required
              />
            )}
            <Input
              label="Email address"
              icon={<Mail className="h-4 w-4" />}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={setEmail}
              required
            />
            {mode !== "forgot" && (
              <Input
                label="Password"
                icon={<Lock className="h-4 w-4" />}
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                placeholder={
                  mode === "signup" ? `Password (${MIN_PASSWORD} characters or more)` : "Password"
                }
                minLength={mode === "signup" ? MIN_PASSWORD : undefined}
                value={password}
                onChange={setPassword}
                required
              />
            )}
            {mode === "signin" && (
              <button
                type="button"
                onClick={() => setMode("forgot")}
                className="text-xs text-primary hover:underline"
              >
                Forgot your password?
              </button>
            )}
            {err && (
              <p role="alert" className="text-sm leading-6 text-destructive">
                {err}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="btn-primary hover:btn-primary-hover w-full disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {COPY[mode].submit}
            </button>
            {mode === "signup" && (
              <p className="text-xs leading-5 text-muted-foreground">
                By creating an account you agree to the{" "}
                <Link to="/terms" className="text-primary underline">
                  terms
                </Link>{" "}
                and the{" "}
                <Link to="/privacy" className="text-primary underline">
                  privacy policy
                </Link>
                .
              </p>
            )}
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signin"
              ? "New here?"
              : mode === "signup"
                ? "Already have an account?"
                : "Remembered it?"}{" "}
            <button
              type="button"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              className="text-primary hover:underline"
            >
              {mode === "signin" ? "Create account" : "Sign in"}
            </button>
          </p>
        </div>
        <Link
          to="/"
          className="mt-5 text-center text-xs text-muted-foreground hover:text-foreground"
        >
          ← Back to home
        </Link>
      </main>
    </div>
  );
}

function Input({
  label,
  icon,
  value,
  onChange,
  ...props
}: {
  label: string;
  icon: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <span className="flex items-center gap-2 rounded-md border border-border bg-secondary px-3 focus-within:border-primary">
        <span className="text-muted-foreground" aria-hidden>
          {icon}
        </span>
        <input
          aria-label={label}
          {...props}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full bg-transparent py-2.5 text-sm outline-none"
        />
      </span>
    </label>
  );
}
