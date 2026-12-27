import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "./account.functions";
import { useAuth } from "@/features/auth/auth-context";

export function DeleteAccount() {
  const { user, signOut } = useAuth();
  const remove = useServerFn(deleteMyAccount);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const providers = (user?.app_metadata.providers ?? []) as string[];
  const hasPassword = providers.includes("email");

  const mutation = useMutation({
    mutationFn: async () => {
      if (hasPassword) {
        // A fresh sign-in proves the owner is here; the server checks its age.
        const { error } = await supabase.auth.signInWithPassword({
          email: user?.email ?? "",
          password,
        });
        if (error) throw new Error("That password is not correct.");
      }
      await remove({ data: { confirm: "DELETE" } });
    },
    onSuccess: () => signOut(),
  });

  return (
    <section className="grid gap-6 border-t border-border py-7 sm:grid-cols-[180px_1fr]">
      <h2 className="font-semibold">Delete account</h2>
      <div>
        <p className="text-sm leading-6 text-muted-foreground">
          Permanently deletes your account, documents, analyses, interviews, applications and
          portfolios. Public portfolio pages go offline immediately. This cannot be undone.
        </p>
        {!open ? (
          <Button variant="outline" className="mt-4 text-destructive" onClick={() => setOpen(true)}>
            <Trash2 />
            Delete my account
          </Button>
        ) : (
          <form
            className="mt-4 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate();
            }}
          >
            {hasPassword ? (
              <div>
                <label htmlFor="delete-password" className="mb-2 block text-sm font-medium">
                  Your password
                </label>
                <Input
                  id="delete-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                You must have signed in within the last 10 minutes. If not, sign out and in first.
              </p>
            )}
            <div>
              <label htmlFor="delete-confirm" className="mb-2 block text-sm font-medium">
                Type DELETE to confirm
              </label>
              <Input
                id="delete-confirm"
                autoComplete="off"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </div>
            {mutation.error && (
              <p role="alert" className="text-sm text-destructive">
                {mutation.error.message}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button
                type="submit"
                variant="destructive"
                disabled={mutation.isPending || confirm !== "DELETE" || (hasPassword && !password)}
              >
                {mutation.isPending && <Loader2 className="animate-spin" />}
                Delete permanently
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => {
                  setOpen(false);
                  setPassword("");
                  setConfirm("");
                  mutation.reset();
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
