import type { ReactNode } from "react";
import { Nav } from "./Nav";
import { FileSearch } from "lucide-react";

export function WorkspacePage({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-widest text-accent">
              Career workspace
            </p>
            <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
          </div>
          {action}
        </header>
        {children}
      </main>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center border-y border-dashed border-border px-4 py-10 text-center">
      <FileSearch className="mb-4 h-7 w-7 text-primary" />
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function ResultList({
  title,
  items,
  tone = "primary",
}: {
  title: string;
  items: string[];
  tone?: "primary" | "accent" | "destructive";
}) {
  const color =
    tone === "accent"
      ? "text-accent"
      : tone === "destructive"
        ? "text-destructive"
        : "text-primary";
  return (
    <section className="border-t border-border py-5">
      <h3 className={`mb-3 text-sm font-semibold ${color}`}>
        {title} <span className="ml-1 text-muted-foreground">({items.length})</span>
      </h3>
      {items.length ? (
        <ul className="space-y-3 text-sm leading-6">
          {items.map((item, i) => (
            <li className="flex gap-3" key={`${i}-${item}`}>
              <span className={color} aria-hidden>
                •
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">None identified in this analysis.</p>
      )}
    </section>
  );
}
