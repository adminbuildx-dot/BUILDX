-- Lets staff turn off sign-up by email while students can still join with Google.
create or replace function public.buildx_site_access(p_preview text default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select coalesce(
      (select setting_value from buildx_platform_settings where setting_key = 'site_access'),
      '{}'::jsonb
    ) as v
  ), c as (
    select v,
      coalesce((v ->> 'portalOpen')::boolean, true)
      or (
        coalesce((v ->> 'autoOpen')::boolean, false)
        and nullif(v ->> 'opensAt', '') is not null
        and (v ->> 'opensAt')::timestamptz <= now()
      ) as is_open
    from s
  )
  select jsonb_build_object(
    'portalOpen', is_open,
    'signupsOpen', is_open and coalesce((v ->> 'signupsOpen')::boolean, true),
    'emailSignupsOpen', is_open
      and coalesce((v ->> 'signupsOpen')::boolean, true)
      and coalesce((v ->> 'emailSignupsOpen')::boolean, true),
    'uploadsOpen', coalesce((v ->> 'uploadsOpen')::boolean, true),
    'applicationsOpen', coalesce((v ->> 'applicationsOpen')::boolean, true),
    'opensAt', nullif(v ->> 'opensAt', ''),
    'title', coalesce(v ->> 'title', ''),
    'message', coalesce(v ->> 'message', ''),
    'buttonLabel', coalesce(v ->> 'buttonLabel', ''),
    'buttonUrl', coalesce(v ->> 'buttonUrl', ''),
    'contactEmail', coalesce(v ->> 'contactEmail', ''),
    'showJoinLink', coalesce((v ->> 'showJoinLink')::boolean, true),
    'preview', length(coalesce(p_preview, '')) >= 24 and (v ->> 'previewKey') = p_preview
  )
  from c
$$;
revoke all on function public.buildx_site_access(text) from public;
grant execute on function public.buildx_site_access(text) to anon, authenticated, service_role;

create or replace function public.buildx_enforce_signups_open()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  access jsonb := public.buildx_site_access();
begin
  if (access ->> 'emailSignupsOpen')::boolean then
    return new;
  end if;
  -- Supabase sets the provider itself, so a visitor cannot claim to come from Google.
  if (access ->> 'signupsOpen')::boolean
    and new.raw_app_meta_data ->> 'provider' = 'google' then
    return new;
  end if;
  if exists (
    select 1 from public.buildx_signup_passes
    where email = lower(trim(new.email)) and created_at > now() - interval '1 hour'
  ) then
    return new;
  end if;
  raise exception 'BuildX sign-ups are closed right now.' using errcode = '23514';
end;
$$;
