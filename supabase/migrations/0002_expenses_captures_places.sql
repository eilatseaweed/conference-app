-- Stages 2 to 4: expenses, documentation of other people's work, and the destination tab.
-- Runs on top of 0001. It is one transaction and can be run again safely.
begin;

alter table public.conf_files add column if not exists capture_id uuid;
alter table public.conf_files drop constraint if exists conf_files_category_check;
alter table public.conf_files add constraint conf_files_category_check
  check (category in ('talk', 'poster', 'abstract', 'travel', 'other', 'receipt', 'capture'));
create unique index if not exists conf_files_owner_key on public.conf_files (id, user_id);

create table if not exists public.conf_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  conference_id uuid not null,
  date date not null,
  category text not null check (category in ('flight', 'lodging', 'transport', 'food', 'registration', 'insurance', 'visa', 'communication', 'other')),
  description text not null default '',
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  -- Shekels for one unit of the currency; empty until known.
  rate numeric(14, 6) check (rate > 0),
  paid_by text not null check (paid_by in ('me', 'institute')),
  receipt_id uuid,
  created_at timestamptz not null default now(),
  foreign key (conference_id, user_id) references public.conf_conferences (id, user_id) on delete cascade,
  foreign key (receipt_id, user_id) references public.conf_files (id, user_id) on delete set null (receipt_id)
);

create table if not exists public.conf_captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  conference_id uuid not null,
  kind text not null check (kind in ('talk', 'poster', 'conversation')),
  title text not null check (length(trim(title)) > 0),
  date date not null,
  topic text not null default '',
  people text not null default '',
  affiliation text not null default '',
  email text not null default '',
  link text not null default '',
  notes text not null default '',
  important boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (conference_id, user_id) references public.conf_conferences (id, user_id) on delete cascade
);

alter table public.conf_files drop constraint if exists conf_files_capture_fkey;
alter table public.conf_files add constraint conf_files_capture_fkey
  foreign key (capture_id, user_id) references public.conf_captures (id, user_id) on delete cascade;

create table if not exists public.conf_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  conference_id uuid not null,
  kind text not null check (kind in ('venue', 'lodging', 'transport', 'food', 'sight', 'info')),
  name text not null check (length(trim(name)) > 0),
  -- What to look up on the map; empty when the entry is not a place.
  address text not null default '',
  link text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  foreign key (conference_id, user_id) references public.conf_conferences (id, user_id) on delete cascade
);

create index if not exists conf_expenses_conference on public.conf_expenses (conference_id, date);
create index if not exists conf_captures_conference on public.conf_captures (conference_id);
create index if not exists conf_places_conference on public.conf_places (conference_id);
create index if not exists conf_files_capture on public.conf_files (capture_id);

alter table public.conf_expenses enable row level security;
alter table public.conf_captures enable row level security;
alter table public.conf_places enable row level security;

drop policy if exists "own rows" on public.conf_expenses;
create policy "own rows" on public.conf_expenses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.conf_captures;
create policy "own rows" on public.conf_captures for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.conf_places;
create policy "own rows" on public.conf_places for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.conf_expenses, public.conf_captures, public.conf_places from anon;
grant select, insert, update, delete
  on public.conf_expenses, public.conf_captures, public.conf_places to authenticated;

commit;
