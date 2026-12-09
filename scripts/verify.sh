#!/usr/bin/env bash
# Local CI: the full set of checks to run before merging or deploying.
# GitHub Actions is not used for this project; this script is the CI.
#
#   pnpm verify            tokens, schema drift, lint, typecheck, tests, web
#                          build, E2E, mobile bundle
#   pnpm verify --docker   ...plus both production Docker images, migrated
#                          and started once against a throwaway Postgres
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }

step "Install (frozen lockfile)"
pnpm install --frozen-lockfile

step "Design tokens match docs/design/tokens.json"
# pnpm tokens regenerates tokens.json's palettes, roles and group colors from
# palette.ts's inputs, then packages/tokens from tokens.json. A diff in
# either means a hand edit or a stale build (02-color § Regenerating: change
# an input and regenerate, never patch one role or one hex).
pnpm tokens
if ! git diff --exit-code -- packages/tokens docs/design/tokens.json ||
  [[ -n "$(git ls-files --others --exclude-standard -- packages/tokens)" ]]; then
  echo "tokens are stale or hand-edited: change palette.ts's inputs or tokens.json, run pnpm tokens and commit the result" >&2
  exit 1
fi

step "Schema matches the committed migrations (drizzle-kit generate)"
# Generate into a copy of packages/db/drizzle: a schema.ts change without its
# migration (pnpm db:generate) shows up as a new file there. drizzle-kit exits
# 0 even on errors, so only its "No schema changes" line counts as a pass. The
# copy sits inside packages/db because drizzle-kit only takes a relative --out.
drift="$(cd packages/db && mktemp -d .schema-drift.XXXXXX)"
trap 'rm -rf "packages/db/$drift"' EXIT
cp -R packages/db/drizzle/. "packages/db/$drift/"
drift_log="$(cd packages/db && pnpm exec drizzle-kit generate --dialect postgresql \
  --schema ./src/schema.ts --out "$drift" 2>&1)" || true
if ! grep -q "No schema changes" <<<"$drift_log" || ! diff -r packages/db/drizzle "packages/db/$drift" >/dev/null; then
  echo "$drift_log" >&2
  echo "packages/db/src/schema.ts and packages/db/drizzle/ differ: run pnpm db:generate and commit the migration" >&2
  exit 1
fi
rm -rf "packages/db/$drift"
trap - EXIT

step "No source file is gitignored"
# A .gitignore pattern can catch source by accident (*.apk once hid the
# app/pocket.apk/ route): it builds here but never reaches the VPS.
if ignored="$(git ls-files --others --ignored --exclude-standard --directory -- apps packages | grep '/src/')"; then
  echo "Ignored by .gitignore, so never committed or deployed:" >&2
  echo "$ignored" >&2
  exit 1
fi

step "No two source modules differ only in case"
# macOS disks ignore case, so ./Tooltip can resolve to tooltip.ts there and to
# Tooltip.tsx on Linux: one build breaks, the other doesn't.
if clash="$(git ls-files -- 'apps/*/src/*' 'packages/*/src/*' | sed -E 's/\.(test\.)?[jt]sx?$//' | sort -u | tr '[:upper:]' '[:lower:]' | sort | uniq -d)" && [[ -n "$clash" ]]; then
  echo "Module paths that differ only in case:" >&2
  echo "$clash" >&2
  exit 1
fi

step "Lint and format check (Biome)"
pnpm lint

step "Typecheck"
pnpm typecheck

step "Test database (Docker container pocket-test-pg)"
scripts/swarm/test-db.sh up

step "Unit and integration tests"
pnpm test

step "Build web"
pnpm build

step "End-to-end tests (Playwright, a fresh test database)"
pnpm --filter @pocket/web e2e

step "Bundle Android app (Metro)"
out="$(mktemp -d)"
(cd apps/mobile && CI=1 npx expo export --platform android --output-dir "$out" >/dev/null)
rm -rf "$out"

if [[ "${1:-}" == "--docker" ]]; then
  # Build from the committed tree (git archive), like the VPS does, so files
  # that exist only locally (untracked, ignored, empty dirs) can't hide bugs.
  step "Build production Docker images (from HEAD)"
  git archive HEAD | docker build --target web -t pocket-web:verify -
  git archive HEAD | docker build --target migrate -t pocket-migrate:verify -

  step "Migrate a throwaway Postgres and start the web image once"
  # Names carry the PID so concurrent runs (other worktrees) don't collide.
  smoke="pocket-verify-$$"
  smoke_down() {
    docker rm -f "$smoke-web" "$smoke-db" >/dev/null 2>&1 || true
    docker network rm "$smoke" >/dev/null 2>&1 || true
  }
  trap smoke_down EXIT
  docker network create "$smoke" >/dev/null
  docker run -d --name "$smoke-db" --network "$smoke" --tmpfs /var/lib/postgresql \
    -e POSTGRES_USER=pocket -e POSTGRES_PASSWORD=pocket -e POSTGRES_DB=pocket \
    postgres:18-alpine >/dev/null
  # -h 127.0.0.1: TCP only answers once the init scripts are done (the socket
  # answers during init, then the server restarts).
  for _ in $(seq 1 60); do
    docker exec "$smoke-db" pg_isready -h 127.0.0.1 -U pocket -d pocket -q 2>/dev/null && break
    sleep 0.5
  done
  smoke_url="postgres://pocket:pocket@$smoke-db:5432/pocket"
  docker run --rm --network "$smoke" -e DATABASE_URL="$smoke_url" pocket-migrate:verify
  docker run -d --name "$smoke-web" --network "$smoke" -e DATABASE_URL="$smoke_url" \
    -p 127.0.0.1::3000 pocket-web:verify >/dev/null
  smoke_port="$(docker port "$smoke-web" 3000/tcp | head -1 | sed 's/.*://')"
  healthy=""
  for _ in $(seq 1 60); do
    if health="$(curl -fsS "http://127.0.0.1:$smoke_port/api/health" 2>/dev/null)"; then
      healthy=1
      break
    fi
    sleep 0.5
  done
  if [[ -z "$healthy" ]]; then
    docker logs "$smoke-web" >&2 || true
    echo "the web image never answered /api/health with 200" >&2
    exit 1
  fi
  echo "$health"
  smoke_down
  trap - EXIT
fi

printf '\n\033[1;32m✔ All checks passed\033[0m\n'
