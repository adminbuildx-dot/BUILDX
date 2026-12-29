-- Each role has its own application form. form_fields null means the standard form.
-- answers keeps the question with each answer, so later edits to a form never change old answers.
alter table public.buildx_join_roles add column if not exists form_fields jsonb
  check (form_fields is null or (jsonb_typeof(form_fields) = 'array' and pg_column_size(form_fields) < 60000));
alter table public.buildx_join_applications add column if not exists answers jsonb not null default '[]'
  check (jsonb_typeof(answers) = 'array' and pg_column_size(answers) < 60000);
alter table public.buildx_join_applications
  drop constraint if exists buildx_join_applications_motivation_check;
alter table public.buildx_join_applications alter column motivation set default '';
alter table public.buildx_join_applications add constraint buildx_join_applications_motivation_check
  check (char_length(motivation) <= 1000);
