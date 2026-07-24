#!/bin/sh
set -eu

container_name="seo-analyzer-db-upgrade-$$"
repository_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)

cleanup() {
  docker rm -f "$container_name" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

docker run --rm -d \
  --name "$container_name" \
  -e POSTGRES_PASSWORD=postgres \
  -v "$repository_root:/repo:ro" \
  postgres:16-alpine >/dev/null

attempt=0
until docker exec "$container_name" pg_isready -U postgres >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    echo "Upgrade PostgreSQL did not become ready" >&2
    exit 1
  fi
  sleep 1
done

docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/bootstrap.sql
for migration in "$repository_root"/supabase/migrations/*.sql; do
  migration_name=$(basename "$migration")
  case "$migration_name" in
    0019_*|0020_*) break ;;
  esac
  docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres \
    -f "/repo/supabase/migrations/$migration_name"
done
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres \
  -f /repo/tests/database/phase2_upgrade_fixture.sql
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres \
  -f /repo/supabase/migrations/0019_durable_gsc_sync.sql
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres \
  -f /repo/supabase/migrations/0020_phase2_upgrade_hardening.sql
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres \
  -f /repo/supabase/migrations/0021_enforce_unexpired_worker_lease.sql
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres \
  -f /repo/tests/database/phase2_upgrade_verification.sql
