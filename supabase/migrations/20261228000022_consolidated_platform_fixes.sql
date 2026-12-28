-- =============================================================================
-- BuildX Consolidated Platform Fixes (Admin Console + Student Portal)
-- =============================================================================
-- Non-destructive, idempotent production migration fixing:
--   1. Profile email/username backfill & PL/pgSQL trigger bugs (TG_OP='INSERT' OLD
--      reference in sync_profiles_columns, integer/text COALESCE in sync_profile_to_admin_registry)
--   2. Project upload constraints (projects.images -> jsonb, submitted_at nullable for drafts,
--      status check including 'unverified'/'in_review'/'verified', submission_type 'solo',
--      project_members 'lead'/'leader')
--   3. Organization, Member & Event CHECK/FK constraints (categories, recruiting, removed/inactive,
--      College/Branch/Association event types, campus visibility, organizer_id -> buildx_organizations)
--   4. Support Ticket & Guidance Request constraints + bidirectional Admin <-> Portal sync
--   5. Scoped Admin & Student RLS policies across all shared operational tables
--   6. Supabase Realtime publication across shared Admin & Portal tables
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Profiles Trigger Fixes FIRST, Then Backfill
-- -----------------------------------------------------------------------------

-- Fix sync_profiles_columns() so TG_OP = 'INSERT' never references unassigned OLD
CREATE OR REPLACE FUNCTION public.sync_profiles_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dept_id uuid;
  v_dept_code text;
  v_auth_email text;
  v_first text;
  v_rest text;
BEGIN
  -- Normalize blank username to NULL to avoid unique index collision on ''
  IF NEW.username IS NOT NULL AND trim(NEW.username) = '' THEN
    NEW.username := NULL;
  END IF;

  -- Populate email from auth.users if missing
  IF NEW.email IS NULL OR trim(NEW.email) = '' THEN
    SELECT lower(trim(au.email)) INTO v_auth_email
    FROM auth.users au
    WHERE au.id = NEW.id;
    IF v_auth_email IS NOT NULL AND v_auth_email <> '' THEN
      NEW.email := v_auth_email;
    END IF;
  ELSE
    NEW.email := lower(trim(NEW.email));
  END IF;

  -- Keep phone <-> phone_number synced safely across INSERT and UPDATE
  IF TG_OP = 'UPDATE' THEN
    IF NEW.phone IS DISTINCT FROM OLD.phone THEN
      NEW.phone_number := NEW.phone;
    ELSIF NEW.phone_number IS DISTINCT FROM OLD.phone_number THEN
      NEW.phone := NEW.phone_number;
    ELSE
      NEW.phone := COALESCE(NEW.phone, NEW.phone_number);
      NEW.phone_number := COALESCE(NEW.phone_number, NEW.phone);
    END IF;
  ELSE
    NEW.phone := COALESCE(NEW.phone, NEW.phone_number);
    NEW.phone_number := COALESCE(NEW.phone_number, NEW.phone);
  END IF;

  -- Keep avatar_url <-> avatar_path synced safely across INSERT and UPDATE
  IF TG_OP = 'UPDATE' THEN
    IF NEW.avatar_url IS DISTINCT FROM OLD.avatar_url THEN
      NEW.avatar_path := NEW.avatar_url;
    ELSIF NEW.avatar_path IS DISTINCT FROM OLD.avatar_path THEN
      NEW.avatar_url := NEW.avatar_path;
    ELSE
      NEW.avatar_url := COALESCE(NEW.avatar_url, NEW.avatar_path);
      NEW.avatar_path := COALESCE(NEW.avatar_path, NEW.avatar_url);
    END IF;
  ELSE
    NEW.avatar_url := COALESCE(NEW.avatar_url, NEW.avatar_path);
    NEW.avatar_path := COALESCE(NEW.avatar_path, NEW.avatar_url);
  END IF;

  -- Bidirectional full_name <-> first_name / last_name sync
  IF TG_OP = 'UPDATE'
     AND NEW.full_name IS DISTINCT FROM OLD.full_name
     AND NEW.first_name IS NOT DISTINCT FROM OLD.first_name
     AND NEW.last_name IS NOT DISTINCT FROM OLD.last_name
     AND NULLIF(trim(COALESCE(NEW.full_name, '')), '') IS NOT NULL THEN
    v_first := split_part(trim(NEW.full_name), ' ', 1);
    v_rest := NULLIF(trim(substr(trim(NEW.full_name), length(v_first) + 1)), '');
    NEW.first_name := v_first;
    NEW.last_name := COALESCE(v_rest, NEW.last_name);
  ELSIF (NEW.first_name IS NOT NULL OR NEW.last_name IS NOT NULL)
     AND (NEW.full_name IS NULL OR trim(NEW.full_name) = '') THEN
    NEW.full_name := trim(concat_ws(' ', NEW.first_name, NEW.last_name));
  END IF;

  -- Bidirectional department_code <-> department_id sync
  IF TG_OP = 'UPDATE' AND NEW.department_code IS DISTINCT FROM OLD.department_code AND NEW.department_code IS NOT NULL THEN
    SELECT d.id INTO v_dept_id
    FROM public.departments d
    WHERE upper(COALESCE(d.code, d.department_code)) = upper(trim(NEW.department_code))
    LIMIT 1;
    IF v_dept_id IS NOT NULL THEN
      NEW.department_id := v_dept_id;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NEW.department_id IS DISTINCT FROM OLD.department_id AND NEW.department_id IS NOT NULL THEN
    SELECT COALESCE(d.code, d.department_code) INTO v_dept_code
    FROM public.departments d
    WHERE d.id = NEW.department_id
    LIMIT 1;
    IF v_dept_code IS NOT NULL THEN
      NEW.department_code := v_dept_code;
    END IF;
  ELSIF NEW.department_code IS NOT NULL AND NEW.department_id IS NULL THEN
    SELECT d.id INTO v_dept_id
    FROM public.departments d
    WHERE upper(COALESCE(d.code, d.department_code)) = upper(trim(NEW.department_code))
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

-- Fix sync_profile_to_admin_registry() integer/text COALESCE bug
CREATE OR REPLACE FUNCTION public.sync_profile_to_admin_registry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg_id uuid;
  v_email text;
  v_roll text;
BEGIN
  v_email := lower(trim(COALESCE(NEW.email, '')));
  v_roll := upper(trim(COALESCE(NEW.roll_number, '')));

  IF NEW.student_registry_id IS NULL AND (v_roll <> '' OR v_email <> '') THEN
    SELECT sr.id INTO v_reg_id
    FROM public.student_registry sr
    WHERE (v_email <> '' AND lower(sr.college_email) = v_email)
       OR (v_roll <> '' AND upper(sr.roll_number) = v_roll)
    LIMIT 1;

    IF v_reg_id IS NULL AND v_email <> '' AND v_roll <> '' AND COALESCE(NEW.role, 'student') = 'student' THEN
      BEGIN
        INSERT INTO public.student_registry (roll_number, college_email, department_id, academic_year, is_active)
        VALUES (
          v_roll,
          v_email,
          NEW.department_id,
          'Year ' || COALESCE(NEW.study_year, 1)::text,
          true
        )
        ON CONFLICT DO NOTHING
        RETURNING id INTO v_reg_id;
      EXCEPTION WHEN OTHERS THEN
        v_reg_id := NULL;
      END;
    END IF;

    IF v_reg_id IS NOT NULL THEN
      UPDATE public.profiles
      SET student_registry_id = v_reg_id
      WHERE id = NEW.id AND student_registry_id IS NULL;
    END IF;
  ELSIF NEW.student_registry_id IS NOT NULL THEN
    UPDATE public.student_registry
    SET
      department_id = COALESCE(NEW.department_id, department_id),
      academic_year = CASE
        WHEN NEW.study_year IS NOT NULL THEN 'Year ' || NEW.study_year::text
        ELSE academic_year
      END,
      roll_number = CASE
        WHEN v_roll <> '' AND NOT EXISTS (
          SELECT 1 FROM public.student_registry sr2
          WHERE upper(sr2.roll_number) = v_roll AND sr2.id <> NEW.student_registry_id
        ) THEN v_roll
        ELSE roll_number
      END
    WHERE id = NEW.student_registry_id;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = NEW.id) THEN
    BEGIN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (
        NEW.id,
        CASE
          WHEN COALESCE(NULLIF(NEW.role, ''), 'student') IN (
            'student', 'support_staff', 'domain_lead', 'club_lead', 'organization_lead',
            'hod', 'principal', 'admin', 'buildx_admin', 'super_admin'
          ) THEN COALESCE(NULLIF(NEW.role, ''), 'student')
          ELSE 'student'
        END
      )
      ON CONFLICT DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN NEW;
END;
$$;

UPDATE public.profiles
SET username = NULL
WHERE username IS NOT NULL AND trim(username) = '';

-- Backfill profiles.email from auth.users and student_registry
UPDATE public.profiles p
SET email = lower(trim(au.email))
FROM auth.users au
WHERE p.id = au.id
  AND au.email IS NOT NULL
  AND trim(au.email) <> ''
  AND (p.email IS NULL OR trim(p.email) = '');

UPDATE public.profiles p
SET email = lower(trim(sr.college_email))
FROM public.student_registry sr
WHERE p.student_registry_id = sr.id
  AND sr.college_email IS NOT NULL
  AND trim(sr.college_email) <> ''
  AND (p.email IS NULL OR trim(p.email) = '');

-- Backfill missing student_registry_id link on profiles where email or roll_number matches
UPDATE public.profiles p
SET student_registry_id = sr.id
FROM public.student_registry sr
WHERE p.student_registry_id IS NULL
  AND (
    (p.email IS NOT NULL AND lower(trim(p.email)) = lower(trim(sr.college_email)))
    OR (p.roll_number IS NOT NULL AND trim(p.roll_number) <> '' AND upper(trim(p.roll_number)) = upper(trim(sr.roll_number)))
  );

-- Backfill missing roll_number / department_id / department_code on profiles from linked student_registry
UPDATE public.profiles p
SET
  roll_number = COALESCE(NULLIF(trim(p.roll_number), ''), sr.roll_number),
  department_id = COALESCE(p.department_id, sr.department_id)
FROM public.student_registry sr
WHERE p.student_registry_id = sr.id
  AND (
    p.roll_number IS NULL OR trim(p.roll_number) = ''
    OR p.department_id IS NULL
  );

UPDATE public.profiles p
SET department_code = COALESCE(d.code, d.department_code)
FROM public.departments d
WHERE p.department_id = d.id
  AND (p.department_code IS NULL OR trim(p.department_code) = '');

-- Ensure every profile has a non-empty full_name and safe default username if missing
UPDATE public.profiles p
SET full_name = COALESCE(
  NULLIF(trim(concat_ws(' ', p.first_name, p.last_name)), ''),
  NULLIF(split_part(COALESCE(p.email, ''), '@', 1), ''),
  NULLIF(trim(p.roll_number), ''),
  'BuildX Student'
)
WHERE p.full_name IS NULL OR trim(p.full_name) = '';

UPDATE public.profiles p
SET
  first_name = COALESCE(NULLIF(trim(p.first_name), ''), split_part(trim(p.full_name), ' ', 1)),
  last_name = COALESCE(
    NULLIF(trim(p.last_name), ''),
    NULLIF(trim(substr(trim(p.full_name), length(split_part(trim(p.full_name), ' ', 1)) + 1)), '')
  )
WHERE p.first_name IS NULL OR trim(p.first_name) = '';

UPDATE public.profiles p
SET username = lower(
  regexp_replace(
    COALESCE(
      NULLIF(split_part(COALESCE(p.email, ''), '@', 1), ''),
      NULLIF(trim(p.roll_number), ''),
      'user'
    ),
    '[^a-zA-Z0-9._-]+',
    '',
    'g'
  )
) || '-' || substr(replace(p.id::text, '-', ''), 1, 4)
WHERE p.username IS NULL;

-- Keep profiles.email synced whenever auth.users email is updated
CREATE OR REPLACE FUNCTION public.sync_auth_user_email_to_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS NOT NULL AND trim(NEW.email) <> '' THEN
    UPDATE public.profiles
    SET email = lower(trim(NEW.email))
    WHERE id = NEW.id
      AND (email IS NULL OR trim(email) = '' OR lower(trim(email)) <> lower(trim(NEW.email)));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_auth_user_email_to_profile ON auth.users;
CREATE TRIGGER trg_sync_auth_user_email_to_profile
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_auth_user_email_to_profile();

-- -----------------------------------------------------------------------------
-- 2. Projects & Project Members Schema, Constraints & Trigger Fixes
-- -----------------------------------------------------------------------------
ALTER TABLE public.projects
  ALTER COLUMN submitted_at DROP NOT NULL;

-- Safely migrate projects.images from text[] to jsonb ([{ url, alt }]) if still ARRAY
CREATE OR REPLACE FUNCTION public.convert_text_array_to_project_images_jsonb(
  p_images text[],
  p_title text
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_elem text;
  v_result jsonb := '[]'::jsonb;
BEGIN
  IF p_images IS NULL OR cardinality(p_images) = 0 THEN
    RETURN '[]'::jsonb;
  END IF;

  FOREACH v_elem IN ARRAY p_images
  LOOP
    IF v_elem IS NOT NULL AND trim(v_elem) <> '' THEN
      IF trim(v_elem) LIKE '{%}' THEN
        BEGIN
          v_result := v_result || jsonb_build_array(v_elem::jsonb);
        EXCEPTION WHEN OTHERS THEN
          v_result := v_result || jsonb_build_array(
            jsonb_build_object('url', v_elem, 'alt', COALESCE(p_title, 'Project image'))
          );
        END;
      ELSE
        v_result := v_result || jsonb_build_array(
          jsonb_build_object('url', v_elem, 'alt', COALESCE(p_title, 'Project image'))
        );
      END IF;
    END IF;
  END LOOP;

  RETURN v_result;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'projects'
      AND column_name = 'images'
      AND data_type = 'ARRAY'
  ) THEN
    ALTER TABLE public.projects
      ALTER COLUMN images DROP DEFAULT;

    ALTER TABLE public.projects
      ALTER COLUMN images TYPE jsonb
      USING public.convert_text_array_to_project_images_jsonb(images, title);

    ALTER TABLE public.projects
      ALTER COLUMN images SET DEFAULT '[]'::jsonb;
  END IF;
END $$;

ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_status_check;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_status_check
  CHECK (
    status = ANY (
      ARRAY[
        'draft'::text,
        'unverified'::text,
        'submitted'::text,
        'pending'::text,
        'under_review'::text,
        'in_review'::text,
        'in_progress'::text,
        'changes_requested'::text,
        'revision_required'::text,
        'approved'::text,
        'verified'::text,
        'published'::text,
        'featured'::text,
        'rejected'::text
      ]
    )
  );

ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_submission_type_check;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_submission_type_check
  CHECK (
    submission_type = ANY (
      ARRAY[
        'solo'::text,
        'individual'::text,
        'team'::text,
        'software'::text,
        'hardware'::text,
        'research'::text,
        'design'::text,
        'other'::text
      ]
    )
  );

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
  NEW.owner_id := COALESCE(NEW.owner_id, NEW.submitted_by);
  NEW.submitted_by := COALESCE(NEW.submitted_by, NEW.owner_id);

  IF TG_OP = 'UPDATE' AND NEW.repo_url IS DISTINCT FROM OLD.repo_url THEN
    NEW.github_url := NEW.repo_url;
  ELSIF TG_OP = 'UPDATE' AND NEW.github_url IS DISTINCT FROM OLD.github_url THEN
    NEW.repo_url := NEW.github_url;
  ELSE
    NEW.repo_url := COALESCE(NEW.repo_url, NEW.github_url);
    NEW.github_url := COALESCE(NEW.github_url, NEW.repo_url);
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.cover_url IS DISTINCT FROM OLD.cover_url THEN
    NEW.cover_image_path := NEW.cover_url;
  ELSIF TG_OP = 'UPDATE' AND NEW.cover_image_path IS DISTINCT FROM OLD.cover_image_path THEN
    NEW.cover_url := NEW.cover_image_path;
  ELSE
    NEW.cover_url := COALESCE(NEW.cover_url, NEW.cover_image_path);
    NEW.cover_image_path := COALESCE(NEW.cover_image_path, NEW.cover_url);
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.techs IS DISTINCT FROM OLD.techs THEN
    NEW.technologies := COALESCE(NEW.techs, '{}'::text[]);
  ELSIF TG_OP = 'UPDATE' AND NEW.technologies IS DISTINCT FROM OLD.technologies THEN
    NEW.techs := COALESCE(NEW.technologies, '{}'::text[]);
  ELSE
    NEW.techs := COALESCE(NULLIF(NEW.techs, '{}'::text[]), NEW.technologies, '{}'::text[]);
    NEW.technologies := COALESCE(NULLIF(NEW.technologies, '{}'::text[]), NEW.techs, '{}'::text[]);
  END IF;

  IF NULLIF(trim(COALESCE(NEW.description, '')), '') IS NULL THEN
    NEW.description := COALESCE(
      NULLIF(trim(NEW.tagline), ''),
      NULLIF(trim(NEW.problem), ''),
      NULLIF(trim(NEW.solution), ''),
      NEW.title
    );
  END IF;
  IF NULLIF(trim(COALESCE(NEW.tagline, '')), '') IS NULL THEN
    NEW.tagline := left(COALESCE(NEW.description, NEW.title), 180);
  END IF;

  NEW.kind := COALESCE(NULLIF(NEW.kind, ''), NULLIF(NEW.submission_type, ''), 'software');
  IF NEW.submission_type IS NULL OR trim(NEW.submission_type) = '' THEN
    NEW.submission_type := CASE
      WHEN NEW.kind = 'solo' THEN 'individual'
      WHEN NEW.kind IN ('individual', 'team', 'software', 'hardware', 'research', 'design', 'other') THEN NEW.kind
      ELSE 'software'
    END;
  END IF;

  IF NULLIF(trim(COALESCE(NEW.slug, '')), '') IS NULL THEN
    NEW.slug := regexp_replace(lower(trim(COALESCE(NEW.title, 'project'))), '[^a-z0-9]+', '-', 'g')
      || '-' || left(replace(COALESCE(NEW.id, gen_random_uuid())::text, '-', ''), 6);
  END IF;

  IF NEW.department_code IS NOT NULL AND (NEW.department_id IS NULL OR (TG_OP = 'UPDATE' AND NEW.department_code IS DISTINCT FROM OLD.department_code)) THEN
    SELECT d.id INTO v_dept_id
    FROM public.departments d
    WHERE upper(COALESCE(d.code, d.department_code)) = upper(trim(NEW.department_code))
    LIMIT 1;
    NEW.department_id := COALESCE(v_dept_id, NEW.department_id);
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

ALTER TABLE public.project_members
  DROP CONSTRAINT IF EXISTS project_members_member_role_check;

ALTER TABLE public.project_members
  ADD CONSTRAINT project_members_member_role_check
  CHECK (member_role = ANY (ARRAY['lead'::text, 'leader'::text, 'member'::text, 'contributor'::text]));

ALTER TABLE public.project_members
  DROP CONSTRAINT IF EXISTS project_members_student_id_fkey;

ALTER TABLE public.project_members
  ADD CONSTRAINT project_members_student_id_fkey
  FOREIGN KEY (student_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION public.sync_project_members_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.user_id := COALESCE(NEW.user_id, NEW.student_id);
  NEW.student_id := COALESCE(NEW.student_id, NEW.user_id);
  NEW.role := COALESCE(NULLIF(NEW.role, ''), CASE WHEN NEW.member_role = 'leader' THEN 'lead' ELSE NULLIF(NEW.member_role, '') END, 'member');
  NEW.member_role := CASE
    WHEN COALESCE(NULLIF(NEW.member_role, ''), NEW.role) IN ('lead', 'leader') THEN 'leader'
    ELSE 'member'
  END;
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Organizations & Members Constraints Fixes
-- -----------------------------------------------------------------------------
ALTER TABLE public.buildx_organizations
  DROP CONSTRAINT IF EXISTS buildx_organizations_organization_type_check;

ALTER TABLE public.buildx_organizations
  ADD CONSTRAINT buildx_organizations_organization_type_check
  CHECK (char_length(trim(organization_type)) >= 2);

ALTER TABLE public.buildx_organizations
  DROP CONSTRAINT IF EXISTS buildx_organizations_status_check;

ALTER TABLE public.buildx_organizations
  ADD CONSTRAINT buildx_organizations_status_check
  CHECK (
    status = ANY (
      ARRAY[
        'active'::text,
        'recruiting'::text,
        'inactive'::text,
        'archived'::text,
        'approved'::text
      ]
    )
  );

ALTER TABLE public.buildx_organization_members
  DROP CONSTRAINT IF EXISTS buildx_organization_members_membership_status_check;

ALTER TABLE public.buildx_organization_members
  ADD CONSTRAINT buildx_organization_members_membership_status_check
  CHECK (
    membership_status = ANY (
      ARRAY[
        'pending'::text,
        'active'::text,
        'inactive'::text,
        'removed'::text,
        'rejected'::text,
        'left'::text
      ]
    )
  );

-- -----------------------------------------------------------------------------
-- 4. Events & Registrations Constraints + Organizer FK Fixes
-- -----------------------------------------------------------------------------
ALTER TABLE public.buildx_events
  DROP CONSTRAINT IF EXISTS buildx_events_organizer_id_fkey;

UPDATE public.buildx_events e
SET organizer_id = NULL
WHERE organizer_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.buildx_organizations o WHERE o.id = e.organizer_id
  );

ALTER TABLE public.buildx_events
  ADD CONSTRAINT buildx_events_organizer_id_fkey
  FOREIGN KEY (organizer_id) REFERENCES public.buildx_organizations(id) ON DELETE SET NULL;

ALTER TABLE public.buildx_events
  DROP CONSTRAINT IF EXISTS buildx_events_event_type_check;

ALTER TABLE public.buildx_events
  ADD CONSTRAINT buildx_events_event_type_check
  CHECK (
    event_type IS NULL OR char_length(trim(event_type)) >= 2
  );

ALTER TABLE public.buildx_events
  DROP CONSTRAINT IF EXISTS buildx_events_status_check;

ALTER TABLE public.buildx_events
  ADD CONSTRAINT buildx_events_status_check
  CHECK (
    status = ANY (
      ARRAY[
        'draft'::text,
        'published'::text,
        'ongoing'::text,
        'completed'::text,
        'cancelled'::text,
        'archived'::text
      ]
    )
  );

ALTER TABLE public.buildx_events
  DROP CONSTRAINT IF EXISTS buildx_events_visibility_check;

ALTER TABLE public.buildx_events
  ADD CONSTRAINT buildx_events_visibility_check
  CHECK (
    visibility = ANY (
      ARRAY[
        'public'::text,
        'campus'::text,
        'college_only'::text,
        'department'::text,
        'private'::text
      ]
    )
  );

ALTER TABLE public.buildx_event_registrations
  DROP CONSTRAINT IF EXISTS buildx_event_registrations_registration_status_check;

ALTER TABLE public.buildx_event_registrations
  ADD CONSTRAINT buildx_event_registrations_registration_status_check
  CHECK (
    registration_status = ANY (
      ARRAY[
        'registered'::text,
        'confirmed'::text,
        'pending'::text,
        'rejected'::text,
        'cancelled'::text,
        'waitlisted'::text
      ]
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Support Tickets, Reopening, & Guidance Requests Bidirectional Sync
-- -----------------------------------------------------------------------------
ALTER TABLE public.buildx_support_tickets
  DROP CONSTRAINT IF EXISTS buildx_support_tickets_status_check;

ALTER TABLE public.buildx_support_tickets
  ADD CONSTRAINT buildx_support_tickets_status_check
  CHECK (
    status = ANY (
      ARRAY[
        'open'::text,
        'assigned'::text,
        'in_progress'::text,
        'waiting_for_user'::text,
        'waiting_for_student'::text,
        'resolved'::text,
        'closed'::text,
        'reopened'::text
      ]
    )
  );

ALTER TABLE public.buildx_support_tickets
  DROP CONSTRAINT IF EXISTS buildx_support_tickets_priority_check;

ALTER TABLE public.buildx_support_tickets
  ADD CONSTRAINT buildx_support_tickets_priority_check
  CHECK (
    priority = ANY (
      ARRAY['low'::text, 'normal'::text, 'medium'::text, 'high'::text, 'urgent'::text]
    )
  );

ALTER TABLE public.support_tickets
  DROP CONSTRAINT IF EXISTS support_tickets_status_check;

ALTER TABLE public.support_tickets
  ADD CONSTRAINT support_tickets_status_check
  CHECK (
    status = ANY (
      ARRAY[
        'unchecked'::text,
        'unassigned'::text,
        'under_verification'::text,
        'in_progress'::text,
        'resolved'::text,
        'closed'::text,
        'reopened'::text
      ]
    )
  );

-- Align guidance_requests & guidance_messages columns with Student Portal + Admin Ticket Sync
CREATE SEQUENCE IF NOT EXISTS public.guidance_requests_number_seq START WITH 1001;

ALTER TABLE public.guidance_requests
  ADD COLUMN IF NOT EXISTS number integer DEFAULT nextval('public.guidance_requests_number_seq'),
  ADD COLUMN IF NOT EXISTS subject text,
  ADD COLUMN IF NOT EXISTS department_code text DEFAULT 'CSE',
  ADD COLUMN IF NOT EXISTS project_title text,
  ADD COLUMN IF NOT EXISTS abstract text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS repo_url text;

ALTER TABLE public.guidance_requests
  ALTER COLUMN topic DROP NOT NULL,
  ALTER COLUMN details DROP NOT NULL;

UPDATE public.guidance_requests
SET
  subject = COALESCE(NULLIF(trim(subject), ''), NULLIF(trim(topic), ''), 'Guidance Request'),
  topic = COALESCE(NULLIF(trim(topic), ''), NULLIF(trim(subject), ''), 'Guidance Request'),
  abstract = COALESCE(NULLIF(trim(abstract), ''), NULLIF(trim(details), ''), ''),
  details = COALESCE(NULLIF(trim(details), ''), NULLIF(trim(abstract), ''), '')
WHERE subject IS NULL OR topic IS NULL OR abstract IS NULL OR details IS NULL;

CREATE OR REPLACE FUNCTION public.sync_guidance_requests_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.number IS NULL THEN
    NEW.number := nextval('public.guidance_requests_number_seq');
  END IF;
  NEW.subject := COALESCE(NULLIF(trim(NEW.subject), ''), NULLIF(trim(NEW.topic), ''), 'Guidance Request');
  NEW.topic := COALESCE(NULLIF(trim(NEW.topic), ''), NEW.subject);
  NEW.abstract := COALESCE(NULLIF(trim(NEW.abstract), ''), NULLIF(trim(NEW.details), ''), '');
  NEW.details := COALESCE(NULLIF(trim(NEW.details), ''), NEW.abstract);
  NEW.department_code := COALESCE(NULLIF(trim(NEW.department_code), ''), 'CSE');
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guidance_requests_sync_columns ON public.guidance_requests;
CREATE TRIGGER trg_guidance_requests_sync_columns
  BEFORE INSERT OR UPDATE ON public.guidance_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_guidance_requests_columns();

ALTER TABLE public.guidance_messages
  ADD COLUMN IF NOT EXISTS guidance_id uuid REFERENCES public.guidance_requests(id) ON DELETE CASCADE;

ALTER TABLE public.guidance_messages
  ALTER COLUMN request_id DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_guidance_messages_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.request_id := COALESCE(NEW.request_id, NEW.guidance_id);
  NEW.guidance_id := COALESCE(NEW.guidance_id, NEW.request_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guidance_messages_sync_columns ON public.guidance_messages;
CREATE TRIGGER trg_guidance_messages_sync_columns
  BEFORE INSERT OR UPDATE ON public.guidance_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_guidance_messages_columns();

-- Mirror Guidance Requests into buildx_support_tickets so Admin sees them in /tickets
CREATE OR REPLACE FUNCTION public.mirror_guidance_request_to_admin_tickets()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ref text;
  v_desc text;
BEGIN
  v_ref := 'BX-GUD-' || lpad(COALESCE(NEW.number, 1001)::text, 5, '0');
  v_desc := COALESCE(NEW.abstract, NEW.details, '');
  IF NEW.project_title IS NOT NULL AND trim(NEW.project_title) <> '' THEN
    v_desc := 'Project: ' || trim(NEW.project_title) || E'\n\n' || v_desc;
  END IF;
  IF NEW.repo_url IS NOT NULL AND trim(NEW.repo_url) <> '' THEN
    v_desc := v_desc || E'\n\nRepository: ' || trim(NEW.repo_url);
  END IF;

  INSERT INTO public.buildx_support_tickets (
    id, ticket_number, subject, description, category, priority, status, submitted_by, created_at, updated_at
  )
  VALUES (
    NEW.id,
    v_ref,
    '[Guidance] ' || COALESCE(NEW.subject, NEW.topic, 'Project Guidance'),
    COALESCE(NULLIF(trim(v_desc), ''), 'Student requested mentor/admin project guidance.'),
    'Guidance Request',
    'normal',
    'open',
    NEW.student_id,
    NEW.created_at,
    NEW.updated_at
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.buildx_support_messages (ticket_id, sender_id, message, created_at)
  VALUES (
    NEW.id,
    NEW.student_id,
    COALESCE(NULLIF(trim(v_desc), ''), 'Student requested mentor/admin project guidance.'),
    NEW.created_at
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mirror_guidance_to_admin_tickets ON public.guidance_requests;
CREATE TRIGGER trg_mirror_guidance_to_admin_tickets
  AFTER INSERT ON public.guidance_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.mirror_guidance_request_to_admin_tickets();

-- Backfill any existing guidance_requests not yet in buildx_support_tickets
INSERT INTO public.buildx_support_tickets (
  id, ticket_number, subject, description, category, priority, status, submitted_by, created_at, updated_at
)
SELECT
  g.id,
  'BX-GUD-' || lpad(COALESCE(g.number, 1001)::text, 5, '0'),
  '[Guidance] ' || COALESCE(g.subject, g.topic, 'Project Guidance'),
  COALESCE(NULLIF(trim(g.abstract), ''), NULLIF(trim(g.details), ''), 'Guidance Request'),
  'Guidance Request',
  'normal',
  CASE
    WHEN g.status IN ('resolved', 'closed') THEN g.status
    WHEN g.status = 'in_progress' THEN 'in_progress'
    ELSE 'open'
  END,
  g.student_id,
  g.created_at,
  g.updated_at
FROM public.guidance_requests g
ON CONFLICT (id) DO NOTHING;

-- Upgrade sync_admin_ticket_update_to_portal & sync_admin_ticket_message_to_portal
-- so BOTH support_tickets AND guidance_requests receive Admin status updates & replies
CREATE OR REPLACE FUNCTION public.sync_admin_ticket_update_to_portal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_portal_status text;
  v_guidance_status text;
BEGIN
  v_portal_status := CASE NEW.status
    WHEN 'open' THEN 'unchecked'
    WHEN 'assigned' THEN 'under_verification'
    WHEN 'in_progress' THEN 'in_progress'
    WHEN 'waiting_for_student' THEN 'in_progress'
    WHEN 'waiting_for_user' THEN 'in_progress'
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

  v_guidance_status := CASE NEW.status
    WHEN 'open' THEN 'open'
    WHEN 'resolved' THEN 'resolved'
    WHEN 'closed' THEN 'closed'
    ELSE 'in_progress'
  END;

  UPDATE public.guidance_requests
  SET
    status = v_guidance_status,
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
  v_guidance public.guidance_requests;
  v_sender_name text;
BEGIN
  SELECT COALESCE(full_name, 'BuildX Support') INTO v_sender_name
  FROM public.profiles
  WHERE id = NEW.sender_id;

  SELECT * INTO v_ticket FROM public.support_tickets WHERE id = NEW.ticket_id;
  IF v_ticket.id IS NOT NULL THEN
    IF NEW.sender_id IS DISTINCT FROM v_ticket.student_id THEN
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
    END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO v_guidance FROM public.guidance_requests WHERE id = NEW.ticket_id;
  IF v_guidance.id IS NOT NULL AND NEW.sender_id IS DISTINCT FROM v_guidance.student_id THEN
    INSERT INTO public.guidance_messages (request_id, guidance_id, author_id, author_name, author_role, body, created_at)
    VALUES (
      NEW.ticket_id,
      NEW.ticket_id,
      COALESCE(NEW.sender_id, v_guidance.student_id),
      COALESCE(v_sender_name, 'BuildX Mentor'),
      'Admin',
      NEW.message,
      COALESCE(NEW.created_at, now())
    );

    INSERT INTO public.notifications (user_id, type, title, body, href)
    VALUES (
      v_guidance.student_id,
      'guidance.admin_reply',
      'New reply on guidance #' || COALESCE(v_guidance.number::text, ''),
      left(NEW.message, 160),
      '/projects/new?mode=guidance'
    );
  END IF;

  RETURN NEW;
END;
$$;

-- Fix create_help_support_ticket RPC priority mapping ('normal' -> 'normal')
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

  IF to_regclass('public.buildx_support_tickets') IS NOT NULL THEN
    INSERT INTO public.buildx_support_tickets (
      id, ticket_number, subject, description, category, priority, status, submitted_by, created_at, updated_at
    )
    VALUES (
      v_ticket.id, v_ref, trim(p_subject), trim(p_description), p_category,
      p_priority,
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

-- -----------------------------------------------------------------------------
-- 6. Comprehensive Scoped RLS Policies (Admin Full Access + Strict Student Scope)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_buildx_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_buildx_role(ARRAY['super_admin', 'admin', 'buildx_admin']);
$$;

GRANT EXECUTE ON FUNCTION public.is_buildx_admin() TO authenticated;

-- Admin full-management policies across operational tables
DO $$
DECLARE
  v_tbl text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'departments',
    'profiles',
    'student_registry',
    'user_roles',
    'education_details',
    'projects',
    'project_members',
    'project_review_events',
    'project_change_requests',
    'buildx_organizations',
    'buildx_organization_members',
    'buildx_organization_invitations',
    'organizations',
    'organization_members',
    'organization_events',
    'buildx_events',
    'buildx_event_registrations',
    'buildx_event_attendance',
    'events',
    'buildx_support_tickets',
    'buildx_support_messages',
    'support_tickets',
    'ticket_messages',
    'ticket_attachments',
    'guidance_requests',
    'guidance_messages',
    'guild_posts',
    'guild_memberships',
    'guild_collab_invites',
    'buildx_platform_settings',
    'buildx_audit_logs',
    'buildx_notifications',
    'notifications',
    'buildx_certificates',
    'certificates',
    'teams',
    'team_members',
    'team_invites'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "admin_all_%s" ON public.%I;', v_tbl, v_tbl);
      EXECUTE format(
        'CREATE POLICY "admin_all_%s" ON public.%I FOR ALL TO authenticated USING (public.is_buildx_admin()) WITH CHECK (public.is_buildx_admin());',
        v_tbl, v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- Student & Staff Scoped Read/Write Policies
DROP POLICY IF EXISTS "profiles_select_campus_or_staff" ON public.profiles;
CREATE POLICY "profiles_select_campus_or_staff"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR COALESCE(visibility, 'campus') <> 'private' OR public.is_support_staff());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "projects_select_portal" ON public.projects;
CREATE POLICY "projects_select_portal"
  ON public.projects FOR SELECT TO anon, authenticated
  USING (
    status IN ('approved', 'verified', 'published', 'featured')
    OR owner_id = auth.uid()
    OR submitted_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.project_id = projects.id AND (pm.user_id = auth.uid() OR pm.student_id = auth.uid())
    )
    OR public.is_support_staff()
  );

DROP POLICY IF EXISTS "projects_insert_own" ON public.projects;
CREATE POLICY "projects_insert_own"
  ON public.projects FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() OR submitted_by = auth.uid());

DROP POLICY IF EXISTS "projects_update_own" ON public.projects;
CREATE POLICY "projects_update_own"
  ON public.projects FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR submitted_by = auth.uid() OR public.is_support_staff())
  WITH CHECK (owner_id = auth.uid() OR submitted_by = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "projects_delete_own" ON public.projects;
CREATE POLICY "projects_delete_own"
  ON public.projects FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR submitted_by = auth.uid());

DROP POLICY IF EXISTS "project_members_select_all" ON public.project_members;
CREATE POLICY "project_members_select_all"
  ON public.project_members FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "project_members_manage_owner" ON public.project_members;
CREATE POLICY "project_members_manage_owner"
  ON public.project_members FOR ALL TO authenticated
  USING (
    user_id = auth.uid()
    OR student_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_members.project_id AND (p.owner_id = auth.uid() OR p.submitted_by = auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_members.project_id AND (p.owner_id = auth.uid() OR p.submitted_by = auth.uid())
    )
  );

-- Public & authenticated read access to active buildx_organizations & members so Student Portal displays live rosters
DROP POLICY IF EXISTS "buildx_orgs_read_active" ON public.buildx_organizations;
CREATE POLICY "buildx_orgs_read_active"
  ON public.buildx_organizations FOR SELECT TO anon, authenticated
  USING (status IN ('active', 'recruiting', 'approved') OR public.is_support_staff());

DROP POLICY IF EXISTS "buildx_orgs_manage_leads" ON public.buildx_organizations;
CREATE POLICY "buildx_orgs_manage_leads"
  ON public.buildx_organizations FOR UPDATE TO authenticated
  USING (public.has_buildx_role(ARRAY['organization_lead', 'club_lead']))
  WITH CHECK (public.has_buildx_role(ARRAY['organization_lead', 'club_lead']));

DROP POLICY IF EXISTS "buildx_org_members_read_active" ON public.buildx_organization_members;
CREATE POLICY "buildx_org_members_read_active"
  ON public.buildx_organization_members FOR SELECT TO anon, authenticated
  USING (membership_status <> 'removed' OR public.is_support_staff());

DROP POLICY IF EXISTS "buildx_org_members_manage_leads" ON public.buildx_organization_members;
CREATE POLICY "buildx_org_members_manage_leads"
  ON public.buildx_organization_members FOR ALL TO authenticated
  USING (public.has_buildx_role(ARRAY['organization_lead', 'club_lead']))
  WITH CHECK (public.has_buildx_role(ARRAY['organization_lead', 'club_lead']));

-- Event registrations for students
DROP POLICY IF EXISTS "buildx_event_regs_student_own" ON public.buildx_event_registrations;
CREATE POLICY "buildx_event_regs_student_own"
  ON public.buildx_event_registrations FOR ALL TO authenticated
  USING (student_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (student_id = auth.uid() OR public.is_support_staff());

-- Guidance requests & messages for students
DROP POLICY IF EXISTS "guidance_requests_student_own" ON public.guidance_requests;
CREATE POLICY "guidance_requests_student_own"
  ON public.guidance_requests FOR ALL TO authenticated
  USING (student_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (student_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "guidance_messages_student_own" ON public.guidance_messages;
CREATE POLICY "guidance_messages_student_own"
  ON public.guidance_messages FOR ALL TO authenticated
  USING (
    author_id = auth.uid()
    OR public.is_support_staff()
    OR EXISTS (
      SELECT 1 FROM public.guidance_requests gr
      WHERE (gr.id = guidance_messages.request_id OR gr.id = guidance_messages.guidance_id)
        AND gr.student_id = auth.uid()
    )
  )
  WITH CHECK (author_id = auth.uid() OR public.is_support_staff());

-- Guild delete policy for admins
DROP POLICY IF EXISTS "guild_posts_delete_own_or_staff" ON public.guild_posts;
CREATE POLICY "guild_posts_delete_own_or_staff"
  ON public.guild_posts FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.is_support_staff());

-- Teams, team_members, team_invites, social tables for students
DROP POLICY IF EXISTS "teams_select_auth" ON public.teams;
CREATE POLICY "teams_select_auth" ON public.teams FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "teams_insert_own" ON public.teams;
CREATE POLICY "teams_insert_own" ON public.teams FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "teams_update_lead" ON public.teams;
CREATE POLICY "teams_update_lead" ON public.teams FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR public.is_team_lead(id))
  WITH CHECK (created_by = auth.uid() OR public.is_team_lead(id));

DROP POLICY IF EXISTS "team_members_select_auth" ON public.team_members;
CREATE POLICY "team_members_select_auth" ON public.team_members FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "team_members_manage_lead_or_self" ON public.team_members;
CREATE POLICY "team_members_manage_lead_or_self" ON public.team_members FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_team_lead(team_id))
  WITH CHECK (user_id = auth.uid() OR public.is_team_lead(team_id));

DROP POLICY IF EXISTS "team_invites_select_auth" ON public.team_invites;
CREATE POLICY "team_invites_select_auth" ON public.team_invites FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "team_invites_manage_auth" ON public.team_invites;
CREATE POLICY "team_invites_manage_auth" ON public.team_invites FOR ALL TO authenticated
  USING (
    invited_by = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND lower(p.email) = lower(team_invites.email))
  )
  WITH CHECK (
    invited_by = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND lower(p.email) = lower(team_invites.email))
  );

DROP POLICY IF EXISTS "project_upvotes_manage_own" ON public.project_upvotes;
CREATE POLICY "project_upvotes_manage_own" ON public.project_upvotes FOR ALL TO authenticated
  USING (true) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "saved_projects_manage_own" ON public.saved_projects;
CREATE POLICY "saved_projects_manage_own" ON public.saved_projects FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "project_comments_select_all" ON public.project_comments;
CREATE POLICY "project_comments_select_all" ON public.project_comments FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "project_comments_manage_own" ON public.project_comments;
CREATE POLICY "project_comments_manage_own" ON public.project_comments FOR ALL TO authenticated
  USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());

DROP POLICY IF EXISTS "comment_likes_manage_own" ON public.comment_likes;
CREATE POLICY "comment_likes_manage_own" ON public.comment_likes FOR ALL TO authenticated
  USING (true) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "peer_follows_manage_own" ON public.peer_follows;
CREATE POLICY "peer_follows_manage_own" ON public.peer_follows FOR ALL TO authenticated
  USING (true) WITH CHECK (follower_id = auth.uid());

DROP POLICY IF EXISTS "contact_messages_insert_own" ON public.contact_messages;
CREATE POLICY "contact_messages_insert_own" ON public.contact_messages FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (user_id = auth.uid() OR public.is_support_staff());

-- -----------------------------------------------------------------------------
-- 7. Enable Supabase Realtime Across Shared Admin & Portal Tables
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_rt_tbl text;
BEGIN
  FOREACH v_rt_tbl IN ARRAY ARRAY[
    'projects',
    'project_members',
    'profiles',
    'student_registry',
    'departments',
    'buildx_organizations',
    'buildx_organization_members',
    'organizations',
    'buildx_events',
    'buildx_event_registrations',
    'events',
    'buildx_support_tickets',
    'buildx_support_messages',
    'support_tickets',
    'ticket_messages',
    'guidance_requests',
    'guidance_messages',
    'guild_posts',
    'teams',
    'team_invites',
    'notifications',
    'buildx_notifications'
  ]
  LOOP
    IF to_regclass('public.' || v_rt_tbl) IS NOT NULL THEN
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', v_rt_tbl);
      EXCEPTION WHEN duplicate_object THEN
        NULL;
      END;
    END IF;
  END LOOP;
END $$;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
