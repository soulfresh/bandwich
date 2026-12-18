#!/usr/bin/env bash
# Run the pgTAP suite in packages/db/tests against a throwaway PostgreSQL.
#
# Usage: packages/db/scripts/test.sh [pg_prove args] [test files]
#   With no args, runs every *.sql under tests/ (mounted at /tests).
#   Paths are container paths, e.g. /tests/roles.sql.
#
# Each run:
#   1. starts docker-compose.test.yml under its own Compose project, on an
#      empty tmpfs data directory, so initdb and the role bootstrap run from
#      scratch and a broken init.sql fails the suite;
#   2. creates the pgtap extension, then runs pg_prove inside that container,
#      connecting as the compose superuser (override with PGTAP_USER);
#   3. tears the project down, even if the tests failed.
#
# The dev container from docker-compose.yml is not involved.
set -euo pipefail

cd "$(dirname "$0")/../../.."

PROJECT=bandwich-test
COMPOSE=(docker compose -p "$PROJECT" -f docker-compose.test.yml)

PGUSER_SUPER="${POSTGRES_USER:-bandwich}"
PGDB="${POSTGRES_DB:-bandwich}"
PGTAP_USER="${PGTAP_USER:-$PGUSER_SUPER}"

# pnpm forwards a literal "--" when called as `pnpm test:db -- <args>`.
[ "${1:-}" = "--" ] && shift

# Default to every file under /tests when no file or directory was named
# (options such as --verbose do not count).
has_path=false
for arg in "$@"; do
  case "$arg" in
    -*) ;;
    *) has_path=true ;;
  esac
done
if [ "$has_path" = false ]; then
  set -- "$@" --ext .sql --recurse /tests
fi

cleanup() {
  "${COMPOSE[@]}" down --remove-orphans --timeout 1 >/dev/null 2>&1 || true
}
trap cleanup EXIT

started=$(date +%s)
if ! "${COMPOSE[@]}" up -d --wait --quiet-pull; then
  echo "test database failed to start; container logs follow" >&2
  "${COMPOSE[@]}" logs --no-log-prefix postgres >&2
  exit 1
fi
echo "test database ready in $(( $(date +%s) - started ))s" >&2

# pgTAP is a test dependency, so it is installed here rather than in the
# production bootstrap under docker-entrypoint-initdb.d.
"${COMPOSE[@]}" exec -T postgres \
  psql -v ON_ERROR_STOP=1 -q -U "$PGUSER_SUPER" -d "$PGDB" \
  -c 'CREATE EXTENSION pgtap'

"${COMPOSE[@]}" exec -T postgres \
  pg_prove -U "$PGTAP_USER" -d "$PGDB" "$@"
