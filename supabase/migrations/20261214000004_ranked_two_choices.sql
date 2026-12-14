-- Support optional 2nd choice (1st choice = 2 pts, 2nd choice = 1 pt)
-- and an admin setting to disable/normalize scoring to 1st choice only.

alter table public.survey_settings
  add column if not exists enable_second_choice boolean not null default true;

alter table public.votes
  add column if not exists choice_rank smallint not null default 1 check (choice_rank in (1, 2));

-- Drop the previous unique (submission_id, category_id) constraint if present
do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'public.votes'::regclass
    and contype = 'u'
    and array_length(conkey, 1) = 2
    and exists (
      select 1 from pg_attribute
      where attrelid = 'public.votes'::regclass
        and attnum = any(conkey)
        and attname = 'submission_id'
    )
    and exists (
      select 1 from pg_attribute
      where attrelid = 'public.votes'::regclass
        and attnum = any(conkey)
        and attname = 'category_id'
    );
  if c_name is not null then
    execute format('alter table public.votes drop constraint %I', c_name);
  end if;
end $$;

create unique index if not exists idx_votes_submission_category_rank
  on public.votes (submission_id, category_id, choice_rank);

create unique index if not exists idx_votes_submission_category_occupant
  on public.votes (submission_id, category_id, occupant_id);
