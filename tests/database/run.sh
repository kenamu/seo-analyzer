#!/bin/sh
set -eu

container_name="seo-analyzer-db-test-$$"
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
    echo "PostgreSQL did not become ready" >&2
    exit 1
  fi
  sleep 1
done

docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/bootstrap.sql

for migration in "$repository_root"/supabase/migrations/*.sql; do
  docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f "/repo/supabase/migrations/$(basename "$migration")"
done

docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/phase1_security.sql
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/phase2_gsc_security.sql
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/phase2_durable_sync.sql
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/phase2_concurrency.sql
docker exec "$container_name" psql -v ON_ERROR_STOP=1 -U postgres -f /repo/tests/database/phase2_high_volume.sql

"$repository_root/tests/database/run-upgrade.sh"
