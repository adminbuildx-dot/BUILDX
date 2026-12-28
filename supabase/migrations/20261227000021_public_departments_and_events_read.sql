-- Allow unauthenticated (signup/public showcase) and authenticated users to read active departments and public events
BEGIN;

GRANT SELECT ON public.departments TO anon, authenticated;
GRANT SELECT ON public.events TO anon, authenticated;

DROP POLICY IF EXISTS "departments_public_read" ON public.departments;
CREATE POLICY "departments_public_read"
  ON public.departments
  FOR SELECT
  TO anon, authenticated
  USING (COALESCE(is_active, true) = true OR public.is_support_staff());

DROP POLICY IF EXISTS "events_public_read" ON public.events;
CREATE POLICY "events_public_read"
  ON public.events
  FOR SELECT
  TO anon, authenticated
  USING (true);

NOTIFY pgrst, 'reload schema';

COMMIT;
