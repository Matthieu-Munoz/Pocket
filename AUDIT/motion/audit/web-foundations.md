# Web foundations: motion audit

Scope: `globals.css`, `objects.css` and the other CSS under `apps/web/src`, the motion part of `packages/tokens/css/tokens.css`, `ui/system`, `ui/objects`, `ui/bars`, `ui/pocket`. Read-only: no source changed.

Paths are under `apps/web/src/` unless they say otherwise. "Measured" means the real `globals.css`, compiled and run in Chromium on small sample markup, not in the running app. Everything else is read in the code. "Android" says what the matching component's code shows; "not checked" where I did not read it.

**Count: 34 findings. P1: 6 · P2: 17 · P3: 11.**

## Tokens on the web

`packages/tokens/css/tokens.css`, about lines 771 to 830.

| Token                                                  | Value                                      | For                                                   |
| ------------------------------------------------------ | ------------------------------------------ | ----------------------------------------------------- |
| `spatial-fast` / `-default` / `-slow`                  | 221 / 325 / 449 ms, springs that overshoot | small moves, scale                                    |
| `standard-spatial-fast` / `-default` / `-slow`         | 137 / 193 / 296 ms, no overshoot           | bars, heights, numbers, sheets                        |
| `effects-fast` / `-default` / `-slow`                  | 107 / 165 / 234 ms                         | colour, opacity                                       |
| `exit`                                                 | 150 ms, `--easing-exit`                    | anything that leaves                                  |
| `pot-projection`                                       | 250 ms                                     | the pot's later level                                 |
| `loader-spin`                                          | 1000 ms                                    | loader                                                |
| `--budget-pending` / `-arrival` / `-plan` / `-balance` | 300 / 400 / 450 / 700 ms                   | delays and total time, not a duration for one element |

- `--default-transition-duration` is 165 ms and the default curve is effects-default, so a Tailwind `transition-*` with no `ease-*` gets a colour curve, even on a move.
- `--ease-*: initial` (line 22) removes Tailwind's `ease-out`, `ease-in` and `ease-in-out`. Writing one produces no CSS (WF15).

## Inventory: class or helper → token → users → reduced → exit

| Class / helper                                              | Token                                                              | Used by                                               | Reduced motion       | Exit                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------- | -------------------- | --------------------------- |
| `focus-ring-grow` (globals 67, 247, 327)                    | spatial-fast                                                       | every focusable, `press`                              | ring at once         | none needed                 |
| `state-layer` (213)                                         | effects-fast                                                       | every pressable                                       | same                 | same                        |
| `press` / `press-animate` (427)                             | standard-spatial-fast, `translate` and `box-shadow` only           | buttons, leftover choice, plan editor parts           | at once              | same spring                 |
| `pending-hide` / `-show` (355–388)                          | 0 s after `--budget-pending`                                       | `button.tsx`                                          | same                 | same                        |
| `badge-arriving` (404)                                      | spatial-fast                                                       | `pending-badge.tsx`                                   | effects-default fade | **none** (WF23)             |
| `switch-thumb` (445)                                        | spatial-fast, effects-fast                                         | `switch.tsx`                                          | cross-fade           | same                        |
| `check-mark` (465)                                          | effects-default                                                    | `checkbox.tsx`                                        | cross-fade           | same                        |
| `radio-dot` (495)                                           | spatial-fast in, standard-spatial-fast out                         | `radio-group.tsx`                                     | cross-fade           | right                       |
| `pocket-select-icon` (600)                                  | spatial-fast rotate                                                | `select.tsx`                                          | at once              | same                        |
| `.pocket-menu` (663, 1049)                                  | spatial-default scale, effects-default, `--stagger-menu`           | `menu.tsx`                                            | fade                 | 150 fade + scale            |
| `.pocket-dialog` (685, 1085)                                | spatial-default scale, effects-default                             | `dialog.tsx`, `objects/sheet.tsx`, Add                | fade                 | 150 fade; scale jumps (WF9) |
| `.obj-sheet[open]` (objects 785)                            | written as standard-spatial-default, **overridden**                | `objects/sheet.tsx`                                   | fade                 | fade only (WF1, WF2)        |
| `.pocket-picker` (730, 1098)                                | standard-spatial-slow slide; spatial-default scale from medium     | month list, emoji picker, account sheet               | fade                 | fade only (WF2)             |
| `.pocket-snackbar` (844, 1119)                              | spatial-default rise, effects-default                              | `snackbar.tsx`                                        | fade                 | 150 fade                    |
| `.pocket-tooltip` (883, 1129)                               | spatial-fast scale, effects-fast, raw 500 ms hover delay           | `tooltip.tsx`                                         | fade                 | right                       |
| `.pocket-arrive` (908, 1152)                                | standard-spatial-default rise 8, effects-default, `--stagger-list` | screen arrival, close loading, transaction detail     | 150 fade             | none (WF22)                 |
| `.pocket-step` (926)                                        | spatial-default X 30, effects-default                              | Add                                                   | fade                 | none                        |
| `.m-crossfade`, `-out` (948)                                | effects-default                                                    | `cross-fade.tsx`, `figure.tsx`, `account-balance.tsx` | kept                 | same                        |
| `.m-amount-change` (963)                                    | standard-spatial-fast move, effects-slow highlight                 | same                                                  | fade kept            | same                        |
| `.m-hero-digit`, `.m-swipe-follow` (997, 1007)              | spatial-default, standard-spatial-fast                             | `figure-motion`, `figure`                             | not drawn            | n/a                         |
| `.pocket-accessory` (1310)                                  | spatial-fast for move **and** opacity                              | `back-to-now.tsx`                                     | **nothing**          | 221 ms (WF8)                |
| `.month-header` (1171, 1335)                                | standard-spatial-default min-height                                | `month-header.tsx`                                    | at once              | same                        |
| `.title-row` (1342)                                         | effects-default                                                    | **no one** (WF34)                                     |                      |                             |
| `.obj-panel` (objects 326, 753)                             | standard-spatial-default rows, delayed effects-default             | spending bar, forecast, report bars                   | at once (approved)   | 193 rows, 150 fade          |
| `.obj-level` (249, 779)                                     | standard-spatial-default width                                     | most level bars                                       | at once              | n/a (WF18)                  |
| `.obj-dot`, `.obj-swipe`, `.obj-lift` (716–745)             | spatial-fast                                                       | pager, figure, cards                                  | at once              | same                        |
| `.obj-second` (567, 805)                                    | spatial-fast, effects-fast                                         | Add's second action                                   | at once (approved)   | 150                         |
| `.obj-veil` (615, 838)                                      | effects-default                                                    | Add's veil                                            | at once, no fade     | same                        |
| `.obj-pot-later` detail (747)                               | pot-projection                                                     | pot detail                                            | at once              | n/a                         |
| plan bars (`plan/plan.css` 149–158)                         | `--budget-plan` + raw bezier                                       | Plan pocket                                           | at once              | same (WF16)                 |
| `.options` (`plan/editor.module.css` 177)                   | spatial-fast rows, effects-fast                                    | line editor                                           | fade                 | 221 ms (WF17)               |
| `cl-stroke`, `.cl-pots`, chevron (`close/lock.css` 305–320) | standard-spatial-slow; `--budget-plan`; effects-default            | Clôture                                               | at once              | n/a (WF16, WF32)            |
| `.enter` / `.leave` (`add/amount-motion.module.css`)        | spatial-fast, exit                                                 | Add's amount                                          | fade                 | 150                         |
| `webSpring()` (`system/web-motion.ts`)                      | only 4 of the tokens                                               | dock, slip stack                                      | caller's job         | caller's job                |
| `clockValue()` (`motion-clock.ts`)                          | any duration                                                       | buttons, plan, total figure                           | n/a                  | n/a                         |
| `useValueFade` (`use-value-motion.ts`)                      | effects-default, .75 → 1                                           | result strip, purchase verdict, badge count, Add      | kept                 | n/a                         |
| `useDockMarker` (`bars/dock.tsx`)                           | spatial-fast WAAPI                                                 | dock                                                  | jumps (WF6)          | same                        |
| `timing()` (`close/slip-pocket.tsx` 52)                     | any pair                                                           | Clôture slips                                         | caller's job         | duplicate of `webSpring`    |

WAAPI `.animate(` calls: `bars/dock.tsx:59`, `objects/slip-stack.tsx:173,184`, `close/slip-pocket.tsx:85,167,173`, `close/close-loading.tsx:32`, `system/button.tsx:~284`, `app/(app)/plan/plan-screen.tsx:405`, plus the hero figure's roll. `startViewTransition` and React `<ViewTransition>`: **none**. `transition: all`: none seen.

## P1

### WF1 · P1 · Object sheet (Home, Comptes, Plan, À venir, Activité, Abonnements, Add) · misuse

- **Where:** `ui/objects/objects.css:785–801`, beaten by `app/globals.css:1085–1096`.
- **Trigger:** open any object sheet on a phone.
- **Now:** `.obj-sheet[open]` asks for `translate: 0 60%`, but it sits in `@layer components`. The unlayered `.pocket-dialog[open] { scale: 1; transition: opacity …, scale …, display …, overlay … }` wins. Measured at 390 px: `translate` is `none` on every frame and the sheet scales .96 → 1 like a centred dialog.
- **Should:** slide up from below on `standard.spatial.slow` with the scrim fading, as `.pocket-picker[open]` already does. Its own rule uses standard-spatial-default from 60 %, which is not the documented value either. Move the motion out of the layer, next to `.pocket-dialog`, and share it with the picker (helper 1).
- **ID:** `home.sheet.*`, `ahead.project.open`, `controls.sheet.dismiss-a-sheet-via-back-scrim-or-drag`.
- **Android:** native ModalBottomSheet slides.

### WF2 · P1 · Bottom sheets and pickers on a phone · misuse

- **Where:** `app/globals.css:685–690` (dialog, object sheet), `730–750` (picker).
- **Trigger:** close a sheet, the month list or the emoji picker.
- **Now:** they only fade. The picker lists `translate var(--duration-exit)`, but its closed rule sets no `translate`; measured `0px` for the whole exit.
- **Should:** slide down on `exit` while fading; reduced motion keeps the fade. The closed state needs `translate: 0 100%` below medium.
- **ID:** `controls.sheet.dismiss-a-sheet-via-back-scrim-or-drag`, `navigation.months.tap-the-month-heading`.
- **Android:** native.

### WF3 · P1 · Dialogs removed from the page as they close · stale exit

- **Where:** the owner mounts the dialog only while it is open, with a literal `open`:
  - `ui/accounts/account-sheet.tsx:109–110` (`if (!sheet) return null`)
  - `ui/ahead/ahead-content.tsx:~103` (`{sheet && (<Project …/>)}`)
  - `ui/subscriptions/subscriptions-screen.tsx:399`
  - `ui/add/add-screen.tsx:1161` (account, date, options) and `:1400` (line picker)
  - `ui/reports/reports-unplanned.tsx:119` (Prévoir)
  - `sync-mode/turn-off.tsx:77`
- **Trigger:** close any of them.
- **Now:** closing sets the state to null, React removes the `<dialog>`, and the 150 ms exit never plays. Sheet and scrim vanish at once.
- **Should:** stay mounted until the exit ends. `useSheet` (`ui/home/home-sheets.tsx:34`) already does this with separate `open` and `shown`. Move it to `ui/system` and use it in all seven (helper 3).
- **ID:** `accounts.sheet.review-a-pending-transfer`, `ahead.project.open`, `ahead.subscription.form`, `controls.sheet.dismiss-…`.
- **Android:** not checked.

### WF4 · P1 · Dialogs that go blank while they fade out · stale exit

- **Where:** `open={x !== null}` with content read from the same `x`: `ui/accounts/dialogs.tsx:188` (`{sheet ? <AccountForm/> …}`) and `:525`, `ui/close/bills-slip.tsx:196`, `ui/plan/plan-dialogs.tsx:44,55,87`, `ui/accounts/comptes-screen.tsx:285`, `app/setup/steps/lines-step.tsx:271`, `begin-step.tsx:462`, `pots-step.tsx:106`, `accounts-step.tsx:199`, `keys/devices-section.tsx:271,318`.
- **Trigger:** cancel, save or press Escape.
- **Now:** `title={target ? … : ""}` and `{target ? <Form/> : null}` empty in the same render that closes it. `Dialog` (`ui/system/dialog.tsx:351`) keeps no copy, so an emptied, shorter box fades for 150 ms. For `groupEditor` and `pots-step` the title changes to the other wording instead.
- **Should:** same fix as WF3: `useSheet` keeps `shown` until the dialog has left.
- **ID:** `plan.dialog.confirm-archive-or-delete`, `controls.dialog.cancel-or-confirm-a-destructive-change`, `accounts.dialog.archive-an-account-or-pocket`.
- **Android:** not checked.

### WF5 · P1 · Field errors, helper text, form errors · snap

- **Where:** `ui/system/field-frame.tsx:232` (`{error && errorIcon && !disabled ? …`) and `:255` (`{below}`), `ui/system/radio-group.tsx:95–104`, `ui/system/form-error.tsx:19`, `ui/system/form-feedback.tsx:19` (`if (!message) return null`), `ui/objects/sheet-error.tsx:20`.
- **Trigger:** submit an invalid form, then correct it.
- **Now:** border and label fade on effects-fast, but the message and the icon appear and vanish at once, and what is below jumps by a line.
- **Should:** text fades in on `effects.default`, height opens on `standard.spatial.default`, fades away on `exit`. Reduced: fade only. The live region must stay mounted (radio group and field frame already do that).
- **ID:** `controls.validate.submit-missing-or-invalid-values`.
- **Android:** `FieldFrame.tsx` fades the halo and label; its error text has no entering or exiting either.

### WF6 · P1 · Dock · snap, reduced

- **Where:** `ui/bars/dock.tsx:221–230` (icons), `:56` (reduced).
- **Trigger:** change tab.
- **Now:** only the yellow pill travels. The icon's fill, its colour and the label swap at once (`filled={filled}`; `.icon` has no transition, measured 0 s). With reduced motion `if (!move || preference.matches || !from.width) return` jumps with no fade.
- **Should:** icon fill and colour on `effects.default`, label fades in. Reduced: pill and icon cross-fade, as approved.
- **ID:** `navigation.dock.switch-between-accueil-activite-plan-and-comptes`.
- **Android:** `Dock.tsx` uses effectsDefault with spatialFast.

## P2

### WF7 · P2 · Disclosures built on `<details>` · snap

- **Where:** `ui/objects/sheet-rows.tsx:116`, `ui/home/bill-sheet.tsx:130`, `ui/close/close-parts.tsx:264`, `ui/activity/editor.tsx:555,581`.
- **Now:** the chevron turns but the content snaps. Measured: 30 px → 130 px in one frame. No `interpolate-size` or `::details-content` anywhere.
- **Should:** height on `standard.spatial.default`, content on `effects.default`, close on `exit` (helper 2).
- **ID:** `home.sheet.open-reste-a-depenser`, `close.expand.afficher-toutes-les-lignes`, `add.expand.open-plus-doptions`.
- **Android:** `SheetRows.tsx` uses `Unfold` (animated).

### WF8 · P2 · Back to the current month · misuse, reduced

- **Where:** `app/globals.css:1310–1328`, `ui/bars/back-to-now.tsx:67`.
- **Now:** opacity runs on spatial-fast, which overshoots. The exit takes 221 ms. All of it is inside `no-preference`, so reduced motion has no fade. From 600 px `if (nav.month === nav.current) return null` mounts and unmounts the button at once.
- **Should:** move on spatial-fast, opacity on `effects.default`, leave on `exit`, fade kept when reduced ("Fade accessory at rest without a lift"). Same for the wide button.
- **ID:** `navigation.now.return-to-the-current-month`.
- **Android:** `BackToNowAccessory.tsx` has enter/exit animations; tokens not compared.

### WF9 · P2 · Dialog closed while it opens · interruption

- **Where:** `app/globals.css:685–690`: the closed rule has no `scale` transition.
- **Now:** measured: scale .962 mid-entrance, `none` the frame after `close()`. It jumps to full size, then fades.
- **Should:** add `scale var(--duration-exit) var(--easing-exit)` to the closed rule, as `.pocket-menu` and `.pocket-picker` do.
- **ID:** `controls.dialog.close-an-edited-form`.
- **Android:** native.

### WF10 · P2 · Sidebar · misuse

- **Where:** `ui/system/navigation-shell.tsx:236–237`; the reopen button at `:122`.
- **Now:** `collapsed ? "w-0" : "w-web-sidebar px-3 pt-4 pb-3"` drops the padding at once while `width` runs on spatial-default (325 ms, overshoots) in both directions. It resizes the page every frame. The reopen button mounts at once and pushes the content.
- **Should:** `standard.spatial.default`, `exit` when closing, padding on an inner box of fixed width; the reopen button fades.
- **ID:** `navigation.rail.collapse-or-restore-the-sidebar`.
- **Android:** n/a.

### WF11 · P2 · Segmented buttons · inconsistent, needs a decision

- **Where:** `ui/system/segmented-buttons.tsx:132–160`.
- **Now:** only colour fades (effects-fast). `plain && (checked ? "font-semibold" : "font-medium")` snaps the weight. The catalogue preview shows a sliding pill with a check; the code comment says tint only, no check (D16.9).
- **Should:** no check. Decide whether the tint slides like the dock's pill. I recommend it slides on spatial-fast (helper 4), with a cross-fade when reduced; otherwise correct the catalogue.
- **ID:** `reports.segment.*`, `plan.segment.*`, `add.segment.choose-depense-revenu-or-virement`.
- **Android:** a fill per segment on effectsFast, no slide. Change both or neither.

### WF12 · P2 · Chip without a leading icon · snap

- **Where:** `ui/system/chip.tsx:81–82, 91`.
- **Now:** `selected ? <Icon name="check" …/> : null` mounts and `ps-4` becomes `ps-2`, so the chip's width jumps and its neighbours move. A chip with a leading icon cross-fades correctly.
- **Should:** check fades on effects-fast and its space opens on `standard.spatial.fast`.
- **ID:** `add.chip.add-or-remove-an-etiquette`.
- **Android:** `Chip.tsx` animates its fill on effectsFast; the check's space not checked.

### WF13 · P2 · Buttons going enabled or disabled · snap

- **Where:** `press-animate` (`app/globals.css:427`) limits the transition to `translate` and `box-shadow`; the disabled looks are in `ui/system/button.tsx:29–34`.
- **Now:** colour, text and base swap in one frame. Measured: no transition starts on enable. Visible while typing in the purchase sheet (`disabled={!view.ready}`) and on the month capsule's arrows.
- **Should:** `background-color`, `border-color` and `color` on `effects.fast`; press unchanged.
- **ID:** `controls.disabled.try-an-unavailable-action`.
- **Android:** not checked.

### WF14 · P2 · Month header when it compacts · snap

- **Where:** `app/globals.css:1333–1339`, `ui/bars/month-heading.tsx:82–84`.
- **Now:** the row's height eases, but the name's size (`text-headline-small-compact`) and the range line (`hidden`) switch at once. Measured: only `min-height` animates.
- **Should:** the range fades on `effects.default` and the name scales with the row (transform, not font-size). Or make the whole change at once. Half and half is the problem.
- **ID:** `missing`. The old one (`navigation.header.scroll-under-a-top-bar-and-back`) is retired.
- **Android:** `Headers.tsx` and `MonthHeading.tsx` ease height and scale together on effectsDefault.

### WF15 · P2 · `motion-safe:ease-out` does nothing · misuse

- **Where:** `ui/ahead/forecast.tsx:124` (height), `ui/activity/activity-pocket.tsx:230` (width). No `ease-*` at all: `ui/ahead/ahead-content.tsx:487, 531` (`transition-[left]`).
- **Now:** the class is not generated (measured), so these moves use the effects-default colour curve.
- **Should:** `ease-standard-spatial-default` with its own duration. Add a lint or test that rejects `ease-out|ease-in|ease-in-out`.
- **ID:** `ahead.bar.review-projected-spending-and-targets`, `activity.pocket.filter`.
- **Android:** not checked.

### WF16 · P2 · Bars at two speeds, raw curves · inconsistent

- **Where:** `ui/plan/plan.css:155` (`var(--budget-plan) cubic-bezier(0.2, 0, 0, 1)`), `:158` (`calc(var(--budget-plan) * 2) ease-in`), `app/(app)/plan/plan-screen.tsx:400–414` (±30 px, `cubic-bezier(.2,0,0,1)`), `ui/reports/reports-pocket.tsx:21`, `ui/ahead/forecast.tsx:124`, `ui/activity/activity-pocket.tsx:230`, `ui/close/lock.css:314`.
- **Now:** a pocket's bars take 450 ms there and 193 ms on Home, Comptes and line bars. 450 ms is a budget for a whole sequence. `reports-pocket` and `lock.css` pair it with a spring curve made for another duration.
- **Should:** one bar timing, `standard.spatial.default`; `standard.spatial.slow` if a full-width pocket needs longer, but the same in all. Offsets from `--offset-shared-axis`, curves from tokens.
- **ID:** `plan.margin.preview`, `plan.pocket.jump`, `plan.save.save-a-line-or-group`, `reports.month.change-the-breakdown-month`, `close.radio.choose-what-happens-to-the-leftover`.
- **Android:** not compared.

### WF17 · P2 · Options in the line editor · misuse

- **Where:** `ui/plan/editor.module.css:187–192`.
- **Now:** `grid-template-rows var(--duration-spatial-fast)`: a height that overshoots over the fields below, and a 221 ms exit.
- **Should:** `standard.spatial.default` in, `exit` out (helper 2).
- **ID:** `plan.expand.reveal-plus-doptions-or-montants-differents`.
- **Android:** `Unfold` uses standard.spatialDefault with no overshoot.

### WF18 · P2 · Bars and pots starting from nothing · snap

- **Where:** `ui/objects/spending-bar.tsx:82–87`, `ui/objects/level-card.tsx:49–51`, `ui/objects/filled-pocket.tsx:49`; `.obj-pot-level` (`objects.css:508`).
- **Now:** `level > 0 ? <span className="obj-level"/> : null`, so a line's first expense pops in its bar; `over ? <span className="obj-hatch"/> : null` pops the stripes. `.obj-pot-level` has no transition outside Clôture: a pot changing from 20 % to 60 % jumps (measured). Nothing grows from 0 on arrival, as the Arrivals section says.
- **Should:** always mounted at size 0, or `@starting-style { inline-size: 0 }`; pot level on `standard.spatial.default`; stripes slide in from the plan mark (helper 6).
- **ID:** `home.bar.record-spending-against-a-line`, `home.over.spend-beyond-a-lines-plan`, `accounts.bar.review-a-pockets-savings-target`, `home.arrival`.
- **Android:** `FilledPocket.tsx` animates only the projection. `SpendingBar.tsx` has no animation of its own; the level inside it not checked.

### WF19 · P2 · Purchase sheet, month by month · snap

- **Where:** `ui/objects/purchase-sheet.tsx:98–113`, `.obj-month`, `.obj-month-level` (`objects.css:676–693`).
- **Now:** widths, `data-short` and the figures change at every key with no transition (measured), while the verdict above them fades with `useValueFade`.
- **Should:** widths on `standard.spatial.default`, figures with `useValueFade`.
- **ID:** `controls.result.update`, `plan.instalment.check-a-multi-payment-purchase`.
- **Android:** not checked.

### WF20 · P2 · Offline banner · snap

- **Where:** `ui/pocket/offline-banner.tsx:36` (`{online || home ? null : (<p …>)}`).
- **Now:** appears and leaves at once and moves the whole page by its height. It also toggles when going between Home and another tab.
- **Should:** height on `standard.spatial.default` with a fade, `exit` out, when the connection changes. At rest on a tab change.
- **ID:** `sync.offlineflow.reconnect-with-pending-transactions`.
- **Android:** not checked.

### WF21 · P2 · Slips · inconsistent

- **Where:** `ui/objects/slip-stack.tsx:173–192`, `:322` (`SlipList`); `ui/close/slip-pocket.tsx:85–90, 159–180`.
- **Now:** same gesture, two sets of values. Home: down on standard-spatial-default (193 ms), next one up on spatial-fast. Clôture: down on standard-spatial-slow (296 ms) with `--easing-exit`, up on standard-spatial-slow, pocket on spatial-default's duration with standard-spatial-slow's curve. In `SlipList` (_À faire_) a settled slip vanishes and the rows jump.
- **Should:** one set for both. A mismatched pair (duration of one spring, curve of another) is always wrong. The approval says "Down with medium", so the down move may stay longer than 150 ms; ask once and write it down. `SlipList` rows collapse like Activité's delete (`activity-screen.tsx:526`).
- **ID:** `home.slips.put-away`, `home.slips.bring-forward`, `close.step.continue-or-return-through-the-review`.
- **Android:** `SlipStack.tsx` uses standard.spatialDefault and spatialFast, like Home's web.

### WF22 · P2 · Page changes · dead or missing

- **Where:** whole app: no `startViewTransition` or `<ViewTransition>`. `docs/design/motion/principles.md` (Transitions table, back, wide detail) says web uses View Transitions.
- **Now:** `ScreenArrival` plays the entrance; the page being left cuts.
- **Should:** either correct the document (entrance only) or add `<ViewTransition>`: React is 19.3.1 and Next 16.5.1, whose guide says it needs no configuration in the App Router. I recommend correcting the document this round, because a trial touches every route and would give arrivals two owners.
- **ID:** `controls.arrival.open-a-new-destination`, `navigation.detail.return`, `navigation.back.cancel`.
- **Android:** native navigation.

### WF23 · P2 · Comptes badge · misuse, no exit

- **Where:** `app/globals.css:404–424`, `ui/bars/pending-badge.tsx:75, 92`.
- **Now:** opacity and scale both on spatial-fast, from `scale: 0.75` (the document says 0). At zero it unmounts at once.
- **Should:** scale on spatial-fast, opacity on `effects.default`, `exit` at zero.
- **ID:** `navigation.badge.receive-a-pending-transfer-count`.
- **Android:** `CountBadge.tsx` pops on spatialFast and fades on effectsDefault; exit not checked.

## P3

### WF24 · P3 · Menu: checkable items skip the stagger · inconsistent

`app/globals.css:1070` selects `[role="menuitem"]` only; `ui/system/menu.tsx:386` also renders `menuitemcheckbox`. Measured: those don't fade. Section titles don't either. Extend the selector. ID `controls.menu.open-more-actions`. Android: not checked.

### WF25 · P3 · Search, _Effacer_ button · snap

`ui/system/search-field.tsx:72` (`value ? (<IconButton label="Effacer" …`) mounts at the first letter. Fade on `effects.fast`, `exit` out. ID `controls.field.focus-type-in-or-clear-a-text-field`. Android: not checked.

### WF26 · P3 · Snackbar moves when "back to now" shows · snap

`ui/system/snackbar.tsx:66` changes `bottom` through `:root:has([data-back-to-now])`, with no transition. Use `translate` on `standard.spatial.default`. ID `controls.snack.undo-a-recent-change`. Android: not checked.

### WF27 · P3 · _Tout afficher_ tickets · snap

`ui/objects/ticket.tsx:128, 168, 187`: `hidden` is lifted from all tickets at once. Give the new ones `.pocket-arrive` with `--i`. ID `home.detail.open-a-scheduled-item` (closest; the action itself is `missing`). Android: `Ticket.tsx` has no animation.

### WF28 · P3 · Account path · snap

`ui/objects/account-path.tsx:84–106`: the `d` of the area, the line and the below-zero mark change at once while the figure beside them cross-fades. Cross-fade old and new path on `effects.default`. ID `accounts.amount.corriger-le-solde-or-corriger-le-reste-a-payer`. Android: `AccountPath.tsx` not checked.

### WF29 · P3 · Chevrons that don't turn · inconsistent

`Select` turns its chevron (`globals.css:600`). `ui/system/dialog-select.tsx:59` and `ui/objects/pick-row.tsx:35` don't while open, and _Plus d'options_ (`ui/activity/editor.tsx:584`) never does: a plain `<Icon>` and no CSS rule reads it. Rotate on spatial-fast. `pick-row` opens a native control, so stillness is fine there. ID `add.expand.open-plus-doptions`.

### WF30 · P3 · Empty state after the last item leaves · snap

The rows leave with motion, then `EmptyState` appears at once: it has no motion class of its own. Fade it on `effects.default` when it replaces content, never on first load. ID `controls.empty.use-the-first-action-in-an-empty-state`. Android: `EmptyState.tsx` has none either.

### WF31 · P3 · Slow skeletons don't arrive · inconsistent

`ui/system/screen-arrival.tsx:27`, `SWAP_WINDOW_MS = 2000`: content replacing a skeleton after 2 s cuts in, content before 2 s rises. A plain fade after the window would avoid the cut. ID `controls.skeleton.wait-for-a-list`.

### WF32 · P3 · Small wrong tokens · misuse

- `ui/system/button.tsx:~291`: the edge light has a duration and no `easing`, so it runs linear.
- `objects.css:748`: `.obj-pot-later` moves a size on an effects curve (`--easing-effects-default-fallback`).
- `ui/close/lock.css:319`: the chevron rotates on effects-default; every other one uses spatial-fast.
- `globals.css:895`: the tooltip's 500 ms hover delay is raw ("no token yet"). Add a token.

### WF33 · P3 · Amount typed in a sheet · inconsistent

`ui/objects/amount-entry.tsx` has no digit motion; Add's amount rolls each digit (`add/amount-motion.module.css`). Reuse Add's module. ID `add.keypad.enter-digits-comma-or-double-zero` (the sheet entry is `missing`). Android: `objects/AmountEntry.tsx` not checked.

### WF34 · P3 · Dead code · dead

- `.title-row` and `&[data-collapsed]` (`globals.css:1342–1349`): no component has the class. With it go `COLLAPSE_AFTER_PX` and the `data-collapsed` flag (`ui/bars/scroll-flags.tsx:17, 42`), which nothing else reads.
- `--budget-arrival` and `--scale-predictive-back`: not used on the web.
- `timing()` in `close/slip-pocket.tsx:52` repeats `webSpring`.
- `@starting-style` in `.pocket-accessory` (`globals.css:1323`): its element is always mounted, so it can only play on first load.

## "(not built yet)" in principles.md

| Name in the document            | Today                                                                                                                                                                                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.m-sheet-in`, `.m-sheet-out`   | Entrance built twice: `.pocket-picker[open]` works, `.obj-sheet[open]` is overridden (WF1). The slide out is not built (WF2).                                                                                                                                |
| `.m-banner-open`, `.m-collapse` | No shared class. Four separate versions: `.obj-panel`, `activity-screen.tsx:526`, `plan/plan-bars.tsx:167`, `editor.module.css .options`.                                                                                                                    |
| `.m-digit-roll`                 | Built as `add/amount-motion.module.css` (Add only).                                                                                                                                                                                                          |
| `.m-bar-grow`                   | Not built. `.obj-level` and `MOVES` (`line-bar.tsx:16`) animate changes only (WF18).                                                                                                                                                                         |
| `.m-highlight-swipe`            | Not built. `.m-swipe-follow` only follows a changing figure.                                                                                                                                                                                                 |
| `.m-crossfade`                  | **Built** (`globals.css:948`). The rows for the auto-logged bill, the badge and the row you come back to still say it isn't. The badge count uses `useValueFade`; the returned row uses a background transition on effects-slow (`transaction-row.tsx:189`). |
| Pencil → ink                    | Not checked (Home and Comptes lanes).                                                                                                                                                                                                                        |

## Browser primitives

- **`@starting-style` with `allow-discrete`:** used the same way in menu, dialog, picker, tooltip and Add's second action. The snackbar uses it to enter and a `data-leaving` copy to leave. The gap is not the CSS but owners that unmount or empty the dialog first (WF3, WF4).
- **Tailwind `starting:`:** two places (`activity-screen.tsx:504`, `activity/editor.tsx:364`), entrance fade only. Fine.
- **`interpolate-size`, `calc-size`, `::details-content`:** never used. Heights use the grid `0fr`/`1fr` trick, in four variants with three different tokens.
- **Cascade:** `objects.css` is in `@layer components`, `globals.css` motion is not. Any `objects.css` motion on an element that also has a `pocket-*` class loses silently, which is WF1.

## Checked and right

- Menu: enters from its anchor, leaves at 150 ms, fades when reduced.
- Tooltip, and snackbar enter and exit.
- Switch, checkbox, radio: spring, and cross-fade when reduced.
- Chip with a leading icon; field focus halo; state layers; press.
- Picker entrance: slides up on a phone, scales from medium.
- Pocket pager: native scroll, dots on spatial-fast, at once when reduced.
- `.obj-second` and `.obj-panel` at once under reduced motion: approved.
- Date field: native. Skeletons: static on purpose. Button progress: static when reduced.
- `RowFades`, `SettlingAmounts`, `CrossFade`: cancel properly, keep the fade when reduced.
- Hero figure's roll and its hand-over.
- `useSheet` in Home: the only owner that keeps content until the sheet has left.
- Activité's delete: row collapses at 150 ms.

## Not checked

- Safari, Firefox and real phones; the running app (measurements used sample markup).
- Android beyond the lines above. Haptics.
- Whether the month's content on Home fades when the month changes (Android has `MonthFade`): Home lane.
- Keypad key travel against the catalogue; Add button's rotation and rim.
- The screens themselves (accounts, reports, plan, close, check-in, setup): other lanes. I only read the CSS and shared parts they use.
- `pnpm motion:check`, `motion:test` and unit tests: not run, no source changed.
