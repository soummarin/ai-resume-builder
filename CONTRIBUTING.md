# Contributing to CareerForge AI

Thanks for your interest in contributing. Here is everything you need to get set up and keep
changes aligned with the repository conventions.

## Prerequisites

- **Node.js** `>= 22.12` (see `.nvmrc`)
- **npm** (CI runs `npm ci` against `package-lock.json`)
- **PostgreSQL** `>= 14` for database and end-to-end tests (`brew install postgresql@14`, or set
  `PG_BIN` to its `bin` directory)
- **Playwright Chromium** before the first E2E run: `npx playwright install chromium-headless-shell`

## Local setup

```sh
git clone https://github.com/soummarin/ai-resume-builder.git
cd ai-resume-builder
npm ci
cp .env.example .env.local
```

> Git ignores `.env` and `.env.local`. Use a separate development Supabase project in `.env.local` so local testing never mutates real data.
> See [docs/DATABASE.md](docs/DATABASE.md) for setup details.

Start the development server:

```sh
npm run dev   # http://localhost:8080
```

## Checks before opening a pull request

Run the full check suite locally:

```sh
npm run format:check   # Prettier
npm run check          # typecheck, lint, unit tests, database tests, production build
npm run test:e2e       # Playwright browser tests against the production build
```

Both `test:db` and `test:e2e` spin up a temporary local Postgres instance and do not touch any
hosted project.

## Repository conventions

Key constraints from [AGENTS.md](AGENTS.md):

- **Database migrations:** add schema changes only as new timestamped files in
  `supabase/migrations/`.
- **File placement:** code for one tool goes in `src/features/<tool>/`. Only code used by several
  features goes in `src/lib/` or `src/components/`.
- **Row Level Security:** every new table must enable RLS, define policies, and reference
  `auth.users(id) ON DELETE CASCADE`. The database tests enforce this.
- **AI calls:** route all model calls through `src/lib/ai/client.server.ts`, after
  `consumeQuota`, with a Zod response schema.
- **Grounding:** pass generated career documents through `src/lib/ai/grounding.ts` before saving.
- **User-facing errors:** throw `UserError` for messages meant for users; `src/start.ts` replaces
  all other errors with a generic message.
- **Dependency versions:** keep `@tanstack/react-start`, `@tanstack/react-router`, and
  `@tanstack/router-plugin` pinned to their verified compatible set while Vite remains on its
  current major version.
- **Security headers:** do not introduce inline scripts into pages; production serves a strict
  nonce-based Content-Security-Policy.
- **Structured reports:** render saved analysis results as structured React data, never raw HTML.
- **Brand logo:** render via `src/components/brand/Logo.tsx`.

## Pull requests

1. Create a branch from `main` (for example `feat/...` or `fix/...`).
2. Keep changes focused and include tests for new behavior or bug fixes.
3. Run `npm run format:check`, `npm run check`, and (for UI/flow changes) `npm run test:e2e`.
4. Open a pull request describing what changed, why, and how you tested it.
