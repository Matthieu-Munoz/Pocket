# À venir and Abonnements motion review, 17 December 2026

[À venir](../../screens/ahead.md) · [Abonnements](../../screens/subscriptions.md) · [Locked prototypes](../../prototypes/README.md) · [Interactive library](../../motion-library.html#interaction-ahead.pocket.read)

The owner approved all five changes for web and Android, including reduced motion. The implementations remain **unverified** in the catalogue pending independent review, assistive technology and physical Android checks. The [surface receipts](../coverage/surfaces.json) identify the exact revisions.

## Approved changes

- `ahead.pocket.read` follows a tapped or dragged column on either page. The other columns dim. The web slider supports arrows, Home, End and Escape. Android exposes adjustable actions. Vertical scrolling cancels a tentative drag. Clearing restores the overview.
- `ahead.lines.read` moves one marker along the shared timeline. The reader and the marker agree when a future month is chosen in the pocket. The amount column updates directly. The Android marker uses the standard spatial spring with clamping.
- `ahead.detail.open-a-coming-month` and `ahead.detail.open-a-subscription` open the breakdown under the selected bar. Each page keeps at most one open. Reuse the inline panel and Android Unfold, leaving actions outside the trigger. A ticket focuses the matching month on web.
- `ahead.amount.change-a-subscription` and `ahead.subscription.trial` change the average when the selection changes. The drawn number retargets from the last painted cent within the Plan budget. Only avoidable payments turn yellow. Keep the final number available to assistive technology. Cancel outstanding frames on replacement and unmount.
- With reduced motion, apply the new selection, values, open state and marker position directly. Keep the same actions, keyboard support and Undo lifetime.

## Reused and still interactions

- `ahead.bar.review-projected-spending-and-targets`, `ahead.lines.expand` and `ahead.ticket.open` reuse the common bar, group and inline detail treatments. The old web year grid and its three interactions have retired. Existing year links open the timeline.
- `ahead.month.plan`, `ahead.subscription.edit`, `plan.detail.open-abonnements`, `plan.months.choose` and `navigation.dock.switch-between-accueil-activite-plan-and-comptes` keep ordinary route and dock feedback. Android retains native Back and pull-to-refresh where present.
- `ahead.project.open`, `ahead.project.preview`, `ahead.project.save`, `ahead.subscription.form`, `ahead.subscription.remind`, `ahead.subscription.save` and `controls.snack.undo-a-recent-change` use the existing sheet, keypad, controls and notice. Preview amounts are quiet. Local saves recheck the plan. Undo refuses changed data.
- `ahead.subscription.slip` and `home.slips.bring-forward` reuse the Home slip stack for renewal dates. The price correction belongs above the subscription pocket. `ahead.loading` keeps placeholders and empty states still. No new haptic effect.

## Local evidence

- The shared calculations and writes live in `views/outlook.ts`, `views/renewals.ts` and `commands/future.ts`. Tests exercise the twelve margins, rounding, bills paid from a pot, trial amounts, payment dates, skipped debits, reminders, stale receipts and restarting after a pause.
- The web owners are `ui/ahead/forecast.tsx`, `ui/ahead/ahead-content.tsx` and `ui/subscriptions/subscriptions-screen.tsx`. Chromium checks in `ahead.spec.ts` and `subscriptions.spec.ts` cover keyboard selection, navigation, project save and Undo, subscription trials, attachment, pricing and reminders. The narrow sweep checks 195 and 320 CSS pixels. Captures cover light and dark at 375, 600 and 1280 px for À venir and 390 and 1440 px for Abonnements.
- Android owners are `ui/ahead/Forecast.tsx`, `ui/ahead/AheadScreen.tsx` and `ui/subscriptions/SubscriptionsScreen.tsx`. A disposable API 37 emulator used a seeded local store. In light mode the June selection showed 7 820,87 € in pots and 3 489,11 € cumulative margin. The March ticket opened its four rows. In dark mode with 130% text and animation scales at zero, a trial changed 31,98 € to 18,49 €. The paid December debit remained. Stopping and undoing restored Netflix and 31,98 €. Back cleared the trial then returned to Plan. Review captures use synthetic data.
- The offline library exercises 85 samples, 363 interactions and four flows in full and reduced motion, light and dark, with axe and no network access. The production UI checks and the library simulations are separate. VoiceOver, TalkBack, physical touch latency and haptics still need device review.

## Verification record

- `pnpm motion:impact --base d928b9cc` identified 22 changed UI files. After recording each revision, the same command with `--require-evidence` passed. `pnpm motion:check` passed. `pnpm motion:test` passed all 26 tests and the offline Chromium checks. The catalogue adds the month reader, timeline marker and trial cost examples to the money specimens. The generated library and coverage include both platforms.
- On the first local run, the running-text separator check caught three amounts on À venir. They now use tabular figures. The 22 targeted Chromium checks passed, including first-load limits and full and reduced trials. A mutation observer saw intermediate amounts only in full motion. With two subscriptions selected, the preview reached 2,50 € a month and keeping both next payments left 29,48 € due. Reset restored 31,98 €.
- Android with full motion and 100% text showed 31,98 €, 21,20 €, 18,55 € and 18,49 € in sampled frames of the same single-line trial. The bars changed colour above unpaid amounts. The emulator skipped intermediate amounts under heavy host load. The isolated run confirms counting, but physical frame pacing remains open. The Android yearly reminder menu persisted the selection and returned a save notice.
- Local review gallery `outlook/index.html` accompanies the handoff outside the repository. It includes the web captures, Android stills and the recordings `android/count-again.mp4` and `android/ahead-reduced.mp4`. Web uses the example date of 10 December and the emulator runs on 17 December, after the two monthly bills. The white border on the web chart is keyboard focus.
- `pnpm verify` passed locally in 380 seconds. The production web build, Android Metro bundle, type checks, lint, unit and integration suites and offline library passed. Chromium passed 435 tests and skipped the development sign-in case. Two mobile unit tests were skipped. `scripts/swarm/check.sh shared` passed all 2,842 shared tests after adding four further regression cases. These cover margins without pots, accepting and undoing a corrected charge, a January debit in a December budget and deferred multi-line stops matching the preview.

## Release review

The second pass covers 24 UI files, including both Comptes menus. Reuse `accounts.detail.open-an-account-savings-pocket-or-loan`, `accounts.loan.open-in-place` and `controls.menu.open-more-actions` for the existing native entry points. Carry the item identity into À venir. The existing `ahead.detail.open-a-coming-month` treatment opens January directly on entry. An API 37 emulator with the local server stopped showed Voyage at 1 820 € for January, then 2 020 € when February opened. On web, a refreshed store no longer resets the selected month or focus.

The owner-approved treatments above remain unchanged. The trial reader speaks the saving or payment count and the name of the selected subscription stays in visual order. A last debit offers only _Le garder_ and _Modifier_. The project preview reports the maximum affordable amount. Chromium passed the 19 targeted cases in `ahead.spec.ts`, `subscriptions.spec.ts` and `first-load.spec.ts`, including axe after correcting the order of the accessible label. Seven Android test files passed 77 cases. The full and reduced Android emulator recordings are examples of behavior. They cannot establish physical latency, haptic quality or TalkBack results.
