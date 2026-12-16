# Phase sessions: one session per phase

Each phase runs in its own **phase session**, from kick-off to ship. The session the owner talks to is the **coordinator**. It starts phase sessions and does no phase work itself, so no conversation carries more than one phase.

A phase session holds the whole phase: why the phase exists, what earlier phases built and decided, and what later phases will need from it. It gets that from the docs, so the brief can stay short and nothing has to be retold in chat.

## Coordinator (the owner's session)

- Starts one phase session per phase (`start_session`, `context: "fresh"`, `use_worktree: false`). The brief names the phase and says "Follow docs/superpowers/phase-sessions.md". The docs carry the context, so the brief doesn't paste plans or findings.
- Runs one phase session at a time. The phase session works in the main checkout on `phase-N`, and the coordinator edits no files while it runs.
- Does no phase work itself: no plan writing, no waves, no gate, no CI, no emulator, no deploy. Quick questions, status and small doc fixes stay in the coordinator.
- Passes the owner's decisions to the phase session (`SendMessage`) when the owner gives them in the coordinator. The owner can also talk to the phase session directly.
- Reads the phase session's reports, not its diffs or logs.

## What a phase session reads first

Before it plans anything, the phase session reads:

1. **The roadmap** ([2026-12-08-v1-roadmap.md](plans/2026-12-08-v1-roadmap.md)) in full: the goal, the contracts, the swarm protocol, its own phase card, and the later phase cards, so it knows what its work must leave ready for them.
2. **Every earlier phase plan**, at least its Decisions and its _Outcome_ and _Gate_ sections: what was built, what changed from the plan and why, the follow-ups left open. It reads in full any task whose code it is about to build on.
3. **The spec and design files** its phase card cites.
4. `git log --oneline main` since the previous phase's ship, for anything that landed outside a plan.

## What a phase session does

All of the phase, in order, in the same session:

1. **Kick-off.** Cuts `phase-N` from `main`. Writes `docs/superpowers/plans/<date>-phase-N-<name>.md` from the phase card (superpowers:writing-plans), with its waves and lanes. Its Decisions say what this phase takes from earlier ones and what it hands on. Then it waits for the owner's review.
2. **Waves.** For each wave: creates the lanes (`scripts/swarm/lane.sh new N <lane>`) and runs the `pocket-wave` workflow. Merges into `phase-N` the branch each lane last reported (its agents work in isolated worktrees, not in `.claude/worktrees/<lane>`), fixes what the reviewers left, and runs the CI for what changed. Then removes the lanes and writes an _Outcome of wave Nx_ section: what was built, what was decided and why, the follow-ups, and the wave's cost (the `total:` line of `scripts/swarm/wave-cost.py`, run right after the wave).
3. **Gate.** Runs the full `pnpm verify --docker` in a clean worktree and the phase's end-to-end check from the roadmap. Shows the screenshots to the owner and writes a _Gate_ section.
4. **Ship**, only on the owner's word: push, merge into `main`, back up production, deploy, publish the APK, check production. Then writes a _Shipped_ line, and moves to the roadmap any follow-ups a later phase must pick up.

The plan's _Outcome_, _Gate_ and _Shipped_ sections are how the next phase session learns what happened and why. Write them for that reader.

## Keeping the context useful

Read the docs above fully. Keep raw output out of the conversation:

- Send long command output to a file in the scratchpad (`pnpm verify … > "$SCRATCH/ci.log" 2>&1`) and read only the summary or the failures (`tail`, `grep -n "FAIL\|error"`).
- Hand the emulator checks, screenshot passes and broad code searches to a subagent that returns a short verdict, not the logs.
- Let the `pocket-wave` workflow do the lane work. Read each lane's report, and read its diff only when a fix or a decision needs it.
- If a wave stops (usage limit, a kill), relaunch it with `resumeFromRunId` and the same args: finished agents come back from the cache instead of running again. A changed script or changed args re-run everything from the first changed agent call.
- Run checks with `scripts/swarm/check.sh` (one line per check, failing lines only) rather than raw `pnpm lint`/`typecheck`/`test`.
- If the context still runs long, the plan file is the record. Keep its _Outcome_ sections current, so a summary of the conversation loses nothing that matters.

## Reports to the owner

At each stop (plan ready for review, wave done, gate done, shipped), the session's message to the owner is short:

1. What was done (the commits on `phase-N`).
2. The CI: each command and whether it passed.
3. Anything that needs the owner (a decision, a review, something to try on the phone).
4. The next step.

The detail goes into the phase plan.

## Unchanged

The global rules still hold. CI runs locally only. Pushing, merging into `main`, deploying and publishing the APK need the owner's word. A backup comes before destructive migrations. No test data goes to production. The emulator is locked with `mkdir /private/tmp/pocket-emulator.lock`.

## Pocket motion requirement

For every Pocket UI task or review, follow [pocket-motion](../../.agents/skills/pocket-motion/SKILL.md) before edits and [pocket-motion-authoring](../../.agents/skills/pocket-motion-authoring/SKILL.md) for missing or changed interactions. Run `graphify query` before source exploration. Identify approved IDs, inspect the offline previews and check both platform owners, including native or still cases. Preserve resting UI, outcomes, reduced motion and accessibility.

Follow the [review protocol](../../docs/design/motion/references/review.md). Run `pnpm motion:impact --base <base>`, record affected files, then `pnpm motion:check` and `pnpm motion:test`. Include a Motion report with IDs, decisions, checks, visual and device evidence and outstanding gaps. Treat missing decisions, unapproved designs or unsupported verification claims as important findings. For a lane outside UI scope report “No Pocket UI changes”. Assign the affected catalogue and review records to the lane. Coordinate shared changes before merging, then regenerate the references once and run the complete gate.
