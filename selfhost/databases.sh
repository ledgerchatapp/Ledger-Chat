#!/bin/sh
# Once, when PostgreSQL starts with nothing: a database for the app and another for the messages, each with its own user. Neither
# can read the other's.
set -eu
for name in app wire; do
  if [ "$name" = app ]; then password=$APP_DB_PASSWORD; else password=$WIRE_DB_PASSWORD; fi
  psql -v ON_ERROR_STOP=1 -v name="$name" -v password="$password" -U postgres -d postgres <<'SQL'
CREATE ROLE :"name" LOGIN PASSWORD :'password';
CREATE DATABASE :"name" OWNER :"name";
REVOKE ALL ON DATABASE :"name" FROM PUBLIC;
SQL
done
