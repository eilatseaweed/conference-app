#!/usr/bin/env bash
# Runs the migration on a throwaway Postgres with stand-ins for Supabase's auth and
# storage schemas, then checks that one user cannot reach another user's data.
set -euo pipefail
cd "$(dirname "$0")/.."
bin=${PG_BIN:-/usr/lib/postgresql/16/bin}
dir=$(mktemp -d); trap '"$bin/pg_ctl" -D "$dir/db" -m immediate stop >/dev/null 2>&1; rm -rf "$dir"' EXIT
"$bin/initdb" -D "$dir/db" -U postgres -A trust >/dev/null
"$bin/pg_ctl" -D "$dir/db" -o "-k $dir -c listen_addresses=''" -w start >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
sql() { psql -h "$dir" -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
sql -f tests/supabase-stub.sql
sql -f supabase/migrations/0001_init.sql
sql -f supabase/migrations/0002_expenses_captures_places.sql
sql -f supabase/migrations/0002_expenses_captures_places.sql  # must be safe to repeat
sql -f supabase/migrations/0003_institute_forms.sql
sql -f supabase/migrations/0003_institute_forms.sql
sed "/^create table/,/^grant/d" supabase/migrations/0004_expense_payer.sql | sql  # part 1 alone, as some projects ran it
sql -f supabase/migrations/0004_expense_payer.sql
sql -f supabase/migrations/0004_expense_payer.sql
sql -f supabase/migrations/0005_diary.sql
sql -f supabase/migrations/0005_diary.sql
sql -f tests/rls.sql
echo "RLS checks passed"
