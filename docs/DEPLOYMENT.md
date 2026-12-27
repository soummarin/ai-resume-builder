# Deployment and release

`npm run build` writes a Cloudflare Worker to `.output`. `npm run deploy` builds it and publishes it
with Wrangler to your own Cloudflare account.

## First deployment

Keep the current site online until the last step works.

1. **AI key.** Create a key in [Google AI Studio](https://aistudio.google.com/apikey).
2. **Google sign-in.** In Google Cloud, create an OAuth client of type "Web application" with the
   redirect address `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`. Enter its ID and secret
   in Supabase, under **Authentication > Providers > Google**.
3. **Cloudflare.** Run `npx wrangler@4 login`, then `npm run deploy`.
4. **Secrets.** Add each one with
   `npx wrangler@4 secret put AI_API_KEY --config .output/server/wrangler.json`, and the same for
   `SUPABASE_SERVICE_ROLE_KEY`. Set the other variables below in the Cloudflare dashboard.
5. Allow the new address in Supabase (see below), test the site there, then move the domain.

## Settings of the live environment

| Variable                                             | Needed for                                  |
| ---------------------------------------------------- | ------------------------------------------- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`           | Everything. Set both on the Worker          |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Same values, read from `.env` when building |
| `AI_API_KEY`                                         | All AI features. Secret                     |
| `SUPABASE_SERVICE_ROLE_KEY`                          | Account deletion. Secret                    |
| `PUBLIC_APP_URL`                                     | Social previews, sitemap                    |
| `SENTRY_DSN`, `VITE_SENTRY_DSN`                      | Error monitoring, optional                  |

In Supabase, under **Authentication**: allow `https://YOUR-DOMAIN/auth` and
`https://YOUR-DOMAIN/reset-password` as redirect addresses, keep email confirmation on, and set the
minimum password length to 8.

## Before the first release

- [ ] Have `/privacy` and `/terms` completed and reviewed by a lawyer. Then remove the draft notice in
      `src/components/layout/LegalPage.tsx`, and `noindex` in both routes.
- [ ] Run `npm run eval:ai` with a real key.
- [ ] On a separate Supabase project, test sign-up, the confirmation email, Google sign-in, password
      reset, one run of each AI tool, a scanned CV, and account deletion.

## Release

1. Push the branch and open a pull request. CI must pass.
2. Back up the live database.
3. Apply the pending migrations in file-name order ([list](DATABASE.md)): in Supabase's SQL editor, or
   with `npx supabase db push`. Do this **before** the new version goes live, because it needs the new
   tables. Until then the old version keeps working, except that portfolios it creates start as
   drafts and its usage events are not recorded, so keep the gap short.
4. Merge into `main` and run `npm run deploy` from it.
5. Check the live site: sign in, run an ATS analysis, open a published portfolio signed out, and
   confirm that `curl -I https://YOUR-DOMAIN/` shows `content-security-policy`.
6. Tag the version: `git tag -a v1.0.0 -m "CareerForge AI 1.0.0"`, then
   `git push origin v1.0.0` and `gh release create v1.0.0 --generate-notes`.

To undo a release, see [Roll back](DATABASE.md#roll-back).
