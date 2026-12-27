# Security Policy

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately through
[GitHub Security Advisories](https://github.com/soummarin/ai-resume-builder/security/advisories/new)
(or contact the repository maintainer directly if private reporting is not enabled yet).

Please include:

- A clear description of the issue and potential impact
- Steps to reproduce or a minimal proof of concept
- Affected routes, server functions, or migrations (if known)

## Security model notes

- **Environment files:** Git ignores `.env` and `.env.local`; only `.env.example` is tracked. Private
  credentials (`AI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, etc.) must only ever be configured
  as server-side environment secrets and never committed.
- **Database isolation:** every user-owned table uses PostgreSQL Row Level Security (RLS), verified
  automatically by `npm run test:db`.
- **Content Security Policy:** production responses include a strict nonce-based CSP and security
  headers configured in `src/lib/http/security-headers.ts`.
- **AI output handling:** AI responses are schema-validated, grounded against user-supplied facts,
  and rendered as structured data rather than raw HTML.

## Pending production database hardening

Before relying on a live deployment, ensure all migrations listed in
[docs/DATABASE.md](docs/DATABASE.md) have been applied—in particular
`20261225100000_portfolio_privacy_and_drafts.sql` (portfolio email privacy fix),
`20261225102000_account_deletion_integrity.sql`, `20261225103000_ai_quota.sql`, and
`20261225104000_analytics_hardening.sql`.
