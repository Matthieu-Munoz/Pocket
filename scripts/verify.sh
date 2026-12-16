#!/usr/bin/env bash
# Local CI: the full set of checks to run before merging or deploying.
# GitHub Actions is not used for this project; this script is the CI.
#
#   pnpm verify            tokens, schema drift, lint, typecheck, tests, web
#                          build, E2E, mobile bundle
#   pnpm verify --docker   ...plus both production Docker images, migrated
#                          and started once against a throwaway Postgres
#
# The quick checks, the typecheck and the web build run first, one after the
# other. The slow ones then run side by side: E2E (its output shows live),
# unit tests, the Android bundle and, with --docker, the images. The others
# write to log files, shown when they fail; the first failure stops them all.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }

docker_mode=""
[[ "${1:-}" == "--docker" ]] && docker_mode=1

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

step "Motion catalogue, tracked UI decisions and generated previews"
pnpm motion:check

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

step "The stress run's pure parts (node --test scripts/stress)"
# The verdict, the screen reads and the run's plan (Phase 7, Task R3): the
# run itself needs the emulator and a server (the gate), these don't.
node --test scripts/stress

# Not beside E2E: these write apps/web/.next (`next typegen`, `next build`),
# which the E2E server may be running from.
step "Typecheck"
pnpm typecheck

step "Build web"
# E2E uses the same .next directory with a different kit build. A Turbo
# cache hit can leave chunks from that build beside the restored files.
# Let Next rebuild its production output before scanning the entire tree.
pnpm build --force

step "No dev door in the web's production build"
# As the Android bundle's check below (Phase 7, S3): the crypto self-test and
# its vectors' fixed test key, the example world and the E2E seeding
# (apps/web/src/local/seed.ts) are test-only; a string only they hold must be
# absent from what `next build` emits, client and server. The kit (/kit)
# stays: its page answers 404 in production (apps/web/src/app/kit/page.tsx).
web_dev_doors() {
  local marker found=""
  for marker in POCKET_SEED POCKET_SELFTEST POCKET_DEVPAIR POCKET_BENCH exampleWorld stateFromWorld recordsFromWorld sealedWorld "unwrap another epoch" 01080f161d242b32; do
    if grep -rqa "$marker" apps/web/.next/static apps/web/.next/server; then
      echo "Web production build holds dev-only code: $marker" >&2
      found=1
    fi
  done
  [[ -z "$found" ]]
}
web_dev_doors

step "Test database (Docker container pocket-test-pg)"
scripts/swarm/test-db.sh up

# --- The slow checks, side by side -----------------------------------------

android_bundle() {
  local out
  out="$(mktemp -d)"
  (cd apps/mobile && CI=1 EXPO_PUBLIC_POCKET_BENCH= npx expo export --platform android --output-dir "$out" >/dev/null)
  # The dev doors' pages and what they import are not in a release bundle
  # (apps/mobile/src/dev/pages.ts): a string only they hold must be absent.
  # The crypto self-test and its vectors, with their fixed test key, come
  # only through `@pocket/shared/crypto/{selftest,vectors}`: one of the
  # self-test's step names and the test key's first bytes mark them.
  local marker found=""
  for marker in POCKET_SEED POCKET_SELFTEST POCKET_DEVPAIR POCKET_BENCH exampleWorld stateFromWorld "unwrap another epoch" 01080f161d242b32; do
    if grep -rqa "$marker" "$out/_expo"; then
      echo "Release bundle holds dev-only code: $marker" >&2
      found=1
    fi
  done
  rm -rf "$out"
  [[ -z "$found" ]]
}

docker_images() {
  # Build from the committed tree (git archive), like the VPS does, so files
  # that exist only locally (untracked, ignored, empty dirs) can't hide bugs.
  step "Build production Docker images (from HEAD)"
  local tree
  tree="$(mktemp)"
  git archive HEAD >"$tree"
  docker build --target web -t pocket-web:verify - <"$tree"
  docker build --target migrate -t pocket-migrate:verify - <"$tree"
  rm -f "$tree"

  step "Migrate a throwaway Postgres and start the web image once"
  # Names carry the PID so concurrent runs (other worktrees) don't collide.
  smoke="pocket-verify-$$"
  smoke_down() {
    docker rm -f "$smoke-web" "$smoke-db" >/dev/null 2>&1 || true
    docker network rm "$smoke" >/dev/null 2>&1 || true
  }
  trap smoke_down EXIT
  trap 'exit 1' INT TERM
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
  for _ in $(seq 1 60); do
    if health="$(curl -fsS "http://127.0.0.1:$smoke_port/api/health" 2>/dev/null)"; then
      echo "$health"
      return 0
    fi
    sleep 0.5
  done
  docker logs "$smoke-web" >&2 || true
  echo "the web image never answered /api/health with 200" >&2
  return 1
}

logs="$(mktemp -d)"
names=() pids=() starts=() codes=()

# Each job gets its own process group (set -m while it starts), so stopping
# it stops everything it started: next dev, Chromium, Metro, docker build.
# Job control stays off otherwise, so Ctrl-C reaches this script's trap.
start_job() {
  local name="$1" fn="$2"
  set -m
  if [[ "$name" == "E2E" ]]; then
    ("$fn" 2>&1 </dev/null | tee "$logs/$name.log") &
  else
    ("$fn" >"$logs/$name.log" 2>&1 </dev/null) &
  fi
  set +m
  names+=("$name")
  pids+=("$!")
  starts+=("$SECONDS")
  codes+=("")
}

stop_jobs() {
  local pid
  for pid in "${pids[@]}"; do kill -TERM -- "-$pid" 2>/dev/null || true; done
}
trap 'stop_jobs; exit 130' INT TERM

e2e() { pnpm --filter @pocket/web e2e; }
unit_tests() { pnpm test; }
motion_tests() { pnpm motion:test; }

step "Side by side: E2E (shown live), offline motion previews, unit tests, Android bundle${docker_mode:+, Docker images}"
start_job "E2E" e2e
start_job "Motion documentation and offline previews" motion_tests
start_job "Unit and integration tests" unit_tests
start_job "Android bundle (Metro)" android_bundle
[[ -n "$docker_mode" ]] && start_job "Docker images + smoke test" docker_images

summary=()
failed=""
left="${#pids[@]}"
while ((left > 0)); do
  for i in "${!pids[@]}"; do
    [[ -n "${codes[$i]}" ]] && continue
    kill -0 "${pids[$i]}" 2>/dev/null && continue
    code=0
    wait "${pids[$i]}" || code=$?
    codes[$i]="$code"
    left=$((left - 1))
    took=$((SECONDS - starts[i]))
    if ((code == 0)); then
      line="$(printf '\033[1;32m✔\033[0m %-30s %4ds' "${names[$i]}" "$took")"
    elif [[ -n "$failed" ]]; then
      line="$(printf '\033[2m– %-30s %4ds (stopped)\033[0m' "${names[$i]}" "$took")"
    else
      line="$(printf '\033[1;31m✘\033[0m %-30s %4ds (exit %d)' "${names[$i]}" "$took" "$code")"
    fi
    summary+=("$line")
    printf '\n%s\n' "$line"
    if ((code != 0)) && [[ -z "$failed" ]]; then
      failed="$i"
      stop_jobs
    fi
  done
  ((left > 0)) && sleep 1
done
trap - INT TERM

printf '\n'
for line in "${summary[@]}"; do printf '%s\n' "$line"; done

if [[ -n "$failed" ]]; then
  name="${names[$failed]}"
  if [[ "$name" != "E2E" ]]; then
    printf '\n\033[1;31m%s failed; the end of its log:\033[0m\n' "$name"
    tail -n 200 "$logs/$name.log"
  fi
  printf '\nEvery log: %s\n' "$logs" >&2
  exit 1
fi
rm -rf "$logs"

printf '\n\033[1;32m✔ All checks passed\033[0m in %ds\n' "$SECONDS"
