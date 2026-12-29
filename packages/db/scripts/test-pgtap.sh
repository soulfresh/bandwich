#!/usr/bin/env bash
# Check the committed generated files for drift, then run the pgTAP suite in
# packages/db/tests.
#
# Usage: packages/db/scripts/with-test-db.sh pgtap \
#          packages/db/scripts/test-pgtap.sh [pg_prove args] [test files]
#   With no files, loads every tests/*.sql except those starting with "_".
#   Files are container paths, e.g. /tests/roles.sql.
#
# Needs the migrated throwaway database with-test-db.sh provides. Each run:
#   1. dumps the migrated schema and diffs it against the committed
#      packages/db/schema.sql. A difference means a migration changed
#      without `./bw db migrate` regenerating the file, a migration was
#      edited after it was applied locally, or the schema was changed by
#      hand. This runs before pgTAP is installed so pgTAP's own objects
#      never appear in the dump;
#   2. regenerates packages/types with Kanel (on the host, through the
#      container's ephemeral loopback port, as the application role) into
#      a temporary directory and diffs it against the committed
#      packages/types/src/generated. Also before pgTAP, whose functions and
#      types live in the public schema Kanel reads. Needs `pnpm install`;
#   3. regenerates the query functions in packages/db with PgTyped, the same
#      way, and diffs them against the committed packages/db/src/generated.
#      A query that no longer matches the schema fails here too;
#   4. creates the pgtap extension, loads tests/_prelude.sql, then loads the
#      test files, all as the compose superuser. Test files only define
#      test_* functions; the prelude defines what every test shares;
#   5. runs `pg_prove --runtests`, which calls pgTAP's runtests() once over
#      every loaded function, connecting as $PGTAP_USER (default: the compose
#      superuser).
#
# Nothing is wrapped in a transaction: the database is destroyed after the
# run, and runtests() rolls each test back in its own subtransaction.
set -euo pipefail

cd "$(dirname "$0")/../../.."

: "${TEST_DB_PORT:?run this through packages/db/scripts/with-test-db.sh}"

COMPOSE=(docker compose -p "$TEST_DB_PROJECT" -f docker-compose.test.yml)

PGUSER_SUPER="$TEST_DB_SUPERUSER"
PGDB="$TEST_DB_NAME"
PGTAP_USER="${PGTAP_USER:-$PGUSER_SUPER}"

# pnpm forwards a literal "--" when called as `pnpm test:db -- <args>`.
[ "${1:-}" = "--" ] && shift

# Split arguments: options go to pg_prove, everything else is a file to load.
prove_args=()
files=()
for arg in "$@"; do
  case "$arg" in
    -*) prove_args+=("$arg") ;;
    *) files+=("$arg") ;;
  esac
done

if [ "${#files[@]}" -eq 0 ]; then
  for f in packages/db/tests/*.sql; do
    name=$(basename "$f")
    [[ "$name" == _* ]] && continue
    files+=("/tests/$name")
  done
fi

echo "checking schema.sql against the migrated database" >&2
"${COMPOSE[@]}" run --rm --quiet-pull dbmate --schema-file /out/schema.sql dump >/dev/null
if ! diff -u packages/db/schema.sql "$SCHEMA_DUMP_DIR/schema.sql"; then
  cat >&2 <<'MSG'

packages/db/schema.sql does not match a fresh database built from the
migrations (committed file on the left, fresh dump on the right).
Regenerate it with `./bw db migrate` on a reset database and commit the
result, or fix the migration that caused the difference.
MSG
  exit 1
fi

echo "checking packages/types against the migrated database" >&2
POSTGRES_PORT="$TEST_DB_PORT" POSTGRES_DB="$PGDB" KANEL_OUTPUT_PATH="$SCHEMA_DUMP_DIR/types" \
  pnpm --filter @bandwich/types generate >/dev/null
if ! diff -ru packages/types/src/generated "$SCHEMA_DUMP_DIR/types"; then
  cat >&2 <<'MSG'

packages/types/src/generated does not match the types Kanel generates from a
fresh database built from the migrations (committed files on the left, fresh
output on the right). Regenerate with `./bw db migrate` (or `./bw gen types`)
on a reset database and commit the result.
MSG
  exit 1
fi

echo "checking generated queries against the migrated database" >&2
POSTGRES_PORT="$TEST_DB_PORT" POSTGRES_DB="$PGDB" PGTYPED_OUTPUT_PATH="$SCHEMA_DUMP_DIR/queries" \
  pnpm --filter @bandwich/db generate >/dev/null
if ! diff -ru packages/db/src/generated "$SCHEMA_DUMP_DIR/queries"; then
  cat >&2 <<'MSG'

packages/db/src/generated does not match what PgTyped generates from
packages/db/src/queries and a fresh database built from the migrations
(committed files on the left, fresh output on the right). Regenerate with
`./bw gen queries` and commit the result. PgTyped does not delete the output
of a .sql file that was removed or renamed; delete that file by hand.
MSG
  exit 1
fi

psql_super() {
  "${COMPOSE[@]}" exec -T postgres \
    psql -v ON_ERROR_STOP=1 -q -U "$PGUSER_SUPER" -d "$PGDB" "$@"
}

# pgTAP is a test dependency, so it is installed here rather than in the
# production bootstrap under docker-entrypoint-initdb.d.
psql_super -c 'CREATE EXTENSION pgtap'

psql_super -f /tests/_prelude.sql
for f in "${files[@]}"; do
  echo "loading $f" >&2
  psql_super -f "$f"
done

# Allocate a TTY in the container when we have one, so pg_prove colours
# its output; keep -T (no TTY) when piped so logs and CI stay clean.
tty_flag=(-T)
[ -t 1 ] && tty_flag=()
"${COMPOSE[@]}" exec "${tty_flag[@]+"${tty_flag[@]}"}" postgres \
  pg_prove --runtests -U "$PGTAP_USER" -d "$PGDB" "${prove_args[@]+"${prove_args[@]}"}"
