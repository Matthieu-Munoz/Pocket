# Android screens: motion audit

Read in code on branch `motion-round`. No source was changed and nothing was run on a device or emulator, so every "now" below comes from the code, not from a recording. Paths are under `apps/mobile/src/` unless they start with `apps/web`.

Shared facts used below:

- The only transitions on mounting or unmounting in these screens are `home/MonthFade`, `HomeScreen`, `AddScreen`, `PlanBoard`, `PlanScreen`, `AccountBalance`, `FigureButton`, `BackToNowAccessory`, `RadioGroup` cards, and `Unfold` in `SpendingBar`, `ForecastBar`, `ReportsBar` and `SheetRows`. Any other `cond ? <X/> : null` changes in one frame.
- `ui/objects/Unfold.tsx` (height + fade, retargets when tapped again, at once under reduced motion) is the helper to reuse for "opens in place".
- Android has no equivalent of web's `system/cross-fade.tsx`, `system/row-fades.tsx` and `system/screen-arrival.tsx`.

Count: 11 P1, 33 P2, 12 P3.

## P1

### AS1 · P1 · Every screen's rows and amounts · dead

- **Where:** `ui/activity/list-items.tsx:88-120`, `ui/home/HomeContent.tsx:149-187`, `ui/plan/PlanBoard.tsx:660-700`, `ui/accounts/DatedRows.tsx:171,191`, `ui/accounts/ComptesDebts.tsx:37`, `ui/accounts/ComptesSavings.tsx:113`.
- **Trigger:** a sync, another device's edit, a bill recorded by itself.
- **Now:** rows are plain mapped views (`rows.map((row) => …)`) and amounts plain `MoneyInText`: old and new swap in one frame. Only the Home hero (`FigureButton`) and an account's balance (`AccountBalance.tsx:26`) fade.
- **Should:** a quiet cross-fade in place, `effects.default`, `ReduceMotion.Never`, no movement. Build one Android `CrossFade` for text and one row fade, then use them in these lists.
- **Catalogue:** `sync.remote.edit`, `sync.quiet.receive-an-automatic-date-or-list-change`, `controls.result.update`.
- **Web:** has both (`RowFades` on Home, Activité, Plan; `CrossFade` on day totals, plan bars, pots, pace, accounts).

### AS2 · P1 · Home, Activité, Plan, Comptes and pushed lists · dead

- **Where:** `ui/home/HomeScreen.tsx:418`, `ui/activity/ActivityScreen.tsx:156-163`, `ui/plan/PlanScreen.tsx:459-463`; `arrivalDelay` and `firstArrival` in `ui/plan/choreography.ts:9-21` already hold the stagger and the "not after a view switch" rule, but only their test uses them.
- **Trigger:** first load, tab change, forward navigation.
- **Now:** content is drawn at rest. Tabs only have the navigator's `animation: "fade"` (`app/(tabs)/_layout.tsx:21`).
- **Should:** the arrival of principles § Screen arrival: rise 8 dp + fade, 20 ms apart, eight at most, `standard.spatial.default` + `effects.default`; never on back or sync; one 150 ms fade when reduced. Build one shared Android helper on `arrivalDelay`/`firstArrival` that also knows first show from return.
- **Exceptions to keep:** Rapports opens at rest (`reports.chart.open-the-report`); `ahead.loading` is `none`. `SlantedLevel.tsx:81` says "Still on arrival" while the principles say bars grow from 0: settle that once in the document.
- **Catalogue:** `home.arrival`, `controls.arrival.open-a-new-destination`.
- **Web:** has it (`.pocket-arrive`, `screen-arrival.tsx`).

### AS3 · P1 · Skeleton → content, all screens · snap

- **Where:** `ui/system/StoreGate.tsx:71-73`; same shape in `ActivityScreen.tsx:155-170`, `PlanScreen.tsx:163`, `SubscriptionsScreen.tsx:52-66`, `CloseScreen.tsx` (`Loading` → `ClosePage`).
- **Trigger:** the store or data becomes ready.
- **Now:** `if (data !== null && data !== undefined) return children(data);` replaces the skeleton in one frame.
- **Should:** skeleton fades out as content fades in (`effects.default`), running into the arrival; the skeleton itself stays still. Fix in `StoreGate`, then use it in the screens that hand-roll it. When data was ready at once, nothing plays.
- **Catalogue:** `controls.skeleton.wait-for-a-list`.
- **Web:** content arrives with `.pocket-arrive`.

### AS4 · P1 · Home, month change · inconsistent

- **Where:** `ui/home/HomeScreen.tsx:418` with `ui/home/MonthFade.tsx:12`.
- **Trigger:** header chevron, swipe, month picker, back to now.
- **Now:** `const FADE = FadeIn.reduceMotion(ReduceMotion.Never);` with `key={month}`: Reanimated's default timing (no token), no exit, no direction. Plan slides for the same gesture and Activité does nothing (AS5).
- **Should:** shared axis X by direction, 30 dp, `spatial.default` + `effects.default`; a cross-fade when reduced. Take Plan's `sharedAxis` out into a shared helper (AS13).
- **Catalogue:** `navigation.month.*`.
- **Web:** Plan slides ±30 px (`plan-screen.tsx`). The web auditor covers web Home.

### AS5 · P1 · Activité, month change · snap

- **Where:** `ui/activity/ActivityScreen.tsx:156-163`.
- **Trigger:** same as AS4, plus the pocket's month.
- **Now:** `<MonthView … key={month} />` remounts with no entering or exiting; the list and the pocket swap in one frame.
- **Should:** same shared axis X as Plan and Home. Amounts stay still inside it (`activity.pocket.month`).
- **Catalogue:** `activity.pocket.month`, `navigation.month.*`.

### AS6 · P1 · Activité, open and close search · snap

- **Where:** `ui/activity/ActivityScreen.tsx:119-127`.
- **Trigger:** search icon, back, × in search, return to a filtered list.
- **Now:** `{searching && data && first ? (<SearchView …/>) : (<Screen …>)}` swaps the whole tree, and `useHideBottomChrome` (line 115) removes the dock in the same frame (`bars/BottomChrome.tsx:106` returns `null`).
- **Should:** search opens from its icon as the documented container transform, or at least a fade-through on `effects.default`, reversed on close; dock leaves with a 150 ms exit; fade only when reduced.
- **Catalogue:** `activity.search.open-search-and-enter-a-query`.
- **Web:** `activity-screen.tsx:504` fades results in.

### AS7 · P1 · Activité, operation added, deleted or restored · snap

- **Where:** `ui/activity/list-items.tsx:88-125`, `ui/activity/SwipeRow.tsx:97-118`.
- **Trigger:** saving from Add, _Annuler_ after a delete, _Répéter_, delete from the detail.
- **Now:** a new row has no entering. `SwipeRow` animates its own exit only for a swipe or its action; a delete from the detail or an undo changes the list in one frame. The day header (line 100) goes or comes with its last or first row, unanimated.
- **Should:** insert: height opens, then content fades (`standard.spatial.default`, `effects.default`). Delete: fade then collapse within 150 ms. Undo plays the insert. The header follows its row. Own changes only; synced rows use AS1's fade.
- **Catalogue:** `activity.insert.add-an-operation-from-activite`, `activity.remove.delete-from-details`, `activity.transaction.undo`.
- **Web:** row removal is a `grid-template-rows` + opacity exit (`activity-screen.tsx:526`).

### AS8 · P1 · Plan, collapse a group · snap

- **Where:** `ui/plan/PlanBoard.tsx:377-383`.
- **Trigger:** tapping an open group's bar.
- **Now:** `entering={foldable && !reduced ? fade : undefined}` with no `exiting`: opening fades, closing removes the lines in one frame while the clusters below slide up. `Projection` (line 734) is a plain `View` under the sliding sections, so it jumps both ways.
- **Should:** `Unfold`, as Home and Rapports bars do for the same gesture. It also removes the need for `layout` on the clusters (AS9).
- **Catalogue:** `plan.expand.open-or-collapse-a-group`.
- **Web:** `plan-bars.tsx:167` animates rows and opacity both ways.

### AS9 · P1 · Plan, layout slide on changes nobody made · misuse

- **Where:** `ui/plan/PlanBoard.tsx:359` and `:669`, `layout={reduced ? undefined : slide}`.
- **Trigger:** any relayout: sync, a rename that wraps, an amount changing height.
- **Now:** every cluster and section travels on a spring for remote changes.
- **Should:** principles: for changes you didn't cause, layout settles without moving. Movement only for the person's own fold, insert, delete or reorder.
- **Catalogue:** `sync.remote.edit`.
- **Web:** `RowFades` only fades (`plan-route.tsx:27`).

### AS10 · P1 · Add, save · haptic

- **Where:** `ui/add/AddScreen.tsx:628`, failure at `:687-694`.
- **Trigger:** saving an operation.
- **Now:** `haptic("confirm"); savingNow.current = true; … await writes.saveTransaction(…)`: the phone confirms before the write. When it fails, only a text appears, with no `REJECT`.
- **Should:** `CONFIRM` after `saveTransaction` resolves, `REJECT` in the `catch`. The document says the action's haptic comes when it completes.
- **Catalogue:** `add.save.explicit`, `add.save.failure`.
- **Web:** no haptics.

### AS11 · P1 · Premiers pas, step to step · dead

- **Where:** `ui/setup/SetupScreen.tsx:148` (`<StepContent key={step} step={step} />`), `ui/setup/SetupProgress.tsx:36`, `ui/setup/frame.tsx` (`router.replace(`/setup/${next}`)`).
- **Trigger:** _Continuer_, _Passer_, back.
- **Now:** `SetupProgress` is inside the keyed step, and its segments start from `useSharedValue(backgroundColor)`: each step mounts a new bar already in its final colours, so its spring never runs. Back uses the same `router.replace`, with no `animationTypeForReplace`, so it isn't given its own direction. The same bar in `sync-mode/TurnOffScreen.tsx:104,209` is also a new mount at each step.
- **Should:** keep header and progress outside the keyed content, let the highlighter move, and play shared axis X on the content by direction (forward from the right, back from the left); fade when reduced.
- **Catalogue:** `setup.step.continue-to-the-next-setup-step`, `setup.step.return-to-a-previous-step`, `setup.step.skip-an-optional-step` (its recorded gap says to check this).
- **Web:** segments have `transition-colors`, but `SetupProgress` is inside `setup-step.tsx`, one page per step; to check by the web auditor.

## P2

### AS12 · P2 · Form errors · snap

- **Where:** `ui/system/FormError.tsx:25`, `if (!message) return null;`. Also inline: `close/CloseParts.tsx:495`, `ahead/Forecast.tsx:122`, `home/HomeSheets.tsx:287`, `keys/screens/*` (`note ? <Para live>`), `sync-mode/TurnOffScreen.tsx:129`.
- **Trigger:** refused or failed save, then a correction.
- **Now:** the block appears and pushes the form in one frame, and leaves the same way.
- **Should:** height opens and text fades (`Unfold`, with the last message kept while it leaves); fade away when corrected.
- **Catalogue:** `controls.validate.submit-missing-or-invalid-values`, `controls.retry.retry-a-failed-request`.

### AS13 · P2 · Shared axis written three times · inconsistent

- **Where:** `ui/add/AddScreen.tsx:227-229`, `ui/plan/PlanScreen.tsx:204-244`, `ui/ahead/view-switch.ts:30-32`.
- **Now:** Add uses `motion.standard.spatialDefault/effectsDefault`; Plan and À venir use `motion.expressive.*`. Exits run on the entrance spring (`withSpring(0, EFFECTS)`) rather than the 150 ms exit.
- **Should:** one helper with `spatial.default` + `effects.default` in, `exit` out, one reduced fade. Use it for AS4, AS5, AS11 too.
- **Catalogue:** `add.step.continue`, `plan.segment.switch-lignes-and-a-venir`, `navigation.month.*`.

### AS14 · P2 · Plan, reduced motion loses its fades · reduced

- **Where:** `ui/plan/PlanScreen.tsx:462-463`, `ui/plan/PlanBoard.tsx:379`.
- **Now:** `entering={!reduced && slides.current ? slide.entering : undefined}` and `exiting={reduced ? undefined : slide.exiting}`: `sharedAxis`'s own `if (reduced)` fade can never run; month change is a cut. The group's rows also lose their fade.
- **Should:** pass the helper in both modes and let it choose the cross-fade.
- **Catalogue:** `navigation.month.*`, `plan.expand.open-or-collapse-a-group`.

### AS15 · P2 · Activité, delete under reduced motion · reduced

- **Where:** `ui/activity/SwipeRow.tsx:101-104`, `if (reducedMotion) { onAction(restore); return; }`.
- **Now:** the row disappears with no fade.
- **Should:** 150 ms opacity exit with `ReduceMotion.Never`, no collapse, then the action.
- **Catalogue:** `activity.activityflow.swipe-past-the-threshold-and-release`.

### AS16 · P2 · Account balance under reduced motion · reduced

- **Where:** `ui/accounts/AccountBalance.tsx:80-83`, `if (reduced) { setMove(null); return; }`; `FADE` (line 26) has no `ReduceMotion.Never`.
- **Now:** the figure is replaced with no fade.
- **Should:** `kind: "fade"` when reduced, and `FADE` with `ReduceMotion.Never`, as `ResultStrip.tsx:50-53` does.
- **Catalogue:** `accounts.amount.corriger-le-solde-or-corriger-le-reste-a-payer`.

### AS17 · P2 · Home, sections that come and go · snap

- **Where:** `ui/home/HomeContent.tsx:158` (`NoLines`), `:160` (`coming ?`), `:171`, `:187` (`pots ?`).
- **Trigger:** validating or skipping the last bill, _Annuler_, first line, first pot.
- **Now:** a whole section is added or removed in one frame.
- **Should:** own change: fade then collapse, or open then fade (`Unfold`). Synced: fade only.
- **Catalogue:** `home.remove.choose-pas-ce-mois-ci`, `home.paymentflow.valider-an-upcoming-payment`.
- **Web:** `RowFades` on Home.

### AS18 · P2 · Home, _À faire_ sheet · snap

- **Where:** `ui/home/HomeSheets.tsx:213-248`.
- **Trigger:** a row done in place (`IN_PLACE`: retry, tip, transfer).
- **Now:** `slips.map(…)` drops the row in one frame and the sheet shrinks.
- **Should:** fade then collapse within 150 ms.
- **Catalogue:** `home.badge.open-pending-transfers`, `controls.retry.retry-a-failed-request`.

### AS19 · P2 · Activité, filter and search results · snap

- **Where:** `ui/activity/ActivityScreen.tsx:258-295`, `ui/activity/SearchView.tsx:207`.
- **Trigger:** tapping a segment or _Entrées/Sorties_, typing, clearing.
- **Now:** the bar and figure take 450 ms while the rows under them are replaced at once; suggestions ↔ results ↔ `NoResults` swap.
- **Should:** leaving rows fade, those that stay move, new ones arrive; one list cross-fade when reduced.
- **Catalogue:** `activity.filter.choose-period-line-tag-account-or-type`, `activity.filter.clear-filters-or-a-search`, `activity.search.suggest`.

### AS20 · P2 · Activité, pocket while filtered · snap

- **Where:** `ui/activity/ActivityPocketView.tsx:138`, `:302`, `:310`, `:420`.
- **Now:** `opacity: !filter || selected ? 1 : 0.32` dims in one frame; ×, the bar ↔ sentence swap and the duplicate slip appear and leave at once.
- **Should:** dim on `effects.default` (as `Column` in `ReportsPocket.tsx` does), × fades, _Garder les deux_ puts the slip away like Home's slips.
- **Catalogue:** `activity.pocket.filter`, `activity.duplicate.keep`.
- **Web:** `activity-pocket.tsx:230` transitions width and opacity.

### AS21 · P2 · _Plus d'options_ · snap

- **Where:** `ui/activity/TransactionEditor.tsx:450`, `ui/plan/LineFields.tsx:439` and `:540`, `ui/plan/LineEditorScreen.tsx:724`, `ui/plan/InstalmentScreen.tsx:283`, `ui/plan/SetAsideScreen.tsx:281`.
- **Now:** `{more ? (<>…</>) : null}`: the block jumps in. The chevron also differs: `MoreOptions` turns it, `LineFields.tsx:535` swaps `expand_less`/`expand_more` with no turn.
- **Should:** `Unfold` for the block and the same `MoreOptions` button everywhere.
- **Catalogue:** `plan.expand.reveal-plus-doptions-or-montants-differents`, `add.expand.open-plus-doptions`.

### AS22 · P2 · Fields revealed by a switch, radio or select · snap

- **Where:** `ui/plan/LineFields.tsx:280,294,305,318,331,399`; `ui/plan/InstalmentScreen.tsx:304`; `ui/add/sheets.tsx:790,801`; `ui/setup/steps/PotsStep.tsx:283`; `ui/setup/steps/StartDayStep.tsx:67`; `ui/settings/StartDaySheet.tsx:51`; `ui/subscriptions/SubscriptionsScreen.tsx:523`.
- **Trigger:** _Fréquence_, _Payer avec une poche_, _Remboursement_, a pot's goal, _Un autre jour_, _Par an_, one amount per month.
- **Now:** the dependent field is added or removed in one frame and everything below jumps.
- **Should:** `Unfold` around the dependent field.
- **Catalogue:** `plan.toggle.*`, `plan.segment.split-the-total-or-enter-each-installment`, `add.toggle.mark-a-reimbursement`, `setup.radio.pick-a-start-day-or-un-autre-jour`, `settings.select.choose-a-new-budget-start-day`.

### AS23 · P2 · Line editor, amounts of single months · snap

- **Where:** `ui/plan/LineEditorScreen.tsx:726-750`.
- **Trigger:** _Changer pour un mois_, bin icon.
- **Now:** `shownOverrides.map(…)` adds and removes rows in one frame.
- **Should:** height then fade in; fade then collapse out.
- **Catalogue:** `plan.insert.add-a-month-specific-amount`, `plan.remove.remove-an-override`.

### AS24 · P2 · Add, information and error lines · snap

- **Where:** `ui/add/AddScreen.tsx:920/1006` (`potInfo`), `:1007` (`beforeStart`), `:1030` (`whatError`), `:592-593` (helper cleared by a timer); `ui/add/AmountEntry.tsx:238`.
- **Now:** the lines appear and push the list; `AmountEntry` keeps the room, so only its fade is missing.
- **Should:** `Unfold` for the three lines; an `effects.fast` fade for the helper and error of the amount.
- **Catalogue:** `add.validate.continue-with-zero-or-no-amount`, `add.validate.enter-a-third-decimal-or-exceed-the-maximum`, `add.save.failure`.

### AS25 · P2 · Add, typing a name · snap

- **Where:** `ui/add/WhatStep.tsx:132`, selected row `:234`, `:315`.
- **Now:** `p.rows.map(…)` replaces rows at each letter; the selected fill and its check appear at once.
- **Should:** unmatched rows fade, matches come together (`effects.fast`, `standard.spatial.fast`), and each letter retargets; the fill fades.
- **Catalogue:** `add.search.type-a-name-or-line`.

### AS26 · P2 · Add options, tags and line picker · snap

- **Where:** `ui/add/sheets.tsx:753`, `:771`, `:596`.
- **Trigger:** adding or removing a tag, picking a suggestion, searching a line.
- **Now:** chips and sections appear, leave and reflow in one frame.
- **Should:** a chip fades in or out while its neighbours move (`standard.spatial.fast`).
- **Catalogue:** `add.chip.add-or-remove-an-etiquette`, `add.select.open-ligne-and-choose-a-line`.

### AS27 · P2 · Archived lists, Comptes and dated rows · snap

- **Where:** `ui/accounts/ArchivedScreen.tsx:71-73,95`, `ui/plan/ArchivedLinesScreen.tsx:45-49`, `ui/accounts/ComptesDebts.tsx:37`, `ui/accounts/ComptesSavings.tsx:113`, `ui/accounts/DatedRows.tsx:171,191`.
- **Trigger:** _Désarchiver_, archiving, correcting, _C'est fait_, _Ignorer_, undo.
- **Now:** the row leaves at once, and the last one is replaced by `EmptyState` in the same frame.
- **Should:** own change: fade then collapse, then the empty state fades in; an insert opens then fades.
- **Catalogue:** `accounts.insert.restore-from-comptes-archives`, `plan.insert.restore-an-archived-line`, `accounts.remove.ignorer-and-undo-a-transfer`, `accounts.ink.cest-fait`.

### AS28 · P2 · Pot page and loan trial · snap

- **Where:** `ui/accounts/PotEditor.tsx:285,291`; `ui/accounts/ComptesDebts.tsx:184-208`.
- **Trigger:** first press on − or +, _Annuler_; choosing a trial payment.
- **Now:** `{change ? …}` adds the sentence and _Garder/Annuler_ at once and moves what follows; the trial's result and note swap.
- **Should:** `Unfold` for the block; the sentence fades like `ResultStrip`.
- **Catalogue:** `accounts.pot.change-the-monthly-amount`, `controls.result.update`.

### AS29 · P2 · Order of groups, _Monter_ / _Descendre_ · snap

- **Where:** `ui/plan/GroupOrderScreen.tsx:193,197`.
- **Now:** `onPress: () => onMove(index, index - 1)` swaps rows at once with no haptic, while dragging moves them on a spring and ticks (`:66`).
- **Should:** both rows exchange slots on `standard.spatial.default`, with `SEGMENT_TICK`.
- **Catalogue:** `plan.reorder.move-a-group-up-or-down`.

### AS30 · P2 · Clôture, _Novembre en détail_ · snap

- **Where:** `ui/close/CloseParts.tsx:594`, `:610`.
- **Now:** `{expanded ? row.lines.map(…) : null}` and an `expand_less`/`expand_more` swap.
- **Should:** `Unfold` and the shared `Chevron` turn, as every other row that opens.
- **Catalogue:** `close.expand.afficher-toutes-les-lignes`.
- **Web:** chevron turns (`lock.css:319`); its `<details>` content snaps too.

### AS31 · P2 · Clôture, where the leftover goes · misuse

- **Where:** `ui/close/CloseParts.tsx:446-463`, `ui/objects/FilledPocket.tsx:29-32,285`, `CloseParts.tsx:495,504`.
- **Now:** the pot's level moves with `PROJECTION` (`motion.duration.potProjection`, 250 ms) although the catalogue and this file's own comment say 450 ms; the balance `{p.amount}` changes at once although it should count; the − / + row and the error appear in one frame.
- **Should:** let `FilledPocketArt` take a duration (450 ms here), use `useCount` for the balance as the pocket page does, `Unfold` for the − / + row.
- **Catalogue:** `close.radio.choose-what-happens-to-the-leftover`.
- **Web:** level moves on `--budget-plan` (`lock.css:314`).

### AS32 · P2 · Point de la semaine, reading a day · snap

- **Where:** `ui/checkin/CheckInParts.tsx:232-240`, `:75`; `ui/checkin/CheckInScreen.tsx:386`.
- **Now:** the other days' bars dim in one frame (`backgroundColor: withOpacity(…, … ? disabledContent : 1)`), × and the whole day section (title and purchases) pop in, moving the page.
- **Should:** dim on `effects.default` like `Column` in Rapports and À venir; × fades; the day section opens with `Unfold` the first time, then its rows change at once while the finger drags.
- **Catalogue:** `missing` (nearest: `ahead.pocket.read`, `reports.chart.select-a-month`).
- **Web:** `.cl-bar` fades its opacity (`lock.css:269`).

### AS33 · P2 · Abonnements, _Tester sans_ · snap

- **Where:** `ui/subscriptions/SubscriptionsScreen.tsx:88`, `:138`, `:327`.
- **Now:** `{first ? (<BottomBar tray>…) : null}` puts the tray in place while `useHideBottomChrome("plan", !!first)` removes the dock in the same frame; the row's fill becomes a dashed outline at once. Meanwhile the figure and columns take 450 ms.
- **Should:** tray rises (`standard.spatial.slow`) and the dock leaves in 150 ms, reversed by _Garder_; the row's fill and outline cross-fade. `plan.tray.reveal` is `none`, but this trigger has its own decision, which says "Reveal the stop tray".
- **Catalogue:** `ahead.subscription.trial`.
- **Web:** also a conditional tray (`subscriptions-screen.tsx:89`), so align both.

### AS34 · P2 · Abonnements, stop, resume, new · snap

- **Where:** `ui/subscriptions/SubscriptionsScreen.tsx:301-308`, `:493`.
- **Now:** a line moves between _Jusqu'au…_, _Plus tard_ and _Arrêtés_ in one frame, sections come and go with it; matching bills in the form (`matches.map`) push the fields while typing.
- **Should:** fade then collapse where it leaves, open then fade where it lands; `Unfold` for the matches.
- **Catalogue:** `ahead.subscription.save`, `ahead.subscription.form`.

### AS35 · P2 · À venir, _Ligne par ligne_ · snap

- **Where:** `ui/ahead/AheadScreen.tsx:401-402`, `:543`.
- **Now:** `expanded.includes(r.id) ? [r, ...(r.children ?? [])] : [r]` inserts the lines at once; the chevron swaps icons without turning.
- **Should:** `Unfold` around the children, `Chevron` turn. The month outline keeps following (`:460`).
- **Catalogue:** `ahead.lines.expand`.

### AS36 · P2 · Pairing, first sync, words · snap

- **Where:** `keys/screens/PairScreen.tsx:95-101` and `:119-140`, `keys/screens/WordsEntryScreen.tsx:75-81`, `keys/screens/ScanScreen.tsx:57-88`.
- **Trigger:** code ready, expired, renewed, approved; words accepted; camera allowed.
- **Now:** each state is its own conditional block: the QR appears and pushes the page, _Nouveau code_ replaces it, and the whole page becomes the progress page in one frame.
- **Should:** cross-fade between states on `effects.default`, with the QR's square kept while the code loads so nothing jumps.
- **Catalogue:** `devices.code.renew-an-expired-pairing-code`, `devices.progress.wait-for-initial-synchronization`.

### AS37 · P2 · Devices, migration, restore, upload · snap

- **Where:** `keys/screens/DevicesScreen.tsx:112-114,131,136,154`; `keys/screens/MigrationScreen.tsx:89-125`; `safety/RestoreScreen.tsx:175,220`; `sync-mode/UploadScreen.tsx:95`.
- **Now:** a removed device leaves its list at once; the rotation's progress pushes the list; migration's steps swap `pending` for `check`; _Restaurer_ becomes the progress bar in one frame.
- **Should:** list remove for the device; `Unfold` for the rotation's progress; icon cross-fade for steps; button ↔ progress cross-fade.
- **Catalogue:** `devices.dialog.remove-a-device-or-mark-it-lost`, `devices.progress.rotate-keys-after-removal`, `sign-in.progress.migrate-and-check-an-existing-budget`, `safety.progress.restore-with-the-recovery-phrase`, `sync.progress.activer-and-upload-the-local-budget`.

### AS38 · P2 · The 12 words · snap

- **Where:** `keys/screens/PhraseScreen.tsx:122`, `:125`.
- **Now:** `{kept ? <WordGrid …/> : null}`: the grid and _Imprimer_ appear between two paragraphs once the vault is read, pushing the text down.
- **Should:** keep the grid's room, then fade the words in (`effects.default`).
- **Catalogue:** `recovery.skeleton.open-tes-12-mots`.
- **Web:** skeleton, then `.pocket-arrive[data-recovery-actions]`.

### AS39 · P2 · Premiers pas, what is added · snap

- **Where:** `ui/setup/steps/AccountsStep.tsx:84-85`, `ui/setup/steps/LinesStep.tsx:82,120,132`, `ui/setup/steps/PotsStep.tsx:109`.
- **Now:** an account, pot or line appears behind its sheet in one frame; the "no income" sentence in the pinned bar and the empty text do the same.
- **Should:** list insert once the sheet has left; `Unfold` for the sentences.
- **Catalogue:** `setup.insert.add-an-account-card-cash-balance-or-loan`, `setup.insert.create-a-savings-pocket`, `setup.insert.add-a-planned-line-or-save-and-add-another`.

### AS40 · P2 · Forms with no confirm or reject · haptic

- **Where:** `ui/accounts/AccountForms.tsx:321,614`; `ui/plan/GroupEditorSheet.tsx:69-84`; `ui/plan/OverrideSheet.tsx:80-98`; `ui/setup/steps/AccountsStep.tsx:263-306`; `ui/setup/steps/PotsStep.tsx` (`save`); `ui/ahead/Forecast.tsx` (`useFutureSave`); `ui/reports/ReportsUnplanned.tsx` (`add`); `ui/subscriptions/SubscriptionsScreen.tsx` (`setTried(true)`).
- **Now:** no `haptic(` in any of these paths, while `LineEditorScreen.tsx:398,440`, `InstalmentScreen.tsx:122,134`, `SetAsideScreen.tsx:147,166` and `LinesStep.tsx:264,286` give `REJECT` and `CONFIRM` for the same action.
- **Should:** `REJECT` when a field is missing or invalid, `CONFIRM` once saved.
- **Catalogue:** `controls.validate.submit-missing-or-invalid-values`, `plan.save.save-a-line-or-group`.

### AS41 · P2 · Confirmed dialogs, paid bills, transfers · haptic

- **Where:** `ui/plan/PlanScreen.tsx:452`, `ui/plan/LineEditorScreen.tsx:873,884`, `ui/plan/GroupActions.tsx` (`archiveGroup`, `deleteGroup`), `ui/close/CloseScreen.tsx:340,380,591` and its reopen, `keys/screens/DevicesScreen.tsx:100`, `ui/account/AccountSection.tsx` (`deleteAccount`).
- **Now:** none gives a haptic. In Clôture only `:526` (closing the month) confirms; validating a bill there doesn't, while the same action on Home does (`use-home-writes.ts:72`).
- **Should:** `CONFIRM` when the write completes: the table lists a dialog's confirming action, a due bill and a pending transfer.
- **Catalogue:** `plan.dialog.confirm-archive-or-delete`, `close.paymentflow.review-an-unconfirmed-bill`, `close.dialog.rouvrir-a-closed-month`.

### AS42 · P2 · Choices with no tick · haptic

- **Where:** `ui/add/sheets.tsx:256` (`PickRow`), `:354` (`PotPickRow`), `ui/plan/IconGrid.tsx` (`IconCell`), `ui/plan/GroupEditorSheet.tsx:131,151` (`Swatch`), `ui/system/ChoiceParts.tsx:61` (`ChoiceCard`), `ui/add/EmojiSheet.tsx:231,237`; selected look also changes in one frame (`ChoiceParts.tsx:98`).
- **Now:** a radio role with no haptic; `RadioGroup.tsx:152`, `SelectMenu.tsx:70`, `Chip.tsx:173` and `SegmentedButtons.tsx:204` tick.
- **Should:** `SEGMENT_TICK` on a changed choice; border and fill on `effects.fast`.
- **Catalogue:** `plan.picker.choose-an-icon-or-group-color`, `add.select.choose-a-payment-account`, `close.select.pick-a-destination-pocket`.

### AS43 · P2 · Réglages, rows that appear · snap

- **Where:** `notifications/RemindersSection.tsx:82`, `safety/LockParts.tsx:188`, `keys/index.tsx:132,148`, `sync-mode/SyncSwitchRow.tsx:45`, `update/VersionRow.tsx:68,83,98`, `ui/settings/SettingsBlock.tsx:112` (note under _Exporter_), `ui/settings/SettingsScreen.tsx:154,162`.
- **Trigger:** permission granted or refused, screen lock removed, sync turned off, update found, an export over 2 s.
- **Now:** rows and notes push the page in one frame; the block's divider goes with them.
- **Should:** `Unfold` for a row or note caused by the person; a fade in place for a state found on return.
- **Catalogue:** `settings.permission.notifications`, `settings.download.export-csv-or-json`, `settings.download.check-for-an-update-and-download`, `safety.unlock.verrouiller-pocket`.

### AS44 · P2 · Pushed screens · inconsistent

- **Where:** `app/_layout.tsx:188-194`.
- **Now:** `animation: reducedMotion ? "none" : "slide_from_right"` for the line editor, instalment, set-aside and `subscriptions` only; every other pushed route (transaction, account, pot, loan, settings, close, check-in, setup) keeps the stack's default. The same tap on a row therefore moves differently in Plan than in Activité and Comptes, and with reduced motion these four cut with no fade while the others don't read the setting here.
- **Should:** one option for every pushed route, `fade` when reduced (as `app/add.tsx:45` does).
- **Catalogue:** `plan.detail.select-a-line-or-single-line-group`, `navigation.detail.return`.

## P3

### AS45 · P3 · Raw curves and counting in JS · misuse

- **Where:** `Easing.bezier(0.2, 0, 0, 1)` in `ui/activity/ActivityPocketView.tsx:106`, `ui/ahead/Forecast.tsx:224`, `ui/close/CloseParts.tsx:72`, `ui/close/PocketSlips.tsx:53`, `ui/objects/SlantedLevel.tsx:88`, `ui/objects/FilledPocket.tsx:31`; `EXIT` retyped in `PocketSlips.tsx:52`; `LEVEL_MS = 450` in `CloseParts.tsx:69`. The same `requestAnimationFrame` count is written in `ActivityPocketView.tsx:225`, `Forecast.tsx:299`, `CloseParts.tsx:89` and `PlanBoard.tsx:115`.
- **Now:** approved values, but copied by hand, and a React render per frame for each count.
- **Should:** one curve token, one level duration token, one `useCount`.

### AS46 · P3 · Widths and heights animated in layout · misuse

- **Where:** `ui/activity/ActivityPocketView.tsx:112-116` and `ui/close/CloseParts.tsx:262` (`flexGrow`), `ui/ahead/Forecast.tsx` (`Column`, `height`).
- **Now:** each frame lays the bar out again.
- **Should:** keep unless a device trace shows dropped frames; then scale inside a clipped track.

### AS47 · P3 · Bars that shorten · misuse

- **Where:** `ui/objects/SlantedLevel.tsx:24-27`, `springFor(motion.expressive.spatialDefault)`.
- **Should:** `standard.spatial.default`, the bars' token; and no slide when the change came from sync.

### AS48 · P3 · Pending transfer in a transaction · haptic

- **Where:** `ui/activity/TransactionScreen.tsx:229`.
- **Now:** `haptic("confirm")` before `settle(writes.markTransferDone…)`; `failed: () => setBusy(false)` says nothing.
- **Should:** confirm in `done`, reject in `failed`.
- **Catalogue:** `accounts.ink.cest-fait`.

### AS49 · P3 · Return tint · misuse

- **Where:** `ui/activity/ReturnTint.tsx:45-60`.
- **Now:** `withTiming` with the default easing over `motion.budget.plan`, and `borderRadius: 10`.
- **Should:** `effects.slow` and a corner token.
- **Catalogue:** `activity.highlight.return-from-transaction-detail`.

### AS50 · P3 · Line automatically recorded, in Activité · dead

- **Where:** `ui/activity/list-items.tsx:115-125`.
- **Now:** no quiet tint on arrival of an automatic row; only the words say it.
- **Should:** the documented tint, once.
- **Catalogue:** `home.auto.see-an-automatically-recorded-bill`.

### AS51 · P3 · Transaction editor, line choice · snap

- **Where:** `ui/activity/TransactionEditor.tsx:348,366,372`.
- **Now:** the selected line's border, the "which line" note and the remaining sentence swap at once.
- **Should:** border on `effects.fast`, `Unfold` for the note, a fade for the sentence.
- **Catalogue:** `activity.select.choose-a-different-line-during-editing`.

### AS52 · P3 · Rapports and À venir, details of a month read · snap

- **Where:** `ui/reports/ReportsBars.tsx:244`, `ui/reports/ReportsPocket.tsx:106,160,169`, `ui/reports/ReportsScreen.tsx:199-205`, `ui/ahead/Forecast.tsx:357`.
- **Now:** the columns fade (right), but their captions, the small columns of an open bar, × and the legend change in one frame, and the _hors plan_ sections swap.
- **Should:** the captions and small columns on the columns' own fade; × fades. The figure stays immediate, as decided.
- **Catalogue:** `reports.chart.select-a-month`, `ahead.pocket.read`.
- **Web:** small columns transition height and opacity (`reports-bars.tsx:185`).

### AS53 · P3 · À venir, _Projet_ sheet · snap

- **Where:** `ui/ahead/AheadScreen.tsx:743-775`.
- **Now:** the "how much", "too much" and proposal blocks swap as digits are typed; the month text swaps with the chevrons.
- **Should:** fade like `ResultStrip`, keeping the block's height.
- **Catalogue:** `ahead.project.preview`.

### AS54 · P3 · Bars that open · inconsistent

- **Where:** `ui/reports/ReportsBars.tsx:77,82`, `ui/ahead/Forecast.tsx:487`.
- **Now:** the panel unfolds but the slip colour behind it and the border come and go in one frame; on closing, the colour leaves before the panel has folded.
- **Should:** colour and border fade with the panel, `effects.default`.
- **Catalogue:** `ahead.detail.open-a-coming-month`, `reports.detail.choose-a-group-bar-or-hors-plan`.
- **Web:** `transition-colors` (`reports-bars.tsx:104`, `spending-bar.tsx:64`).

### AS55 · P3 · − and + buttons · inconsistent

- **Where:** `ui/accounts/PotEditor.tsx:131` (`haptic={null}`) against Plan's amount steps in `ui/plan/PlanEditorParts.tsx`, which keep the default key haptic.
- **Should:** one rule for the same control.

### AS56 · P3 · New pot from Comptes · snap

- **Where:** `ui/accounts/AccountForms.tsx:535-547`.
- **Now:** `AccountForm` becomes `PotForm` in place with no step transition.
- **Should:** shared axis X, as Add's two steps.
- **Catalogue:** `accounts.menu.choose-account-pocket-or-loan-from-ajouter`.

## Checked and right

- `Unfold`: height and fade, retargets from the painted height, still when first drawn open; used by Home, Point, Rapports, À venir and Abonnements bars and by `SheetRows`.
- Plan's month slide: direction by the way the month changed, first mount still.
- `ahead/view-switch.ts`: slides only for the segment, never for a tab or a link; keeps its fade when reduced.
- Add's two steps: directional, first screen still, reduced keeps a fade (only its tokens differ, AS13).
- Clôture and Point slips: 260 ms fall, 350 ms lift, 300 ms rise, input ignored while falling, still after an undo, stroke only when finished here; reduced puts all in place at once, as the catalogue says.
- Clôture and Point: `CONFIRM` after the write for closing and for finishing the week.
- Plan's figure counts only for a save made here; `CloseParts.useCount` restarts from the painted value.
- `reports.chart.open-the-report`: at rest; bars ease over 450 ms from their painted length on a month change.
- `Reader` in À venir and Rapports, `AccountDayReader`: follow the finger at once, by decision.
- `ResultStrip`: fades its new result, under reduced motion too.
- `ProgressFill`: springs with no overshoot, takes 0 % and 100 % at once, still when reduced.
- `AccountBalance`: rolls only for a correction made here, once the sheet has gone.
- `SwipeRow`: gesture, threshold haptics and 150 ms exit.
- Group drag: spring to its slot and a tick at each one.
- `use-home-writes`: `CONFIRM` after the write.
- Editor save tray still (`plan.tray.reveal` is `none`), history columns still (`plan.history.read` is `none`), skeletons never move.
- App lock cover with `animationType="none"`: it must hide the budget at once.
- Native time and date pickers, permission prompts, file choosers and Compose dialogs own their motion.

## Not checked

- Nothing was seen on a device or emulator: no frame rate, no real look of the native stack's default push or replace.
- No tests, typecheck, `pnpm motion:check`, `motion:test` or `motion:impact` were run; this file changes no source.
- Read only for conditional rendering, timings and haptics, not line by line: `GroupsStep`, `BeginStep` lower half, `AccountDialogs`, `RevokedScreen`, `OptionsRow`, `EmojiSheet`, `ElsewhereScreen`'s cards.
- Not opened: `ui/sync/StoreBench`, `app/dev/*`, `app/kit.tsx` (developer screens).
- Shared controls (`FieldFrame`, `Switch`, `Checkbox`, `SegmentedButtons`, `FormSheet`, snackbar, dock) are cited only where a screen depends on them; the system auditor owns them.
- Web is compared from its code only, and only for the triggers named above.
