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

| File or area                                                              | Changed on                                                           | This round's item                       | How this round plans around it                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android `HomeHero.tsx`, `HomeScreen.tsx`, `home-model.ts`                 | `phase-5` (the hero's text button on other months, the close banner) | 7 (hero), 11 (flash)                    | Touch only the hero's figure styling (item 7) and the splash hand-off (item 11). The flash is measured on `main` **and** on `phase-5`, since a new hero button or banner could change it. Conflicts resolved at the merge of `main` (Phase 5 landed), with both changes kept. |
| Web `hero-card.tsx`, `home-banner.tsx`, `home-screen.tsx`                 | `phase-5` (hero buttons, banner keeps its room at hydration)         | 7 (hero), 9 (the banner's way in)       | Item 9's banner change is designed now and built **after** Phase 5 is in `main`: Phase 5 rewrites the banner's markup. Item 7's hero change stays in the figure's classes.                                                                                                    |
| Web `bars/month-header.tsx`                                               | `phase-5` (`MonthNote` becomes a link)                               | 8 (capsule)                             | The capsule lives in `bars/month-capsule.tsx`, which neither branch touches; `month-header.tsx` is only read.                                                                                                                                                                 |
| Android `HomeRows.tsx`                                                    | `phase-50` (`UnplannedRow` uses `ActivityAvatar`)                    | 7 (the line row)                        | Item 7 edits `LineRow`/the progress bar only, not `UnplannedRow`.                                                                                                                                                                                                             |
| Quick-add's second screen (`what-rows.ts` on both apps, `OptionsRow.tsx`) | only on `phase-50`                                                   | 7 (_−20 €_ on a line's row in Add)      | Designed now; built once quick-add is in `main`.                                                                                                                                                                                                                              |
| The close's step 2, the year grid, the reports                            | only on `phase-5`                                                    | 7 (overspend in the close and the grid) | Designed now; built once Phase 5 is in `main`.                                                                                                                                                                                                                                |
| `services/transfers.ts`                                                   | `phase-5` (late-change carry on a `potRepay` edit, delete, restore)  | 9 (dismiss)                             | Dismiss calls the existing route; no server change is planned. If one turns out to be needed, it waits for Phase 5 in `main`.                                                                                                                                                 |
| `docs/design/09-content.md`                                               | both                                                                 | 7, 8, 9                                 | New strings go into new rows or a new subsection, not into the rows either branch rewrites; conflicts are textual.                                                                                                                                                            |
| `pocket-components.md`, `patterns.md`, `screens/accounts.md`              | `phase-50` (Add's rows, avatars, Add's patterns, one link)           | 7, 8, 9                                 | This round edits Line row, Hero amount, Month switcher, Pending transfer row and § Pots and pending transfers, which quick-add doesn't touch.                                                                                                                                 |
| `screens/month-close.md`                                                  | `phase-5`                                                            | 7, 9                                    | Read only. What dismissing a close's transfer means goes into patterns.md and accounts.md; month-close.md gets its line after Phase 5 is in `main`.                                                                                                                           |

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

| Step | What                                                                                 | Starts after                                                      |
| ---- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| 1    | This plan                                                                            | —                                                                 |
| 2    | The owner's open questions (below)                                                   | this plan                                                         |
| 3    | Design pass for items 7, 8 and 9: mockups, then the design docs and 09-content       | the owner's answers on item 7's option and item 9's dismiss       |
| 4    | Build items 7, 8 and 9 on both apps (the parts in `main`; the rest after the merges) | the owner approves the mockups                                    |
| 5    | Items 10 and 11: measure and record on a release APK, fix, measure again             | can run beside step 3 (no shared files)                           |
| 6    | Re-check items 4, 5 and 6 on the APK in production (`42a1144`)                       | the owner's answers on items 5 and 6; can run beside steps 3 to 5 |
| 7    | When Phase 5 and quick-add are in `main`: merge `main`, build what waited on them    | their merges                                                      |
| 8    | Gate                                                                                 | steps 4 to 7                                                      |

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

## Approved designs (11 December)

Mockups: the canvas [Pocket round 2](https://claude.ai/artifact/CrorBCKDm39NHHqQZbHcoc) (built on the Pocket design system; "before" boards are screenshots of `main` on the seed). The owner approved all three as drawn, and capsule option **A, two keys**. This section is what the docs and the code follow; ✎ marks a string new to 09-content.

### Item 7, overspending (option a)

Four cues that agree, all neutral, so an over line reads as over at arm's length and in greyscale:

- **The hatch is ink.** `pocket.over` moves from `onSurfaceVariant` to `onSurface` in every scheme (tokens, done). Stripes 135°, **2dp lines every 5dp** (was 1.5 every 4), on `pocket.overTrack`.
- **The overspend segment bulges**: `size.progressOver` 10dp tall (the bar is 6dp), centred on the bar, square on its plan-mark side, round at its end; a zero-plan bar is all segment, round both ends.
- **The plan mark is taller**: `size.planMark` 14dp (was 10), 2dp wide, `onSurface`, with a 1.5dp halo in the page colour (`surface`) so it stays visible on the hatch.
- **A tag beside the figures**: on the trailing column's second line, before _sur 60 €_: `+20 €` in `amount.small` weight 600 `pocket.over`, on `surfaceContainerHigh`, `corner.small` (8dp; the mockup drew 6), padding 1dp × 6dp. Weekly line over its week: `+8 €` before _sur 35 €_. Zero plan: `+38 €` before _sur 0 €_. Not spoken separately (the row's label already says _20 euros de plus que prévu_).
- **The sentence is ink**: _20 € de plus que prévu_ in `bodyMedium` weight 600 `pocket.over`, led by a 12dp hatch swatch (`corner` 3dp) that ties it to the bar. Same for _8 € de plus cette semaine_.
- **Hero, negative**: the yellow swipe is replaced by a hatched swipe of the same shape and tilt: `pocket.onBrand` stripes at 38 % (2.5dp every 7dp) on the blue, with a 2dp `pocket.onBrand` 55 % outline; the figure `−48,00 €` in `pocket.onBrand` on it. The sentence _48 € de plus que le plan ce mois-ci._ moves from `pocket.brandPencil` to `pocket.onBrand`, weight 600. The button is unchanged. A past unclosed month that is negative gets the same swipe.
- **Elsewhere**: Activity filtered by a line repeats the sentence with its swatch under the summary; the close's step 2 adds the `+20 €` tag after _sur 60 €_; the year grid marks a cell whose real is over its plan with a 4dp hatch under the cell and the real in weight 600; quick-add's line choice shows a tag with the swatch and _20 € de plus_ ✎ in place of _−20 €_. The close and the year grid are built after Phase 5 lands, quick-add's row after quick-add lands.
- Unchanged: no red, no warm accent, the group colour of the fill and the avatar, the action _Prendre sur une autre ligne_, the spoken labels, income lines (no bar).

### Item 8, the month arrows (option A, two keys)

- Two separate **keys**, each `size.monthCapsuleButtonWidth` × `size.monthCapsuleButtonHeight` (44 × 38dp), `space.1half` (6dp) apart, `corner.medium` (12dp), container `pocket.field`, chevron 24dp `onSurface`, on a **press base** `pocket.pressBaseKey` 3dp below (`pressLook` variant `key`). The keys' box is 41dp tall with the base; the 48dp target keeps its slop.
- Pressed: the key moves down 3dp onto its base, 10 % `onSurface` state layer, `SEGMENT_TICK` on Android as today. Disabled (first month, 12 months ahead, Rapports' current month): flat, no base, container `onSurface` 6 %, chevron `onSurface` 38 %. Web focus: the 2px `primary` ring, 2px out; hover 8 %.
- Everything else of the month switcher is unchanged: the heading, the swipe on the heading, the list, the labels _Mois précédent_ / _Mois suivant_, the wrap under the name at 200 %. The 1dp border, the divider and `size.monthCapsule`'s use for the capsule go; `size.monthCapsule` stays for the back-to-now accessory.
- No new strings.

### Item 9, _Virements à faire_

- **Row** (both apps; dashed `pocket.pencilLine` outline, `corner.medium`, page background, as today): line 1, the source avatar (dense, 32dp), `arrow_forward` 18dp `onSurfaceVariant`, the destination avatar, and the amount trailing in **`amount.title` pencil**; line 2, the direction as the title, `bodyLarge`: _Poche Voyage vers Compte courant_ ✎ / _Compte courant vers Poche Voyage_ ✎ (`Poche [poche] vers [compte]`, `[compte] vers Poche [poche]`; this replaces the repeated _Virement à faire_ title); line 3, why and since when, `bodySmall` `onSurfaceVariant`: `potRepay` _Pour [dépense], payé avec la poche_ ✎, `leftoverToPot` _Reste de [mois], mis de côté à la clôture_ ✎, `coverFromPot` _Pour couvrir [mois]_ ✎, then _ · depuis le 1er déc._ (the existing age, lower case after the dot). `[dépense]` is the expense's row name (`rowName`). Line 4, end-aligned: **_Ignorer_** ✎ (text button, `onSurfaceVariant`), then **_C’est fait_** as a **tonal** button with `check` (was a text button).
- **Section**: heading _Virements à faire_ with the count at its end (`bodySmall`, `onSurfaceVariant`, a plain number); rows `space.2` apart.
- **Ignore** = the existing `DELETE /api/transfers/pending/[id]`; the snackbar's _Annuler_ = the existing restore. No contract change, so on Android it is online only, like the delete (see item 9). Snackbar per kind: `potRepay` _Virement ignoré. [dépense] compte dans [mois]._ ✎; `leftoverToPot` _Virement ignoré. Les [montant] restent sur [compte]._ ✎; `coverFromPot` _Virement ignoré. La poche [poche] garde ses [montant]._ ✎. Ignoring uses the delete's own haptic; `CONFIRM` stays for _C’est fait_.
- **Swipe (Android only)**: a swipe to the left on the row does the same as _Ignorer_, built on Activity's `SwipeRow`, revealing `do_not_disturb_on` and _Ignorer_ in `onSurface` on `surfaceContainerHigh` (neutral, never red), same threshold and haptics as Activity's delete. patterns.md's rule that pending rows take no swipe changes to this. The web has no swipe.
- **A close's transfer ignored** (Phase 5 data): the money is simply not moved. The closed month's figures don't change and it is not reopened. Its summary keeps the choice and adds, `bodySmall` `onSurfaceVariant`: _Mis dans la poche [poche], virement ignoré : l’argent est resté sur [compte]._ ✎ or _Couvert par la poche [poche], virement ignoré : la poche a gardé son argent._ ✎. Built after Phase 5 lands.
- **Home's banner** (after Phase 5 lands, which rewrites it): it takes the pending row's look (dashed outline, `corner.large`). One transfer: its source avatar, the existing sentence (_180 € à reprendre de la poche Voyage_; for a `leftoverToPot`, _126,40 € à mettre dans la poche Voyage_ ✎), the row's line 3 under it, and the row's two buttons as text buttons (_Ignorer_, _C’est fait_), so it is settled without leaving Home. Two or more: `pending` icon, _2 virements à faire · 306,40 €_ (the total ✎ in pencil), _Voir_ opens Comptes on the section.
- **Spoken**: _Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Restaurant, depuis le 1er décembre._ with custom actions _C’est fait_ and _Ignorer_ (Android) or two buttons (web).

### New strings for 09-content

| French                                                                                                   | Where                                  |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| _[montant] de plus_                                                                                      | quick-add's line choice, over a line   |
| _Poche [poche] vers [compte]_, _[compte] vers Poche [poche]_                                             | pending transfer row, title            |
| _Pour [dépense], payé avec la poche_, _Reste de [mois], mis de côté à la clôture_, _Pour couvrir [mois]_ | pending transfer row, why              |
| _Ignorer_                                                                                                | pending transfer row and banner, swipe |
| _Virement ignoré. [dépense] compte dans [mois]._                                                         | snackbar, `potRepay` ignored           |
| _Virement ignoré. Les [montant] restent sur [compte]._                                                   | snackbar, `leftoverToPot` ignored      |
| _Virement ignoré. La poche [poche] garde ses [montant]._                                                 | snackbar, `coverFromPot` ignored       |
| _Mis dans la poche [poche], virement ignoré : l’argent est resté sur [compte]._                          | close summary                          |
| _Couvert par la poche [poche], virement ignoré : la poche a gardé son argent._                           | close summary                          |
| _[montant] à mettre dans la poche [poche]_                                                               | Home banner, one `leftoverToPot`       |
| _[n] virements à faire · [montant]_                                                                      | Home banner, several                   |
| _Virement à faire, [montant] prévus, de [source] vers [destination], pour [dépense], depuis le [date]._  | pending row, spoken (adds the why)     |

## Item 7. Overspending (design first)

- [x] Mock every place overspend shows, in light, dark and greyscale, with option (a) and, if the owner asks, option (b): Home's line row and hero, a weekly line over its week, Activity filtered by a line, quick-add's row trailing text, the close's step 2, the year grid's cells.
- [x] Owner approves. Update 02-color, 08-data-viz, home.md (_Overspent line_), pocket-components (Line row, Hero amount), 09-content, 10-accessibility (the greyscale check stays); with (b), 01-direction principle 5 and 01-vision point 8.
- [x] Build on both apps, test first (the row's trailing text and spoken label in `@pocket/shared` if both apps show it). Screenshots against the mockups. (The close's step 2 and the year grid wait for Phase 5.)

## Item 8. The month capsule (design first)

- [x] Mock the capsule with Pocket's own controls (press base, pocket shapes, pocket-controls.md): header expanded and compressed, disabled ends, pressed, focus, dark, 200 % font, the web header from 600 px.
- [x] Owner approves. Update pocket-components § Month switcher, system-components § bars and the bars spec; tokens if a size changes.
- [x] Build on both apps; targets ≥ 44 dp wide. Screenshots against the mockups.

  **Found on the emulator, 11 December.** The mockup drew the compressed header on `surface`, but a header content scrolls under turns `surfaceContainer`, which is `pocket.field` in dark: the keys' faces vanished, only their bases showed (Android, and the web's compact header). New token `pocket.fieldRaised` (`surfaceContainerLowest` / `surfaceContainerHigh`): the faces move to it once the header is scrolled (e4cd80a). The header at rest is unchanged.

## Item 9. _Virements à faire_ (design first)

- [x] Mock the row, the section and the banner's way in, with the dismiss and its undo snackbar, for each kind (`potRepay`, `leftoverToPot`, `coverFromPot`), light and dark.
- [x] Owner approves. Update accounts.md § Pending transfers, pocket-components § Pending transfer row, patterns.md § Pots and pending transfers, 09-content (new strings first).
- [x] Build on both apps: the dismiss calls the existing delete, the snackbar's _Annuler_ the existing restore; Android queues it offline. Tests for each kind and for undo.

  **Corrected 11 December.** The delete it reuses is online only on Android (`deletePendingOnline`, `restorePendingOnline`); the sync contract has no queued pending delete. Queuing it needs a new op kind and a server handler, which this round's _no contract change_ rules out. So offline, the swipe is off and _Ignorer_ shows _Disponible en ligne_, as the detail screen's _Supprimer_ already does. A queued dismiss is a sync follow-up (Phase 7). Review Focus 3's offline clause is dropped for this round.

  Merging: `apps/web/src/ui/system/icon-names.ts` conflicts with both `phase-5` and `phase-50` (each side adds names; keep all). `AccountDetails.tsx` merges cleanly with `phase-5`; regenerate `symbol-points.ts` after the merge.

## Item 10. The dock (bug)

- [x] Measure first on a release build on the emulator (frame monitor on): a switch to each tab, fast repeats; record with `adb shell screenrecord`. The web dock under 600 px with the browser's performance panel.
- [x] Find the cause (systematic debugging): the pill's position and width animate on the UI thread, not through JS-driven layout; the label reveals by clip or opacity, not by re-measuring text; the next screen's mount isn't on the animation's frames.
- [x] Fix, test what can be tested (the geometry is pure), measure again. Reduced motion respected. Before and after numbers and recordings in _Outcome_.

## Item 11. The hero flash at launch (bug)

- [x] Record a cold start with `adb shell screenrecord` on `main` and on `phase-5` (release builds), from the icon and from the Add shortcut. Step through the frames to see what flashes and when.
- [x] Find the cause among the suspects (the card paints before the splash hands over; paints empty then fills; the target is measured before layout; the cached figures render, then a refresh remounts the card).
- [ ] Fix with a test where the cause is testable; record again (fixed with tests in dda6e39; the _after_ recording waits for the emulator). The card appears once from the icon tap to a still Home; the Add shortcut doesn't flash either.

## Re-checks (items 4, 5 and 6)

- [x] On the APK in production (`42a1144`), on the emulator: item 4 with the line editor (and _du mois_ under _Prélevé le_ against the pinned button), item 5 with the control the owner names, item 6 with the line and month the owner names.
- [x] A reproduced one gets a failing test, then the fix. One not reproduced is closed here with a note.

## Gate

`pnpm verify --docker` green in a clean worktree; for items 7 to 9, screenshots against the approved mockups on both apps, light and dark; for items 10 and 11, the before and after recordings; the owner tries the APK on their phone. Then, on the owner's word only: push, merge into `main`, back up production, deploy, publish the APK.

## Outcome (11 December)

Branch `claude/owner-round-2-9ae93f`, not pushed. `main` merged in twice on 11 December: quick add (41a7add), then Phase 5 (670cf0f, the merge was clean; `symbol-points.ts` regenerated). So nothing in this round waits any more.

**Built, both apps, test first:**

- **Item 7, overspend in ink.** Home's line row (ink hatch past the plan mark, `+20 €` tag, _20 € de plus que prévu_ with its swatch), the hero when the month is negative (hatched figure, _… de plus que le plan ce mois-ci._), Activity filtered by a line (the sentence under the summary; Android shows no tag there, the web reuses Home's row with it), Add's line choice (the tag with its swatch, _20 € de plus_, in place of _−20 €_; spoken label unchanged). A weekly line under its week but over its month shows the sentence and no tag (the tag says what the figures beside it are over).
- **Item 8, two month keys** on the keypad's press base; `pocket.fieldRaised` for a scrolled header (above).
- **Item 9, _Virements à faire_.** The new row (source → destination, pencil amount, direction, why), _Ignorer_ (Android also by swipe) = the existing delete, _Annuler_ = the existing restore, a snackbar per kind. On Android _Ignorer_ needs the network (item 9's note).
- **Item 4** reproduced: _du mois_ was cut by the pinned _Enregistrer_ (half at 100 %, almost all at 200 %). Fixed (`fieldClearance` + `supportingRoom`, patterns § Keyboard and IME); checked on the emulator at 100 % and 200 %.
- **Item 5** not reproduced (Plan ⋮ › Nouvelle ligne). **Item 6** closed by the owner (all correct).

**Item 10, the dock.** Cause: the pill animated `left`/`width` and each tab re-measured its label, so every frame needed a layout pass while the next screen mounted. Now the pill, icons and label move by transform on the UI thread (`pillParts`, `iconStart`), label by opacity; reduced motion sets values directly. gfxinfo on a release build, emulator, host load 14–24 (noisy):

|                            | Before                             | After                 |
| -------------------------- | ---------------------------------- | --------------------- |
| Warm tab switches, janky   | 20 % (p90 73, p95 117, p99 250 ms) | 6 % (31, 34, 53 ms)   |
| Fast taps, janky           | 10 % (p90 57 ms)                   | 16 % (p90 53 ms)      |
| Pill's worst hold per move | median 128, max 618 ms             | median 85, max 217 ms |

Activité → Plan still holds about 200 ms: Plan mounts on the same frames. The web dock under 600 px doesn't animate the pill (it snaps); switches stay under 17 ms after a tab's first visit.

**Item 11, the hero flash.** Cause: the splash's springs had no `mass`, so Reanimated 4 used 4 and the damping halved: the flight overshot 25 % and came back into the fade, a second translucent card about 0.7 s later; the fade also started at 85 % of the flight. Fix (`splash/exit.ts`): mass-1 springs, fade from 95 %, flight by transform; a test fails with the mass left out. Recorded again on the final build: the card appears once from the icon (two cold starts); the Add shortcut and a warm start don't flash. Phase 5 doesn't change the mechanism.

**Recordings and screenshots** (owner's notes folder, `owner-round-2/`): `recordings/dock-{before,after}*.mp4` with the gfxinfo files, `recordings/hero-{before,after}-{cold1,cold2,add,warm}.mp4`; `android/` (Home light and dark, the negative hero, Activity by Sorties, Comptes with _Ignorer_ and its undo, the scrolled header before and after the `fieldRaised` fix, item 4 at 100 % and 200 %); `web/item7`, `web/item7-add`, `web/item8`, `web/item9`, `web/phase5-close`, `web/banner` at 390 and 1280 px, light and dark.

**Checks.** `pnpm verify --docker` passed in a clean worktree on be003d4, on 82beb95 (after quick add) and on **22d01b7** (after Phase 5 and everything above): lint, typecheck, unit and integration tests, web build, E2E (114 passed), the Android bundle, and both Docker images migrated and answering `/api/health`.

**Built after Phase 5 and quick-add landed:**

- **Add's line choice**: a line over its plan shows the tag with its swatch, _20 € de plus_, in place of _−20 €_ (both apps; the spoken label is unchanged). Home's `+20 €` and this tag are one component per app (`OverTag`).
- **The close's step 2**: an over line gets the `+20 €` tag after _prévu 60 €_ (the close row reads _prévu_, per pocket-components § Close line row), and its difference words are ink. Income lines get no tag (more income isn't overspending).
- **The year grid** (web only; Android has none): a cell whose real is over its plan gets a 4dp ink hatch in its bottom padding (rows keep 48px) and the real in weight 600. Income lines aren't marked.
- **A close's transfer ignored**: the summary keeps the choice and adds _Mis dans la poche [poche], virement ignoré : l’argent est resté sur [compte]._ or _Couvert par la poche [poche], virement ignoré : la poche a gardé son argent._ Both apps learn it from data they already hold (the deleted pending transfer, which the bootstrap and the web's close page already carry): the close's own transfer, the latest of its kind created at or after `closedAt`, deleted and not done, and the close not reopened. No schema, endpoint, sync op or migration. month-close.md and ahead.md updated.
- **Home's banner**: dashed outline, `corner.large`. One transfer: its source avatar, the sentence (_126,40 € à mettre dans la poche Voyage_ for a leftover; a single `coverFromPot` now names its pot too, _50 € à reprendre de la poche Voyage_), the why line, and _Ignorer_ / _C’est fait_ as text buttons that settle it on Home (same paths as Comptes). Several: _2 virements à faire · 306,40 €_ (the total in pencil) and _Voir_ to Comptes' section. The ✕ stays (closing hides the banner until the set changes, which isn't ignoring). Spoken: the row's label; on Android custom actions _C’est fait_, _Ignorer_, _Fermer_. At 390px on the web, several wrap after the dot.

**Android check of the parts built after Phase 5** (release build of 22d01b7, emulator, light and dark): Home's banner with one transfer, _Ignorer_ (snackbar _Virement ignoré. Billets de train compte dans novembre._) and _Annuler_ bringing it back; novembre's summary with its leftover transfer ignored (the note under _Mis dans la poche Voyage_) and Électricité's `+3,20 €` tag. The close's step 2 on Android is covered by render tests only (same `OverTag`). Screenshots `android/p5-*.png`. On novembre's Home hero the line stays _Clôturé, envoyé à la poche Voyage_ with no note: the approved design puts the note in the summary only.

**Follow-ups, not this round:** the dev seed (`pnpm db:seed`) stores novembre's close and its −12 € carry but not novembre's transactions, so any write that recomputes novembre's late change (an edit in novembre, a pot repay ignored then restored) carries −168,40 € instead and décembre's hero drops 156,40 €; the services' tests build novembre with its rows and get −12 €, so production isn't affected (Phase 5's seed); a queued (offline) _Ignorer_ on Android needs a sync op kind (Phase 7); the Add keypad's `springify()` also leaves `mass` out, so its damping is probably halved too.

## Gaps closed after the ship (11 December)

Branch `claude/gaps-after-round-2-d876f6`, from `46ef441` (round 2 as deployed). Test first, both apps where the gap applies.

**1. Large text (200 %).**

- **_Dépenses courantes_ broke mid-word: Android, novembre's close summary** (the kind headers, _Dépe/nses courantes_ beside _390,70 € sur 475 €_). The web never breaks a word. Cause: the title and the figures shared one row, and the title had a zero basis (`flex: 1`), so the row never wrapped. Fix (3f1d0d1), the same as Plan's summary: from 130 % (`stacksAt`) the kind header stacks (title, then the figures under it), and each line row stacks its name above its amount; under 130 % the row wraps instead of squeezing the title. Render test `CloseParts.test.tsx` at 100, 115, 130 and 200 %.
- **_Revenir à décembre_ covered _Voir la clôture_: Android, Home on a past month.** At 200 % the hero fills the screen, so its _Voir la clôture_ lands in the bottom 170 dp, under the floating chrome (the pill, the dock and Add); the content padding is per spec and scrolling clears it. The web doesn't show it. The owner chose option A (ee682f2): the pill's label stops growing at 1.15, like the dock's label, so the pill goes from 304 to 212 dp wide (911 to 636 px, measured on a release build at 200 %, 360 dp). The overlap left at rest is accepted as floating-chrome behaviour, cleared by scrolling; the bars spec, system-components, 03-typography and 10-accessibility say so. The accessory moved to `BackToNowAccessory.tsx`, with a render test of the cap (red without it).
- **Found on the way: Home's rows broke mid-word at 200 %** (Android, _Coiffeu/r_ beside _Rien dépensé sur 25 €_; no row stacked). Fix (077c42e): from 130 % the line, upcoming and unplanned rows put their figures under the name, as the close does. Render test in `LineRow.test.tsx` at 100, 115, 130 and 200 %.
- **The web close scrolled sideways at 200 %** (375 px at 200 % = 188 CSS px). On the summary the header's title, check and ⋮ couldn't wrap, and the lines table scrolled in its own box with every figure cut; on the steps, _Passer_/_Valider_ and the snackbar stuck out. Fix (6a9c68c): under a 22rem container the table stacks (a container query; column heads hidden, each row wraps, the plan reads _prévu 150 €_ on a line and _sur 475 €_ on a kind, the gap on its own line), the header and the summary's top row wrap with ⋮ at the end, the two buttons wrap, the snackbar's action drops under its message when they don't fit. `close.spec.ts` now checks 375 and 188 px on the summary and on the steps (red before: the header, the menu, the table, the buttons, the snackbar).

**2. Springs without `mass`** (95fa315). Add's keypad has no `springify()`; the round's note was wrong. Five components' layout builders did: Home's hero fade and its layout, Plan's rows in, out and move, the radio card's expand, Comptes' pending row, the dock's badge. With `springify()` and no `.mass()`, Reanimated 4 keeps its mass 4, so damping was halved, as in item 11. They now go through `springLayout(builder, token)` (`ui/motion.ts`): damping, stiffness and mass 1 from the token. `motion.test.ts` scans `apps/mobile/src`: no `springify()`, `dampingRatio()` or `mass()` outside motion.ts, every `withSpring` takes a token config, no spring constants written by hand.

**3. The dev seed's novembre** (65084d6, 1d641d2). `seedExampleWorld` now stores novembre's 23 transactions (`exampleNovembreTransactions`, the rows the close tests already used, now one fixture), so a write that recomputes novembre's late change keeps −12 €. `seed.test.ts` seeds through `seedExampleWorld` and checks the carry stays −12 € and décembre's figures don't move after re-saving the late expense, and after ignoring then restoring a pot repay. Novembre's rows are dated before the accounts' starting date, so no balance moves. Production is never seeded: dev and tests only. Two E2E specs that reopen novembre to walk its steps set those rows aside first (`close.spec.ts`, `home.spec.ts`).

**Screenshots**, `/private/tmp/pocket-shots/gaps-after-round-2/`:

- `before/android-close-novembre-200*.png`, `after/android-close-novembre-200*.png`: the summary's kind headers at 200 %.
- `after/android-home-{novembre,decembre}-200-rows*.png`: Home's rows at 200 %.
- `before/android-home-novembre-200*.png`, `after/android-home-novembre-200{,-scrolled}.png`: the pill over _Voir la clôture_.
- `before/web-close-novembre-188.png`, `after/web-close-novembre-188.png`: the web summary at 200 %.
- `before/web-{home,activity,plan}-novembre-188*.png`: the web pages on a past month at 200 % (no overlap there).

**Checks.** `pnpm verify --docker` passed in a clean worktree on 92731de (everything above; only this line came after): tokens, migrations, lint, typecheck, web build, unit and integration tests, E2E (115 passed), the Android bundle, and both Docker images migrated and answering `/api/health`. On the emulator (release build of 077c42e, 360 dp, 200 %): the close summary, Home on novembre and décembre, and the pill.

**Not shipped:** nothing is pushed, merged, deployed or published; that waits for the owner's word.
