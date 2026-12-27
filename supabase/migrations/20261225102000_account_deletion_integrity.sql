-- Deleting an account must remove everything that belongs to it.

-- DATA CHANGE: analyses had no foreign key, so rows of already-deleted accounts may remain.
-- This removes only rows whose owner no longer exists; they are unreachable from the app.
-- Preview first with:
--   SELECT count(*) FROM public.analyses a
--   WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id);
DELETE FROM public.analyses a
  WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id);

ALTER TABLE public.analyses DROP CONSTRAINT IF EXISTS analyses_user_id_fkey;
ALTER TABLE public.analyses ADD CONSTRAINT analyses_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Analytics rows used to survive deletion with user_id nulled while their properties could
-- still name companies and roles. They are now deleted with the account.
ALTER TABLE public.analytics_events DROP CONSTRAINT IF EXISTS analytics_events_user_id_fkey;
ALTER TABLE public.analytics_events ADD CONSTRAINT analytics_events_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
