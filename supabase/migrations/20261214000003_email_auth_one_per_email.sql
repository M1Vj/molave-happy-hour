-- Email verification codes (OTP) + strict one-ballot-per-email enforcement

create table if not exists public.email_verifications (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_verifications_lookup
  on public.email_verifications (lower(email), created_at desc);

alter table public.email_verifications enable row level security;
-- No public RLS policies: strictly accessed via server-side service_role routes.

alter table public.submissions
  add column if not exists voter_email text,
  add column if not exists receipt_sent_at timestamptz;

create unique index if not exists idx_submissions_voter_email_unique
  on public.submissions (lower(voter_email))
  where voter_email is not null;

-- Enforce one submission per email in settings default
update public.survey_settings
set allow_multiple_submissions = false
where id = 1;
