# Production motion integration · review record

This is an implementation checkpoint on `codex/production-motion`, based on `f7ff492e`. Read the [coverage report](../coverage.md) for the full backlog, [flow contracts](flows.md) for the four scenarios and [adoption record](certification.md) for the earlier documentation gate. The original 296 interactions became 318 at adoption. The month-close indicator brings that count to 319.

## Scope and evidence

These revisions address selected owners in each family. Each interaction link below gives the responsible components, screen contract, production paths, platform differences, reduced behavior, haptic and playable sample. The commit for each batch contains the reviewed revisions. Later fixes supersede earlier measurements.

No interaction is marked verified. See the [generated totals](../coverage.md) for the latest platform breakdown. A preview, an isolated test or an emulator recording cannot supply physical device evidence. Desktop and Android screen readers, physical haptics, predictive back and the complete theme, size and interruption matrix remain open. No admin UI or preview runtime entered the apps.

### Remaining production work

- Open decisions include native, inherited and intentionally static cases. Use the individual disposition and owner in the [backlog](../coverage.md) before changing any of them.
- Outstanding visual work includes checking in-bounds confirmation feedback at successful saves, grouping during rapid amount entry, route-specific detail transitions, report history and range reversal, and setup and recovery acknowledgements. This pass preserved the shipped owners where the new choreography has yet to be reconciled.
- The [review protocol](review.md) requires per-platform evidence. Review dynamic type, switch and star reversal, cancellation during a live transfer, predictive back, screen-reader cadence and physical haptics before promoting any record.

## Connected flows

| Flow                                                             | Observed                                                                                                                                                                                                                                        | Remaining evidence                                                                                                         |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [Quick Add](../../motion-library.html#sample-quickFlow)          | Compact browser tests cover invalid entry, touch hold, cancellation, 4,20 € on Courses and Undo. Available funds move from 785,65 € to 781,45 €. Planned spending falls from 277,80 € to 273,60 €. The forecast stays 507,85 € and never rolls. | Emulator notice branches passed. Check interrupted return and physical cues on hardware.                                   |
| [Activity](../../motion-library.html#sample-activityFlow)        | Web keyboard deletion, restore and focus. Android tests cover competing contacts, threshold and rejected local deletion.                                                                                                                        | Emulator deletion and cancellation passed. Check hardware scrolling and TalkBack.                                          |
| [Upcoming payment](../../motion-library.html#sample-paymentFlow) | A web payment of 71,20 € against 68 € planned changes the forecast by 3,20 € to 504,65 €. Two digits roll. A remote expense fades.                                                                                                              | Android cancellation, original confirmation, Undo and revised payment exercised. Inspect pencil-to-ink timing on hardware. |
| [Offline sync](../../motion-library.html#sample-offlineFlow)     | Playwright saved 4,44 € outside the plan locally, blocked sending, simulated a failed POST and reconnected. Exactly one copy reached the test relay. No second roll.                                                                            | Check status timing, Android retry and first versus repeated offline notices.                                              |

## Verification log

- At `0db1cf73`, a clean local clone passed `scripts/swarm/check.sh` (8,578 tests passed, two skipped) and `pnpm verify` (405 browser cases passed, one skipped, Metro bundle, builds, typechecks and offline preview checks). No JavaScript limit was raised. Activity originally missed its 437 kB limit by 32 bytes. Moving first-badge entry into CSS fixed that regression.
- The original workspace also contains unrelated untracked skills and an audit. Its unfiltered `pnpm verify` stopped at 60 Biome errors. The isolated run used the same committed source and frozen lockfile. No lint exceptions or dependency changes were needed.
- The offline preview run covered 71 specimens, 319 interaction links, both themes, reduced motion, Axe and four simulated flows on both platforms. Web production tests used the existing synthetic account fixtures. The local comparison reel uses the web development kit. It also includes Android recordings for hold, save, cancelled swipe, deletion, Undo and a modified bill. It samples 390 and 1280 px in light and dark, full and reduced, with speed controls and per-frame geometry traces. The switch, checkbox and segment hit rectangles stayed fixed. The Add face traveled inside the extended hit region. Edge presses are checked separately.
- Screenshot pairs include deliberate mid-press differences, seeded identifiers and timestamps, scroll and capture timing differences in dialogs, and some subpixel text changes. Inspect the remaining emoji picker and full-page screenshot differences manually. Pixel equivalence across all configurations remains open.
- Android ran on a disposable arm64 emulator with a seeded offline budget, using the [release gesture harness](../../../../scripts/gestures/README.md) with its debuggable manifest. A full non-setup run kept records, clocks and the active screen intact for 40 gestures. A later Activity run under concurrent builds reported one unexpected screen after a tap on a moving list, with unchanged storage. All eight Activity cases passed on repeat. Keep this intermittent result open. Setup step 5 requires a different fixture.
- Outside system bars, 12 of 13 Android screenshot pairs on the final build matched exactly. The return-to-Home capture had residual differences around the digits. The keypad's one-pixel baseline shift was corrected. A simulated zero-distance swipe failed to clear on both builds. A real stationary DOWN, hold and UP in the emulator cleared the draft, which was then re-entered and saved. The separate dark 150% font exercise used Remove animations.
- Keypad recording runs reported 32 ms median frame time before and 36 ms after, with 477 versus 247 frames. The headless emulator, recording overhead and concurrent workloads make these unsuitable for a performance sign-off. Repeat on a physical release-equivalent device. No physical haptic or screen-reader result is inferred.
- Android Quick Add displayed the first saved-offline notice and the subsequent save stayed silent. Activity preserved the row on a short swipe and on retreat below threshold, then deleted and restored the seeded expense on Undo. For Électricité, system back cancelled the sheet, the original 68 € payment was confirmed and undone, and confirming 71,20 € after the grocery expense left 778,25 € available and 504,65 € forecast. The Android emulator was deliberately offline throughout. Real reconnect and failure recovery were exercised on web only.

The batch 15 documentation pass ran `pnpm motion:build` without changes to generated files, `pnpm motion:impact --base f7ff492e --require-evidence`, `pnpm motion:check` and `pnpm motion:test` (18 Node tests plus offline Chromium). The app verification above used the last production and test revision. Later results appear below.

## Release checks for batches 16–23

The last full run used `e605c080`. Batches 16–23 touch 40 tracked motion surfaces since `f2904e60` (25 web, 14 Android and the shared token source). The evidence checks passed for those files and for the integration base `f7ff492e`. The online service, signing configuration, customer data and admin interface were outside this work.

- **Clean checkout.** At `e605c080`, `pnpm verify --docker` passed the Android Metro bundle, production web build, unit and integration suites and Docker smoke checks. Browser results were 408 passed, one skipped and one recovery contrast failure. Batch 24 addresses that failure. The full `scripts/swarm/check.sh` run at `32cf4fc1` passed 8,608 tests with two skips. At `e605c080`, `scripts/swarm/check.sh mobile` passed 3,380 tests with two skips, plus motion, lint and typecheck.
- **Shared workspace.** Unfiltered `pnpm verify` still reports 60 Biome findings in the unrelated untracked skills and design audit. They were left untouched. No lint rules, limits or timeouts were relaxed. A previous concurrent run hit a 30-second legacy sync test timeout.
- **Catalogue.** `pnpm motion:check` and `pnpm motion:test` passed. The 19 Node tests and offline Chromium checks cover all 71 examples and 319 links, both themes, full and reduced motion, Axe and four simulated flows on both platforms. Those counts describe the reference library. Production remains at 51 partial and 226 unverified decisions on web, 44 partial and 244 unverified on Android. No verified claims.
- **Production web.** Playwright covered local balance roll versus background cross-fade, Undo from Activity, the 71,20 € electricity confirmation and reversal, quick correction, month navigation, focused picker dismissal, compact widths, 200% zoom, rapid dialog reopening, report timing and route budgets. The Quick Add fixture still leaves the in-plan forecast at 507,85 €. Review of expanded emoji picker and edit captures found different scroll offsets. The account captures include different sticky control positions. The stills alone cannot establish whether these differences are visible jumps.
- **Android.** Before the final transfer refinements, 40 gesture cases across the non-setup screens and eight step-five cases on a separate test-only setup fixture left the stored records, clocks and active screens intact. This includes a successful repeat of the earlier intermittent Activity case. The test-only routing changes stayed in a disposable checkout. A later arm64 recording captured 4,20 € → 4,2 € → 0 → 4,20 €, suggestions and return in the normal and enlarged 150% reduced runs. Batch 23 records a separate final transfer replay. The recorded keypad sample reported 118 janky frames of 399 and 30 ms median frame time. Emulator load and recording overhead preclude a performance sign-off.
- **Scope.** The [locked prototypes](../../prototypes/README.md) show full pocket pages and a Comptes menu for Home visibility. This integration preserves the shipped account strip, stationary budget and star control. Reconcile those layouts separately when adopting the new screen designs.
- **Open review.** Recheck large text, rapid interruption, screen-reader announcement cadence, route-specific transitions, physical haptics, predictive back and real-device frame pacing. The release recordings and visual comparisons sample selected states. They do not cover every interaction in every configuration. The release uses the focused rerun in batch 24. A second full run was intentionally omitted.

## Batch index

Use `git show <revision>` for source and tests, `pnpm motion:find <ID>` for the effective specification and [revision receipts](../coverage/surfaces.json) for each current implementation digest. Reverse dependent fixes in reverse order and regenerate the catalogue after resolving any shared records.

## Motion · 01 · Pilot · results and account paging

### Coverage

`adf9c859` · Android and web · HomePages, ResultStrip

[home.accounts.select](../coverage.md#interaction-home.accounts.select) · [home.accounts.swipe](../coverage.md#interaction-home.accounts.swipe) · [home.accounts.keyboard](../coverage.md#interaction-home.accounts.keyboard) · [home.accounts.reorder](../coverage.md#interaction-home.accounts.reorder) · [controls.result.update](../coverage.md#interaction-controls.result.update)

### Decisions

- Keep scrolling within the account strip. Retarget each marker inside a fixed button and ignore height-only resizes. Snap on reduced motion.
- Keep result nodes mounted, fade only the current value and keep the existing announcement delays in both motion modes.

### Implementation

Keep the existing computed-result pause. The pager moves the account strip alone and keeps the budget fixed. Reduced mode snaps the position. Recheck screen reader timing during bursts of edits.

### Verification

- HomePages.test.tsx passed after the position spring was corrected. home-pages.spec.ts exercises keyboard, swipes and stable target bounds. Device review pending.
- ResultStrip suites passed on both platforms. Recheck rapid editing with large text and TalkBack.

### Catalogue

[pager](../../motion-library.html#sample-pager) · [quiet](../../motion-library.html#sample-quiet). See linked platform records for outstanding evidence.

## Motion · 02 · Buttons and CTAs

### Coverage

`a2d18a52` · Android and web · Buttons, PressBase, AddButton, AddScreen

[controls.button.press](../coverage.md#interaction-controls.button.press) · [controls.button.cancel](../coverage.md#interaction-controls.button.cancel) · [add.open](../coverage.md#interaction-add.open)

### Decisions

- Reuse stationary press target, spring and cancellation. The Add face shares travel without a second event handler.
- Lift the lip relative to the pressing face and turn the plus inside its box. Release, blur and drag off reverse the same transition. Reduced motion keeps the original press.

### Implementation

Use one travel value for the face and the in-bounds accent. Keep existing press haptics, targets, disabled states and reduced press behavior. There is no delayed navigation to show a check.

### Verification

- Android press and Add tests passed including half-travel and reduced motion. Verify haptic feel on hardware.
- Press, button and motion Vitest suites passed. Compare press.spec.ts with kit captures.

### Catalogue

[press](../../motion-library.html#sample-press) · [add](../../motion-library.html#sample-add). See linked platform records for outstanding evidence.

## Motion · 03 · Icons and contextual rewards

### Coverage

`42197d16` · Android and web · AccountRow, Badges, ResultStrip

[accounts.star.toggle](../coverage.md#interaction-accounts.star.toggle) · [navigation.badge.receive-a-pending-transfer-count](../coverage.md#interaction-navigation.badge.receive-a-pending-transfer-count) · [controls.result.update](../coverage.md#interaction-controls.result.update)

### Decisions

- Settle on an observed off-to-on change only. Preserve the switch, focus and haptic owners. Reduced motion suppresses scale.
- Keep the badge mounted. Fade count changes without moving the icon. Android scales only a new badge after store readiness.
- Reuse the same bounded fade for result figures and pending counts.

### Implementation

The visibility study remains out of production. Only an observed local success earns the star. The later review covers remote writes and first counts.

### Verification

- Account, badge, dock and result unit suites passed. Main account remains fixed.
- CountBadge test failed for a repeated pop and now passes. Dock large text tests passed.
- ResultStrip and pending badge tests passed.

### Catalogue

[star](../../motion-library.html#sample-star) · [badge](../../motion-library.html#sample-badge) · [quiet](../../motion-library.html#sample-quiet). See linked platform records for outstanding evidence.

## Motion · 04 · Selection controls

### Coverage

`9468f47b` · Android and web · SelectionControls, SegmentedButtons

[add.toggle.mark-a-reimbursement](../coverage.md#interaction-add.toggle.mark-a-reimbursement) · [plan.toggle.enable-automatic-logging-subscription-or-rollover](../coverage.md#interaction-plan.toggle.enable-automatic-logging-subscription-or-rollover) · [add.segment.choose-depense-revenu-or-virement](../coverage.md#interaction-add.segment.choose-depense-revenu-or-virement) · [plan.segment.switch-lignes-and-a-venir](../coverage.md#interaction-plan.segment.switch-lignes-and-a-venir)

### Decisions

- Use one colour transition for track, outline, thumb and mark. Ignore disabled press expansion. Retain the native semantic haptic.
- Cap check slot travel while allowing the mark to settle. Retain stacked adaptive options and snap spatial properties under reduced motion.

### Implementation

Keep existing form semantics. Interpolate the switch track and cap the segment slot. Recheck rapid reversals with large type on hardware.

### Verification

- Switch regression failed before interpolation. 85 focused control tests passed.
- Segment and selection tests passed. Check the selection at enlarged text and rapid reversals.

### Catalogue

[toggle](../../motion-library.html#sample-toggle) · [segment](../../motion-library.html#sample-segment). See linked platform records for outstanding evidence.

## Motion · 05 · Input and keypad

### Coverage

`c2d2ac22` · Android and web · Keypad, AmountEntry, AddScreen, TextFields

[add.keypad.enter-digits-comma-or-double-zero](../coverage.md#interaction-add.keypad.enter-digits-comma-or-double-zero) · [add.keypad.press-backspace](../coverage.md#interaction-add.keypad.press-backspace) · [add.keypad.hold-backspace](../coverage.md#interaction-add.keypad.hold-backspace) · [add.validate.continue-with-zero-or-no-amount](../coverage.md#interaction-add.validate.continue-with-zero-or-no-amount)

### Decisions

- Keep the live number and caret intact. React at the active glyph using key travel. Cancel web holds on blur, hidden tab, unmount and touch escape. Keep native clear semantics.
- Retain error space and fade the corrected message separately from the action button.

### Implementation

Animate the key and keep the editable draft authoritative. Verify physical hold, back and rejected entry. Per-digit entry in the editable amount remains open.

### Verification

- 204 amount, draft and keypad tests passed. Home Playwright reproduced a late clear on blur before the fix and passed afterward.
- Quick Add browser test entered 4,20 after invalid entry, erased, restored and saved with Undo. Home paging test passed.

### Catalogue

[keypad](../../motion-library.html#sample-keypad) · [validate](../../motion-library.html#sample-validate). See linked platform records for outstanding evidence.

## Motion · 06 · Navigation

### Coverage

`c7bb7aa7` · Android and web · NavigationDock, TopAppBars, MonthSwitcher

[navigation.dock.switch-between-accueil-activite-plan-and-comptes](../coverage.md#interaction-navigation.dock.switch-between-accueil-activite-plan-and-comptes) · [navigation.header.scroll-under-a-top-bar-and-back](../coverage.md#interaction-navigation.header.scroll-under-a-top-bar-and-back) · [navigation.months.tap-the-month-heading](../coverage.md#interaction-navigation.months.tap-the-month-heading)

### Decisions

- Keep links fixed and move only the indicator from its current painted rect. Cancel on resize and preference changes. Android keeps its existing UI-thread marker.
- Account for the height the sticky header just lost before expanding again. Retain the Android header spring.
- Ignore synthetic hover until pointer movement without overriding keyboard focus or touch.
- Keep hover away from the travelling marker. Use a non-overshooting header spring and remove spatial interpolation with reduced motion.

### Implementation

Keep Android navigation and predictive back. Resize cancels marker travel. The sticky threshold accounts for the collapsed height. Recheck Android system back and keyboard dismissal.

### Verification

- 68 web and 216 Android tests passed, one skipped. Dock transition and reduced motion passed in compact Playwright.

### Catalogue

[dock](../../motion-library.html#sample-dock) · [header](../../motion-library.html#sample-header) · [months](../../motion-library.html#sample-months). See linked platform records for outstanding evidence.

## Motion · 07 · Containers

### Coverage

`280a1814` · Android and web · Tooltips

[controls.tooltip.hover-or-focus-an-icon-button](../coverage.md#interaction-controls.tooltip.hover-or-focus-an-icon-button) · [controls.tooltip.hold-an-icon-button](../coverage.md#interaction-controls.tooltip.hold-an-icon-button)

### Decisions

- Keep the anchored spring on entry. Give exit its own shorter scale and display duration.
- Reject stale measurements and never reshow a served Compose tooltip on resize. Retain the native long press.

### Implementation

The web tooltip keeps its anchor on exit. Android Compose retains long-press ownership. Existing sheet and dialog focus management stays in place.

### Verification

- 114 container tests passed. Playwright sampled 15 frames of tooltip centering and measured the exit before and after the fix.

### Catalogue

[tooltip](../../motion-library.html#sample-tooltip). See linked platform records for outstanding evidence.

## Motion · 08 · Money and budgets

### Coverage

`3783358c` · Android and web · HomeScreen, HomeWeb, Dividers, DayHeader, LineRow, Lists, HeroAmount, SummaryFigures, Money, LineProgress, PotTile, ComingMonthRow

[home.arrival](../coverage.md#interaction-home.arrival) · [home.balance.local](../coverage.md#interaction-home.balance.local) · [home.balance.zero](../coverage.md#interaction-home.balance.zero) · [home.bar.record-spending-against-a-line](../coverage.md#interaction-home.bar.record-spending-against-a-line) · [home.over.spend-beyond-a-lines-plan](../coverage.md#interaction-home.over.spend-beyond-a-lines-plan)

### Decisions

- Share the existing arrival and balance ceilings between the reference checks, web and Android. Include the dismissal in the budget.
- Keep only committed figures selectable. Retarget running columns by place. End motion when hidden or reduced. Include stagger in the shared ceiling.
- Clamp the existing standard fill spring on reversals without changing the model or overspending boundary.

### Implementation

Use shared ceilings for arrival and settlement. Preserve financial eligibility and the current value for selection and announcements. Recheck sign crossings and undo under load.

### Verification

- 19 token, 29 web and 57 Android unit tests passed. Playwright checked own, remote, reduced, interrupted and unchanged forecast paths (3 passed).

### Catalogue

[arrival](../../motion-library.html#sample-arrival) · [balance](../../motion-library.html#sample-balance) · [bar](../../motion-library.html#sample-bar) · [over](../../motion-library.html#sample-over). See linked platform records for outstanding evidence.

## Motion · 09 · Lists and gestures

### Coverage

`0a852a2a` · Android and web · TransactionRow, PendingTransferRow, Snackbars, SyncStatus, Money, ResultStrip, AccountRow, DayHeader, LoanRow

[activity.swipe.swipe-left-and-release-below-threshold](../coverage.md#interaction-activity.swipe.swipe-left-and-release-below-threshold) · [activity.activityflow.swipe-past-the-threshold-and-release](../coverage.md#interaction-activity.activityflow.swipe-past-the-threshold-and-release) · [accounts.swipe.swipe-a-pending-transfer-to-ignore-it](../coverage.md#interaction-accounts.swipe.swipe-a-pending-transfer-to-ignore-it) · [sync.quiet.receive-an-automatic-date-or-list-change](../coverage.md#interaction-sync.quiet.receive-an-automatic-date-or-list-change)

### Decisions

- Abort on multiple or missing touches even after activation. Keep threshold, release, ignore, haptic and TalkBack owners unchanged.
- Retire an inert outgoing copy when its row returns, scope changes or the parent unmounts. Retain the passive fade.

### Implementation

Keep the 40% release threshold, existing horizontal arbitration, TalkBack action and toggleOn/toggleOff cues. Pending transfer Ignore keeps its separate treatment. Hardware feel remains open.

### Verification

- 333 focused Activity and gesture tests passed. A second contact in a move batch failed before the fix. Emulator baseline gesture run retained records, clock and selected screen.

### Catalogue

[swipe](../../motion-library.html#sample-swipe) · [activityFlow](../../motion-library.html#sample-activityFlow) · [quiet](../../motion-library.html#sample-quiet). See linked platform records for outstanding evidence.

## Motion · 10 · Loading and sync

### Coverage

`ce952510` · Android and web · Progress, Buttons

[devices.progress.wait-for-initial-synchronization](../coverage.md#interaction-devices.progress.wait-for-initial-synchronization) · [devices.progress.rotate-keys-after-removal](../coverage.md#interaction-devices.progress.rotate-keys-after-removal) · [safety.progress.restore-with-the-recovery-phrase](../coverage.md#interaction-safety.progress.restore-with-the-recovery-phrase) · [sync.progress.activer-and-upload-the-local-budget](../coverage.md#interaction-sync.progress.activer-and-upload-the-local-budget) · [close.loading](../coverage.md#interaction-close.loading) · [controls.disabled.try-an-unavailable-action](../coverage.md#interaction-controls.disabled.try-an-unavailable-action)

### Decisions

- Interpolate only reported progress with the non-overshooting standard spring. Keep actual values, callbacks and native ownership.
- Morph only the full-size busy indicator. Cancel when hidden, reduced or unmounted. Preserve the delayed label and native Android Compose indicator.
- Keep disabled face free of press utilities, including decorative selectors.

### Implementation

Only live operations own progress. Preserve actual counts, native prompts, valid pairing codes and the existing delayed loader. Verify in-flight interruption at reduced speed.

### Verification

- 219 web and 533 Android tests passed, including progress retargeting, snap, reduced motion and semantic value tests.
- Disabled button test failed with active selectors in static markup and passed after their removal.

### Catalogue

[progress](../../motion-library.html#sample-progress) · [loader](../../motion-library.html#sample-loader) · [disabled](../../motion-library.html#sample-disabled). Added the approved close.loading decision with separate browser and Compose ownership.

## Motion · 11 · Setup and completion

### Coverage

`d1db7009` · Android and web · SetupProgress

[setup.step.continue-to-the-next-setup-step](../coverage.md#interaction-setup.step.continue-to-the-next-setup-step) · [setup.step.skip-an-optional-step](../coverage.md#interaction-setup.step.skip-an-optional-step) · [setup.step.return-to-a-previous-step](../coverage.md#interaction-setup.step.return-to-a-previous-step)

### Decisions

- Retarget only the well color on the shared effects spring. Keep the dashed skip, current title, accessibility ownership and reduced cross-fade in place.

### Implementation

Tint fixed wells in place with the effects spring. Leave skipped outlines stationary. Success still follows the application result. Recovery, prompts and lock dismissal retain their owners.

### Verification

- 285 web and 21 Android tests passed including setup, skip, reverse, ResultStrip and StartDaySheet. Physical review is open.

### Catalogue

[step](../../motion-library.html#sample-step). See linked platform records for outstanding evidence.

## Motion · 12 · Connected interactions and review fixes

### Coverage

`2ce56c5b` · Android and web · AccountRow, TransactionRow, PendingTransferRow, Snackbars, Keypad, AmountEntry, AddScreen, Badges, HeroAmount, SummaryFigures, Money, HomeScreen, HomeWeb, SyncStatus, ResultStrip, DayHeader, LoanRow, AddButton, Buttons

[accounts.star.toggle](../coverage.md#interaction-accounts.star.toggle) · [activity.swipe.swipe-left-and-release-below-threshold](../coverage.md#interaction-activity.swipe.swipe-left-and-release-below-threshold) · [activity.activityflow.swipe-past-the-threshold-and-release](../coverage.md#interaction-activity.activityflow.swipe-past-the-threshold-and-release) · [accounts.swipe.swipe-a-pending-transfer-to-ignore-it](../coverage.md#interaction-accounts.swipe.swipe-a-pending-transfer-to-ignore-it) · [add.keypad.enter-digits-comma-or-double-zero](../coverage.md#interaction-add.keypad.enter-digits-comma-or-double-zero) · [add.keypad.press-backspace](../coverage.md#interaction-add.keypad.press-backspace) · [add.keypad.hold-backspace](../coverage.md#interaction-add.keypad.hold-backspace) · [navigation.badge.receive-a-pending-transfer-count](../coverage.md#interaction-navigation.badge.receive-a-pending-transfer-count) · [home.balance.local](../coverage.md#interaction-home.balance.local) · [home.balance.zero](../coverage.md#interaction-home.balance.zero) · [sync.quiet.receive-an-automatic-date-or-list-change](../coverage.md#interaction-sync.quiet.receive-an-automatic-date-or-list-change) · [add.open](../coverage.md#interaction-add.open) · [controls.disabled.try-an-unavailable-action](../coverage.md#interaction-controls.disabled.try-an-unavailable-action)

### Decisions

- Scale only after a successful local toggle, including the Android accessible action. Keep remote updates and reduced motion to a color fade.
- Keep the threshold and existing haptics. Restore the same keyed row after write refusal, including reduced and TalkBack actions. Ignore retains its existing recovery.
- Touch escape uses the painted stationary hit area, including the depth extension. Keep cancellation, long hold and caret rules.
- Enter only on loaded empty to positive. Leave initial hydration quiet. Changing counts still reuse the bounded opacity treatment.
- End after every staggered strip finishes. Keep Android endpoints paired through layout so Undo can reverse the same running columns.
- Invalidate unconsumed local motion when the record revision advances. Read the current revision without subscribing controls. Preserve write order and storage.
- Retain the Add lip and plus on enabled press. Disabled faces carry no active-state selectors.

### Implementation

Rejection restores the same Activity row. A new store revision invalidates stale web rewards. Reverse the Android digit sequence without replacing the active columns. Release and interruption stay in the original event paths.

### Verification

- Remote-star Playwright failed with an unexpected reward. Now the remote fill is quiet and a keyboard toggle rewards once. Physical Android review remains open.
- Rejection test failed with disabled gesture before restoration. All 328 Activity and accounts tests passed.
- Playwright held one pixel inside the moving key and verified clear, cancellation and draft accuracy.
- The first badge regression is covered by the subsequent CSS entry test.
- 28 Android hero and 36 web tests passed. Playwright checked own, remote, reduced, interrupted and flat forecasts. Hardware interruption review remains open.
- The stale marker test failed before revision checks and passes with them. Local, remote and reduced Playwright coverage passed.
- The Add face moved within its extended hit area. Disabled markup and press coverage passed.

### Catalogue

[star](../../motion-library.html#sample-star) · [swipe](../../motion-library.html#sample-swipe) · [activityFlow](../../motion-library.html#sample-activityFlow) · [keypad](../../motion-library.html#sample-keypad) · [badge](../../motion-library.html#sample-badge) · [balance](../../motion-library.html#sample-balance) · [quiet](../../motion-library.html#sample-quiet) · [add](../../motion-library.html#sample-add) · [disabled](../../motion-library.html#sample-disabled). See linked platform records for outstanding evidence.

## Motion · 13 · Android digit alignment

### Coverage

`428f6167` · Android · Keypad, AmountEntry, AddScreen

[add.keypad.enter-digits-comma-or-double-zero](../coverage.md#interaction-add.keypad.enter-digits-comma-or-double-zero) · [add.keypad.press-backspace](../coverage.md#interaction-add.keypad.press-backspace) · [add.keypad.hold-backspace](../coverage.md#interaction-add.keypad.hold-backspace)

### Decisions

- Animate the original text directly. Avoid rounding its position twice through an extra layer. Keep erase, press feedback and TalkBack actions intact.

### Implementation

Keep the original digit text as a direct child of the face. The extra wrapper rounded a second time. Resting captures now match for entry and single erase outside system bars.

### Verification

- Resting captures exposed a one physical pixel change. New parent test failed before the correction. 37 keypad and Add tests passed. Repeated entry and erase screenshots matched outside the system bars.

### Catalogue

[keypad](../../motion-library.html#sample-keypad). See linked platform records for outstanding evidence.

## Motion · 14 · First badge and failed sync

### Coverage

`661aef63` · web · Badges

[navigation.badge.receive-a-pending-transfer-count](../coverage.md#interaction-navigation.badge.receive-a-pending-transfer-count)

### Decisions

- Enter only on empty to positive after hydration. The shared CSS spring owns scale and fades in place under reduced motion. Clean up when the count changes.

### Implementation

Move entrance to CSS and leave the count fade on subsequent changes. Eight initial-load checks passed with original budgets. The relay received one transaction after recovery.

### Verification

- Production Activity exceeded the 437 kB limit by 32 bytes. Moving entry to CSS restored compliance. All eight first-load tests, badge restore and failed offline resend passed.

### Catalogue

[badge](../../motion-library.html#sample-badge). See linked platform records for outstanding evidence.

## Motion · 15 · Pilot totals and Add branches

### Coverage

`0db1cf73` · Android and web · TotalRow, AddButton, AddScreen, HeroAmount, Keypad, Buttons, SyncStatus, Snackbars, TextFields

[controls.total.static](../coverage.md#interaction-controls.total.static) · [controls.total.disclose](../coverage.md#interaction-controls.total.disclose) · [add.open](../coverage.md#interaction-add.open) · [add.step.continue](../coverage.md#interaction-add.step.continue) · [add.edit.open](../coverage.md#interaction-add.edit.open) · [add.expense.save-suggestion](../coverage.md#interaction-add.expense.save-suggestion) · [add.save.explicit](../coverage.md#interaction-add.save.explicit) · [add.save.offline](../coverage.md#interaction-add.save.offline) · [add.save.interrupt](../coverage.md#interaction-add.save.interrupt) · [add.save.failure](../coverage.md#interaction-add.save.failure) · [add.validate.continue-with-zero-or-no-amount](../coverage.md#interaction-add.validate.continue-with-zero-or-no-amount)

### Decisions

- Keep the amount still. Web inherits the heading chevron. Android delegates disclosure to its containing row. No second motion or haptic.
- Preserve current modal and step motion, including Android native editing. Keep the validation fade within the helper slot. Only successful writes close the form. Undo, offline notice and silence retain their shipped branches.

### Implementation

On Android the static total is label and money text. On web the containing heading owns the chevron. Preserve the existing save branches, native edit route and validation area.

### Verification

- One web and two Android tests passed. Compared closed and expanded markup and checked the stacked layout at 130 percent.
- Quick Add Playwright covered invalid entry, cancellation, draft, suggestion, save, offline failure, retry and Undo. Android AddScreen tests and emulator entry, back and dark 150 percent captures were reviewed. On-device save and haptics remain open.

### Catalogue

[expand](../../motion-library.html#sample-expand) · [add](../../motion-library.html#sample-add) · [next](../../motion-library.html#sample-next) · [detail](../../motion-library.html#sample-detail) · [quickFlow](../../motion-library.html#sample-quickFlow) · [save](../../motion-library.html#sample-save) · [offlineFlow](../../motion-library.html#sample-offlineFlow) · [pending](../../motion-library.html#sample-pending) · [retry](../../motion-library.html#sample-retry) · [validate](../../motion-library.html#sample-validate). See linked platform records for outstanding evidence.

## Motion · 16 · Confirmation, check-in and setup

### Coverage

`a2ba416b` · Web and Android · CloseScreen, CheckInScreen, StepFrame

[close.close.cloturer-the-budget-month](../coverage.md#interaction-close.close.cloturer-the-budget-month) · [check-in.finish.terminer-the-weekly-review](../coverage.md#interaction-check-in.finish.terminer-the-weekly-review) · [controls.retry.retry-a-failed-request](../coverage.md#interaction-controls.retry.retry-a-failed-request) · [setup.finish.commencer](../coverage.md#interaction-setup.finish.commencer)

### Decisions and implementation

- Reuse · Reveal the existing mark after local success, with reduced fade and no navigation delay or extra haptic.
- Reuse · Guard confirmation synchronously until failure or exit. Keep immediate navigation in both modes.
- Reuse · Share the synchronous guard with earlier retry callbacks, release on failure and preserve the original route and announcement.

### Verification

- Close, setup and check-in passed 165 web and 261 mobile tests and both typechecks. Offline references reviewed in both modes. Physical and screen reader evidence pending.
- Check-in duplicate submission reproduced then covered in both suites. Hardware and spoken review pending.
- Setup overlapping retry reproduced and tested in both suites. Screen reader and physical checks pending.

### Catalogue

- Verify mark visibility before immediate navigation, reduced settings and device announcement.
- Immediate exit retained. Review route acknowledgement and speech on device, including retry.

## Motion · 17 · Amount editing

### Coverage

`3451cba8` · Web and Android · AddScreen, AmountEntry and Keypad

[add.keypad.enter-digits-comma-or-double-zero](../coverage.md#interaction-add.keypad.enter-digits-comma-or-double-zero) · [add.keypad.press-backspace](../coverage.md#interaction-add.keypad.press-backspace) · [add.keypad.hold-backspace](../coverage.md#interaction-add.keypad.hold-backspace) · [add.paste.accept](../coverage.md#interaction-add.paste.accept) · [controls.next.continue-or-move-forward](../coverage.md#interaction-controls.next.continue-or-move-forward) · [add.step.continue](../coverage.md#interaction-add.step.continue)

### Decisions and implementation

- Reuse · Move the accepted suffix in a decorative layer. Retain the native draft, focus and accessible text. Paste and prefill bypass travel. Reduced motion fades.
- Reuse · Keep key targets and hold semantics, with directional feedback on the forward key. No extra haptic.

### Verification

- 163 web and 262 Android tests and both typechecks passed. Offline previews exercised in both modes. Large text, rapid visual interruption and hardware speech checks pending.

### Catalogue

- Review rapid replacement and grouping boundaries with large text, physical held deletion and spoken feedback.
- Keypad direction implemented. Check remaining placements and release interruption on device.

## Motion · 18 · Reports and year grid

### Coverage

`5f8b95d8` · Web only · Report bars and YearGrid

[reports.chart.open-the-report](../coverage.md#interaction-reports.chart.open-the-report) · [reports.chart.select-a-month](../coverage.md#interaction-reports.chart.select-a-month) · [reports.chart.hover-or-focus-a-month](../coverage.md#interaction-reports.chart.hover-or-focus-a-month) · [reports.month.change-the-breakdown-month](../coverage.md#interaction-reports.month.change-the-breakdown-month) · [reports.segment.switch-between-six-and-twelve-months](../coverage.md#interaction-reports.segment.switch-between-six-and-twelve-months) · [ahead.year.navigate-vue-annee-with-arrow-keys](../coverage.md#interaction-ahead.year.navigate-vue-annee-with-arrow-keys) · [ahead.year.open-a-real-or-planned-cell-with-enter](../coverage.md#interaction-ahead.year.open-a-real-or-planned-cell-with-enter) · [ahead.month.select-a-year-grid-month-heading](../coverage.md#interaction-ahead.month.select-a-year-grid-month-heading)

### Decisions and implementation

- Reuse · Retarget report geometry from the painted frame, cap entry stagger and keep history and reduced motion quiet. Web only.
- Reuse · Move selection with actual grid focus and preserve cell destinations. The column heading stays still and has no navigation action. Web only.

### Verification

- 60 web tests passed. Chromium hook exercise measured 333 ms to last arrival and reversals within 0.02 px, with live reduced cancellation. Full page, large text and screen reader checks pending.
- Year grid tests passed. Corrected the heading disposition and added a catalogue regression. Keyboard and spoken review pending.

### Catalogue

- Review production geometry across range reversal, themes, large text and history.
- Verify keyboard continuity and destination announcement with enlarged text.

## Motion · 19 · Button feedback

### Coverage

`63d7a4fb` · Web and Android · Button, PressBase and pending budget

[controls.button.press](../coverage.md#interaction-controls.button.press) · [controls.button.cancel](../coverage.md#interaction-controls.button.cancel) · [controls.disabled.try-an-unavailable-action](../coverage.md#interaction-controls.disabled.try-an-unavailable-action) · [controls.pending.submit-a-slow-request](../coverage.md#interaction-controls.pending.submit-a-slow-request)

### Decisions and implementation

- Reuse · Counter face travel on the target using the same spring. Light the edge only on activation. Keep busy announcements immediate and reveal progress in the reserved slot at the shared threshold.
- Reuse · Guard busy activation and haptics, keep the 3 dp face on a fixed target, and show the rim only after activation. Clear superseded timers. Remove animations keeps the static arc and no gleam.
- Extend · Share the documented 300 ms threshold across CSS and Android. The threshold affects only the visual arc.

### Verification

- 253 web tests passed. Chromium exercised edge release, drag away, Enter and Space at 390 and 1280 in light, dark and reduced settings. Width stayed 109 px at 0, 299, 301 and 600 ms. The reduced arc stayed static.
- 361 mobile control and kit tests passed, including rapid restart, scrolling cancellation, haptic dispatch and release only on accepted presses. Physical feedback and TalkBack pending.
- Regenerated token outputs and 47 token tests passed.

### Catalogue

- Check device interruption, keyboard focus, tap arbitration and physical cues across button variants.
- Arc delay covered. Use the actual committed result or existing navigation for success. Check speech, large text and physical feedback.

## Motion · 20 · Web delivery budgets

### Coverage

`a70962a3` · [web-motion.ts](../../../../apps/web/src/ui/system/web-motion.ts) · [use-value-motion.ts](../../../../apps/web/src/ui/system/use-value-motion.ts) · [globals.css](../../../../apps/web/src/app/globals.css) · [button.tsx](../../../../apps/web/src/ui/system/button.tsx) · [snackbar.tsx](../../../../apps/web/src/ui/system/snackbar.tsx) · [star-button.tsx](../../../../apps/web/src/ui/accounts/star-button.tsx) · [dock.tsx](../../../../apps/web/src/ui/bars/dock.tsx) · [report-motion.ts](../../../../apps/web/src/ui/reports/report-motion.ts) · [checkin-screen.tsx](../../../../apps/web/src/ui/checkin/checkin-screen.tsx) · [close-loading.tsx](../../../../apps/web/src/ui/close/close-loading.tsx)

[controls.result.update](../coverage.md#interaction-controls.result.update) · [controls.button.cancel](../coverage.md#interaction-controls.button.cancel) · [controls.button.press](../coverage.md#interaction-controls.button.press) · [controls.pending.submit-a-slow-request](../coverage.md#interaction-controls.pending.submit-a-slow-request) · [controls.disabled.try-an-unavailable-action](../coverage.md#interaction-controls.disabled.try-an-unavailable-action) · [controls.snack.undo-a-recent-change](../coverage.md#interaction-controls.snack.undo-a-recent-change) · [accounts.star.toggle](../coverage.md#interaction-accounts.star.toggle) · [navigation.dock.switch-between-accueil-activite-plan-and-comptes](../coverage.md#interaction-navigation.dock.switch-between-accueil-activite-plan-and-comptes) · [reports.chart.open-the-report](../coverage.md#interaction-reports.chart.open-the-report) · [reports.chart.select-a-month](../coverage.md#interaction-reports.chart.select-a-month) · [reports.chart.hover-or-focus-a-month](../coverage.md#interaction-reports.chart.hover-or-focus-a-month) · [reports.month.change-the-breakdown-month](../coverage.md#interaction-reports.month.change-the-breakdown-month) · [reports.segment.switch-between-six-and-twelve-months](../coverage.md#interaction-reports.segment.switch-between-six-and-twelve-months) · [check-in.chip.assign-a-line-to-an-unplanned-transaction](../coverage.md#interaction-check-in.chip.assign-a-line-to-an-unplanned-transaction) · [check-in.finish.terminer-the-weekly-review](../coverage.md#interaction-check-in.finish.terminer-the-weekly-review) · [controls.retry.retry-a-failed-request](../coverage.md#interaction-controls.retry.retry-a-failed-request) · [close.loading](../coverage.md#interaction-close.loading)

### Decisions and implementation

Reuse the generated browser curves for value changes, busy buttons, snackbar dismissal, the account star, dock, chart, weekly review and close loader. Reading CSS at animation start keeps the native theme out of these bundles. Preserve queue lifetime, press cancellation, reduced behavior and the existing Android token source. Batch 22 corrects units in optimized output.

### Verification

Reproduced the first-load regression. All eight route budgets passed after the change, along with 544 web and 47 shared token tests. Chromium exercised fast edge release and the stationary busy slot. The budget check measures delivered JavaScript, separate from runtime frame pacing.

### Catalogue

Existing designs and platform dispositions retained. Review live preference changes across placements and screen-reader timing.

## Motion · 21 · Confirm pending transfers on web and Android

### Coverage

`53ad6478` · [usePendingDone.ts](../../../../apps/mobile/src/ui/accounts/usePendingDone.ts) · [ComptesScreen.tsx](../../../../apps/mobile/src/ui/accounts/ComptesScreen.tsx) · [parts.tsx](../../../../apps/mobile/src/ui/accounts/parts.tsx) · [accounts-screen.tsx](../../../../apps/web/src/ui/accounts/accounts-screen.tsx) · [pending.tsx](../../../../apps/web/src/ui/accounts/pending.tsx) · [home-banner.tsx](../../../../apps/web/src/ui/home/home-banner.tsx) · [HomeScreen.tsx](../../../../apps/mobile/src/ui/home/HomeScreen.tsx)

[accounts.ink.cest-fait](../coverage.md#interaction-accounts.ink.cest-fait) · [accounts.remove.ignorer-and-undo-a-transfer](../coverage.md#interaction-accounts.remove.ignorer-and-undo-a-transfer)

### Decisions and implementation

Reuse the committed ink treatment on Comptes and the existing Home action. Dispatch immediately, guard the transfer against a second confirmation or Ignore and retain a noninteractive row at its index. Ink and the existing Android confirmation cue require a successful write. Undo and unmount clear the hold. Keep the existing snackbar, actual figures and reduced fade. Batch 23 revises the Android exit.

### Verification

346 Android tests passed with one skip and 192 web tests passed. Both typechecks and 17 targeted Playwright cases passed. Tests include rejection, competing actions and cleanup. The next emulator recording exposed an overlap as the last retained row exited.

### Catalogue

Updated the two transfer gaps and regenerated references. Verify the Home banner separately, especially rapid competing actions, speech and physical feedback.

## Motion · 22 · Web production timing

### Coverage

`32cf4fc1` · [web-motion.ts](../../../../apps/web/src/ui/system/web-motion.ts) · [motion-clock.ts](../../../../apps/web/src/ui/system/motion-clock.ts) · [button.tsx](../../../../apps/web/src/ui/system/button.tsx) · [snackbar.tsx](../../../../apps/web/src/ui/system/snackbar.tsx) · [report-motion.ts](../../../../apps/web/src/ui/reports/report-motion.ts) · [checkin-screen.tsx](../../../../apps/web/src/ui/checkin/checkin-screen.tsx) · [close-loading.tsx](../../../../apps/web/src/ui/close/close-loading.tsx) · [row-fades.tsx](../../../../apps/web/src/ui/system/row-fades.tsx) · [pending.tsx](../../../../apps/web/src/ui/accounts/pending.tsx)

[controls.result.update](../coverage.md#interaction-controls.result.update) · [controls.button.cancel](../coverage.md#interaction-controls.button.cancel) · [controls.button.press](../coverage.md#interaction-controls.button.press) · [controls.pending.submit-a-slow-request](../coverage.md#interaction-controls.pending.submit-a-slow-request) · [controls.disabled.try-an-unavailable-action](../coverage.md#interaction-controls.disabled.try-an-unavailable-action) · [controls.snack.undo-a-recent-change](../coverage.md#interaction-controls.snack.undo-a-recent-change) · [reports.chart.open-the-report](../coverage.md#interaction-reports.chart.open-the-report) · [reports.chart.select-a-month](../coverage.md#interaction-reports.chart.select-a-month) · [reports.chart.hover-or-focus-a-month](../coverage.md#interaction-reports.chart.hover-or-focus-a-month) · [reports.month.change-the-breakdown-month](../coverage.md#interaction-reports.month.change-the-breakdown-month) · [reports.segment.switch-between-six-and-twelve-months](../coverage.md#interaction-reports.segment.switch-between-six-and-twelve-months) · [check-in.chip.assign-a-line-to-an-unplanned-transaction](../coverage.md#interaction-check-in.chip.assign-a-line-to-an-unplanned-transaction) · [check-in.finish.terminer-the-weekly-review](../coverage.md#interaction-check-in.finish.terminer-the-weekly-review) · [controls.retry.retry-a-failed-request](../coverage.md#interaction-controls.retry.retry-a-failed-request) · [close.loading](../coverage.md#interaction-close.loading) · [sync.quiet.receive-an-automatic-date-or-list-change](../coverage.md#interaction-sync.quiet.receive-an-automatic-date-or-list-change) · [accounts.ink.cest-fait](../coverage.md#interaction-accounts.ink.cest-fait) · [accounts.remove.ignorer-and-undo-a-transfer](../coverage.md#interaction-accounts.remove.ignorer-and-undo-a-transfer)

### Decisions and implementation

Reuse the token values in both CSS serializations. Convert seconds and milliseconds at the shared browser clock before passing durations to timers or the Web Animations API. Maintain interruption and reduced behavior for computed values, snackbar, pending indicators, report changes, check-in, close, remote rows and transfer confirmation. Android reads numeric tokens directly.

### Verification

Production minification turned 193 ms into .193s. The chart previously completed at 140.193 ms including stagger. Five conversion tests and 12 targeted production Chromium cases passed. The last bar completed at 333 ms, reduced motion started zero bar animations, rapid Quick Add corrections cleared the decorative layer, and all eight route budgets passed.

### Catalogue

Same designs and durations. Remaining checks include remote updates during local edits, large text and spoken timing.

## Motion · 23 · Android transfer exit

### Coverage

`e605c080` · [parts.tsx](../../../../apps/mobile/src/ui/accounts/parts.tsx) · [usePendingDone.ts](../../../../apps/mobile/src/ui/accounts/usePendingDone.ts) · [SwipeRow.tsx](../../../../apps/mobile/src/ui/activity/SwipeRow.tsx)

[accounts.ink.cest-fait](../coverage.md#interaction-accounts.ink.cest-fait) · [accounts.remove.ignorer-and-undo-a-transfer](../coverage.md#interaction-accounts.remove.ignorer-and-undo-a-transfer) · [activity.swipe.swipe-left-and-release-below-threshold](../coverage.md#interaction-activity.swipe.swipe-left-and-release-below-threshold) · [activity.activityflow.swipe-past-the-threshold-and-release](../coverage.md#interaction-activity.activityflow.swipe-past-the-threshold-and-release) · [accounts.swipe.swipe-a-pending-transfer-to-ignore-it](../coverage.md#interaction-accounts.swipe.swipe-a-pending-transfer-to-ignore-it)

### Decisions and implementation

Reuse the quiet exit within the row's reserved space. After confirmation, omit only the hidden swipe panel during the fade so its label cannot bleed through. Keep the child mounted and the underlying balances unobscured. Undo cancels the hold. Reduced motion retains opacity only. Ignore and Activity retain their original swipe threshold, cancellation, haptic mapping and restoration.

### Verification

524 Android tests passed with one skip and typecheck passed. Frame review first showed the last row covering balances, then the hidden Ignorer label showing through its face. A fresh arm64 release-equivalent recording showed the corrected exit. Light/full and dark/reduced runs confirmed 180 € from Voyage to Compte courant. Voyage changed from 1 800 € to 1 620 € and the current account from 1 357,87 € to 1 537,87 €. Annuler restored both original amounts and the pending row.

### Catalogue

Retain partial status. Repeat with TalkBack, physical cues, large text and more than one pending transfer. No new gesture or web behavior.

## Motion · 24 · Recovery action contrast

### Coverage

`88e7d5b5` · Web · [PhraseScreen](../../../../apps/web/src/keys/phrase.tsx) · [screen arrival](../../../../apps/web/src/app/globals.css)

[recovery.skeleton.open-tes-12-mots](../coverage.md#interaction-recovery.skeleton.open-tes-12-mots) · [recovery.next.cest-note](../coverage.md#interaction-recovery.next.cest-note) · [recovery.download.imprimer-le-kit-de-recuperation](../coverage.md#interaction-recovery.download.imprimer-le-kit-de-recuperation) · [controls.arrival.open-a-new-destination](../coverage.md#interaction-controls.arrival.open-a-new-destination)

### Decisions and implementation

Reuse the screen arrival on the grid. The two available recovery actions must retain their contrast during a late skeleton swap. Keep the existing rise without fading on the action row, and keep it still with reduced motion. No change to Android, haptics, completion, focus, recovery data or navigation.

### Verification

Axe measured 2.85 to 1 on the two buttons during arrival. The focused production Playwright run `pnpm --filter @pocket/web e2e keys.spec.ts:222` passed eight cases including the setup prerequisites. Retained the original contrast test and checked first-frame opacity in normal and reduced modes, heading focus and onward routing.

### Catalogue

Current web receipts include the recovery actions. Full assistive technology and interruption review remain open.
