<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/careerforge-logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="public/brand/careerforge-logo-light.svg">
    <img src="public/brand/careerforge-logo-light.svg" alt="CareerForge" width="260">
  </picture>
</p>

# CareerForge AI

[![CI](https://github.com/soummarin/ai-resume-builder/actions/workflows/ci.yml/badge.svg)](https://github.com/soummarin/ai-resume-builder/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/node-%3E%3D22.12-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0B1220)
![TanStack Start](https://img.shields.io/badge/TanStack_Start-1.168-FF4154)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3FCF8E?logo=supabase&logoColor=white)

A free career workspace. Write a resume from your own notes, check it against a job description,
draft cover letters, practise interviews, publish a portfolio and track applications.

<p>
  <img src="public/brand/social-card.png" alt="CareerForge AI preview banner" width="760">
</p>

## Demo

![Demo of the main pages](docs/demo/demo.gif)

Recorded locally with sample data. The AI-written part of the ATS result comes from the test stand-in; keyword and structure checks are real.

## What it does

| Area                 | What you get                                                                     |
| -------------------- | -------------------------------------------------------------------------------- |
| Resume Studio        | AI-written resume from your notes, with editing, saved versions and print to PDF |
| Cover Letters        | A letter based on your resume and the posting, editable and saved                |
| ATS Analyzer         | Keyword match, structure checks and AI feedback on relevance                     |
| Job Matching, Skills | Requirements met, partly met and missing; skill gaps with next steps             |
| Interview Practice   | Questions for a role, saved answers, feedback for each answer                    |
| Portfolio            | Private draft, review, then a public page at `/p/your-name`, plus an HTML export |
| Applications Tracker | Stages, notes, dates and AI suggestions for next actions                         |
| Account              | Password reset, data export, permanent account deletion                          |

CVs can be uploaded as PDF, DOCX or TXT. Text is extracted in the browser; only scans and photos
are sent to the AI to be transcribed.

## How AI results are kept honest

- Every AI answer is validated with a schema. If it is malformed or incomplete it is retried, then
  reported as an error. Nothing is saved and no score is shown.
- Generated text is compared with what the user supplied. Employers, schools, skills, numbers and
  qualifications that are not there are removed, and the user is told. This catches invented facts of
  those kinds; it cannot judge every sentence, so users are asked to review.
- The ATS score is 50% keyword match, 30% AI-rated relevance and 20% structure. The first and last
  are computed in code and always give the same result for the same text.
- Requests are limited per user in the database (6 a minute, 60 a day by default).

## Tech stack

| Layer      | Technology                                             |
| ---------- | ------------------------------------------------------ |
| Framework  | TanStack Start, TanStack Router, TanStack Query        |
| UI         | React 19, Tailwind CSS 4, Radix UI, Lucide icons       |
| Backend    | Supabase (Auth, Postgres with Row Level Security)      |
| Validation | Zod 4, structured AI client with retries & grounding   |
| Parsing    | `unpdf` (PDF), `fflate` (DOCX) — processed client-side |
| Testing    | Vitest (unit, DB, AI eval), Playwright, Axe-core       |
| Hosting    | Cloudflare Workers via Nitro                           |

## Run it locally

You need Node 22.12 or newer.

```sh
npm ci
cp .env.example .env.local   # fill in your Supabase values
npm run dev                  # http://localhost:8080
```

> Create a separate Supabase project for development, because anything you do while signed in changes
> real data. Git ignores `.env` and `.env.local`. See [docs/DATABASE.md](docs/DATABASE.md).

AI features need `AI_API_KEY` on the server. Without it they show "temporarily unavailable".
Account deletion needs `SUPABASE_SERVICE_ROLE_KEY`. All variables are explained in
[.env.example](.env.example).

## Checks

```sh
npm run format:check   # Prettier check
npm run check          # types, lint, unit and database tests, production build
npm run test:e2e       # browser tests against the production build
npm run eval:ai        # live AI quality, needs AI_API_KEY and uses credits
```

The database and browser tests start their own temporary Postgres, so they never touch a hosted
project. They need Postgres 14 or newer installed (`brew install postgresql@14`, or set `PG_BIN` to
its `bin` folder). Before the first browser run: `npx playwright install chromium-headless-shell`.

In the browser tests, the database and its REST API are real. Supabase Auth and the AI provider are
small local stand-ins, so those two still need a check on a real project before a release.

## Project layout

```text
src/routes/               Pages. _authenticated/ requires sign-in, api/ holds webhooks
src/features/             One folder per tool: its views, server functions (*.functions.ts)
                          and server-only helpers (*.server.ts)
src/components/           UI used by several features: brand/, layout/, shared/, ui/
src/lib/ai/               AI client, response schemas, fact check, ATS scoring
src/lib/errors/, http/    Error handling and monitoring; security headers, page metadata
src/integrations/         Supabase clients and generated types
supabase/migrations/      Database history, the only place for new migrations
docs/                     Database and deployment guides, roadmap
tests/                    unit, db, e2e, eval
.github/                  CI workflow, Dependabot, PR template
```

## Documentation

- [Database: setup, migrations, rollback](docs/DATABASE.md)
- [Deployment and release](docs/DEPLOYMENT.md)
- [Roadmap](docs/ROADMAP.md)
- [Architecture and contributor rules](AGENTS.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull
request.

## License

No license file has been added yet. All rights are reserved by the repository owner until a license
is selected.
