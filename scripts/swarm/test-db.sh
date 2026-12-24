#!/usr/bin/env bash
# The shared Postgres used by integration tests. Each test file creates its
# own throwaway database in it (packages/db/src/testing.ts), so any number of
# lanes and worktrees can run tests at the same time.
#
#   scripts/swarm/test-db.sh up     start it (idempotent) and wait until ready
#   scripts/swarm/test-db.sh down   remove it (data lives in tmpfs, nothing kept)
#
# TEST_DB_PORT (default 54339) moves it; testing.ts reads the same variable.
set -euo pipefail

NAME=pocket-test-pg
PORT="${TEST_DB_PORT:-54339}"
# Same digest as docker-compose.yml.
IMAGE=postgres:18-alpine@sha256:160c9d77c84f677c94b26bd4756374f9e5a482a2d225b727776e4d8ad864bf58

case "${1:-}" in
  up)
    # Several lanes may run `up` at once: whichever creates the container
    # wins, the others find it existing or starting and just wait for it.
    exists() { [[ -n "$(docker ps -aq -f "name=^${NAME}$")" ]]; }
    if [[ -z "$(docker ps -q -f "name=^${NAME}$")" ]]; then
      if ! exists; then
        if ! err="$(docker run -d --name "$NAME" \
          -e POSTGRES_USER=pocket -e POSTGRES_PASSWORD=pocket -e POSTGRES_DB=pocket \
          -p "127.0.0.1:${PORT}:5432" --tmpfs /var/lib/postgresql \
          "$IMAGE" -c fsync=off -c synchronous_commit=off -c max_connections=300 2>&1 >/dev/null)"; then
          if [[ "$err" == *"is already in use by container"* ]]; then
            : # another `up` created it first: wait for that one below
          else
            # A failed run (the port is taken, say) can leave a Created
            # container that would block every later `up`.
            docker rm -f "$NAME" >/dev/null 2>&1 || true
            echo "could not start $NAME on 127.0.0.1:${PORT}:" >&2
            echo "$err" >&2
            exit 1
          fi
        fi
      fi
      if [[ -z "$(docker ps -q -f "name=^${NAME}$")" ]]; then
        # Stopped, or created by a concurrent `up` and not running yet.
        # "already started" from a racing start is fine; anything else shows.
        if ! err="$(docker start "$NAME" 2>&1 >/dev/null)"; then
          [[ -n "$(docker ps -q -f "name=^${NAME}$")" ]] || {
            echo "could not start $NAME:" >&2
            echo "$err" >&2
            exit 1
          }
        fi
      fi
    fi
    published="$(docker port "$NAME" 5432/tcp 2>/dev/null | head -1 | sed 's/.*://')"
    if [[ -n "$published" && "$published" != "$PORT" ]]; then
      echo "warning: $NAME publishes port $published, not TEST_DB_PORT=$PORT; tests will look on $PORT (test-db.sh down, then up, to move it)" >&2
    fi
    # -h 127.0.0.1: wait on TCP. During the first start the entrypoint runs a
    # temporary server on the socket only, which pg_isready would accept just
    # before it restarts.
    for _ in $(seq 1 60); do
      if docker exec "$NAME" pg_isready -h 127.0.0.1 -U pocket -d pocket -q 2>/dev/null; then
        echo "test db ready on 127.0.0.1:${published:-$PORT}"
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
