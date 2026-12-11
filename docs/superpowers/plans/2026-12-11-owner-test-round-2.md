# Owner test round 2 (beside Phase 5) Implementation Plan

> **For agentic workers:** this round runs in one session, the way a phase session does ([phase-sessions.md](../phase-sessions.md)). Work is split by item, not by lane wave: each item is small, and three of them wait on the owner's approval of a mockup. Subagents that explore code run `graphify query "<question>"` before any grep or source read (CLAUDE.md § graphify). Steps use checkbox (`- [ ]`) syntax.

**Goal:** the five new things the owner found on 11 December are fixed on the web and on Android, and the three items from the first round are re-checked on the APK the owner has:

- an overspent line, a week over its amount and a hero past zero read as overspending at a glance (item 7);
- the month capsule's two arrows look like Pocket's own controls (item 8);
- _Virements à faire_ reads well, and a pending transfer can be dismissed from its row, with undo (item 9);
- switching tabs moves the dock's pill and label without a dropped frame (item 10);
- Home's blue card appears once at launch, with no flash (item 11);
- items 4 (keyboard), 5 (a line added from a group) and 6 (weekly figures) are reproduced or closed on the current APK.

**Architecture:** no contract change. Dismissing a pending transfer reuses `DELETE /api/transfers/pending/[id]` and its undo (`POST …/restore`), the way the row's detail already does. The design items change the design docs first (mockups the owner approves), then the code on both apps. The bugs are measured before they are touched, on a release build, and measured again after.

**Tech stack:** as Phase 5. No new dependency is planned. A fix that needs one (a frame-timing tool, say) says so first.

**Spec:** the roadmap section [After Phase 5. Owner test round 2](2026-12-08-v1-roadmap.md#after-phase-5-owner-test-round-2) (intake table, design-first items, bugs, the open API, the gate). Design: [01-direction](../../design/01-direction.md) § Visual principles (principle 5), [02-color](../../design/02-color.md), [08-data-viz](../../design/08-data-viz.md), [screens/home.md](../../design/screens/home.md) (_Overspent line_), [components/pocket-components.md](../../design/components/pocket-components.md) (Line row, Hero amount, Month switcher, Pending transfer row), [components/pocket-controls.md](../../design/components/pocket-controls.md), [screens/accounts.md § Pending transfers](../../design/screens/accounts.md#pending-transfers), [patterns.md § Pots and pending transfers](../../design/patterns.md#pots-and-pending-transfers), [06-motion-haptics](../../design/06-motion-haptics.md), [bars design](../specs/2026-12-09-bars-design.md), [09-content](../../design/09-content.md), [10-accessibility](../../design/10-accessibility.md).

## When this round runs (changed 11 December)

The roadmap placed round 2 after Phase 5 ships and after quick-add (`phase-50`) merges. **On 11 December the owner moved its start to now, beside Phase 5**: Phase 5 is still being built on `phase-5` in the main checkout (wave 5d done, its gate next), and quick-add is on `phase-50`. Neither is in `main` yet. So:

- This round's branch is **`claude/owner-round-2-9ae93f`**, cut from `main` at `4192fe1`, in its own worktree. It never touches the main checkout, `phase-5` or `phase-50`.
- It plans around the files those two branches change (below), and takes their changes only once they are in `main`, by merging `main` into this branch.
- The roadmap's paragraph _When and how_ still says "after"; this plan's _Shipped_ step corrects it.

### What Phase 5 and quick-add change that this round needs

From `git diff main phase-5 --stat` and `git diff main phase-50 --stat` on 11 December:

| File or area                                                              | Changed on                                                            | This round's item                       | How this round plans around it                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android `HomeHero.tsx`, `HomeScreen.tsx`, `home-model.ts`                 | `phase-5` (the hero's text button on other months, the close banner) | 7 (hero), 11 (flash)                     | Touch only the hero's figure styling (item 7) and the splash hand-off (item 11). The flash is measured on `main` **and** on `phase-5`, since a new hero button or banner could change it. Conflicts resolved at the merge of `main` (Phase 5 landed), with both changes kept.            |
| Web `hero-card.tsx`, `home-banner.tsx`, `home-screen.tsx`                 | `phase-5` (hero buttons, banner keeps its room at hydration)          | 7 (hero), 9 (the banner's way in)        | Item 9's banner change is designed now and built **after** Phase 5 is in `main`: Phase 5 rewrites the banner's markup. Item 7's hero change stays in the figure's classes.                                                                                                           |
| Web `bars/month-header.tsx`                                               | `phase-5` (`MonthNote` becomes a link)                                | 8 (capsule)                             | The capsule lives in `bars/month-capsule.tsx`, which neither branch touches; `month-header.tsx` is only read.                                                                                                                                                                         |
| Android `HomeRows.tsx`                                                    | `phase-50` (`UnplannedRow` uses `ActivityAvatar`)                     | 7 (the line row)                        | Item 7 edits `LineRow`/the progress bar only, not `UnplannedRow`.                                                                                                                                                                                                                      |
| Quick-add's second screen (`what-rows.ts` on both apps, `OptionsRow.tsx`) | only on `phase-50`                                                    | 7 (_−20 €_ on a line's row in Add)       | Designed now; built once quick-add is in `main`.                                                                                                                                                                                                                                       |
| The close's step 2, the year grid, the reports                            | only on `phase-5`                                                     | 7 (overspend in the close and the grid) | Designed now; built once Phase 5 is in `main`.                                                                                                                                                                                                                                         |
| `services/transfers.ts`                                                   | `phase-5` (late-change carry on a `potRepay` edit, delete, restore)   | 9 (dismiss)                             | Dismiss calls the existing route; no server change is planned. If one turns out to be needed, it waits for Phase 5 in `main`.                                                                                                                                                          |
| `docs/design/09-content.md`                                               | both                                                                  | 7, 8, 9                                  | New strings go into new rows or a new subsection, not into the rows either branch rewrites; conflicts are textual.                                                                                                                                                                     |
| `pocket-components.md`, `patterns.md`, `screens/accounts.md`              | `phase-50` (Add's rows, avatars, Add's patterns, one link)            | 7, 8, 9                                  | This round edits Line row, Hero amount, Month switcher, Pending transfer row and § Pots and pending transfers, which quick-add doesn't touch.                                                                                                                                           |
| `screens/month-close.md`                                                  | `phase-5`                                                             | 7, 9                                     | Read only. What dismissing a close's transfer means goes into patterns.md and accounts.md; month-close.md gets its line after Phase 5 is in `main`.                                                                                                                                      |

Untouched by both: the dock (`apps/mobile/src/ui/bars/Dock.tsx`, `dock-geometry.ts`, `(tabs)/_layout.tsx`, web `bars/`'s dock), the splash (`apps/mobile/src/ui/splash/**`), the capsules (`apps/web/src/ui/bars/month-capsule.tsx`, Android `Headers.tsx`), the accounts page's pending section.

## What this round takes from earlier ones

- **`main` is at `4192fe1`**: the owner round (`42a1144`, in production with its APK) plus the roadmap's triage of this list. Production runs `42a1144`; the owner's phone has its APK.
- **The first owner round** ([2026-12-10-owner-test-round.md](2026-12-10-owner-test-round.md)) is the precedent: a plan file, decisions settled with the owner, the docs changed before the code, a gate, and the APK on the owner's word. Its lessons: a stored field needs `.nullable().default(null)` (not needed here: no contract change); agents spawned by a workflow can't write into another session's worktree, so this round runs its own subagents in this worktree; the emulator checks were skipped for budget last time and are not skipped here (two of the five items are only visible on the device).
- **Phase 5** (on `phase-5`, not merged): the close, coming months, reports, the close banner and the hero buttons on other months. It creates the `leftoverToPot` and `coverFromPot` pending transfers that item 9 must know how to dismiss.
- **Quick-add** (on `phase-50`, not merged): Add's second screen shows a line's overspend (_−20 €_), which item 7 restyles, and rewrites the rows' titles (item 1).
- **The open API** stays open until Google sign-in (the owner, 11 December). This round adds no guard and no route.

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) applies. For this round:

- **No red near money** (principle 5) unless the owner chooses option (b) for item 7; then only the one warm accent the decision names, in the places it names, with the greyscale check of 10-accessibility still passing.
- **Planned is pencil, real is ink** (principle 3) is untouched by every item, the pending transfer row included.
- UI copy only from 09-content, with French typography. New strings are added there first, approved with the mockups.
- Colors, type, spacing, corners and motion only from `@pocket/tokens`. A new token goes into `docs/design/tokens.json` and is generated, never a raw value.
- Motion respects reduced motion on both apps.
- Don't edit `packages/db/**`, `packages/shared/src/{domain,api}/**` or the fixtures: no contract change in this round.
- CI is local: `scripts/swarm/check.sh` while working, `pnpm verify --docker` in a clean worktree at the gate. Never GitHub Actions.
- Emulator: the lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes; Phase 5 and quick-add share `emulator-5554`), screenshots and recordings to the scratchpad, `rmdir` when done.

## Review Focus

1. **Overspend everywhere it shows, light, dark and greyscale.** A spending line 20 € over (_Sorties_ 80 of 60), a weekly line 8 € over its week while under its month, a line with a zero plan and spending, a rollover line over, a hero past zero (_48 € de plus que le plan ce mois-ci._), an income line over plan (good news, same calm words). Each is recognisable as over at arm's length and in greyscale; none uses color alone.
2. **The capsule at its edges.** First month (previous disabled), 12 months ahead (next disabled), pressed, focused (web keyboard), dark, 200 % font on 360 dp, the header compressed. Each target at least 44 dp wide and 48 dp with slop.
3. **Dismissing every kind of pending transfer.** A `potRepay` (the expense then counts whole in its month, and the dismiss says so), a `leftoverToPot` (the leftover stays in the account), a `coverFromPot` (the deficit stays uncovered); undo restores each exactly, the pot's _à reprendre_ and the dock badge follow; offline on Android the dismiss queues and undo still works.
4. **The dock under load.** A tab switch to each tab, fast repeated switches, a switch while a sync lands, reduced motion, 200 % font (label widths), the web dock under 600 px.
5. **Launch paths.** Cold start from the icon, warm start, cold start from the Add shortcut (no splash), a start offline with a cache, a first launch with no cache (setup). Home's card appears once in each.

## Work order

| Step | What                                                                                 | Starts after                                                         |
| ---- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| 1    | This plan                                                                            | —                                                                    |
| 2    | The owner's open questions (below)                                                   | this plan                                                            |
| 3    | Design pass for items 7, 8 and 9: mockups, then the design docs and 09-content       | the owner's answers on item 7's option and item 9's dismiss          |
| 4    | Build items 7, 8 and 9 on both apps (the parts in `main`; the rest after the merges) | the owner approves the mockups                                       |
| 5    | Items 10 and 11: measure and record on a release APK, fix, measure again             | can run beside step 3 (no shared files)                              |
| 6    | Re-check items 4, 5 and 6 on the APK in production (`42a1144`)                       | the owner's answers on items 5 and 6; can run beside steps 3 to 5    |
| 7    | When Phase 5 and quick-add are in `main`: merge `main`, build what waited on them    | their merges                                                         |
| 8    | Gate                                                                                 | steps 4 to 7                                                         |

## Open questions for the owner

**Answered on 11 December:**

1. **Labels:** "Yes, names are enough". Quick-add answers item 1; nothing new to build. Closed.
2. **The control:** Android Plan's ⋮ › _Nouvelle ligne_. Re-checked on the current APK (step 6); the first round changed it to take the group in view.
3. **Weekly figures:** "All correct now". Item 6 closed; the start-of-week setting stays in the backlog.
4. **Overspend:** option (a), stronger inside principle 5. No warm accent; principle 5 and vision point 8 stand.
5. **The dismiss:** "Both": a visible text button on every row, and a swipe as a shortcut on Android (patterns.md changes: pending rows get swipe-to-dismiss). **A close's transfer dismissed:** "Money just isn't moved": a `leftoverToPot` dismissed leaves the leftover in the account, a `coverFromPot` dismissed leaves the pot's money in the pot; the closed month's figures don't change, its summary notes the ignored transfer, and undo restores it.

The questions as asked, with the recommendations:

1. **Item 1, labels.** Quick-add gives every expense a name, remembered and searched on Add's second screen. Does that answer "labels for unplanned additions", or did you mean tags (several free labels per expense, filterable)? Recommended: quick-add answers it; tags would be a new feature for after v1.
2. **Item 5, the control.** Which control did you use when the new line didn't start in its group? Every per-group control opens on its group, and Android Plan's ⋮ › _Nouvelle ligne_ now takes the group in view.
3. **Item 6, weekly figures.** Is a weekly or monthly figure still wrong on the current app? If so, which line and which month?
4. **Item 7, overspend.** (a) stronger inside principle 5: higher-contrast hatch, a taller plan mark, the overspend as the row's trailing figure (_+20 €_), the sentence next to the figure; or (b) one warm accent reserved for overspending, which revises principle 5 and vision point 8. Recommended: (a), and (b) only if (a) still doesn't read on the phone.
5. **Item 9, the dismiss.** A visible button on the row, or a swipe? Recommended: a visible text button _Ignorer_ beside _C’est fait_ (patterns.md keeps pending rows out of swipe, and a swipe hides the action). And what dismissing a close's transfer means. Recommended: a `leftoverToPot` dismissed means the leftover stays in the account (it is simply not moved; the close's summary keeps its choice and adds _Virement ignoré_); a `coverFromPot` dismissed means the deficit stays uncovered in the account (the pot keeps its money). Neither reopens the month or changes its figures.

## Decisions taken for this round (orchestrator)

- **One session, no swarm wave.** Five small items, three behind a mockup approval: one session with subagents for the emulator passes and the broad searches, in this worktree. The `pocket-wave` workflow isn't used.
- **The branch stays unmerged** until the owner's word, like a phase.
- **What waits for Phase 5 or quick-add** is listed in step 7 and in _Outcome_: overspend in the close's step 2, the year grid and quick-add's row; the banner's way into _Virements à faire_; month-close.md's line on a dismissed close transfer.
- **Out of this round:** the in-app APK update (Phase 6, lane `apk-update`); polish, resilience, sync, security and performance (Phase 7); any auth guard (the owner's decision, 11 December).

## Item 7. Overspending (design first)

- [ ] Mock every place overspend shows, in light, dark and greyscale, with option (a) and, if the owner asks, option (b): Home's line row and hero, a weekly line over its week, Activity filtered by a line, quick-add's row trailing text, the close's step 2, the year grid's cells.
- [ ] Owner approves. Update 02-color, 08-data-viz, home.md (_Overspent line_), pocket-components (Line row, Hero amount), 09-content, 10-accessibility (the greyscale check stays); with (b), 01-direction principle 5 and 01-vision point 8.
- [ ] Build on both apps, test first (the row's trailing text and spoken label in `@pocket/shared` if both apps show it). Screenshots against the mockups.

## Item 8. The month capsule (design first)

- [ ] Mock the capsule with Pocket's own controls (press base, pocket shapes, pocket-controls.md): header expanded and compressed, disabled ends, pressed, focus, dark, 200 % font, the web header from 600 px.
- [ ] Owner approves. Update pocket-components § Month switcher, system-components § bars and the bars spec; tokens if a size changes.
- [ ] Build on both apps; targets ≥ 44 dp wide. Screenshots against the mockups.

## Item 9. _Virements à faire_ (design first)

- [ ] Mock the row, the section and the banner's way in, with the dismiss and its undo snackbar, for each kind (`potRepay`, `leftoverToPot`, `coverFromPot`), light and dark.
- [ ] Owner approves. Update accounts.md § Pending transfers, pocket-components § Pending transfer row, patterns.md § Pots and pending transfers, 09-content (new strings first).
- [ ] Build on both apps: the dismiss calls the existing delete, the snackbar's _Annuler_ the existing restore; Android queues it offline. Tests for each kind and for undo.

## Item 10. The dock (bug)

- [ ] Measure first on a release build on the emulator (frame monitor on): a switch to each tab, fast repeats; record with `adb shell screenrecord`. The web dock under 600 px with the browser's performance panel.
- [ ] Find the cause (systematic debugging): the pill's position and width animate on the UI thread, not through JS-driven layout; the label reveals by clip or opacity, not by re-measuring text; the next screen's mount isn't on the animation's frames.
- [ ] Fix, test what can be tested (the geometry is pure), measure again. Reduced motion respected. Before and after numbers and recordings in _Outcome_.

## Item 11. The hero flash at launch (bug)

- [ ] Record a cold start with `adb shell screenrecord` on `main` and on `phase-5` (release builds), from the icon and from the Add shortcut. Step through the frames to see what flashes and when.
- [ ] Find the cause among the suspects (the card paints before the splash hands over; paints empty then fills; the target is measured before layout; the cached figures render, then a refresh remounts the card).
- [ ] Fix with a test where the cause is testable; record again. The card appears once from the icon tap to a still Home; the Add shortcut doesn't flash either.

## Re-checks (items 4, 5 and 6)

- [ ] On the APK in production (`42a1144`), on the emulator: item 4 with the line editor (and _du mois_ under _Prélevé le_ against the pinned button), item 5 with the control the owner names, item 6 with the line and month the owner names.
- [ ] A reproduced one gets a failing test, then the fix. One not reproduced is closed here with a note.

## Gate

`pnpm verify --docker` green in a clean worktree; for items 7 to 9, screenshots against the approved mockups on both apps, light and dark; for items 10 and 11, the before and after recordings; the owner tries the APK on their phone. Then, on the owner's word only: push, merge into `main`, back up production, deploy, publish the APK.
