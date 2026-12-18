#!/bin/bash
set -e

echo 'Initializing database'

# Initialize the database
psql \
  -v migrator_password="$MIGRATOR_PASSWORD" \
  -v application_password="$APPLICATION_PASSWORD" \
  -v postgres_db="$POSTGRES_DB" \
  -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --single-transaction \
  -f /docker-entrypoint-initdb.d/sql/init.sql 

