import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { idSearch } from "@/lib/http/search";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download, Trash2, FileSearch, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WorkspacePage, EmptyState } from "@/components/layout/Page";
import { analysesOptions } from "@/lib/queries";
import { deleteAnalysis } from "@/features/analyses/analyses.functions";
import { pageHead } from "@/lib/http/page-head";

export const Route = createFileRoute("/_authenticated/reports")({
  validateSearch: idSearch,
  head: () =>
    pageHead(
      "Reports",
      "Review, export, and manage your saved resume, job matching, and skills analyses.",
    ),
  loader: ({ context }) => context.queryClient.ensureQueryData(analysesOptions),
  component: Reports,
});
const labels: Record<string, string> = {
  ats: "ATS analysis",
  job_match: "Job match",
  skills: "Skills analysis",
};
function Reports() {
  const { data } = useSuspenseQuery(analysesOptions);
  const qc = useQueryClient();
  const remove = useServerFn(deleteAnalysis);
  const [filter, setFilter] = useState("all");
  // The open report is part of the address, so it survives a refresh and the back button.
  const { id: selectedId } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const setSelectedId = (id: string | null) =>
    void navigate({ search: id ? { id } : {}, resetScroll: false });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: (_, id) => {
      setConfirmId(null);
      if (id === selectedId) setSelectedId(null);
      return qc.invalidateQueries({ queryKey: ["analyses"] });
    },
  });
  const selected = data.find((row) => row.id === selectedId);
  const filtered = data.filter((row) => filter === "all" || row.kind === filter);
  function download(row: (typeof data)[number]) {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            title: row.title,
            type: row.kind,
            date: row.created_at,
            estimatedAlignment: row.score,
            result: JSON.parse(row.result),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `careerforge-${row.kind}-${row.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <WorkspacePage
      title="Reports"
      description="Your saved ATS checks, job matches, and skills reviews. Scores estimate alignment, not hiring outcomes."
    >
      <Tabs
        value={filter}
        onValueChange={(value) => {
          setFilter(value);
          setSelectedId(null);
        }}
      >
        <TabsList className="h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="all">All reports</TabsTrigger>
          <TabsTrigger value="ats">ATS</TabsTrigger>
          <TabsTrigger value="job_match">Job matches</TabsTrigger>
          <TabsTrigger value="skills">Skills</TabsTrigger>
        </TabsList>
        <TabsContent value={filter} className="mt-6">
          {mutation.error && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {mutation.error.message}
            </p>
          )}
          {filtered.length ? (
            <>
              <div className="relative overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-card text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Report
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Type
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Alignment
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Created
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row) => (
                      <tr key={row.id} className="border-b border-border last:border-0">
                        <td className="min-w-44 px-4 py-4">
                          <Button
                            variant="link"
                            className="h-auto max-w-80 whitespace-normal p-0 text-left"
                            onClick={() => setSelectedId(row.id)}
                          >
                            {row.title}
                          </Button>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                          {labels[row.kind] ?? row.kind}
                        </td>
                        <td className="px-4 py-4 text-primary">
                          {row.score === null ? "—" : `${row.score}/100`}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                          {new Date(row.created_at).toLocaleDateString("en", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Download report"
                              aria-label={`Download ${row.title}`}
                              onClick={() => download(row)}
                            >
                              <Download />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Delete report"
                              aria-label={`Delete ${row.title}`}
                              onClick={() => setConfirmId(row.id)}
                            >
                              <Trash2 className="text-destructive" />
                            </Button>
                          </div>
                          {confirmId === row.id && (
                            <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                              <span className="text-xs text-muted-foreground">
                                Delete permanently?
                              </span>
                              <Button
                                variant="destructive"
                                size="sm"
                                disabled={mutation.isPending}
                                onClick={() => mutation.mutate(row.id)}
                              >
                                {mutation.isPending ? (
                                  <Loader2 className="animate-spin" />
                                ) : (
                                  "Delete"
                                )}
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setConfirmId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {filtered.length} saved {filtered.length === 1 ? "report" : "reports"} · Up to 200
                most recent analyses
              </p>
            </>
          ) : (
            <EmptyState
              title="No saved reports yet"
              description="Complete an analysis to build a history of your work."
            >
              <Button asChild>
                <Link to="/ats">
                  <FileSearch />
                  Analyze a resume
                </Link>
              </Button>
            </EmptyState>
          )}
          {selected && (
            <section className="mt-10 border-t border-border pt-6">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-accent">{labels[selected.kind]}</p>
                  <h2 className="mt-1 text-xl font-semibold">{selected.title}</h2>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close report"
                  onClick={() => setSelectedId(null)}
                >
                  <X />
                </Button>
              </div>
              <ReportValue value={JSON.parse(selected.result)} />
            </section>
          )}
        </TabsContent>
      </Tabs>
    </WorkspacePage>
  );
}
function ReportValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
    return (
      <p className="break-words text-sm leading-6 text-muted-foreground">
        {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
      </p>
    );
  if (Array.isArray(value))
    return value.length ? (
      <ul className="space-y-2">
        {value.map((item: unknown, i: number) => (
          <li key={i} className="border-l-2 border-border pl-4">
            <ReportValue value={item} />
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-muted-foreground">None identified.</p>
    );
  if (typeof value === "object")
    return (
      <dl className="grid gap-6 sm:grid-cols-2">
        {Object.entries(value).map(([key, item]) => (
          <div key={key} className="min-w-0">
            <dt className="mb-2 text-sm font-medium capitalize">
              {key.replace(/([A-Z])/g, " $1").replace(/_/g, " ")}
            </dt>
            <dd>
              <ReportValue value={item} />
            </dd>
          </div>
        ))}
      </dl>
    );
  return null;
}
