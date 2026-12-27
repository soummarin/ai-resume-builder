import type { PortfolioLink } from "./portfolio.functions";
import { safeExternalUrl } from "./portfolio-links";
import type { PortfolioContent } from "@/lib/ai/schemas";

export type PortfolioData = {
  full_name: string;
  headline: string | null;
  about: string | null;
  links: unknown;
  skills: unknown;
  projects: unknown;
  experience: unknown;
  theme: string;
};

const array = <T,>(value: unknown) => (Array.isArray(value) ? value : []) as T[];

/** The public page and the private preview render the same component, so they cannot differ. */
export function PortfolioView({ data }: { data: PortfolioData }) {
  const skills = array<string>(data.skills);
  const projects = array<PortfolioContent["projects"][number]>(data.projects);
  const experience = array<PortfolioContent["experience"][number]>(data.experience);
  const links = array<PortfolioLink>(data.links).flatMap((link) => {
    const url = safeExternalUrl(link.url);
    return url ? [{ label: link.label, url }] : [];
  });
  const accent =
    data.theme === "noir"
      ? "text-foreground"
      : data.theme === "sunset"
        ? "text-accent"
        : "text-primary";

  return (
    <>
      <header>
        <p className="mb-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Professional portfolio
        </p>
        <h1 className="text-4xl font-semibold sm:text-5xl">{data.full_name}</h1>
        <p className="mt-3 text-lg leading-7 text-muted-foreground">{data.headline}</p>
        {links.length > 0 && (
          <nav aria-label="Portfolio links" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {links.map((link, index) => (
              <a
                key={index}
                href={link.url}
                target="_blank"
                rel="noreferrer nofollow"
                className={`${accent} hover:underline`}
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}
      </header>
      {data.about && (
        <p className="mt-8 whitespace-pre-wrap text-sm leading-7 text-foreground/90">
          {data.about}
        </p>
      )}
      {skills.length > 0 && (
        <section className="mt-12">
          <h2 className={`text-xl font-semibold ${accent}`}>Skills</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {skills.map((skill, index) => (
              <li
                key={index}
                className="rounded-md border border-border bg-secondary px-3 py-1 text-xs"
              >
                {skill}
              </li>
            ))}
          </ul>
        </section>
      )}
      {projects.length > 0 && (
        <section className="mt-12">
          <h2 className={`text-xl font-semibold ${accent}`}>Projects</h2>
          <div className="mt-4 space-y-4">
            {projects.map((project, index) => (
              <article key={index} className="glass rounded-lg p-5">
                <h3 className="text-lg font-semibold">{project.name}</h3>
                {project.tagline && (
                  <p className="mt-1 text-xs text-muted-foreground">{project.tagline}</p>
                )}
                <p className="mt-3 text-sm leading-6">{project.description}</p>
                {project.tech?.length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-1.5">
                    {project.tech.map((tech, position) => (
                      <li
                        key={position}
                        className="rounded-md bg-secondary px-2 py-0.5 text-[11px]"
                      >
                        {tech}
                      </li>
                    ))}
                  </ul>
                )}
                {project.impact && <p className={`mt-4 text-xs ${accent}`}>→ {project.impact}</p>}
              </article>
            ))}
          </div>
        </section>
      )}
      {experience.length > 0 && (
        <section className="mt-12">
          <h2 className={`text-xl font-semibold ${accent}`}>Experience</h2>
          <div className="mt-4 space-y-4">
            {experience.map((item, index) => (
              <article key={index} className="glass rounded-lg p-5">
                <h3 className="text-base font-semibold">
                  {[item.role, item.company].filter(Boolean).join(" · ")}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">{item.period}</p>
                <p className="mt-3 text-sm leading-6">{item.summary}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
