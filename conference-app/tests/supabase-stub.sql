create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable
  as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema auth, storage, public to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
-- Supabase projects have traditionally granted table access to both roles by default.
alter default privileges in schema public grant all on tables to anon, authenticated;
insert into auth.users values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
-- Another app already living in the same project.
create table public.events (id int); insert into public.events values (1);
create table public.tasks (id int); insert into public.tasks values (1);
create policy "own files: read" on storage.objects for select to authenticated using (bucket_id = 'other-app');
