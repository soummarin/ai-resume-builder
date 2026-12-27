import { safeExternalUrl } from "./portfolio-links";

type Portfolio = {
  full_name: string;
  headline: string | null;
  about: string | null;
  email: string | null;
  links: unknown;
  skills: unknown;
  projects: unknown;
  experience: unknown;
  theme: string;
};

const THEMES: Record<string, { bg: string; accent: string; text: string }> = {
  aurora: { bg: "#101B2A", accent: "#76A99C", text: "#F4F3EE" },
  noir: { bg: "#101B2A", accent: "#A8B6C5", text: "#F4F3EE" },
  sunset: { bg: "#142235", accent: "#D2B98B", text: "#F4F3EE" },
};

function esc(s: unknown): string {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

export function renderPortfolioHTML(p: Portfolio): string {
  const t = THEMES[p.theme] ?? THEMES.aurora;
  const skills = (Array.isArray(p.skills) ? p.skills : []) as string[];
  const projects = (Array.isArray(p.projects) ? p.projects : []) as {
    name: string;
    tagline?: string;
    description: string;
    tech?: string[];
    impact?: string;
  }[];
  const exp = (Array.isArray(p.experience) ? p.experience : []) as {
    role: string;
    company: string;
    period: string;
    summary: string;
  }[];
  const links = (Array.isArray(p.links) ? p.links : []) as { label: string; url: string }[];

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${esc(p.full_name)} — Portfolio</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Inter,sans-serif;background:${t.bg};color:${t.text};line-height:1.6}
.wrap{max-width:900px;margin:0 auto;padding:64px 24px}
h1{font-size:48px;margin:0 0 8px;letter-spacing:-.02em}
h2{font-size:24px;margin:48px 0 16px;color:${t.accent}}
h3{margin:0 0 4px;font-size:18px}
.head{font-size:18px;color:${t.text};opacity:.7;margin-bottom:24px}
.about{font-size:16px;opacity:.85;margin-bottom:32px}
.links a{color:${t.accent};text-decoration:none;margin-right:16px;font-size:14px}
.tag{display:inline-block;padding:4px 10px;border-radius:999px;background:${t.accent}22;color:${t.accent};font-size:12px;margin:4px 4px 0 0}
.card{padding:20px;border-radius:14px;background:${t.text}08;border:1px solid ${t.text}15;margin-bottom:12px}
.muted{opacity:.6;font-size:13px;margin:0 0 8px}
.impact{margin-top:8px;font-size:13px;color:${t.accent}}
</style></head><body><div class="wrap">
<h1>${esc(p.full_name)}</h1>
<p class="head">${esc(p.headline)}</p>
<div class="links">${links
    .map((l) => ({ ...l, safeUrl: safeExternalUrl(l.url) }))
    .filter((l) => l.safeUrl)
    .map((l) => `<a href="${esc(l.safeUrl)}" target="_blank" rel="noreferrer">${esc(l.label)}</a>`)
    .join("")}${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ""}</div>
${p.about ? `<p class="about">${esc(p.about).replace(/\n/g, "<br/>")}</p>` : ""}
${skills.length ? `<h2>Skills</h2><div>${skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>` : ""}
${projects.length ? `<h2>Projects</h2>${projects.map((pr) => `<div class="card"><h3>${esc(pr.name)}</h3>${pr.tagline ? `<p class="muted">${esc(pr.tagline)}</p>` : ""}<p>${esc(pr.description)}</p>${pr.tech?.length ? `<div>${pr.tech.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}${pr.impact ? `<p class="impact">→ ${esc(pr.impact)}</p>` : ""}</div>`).join("")}` : ""}
${exp.length ? `<h2>Experience</h2>${exp.map((e) => `<div class="card"><h3>${[e.role, e.company].filter(Boolean).map(esc).join(" · ")}</h3><p class="muted">${esc(e.period)}</p><p>${esc(e.summary)}</p></div>`).join("")}` : ""}
</div></body></html>`;
}
