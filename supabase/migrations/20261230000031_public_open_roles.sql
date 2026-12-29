-- Open team roles for the public home page. Returns only what is already public on /join.
create or replace function public.buildx_open_roles()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object('code', code, 'title', title, 'summary', summary) order by created_at),
    '[]'::jsonb
  )
  from buildx_join_roles
  where is_open and (closes_at is null or closes_at > now())
$$;
revoke all on function public.buildx_open_roles() from public;
grant execute on function public.buildx_open_roles() to anon, authenticated, service_role;
