# Plan review · 17 December 2026

[Locked references](../../prototypes/README.md#plan-what-was-locked) · [Screen](../../screens/plan.md) · [Catalogue](../interactions/plan.json) · [Per-file decisions](../coverage/surfaces.json)

## Owner decisions

The owner separately approved all four motions on 17 December. The catalogue retains unverified implementation status pending device review.

| Interaction                                      | Web                                                                                                              | Android                                                    |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `plan.detail.select-a-line-or-single-line-group` | Slide to a page on compact screens. Fade the detail on desktop. Restore the list position on return.             | Native stack transition, disabled with reduced motion.     |
| `plan.save.save-a-line-or-group`                 | Confirm a local line save with the margin, bar and fading outline. Keep the desktop editor available.            | On return to Plan, show the saved line and updated margin. |
| `plan.radio.change-this-month-or-all-months`     | Adjacent choices recalculate the draft immediately.                                                              | Same choices, using the existing segmented control.        |
| `plan.margin.preview`                            | While editing on desktop, retarget the count from the last painted value and restore the saved margin on cancel. | Desktop only. The phone tray gives the result.             |

`motion.budget.plan` gives the count and bar 450 ms. The outline fades over two such intervals. Reduced motion uses the final values immediately. Cancellation and remote edits must never signal a successful save. Preserve existing button, validation and confirmation feedback.

## Reused and still interactions

- `plan.pocket.jump` uses native section scrolling. `plan.months.choose` uses month navigation, including the shared header and picker. `plan.shortfall.choose` opens a chooser and then an editable proposal. No write on selection.
- `plan.history.read` and `plan.tray.reveal` are still. `plan.history.apply` reuses amount editing. The field keeps focus during preview.
- Retain the existing group disclosure, menu, reorder, undo, picker and form treatments. `ahead.detail.open-a-subscription` opens a line from either subscription view. Preserve quiet remote feedback under `sync.remote.edit`.
- Web owners include `plan-screen.tsx`, `plan-pocket.tsx`, `plan-bars.tsx`, `plan-months.tsx`, `line-editor.tsx`, `editor-parts.tsx` and the form styles. Android owners include the root stack, `PlanScreen.tsx`, `PlanBoard.tsx`, `SlantedLevel.tsx`, `LineEditorScreen.tsx` and `PlanEditorParts.tsx`. See the file receipts for shared controls and related destinations.

## Evidence

- Ran `pnpm motion:find plan` and checked the offline reference, including the approved changes. Regenerated the tokens, chapter, coverage and library. Reviewed the impact from `7df8264a` with `pnpm motion:impact --base 7df8264a --require-evidence`. The library passes `pnpm motion:check` and `pnpm motion:test` with full and reduced motion, light and dark, offline and axe. The Android examples in that library are simulations.
- Chromium ran the focused Plan, rollover and instalment suites. Coverage includes keyboard edits, interrupted typing and cancellation, saving an exception, switching months, uneven schedules, catch-up amounts and axe. Production captures under `/private/tmp/pocket-shots/web-plan/seeded-{320,390,1280}-{light,dark}.png`, `/private/tmp/pocket-shots/web-visual/plan-{390,1280}-{light,dark}.png` and `/private/tmp/pocket-shots/p4-web-plan-instalments/` show resting states. The desktop catch-up tray was checked after adjusting its height.
- Recorded and inspected four Chromium runs at 390 and 1280 px in the production E2E build. Opening Loyer, changing the amount, choosing December only and saving showed the new amount on both layouts. The desktop run also cancelled a draft, restored the €552.35 margin and saved a second draft. The light runs showed intermediate values and a save outline. The dark runs with reduced motion showed final values directly and no save animation. The four checks passed. Local recordings are under `/private/tmp/pocket-shots/web-plan-motion/motion-plan-{390,1280}-{no-preference,reduce}.webm`.
- Android component tests cover scope and projected amounts, cancelling, duplicate submit protection, group actions, month selection and subscriptions. The API 37 emulator ran the debug app and seed. Local sign-in succeeded, sync returned 403 and repeated Android system freezes blocked visual inspection of Plan. No physical phone was used.

## Integration on 69caf5a2

Restored the link from a changed closed month to its entries with `close.detail.view-changes-after-closing`. The amount stays still and the existing destination owns navigation. The shared title and sync status keep `navigation.header.keep-the-page-colour` and `sync.sync.inspect-the-sync-label`. Comptes loads its own title without importing Plan's picker. Its loading state and editor interactions are unchanged.

The 16 targeted browser checks for close and reopen, reachable pages, keyboard and pointer tooltip access and initial script budgets passed. Android uses its existing after-close route. Device review remains open. Run `pnpm motion:impact --base 69caf5a2 --require-evidence` for the integrated changes.

## Open evidence

Physical Android full and reduced motion, haptics, keyboard insets, TalkBack, Safari and screen reader checks remain open. No verified platform status is claimed.
