import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Nav } from "./Nav";

export function LegalPage({
  title,
  sections,
}: {
  title: string;
  sections: [heading: string, body: ReactNode][];
}) {
  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-8 sm:py-14">
        <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
        <p
          role="note"
          className="mt-6 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm leading-6"
        >
          <strong>Draft, not yet in force.</strong> This text describes how the software works
          today. The owner of CareerForge must complete the parts in [brackets] and have it reviewed
          by a qualified lawyer before publication.
        </p>
        <div className="mt-10 space-y-8">
          {sections.map(([heading, body]) => (
            <section key={heading}>
              <h2 className="text-lg font-semibold">{heading}</h2>
              <div className="mt-3 space-y-3 text-sm leading-7 text-muted-foreground">{body}</div>
            </section>
          ))}
        </div>
        <p className="mt-12 border-t border-border pt-6 text-sm">
          <Link to="/" className="text-primary underline">
            Back to CareerForge
          </Link>
        </p>
      </main>
    </div>
  );
}
