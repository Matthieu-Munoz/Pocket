#!/usr/bin/env bash
# Lint, typecheck and tests for the worktree you run it in, with a short report:
# one line per check, and only the failing lines when a check fails. The full
# logs stay on disk (path printed), so a pass costs a few lines of context.
#
#   scripts/swarm/check.sh                 lint + typecheck + tests, every package
#   scripts/swarm/check.sh web shared      typecheck + tests of those packages only
#                                          (web mobile shared db tokens); lint is always whole-repo
#
# Exit status 1 if any check failed. Not a replacement for `pnpm verify` (the full CI).
set -uo pipefail

wt="$(git rev-parse --show-toplevel)" || exit 2
cd "$wt"
logs="$(git rev-parse --absolute-git-dir)/pocket-check"
mkdir -p "$logs"

filters=()
for p in "$@"; do
  case "$p" in
    web | mobile | shared | db | tokens) filters+=("--filter=@pocket/$p") ;;
    *) echo "check.sh: unknown package '$p' (web mobile shared db tokens)" >&2; exit 2 ;;
  esac
done

# Lines worth showing from a failing log: compiler errors, failed tests, assertion diffs.
failing_lines() {
  sed -E 's/\x1b\[[0-9;]*m//g' "$1" |
    grep -E 'error TS[0-9]+|error:|Error:|✗|×|FAIL|AssertionError|Expected|Received|expected .* to|^ *[-+] |lint/|━━' |
    grep -vE 'ERR_PNPM_RECURSIVE|ELIFECYCLE|Command failed with exit code|turbo.*failed' |
    awk '!seen[$0]++' | head -n 40
}

status=0
run() {
  local name=$1; shift
  local log="$logs/$name.log" t0=$SECONDS
  if "$@" >"$log" 2>&1; then
    local extra=""
    if [[ $name == tests ]]; then
      # vitest, behind turbo's prefix: "@pocket/x:test:       Tests  815 passed | 19 todo (834)"
      extra="$(sed -E 's/\x1b\[[0-9;]*m//g' "$log" | grep -E ':test: +Tests +[0-9]' |
        awk '{for (i = 2; i <= NF; i++) if ($i ~ /^(passed|skipped|todo)$/) s[$i] += $(i - 1)}
             END {printf "tests:"; for (k in s) printf " %d %s", s[k], k}')"
    fi
    printf '%-10s PASS  %3ss  %s\n' "$name" $((SECONDS - t0)) "$extra"
  else
    status=1
    printf '%-10s FAIL  %3ss  log: %s\n' "$name" $((SECONDS - t0)) "$log"
    failing_lines "$log" | sed 's/^/    /'
  fi
}

run motion pnpm motion:check
run lint pnpm lint
run typecheck pnpm exec turbo run typecheck --output-logs=errors-only "${filters[@]+"${filters[@]}"}"
run tests pnpm exec turbo run test --output-logs=full "${filters[@]+"${filters[@]}"}"
echo "commit $(git log -1 --format=%h)$([[ -n "$(git status --porcelain)" ]] && echo ' + uncommitted changes')"
exit $status
