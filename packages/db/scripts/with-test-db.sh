#!/usr/bin/env bash
# Run a command against a throwaway, fully migrated PostgreSQL.
#
# Usage: packages/db/scripts/with-test-db.sh <suite> <command> [args]
#   <suite> labels the Compose project (bandwich-test-<suite>-<pid>). Every
#   run gets its own, so runs can overlap without sharing or tearing down
#   each other's database.
#
#   1. starts docker-compose.test.yml under that project, on an empty tmpfs
#      data directory, so initdb and the role bootstrap run from scratch and
#      a broken init.sql fails the run;
#   2. applies packages/db/migrations with dbmate, connecting as migrator
#      switched to owner, the same way production will;
#   3. runs the command in the current directory;
#   4. tears the project down, even if the command failed, and exits with
#      the command's status.
#
# The command gets:
#   TEST_DB_PORT                 loopback port of the database on the host
#   TEST_DB_NAME                 database name
#   TEST_DB_SUPERUSER            the Compose superuser
#   TEST_DB_SUPERUSER_PASSWORD
#   TEST_DB_PROJECT              Compose project, for `docker compose -p`
#   SCHEMA_DUMP_DIR              temporary directory, mounted at /out in the
#                                dbmate service
#
# The dev container from docker-compose.yml is not involved.
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "usage: with-test-db.sh <suite> <command> [args]" >&2
  exit 2
fi
export TEST_DB_PROJECT="bandwich-test-$1-$$"
shift

repo_root=$(cd "$(dirname "$0")/../../.." && pwd)
COMPOSE=(docker compose -p "$TEST_DB_PROJECT" -f "$repo_root/docker-compose.test.yml")

# The dbmate service mounts this at /out, for the schema.sql drift check.
SCHEMA_DUMP_DIR=$(mktemp -d)
export SCHEMA_DUMP_DIR

cleanup() {
  "${COMPOSE[@]}" down --remove-orphans --timeout 1 >/dev/null 2>&1 || true
  rm -rf "$SCHEMA_DUMP_DIR"
}
trap cleanup EXIT

started=$(date +%s)
if ! "${COMPOSE[@]}" up -d --wait --quiet-pull postgres; then
  echo "test database failed to start; container logs follow" >&2
  "${COMPOSE[@]}" logs --no-log-prefix postgres >&2
  exit 1
fi
echo "test database ready in $(( $(date +%s) - started ))s" >&2

# `migrate` rather than `up`: the database already exists, and the service
# disables the schema dump.
echo "applying migrations" >&2
"${COMPOSE[@]}" run --rm --quiet-pull dbmate migrate >&2

# Ask the container rather than repeating Compose's defaults, which the root
# .env can override.
container_env() { "${COMPOSE[@]}" exec -T postgres printenv "$1"; }
TEST_DB_PORT=$("${COMPOSE[@]}" port postgres 5432)
export TEST_DB_PORT=${TEST_DB_PORT##*:}
TEST_DB_NAME=$(container_env POSTGRES_DB)
TEST_DB_SUPERUSER=$(container_env POSTGRES_USER)
TEST_DB_SUPERUSER_PASSWORD=$(container_env POSTGRES_PASSWORD)
export TEST_DB_NAME TEST_DB_SUPERUSER TEST_DB_SUPERUSER_PASSWORD

"$@"
