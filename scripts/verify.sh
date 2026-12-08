#!/usr/bin/env bash
# Local CI: the full set of checks to run before merging or deploying.
# GitHub Actions is not used for this project; this script is the CI.
#
#   pnpm verify            lint, typecheck, tests, web build, E2E, mobile bundle
#   pnpm verify --docker   ...plus building both production Docker images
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
fi

printf '\n\033[1;32m✔ All checks passed\033[0m\n'
