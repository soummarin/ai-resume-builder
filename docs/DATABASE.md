# Database

Supabase Postgres. Every table has row level security, so a user can only reach their own rows.

## One place for migrations

`supabase/migrations` is the only folder for schema changes. Two changes
reached the live database through an older tool. They are also here (`20261205…` and `20261206…`),
written so that running them again changes nothing. The originals are kept in
`tests/fixtures/hosted-history`, where a test checks that upgrade.

## Set up a development project

1. Create a new, empty Supabase project. Do not use the live one.
2. Link it and apply the migrations with the [Supabase CLI](https://supabase.com/docs/guides/cli):

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_DEV_PROJECT_REF
   npx supabase db push
   ```

   `supabase/config.toml` names the live project. Check that the CLI shows your development project
   before you confirm `db push`.

3. Under **Authentication > URL Configuration**, allow these redirect addresses:
   `http://localhost:8080/auth` and `http://localhost:8080/reset-password`.
4. Copy `.env.example` to `.env.local` and fill in the project's values.

## Change the schema

1. Add `supabase/migrations/YYYYMMDDHHMMSS_what_it_does.sql`. Never edit one that has been applied.
2. New tables need `ENABLE ROW LEVEL SECURITY`, policies, and a `user_id` that references
   `auth.users(id) ON DELETE CASCADE`. The database tests check this.
3. Run `npm run test:db`. It applies every migration to a temporary Postgres.
4. Update `src/integrations/supabase/types.ts` with `npx supabase gen types typescript --linked`.
5. Have the migration reviewed, try it on a development project, then follow
   [DEPLOYMENT.md](DEPLOYMENT.md).

## Migrations waiting for the live database

None of these has been applied to the live project.

| File                                        | Effect                                                              |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `20261205…`, `20261206…`                    | Copies of changes already live. No effect there                     |
| `20261225100000_portfolio_privacy_and_…`    | **Closes the portfolio email leak.** New portfolios start as drafts |
| `20261225101000_saved_documents`            | Table for resumes and letters; interview focus                      |
| `20261225102000_account_deletion_integrity` | Deletes analyses whose account no longer exists; adds foreign keys  |
| `20261225103000_ai_quota`                   | AI limits per user                                                  |
| `20261225104000_analytics_hardening`        | Usage events only through a checked, limited function               |

`20261225102000` is the only one that deletes data. To see how many rows it affects first:

```sql
SELECT count(*) FROM public.analyses a
WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id);
```

## AI limits

Limits are in one row. Change them in the SQL editor, without a deployment:

```sql
UPDATE public.ai_limits SET per_minute = 6, per_day = 60;
```

## Roll back

Take a backup before applying migrations (**Database > Backups**, or `npx supabase db dump`).

- **Only the app is faulty:** redeploy the previous version, then run
  `supabase/rollback/20261225_run_previous_app.sql`. It deletes nothing and keeps the privacy fix.
  Resumes and letters saved by the new version stay in the database.
- **A migration fails:** fix it and run it again. If the tool does not run each file in a
  transaction, check which statements were applied first.
- **Data was damaged:** restore the backup. Everything written since the backup is lost.
