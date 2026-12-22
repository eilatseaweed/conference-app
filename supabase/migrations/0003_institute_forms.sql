-- The institute's travel request and expense forms. Runs on top of 0002, in one transaction, and can be run again safely.
-- The institute's own texts, logo and rates are loaded in the app and are never part of this public code.
begin;

alter table public.conf_expenses drop constraint if exists conf_expenses_category_check;
alter table public.conf_expenses add constraint conf_expenses_category_check
  check (category in ('flight', 'domestic_flight', 'lodging', 'transport', 'car', 'car_insurance', 'fuel', 'food',
    'registration', 'insurance', 'visa', 'communication', 'other'));

create table if not exists public.conf_institutions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.conf_forms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  conference_id uuid not null,
  kind text not null check (kind in ('request', 'expenses')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  unique (conference_id, kind),
  foreign key (conference_id, user_id) references public.conf_conferences (id, user_id) on delete cascade
);

alter table public.conf_institutions enable row level security;
alter table public.conf_forms enable row level security;

drop policy if exists "own rows" on public.conf_institutions;
create policy "own rows" on public.conf_institutions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own rows" on public.conf_forms;
create policy "own rows" on public.conf_forms for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.conf_institutions, public.conf_forms from anon;
grant select, insert, update, delete on public.conf_institutions, public.conf_forms to authenticated;

commit;
