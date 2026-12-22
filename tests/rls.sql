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
insert into conf_events (id, conference_id, kind, title, date) values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'session', 's', '2027-11-21');
insert into conf_tasks (conference_id, category, title) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'travel', 't');
insert into conf_files (conference_id, category, name, path) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'talk', 'f', 'p');
insert into storage.objects (bucket_id, name) values ('conference-files', '11111111-1111-1111-1111-111111111111/c/x.pdf');
insert into conf_captures (id, conference_id, kind, title, date) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'poster', 'p', '2027-11-21');
insert into conf_files (id, conference_id, category, name, path) values ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'receipt', 'r', 'r');
insert into conf_files (conference_id, category, name, path, capture_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'capture', 'c', 'c', 'cccccccc-cccc-cccc-cccc-cccccccccccc');
insert into conf_expenses (conference_id, date, category, amount, currency, paid_by, receipt_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2027-11-21', 'food', 12.5, 'AUD', 'me', 'ffffffff-ffff-ffff-ffff-ffffffffffff');
insert into conf_places (conference_id, kind, name) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sight', 'k');
insert into conf_institutions (data) values ('{}');
insert into conf_cards (data) values ('{}');
insert into conf_forms (conference_id, kind, data) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'request', '{}');
insert into conf_forms (conference_id, kind, data) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'diary', '{}');
insert into conf_events (id, conference_id, kind, title, date) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'session', 'e', '2027-11-22');
update conf_captures set ideas = 'i', event_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
-- Removing an event keeps the notes on it.
delete from conf_events where title = 'e';
select pg_temp.equal('select count(*) from conf_captures where ideas = ''i'' and event_id is null', 1);
-- Removing a receipt keeps the expense; removing a capture removes its files.
delete from conf_files where category = 'receipt';
select pg_temp.equal('select count(*) from conf_expenses where receipt_id is null', 1);
update conf_expenses set paid_by = 'other', payer_name = 'x';
select pg_temp.equal('select count(*) from conf_expenses where payer_name = ''x''', 1);
select pg_temp.equal('select count(*) from conf_files', 2);
select pg_temp.equal('select count(*) from conf_events', 1);

set test.uid = '22222222-2222-2222-2222-222222222222';
select pg_temp.equal('select count(*) from conf_conferences', 0);
select pg_temp.equal('select count(*) from conf_events', 0);
select pg_temp.equal('select count(*) from conf_tasks', 0);
select pg_temp.equal('select count(*) from conf_files', 0);
select pg_temp.equal('select count(*) from conf_expenses', 0);
select pg_temp.equal('select count(*) from conf_captures', 0);
select pg_temp.equal('select count(*) from conf_places', 0);
select pg_temp.equal('select count(*) from conf_institutions', 0);
select pg_temp.equal('select count(*) from conf_forms', 0);
select pg_temp.equal('select count(*) from conf_cards', 0);
select pg_temp.denied($$insert into conf_cards (user_id, data) values ('11111111-1111-1111-1111-111111111111', '{}')$$);
select pg_temp.denied($$insert into conf_forms (conference_id, kind, data) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'request', '{}')$$);
select pg_temp.equal('select count(*) from storage.objects', 0);
select pg_temp.equal('with d as (delete from conf_conferences returning 1) select count(*) from d', 0);
select pg_temp.equal('with u as (update conf_events set title = ''x'' returning 1) select count(*) from u', 0);
select pg_temp.denied($$insert into conf_events (conference_id, kind, title, date) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'session', 's', '2027-11-21')$$);
select pg_temp.denied($$insert into conf_conferences (user_id, name, start_date, end_date) values ('11111111-1111-1111-1111-111111111111', 'x', '2027-01-01', '2027-01-02')$$);
select pg_temp.denied($$insert into storage.objects (bucket_id, name) values ('conference-files', '11111111-1111-1111-1111-111111111111/c/y.pdf')$$);

insert into conf_conferences (id, name, start_date, end_date) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'B', '2027-11-21', '2027-11-26');
select pg_temp.denied($$insert into conf_files (conference_id, category, name, path, capture_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'capture', 'z', 'z', 'cccccccc-cccc-cccc-cccc-cccccccccccc')$$);

select pg_temp.denied($$insert into conf_captures (conference_id, kind, title, date, event_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'talk', 'z', '2027-11-21', 'dddddddd-dddd-dddd-dddd-dddddddddddd')$$);

set role anon;
set test.uid = '';
select pg_temp.denied('select * from conf_conferences');
select pg_temp.denied('select * from conf_heartbeat');
select pg_temp.denied('select * from conf_expenses');
select pg_temp.denied('select * from conf_captures');
select pg_temp.denied('select * from conf_places');
select pg_temp.denied('select * from conf_institutions');
select pg_temp.denied('select * from conf_forms');
select pg_temp.denied('select * from conf_cards');
select pg_temp.equal('select count(*) from storage.objects', 0);
select pg_temp.equal('select count(*) from (select conf_keep_alive()) k', 1);

set role authenticated;
set test.uid = '11111111-1111-1111-1111-111111111111';
delete from conf_captures;
select pg_temp.equal('select count(*) from conf_files', 1);
delete from conf_conferences;
select pg_temp.equal('select count(*) from conf_expenses', 0);
select pg_temp.equal('select count(*) from conf_events', 0);

-- The other app's tables and rows are untouched.
reset role;
select pg_temp.equal('select count(*) from events', 1);
select pg_temp.equal('select count(*) from tasks', 1);
