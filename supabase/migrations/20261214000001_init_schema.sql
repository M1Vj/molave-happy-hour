-- Molave Happy Hour Awards — Initial Schema, RLS, and Storage Setup
-- All categories, occupants, photos, and settings are 100% database-driven (zero hardcoding).

create extension if not exists pgcrypto;

-- 1. Survey Settings (singleton row id = 1)
create table if not exists public.survey_settings (
  id integer primary key default 1 check (id = 1),
  title text not null default 'Molave Happy Hour Awards',
  semester_label text not null default '1st Sem S.Y. 2026-27',
  welcome_message text not null default 'Nominate your dormmates for this semester''s Happy Hour Awards. Filter by room or scan by face — takes under 3 minutes.',
  disclaimer text not null default 'Results are tallied automatically for Happy Hour certificates. Votes are anonymous.',
  is_open boolean not null default true,
  allow_multiple_submissions boolean not null default false,
  rooms jsonb not null default '["1","2","3","4","5","6","7","8","9","10"]'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.survey_settings (id)
values (1)
on conflict (id) do nothing;

-- 2. Occupants (dormmates with optional face photo, room number, and role)
create table if not exists public.occupants (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  nickname text,
  room_no text not null,
  role text not null default 'freshman' check (role in ('freshman', 'bigbrod')),
  photo_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_occupants_active_room on public.occupants (is_active, room_no, full_name);
create index if not exists idx_occupants_role on public.occupants (role);

-- 3. Dynamic Award Categories (never hardcoded in application code)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  sort_order integer not null default 0,
  voter_eligibility text not null default 'all' check (voter_eligibility in ('all', 'non_freshman', 'freshman')),
  nominee_pool text not null default 'all' check (nominee_pool in ('all', 'freshman', 'bigbrod')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_categories_sort on public.categories (is_active, sort_order, created_at);

-- 4. Ballot Submissions
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  voter_token text not null unique,
  room_no text not null,
  voter_role text not null check (voter_role in ('freshman', 'bigbrod')),
  created_at timestamptz not null default now()
);

create index if not exists idx_submissions_created on public.submissions (created_at desc);

-- 5. Individual Votes (one vote per category per submission)
create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  occupant_id uuid not null references public.occupants(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (submission_id, category_id)
);

create index if not exists idx_votes_category_occupant on public.votes (category_id, occupant_id);
create index if not exists idx_votes_submission on public.votes (submission_id);

-- Automatic updated_at trigger
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_survey_settings_updated on public.survey_settings;
create trigger trg_survey_settings_updated
before update on public.survey_settings
for each row execute function public.touch_updated_at();

drop trigger if exists trg_occupants_updated on public.occupants;
create trigger trg_occupants_updated
before update on public.occupants
for each row execute function public.touch_updated_at();

drop trigger if exists trg_categories_updated on public.categories;
create trigger trg_categories_updated
before update on public.categories
for each row execute function public.touch_updated_at();

-- Row Level Security (strict: public read-only catalog; all writes & vote tallies via server service_role)
alter table public.survey_settings enable row level security;
alter table public.occupants enable row level security;
alter table public.categories enable row level security;
alter table public.submissions enable row level security;
alter table public.votes enable row level security;

drop policy if exists "Public can read survey settings" on public.survey_settings;
create policy "Public can read survey settings"
  on public.survey_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Public can read active occupants" on public.occupants;
create policy "Public can read active occupants"
  on public.occupants for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Public can read active categories" on public.categories;
create policy "Public can read active categories"
  on public.categories for select
  to anon, authenticated
  using (is_active = true);

-- Note: submissions and votes intentionally have NO public policies.
-- All ballot submissions and admin analytics run strictly through server-side Route Handlers using service_role.

-- Storage Bucket for Occupant Face Photos (public read for fast CDN delivery; uploads via admin API only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'occupant-photos',
  'occupant-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read occupant photos" on storage.objects;
create policy "Public read occupant photos"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'occupant-photos');
