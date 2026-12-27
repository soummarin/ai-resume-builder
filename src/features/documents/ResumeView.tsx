import type { ReactNode } from "react";
import type { ResumeInput } from "./documents.functions";
import type { ResumeContent } from "@/lib/ai/schemas";

export type ResumeDetails = Pick<
  ResumeInput,
  "fullName" | "title" | "email" | "location" | "certifications"
>;

const joined = (...parts: string[]) => parts.filter(Boolean).join(" — ");

/** The printable resume. Certifications are shown exactly as the user typed them. */
export function ResumeView({
  details,
  content,
}: {
  details: ResumeDetails;
  content: ResumeContent;
}) {
  const certifications = details.certifications
    .split(/\n|;/)
    .map((item) => item.trim())
    .filter(Boolean);
  const { technical, soft } = content.skills;
  return (
    <article className="resume-print rounded-md bg-white p-6 text-slate-900 sm:p-8">
      <header className="border-b border-slate-200 pb-4">
        <h2 className="text-2xl font-bold">{details.fullName}</h2>
        <p className="text-sm text-slate-600">
          {[details.title, details.email, details.location].filter(Boolean).join(" · ")}
        </p>
      </header>
      {content.summary && (
        <Section title="Summary">
          <p className="text-sm leading-relaxed text-slate-700">{content.summary}</p>
        </Section>
      )}
      {content.experience.length > 0 && (
        <Section title="Experience">
          {content.experience.map((item, index) => (
            <div key={index} className="mb-3 break-inside-avoid">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">{joined(item.role, item.company)}</p>
                <p className="shrink-0 text-xs text-slate-600">{item.period}</p>
              </div>
              <ul className="mt-1 ml-4 list-disc text-sm text-slate-700">
                {item.bullets.map((bullet, position) => (
                  <li key={position}>{bullet}</li>
                ))}
              </ul>
            </div>
          ))}
        </Section>
      )}
      {content.projects.length > 0 && (
        <Section title="Projects">
          {content.projects.map((item, index) => (
            <div key={index} className="mb-2 break-inside-avoid">
              <p className="text-sm font-semibold">{joined(item.name, item.tech.join(", "))}</p>
              <p className="text-sm text-slate-700">{item.description}</p>
            </div>
          ))}
        </Section>
      )}
      {content.education.length > 0 && (
        <Section title="Education">
          {content.education.map((item, index) => (
            <p key={index} className="text-sm font-semibold">
              {joined(item.degree, item.school)}{" "}
              <span className="text-xs font-normal text-slate-600">{item.period}</span>
            </p>
          ))}
        </Section>
      )}
      {technical.length + soft.length > 0 && (
        <Section title="Skills">
          {technical.length > 0 && (
            <p className="text-sm text-slate-700">
              <span className="font-semibold">Technical:</span> {technical.join(", ")}
            </p>
          )}
          {soft.length > 0 && (
            <p className="mt-1 text-sm text-slate-700">
              <span className="font-semibold">Other:</span> {soft.join(", ")}
            </p>
          )}
        </Section>
      )}
      {certifications.length > 0 && (
        <Section title="Certifications">
          <ul className="ml-4 list-disc text-sm text-slate-700">
            {certifications.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </Section>
      )}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">{title}</h3>
      {children}
    </section>
  );
}
