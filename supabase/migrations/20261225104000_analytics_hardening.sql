-- Analytics could be written by anyone, signed in or not, with any event name and payload.
-- Direct writes are removed; signed-in users go through a validated, rate-limited function.
DROP POLICY IF EXISTS analytics_insert_any ON public.analytics_events;
REVOKE ALL ON public.analytics_events FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.analytics_events FROM authenticated;

CREATE FUNCTION public.track_event(p_event text, p_properties jsonb DEFAULT '{}'::jsonb)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_event IS NULL OR p_event NOT IN (
    'signin_completed','onboarding_completed','resume_upload','resume_generate','ats_analyze',
    'cover_letter_generate','interview_started','interview_graded','job_match','skills_analyze',
    'portfolio_drafted','portfolio_published','application_created','application_stage_changed',
    'checkout_started') THEN
    RAISE EXCEPTION 'unknown event' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_typeof(coalesce(p_properties, '{}'::jsonb)) <> 'object'
     OR octet_length(coalesce(p_properties, '{}'::jsonb)::text) > 2000 THEN
    RAISE EXCEPTION 'invalid properties' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('track:' || v_user::text, 0));
  IF (SELECT count(*) FROM public.analytics_events e
      WHERE e.user_id = v_user AND e.created_at > now() - interval '1 minute') >= 60 THEN
    RETURN false;
  END IF;
  INSERT INTO public.analytics_events (user_id, event, properties)
    VALUES (v_user, p_event, coalesce(p_properties, '{}'::jsonb));
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.track_event(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.track_event(text, jsonb) TO authenticated;

-- Sign-ups are recorded by the existing signup trigger, so they can be neither forged nor
-- lost while the address is still unconfirmed.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)), NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.subscriptions (user_id, plan, status)
  VALUES (NEW.id, 'free', 'active')
  ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.analytics_events (user_id, event) VALUES (NEW.id, 'signup_completed');
  RETURN NEW;
END $$;
