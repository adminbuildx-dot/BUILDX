-- =============================================================================
-- BuildX Unified Portal + Admin + Public Web Integration Migration
-- =============================================================================
-- Bridges the monorepo/admin schema (migrations 01–19) and the Build--X student
-- portal schema so apps/web, apps/portal, and apps/admin share one live database
-- with full bidirectional data flow. Safe, additive, and idempotent.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Unified RBAC Helpers (recognizes BOTH user_roles and profiles.role)
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text DEFAULT 'student';

CREATE OR REPLACE FUNCTION public.has_buildx_role(allowed_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND (
        ur.role::text = ANY(allowed_roles)
        OR ur.role::text = 'super_admin'
        OR (ur.role::text IN ('admin', 'buildx_admin') AND ('buildx_admin' = ANY(allowed_roles) OR 'admin' = ANY(allowed_roles)))
      )
  )
  OR EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (
        p.role::text = ANY(allowed_roles)
        OR p.role::text = 'super_admin'
        OR (p.role::text = 'admin' AND ('buildx_admin' = ANY(allowed_roles) OR 'admin' = ANY(allowed_roles)))
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_support_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_buildx_role(ARRAY[
    'super_admin',
    'admin',
    'buildx_admin',
    'support_staff',
    'principal',
    'hod',
    'organization_lead',
    'club_lead',
    'domain_lead'
  ]);
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT ur.role::text FROM public.user_roles ur WHERE ur.user_id = auth.uid() LIMIT 1),
    (SELECT p.role::text FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1),
    'student'
  );
$$;

GRANT EXECUTE ON FUNCTION public.has_buildx_role(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_support_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. Unified Departments (syncs code <-> department_code, name <-> department_name)
-- -----------------------------------------------------------------------------
ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS code text,
  ADD COLUMN IF NOT EXISTS name text,
  ADD COLUMN IF NOT EXISTS department_code text,
  ADD COLUMN IF NOT EXISTS department_name text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

UPDATE public.departments
SET
  code = COALESCE(NULLIF(trim(code), ''), NULLIF(trim(department_code), '')),
  department_code = COALESCE(NULLIF(trim(department_code), ''), NULLIF(trim(code), '')),
  name = COALESCE(NULLIF(trim(name), ''), NULLIF(trim(department_name), '')),
  department_name = COALESCE(NULLIF(trim(department_name), ''), NULLIF(trim(name), ''));

CREATE UNIQUE INDEX IF NOT EXISTS idx_departments_code_unique
  ON public.departments (code)
  WHERE code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_departments_dept_code_unique
  ON public.departments (department_code)
  WHERE department_code IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_departments_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.code := COALESCE(NULLIF(trim(NEW.code), ''), NULLIF(trim(NEW.department_code), ''));
  NEW.department_code := COALESCE(NULLIF(trim(NEW.department_code), ''), NEW.code);
  NEW.name := COALESCE(NULLIF(trim(NEW.name), ''), NULLIF(trim(NEW.department_name), ''));
  NEW.department_name := COALESCE(NULLIF(trim(NEW.department_name), ''), NEW.name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_departments_sync_columns ON public.departments;
CREATE TRIGGER trg_departments_sync_columns
  BEFORE INSERT OR UPDATE ON public.departments
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_departments_columns();

INSERT INTO public.departments (code, name, department_code, department_name)
VALUES
  ('CSE', 'Computer Science and Engineering', 'CSE', 'Computer Science and Engineering'),
  ('CSM', 'Computer Science & Engineering (AI & ML)', 'CSM', 'Computer Science & Engineering (AI & ML)'),
  ('CSD', 'Computer Science & Engineering (Data Science)', 'CSD', 'Computer Science & Engineering (Data Science)'),
  ('ECE', 'Electronics and Communication Engineering', 'ECE', 'Electronics and Communication Engineering'),
  ('EEE', 'Electrical and Electronics Engineering', 'EEE', 'Electrical and Electronics Engineering'),
  ('ME', 'Mechanical Engineering', 'ME', 'Mechanical Engineering'),
  ('CE', 'Civil Engineering', 'CE', 'Civil Engineering'),
  ('IT', 'Information Technology', 'IT', 'Information Technology')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Unified Profiles + Sync with student_registry & user_roles
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS last_name text,
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS username text,
  ADD COLUMN IF NOT EXISTS roll_number text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS department_code text,
  ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS study_year integer,
  ADD COLUMN IF NOT EXISTS graduation_year integer,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS phone_number text,
  ADD COLUMN IF NOT EXISTS bio text,
  ADD COLUMN IF NOT EXISTS headline text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS avatar_path text,
  ADD COLUMN IF NOT EXISTS github_url text,
  ADD COLUMN IF NOT EXISTS linkedin_url text,
  ADD COLUMN IF NOT EXISTS portfolio_url text,
  ADD COLUMN IF NOT EXISTS visibility text DEFAULT 'campus',
  ADD COLUMN IF NOT EXISTS open_to_collab boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS skills text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS education jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS role text DEFAULT 'student',
  ADD COLUMN IF NOT EXISTS student_registry_id uuid REFERENCES public.student_registry(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_unique
  ON public.profiles (username)
  WHERE username IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_profiles_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dept_id uuid;
  v_dept_code text;
BEGIN
  -- Keep phone <-> phone_number synced
  IF NEW.phone IS DISTINCT FROM OLD.phone AND NEW.phone IS NOT NULL THEN
    NEW.phone_number := NEW.phone;
  ELSIF NEW.phone_number IS DISTINCT FROM OLD.phone_number AND NEW.phone_number IS NOT NULL THEN
    NEW.phone := NEW.phone_number;
  ELSE
    NEW.phone := COALESCE(NEW.phone, NEW.phone_number);
    NEW.phone_number := COALESCE(NEW.phone_number, NEW.phone);
  END IF;

  -- Keep avatar_url <-> avatar_path synced
  IF NEW.avatar_url IS DISTINCT FROM OLD.avatar_url AND NEW.avatar_url IS NOT NULL THEN
    NEW.avatar_path := NEW.avatar_url;
  ELSIF NEW.avatar_path IS DISTINCT FROM OLD.avatar_path AND NEW.avatar_path IS NOT NULL THEN
    NEW.avatar_url := NEW.avatar_path;
  ELSE
    NEW.avatar_url := COALESCE(NEW.avatar_url, NEW.avatar_path);
    NEW.avatar_path := COALESCE(NEW.avatar_path, NEW.avatar_url);
  END IF;

  -- Keep full_name <-> first_name / last_name synced
  IF (NEW.first_name IS NOT NULL OR NEW.last_name IS NOT NULL)
     AND (NEW.full_name IS NULL OR trim(NEW.full_name) = '') THEN
    NEW.full_name := trim(concat_ws(' ', NEW.first_name, NEW.last_name));
  END IF;

  -- Resolve department_id <-> department_code
  IF NEW.department_code IS NOT NULL AND NEW.department_id IS NULL THEN
    SELECT d.id INTO v_dept_id
    FROM public.departments d
    WHERE upper(COALESCE(d.code, d.department_code)) = upper(NEW.department_code)
    LIMIT 1;
    NEW.department_id := v_dept_id;
  ELSIF NEW.department_id IS NOT NULL AND NEW.department_code IS NULL THEN
    SELECT COALESCE(d.code, d.department_code) INTO v_dept_code
    FROM public.departments d
    WHERE d.id = NEW.department_id
    LIMIT 1;
    NEW.department_code := v_dept_code;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_sync_columns ON public.profiles;
CREATE TRIGGER trg_profiles_sync_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profiles_columns();

-- Keep student_registry & user_roles in sync when students sign up or update profile
CREATE OR REPLACE FUNCTION public.sync_profile_to_admin_registry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg_id uuid;
  v_email text;
BEGIN
  v_email := lower(trim(COALESCE(NEW.email, '')));

  -- Ensure a matching student_registry record when roll_number or email is known
  IF NEW.student_registry_id IS NULL AND (NULLIF(trim(COALESCE(NEW.roll_number, '')), '') IS NOT NULL OR v_email <> '') THEN
    SELECT sr.id INTO v_reg_id
    FROM public.student_registry sr
    WHERE (v_email <> '' AND lower(sr.college_email) = v_email)
       OR (NULLIF(trim(COALESCE(NEW.roll_number, '')), '') IS NOT NULL AND upper(sr.roll_number) = upper(trim(NEW.roll_number)))
    LIMIT 1;

    IF v_reg_id IS NULL AND v_email <> '' AND NULLIF(trim(COALESCE(NEW.roll_number, '')), '') IS NOT NULL THEN
      INSERT INTO public.student_registry (roll_number, college_email, department_id, academic_year, is_active)
      VALUES (
        upper(trim(NEW.roll_number)),
        v_email,
        NEW.department_id,
        COALESCE(NEW.study_year, 1),
        true
      )
      ON CONFLICT DO NOTHING
      RETURNING id INTO v_reg_id;
    END IF;

    IF v_reg_id IS NOT NULL THEN
      UPDATE public.profiles SET student_registry_id = v_reg_id WHERE id = NEW.id AND student_registry_id IS NULL;
    END IF;
  ELSIF NEW.student_registry_id IS NOT NULL THEN
    UPDATE public.student_registry
    SET
      department_id = COALESCE(NEW.department_id, department_id),
      academic_year = COALESCE(NEW.study_year, academic_year)
    WHERE id = NEW.student_registry_id;
  END IF;

  -- Ensure a matching user_roles row exists
  IF NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = NEW.id) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, COALESCE(NULLIF(NEW.role, ''), 'student'))
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_sync_admin_registry ON public.profiles;
CREATE TRIGGER trg_profiles_sync_admin_registry
  AFTER INSERT OR UPDATE OF email, roll_number, department_id, study_year, role ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_to_admin_registry();

-- Allow students to insert their own profile during signup
DROP POLICY IF EXISTS "profiles_insert_own_student" ON public.profiles;
CREATE POLICY "profiles_insert_own_student"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid() AND COALESCE(role, 'student') = 'student');

-- -----------------------------------------------------------------------------
-- 4. Unified Projects & Project Members (syncs portal & admin columns)
-- -----------------------------------------------------------------------------
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS tagline text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS problem text,
  ADD COLUMN IF NOT EXISTS solution text,
  ADD COLUMN IF NOT EXISTS impact text,
  ADD COLUMN IF NOT EXISTS kind text DEFAULT 'software',
  ADD COLUMN IF NOT EXISTS submission_type text DEFAULT 'software',
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS submitted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS department_code text,
  ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS academic_year_label text,
  ADD COLUMN IF NOT EXISTS repo_url text,
  ADD COLUMN IF NOT EXISTS github_url text,
  ADD COLUMN IF NOT EXISTS demo_url text,
  ADD COLUMN IF NOT EXISTS video_url text,
  ADD COLUMN IF NOT EXISTS cover_url text,
  ADD COLUMN IF NOT EXISTS cover_image_path text,
  ADD COLUMN IF NOT EXISTS images text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS techs text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS technologies text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tags jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS upvote_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS readiness_score integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_to text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS review_claimed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS review_notes text,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS featured_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.sync_projects_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dept_id uuid;
  v_dept_code text;
BEGIN
  -- Owner / Submitter sync
  NEW.owner_id := COALESCE(NEW.owner_id, NEW.submitted_by);
  NEW.submitted_by := COALESCE(NEW.submitted_by, NEW.owner_id);

  -- Repo URL sync
  IF TG_OP = 'UPDATE' AND NEW.repo_url IS DISTINCT FROM OLD.repo_url THEN
    NEW.github_url := NEW.repo_url;
  ELSIF TG_OP = 'UPDATE' AND NEW.github_url IS DISTINCT FROM OLD.github_url THEN
    NEW.repo_url := NEW.github_url;
  ELSE
    NEW.repo_url := COALESCE(NEW.repo_url, NEW.github_url);
    NEW.github_url := COALESCE(NEW.github_url, NEW.repo_url);
  END IF;

  -- Cover image sync
  IF TG_OP = 'UPDATE' AND NEW.cover_url IS DISTINCT FROM OLD.cover_url THEN
    NEW.cover_image_path := NEW.cover_url;
  ELSIF TG_OP = 'UPDATE' AND NEW.cover_image_path IS DISTINCT FROM OLD.cover_image_path THEN
    NEW.cover_url := NEW.cover_image_path;
  ELSE
    NEW.cover_url := COALESCE(NEW.cover_url, NEW.cover_image_path);
    NEW.cover_image_path := COALESCE(NEW.cover_image_path, NEW.cover_url);
  END IF;

  -- Tech stack sync
  IF TG_OP = 'UPDATE' AND NEW.techs IS DISTINCT FROM OLD.techs THEN
    NEW.technologies := NEW.techs;
  ELSIF TG_OP = 'UPDATE' AND NEW.technologies IS DISTINCT FROM OLD.technologies THEN
    NEW.techs := NEW.technologies;
  ELSE
    NEW.techs := COALESCE(NULLIF(NEW.techs, '{}'::text[]), NEW.technologies, '{}'::text[]);
    NEW.technologies := COALESCE(NULLIF(NEW.technologies, '{}'::text[]), NEW.techs, '{}'::text[]);
  END IF;

  -- Description / Tagline sync
  IF NULLIF(trim(COALESCE(NEW.description, '')), '') IS NULL THEN
    NEW.description := COALESCE(NULLIF(trim(NEW.tagline), ''), NULLIF(trim(NEW.problem), ''), NEW.title);
  END IF;
  IF NULLIF(trim(COALESCE(NEW.tagline, '')), '') IS NULL THEN
    NEW.tagline := left(COALESCE(NEW.description, NEW.title), 180);
  END IF;

  -- Submission type / Kind sync
  NEW.kind := COALESCE(NULLIF(NEW.kind, ''), NULLIF(NEW.submission_type, ''), 'software');
  NEW.submission_type := COALESCE(NULLIF(NEW.submission_type, ''), NEW.kind, 'software');

  -- Slug fallback
  IF NULLIF(trim(COALESCE(NEW.slug, '')), '') IS NULL THEN
    NEW.slug := regexp_replace(lower(trim(COALESCE(NEW.title, 'project'))), '[^a-z0-9]+', '-', 'g')
      || '-' || left(replace(COALESCE(NEW.id, gen_random_uuid())::text, '-', ''), 6);
  END IF;

  -- Department code <-> id sync
  IF NEW.department_code IS NOT NULL AND NEW.department_id IS NULL THEN
    SELECT d.id INTO v_dept_id
    FROM public.departments d
    WHERE upper(COALESCE(d.code, d.department_code)) = upper(NEW.department_code)
    LIMIT 1;
    NEW.department_id := v_dept_id;
  ELSIF NEW.department_id IS NOT NULL AND NEW.department_code IS NULL THEN
    SELECT COALESCE(d.code, d.department_code) INTO v_dept_code
    FROM public.departments d
    WHERE d.id = NEW.department_id
    LIMIT 1;
    NEW.department_code := v_dept_code;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_projects_sync_columns ON public.projects;
CREATE TRIGGER trg_projects_sync_columns
  BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_projects_columns();

-- Unified project_members columns
ALTER TABLE public.project_members
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS name text,
  ADD COLUMN IF NOT EXISTS roll_number text,
  ADD COLUMN IF NOT EXISTS handle text,
  ADD COLUMN IF NOT EXISTS department_code text,
  ADD COLUMN IF NOT EXISTS role text DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS member_role text DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS role_label text,
  ADD COLUMN IF NOT EXISTS joined_at timestamptz DEFAULT now();

CREATE OR REPLACE FUNCTION public.sync_project_members_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.user_id := COALESCE(NEW.user_id, NEW.student_id);
  NEW.student_id := COALESCE(NEW.student_id, NEW.user_id);
  NEW.role := COALESCE(NULLIF(NEW.role, ''), NULLIF(NEW.member_role, ''), 'member');
  NEW.member_role := COALESCE(NULLIF(NEW.member_role, ''), NEW.role, 'member');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_members_sync_columns ON public.project_members;
CREATE TRIGGER trg_project_members_sync_columns
  BEFORE INSERT OR UPDATE ON public.project_members
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_project_members_columns();

-- -----------------------------------------------------------------------------
-- 5. Portal Core Tables (Events, Certificates, Notifications, Support, Orgs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  type text NOT NULL DEFAULT 'workshop',
  summary text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  venue text NOT NULL DEFAULT 'SVCE Campus',
  is_online boolean NOT NULL DEFAULT false,
  capacity integer NOT NULL DEFAULT 100,
  registered_count integer NOT NULL DEFAULT 0,
  registration_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'waitlisted', 'cancelled')),
  ticket_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  recipient_name text NOT NULL,
  status text NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'revoked')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  event_title text,
  project_title text,
  hash text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  href text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.format_notification_with_date(p_message text, p_ts timestamptz DEFAULT now())
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(NULLIF(trim(p_message), ''), 'Update')
    || ' · ' || to_char(COALESCE(p_ts, now()) AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM');
$$;

-- Mirror admin buildx_notifications into portal notifications so students see admin alerts
CREATE OR REPLACE FUNCTION public.mirror_buildx_notification_to_portal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.recipient_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
    VALUES (
      NEW.recipient_id,
      COALESCE(NEW.notification_type, 'system'),
      NEW.title,
      NEW.message,
      CASE
        WHEN NEW.related_table = 'projects' AND NEW.related_record_id IS NOT NULL THEN '/projects/' || NEW.related_record_id::text
        WHEN NEW.related_table IN ('support_tickets', 'buildx_support_tickets') THEN '/help'
        WHEN NEW.related_table IN ('certificates', 'buildx_certificates') THEN '/certificates'
        WHEN NEW.related_table IN ('events', 'buildx_events') THEN '/events'
        ELSE '/notifications'
      END,
      COALESCE(NEW.created_at, now())
    );
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.buildx_notifications') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_mirror_buildx_notification ON public.buildx_notifications;
    CREATE TRIGGER trg_mirror_buildx_notification
      AFTER INSERT ON public.buildx_notifications
      FOR EACH ROW
      EXECUTE FUNCTION public.mirror_buildx_notification_to_portal();
  END IF;
END $$;

-- Help & Support Tickets, Messages, Attachments & 48-hour Cooldown RPC
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number text NOT NULL UNIQUE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  support_channel text NOT NULL DEFAULT 'help_support' CHECK (support_channel IN ('help_support', 'guidance')),
  ticket_type text NOT NULL DEFAULT 'student_support' CHECK (ticket_type IN ('student_support', 'team_request')),
  category text NOT NULL DEFAULT 'other',
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  department_code text NOT NULL,
  contact_number text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  subject text NOT NULL CHECK (char_length(trim(subject)) BETWEEN 5 AND 150),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 10 AND 3000),
  status text NOT NULL DEFAULT 'unchecked'
    CHECK (status IN ('unchecked', 'unassigned', 'under_verification', 'in_progress', 'resolved', 'closed')),
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_verified boolean NOT NULL DEFAULT false,
  unread_admin_reply_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_student_cooldown
  ON public.support_tickets (student_id, support_channel, created_at DESC);

CREATE TABLE IF NOT EXISTS public.ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  author_role text NOT NULL DEFAULT 'student' CHECK (author_role IN ('student', 'support', 'admin')),
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  is_internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ticket_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_key text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.enforce_max_two_ticket_attachments()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  existing_count integer;
BEGIN
  SELECT count(*) INTO existing_count
  FROM public.ticket_attachments
  WHERE ticket_id = NEW.ticket_id;

  IF existing_count >= 2 THEN
    RAISE EXCEPTION 'A support ticket can have at most 2 screenshot attachments.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_max_two_ticket_attachments ON public.ticket_attachments;
CREATE TRIGGER trg_max_two_ticket_attachments
  BEFORE INSERT ON public.ticket_attachments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_two_ticket_attachments();

CREATE OR REPLACE FUNCTION public.create_help_support_ticket(
  p_ticket_type text,
  p_category text,
  p_priority text,
  p_department_code text,
  p_contact_number text,
  p_project_id uuid,
  p_subject text,
  p_description text,
  p_attachments jsonb DEFAULT '[]'::jsonb
)
RETURNS public.support_tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles;
  v_last_created timestamptz;
  v_next_eligible timestamptz;
  v_ticket public.support_tickets;
  v_ref text;
  v_att jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('help_support_cooldown:' || v_user_id::text));

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Student profile not found.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_ticket_type NOT IN ('student_support', 'team_request') THEN
    RAISE EXCEPTION 'Invalid ticket type.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_priority NOT IN ('low', 'normal', 'high', 'urgent') THEN
    RAISE EXCEPTION 'Invalid ticket priority.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF length(trim(COALESCE(p_subject, ''))) < 5 OR length(trim(p_subject)) > 150 THEN
    RAISE EXCEPTION 'Subject must be between 5 and 150 characters.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF length(trim(COALESCE(p_description, ''))) < 10 OR length(trim(p_description)) > 3000 THEN
    RAISE EXCEPTION 'Description must be between 10 and 3000 characters.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF jsonb_typeof(p_attachments) <> 'array' OR jsonb_array_length(p_attachments) > 2 THEN
    RAISE EXCEPTION 'At most 2 screenshot attachments are permitted.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT max(st.created_at) INTO v_last_created
  FROM public.support_tickets st
  WHERE st.student_id = v_user_id
    AND st.support_channel = 'help_support';

  IF v_last_created IS NOT NULL THEN
    v_next_eligible := v_last_created + interval '48 hours';
    IF now() < v_next_eligible THEN
      RAISE EXCEPTION 'COOLDOWN_ACTIVE: Next eligible ticket creation at %', v_next_eligible
        USING ERRCODE = 'raise_exception';
    END IF;
  END IF;

  v_ref := 'BX-SUP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 6));

  INSERT INTO public.support_tickets (
    reference_number, student_id, support_channel, ticket_type, category, priority,
    department_code, contact_number, project_id, subject, description, status
  )
  VALUES (
    v_ref, v_user_id, 'help_support', p_ticket_type, p_category, p_priority,
    p_department_code, trim(p_contact_number), p_project_id, trim(p_subject), trim(p_description), 'unchecked'
  )
  RETURNING * INTO v_ticket;

  INSERT INTO public.ticket_messages (ticket_id, author_id, author_name, author_role, body, is_internal)
  VALUES (v_ticket.id, v_user_id, COALESCE(v_profile.full_name, 'Student'), 'student', trim(p_description), false);

  FOR v_att IN SELECT * FROM jsonb_array_elements(p_attachments)
  LOOP
    INSERT INTO public.ticket_attachments (ticket_id, uploaded_by, storage_key, file_name, mime_type, size_bytes)
    VALUES (
      v_ticket.id, v_user_id, v_att->>'storage_key', v_att->>'file_name',
      v_att->>'mime_type', (v_att->>'size_bytes')::integer
    );
  END LOOP;

  -- Mirror into buildx_support_tickets so Admin Console sees it immediately
  IF to_regclass('public.buildx_support_tickets') IS NOT NULL THEN
    INSERT INTO public.buildx_support_tickets (
      id, ticket_number, subject, description, category, priority, status, submitted_by, created_at, updated_at
    )
    VALUES (
      v_ticket.id, v_ref, trim(p_subject), trim(p_description), p_category,
      CASE WHEN p_priority = 'normal' THEN 'medium' ELSE p_priority END,
      'open', v_user_id, v_ticket.created_at, v_ticket.updated_at
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.buildx_support_messages (ticket_id, sender_id, message, created_at)
    VALUES (v_ticket.id, v_user_id, trim(p_description), v_ticket.created_at);
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, href)
  VALUES (v_user_id, 'support.ticket_created', 'Support ticket ' || v_ref || ' submitted', trim(p_subject), '/help');

  RETURN v_ticket;
END;
$$;

REVOKE ALL ON FUNCTION public.create_help_support_ticket(text, text, text, text, text, uuid, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_help_support_ticket(text, text, text, text, text, uuid, text, text, jsonb) TO authenticated;

-- Sync Admin replies & status updates from buildx_support_tickets/messages -> support_tickets/ticket_messages
CREATE OR REPLACE FUNCTION public.sync_admin_ticket_update_to_portal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_portal_status text;
BEGIN
  v_portal_status := CASE NEW.status
    WHEN 'open' THEN 'unchecked'
    WHEN 'assigned' THEN 'under_verification'
    WHEN 'in_progress' THEN 'in_progress'
    WHEN 'waiting_for_student' THEN 'in_progress'
    WHEN 'resolved' THEN 'resolved'
    WHEN 'closed' THEN 'closed'
    WHEN 'reopened' THEN 'in_progress'
    ELSE 'in_progress'
  END;

  UPDATE public.support_tickets
  SET
    status = v_portal_status,
    assigned_to = COALESCE(NEW.assigned_to, assigned_to),
    updated_at = now()
  WHERE id = NEW.id;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_admin_ticket_message_to_portal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket public.support_tickets;
  v_sender_name text;
  v_is_student boolean;
BEGIN
  SELECT * INTO v_ticket FROM public.support_tickets WHERE id = NEW.ticket_id;
  IF v_ticket.id IS NULL THEN
    RETURN NEW;
  END IF;

  v_is_student := (NEW.sender_id = v_ticket.student_id);
  IF v_is_student THEN
    RETURN NEW; -- Student messages already originate in ticket_messages
  END IF;

  SELECT COALESCE(full_name, 'BuildX Admin') INTO v_sender_name
  FROM public.profiles
  WHERE id = NEW.sender_id;

  INSERT INTO public.ticket_messages (ticket_id, author_id, author_name, author_role, body, is_internal, created_at)
  VALUES (
    NEW.ticket_id,
    COALESCE(NEW.sender_id, v_ticket.student_id),
    COALESCE(v_sender_name, 'BuildX Support'),
    'admin',
    NEW.message,
    false,
    COALESCE(NEW.created_at, now())
  );

  UPDATE public.support_tickets
  SET
    unread_admin_reply_count = unread_admin_reply_count + 1,
    updated_at = now()
  WHERE id = NEW.ticket_id;

  INSERT INTO public.notifications (user_id, type, title, body, href)
  VALUES (
    v_ticket.student_id,
    'support.admin_reply',
    'New reply on ticket ' || v_ticket.reference_number,
    left(NEW.message, 160),
    '/help'
  );

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.buildx_support_tickets') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_admin_ticket_update ON public.buildx_support_tickets;
    CREATE TRIGGER trg_sync_admin_ticket_update
      AFTER UPDATE OF status, assigned_to ON public.buildx_support_tickets
      FOR EACH ROW
      EXECUTE FUNCTION public.sync_admin_ticket_update_to_portal();
  END IF;

  IF to_regclass('public.buildx_support_messages') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_admin_ticket_message ON public.buildx_support_messages;
    CREATE TRIGGER trg_sync_admin_ticket_message
      AFTER INSERT ON public.buildx_support_messages
      FOR EACH ROW
      EXECUTE FUNCTION public.sync_admin_ticket_message_to_portal();
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. Organizations, Organization Events & Registrations (Portal)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  logo text NOT NULL DEFAULT '',
  cover_image text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Club',
  short_description text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  objectives text[] NOT NULL DEFAULT '{}',
  activities text[] NOT NULL DEFAULT '{}',
  head_name text NOT NULL DEFAULT '',
  head_email text NOT NULL DEFAULT '',
  head_linkedin_url text NOT NULL DEFAULT '',
  member_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'draft')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.organization_members (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('lead', 'domain_lead', 'tech_support', 'member')),
  role_title text NOT NULL,
  email text NOT NULL,
  linkedin_url text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.organization_events (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  image text,
  event_date date NOT NULL,
  event_time text NOT NULL DEFAULT '',
  venue text NOT NULL DEFAULT 'SVCE Campus',
  status text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'ongoing', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.organization_event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL REFERENCES public.organization_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ticket_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

-- -----------------------------------------------------------------------------
-- 7. Dynamic Portal Tables: Social, Teams, Guidance, Preferences, Contact
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_upvotes (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.saved_projects (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.project_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  author_handle text NOT NULL DEFAULT '',
  body text NOT NULL,
  likes_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.comment_likes (
  comment_id uuid NOT NULL REFERENCES public.project_comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.peer_follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id)
);

CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  department_code text,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  roll_number text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('lead', 'member')),
  role_label text NOT NULL DEFAULT 'Member',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.team_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  team_name text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  project_title text,
  email text NOT NULL,
  invitee_name text,
  role_label text NOT NULL DEFAULT 'Member',
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invited_by_name text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'revoked', 'removed')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.guidance_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  topic text NOT NULL,
  category text NOT NULL DEFAULT 'architecture',
  details text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.guidance_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.guidance_requests(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  author_role text NOT NULL DEFAULT 'student',
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_reviews boolean NOT NULL DEFAULT true,
  team_invites boolean NOT NULL DEFAULT true,
  event_reminders boolean NOT NULL DEFAULT true,
  certificates boolean NOT NULL DEFAULT true,
  support_replies boolean NOT NULL DEFAULT true,
  email_digest boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL,
  email text NOT NULL,
  subject text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_team_member(p_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members tm
    WHERE tm.team_id = p_team_id AND tm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_team_lead(p_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teams t
    WHERE t.id = p_team_id AND t.created_by = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.team_members tm
    WHERE tm.team_id = p_team_id AND tm.user_id = auth.uid() AND tm.role = 'lead'
  );
$$;

-- -----------------------------------------------------------------------------
-- 8. Guilds Collaboration Board, Memberships, Invites & Admin Verification Trigger
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.guild_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_slug text NOT NULL,
  domain_name text NOT NULL,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_code text NOT NULL,
  team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  team_name text NOT NULL,
  contact_phone text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  project_title text NOT NULL,
  subject text NOT NULL,
  abstract text NOT NULL,
  problem_statement text NOT NULL DEFAULT '',
  repo_url text,
  invited_members jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'verified', 'rejected', 'closed')),
  admin_note text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.guild_memberships (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  domain_slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, domain_slug)
);

CREATE TABLE IF NOT EXISTS public.guild_email_templates (
  key text PRIMARY KEY,
  subject_template text NOT NULL,
  body_template text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.guild_email_templates (key, subject_template, body_template)
VALUES (
  'guild_collab_invite',
  '[Build-X Guild Collaboration] Interest in {{project_title}} — {{applicant_name}} ({{applicant_roll_number}})',
  E'Hello {{owner_name}},\n\nI am {{applicant_name}} (Roll Number: {{applicant_roll_number}}, Department: {{applicant_department}}) from Build-X.\n\nI reviewed your verified project "{{project_title}}" (Team: {{team_name}}) in the {{domain_name}} Guild and I am very interested in collaborating with your team.\n\nRegards,\n{{applicant_name}} ({{applicant_roll_number}})'
)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.guild_collab_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_post_id uuid NOT NULL REFERENCES public.guild_posts(id) ON DELETE CASCADE,
  applicant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  applicant_name text NOT NULL,
  applicant_roll_number text NOT NULL DEFAULT '',
  applicant_email text NOT NULL,
  email_subject text NOT NULL,
  email_body text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (guild_post_id, applicant_id)
);

CREATE OR REPLACE FUNCTION public.handle_guild_post_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_guild_href text := '/guilds/' || NEW.domain_slug;
  v_body text;
  v_team_id uuid;
  v_team_slug text;
  v_author_name text;
  v_author_roll text;
  v_author_dept text;
  v_member jsonb;
  v_member_id uuid;
  v_member_email text;
  v_member_name text;
BEGIN
  IF NEW.status = 'verified' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'verified') THEN
    NEW.verified_at := COALESCE(NEW.verified_at, v_now);

    SELECT t.id INTO v_team_id
    FROM public.teams t
    WHERE t.created_by = NEW.author_id
      AND lower(trim(t.name)) = lower(trim(NEW.team_name))
    LIMIT 1;

    SELECT
      COALESCE(NULLIF(trim(concat_ws(' ', p.first_name, p.last_name)), ''), p.full_name),
      COALESCE(p.roll_number, ''),
      p.department_code
    INTO v_author_name, v_author_roll, v_author_dept
    FROM public.profiles p
    WHERE p.id = NEW.author_id;

    IF v_team_id IS NULL THEN
      v_team_id := gen_random_uuid();
      v_team_slug := regexp_replace(lower(trim(NEW.team_name)), '[^a-z0-9]+', '-', 'g');
      v_team_slug := trim(BOTH '-' FROM left(v_team_slug, 60));
      IF v_team_slug = '' THEN v_team_slug := 'team'; END IF;
      v_team_slug := v_team_slug || '-' || left(replace(v_team_id::text, '-', ''), 6);

      INSERT INTO public.teams (id, name, slug, description, department_code, created_by, created_at)
      VALUES (
        v_team_id, NEW.team_name, v_team_slug,
        NEW.domain_name || ' Guild · ' || NEW.project_title,
        COALESCE(NEW.department_code, v_author_dept), NEW.author_id, v_now
      );
    END IF;

    INSERT INTO public.team_members (team_id, user_id, name, roll_number, role, role_label)
    VALUES (v_team_id, NEW.author_id, COALESCE(v_author_name, 'Team Lead'), COALESCE(v_author_roll, ''), 'lead', 'Team Lead')
    ON CONFLICT (team_id, user_id) DO NOTHING;

    NEW.team_id := v_team_id;

    IF NEW.invited_members IS NOT NULL AND jsonb_typeof(NEW.invited_members) = 'array' THEN
      FOR v_member IN SELECT value FROM jsonb_array_elements(NEW.invited_members)
      LOOP
        v_member_email := lower(trim(COALESCE(v_member->>'email', '')));
        v_member_name := NULLIF(trim(COALESCE(v_member->>'name', '')), '');
        BEGIN
          v_member_id := NULLIF(trim(COALESCE(v_member->>'id', '')), '')::uuid;
        EXCEPTION WHEN invalid_text_representation THEN
          v_member_id := NULL;
        END;

        IF v_member_email <> '' AND (v_member_id IS NULL OR v_member_id <> NEW.author_id) THEN
          IF NOT EXISTS (
            SELECT 1 FROM public.team_invites ti
            WHERE ti.team_id = v_team_id AND lower(ti.email) = v_member_email
          ) THEN
            INSERT INTO public.team_invites (
              team_id, team_name, project_id, project_title, email,
              invitee_name, role_label, invited_by, invited_by_name
            )
            VALUES (
              v_team_id, NEW.team_name, NEW.project_id, NEW.project_title, v_member_email,
              v_member_name, 'Collaborator', NEW.author_id, COALESCE(v_author_name, 'Team Lead')
            );
          END IF;

          IF v_member_id IS NOT NULL THEN
            INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
            VALUES (
              v_member_id, 'team.invite_sent',
              COALESCE(v_author_name, 'Team Lead') || ' invited you to collaborate on ' || NEW.team_name,
              public.format_notification_with_date(NEW.domain_name || ' · Project: ' || NEW.project_title, v_now),
              '/teams', v_now
            );
          END IF;
        END IF;
      END LOOP;
    END IF;

    IF TG_OP = 'UPDATE' THEN
      v_body := public.format_notification_with_date(
        'Your team "' || NEW.team_name || '" for "' || NEW.project_title || '" has been verified and added to Your Active Teams.',
        v_now
      );
      INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
      VALUES (NEW.author_id, 'guild.post_verified', 'Team verified: "' || NEW.team_name || '"', v_body, '/teams', v_now);
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
    v_body := public.format_notification_with_date(
      COALESCE(NULLIF(trim(NEW.admin_note), ''), 'Review feedback was added by the Build-X admin team.'),
      v_now
    );
    INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
    VALUES (NEW.author_id, 'guild.post_rejected', 'Guild submission needs updates: "' || NEW.project_title || '"', v_body, v_guild_href, v_now);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guild_posts_verification ON public.guild_posts;
CREATE TRIGGER trg_guild_posts_verification
  BEFORE INSERT OR UPDATE ON public.guild_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_guild_post_verification();

-- -----------------------------------------------------------------------------
-- 9. Private Storage Bucket for Support Screenshots
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('support-attachments', 'support-attachments', false, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 10. RLS & Grants for Portal Tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_upvotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.peer_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guidance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guidance_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_collab_invites ENABLE ROW LEVEL SECURITY;

-- Core policies
DROP POLICY IF EXISTS "events_select_authenticated" ON public.events;
CREATE POLICY "events_select_authenticated" ON public.events FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "event_regs_manage_own" ON public.event_registrations;
CREATE POLICY "event_regs_manage_own" ON public.event_registrations FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (user_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "certificates_select_own" ON public.certificates;
CREATE POLICY "certificates_select_own" ON public.certificates FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "notifications_manage_own" ON public.notifications;
CREATE POLICY "notifications_manage_own" ON public.notifications FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (user_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "students_select_own_support_tickets" ON public.support_tickets;
CREATE POLICY "students_select_own_support_tickets" ON public.support_tickets FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "staff_update_support_tickets" ON public.support_tickets;
CREATE POLICY "staff_update_support_tickets" ON public.support_tickets FOR UPDATE TO authenticated
  USING (student_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (student_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "students_select_visible_ticket_messages" ON public.ticket_messages;
CREATE POLICY "students_select_visible_ticket_messages" ON public.ticket_messages FOR SELECT TO authenticated
  USING (
    (is_internal = false AND EXISTS (SELECT 1 FROM public.support_tickets st WHERE st.id = ticket_messages.ticket_id AND st.student_id = auth.uid()))
    OR public.is_support_staff()
  );

DROP POLICY IF EXISTS "students_insert_reply_own_open_tickets" ON public.ticket_messages;
CREATE POLICY "students_insert_reply_own_open_tickets" ON public.ticket_messages FOR INSERT TO authenticated
  WITH CHECK (
    public.is_support_staff()
    OR (
      author_id = auth.uid() AND author_role = 'student' AND is_internal = false
      AND EXISTS (SELECT 1 FROM public.support_tickets st WHERE st.id = ticket_messages.ticket_id AND st.student_id = auth.uid() AND st.status <> 'closed')
    )
  );

DROP POLICY IF EXISTS "students_select_own_ticket_attachments" ON public.ticket_attachments;
CREATE POLICY "students_select_own_ticket_attachments" ON public.ticket_attachments FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.support_tickets st WHERE st.id = ticket_attachments.ticket_id AND st.student_id = auth.uid())
    OR public.is_support_staff()
  );

DROP POLICY IF EXISTS "organizations_public_read_approved" ON public.organizations;
CREATE POLICY "organizations_public_read_approved" ON public.organizations FOR SELECT TO anon, authenticated
  USING (status = 'approved' OR public.is_support_staff());

DROP POLICY IF EXISTS "organization_members_public_read" ON public.organization_members;
CREATE POLICY "organization_members_public_read" ON public.organization_members FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "organization_events_public_read" ON public.organization_events;
CREATE POLICY "organization_events_public_read" ON public.organization_events FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "org_event_regs_manage_own" ON public.organization_event_registrations;
CREATE POLICY "org_event_regs_manage_own" ON public.organization_event_registrations FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (user_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "guild_posts_select_verified_or_own" ON public.guild_posts;
CREATE POLICY "guild_posts_select_verified_or_own" ON public.guild_posts FOR SELECT TO authenticated
  USING (status = 'verified' OR author_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "guild_posts_insert_own" ON public.guild_posts;
CREATE POLICY "guild_posts_insert_own" ON public.guild_posts FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid());

DROP POLICY IF EXISTS "guild_posts_update_own_or_staff" ON public.guild_posts;
CREATE POLICY "guild_posts_update_own_or_staff" ON public.guild_posts FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (author_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "guild_memberships_manage_own" ON public.guild_memberships;
CREATE POLICY "guild_memberships_manage_own" ON public.guild_memberships FOR ALL TO authenticated
  USING (true)
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "guild_email_templates_read_auth" ON public.guild_email_templates;
CREATE POLICY "guild_email_templates_read_auth" ON public.guild_email_templates FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "guild_email_templates_manage_staff" ON public.guild_email_templates;
CREATE POLICY "guild_email_templates_manage_staff" ON public.guild_email_templates FOR ALL TO authenticated
  USING (public.is_support_staff())
  WITH CHECK (public.is_support_staff());

DROP POLICY IF EXISTS "guild_collab_invites_all" ON public.guild_collab_invites;
CREATE POLICY "guild_collab_invites_all" ON public.guild_collab_invites FOR ALL TO authenticated
  USING (
    applicant_id = auth.uid() OR public.is_support_staff()
    OR EXISTS (SELECT 1 FROM public.guild_posts gp WHERE gp.id = guild_collab_invites.guild_post_id AND gp.author_id = auth.uid())
  )
  WITH CHECK (applicant_id = auth.uid() OR public.is_support_staff());

-- Grant full service_role access across public schema
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
