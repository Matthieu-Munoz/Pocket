# Required motion review

Use `pnpm motion:impact --base main`, substituting the actual phase or lane base. This reports committed work since the merge base plus the working tree and untracked sources. Without a base it reports unrecorded surface revisions. `--require-evidence` enforces the receipts. `pnpm motion:check` always checks the whole tree even on a clean checkout.

## Before editing

Find the approved IDs and inspect both modes. Keep both platforms in the review, even for an intentional platform exception. Register a missing interaction first. Keep native surfaces native. Preserve layout, workflow and the actual formula.

## After editing

Run the relevant component tests, compare resting frames and inspect movement. Record the applicable decision for each affected source file in the same commit. A receipt records consultation and evidence. It does not award verified status.

```sh
pnpm motion:impact --base main
pnpm motion:record --decision reuse --ids controls.result.update \
  --reason "Preserve the quiet computed fade and pause" \
  --evidence "ResultStrip tests and review notes in the batch report" \
  -- apps/mobile/src/ui/pocket/ResultStrip.tsx
pnpm motion:check
pnpm motion:test
```

Replace the example evidence with actual commands, results, review artifacts and any pending checks. A new receipt keeps the file's earlier IDs and adds the ones given (merge, not replace), so a later change never erases what an earlier one consulted. Pass `--replace` to record only the IDs given now, when an earlier ID's motion really left the file; say so in `--reason`. A `native` or `none` decision must match every ID's platform decision: when an ID merged in from the earlier receipt clashes, `motion:record` stops and says to pass `--replace`.

With `--base`, `motion:impact` also lists, per file, the IDs its receipt had at the base and no longer has: `<path> · dropped <ids> since <base> · check the receipt`. Restore them with `motion:record` (the merge brings them back), or, when the motion left the file, keep them out with `--replace` and say why in the receipt. Pass multiple files only for the same decision. Use comma-separated IDs. Allowed decisions are `reuse`, `extend`, `unchanged` with an explanation, `native` and `none`. For inherited feedback cite its ID with `reuse`. Supply `--area <area>` for a new cross-cutting owner. Include the updated `coverage/surfaces.json`. The command records the current file digest. Stage that exact version. Re-record after changes. Never refresh the entire baseline to pass a check.

The inventory includes web and mobile JSX, TSX, CSS, identified motion helpers and the shared design tokens. Register a newly introduced helper in the scanner and add a test if needed. Pure tests and admin are outside scope. A deleted surface gets a removal receipt. Update affected owner paths first. The expression scan catches common raw durations, inline spring options and direct haptic calls. A reviewer still checks intent, calculated timings and indirect callers.

## Batch report

1. **Coverage** — IDs, affected components, owner paths and exceptions.
2. **Decisions** — reuse, extend, unchanged, inherited, native or still, with reasons.
3. **Implementation** — tokens, triggers, interruption and cleanup, actual outcome and gaps.
4. **Verification** — actual commands and results, resting and moving captures, full and reduced, compact and expanded, light and dark, keyboard, screen reader and Android device evidence. State missing evidence explicitly.
5. **Catalogue** — source changes, regenerated references and per-platform status.

Use `unverified` until inspected. For `partial` or `missing` add `gap`. For `verified` give repository paths under `evidence.web` or `evidence.android` for `test`, `visual` and `reduced`, plus `device` on Android. A tracked review note may link to external captures. Reviewers must examine the evidence and device observations. An automated pass alone cannot verify the implementation.

Run `scripts/swarm/check.sh` in the lane, `pnpm verify` at the local repository gate and its existing Docker option before deployment. Report missing evidence as a blocking finding for verification.
