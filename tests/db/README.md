# Local database tests

These run on a throwaway local Postgres, never on Supabase.

```
PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg tests/db/build.sh 08-read-functions 09-read-rules   # builds database "raasta_local"
PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg node tests/db/compare.js              # phase A: old vs new, per role
PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg node tests/db/phase-b.js              # phase B: who reads what, app numbers unchanged
PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg PGDATABASE=raasta_local psql -f database/tests.sql
PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg PGDATABASE=raasta_local psql -f database/tests-08.sql
PGHOST=/var/tmp/pgl PGPORT=5544 PGUSER=pg PGDATABASE=raasta_local psql -f database/tests-09.sql
```

`stub.sql` stands in for the bits of Supabase the SQL files use (auth, storage, cron). Adjust the
connection settings to wherever your local Postgres 16 runs.
