-- Reviewer comments are stored as review events, but "comment" was not an accepted action,
-- so commenting on a project failed. Only widens the list; existing rows are unchanged.
alter table public.project_review_events drop constraint if exists project_review_events_action_check;
alter table public.project_review_events add constraint project_review_events_action_check
  check (action in ('started_review', 'approved', 'rejected', 'requested_changes', 'resubmitted', 'comment'));
