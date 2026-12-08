-- =============================================================================
-- QuickBite S6 Migration: Internal Owner Registration Monitoring Workflow
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.registration_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  email text,
  display_name text NOT NULL,
  selected_college_id uuid REFERENCES public.colleges(id) ON DELETE SET NULL,
  college_name text,
  notification_channel text NOT NULL DEFAULT 'IN_APP_ADMIN_FEED' CHECK (
    notification_channel IN ('IN_APP_ADMIN_FEED', 'EMAIL_PENDING_SMTP')
  ),
  email_dispatch_status text NOT NULL DEFAULT 'NOT_CONFIGURED' CHECK (
    email_dispatch_status IN ('NOT_CONFIGURED', 'QUEUED', 'SENT', 'FAILED')
  ),
  reviewed_by_admin boolean NOT NULL DEFAULT false,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_registration_events_created
  ON public.registration_events (created_at DESC);

ALTER TABLE public.registration_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS registration_events_admin_select ON public.registration_events;
CREATE POLICY registration_events_admin_select
  ON public.registration_events
  FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());

DROP POLICY IF EXISTS registration_events_admin_update ON public.registration_events;
CREATE POLICY registration_events_admin_update
  ON public.registration_events
  FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

REVOKE ALL ON public.registration_events FROM anon;
REVOKE INSERT, DELETE ON public.registration_events FROM authenticated;
GRANT SELECT, UPDATE ON public.registration_events TO authenticated;
GRANT ALL ON public.registration_events TO service_role;

ALTER TABLE public.registration_events REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'registration_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.registration_events;
  END IF;
END $$;

-- Update signup trigger to preserve exact existing onboarding while logging
-- internal registration monitoring events + in-app notifications for platform admins
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_display_name text;
  v_raw_college text;
  v_college_id uuid := NULL;
  v_college_name text := NULL;
BEGIN
  v_display_name := NULLIF(btrim(coalesce(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'display_name',
    split_part(coalesce(NEW.email, ''), '@', 1),
    'Campus Student'
  )), '');

  IF v_display_name IS NULL OR char_length(v_display_name) < 2 THEN
    v_display_name := 'Campus Student';
  END IF;
  v_display_name := left(v_display_name, 100);

  v_raw_college := NULLIF(btrim(coalesce(NEW.raw_user_meta_data->>'selected_college_id', '')), '');
  IF v_raw_college IS NOT NULL AND v_raw_college ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT c.id, c.name INTO v_college_id, v_college_name
    FROM public.colleges c
    WHERE c.id = v_raw_college::uuid AND c.is_active = true;
  END IF;

  INSERT INTO public.profiles (
    id,
    role,
    display_name,
    email,
    selected_college_id
  )
  VALUES (
    NEW.id,
    'student',
    v_display_name,
    NEW.email,
    v_college_id
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.registration_events (
    user_id,
    email,
    display_name,
    selected_college_id,
    college_name,
    notification_channel,
    email_dispatch_status
  )
  VALUES (
    NEW.id,
    NEW.email,
    v_display_name,
    v_college_id,
    v_college_name,
    'IN_APP_ADMIN_FEED',
    'NOT_CONFIGURED'
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    NEW.id,
    'student',
    'STUDENT_REGISTERED',
    'profile',
    NEW.id::text,
    jsonb_build_object(
      'email', NEW.email,
      'selected_college_id', v_college_id,
      'college_name', v_college_name
    )
  );

  -- Deliver in-app monitoring notification to any active platform_admin accounts
  INSERT INTO public.notifications (
    user_id,
    type,
    title,
    message,
    action_route,
    dedup_key
  )
  SELECT
    p.id,
    'GENERAL',
    left('New Student Signup • ' || v_display_name, 120),
    left(coalesce(NEW.email, 'No email') || CASE WHEN v_college_name IS NOT NULL THEN ' (' || v_college_name || ')' ELSE '' END || ' registered on QuickBite.', 400),
    '/profile',
    'reg:' || NEW.id::text || ':admin:' || p.id::text
  FROM public.profiles p
  WHERE p.role = 'platform_admin'
    AND p.is_deleted = false
  ON CONFLICT (dedup_key) DO NOTHING;

  RETURN NEW;
END;
$$;
