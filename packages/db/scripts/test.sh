#!/usr/bin/env bash
# Run the pgTAP suite in packages/db/tests against the Compose database.
#
# Usage: packages/db/scripts/test.sh [pg_prove args] [test files]
#   With no args, runs every *.sql under tests/ (mounted at /tests).
#
# Two steps, both inside the container:
#   1. CREATE EXTENSION IF NOT EXISTS pgtap, as the Compose superuser.
#      pgTAP is a test dependency, not part of the role bootstrap in
#      docker-entrypoint-initdb.d, so it is installed here rather than there.
#   2. pg_prove, connecting as $PGTAP_USER (default: the Compose superuser).
#      Override to run a file as a different login, e.g. PGTAP_USER=migrator.
#
# Tests should wrap themselves in BEGIN ... ROLLBACK so a run leaves the
# database unchanged.
set -euo pipefail

cd "$(dirname "$0")/../../.."

PGUSER_SUPER="${POSTGRES_USER:-bandwich}"
PGDB="${POSTGRES_DB:-bandwich}"
PGTAP_USER="${PGTAP_USER:-$PGUSER_SUPER}"

docker compose exec -T postgres \
  psql -v ON_ERROR_STOP=1 -q -U "$PGUSER_SUPER" -d "$PGDB" \
  -c 'SET client_min_messages TO warning' \
  -c 'CREATE EXTENSION IF NOT EXISTS pgtap'

# pnpm forwards a literal "--" when called as `pnpm test:db -- <args>`.
[ "${1:-}" = "--" ] && shift

if [ "$#" -eq 0 ]; then
  set -- --ext .sql --recurse /tests
fi

exec docker compose exec -T postgres \
  pg_prove -U "$PGTAP_USER" -d "$PGDB" "$@"
