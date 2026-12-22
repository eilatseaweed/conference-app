-- Read only. Shows how full a Supabase project is and who may reach its files.
-- It returns no user data: only totals, bucket names and permission rules.
select * from (
  select 1 as "#", 'storage used, all buckets' as item, '' as name,
         pg_size_pretty(coalesce(sum((metadata->>'size')::bigint), 0)) || ' of 1 GB' as detail
  from storage.objects
  union all
  select 2, 'bucket', b.id,
         count(o.id) || ' files, ' || pg_size_pretty(coalesce(sum((o.metadata->>'size')::bigint), 0))
         || case when b.public then ', PUBLIC' else ', private' end
  from storage.buckets b left join storage.objects o on o.bucket_id = b.id
  group by b.id, b.public
  union all
  select 3, 'database size', '', pg_size_pretty(pg_database_size(current_database())) || ' of 500 MB'
  union all
  select 4, 'file rule: ' || cmd, policyname::text,
         array_to_string(roles, ',') || ' | using: ' || coalesce(qual, '-') || ' | check: ' || coalesce(with_check, '-')
  from pg_policies where schemaname = 'storage' and tablename = 'objects'
  union all
  select 5, 'name already taken', c.relname::text, 'send this to Claude before running the setup'
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'conf\_%'
) report
order by 1, 3;
