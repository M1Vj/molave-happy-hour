-- Add run_id to survey_settings so ballot drafts cleanly invalidate after a vote reset.
alter table public.survey_settings
  add column if not exists run_id uuid not null default gen_random_uuid();
