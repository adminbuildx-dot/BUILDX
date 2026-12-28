-- Events created in the admin console are saved with visibility "campus", but only "public" ones
-- were readable, so students never saw them on their home page. Adds a read rule; changes no rows.
drop policy if exists events_signed_in_read on public.buildx_events;
create policy events_signed_in_read on public.buildx_events
  for select to authenticated
  using (
    status in ('published', 'ongoing', 'completed')
    and visibility in ('public', 'campus', 'college_only')
  );
