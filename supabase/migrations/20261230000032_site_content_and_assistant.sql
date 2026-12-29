-- Landing page text and chat assistant rules, edited in the admin console.
create or replace function public.buildx_site_content()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'content', coalesce(
      (select setting_value from buildx_platform_settings where setting_key = 'site_content'), '{}'::jsonb),
    'assistant', coalesce(
      (select setting_value from buildx_platform_settings where setting_key = 'assistant'), '{}'::jsonb)
  )
$$;
revoke all on function public.buildx_site_content() from public;
grant execute on function public.buildx_site_content() to anon, authenticated, service_role;

-- How many questions each visitor or student has asked. No question or answer is stored.
create table if not exists public.buildx_assistant_usage (
  subject text not null check (char_length(subject) <= 80),
  period date not null,
  used integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (subject, period)
);
alter table public.buildx_assistant_usage enable row level security;
revoke all on public.buildx_assistant_usage from anon, authenticated;
grant select, insert, update, delete on public.buildx_assistant_usage to service_role;

-- Counts one question if the limit allows it. A single statement, so parallel requests cannot
-- both take the last one. Returns how many are left, or -1 when there are none.
create or replace function public.buildx_assistant_take(p_subject text, p_period date, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used integer;
begin
  if p_limit <= 0 then
    return -1;
  end if;
  insert into buildx_assistant_usage as u (subject, period, used)
  values (p_subject, p_period, 1)
  on conflict (subject, period) do update
    set used = u.used + 1, updated_at = now()
    where u.used < p_limit
  returning used into v_used;
  return case when v_used is null then -1 else p_limit - v_used end;
end;
$$;
revoke all on function public.buildx_assistant_take(text, date, integer) from public, anon, authenticated;
grant execute on function public.buildx_assistant_take(text, date, integer) to service_role;
