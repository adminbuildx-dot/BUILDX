-- Access rules, sign-up and self-promotion fixes.
-- Idempotent and non-destructive: replaces functions, policies and triggers; changes no existing rows.

-- ---------------------------------------------------------------------------
-- 1. Sign-up
-- The old trigger demanded a roll number and phone from EVERY new auth user, so Google sign-in,
-- staff/HOD invitations and admin-created accounts failed with "Database error saving new user".
-- The sign-up form already requires these fields; here we only validate what was supplied.
-- The @svce.edu.in rule (enforce_svce_email_domain) is unchanged.
-- ---------------------------------------------------------------------------
create or replace function public.validate_buildx_signup()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_roll text := upper(trim(coalesce(new.raw_user_meta_data ->> 'roll_number', '')));
  v_phone text := regexp_replace(
    coalesce(nullif(new.raw_user_meta_data ->> 'phone_number', ''), new.raw_user_meta_data ->> 'phone', ''),
    '[\s-]', '', 'g');
begin
  if v_phone <> '' and v_phone !~ '^([+]?91)?[6-9][0-9]{9}$' then
    raise exception 'Enter a valid Indian mobile number.' using errcode = '23514';
  end if;
  if v_roll <> '' and exists (select 1 from public.profiles p where upper(p.roll_number) = v_roll) then
    raise exception 'This college roll number is already registered.' using errcode = '23505';
  end if;
  return new;
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  insert into public.profiles (id, full_name, phone_number)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'name'), '')),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'phone_number'), ''), nullif(trim(new.raw_user_meta_data ->> 'phone'), ''))
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Role helpers
-- Organization, club and domain leads are students. They work through the admin API (which checks
-- their scope), so they must not pass the "campus staff" test used by row policies.
-- ---------------------------------------------------------------------------
create or replace function public.is_support_staff()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.has_buildx_role(array['super_admin','admin','buildx_admin','support_staff','principal','hod']);
$$;

create or replace function public.is_project_reviewer()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.has_buildx_role(array['super_admin','admin','buildx_admin','principal','hod']);
$$;

-- ---------------------------------------------------------------------------
-- 3. projects <-> project_members
-- Their policies queried each other: "infinite recursion detected in policy for relation projects".
-- SECURITY DEFINER helpers break the loop.
-- ---------------------------------------------------------------------------
create or replace function public.is_project_owner(p_project_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.projects p
    where p.id = p_project_id and auth.uid() in (p.owner_id, p.submitted_by));
$$;

create or replace function public.is_project_member(p_project_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.project_members m
    where m.project_id = p_project_id and auth.uid() in (m.user_id, m.student_id));
$$;

create or replace function public.is_project_public(p_project_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.projects p
    where p.id = p_project_id and p.status in ('approved','verified','published','featured'));
$$;

create or replace function public.is_project_open_for_edit(p_project_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.projects p
    where p.id = p_project_id
      and p.status in ('draft','unverified','submitted','pending','revision_required','changes_requested','rejected'));
$$;

revoke all on function public.is_project_reviewer(), public.is_project_owner(uuid),
  public.is_project_member(uuid), public.is_project_public(uuid), public.is_project_open_for_edit(uuid) from public;
grant execute on function public.is_project_reviewer(), public.is_project_owner(uuid),
  public.is_project_member(uuid), public.is_project_public(uuid), public.is_project_open_for_edit(uuid)
  to anon, authenticated, service_role;

drop policy if exists projects_select_portal on public.projects;
create policy projects_select_portal on public.projects for select to anon, authenticated
using (status in ('approved','verified','published','featured')
  or owner_id = (select auth.uid()) or submitted_by = (select auth.uid())
  or public.is_project_member(id));

drop policy if exists projects_insert_own on public.projects;
create policy projects_insert_own on public.projects for insert to authenticated
with check (owner_id = (select auth.uid()) and submitted_by = (select auth.uid()));
drop policy if exists "Verified students can submit projects" on public.projects;

drop policy if exists projects_update_own on public.projects;
create policy projects_update_own on public.projects for update to authenticated
using (owner_id = (select auth.uid()) or submitted_by = (select auth.uid()) or public.is_project_reviewer())
with check (owner_id = (select auth.uid()) or submitted_by = (select auth.uid()) or public.is_project_reviewer());

drop policy if exists projects_delete_own on public.projects;
create policy projects_delete_own on public.projects for delete to authenticated
using ((owner_id = (select auth.uid()) or submitted_by = (select auth.uid()))
  and status in ('draft','unverified','revision_required','rejected'));

drop policy if exists project_members_select_all on public.project_members;
drop policy if exists "View members of accessible projects" on public.project_members;
drop policy if exists project_members_select_accessible on public.project_members;
create policy project_members_select_accessible on public.project_members for select to anon, authenticated
using (user_id = (select auth.uid()) or student_id = (select auth.uid())
  or public.is_project_public(project_id) or public.is_project_owner(project_id)
  or public.is_project_member(project_id) or public.is_project_reviewer());

drop policy if exists "Project owners can add members" on public.project_members;
drop policy if exists project_members_manage_owner on public.project_members;
create policy project_members_manage_owner on public.project_members for all to authenticated
using (public.is_project_owner(project_id) and public.is_project_open_for_edit(project_id))
with check (public.is_project_owner(project_id) and public.is_project_open_for_edit(project_id));

-- Owners may edit and submit, never approve, feature or publish their own work.
-- current_user is only 'authenticated' for direct client writes; server and definer code is unaffected.
create or replace function public.guard_project_write()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_project_reviewer() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status is null or new.status not in ('draft','unverified','submitted','pending') then
      new.status := 'unverified';
    end if;
    new.review_notes := null; new.reviewed_by := null; new.review_claimed_by := null;
    new.verified_by := null; new.assigned_to := null;
    new.published_at := null; new.featured_at := null;
    new.upvote_count := 0; new.readiness_score := 0;
    return new;
  end if;
  if old.status not in ('draft','unverified','submitted','pending','revision_required','changes_requested','rejected') then
    raise exception 'This project is in review or approved and can no longer be edited.' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
     and new.status not in ('draft','unverified','submitted','pending') then
    raise exception 'Only a reviewer can set this project status.' using errcode = '42501';
  end if;
  new.owner_id := old.owner_id; new.submitted_by := old.submitted_by;
  new.review_notes := old.review_notes; new.reviewed_by := old.reviewed_by;
  new.review_claimed_by := old.review_claimed_by;
  new.verified_by := old.verified_by; new.assigned_to := old.assigned_to;
  new.published_at := old.published_at; new.featured_at := old.featured_at;
  new.upvote_count := old.upvote_count; new.readiness_score := old.readiness_score;
  return new;
end $$;
drop trigger if exists a_guard_project_write on public.projects;
create trigger a_guard_project_write before insert or update on public.projects
for each row execute function public.guard_project_write();

-- ---------------------------------------------------------------------------
-- 4. profiles: a student could set their own role to super_admin
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile_write()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if public.is_buildx_admin() then
    if not public.has_buildx_role(array['super_admin'])
       and (new.role = 'super_admin' or (tg_op = 'UPDATE' and old.role = 'super_admin'))
       and (tg_op = 'INSERT' or new.role is distinct from old.role) then
      raise exception 'Only a super admin can grant or remove super admin access.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.role := 'student';
    new.email := null; -- filled from auth.users by sync_profiles_columns
    new.student_registry_id := null;
  else
    new.role := old.role;
    new.email := old.email;
    new.student_registry_id := old.student_registry_id;
  end if;
  return new;
end $$;
drop trigger if exists a_guard_profile_write on public.profiles;
create trigger a_guard_profile_write before insert or update on public.profiles
for each row execute function public.guard_profile_write();

-- Every signed-in student could read every classmate's phone and email.
-- The portal reads public profile fields through its server instead.
drop policy if exists profiles_select_campus_or_staff on public.profiles;

-- ---------------------------------------------------------------------------
-- 5. Platform settings hold provider keys and were readable by every signed-in user
-- ---------------------------------------------------------------------------
drop policy if exists buildx_platform_settings_read_policy on public.buildx_platform_settings;
drop policy if exists buildx_platform_settings_admin_write on public.buildx_platform_settings;
drop policy if exists admin_all_buildx_platform_settings on public.buildx_platform_settings;
drop policy if exists platform_settings_staff_read on public.buildx_platform_settings;
drop policy if exists platform_settings_admin_manage on public.buildx_platform_settings;
create policy platform_settings_staff_read on public.buildx_platform_settings for select to authenticated
using (public.is_project_reviewer() and setting_key not in ('email_providers_vault','email_account_otps'));
create policy platform_settings_admin_manage on public.buildx_platform_settings for all to authenticated
using (public.is_buildx_admin() and setting_key not in ('email_providers_vault','email_account_otps'))
with check (public.is_buildx_admin() and setting_key not in ('email_providers_vault','email_account_otps'));

-- ---------------------------------------------------------------------------
-- 6. Guild posts: authors could verify their own post
-- ---------------------------------------------------------------------------
create or replace function public.guard_guild_post_write()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_support_staff() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending_verification';
    new.admin_note := null; new.verified_at := null; new.team_id := null;
    return new;
  end if;
  if new.status is distinct from old.status and new.status not in ('pending_verification','closed') then
    raise exception 'Only a reviewer can verify a guild post.' using errcode = '42501';
  end if;
  new.author_id := old.author_id; new.admin_note := old.admin_note;
  new.verified_at := old.verified_at; new.team_id := old.team_id;
  return new;
end $$;
drop trigger if exists a_guard_guild_post_write on public.guild_posts;
create trigger a_guard_guild_post_write before insert or update on public.guild_posts
for each row execute function public.guard_guild_post_write();

-- ---------------------------------------------------------------------------
-- 7. Teams: anyone could add themselves to any team, even as its lead
-- ---------------------------------------------------------------------------
drop policy if exists team_members_manage_lead_or_self on public.team_members;
drop policy if exists team_members_manage_lead on public.team_members;
create policy team_members_manage_lead on public.team_members for all to authenticated
using (public.is_team_lead(team_id)) with check (public.is_team_lead(team_id));
drop policy if exists team_members_leave_self on public.team_members;
create policy team_members_leave_self on public.team_members for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists team_invites_select_auth on public.team_invites;
drop policy if exists team_invites_select_involved on public.team_invites;
create policy team_invites_select_involved on public.team_invites for select to authenticated
using (invited_by = (select auth.uid()) or public.is_team_member(team_id) or public.is_team_lead(team_id)
  or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and lower(p.email) = lower(team_invites.email)));
drop policy if exists team_invites_manage_auth on public.team_invites;
drop policy if exists team_invites_manage_lead on public.team_invites;
create policy team_invites_manage_lead on public.team_invites for all to authenticated
using (invited_by = (select auth.uid()) and public.is_team_lead(team_id))
with check (invited_by = (select auth.uid()) and public.is_team_lead(team_id) and status <> 'accepted');

drop policy if exists team_members_join on public.buildx_team_members;
create policy team_members_join on public.buildx_team_members for insert to authenticated
with check (student_id = (select auth.uid())
  and exists (select 1 from public.buildx_teams t where t.id = team_id and t.created_by = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- 8. "FOR ALL USING (true)" let anyone delete other people's likes, votes, follows and memberships
-- ---------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select * from (values
    ('comment_likes','user_id'), ('project_upvotes','user_id'),
    ('guild_memberships','user_id'), ('peer_follows','follower_id')) v(t, c)
  loop
    execute format('drop policy if exists %I on public.%I', r.t || '_manage_own', r.t);
    execute format('drop policy if exists %I on public.%I', r.t || '_select_auth', r.t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', r.t || '_select_auth', r.t);
    execute format('create policy %I on public.%I for all to authenticated using (%I = (select auth.uid())) with check (%I = (select auth.uid()))',
      r.t || '_manage_own', r.t, r.c, r.c);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 9. Organizations: any lead could edit any organization; any student could self-join as a lead.
-- Leads manage their own organization through the admin API, which checks the organization.
-- ---------------------------------------------------------------------------
drop policy if exists buildx_orgs_manage_leads on public.buildx_organizations;
drop policy if exists buildx_org_members_manage_leads on public.buildx_organization_members;
drop policy if exists org_members_join on public.buildx_organization_members;
drop policy if exists org_invites_create on public.buildx_organization_invitations;

-- ---------------------------------------------------------------------------
-- 10. Support tickets: students could change status, assignee and unread counts directly
-- ---------------------------------------------------------------------------
drop policy if exists staff_update_support_tickets on public.support_tickets;
create policy staff_update_support_tickets on public.support_tickets for update to authenticated
using (public.is_support_staff()) with check (public.is_support_staff());

notify pgrst, 'reload schema';
