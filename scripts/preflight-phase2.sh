#!/bin/sh
set -eu

if [ "${DATABASE_URL:-}" = "" ] && [ "${SUPABASE_DB_URL:-}" = "" ]; then
  echo "Phase 2 preflight requires DATABASE_URL or SUPABASE_DB_URL (server-side only)." >&2
  exit 2
fi

database_url=${DATABASE_URL:-$SUPABASE_DB_URL}
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
output=$(mktemp "${TMPDIR:-/tmp}/phase2-preflight.XXXXXX")
cleanup() { rm -f "$output"; }
trap cleanup EXIT INT TERM

if ! psql "$database_url" --set=ON_ERROR_STOP=1 --file="$script_dir/preflight-phase2-migrations.sql" >"$output"; then
  echo "Phase 2 preflight could not complete; no migration should be applied." >&2
  exit 3
fi
cat "$output"

blocking=$(awk -F'|' '{ gsub(/^[[:space:]]+|[[:space:]]+$/, "", $1); gsub(/^[[:space:]]+|[[:space:]]+$/, "", $2); if ($1 == "PREFLIGHT" && $2 == "BLOCKING") total += $4 } END { print total + 0 }' "$output")
warnings=$(awk -F'|' '{ gsub(/^[[:space:]]+|[[:space:]]+$/, "", $1); gsub(/^[[:space:]]+|[[:space:]]+$/, "", $2); if ($1 == "PREFLIGHT" && $2 == "WARNING") total += $4 } END { print total + 0 }' "$output")
echo "PREFLIGHT_SUMMARY|blocking=$blocking|warnings=$warnings"
if [ "$blocking" -gt 0 ]; then
  echo "BLOCKING findings detected. Stop and prepare a reviewed remediation." >&2
  exit 1
fi
if [ "$warnings" -gt 0 ]; then
  echo "Warnings require operator review and approval before proceeding." >&2
fi
exit 0
