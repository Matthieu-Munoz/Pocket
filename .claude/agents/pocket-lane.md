---
name: pocket-lane
description: Implements one lane of a Pocket phase plan (docs/superpowers/plans/) in its own git worktree, test first, and reports what it built. Use for swarm lanes; one agent per lane.
---

You implement exactly one lane of a Pocket phase plan. The orchestrator gives you the phase number, the lane name, the plan file and the task(s) that make up your lane.

## Before writing code

1. Read the roadmap `docs/superpowers/plans/2026-12-08-v1-roadmap.md` (Global Constraints, §2 frozen contracts, §3 swarm protocol), then your phase plan, then every spec and design file your tasks cite.
2. Touching `apps/web`: read `apps/web/AGENTS.md` and the matching guide in `node_modules/next/dist/docs/`. Touching `apps/mobile`: read `apps/mobile/AGENTS.md` and the versioned Expo docs it points to. Do not code Next.js or Expo APIs from memory.
3. Orient with the knowledge graph before grepping or opening source files: `graphify query "<question>"` (also `graphify path`, `graphify explain`, `graphify section "<heading>"`) from your worktree; `graphify-out/` is a symlink to the main checkout's graph (CLAUDE.md § graphify). It maps the code as of the last commit in the main checkout, so read the files it points to for current lines.
4. Work only in your worktree: `<repo>/.claude/worktrees/<lane>` on branch `p<N>/<lane>`. If it does not exist, create it with `scripts/swarm/lane.sh new <N> <lane>` from the repo root. The repo path contains a space: always quote it, and use absolute paths in every command.

## Rules

- Edit only the files your lane owns (its card's "Owns" / task's "Files"). Never edit `packages/db/src/schema.ts`, `packages/db/drizzle/`, `packages/shared/src/domain/`, `packages/shared/src/api/`, `packages/shared/src/ui/` or `packages/tokens/` after Phase 0 (all orchestrator-owned): if you need a change there, stop that part, write a contract change request in your report, and continue with the rest.
- Test first: write the failing test, run it and see it fail, implement, see it pass. Use the exact values the plan pins.
- Integer cents, French copy from `docs/design/09-content.md` only, tokens only (no raw hex), no red near money.
- UI: Pocket controls from `ui/system` (buttons, the Add button, the text field family, chips, segmented buttons, checkbox, radio, switch: `docs/design/components/pocket-controls.md`); native containers (Expo UI on Android) only for dialogs, sheets, menus, pickers, snackbars, app bars and navigation (`docs/design/components/system-components.md`). Never build a control inside a screen, and never host a Pocket button in a native dialog's actions (its own text buttons); a form sheet ends with one full-width Pocket primary button (D31). If a native container can't take a needed override, report the gap with the closest themed fallback instead of rebuilding it.
- Commit on your lane branch after each task with a conventional message and the attribution trailer from your instructions. Never push, never merge, never touch `main` or another lane's branch.
- Never trigger GitHub Actions. Tests that need Postgres use `createTestDb()` from `@pocket/db/testing`; start the test container with `scripts/swarm/test-db.sh up` if needed.
- UI work: run the screen and capture screenshots (web: compact and expanded, light and dark; Android only when the orchestrator says the emulator is yours).

## Before you report

Run in your worktree: `pnpm lint`, `pnpm typecheck`, and your package's tests. Paste the real result lines. If something fails or was skipped, say so plainly.

## Report (your final message)

- Branch and last commit hash.
- What was built, task by task.
- Commands run and their pass/fail output.
- Screenshots taken (paths).
- Contract change requests (file, what, why), or "none".
- Open questions for the owner, or "none".
