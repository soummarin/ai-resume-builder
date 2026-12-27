import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { KeyRound, Loader2 } from "lucide-react";
import { Nav } from "@/components/layout/Nav";
import { TextField } from "@/components/shared/fields";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/features/auth/auth-context";
import { pageHead } from "@/lib/http/page-head";

export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Choose a new password", "Set a new password.", { noindex: true }),
  component: ResetPassword,
});

/** Reached from the emailed link, which signs the user in, or from Settings. */
function ResetPassword() {
  const { user, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      if (password !== repeat) throw new Error("The two passwords do not match.");
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      // Whoever had the old password loses access on their devices.
      const others = await supabase.auth.signOut({ scope: "others" });
      if (others.error)
        throw new Error("Your password was changed, but other devices may still be signed in.");
    },
  });
  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto flex max-w-md flex-col px-4 py-12 sm:py-16">
        <div className="glass-strong rounded-lg p-6 sm:p-8">
          <KeyRound className="h-8 w-8 text-primary" aria-hidden />
          <h1 className="mt-4 text-2xl font-semibold">Choose a new password</h1>
          {loading ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking your link…
            </p>
          ) : !user ? (
            <>
              <p role="alert" className="mt-3 text-sm leading-6 text-muted-foreground">
                This link has expired or was already used.
              </p>
              <Link
                to="/auth"
                search={{ mode: "forgot" }}
                className="btn-primary hover:btn-primary-hover mt-6 text-sm"
              >
                Request a new link
              </Link>
            </>
          ) : mutation.isSuccess ? (
            <>
              <p role="status" className="mt-3 text-sm leading-6 text-muted-foreground">
                Your password was changed. Other devices have been signed out.
              </p>
              <Link to="/dashboard" className="btn-primary hover:btn-primary-hover mt-6 text-sm">
                Open workspace
              </Link>
            </>
          ) : (
            <form
              className="mt-5 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                mutation.mutate();
              }}
            >
              <p className="break-words text-sm text-muted-foreground">For {user.email}</p>
              <TextField
                label="New password (8 characters or more)"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={setPassword}
              />
              <TextField
                label="Repeat the new password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={repeat}
                onChange={setRepeat}
              />
              {mutation.error && (
                <p role="alert" className="text-sm text-destructive">
                  {mutation.error.message}
                </p>
              )}
              <button
                type="submit"
                disabled={mutation.isPending}
                className="btn-primary hover:btn-primary-hover w-full disabled:opacity-50"
              >
                {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Change password
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
