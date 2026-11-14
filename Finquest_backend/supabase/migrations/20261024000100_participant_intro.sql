-- Durable participant onboarding state for the authenticated opening story.
begin;

alter table public.profiles
  add column intro_completed_at timestamptz;

commit;
