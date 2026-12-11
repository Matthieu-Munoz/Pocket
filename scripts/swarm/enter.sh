#!/usr/bin/env bash
# Set up the isolated worktree a pocket-wave agent runs in, in one call.
# Run it from that worktree (the agent's working directory), by the main checkout's path:
#
#   bash "<repo>/scripts/swarm/enter.sh" <phase> <lane> <start-ref>
#
# Moves the worktree onto phase-<phase>, or <round>-round for a named round (isolated worktrees are cut from main), merges
# <start-ref> (p<phase>/<lane>, or the branch of the lane's last report in a fix round),
# copies the lane's env from .claude/worktrees/<lane> (its database and web port, made by
# lane.sh new), links graphify-out and installs. Prints a few lines; full logs stay on disk.
# Run again after a resume: a worktree that already holds both refs is left as it is,
# so committed work is never reset away.
set -euo pipefail

main() {
  local phase=${1:-} lane=${2:-} start=${3:-}
  [[ ("$phase" =~ ^[0-9]+$ || "$phase" =~ ^[a-z][a-z-]*$) && -n "$lane" && -n "$start" ]] || {
    echo "usage: enter.sh <phase|round> <lane> <start-ref>" >&2
    exit 2
  }
  # A phase number moves onto phase-N; a named round (audit) onto audit-round.
  local wt root base log
  # The round lf is local-first's: base local-first.
  if [[ "$phase" =~ ^[0-9]+$ ]]; then base="phase-$phase"; elif [[ "$phase" == lf ]]; then base="local-first"; else base="$phase-round"; fi
  wt="$(git rev-parse --show-toplevel)"
  root="$(cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")" && pwd)"
  local lanedir="$root/.claude/worktrees/$lane"
  log="$(git rev-parse --absolute-git-dir)/pocket-enter.log"

  if [[ ! -d "$lanedir" ]]; then
    echo "BLOCKED: lane worktree $lanedir does not exist (the orchestrator runs scripts/swarm/lane.sh new $phase $lane)"
    exit 3
  fi
  if [[ "$wt" == "$root" || "$wt" == "$lanedir" ]]; then
    echo "enter.sh: run this from your own isolated worktree, not $wt" >&2
    exit 2
  fi

  if git -C "$wt" merge-base --is-ancestor "$base" HEAD && git -C "$wt" merge-base --is-ancestor "$start" HEAD; then
    echo "already set up: HEAD holds $base and $start"
  else
    git -C "$wt" reset -q --keep "$base"
    if ! git -C "$wt" merge -q --no-edit "$start" >"$log" 2>&1; then
      echo "enter.sh: merging $start into $base conflicts; resolve it, commit, then run enter.sh again:"
      git -C "$wt" diff --name-only --diff-filter=U
      exit 1
    fi
  fi

  cp "$lanedir/.env" "$wt/.env"
  cp "$lanedir/apps/web/.env.local" "$wt/apps/web/.env.local"
  cp "$lanedir/apps/mobile/.env" "$wt/apps/mobile/.env"
  [[ -e "$wt/graphify-out" ]] || ln -s "$root/graphify-out" "$wt/graphify-out"

  if ! (cd "$wt" && pnpm install --frozen-lockfile >>"$log" 2>&1); then
    echo "enter.sh: pnpm install failed; last lines of $log:"
    tail -n 25 "$log"
    exit 1
  fi

  echo "worktree  $wt"
  echo "branch    $(git -C "$wt" branch --show-current)  (commit here; report it)"
  echo "head      $(git -C "$wt" log -1 --format='%h %s')"
  echo "web port  $(sed -n 's/^WEB_PORT=//p' "$wt/.env")"
}

# Wrapped in main and run whole: git reset can rewrite this very file in a worktree that runs it.
main "$@"
exit
