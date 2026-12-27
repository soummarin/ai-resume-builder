import { ShieldCheck } from "lucide-react";

/** Tells the user what the fact check removed, so nothing disappears silently. */
export function Notices({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div
      role="status"
      className="mb-4 flex gap-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs leading-5"
    >
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
      <div className="min-w-0 space-y-1 break-words">
        {items.map((item) => (
          <p key={item}>{item}</p>
        ))}
      </div>
    </div>
  );
}
