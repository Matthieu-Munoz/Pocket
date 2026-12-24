#!/usr/bin/env bash
# Lane worktrees for the swarm (docs/superpowers/plans/2026-12-08-v1-roadmap.md §3).
# Each lane gets its own git worktree, branch, dev database and web port.
# The pocket-wave workflow's agents don't write here: each runs in an isolated
# worktree of its own, and scripts/swarm/enter.sh starts it from p<phase>/<lane>
# with this worktree's .env, apps/web/.env.local and apps/mobile/.env.
#
#   scripts/swarm/lane.sh new <phase> <lane>   worktree .claude/worktrees/<lane> on p<phase>/<lane>
#   scripts/swarm/lane.sh new <round> <lane>   a named round (audit): <round>/<lane> from <round>-round
#   scripts/swarm/lane.sh rm <lane>            drop its database and remove the worktree (branch kept)
#   scripts/swarm/lane.sh ls                   list lane worktrees with their branch, database and port
set -euo pipefail

# The main checkout, even when called from inside a lane worktree.
ROOT="$(cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")" && pwd)"
TREES="$ROOT/.claude/worktrees"
COMPOSE=(docker compose -f "$ROOT/docker-compose.yml")

die() { echo "lane.sh: $*" >&2; exit 1; }

check_lane() {
  [[ "$1" =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "lane name must match ^[a-z0-9][a-z0-9-]*\$ (got '$1')"
}

db_name() { echo "pocket_${1//-/_}"; }

dev_db_up() {
  "${COMPOSE[@]}" up -d db >/dev/null
  for _ in $(seq 1 60); do
    # -h 127.0.0.1: TCP, which only answers once the first-start init is done.
    "${COMPOSE[@]}" exec -T db pg_isready -h 127.0.0.1 -U pocket -d pocket -q 2>/dev/null && return 0
    sleep 0.5
  done
  die "dev database did not become ready"
}

psql_dev() { "${COMPOSE[@]}" exec -T db psql -U pocket -d pocket -v ON_ERROR_STOP=1 -qAt "$@"; }

port_taken() {
  local p=$1
  lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1 && return 0
  grep -qs "^WEB_PORT=$p\$" "$TREES"/*/.env && return 0
  return 1
}

free_port() {
  local p=3001
  while port_taken "$p"; do p=$((p + 1)); done
  echo "$p"
}

# Choose a port and write it to the lane's .env at once, under a lock, so two
# `new` running in parallel never pick the same one.
reserve_port() {
  local dir=$1 lock="$TREES/.port.lock" p owned=0
  for _ in $(seq 1 100); do
    if mkdir "$lock" 2>/dev/null; then
      owned=1
      break
    fi
    sleep 0.1
  done
  [[ $owned == 1 ]] || die "could not take $lock (remove it if no lane.sh is running)"
  # Runs in a subshell ($(reserve_port …)): these traps are its own. Ctrl-C or
  # a failure between mkdir and rmdir still frees the lock.
  # The path is expanded now: `lock` is local and gone when the trap runs.
  trap "rmdir $(printf '%q' "$lock") 2>/dev/null || true" EXIT
  trap 'exit 130' INT TERM
  p="$(free_port)"
  printf 'WEB_PORT=%s\n' "$p" >"$dir/.env"
  rmdir "$lock"
  trap - EXIT INT TERM
  echo "$p"
}

write_env() {
  local dir=$1 url=$2 port=$3
  local body
  body="$(sed "s#^DATABASE_URL=.*#DATABASE_URL=$url#" "$ROOT/.env.example")"
  printf '%s\nWEB_PORT=%s\n' "$body" "$port" >"$dir/.env"
  printf '%s\nWEB_PORT=%s\n' "$body" "$port" >"$dir/apps/web/.env.local"
  [[ -f "$dir/apps/mobile/.env" ]] || cp "$ROOT/apps/mobile/.env.example" "$dir/apps/mobile/.env"
}

NEW_DIR="" NEW_BRANCH="" NEW_MADE_BRANCH=0 NEW_DB="" NEW_MADE_DB=0
cleanup_new() {
  local status=$?
  [[ $status == 0 || -z "$NEW_DIR" ]] && return
  echo "lane.sh: new failed; removing the half-made worktree $NEW_DIR" >&2
  git -C "$ROOT" worktree remove --force "$NEW_DIR" 2>/dev/null || rm -rf "$NEW_DIR"
  git -C "$ROOT" worktree prune
  if [[ $NEW_MADE_DB == 1 ]]; then
    psql_dev -c "drop database if exists \"$NEW_DB\" with (force)" ||
      echo "lane.sh: could not drop database $NEW_DB; drop it by hand" >&2
  fi
  if [[ $NEW_MADE_BRANCH == 1 ]]; then
    git -C "$ROOT" branch -q -D "$NEW_BRANCH" 2>/dev/null || true
  fi
  exit "$status"
}

cmd_new() {
  local phase=${1:-} lane=${2:-}
  local base branch
  # A phase number (6: phase-6, p6/<lane>) or a named round (audit: audit-round, audit/<lane>).
  # The round lf is local-first's: base local-first, lane branches lf/<lane>.
  if [[ "$phase" =~ ^[0-9]+$ ]]; then
    base="phase-$phase" branch="p$phase/$lane"
  elif [[ "$phase" == lf ]]; then
    base="local-first" branch="lf/$lane"
  elif [[ "$phase" =~ ^[a-z][a-z-]*$ ]]; then
    base="$phase-round" branch="$phase/$lane"
  else
    die "usage: lane.sh new <phase|round> <lane>"
  fi
  check_lane "$lane"
  local dir="$TREES/$lane" db
  db="$(db_name "$lane")"
  [[ -e "$dir" ]] && die "$dir already exists"
  git -C "$ROOT" rev-parse --verify -q "$base" >/dev/null || die "base branch $base does not exist"

  mkdir -p "$TREES"
  local made_branch=0
  if git -C "$ROOT" rev-parse --verify -q "$branch" >/dev/null; then
    git -C "$ROOT" worktree add -q "$dir" "$branch"
  else
    git -C "$ROOT" worktree add -q -b "$branch" "$dir" "$base"
    made_branch=1
  fi
  # From here on, a failure removes the half-made worktree (and the branch if
  # this run created it), so the next `new` starts clean.
  NEW_DIR="$dir" NEW_BRANCH="$branch" NEW_MADE_BRANCH="$made_branch" NEW_DB="$db"
  trap cleanup_new EXIT
  trap 'exit 130' INT TERM

  local port
  port="$(reserve_port "$dir")"

  dev_db_up
  if [[ -z "$(psql_dev -c "select 1 from pg_database where datname = '$db'")" ]]; then
    psql_dev -c "create database \"$db\""
    NEW_MADE_DB=1
  fi

  # The graphify knowledge graph lives in the main checkout (gitignored, kept
  # current by its post-commit hook); lanes query it through a symlink.
  if [[ -d "$ROOT/graphify-out" && ! -e "$dir/graphify-out" ]]; then
    ln -s "$ROOT/graphify-out" "$dir/graphify-out"
  fi

  write_env "$dir" "postgres://pocket:pocket@localhost:54329/$db" "$port"

  (cd "$dir" && pnpm install --frozen-lockfile --silent)
  (cd "$dir" && pnpm db:migrate >/dev/null)
  if (cd "$dir" && node -e 'process.exit(require("./package.json").scripts["db:seed"] ? 0 : 1)'); then
    (cd "$dir" && pnpm db:seed >/dev/null)
  fi

  trap - EXIT INT TERM
  echo "lane $lane ready"
  echo "  worktree  $dir"
  echo "  branch    $branch"
  echo "  database  $db"
  echo "  web port  $port   (pnpm --filter @pocket/web exec next dev --hostname 127.0.0.1 --port $port)"
}

cmd_rm() {
  local lane=${1:-}
  check_lane "$lane"
  local dir="$TREES/$lane" db
  db="$(db_name "$lane")"
  if ! "${COMPOSE[@]}" ps -q db 2>/dev/null | grep -q .; then
    echo "lane.sh: the dev database is not running, so $db was not dropped (pnpm db:up, then lane.sh rm $lane again)" >&2
  elif ! psql_dev -c "drop database if exists \"$db\" with (force)"; then
    echo "lane.sh: could not drop database $db; drop it by hand" >&2
  fi
  if [[ -e "$dir" ]]; then
    git -C "$ROOT" worktree remove --force "$dir"
  fi
  echo "lane $lane removed (branch kept)"
}

cmd_ls() {
  shopt -s nullglob
  local found=0
  for dir in "$TREES"/*/; do
    dir="${dir%/}"
    local lane branch port
    lane="$(basename "$dir")"
    branch="$(git -C "$dir" branch --show-current 2>/dev/null || echo '?')"
    port="$(sed -n 's/^WEB_PORT=//p' "$dir/.env" 2>/dev/null)"
    printf '%-24s %-32s %-28s %s\n' "$lane" "$branch" "$(db_name "$lane")" "${port:-?}"
    found=1
  done
  [[ $found == 1 ]] || echo "no lanes"
}

case "${1:-}" in
  new) shift; cmd_new "$@" ;;
  rm) shift; cmd_rm "$@" ;;
  ls) cmd_ls ;;
  *) die "usage: lane.sh new <phase> <lane> | rm <lane> | ls" ;;
esac
