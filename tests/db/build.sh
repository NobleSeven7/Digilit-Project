#!/bin/bash
# Builds a LOCAL test database from the repo's SQL files: plain Postgres plus a
# tiny stand-in for the parts of Supabase the files use (stub.sql). Nothing
# here touches the live Supabase project.
#
# Needs a running local Postgres 16 and the usual psql settings, for example
#   PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg tests/db/build.sh
# It drops and recreates the database "raasta_local".
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
DB="$HERE/../../database"
export PGDATABASE=postgres
psql -q -c "drop database if exists raasta_local" -c "create database raasta_local"
export PGDATABASE=raasta_local
psql -q -v ON_ERROR_STOP=1 -f "$HERE/stub.sql" 2>&1 | grep -v "wal_level\|HINT" || test "${PIPESTATUS[0]}" -eq 0
for f in 01-tables 02-sign-in-and-rules 03-codes-and-timers 04-name-limit 05-upgrades 06-audit-fixes 07-review-fixes "${@}"; do
  # pg_cron is a Supabase extension; the stub has a stand-in schema instead.
  grep -v "create extension if not exists pg_cron" "$DB/$f.sql" | psql -q -v ON_ERROR_STOP=1 2>&1 | grep -v "NOTICE" || test "${PIPESTATUS[1]}" -eq 0
  echo "applied $f"
done
