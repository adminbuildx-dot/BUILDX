-- Logos and partner logos shown on the public site, the student portal and the admin console.
-- Staff edit them in the admin console (setting_key 'branding'). Only public details are stored.
create or replace function public.buildx_branding()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select setting_value from buildx_platform_settings where setting_key = 'branding'),
    '{}'::jsonb
  )
$$;
revoke all on function public.buildx_branding() from public;
grant execute on function public.buildx_branding() to anon, authenticated, service_role;
