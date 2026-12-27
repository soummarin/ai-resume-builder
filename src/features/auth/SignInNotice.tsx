import { Link, useLocation } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { useAuth } from "./auth-context";

/** Shown on the public tool pages, where the form can be filled in before signing in. */
export function SignInNotice({ action }: { action: string }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (user || loading) return null;
  return (
    <p className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
      <LogIn className="h-4 w-4 shrink-0 text-primary" aria-hidden />
      <span>
        You can fill this in now. {action} needs a free account, and your text will be kept.
      </span>
      <Link
        to="/auth"
        search={{ redirect: pathname }}
        className="font-medium text-primary underline underline-offset-4"
      >
        Sign in
      </Link>
    </p>
  );
}
