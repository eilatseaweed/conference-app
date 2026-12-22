-- The conference diary: ideas on each documented talk, a link from it to the schedule, and the diary's own text.
-- Runs on top of 0004, in one transaction, keeps existing data, and can be run again safely.
begin;

alter table public.conf_captures add column if not exists ideas text not null default '';
alter table public.conf_captures add column if not exists event_id uuid;
create unique index if not exists conf_events_id_user on public.conf_events (id, user_id);
-- Removing an event from the schedule keeps what was written about it.
alter table public.conf_captures drop constraint if exists conf_captures_event_fkey;
alter table public.conf_captures add constraint conf_captures_event_fkey
  foreign key (event_id, user_id) references public.conf_events (id, user_id) on delete set null (event_id);
create index if not exists conf_captures_event on public.conf_captures (event_id);

alter table public.conf_forms drop constraint if exists conf_forms_kind_check;
alter table public.conf_forms add constraint conf_forms_kind_check check (kind in ('request', 'expenses', 'diary'));

commit;
