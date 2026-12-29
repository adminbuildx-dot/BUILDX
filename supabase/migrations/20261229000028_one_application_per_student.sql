-- One application per student: college email, roll number, phone and device may each be used once.
-- Existing rows are kept. The college email rule applies to new and changed rows only.
alter table public.buildx_join_applications
  add column if not exists device_hash text,
  add column if not exists manage_token_hash text,
  add column if not exists email_confirmed_at timestamptz,
  add column if not exists email_status text not null default 'pending'
    check (email_status in ('pending', 'sent', 'failed'));

alter table public.buildx_join_applications
  drop constraint if exists buildx_join_applications_role_id_email_key;

create unique index if not exists buildx_join_one_per_email
  on public.buildx_join_applications (email);
create unique index if not exists buildx_join_one_per_roll
  on public.buildx_join_applications (upper(roll_number)) where roll_number <> '';
create unique index if not exists buildx_join_one_per_phone
  on public.buildx_join_applications (right(regexp_replace(phone, '[^0-9]', '', 'g'), 10));
create unique index if not exists buildx_join_one_per_device
  on public.buildx_join_applications (device_hash) where device_hash is not null;
create unique index if not exists buildx_join_manage_token
  on public.buildx_join_applications (manage_token_hash) where manage_token_hash is not null;

-- A trigger, not a check, so staff can still move applications made before this rule.
create or replace function public.buildx_join_check_email()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.email !~ '^[^@[:space:]]+@svce[.]edu[.]in$' then
    raise exception 'Only @svce.edu.in email addresses can apply.' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists buildx_join_college_email on public.buildx_join_applications;
create trigger buildx_join_college_email
  before insert or update of email on public.buildx_join_applications
  for each row execute function public.buildx_join_check_email();
