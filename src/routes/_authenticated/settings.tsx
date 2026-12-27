import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Save, Loader2, LogOut, ShieldCheck, Download, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DeleteAccount } from "@/features/account/DeleteAccount";
import { WorkspacePage } from "@/components/layout/Page";
import { exportMyData, updateProfile } from "@/features/account/account.functions";
import { profileOptions } from "@/lib/queries";
import { useAuth } from "@/features/auth/auth-context";
import { pageHead } from "@/lib/http/page-head";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => pageHead("Settings", "Manage your CareerForge profile and account."),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileOptions),
  component: Settings,
});
function Settings() {
  const { data } = useSuspenseQuery(profileOptions);
  const { user, signOut } = useAuth();
  const save = useServerFn(updateProfile);
  const qc = useQueryClient();
  const [name, setName] = useState(data.profile?.display_name ?? "");
  const [headline, setHeadline] = useState(data.profile?.headline ?? "");
  const [location, setLocation] = useState(data.profile?.location ?? "");
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({
    mutationFn: () => save({ data: { display_name: name, headline, location } }),
    onSuccess: () => {
      setSaved(true);
      return qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
  const exportData = useServerFn(exportMyData);
  const download = useMutation({
    mutationFn: () => exportData(),
    onSuccess: (json) => {
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `careerforge-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  return (
    <WorkspacePage title="Settings" description="Keep your professional profile up to date.">
      <div className="max-w-3xl">
        <section className="grid gap-6 border-t border-border py-7 sm:grid-cols-[180px_1fr]">
          <div>
            <h2 className="font-semibold">Profile</h2>
            <p className="mt-2 text-sm text-muted-foreground">Your workspace identity.</p>
          </div>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            <div>
              <label htmlFor="display-name" className="mb-2 block text-sm font-medium">
                Display name
              </label>
              <Input
                id="display-name"
                value={name}
                maxLength={120}
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
              />
            </div>
            <div>
              <label htmlFor="headline" className="mb-2 block text-sm font-medium">
                Professional headline
              </label>
              <Input
                id="headline"
                value={headline}
                maxLength={200}
                placeholder="e.g. Software Engineer"
                onChange={(e) => {
                  setHeadline(e.target.value);
                  setSaved(false);
                }}
              />
            </div>
            <div>
              <label htmlFor="location" className="mb-2 block text-sm font-medium">
                Location
              </label>
              <Input
                id="location"
                value={location}
                maxLength={120}
                placeholder="City, country"
                onChange={(e) => {
                  setLocation(e.target.value);
                  setSaved(false);
                }}
              />
            </div>
            {mutation.error && (
              <p role="alert" className="text-sm text-destructive">
                {mutation.error.message}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? <Loader2 className="animate-spin" /> : <Save />}Save profile
              </Button>
              {saved && (
                <p role="status" className="text-sm text-success">
                  Profile saved.
                </p>
              )}
            </div>
          </form>
        </section>
        <section className="grid gap-6 border-t border-border py-7 sm:grid-cols-[180px_1fr]">
          <h2 className="font-semibold">Account</h2>
          <div>
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="mt-1 break-all text-sm">{user?.email}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild variant="outline">
                <Link to="/reset-password">
                  <KeyRound />
                  Change password
                </Link>
              </Button>
              <Button variant="outline" onClick={() => void signOut()}>
                <LogOut />
                Sign out
              </Button>
            </div>
          </div>
        </section>
        <section className="grid gap-6 border-t border-border py-7 sm:grid-cols-[180px_1fr]">
          <h2 className="font-semibold">Privacy</h2>
          <div className="flex gap-3">
            <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-primary" />
            <p className="text-sm leading-6 text-muted-foreground">
              Your saved analyses and applications belong to your account. Portfolio pages are
              public only when published. Read the{" "}
              <Link to="/privacy" className="text-primary underline">
                privacy policy
              </Link>
              .
            </p>
          </div>
        </section>
        <section className="grid gap-6 border-t border-border py-7 sm:grid-cols-[180px_1fr]">
          <h2 className="font-semibold">Your data</h2>
          <div>
            <p className="text-sm leading-6 text-muted-foreground">
              Download everything stored in your account as a JSON file.
            </p>
            <Button
              variant="outline"
              className="mt-4"
              disabled={download.isPending}
              onClick={() => download.mutate()}
            >
              {download.isPending ? <Loader2 className="animate-spin" /> : <Download />}
              Export my data
            </Button>
            {download.error && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {download.error.message}
              </p>
            )}
          </div>
        </section>
        <DeleteAccount />
      </div>
    </WorkspacePage>
  );
}
