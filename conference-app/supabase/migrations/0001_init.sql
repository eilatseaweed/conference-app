-- Stage 1 schema: conferences, schedule, checklist and files.
-- Every row belongs to one user, and row level security keeps users apart.
-- Names start with conf_ so that the app can share a Supabase project with another app.
-- It runs as one transaction: if anything clashes, nothing is changed.
begin;

create table public.conf_conferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  start_date date not null,
  end_date date not null,
  city text not null default '',
  country text not null default '',
  venue text not null default '',
  website text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  unique (id, user_id)
);

create table public.conf_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  conference_id uuid not null,
  kind text not null check (kind in ('session', 'my_talk', 'travel', 'deadline', 'social', 'other')),
  title text not null check (length(trim(title)) > 0),
  -- Dates and times are wall-clock times at the place where the event happens.
  date date not null,
  start_time time,
  end_date date,
  end_time time,
  location text not null default '',
  notes text not null default '',
  important boolean not null default false,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= date),
  -- The pair (conference, owner) must exist, so nobody can attach rows to another user's conference.
  foreign key (conference_id, user_id) references public.conf_conferences (id, user_id) on delete cascade
);

create table public.conf_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  conference_id uuid not null,
  category text not null check (category in ('documents', 'travel', 'conference', 'packing', 'after')),
  title text not null check (length(trim(title)) > 0),
  due_date date,
  done boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  foreign key (conference_id, user_id) references public.conf_conferences (id, user_id) on delete cascade
);

create table public.conf_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  conference_id uuid not null,
  category text not null check (category in ('talk', 'poster', 'abstract', 'travel', 'other')),
  name text not null,
  path text not null unique,
  mime text not null default '',
  size bigint not null default 0,
  created_at timestamptz not null default now(),
  foreign key (conference_id, user_id) references public.conf_conferences (id, user_id) on delete cascade
);

create index on public.conf_conferences (user_id);
create index on public.conf_events (conference_id, date);
create index on public.conf_tasks (conference_id, position);
create index on public.conf_files (conference_id);

alter table public.conf_conferences enable row level security;
alter table public.conf_events enable row level security;
alter table public.conf_tasks enable row level security;
alter table public.conf_files enable row level security;

create policy "own rows" on public.conf_conferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.conf_events for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.conf_tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.conf_files for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.conf_conferences, public.conf_events, public.conf_tasks, public.conf_files from anon;
grant select, insert, update, delete
  on public.conf_conferences, public.conf_events, public.conf_tasks, public.conf_files to authenticated;

-- Private bucket. Each user can only touch files under a folder named after their own id.
insert into storage.buckets (id, name, public, file_size_limit)
values ('conference-files', 'conference-files', false, 52428800);

create policy "conference files: read" on storage.objects for select to authenticated
  using (bucket_id = 'conference-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "conference files: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'conference-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "conference files: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'conference-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Called by the scheduled GitHub workflow so that the free project sees database activity.
-- It writes one timestamp and exposes no user data.
create table public.conf_heartbeat (
  id boolean primary key default true check (id),
  beat_at timestamptz not null default now()
);
alter table public.conf_heartbeat enable row level security;
revoke all on public.conf_heartbeat from anon, authenticated;
insert into public.conf_heartbeat default values;

create function public.conf_keep_alive() returns timestamptz
language sql security definer set search_path = ''
as $$ update public.conf_heartbeat set beat_at = now() where id returning beat_at $$;
revoke execute on function public.conf_keep_alive() from public;
grant execute on function public.conf_keep_alive() to anon, authenticated;

commit;
