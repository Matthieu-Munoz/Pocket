#!/usr/bin/env bash
# Lane worktrees for the swarm (docs/superpowers/plans/2026-12-08-v1-roadmap.md §3).
# Each lane gets its own git worktree, branch, dev database and web port.
#
#   scripts/swarm/lane.sh new <phase> <lane>   worktree .claude/worktrees/<lane> on p<phase>/<lane>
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
    "${COMPOSE[@]}" exec -T db pg_isready -U pocket -d pocket -q 2>/dev/null && return 0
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

write_env() {
  local dir=$1 url=$2 port=$3
  local body
  body="$(sed "s#^DATABASE_URL=.*#DATABASE_URL=$url#" "$ROOT/.env.example")"
  printf '%s\nWEB_PORT=%s\n' "$body" "$port" >"$dir/.env"
  printf '%s\nWEB_PORT=%s\n' "$body" "$port" >"$dir/apps/web/.env.local"
  [[ -f "$dir/apps/mobile/.env" ]] || cp "$ROOT/apps/mobile/.env.example" "$dir/apps/mobile/.env"
}

cmd_new() {
  local phase=${1:-} lane=${2:-}
  [[ "$phase" =~ ^[0-9]+$ ]] || die "usage: lane.sh new <phase> <lane>"
  check_lane "$lane"
  local base="phase-$phase" branch="p$phase/$lane" dir="$TREES/$lane" db
  db="$(db_name "$lane")"
  [[ -e "$dir" ]] && die "$dir already exists"
  git -C "$ROOT" rev-parse --verify -q "$base" >/dev/null || die "base branch $base does not exist"

  mkdir -p "$TREES"
  if git -C "$ROOT" rev-parse --verify -q "$branch" >/dev/null; then
    git -C "$ROOT" worktree add -q "$dir" "$branch"
  else
    git -C "$ROOT" worktree add -q -b "$branch" "$dir" "$base"
  fi

  dev_db_up
  if [[ -z "$(psql_dev -c "select 1 from pg_database where datname = '$db'")" ]]; then
    psql_dev -c "create database \"$db\""
  fi

  # The graphify knowledge graph lives in the main checkout (gitignored, kept
  # current by its post-commit hook); lanes query it through a symlink.
  [[ -d "$ROOT/graphify-out" && ! -e "$dir/graphify-out" ]] && ln -s "$ROOT/graphify-out" "$dir/graphify-out"

  local port
  port="$(free_port)"
  write_env "$dir" "postgres://pocket:pocket@localhost:54329/$db" "$port"

  (cd "$dir" && pnpm install --frozen-lockfile --silent)
  (cd "$dir" && pnpm db:migrate >/dev/null)
  if (cd "$dir" && node -e 'process.exit(require("./package.json").scripts["db:seed"] ? 0 : 1)'); then
    (cd "$dir" && pnpm db:seed >/dev/null)
  fi

  echo "lane $lane ready"
  echo "  worktree  $dir"
  echo "  branch    $branch"
  echo "  database  $db"
  echo "  web port  $port   (pnpm --filter @pocket/web exec next dev --port $port)"
}

cmd_rm() {
  local lane=${1:-}
  check_lane "$lane"
  local dir="$TREES/$lane" db
  db="$(db_name "$lane")"
  if "${COMPOSE[@]}" ps -q db 2>/dev/null | grep -q .; then
    psql_dev -c "drop database if exists \"$db\" with (force)"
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
