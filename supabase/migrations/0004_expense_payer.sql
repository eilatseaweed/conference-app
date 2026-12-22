-- 1. Lets someone other than the traveller or the institute be recorded as the payer of an expense.
-- 2. A contact card for each user, which only that user can read.
-- Runs on top of 0003, in one transaction, keeps existing data, and can be run again safely, also when only part 1 has run.
begin;

alter table public.conf_expenses add column if not exists payer_name text not null default '';
alter table public.conf_expenses drop constraint if exists conf_expenses_paid_by_check;
alter table public.conf_expenses add constraint conf_expenses_paid_by_check check (paid_by in ('me', 'institute', 'other'));

create table if not exists public.conf_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.conf_cards enable row level security;
drop policy if exists "own rows" on public.conf_cards;
create policy "own rows" on public.conf_cards for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.conf_cards from anon;
grant select, insert, update, delete on public.conf_cards to authenticated;

commit;
