#!/bin/sh
set -eu

container_name="seo-analyzer-preflight-$$"
repository_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cleanup() { docker rm -f "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=postgres -v "$repository_root:/repo:ro" postgres:16-alpine >/dev/null
attempt=0
until docker exec "$container_name" pg_isready -U postgres >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then echo "PostgreSQL did not become ready" >&2; exit 1; fi
  sleep 1
done
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/bootstrap.sql >/dev/null
for migration in "$repository_root"/supabase/migrations/*.sql; do
  migration_name=$(basename "$migration")
  case "$migration_name" in
    0019_*|0020_*|0021_*) break ;;
  esac
  docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f "/repo/supabase/migrations/$migration_name" >/dev/null
done

clean_output=$(mktemp "${TMPDIR:-/tmp}/phase2-preflight-clean.XXXXXX")
anomaly_output=$(mktemp "${TMPDIR:-/tmp}/phase2-preflight-anomaly.XXXXXX")
trap 'rm -f "$clean_output" "$anomaly_output"; cleanup' EXIT INT TERM
docker exec -e DATABASE_URL="postgresql://postgres:postgres@127.0.0.1/postgres" "$container_name" sh /repo/scripts/preflight-phase2.sh >"$clean_output"
if grep -q 'PREFLIGHT|BLOCKING|' "$clean_output"; then
  echo "clean migration-0018 preflight unexpectedly reported blocking findings" >&2
  cat "$clean_output"
  exit 1
fi
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/preflight_history.sql >/dev/null
history_output=$(mktemp "${TMPDIR:-/tmp}/phase2-preflight-history.XXXXXX")
trap 'rm -f "$clean_output" "$anomaly_output" "$history_output"; cleanup' EXIT INT TERM
docker exec -e DATABASE_URL="postgresql://postgres:postgres@127.0.0.1/postgres" "$container_name" sh /repo/scripts/preflight-phase2.sh >"$history_output" || true
if ! grep -q 'PREFLIGHT|BLOCKING|migration_history_partial|' "$history_output"; then
  echo "partial migration history was not detected" >&2
  cat "$history_output"
  exit 1
fi
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -c "insert into supabase_migrations.schema_migrations(version,name) values ('0020','phase2_upgrade_hardening'),('0021','enforce_unexpired_worker_lease')" >/dev/null
docker exec -e DATABASE_URL="postgresql://postgres:postgres@127.0.0.1/postgres" "$container_name" sh /repo/scripts/preflight-phase2.sh >"$history_output"
if grep -q 'PREFLIGHT|BLOCKING|migration_history_partial|' "$history_output"; then
  echo "complete migration history was incorrectly classified as partial" >&2
  cat "$history_output"
  exit 1
fi
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/phase2_upgrade_fixture.sql >/dev/null
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/preflight_anomalies.sql >/dev/null
if docker exec -e DATABASE_URL="postgresql://postgres:postgres@127.0.0.1/postgres" "$container_name" sh /repo/scripts/preflight-phase2.sh >"$anomaly_output"; then
  echo "anomalous preflight unexpectedly returned success" >&2
  cat "$anomaly_output"
  exit 1
fi
if ! grep -q 'PREFLIGHT|BLOCKING|daily_metric_values|' "$anomaly_output" \
  || ! grep -q 'PREFLIGHT|BLOCKING|query_metric_values|' "$anomaly_output" \
  || ! grep -q 'PREFLIGHT|BLOCKING|job_ranges_counters|' "$anomaly_output"; then
  echo "anomalous preflight did not report expected blocking checks" >&2
  cat "$anomaly_output"
  exit 1
fi
echo "phase2 migration preflight tests passed"
