-- 1. Student portal switch, controlled from the admin console (setting_key 'site_access').
-- 2. "Join BuildX" roles and applications.
-- Adds objects only; no existing row is changed.

-- What visitors may know about the current state. The preview key itself is never returned.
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

-- Emails staff are creating accounts for. These may register while sign-ups are closed.
create table if not exists public.buildx_signup_passes (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.buildx_signup_passes enable row level security;
revoke all on public.buildx_signup_passes from anon, authenticated;
grant select, insert, update, delete on public.buildx_signup_passes to service_role;

create or replace function public.buildx_enforce_signups_open()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (public.buildx_site_access() ->> 'signupsOpen')::boolean then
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
revoke all on function public.buildx_enforce_signups_open() from public, anon, authenticated;

drop trigger if exists buildx_enforce_signups_open_trigger on auth.users;
create trigger buildx_enforce_signups_open_trigger
  before insert on auth.users
  for each row execute function public.buildx_enforce_signups_open();

create table if not exists public.buildx_join_roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^BX-[A-Z0-9]{2,12}(-[A-Z0-9]{1,6})?$'),
  title text not null check (char_length(title) between 3 and 80),
  summary text not null default '' check (char_length(summary) <= 1200),
  is_open boolean not null default true,
  closes_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.buildx_join_applications (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  role_id uuid not null references public.buildx_join_roles (id) on delete restrict,
  full_name text not null check (char_length(full_name) between 2 and 100),
  email text not null check (email = lower(email) and char_length(email) <= 160),
  phone text not null check (char_length(phone) <= 20),
  roll_number text not null default '' check (char_length(roll_number) <= 20),
  department_code text not null default '' check (char_length(department_code) <= 20),
  study_year smallint check (study_year between 1 and 5),
  skills text not null default '' check (char_length(skills) <= 300),
  work_url text not null default '' check (char_length(work_url) <= 300),
  motivation text not null check (char_length(motivation) between 20 and 1000),
  source text not null default '' check (char_length(source) <= 40),
  stage text not null default 'new'
    check (stage in ('new', 'shortlisted', 'interview', 'selected', 'not_selected')),
  staff_notes text not null default '' check (char_length(staff_notes) <= 2000),
  consent_at timestamptz not null default now(),
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (role_id, email)
);
create index if not exists buildx_join_applications_created_idx
  on public.buildx_join_applications (created_at desc);
create index if not exists buildx_join_applications_ip_idx
  on public.buildx_join_applications (ip_hash, created_at);

-- Applicant details are personal data: only the server may read or write them.
alter table public.buildx_join_roles enable row level security;
alter table public.buildx_join_applications enable row level security;
revoke all on public.buildx_join_roles, public.buildx_join_applications from anon, authenticated;
grant select, insert, update, delete
  on public.buildx_join_roles, public.buildx_join_applications to service_role;

insert into public.buildx_join_roles (code, title, summary)
values (
  'BX-CORE',
  'BuildX Core Team (open application)',
  'Not sure which role fits? Apply here and tell us what you enjoy building.'
)
on conflict (code) do nothing;
