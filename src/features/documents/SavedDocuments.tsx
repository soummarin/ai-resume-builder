import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/shared/ConfirmButton";
import { useAuth } from "@/features/auth/auth-context";
import { deleteDocument } from "./documents.functions";
import { documentsOptions, type DocumentKind } from "@/lib/queries";

type Props = {
  kind: DocumentKind;
  to: "/resume" | "/cover-letter";
  title: string;
  currentId?: string;
  onDeletedCurrent: () => void;
};

export function SavedDocuments({ kind, to, title, currentId, onDeletedCurrent }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const remove = useServerFn(deleteDocument);
  const query = useQuery({ ...documentsOptions(kind), enabled: Boolean(user) });
  if (!user) return null;
  return (
    <section className="mt-10 border-t border-border pt-6" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {query.isPending ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : query.error ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {query.error.message}
        </p>
      ) : query.data.length ? (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {query.data.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-3">
              <Link
                to={to}
                search={{ id: item.id }}
                aria-current={item.id === currentId ? "true" : undefined}
                className="min-w-0 flex-1 hover:text-primary aria-[current=true]:text-primary"
              >
                <span className="block truncate text-sm font-medium">{item.title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Updated{" "}
                  {new Date(item.updated_at).toLocaleDateString("en", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </Link>
              <ConfirmButton
                trigger={
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    className="rounded p-2 text-muted-foreground hover:bg-secondary hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                }
                title="Delete this document?"
                description={`“${item.title}” will be permanently deleted.`}
                onConfirm={async () => {
                  await remove({ data: { id: item.id } });
                  if (item.id === currentId) onDeletedCurrent();
                  qc.removeQueries({ queryKey: ["document", item.id] });
                  await qc.invalidateQueries({ queryKey: ["documents", kind] });
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Nothing saved yet. What you generate is saved here automatically.
        </p>
      )}
    </section>
  );
}
