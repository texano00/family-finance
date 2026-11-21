#!/bin/sh
set -e

if [ -z "$SESSION_SECRET" ]; then
  echo "SESSION_SECRET is required" >&2
  exit 1
fi

node ./src/server/db/migrate.mjs
exec node server.js
