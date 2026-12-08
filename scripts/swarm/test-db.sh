#!/usr/bin/env bash
# The shared Postgres used by integration tests. Each test file creates its
# own throwaway database in it (packages/db/src/testing.ts), so any number of
# lanes and worktrees can run tests at the same time.
#
#   scripts/swarm/test-db.sh up     start it (idempotent) and wait until ready
#   scripts/swarm/test-db.sh down   remove it (data lives in tmpfs, nothing kept)
set -euo pipefail

NAME=pocket-test-pg
PORT="${TEST_DB_PORT:-54339}"
IMAGE=postgres:18-alpine

case "${1:-}" in
  up)
    if [[ -z "$(docker ps -q -f "name=^${NAME}$")" ]]; then
      if [[ -n "$(docker ps -aq -f "name=^${NAME}$")" ]]; then
        docker start "$NAME" >/dev/null
      else
        docker run -d --name "$NAME" \
          -e POSTGRES_USER=pocket -e POSTGRES_PASSWORD=pocket -e POSTGRES_DB=pocket \
          -p "127.0.0.1:${PORT}:5432" --tmpfs /var/lib/postgresql \
          "$IMAGE" -c fsync=off -c synchronous_commit=off -c max_connections=300 >/dev/null
      fi
    fi
    for _ in $(seq 1 60); do
      if docker exec "$NAME" pg_isready -U pocket -d pocket -q 2>/dev/null; then
        echo "test db ready on 127.0.0.1:${PORT}"
        exit 0
      fi
      sleep 0.5
    done
    echo "test db did not become ready" >&2
    exit 1
    ;;
  down)
    docker rm -f "$NAME" >/dev/null 2>&1 || true
    ;;
  *)
    echo "usage: $0 up|down" >&2
    exit 2
    ;;
esac
