-- Atomic per-user AI limits, shared by every AI feature.

-- Tunable without a deploy:
--   UPDATE public.ai_limits SET per_minute = 10, per_day = 100;
CREATE TABLE public.ai_limits (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  per_minute integer NOT NULL DEFAULT 6 CHECK (per_minute > 0),
  per_day integer NOT NULL DEFAULT 60 CHECK (per_day > 0)
);
INSERT INTO public.ai_limits (id) VALUES (true);
ALTER TABLE public.ai_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_limits FROM anon, authenticated;
GRANT ALL ON public.ai_limits TO service_role;

CREATE TABLE public.ai_requests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_requests_user_created_idx ON public.ai_requests (user_id, created_at DESC);
ALTER TABLE public.ai_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_requests FROM anon, authenticated;
GRANT ALL ON public.ai_requests TO service_role;

-- Records one request for the CALLER, or refuses it. The advisory lock serialises requests of
-- the same user, so parallel calls cannot both pass the check. The user and the limits come
-- from the session and the table, never from arguments.
CREATE FUNCTION public.consume_ai_quota(p_feature text)
RETURNS TABLE (allowed boolean, retry_after_seconds integer, remaining_today integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_per_minute integer;
  v_per_day integer;
  v_minute integer;
  v_day integer;
  v_oldest_minute timestamptz;
  v_oldest_day timestamptz;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_feature IS NULL OR p_feature NOT IN
    ('resume','ats','cover_letter','interview','portfolio','job_match','skills','next_actions','extract') THEN
    RAISE EXCEPTION 'unknown feature' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ai_quota:' || v_user::text, 0));
  v_now := clock_timestamp();

  SELECT l.per_minute, l.per_day INTO v_per_minute, v_per_day FROM public.ai_limits l;
  DELETE FROM public.ai_requests r WHERE r.user_id = v_user AND r.created_at < v_now - interval '24 hours';
  SELECT count(*) FILTER (WHERE r.created_at > v_now - interval '1 minute'), count(*),
         min(r.created_at) FILTER (WHERE r.created_at > v_now - interval '1 minute'), min(r.created_at)
    INTO v_minute, v_day, v_oldest_minute, v_oldest_day
    FROM public.ai_requests r WHERE r.user_id = v_user;

  IF v_day >= v_per_day THEN
    RETURN QUERY SELECT false,
      greatest(1, ceil(extract(epoch FROM v_oldest_day + interval '24 hours' - v_now)))::integer, 0;
    RETURN;
  END IF;
  IF v_minute >= v_per_minute THEN
    RETURN QUERY SELECT false,
      greatest(1, ceil(extract(epoch FROM v_oldest_minute + interval '1 minute' - v_now)))::integer,
      v_per_day - v_day;
    RETURN;
  END IF;

  INSERT INTO public.ai_requests (user_id, created_at) VALUES (v_user, v_now);
  INSERT INTO public.usage_counters AS c (user_id, feature, period_start, count)
    VALUES (v_user, p_feature, date_trunc('month', v_now AT TIME ZONE 'UTC')::date, 1)
    ON CONFLICT (user_id, feature, period_start) DO UPDATE SET count = c.count + 1;
  RETURN QUERY SELECT true, 0, v_per_day - v_day - 1;
END $$;
REVOKE ALL ON FUNCTION public.consume_ai_quota(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(text) TO authenticated;
