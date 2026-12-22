create function pg_temp.denied(statement text) returns void language plpgsql as $$
begin
  begin execute statement; exception when others then return; end;
  raise exception 'should have been refused: %', statement;
end $$;
create function pg_temp.equal(statement text, expected bigint) returns void language plpgsql as $$
declare actual bigint;
begin
  execute statement into actual;
  if actual is distinct from expected then raise exception '% gave %, expected %', statement, actual, expected; end if;
end $$;

set role authenticated;
set test.uid = '11111111-1111-1111-1111-111111111111';
insert into conf_conferences (id, name, start_date, end_date) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'A', '2027-11-21', '2027-11-26');
insert into conf_events (conference_id, kind, title, date) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'session', 's', '2027-11-21');
insert into conf_tasks (conference_id, category, title) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'travel', 't');
insert into conf_files (conference_id, category, name, path) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'talk', 'f', 'p');
insert into storage.objects (bucket_id, name) values ('conference-files', '11111111-1111-1111-1111-111111111111/c/x.pdf');
select pg_temp.equal('select count(*) from conf_events', 1);

set test.uid = '22222222-2222-2222-2222-222222222222';
select pg_temp.equal('select count(*) from conf_conferences', 0);
select pg_temp.equal('select count(*) from conf_events', 0);
select pg_temp.equal('select count(*) from conf_tasks', 0);
select pg_temp.equal('select count(*) from conf_files', 0);
select pg_temp.equal('select count(*) from storage.objects', 0);
select pg_temp.equal('with d as (delete from conf_conferences returning 1) select count(*) from d', 0);
select pg_temp.equal('with u as (update conf_events set title = ''x'' returning 1) select count(*) from u', 0);
select pg_temp.denied($$insert into conf_events (conference_id, kind, title, date) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'session', 's', '2027-11-21')$$);
select pg_temp.denied($$insert into conf_conferences (user_id, name, start_date, end_date) values ('11111111-1111-1111-1111-111111111111', 'x', '2027-01-01', '2027-01-02')$$);
select pg_temp.denied($$insert into storage.objects (bucket_id, name) values ('conference-files', '11111111-1111-1111-1111-111111111111/c/y.pdf')$$);

set role anon;
set test.uid = '';
select pg_temp.denied('select * from conf_conferences');
select pg_temp.denied('select * from conf_heartbeat');
select pg_temp.equal('select count(*) from storage.objects', 0);
select pg_temp.equal('select count(*) from (select conf_keep_alive()) k', 1);

set role authenticated;
set test.uid = '11111111-1111-1111-1111-111111111111';
delete from conf_conferences;
select pg_temp.equal('select count(*) from conf_events', 0);

-- The other app's tables and rows are untouched.
reset role;
select pg_temp.equal('select count(*) from events', 1);
select pg_temp.equal('select count(*) from tasks', 1);
