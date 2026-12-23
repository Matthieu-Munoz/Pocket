# Android foundations: motion audit

Scope: `apps/mobile/src/ui/{motion.ts,system,objects,bars,pocket,splash}`, `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/add.tsx` (navigator options only) and `ui/system/haptics.ts`. Paths below are relative to `apps/mobile/src/` unless they start with `apps/`. Read from source only: nothing was run on a device or an emulator, no test was run, no source was changed.

"Doc" is `docs/design/motion/principles.md`. Token names drop the `motion.` prefix. "Never" means `reduceMotion: ReduceMotion.Never`: without it Reanimated 4.7.1 jumps to the end value when _Remove animations_ is on (`getReduceMotionFromConfig`, `utilCommon.ts:120-126`), so an opacity fade is lost too.

## Enumeration

Nothing in scope uses `LayoutAnimation`, React Native `Animated.*` or `useNativeDriver`.

| Where                                                             | Call                                                       | Token                                                                           | Reduced motion                       |
| ----------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------ |
| `ui/motion.ts:11`, `:35`                                          | `springFor`, `springLayout`                                | any spring token, mass 1                                                        | caller's job                         |
| `ui/system/Chip.tsx:112`                                          | withSpring, fill and check                                 | expressive.effectsFast                                                          | Never                                |
| `ui/system/SegmentedButtons.tsx:183`                              | withSpring, fill and label colour                          | expressive.effectsFast                                                          | Never                                |
| `ui/system/Checkbox.tsx:76`                                       | withSpring, check                                          | expressive.effectsDefault                                                       | Never, draws or fades                |
| `ui/system/Switch.tsx:87`, `:112`                                 | withSpring, colours and icon; thumb                        | expressive.effectsFast; expressive.spatialFast                                  | Never; at once                       |
| `ui/system/RadioGroup.tsx:278-280`                                | withSpring, dot                                            | expressive.spatialFast in, standard.spatialFast out                             | effectsFast + Never                  |
| `ui/system/RadioGroup.tsx:326`, `:347`                            | withSpring card fill; `layout` LinearTransition            | expressive.effectsFast; standard.spatialDefault                                 | at once; none                        |
| `ui/system/FieldFrame.tsx:113-129`                                | withSpring, halo, border, label                            | standard.effectsFast                                                            | Never                                |
| `ui/system/SelectField.tsx:154`                                   | withSpring, chevron                                        | expressive.spatialFast                                                          | effectsFast + Never                  |
| `ui/system/PressBase.tsx:133`, `:146`                             | withSpring press-down; withSequence gleam                  | standard.spatialFast; expressive.effectsFast                                    | at once; off                         |
| `ui/system/AddButton.tsx:121`, `:206`, `:207`                     | withSpring, raise, width, label                            | expressive.spatialFast, spatialDefault, effectsFast                             | at once                              |
| `ui/system/AddButtonSecond.tsx:188-193`                           | withSpring in; withTiming out                              | expressive.spatialFast, effectsFast; `web.exit.duration` + raw bezier           | at once                              |
| `ui/system/ProgressFill.tsx:31`                                   | withSpring clamped, `width %`                              | standard.spatialDefault                                                         | at once                              |
| `ui/system/Screen.tsx:227`                                        | withSpring, small bar                                      | expressive.effectsDefault                                                       | at once (doc)                        |
| `ui/system/snackbar/SnackbarHost.tsx:152`                         | withTiming exit                                            | `web.exit`                                                                      | Never                                |
| `ui/objects/ChoiceStrip.tsx:104`                                  | withSpring, fill                                           | expressive.effectsFast                                                          | Never                                |
| `ui/objects/FilledPocket.tsx:285`                                 | withTiming, projection                                     | `duration.potProjection` + raw bezier                                           | at once                              |
| `ui/objects/FigureButton.tsx:59`, `:258`                          | `entering` FadeIn, no `exiting`                            | expressive.effectsDefault                                                       | Never                                |
| `ui/objects/FigureButton.tsx:234`                                 | withSpring, stroke press                                   | expressive.spatialFast                                                          | 0                                    |
| `ui/objects/Odometer.tsx:134`                                     | withDelay + withSpring                                     | `stagger.digit`, expressive.spatialDefault                                      | not drawn, the fade plays            |
| `ui/objects/Pocket.tsx:306`                                       | withSpring, pager dot width                                | standard.spatialFast                                                            | at once                              |
| `ui/objects/SlantedLevel.tsx:83-90`                               | withSpring clamped; `plan`: withTiming                     | **expressive**.spatialDefault; `budget.plan` + raw bezier                       | at once                              |
| `ui/objects/SlipStack.tsx:394`, `:438`, `:450`                    | withSpring mouth, rise; withTiming leave                   | standard.spatialDefault, standard.spatialFast; exit + raw bezier                | still path                           |
| `ui/objects/Unfold.tsx:48-49`                                     | withSpring, height and opacity                             | standard.spatialDefault, standard.effectsDefault                                | both at once                         |
| `ui/bars/Dock.tsx:119-120`, `:249`, `:289`                        | withSpring, pill, faces, label in                          | expressive.spatialFast; effectsDefault                                          | all at once                          |
| `ui/bars/Glyph.tsx:57`                                            | withSpring, FILL                                           | expressive.effectsDefault                                                       | Never                                |
| `ui/bars/CountBadge.tsx:56`, `:63`                                | withSpring pop; withSequence                               | expressive.spatialFast; effectsDefault                                          | fade; Never                          |
| `ui/bars/MonthHeading.tsx:108`, `ui/bars/Headers.tsx:164`, `:266` | withSpring, name scale, row heights                        | expressive.effectsDefault                                                       | at once (doc)                        |
| `ui/bars/BackToNowAccessory.tsx:45-67`                            | custom `entering` and `exiting`                            | expressive.spatialFast, effectsDefault                                          | no rise, but the fade is lost (AF14) |
| `ui/pocket/ResultStrip.tsx:65`                                    | withSequence 0.75 → 1                                      | expressive.effectsFast                                                          | Never                                |
| `ui/splash/AnimatedSplash.tsx:96`, `:136`, `:158`                 | useFrameCallback on the UI thread; withSpring fade, shrink | standard.effectsDefault; expressive.spatialDefault                              | `still` mode                         |
| `app/_layout.tsx:70`, `:185-195`                                  | stack `animation`                                          | `fade` (group sheet); `slide_from_right` (4 routes); platform default elsewhere | `none` for the 4 routes              |
| `app/(tabs)/_layout.tsx:21`                                       | tabs `animation: "fade"`                                   | library FadeSpec, 150 ms                                                        | same                                 |
| `app/add.tsx:45`                                                  | stack `animation`                                          | `fade_from_bottom`                                                              | `fade`                               |

Haptics in scope: `PressBase:157` (`pressHaptic`: virtualKey for primary, secondary and add, keyboardTap for keys, none for tonal and text), `Chip:173`, `SegmentedButtons:204`, `RadioGroup:152`, `SelectMenu:70`, `SelectField:140`, `ChoiceStrip:69`, `Headers:90` and `:106`, `BottomChrome:133` (segmentTick), `Switch:137` (toggleOn and toggleOff), `AddButtonSecond:110` and `SheetKeypad:49` (longPress), `SheetKeypad:55` (reject). `MonthCapsule:76` passes `haptic={null}`.

## Findings

### AF1 · P1 · every animated component · reduced

- **Where:** `ui/system/useReducedMotion.ts:6-11`, used without a seed across the app; `app/_layout.tsx` alone passes one.
- **Trigger:** any mount with _Remove animations_ on.
- **Now:** `useReducedMotion(initial = false)` then `AccessibilityInfo.isReduceMotionEnabled().then(…)`. The first render and first mount effect of every component see `false`. Entrances decided on mount take the moving path: `BackToNowAccessory` (`rise = reduced ? 0 : RISE`), `CountBadge` pop, `add.tsx:45` (`fade_from_bottom`). Each component also holds its own subscription.
- **Should:** one shared store, seeded synchronously with Reanimated's `useReducedMotion()`, as the root layout already does.
- **ID:** cross-cutting (doc § Reduced motion). **Web:** right, reduced is the CSS default.

### AF2 · P1 · every screen · snap

- **Where:** no arrival in scope. `ui/plan/choreography.ts:9` `arrivalDelay` and `:19` `firstArrival` have no caller outside tests; `stagger.list` is read nowhere else.
- **Trigger:** forward navigation, tab change, first load.
- **Now:** content appears at its place. `SlantedLevel.tsx:82` says "Still on arrival", so bars don't grow either. The old `Arrival.tsx` was deleted as dead code (AP-09 in `AUDIT/findings.md`) and nothing replaced it.
- **Should:** doc § Screen arrival, "Android: one shared modifier": rows rise `offset.arrive` and fade, `stagger.list` apart, cap 8, standard.spatialDefault + effectsDefault, never on back, refresh or sync. Reuse `arrivalDelay` and `springLayout`. Bars growing from zero contradicts the code's written choice: settle that before changing `SlantedLevel`.
- **ID:** `controls.arrival.open-a-new-destination`. **Web:** built (`apps/web/src/ui/system/screen-arrival.tsx`, `.pocket-arrive`).

### AF3 · P1 · StoreGate, Pocket · snap

- **Where:** `ui/system/StoreGate.tsx:78-80`; `ui/objects/Pocket.tsx:107`.
- **Trigger:** the store opens after the skeleton shows.
- **Now:** `if (data …) return children(data); if (failed) return <StoreFailed />; return <Delayed>{skeleton}</Delayed>`, and `loading ? <PocketSkeleton /> : …`: hard swaps.
- **Should:** doc § Loading, "Skeleton → content cross-fades straight into the arrival pattern". One place, StoreGate, covers every screen that uses it. The skeleton stays still.
- **ID:** `controls.skeleton.wait-for-a-list`. **Web:** the content replays the arrival in the skeleton's place.

### AF4 · P1 · every field and form · snap

- **Where:** `ui/system/FieldFrame.tsx:184`, `:247`, `:251`; `ui/system/RadioGroup.tsx:157`; `ui/system/FormError.tsx:25`; `ui/objects/AmountEntry.tsx:140`; `ui/objects/SlipStack.tsx:512`, `:524`.
- **Trigger:** an error or helper line appears, changes or goes.
- **Now:** `{below ? (…) : null}`, `if (!message) return null;`: the line appears in one frame and pushes everything under it. The border beside it fades.
- **Should:** height on standard.spatialDefault, words on effectsDefault, out in 150 ms; reduced: the fade alone. Extend `ui/objects/Unfold.tsx`. Text replacing text cross-fades in place.
- **ID:** `controls.validate.submit-missing-or-invalid-values`, `add.validate.continue-with-zero-or-no-amount`. **Web:** also snaps, but the field keeps `min-h-4` for the line, so little moves; its `FormError` pushes too.

### AF5 · P1 · buttons, chips, segments, bars · snap

- **Where:** `ui/system/PressBase.tsx:220`; `ui/system/Chip.tsx:161`; `ui/system/SegmentedButtons.tsx:257`; `ui/objects/ChoiceStrip.tsx:127`; `ui/objects/SpendingBar.tsx:374`.
- **Trigger:** press and release.
- **Now:** `{stateLayer && pressed && !disabled ? <View … /> : null}`: the 10 % layer is mounted and unmounted.
- **Should:** doc § State layers: opacity on effectsFast, kept under reduced motion. One `StateLayer` in place of five copies.
- **ID:** `controls.state.layer`. **Web:** fades (`state-layer`).

### AF6 · P1 · slips, sync segment, sheet rows, pager dots · snap

- **Where:** `ui/system/RingPressable.tsx:30` falls back to `NO_FOCUS_HIGHLIGHT` (`transparent`). Callers with no ripple and no pressed look: `ui/objects/SlipStack.tsx:490` (the front slip's words) and `:560` (slips behind), `ui/objects/SheetRows.tsx:251` and `:321`, `ui/pocket/ValidateSheet.tsx:199`, `ui/objects/Pocket.tsx:310`. Same result with plain `Pressable`: the sync segment, `ui/bars/MonthHeading.tsx:269`.
- **Trigger:** press.
- **Now:** nothing changes until the action happens.
- **Should:** "Every interactive component reacts the frame it is touched." Give `RingPressable` a default layer in its content colour, with an explicit opt-out for callers that draw their own.
- **ID:** `controls.state.layer`; `home.slips.bring-forward` for the slips behind; `sync.sheet.open-the-sync-status` for the segment. **Web:** slips not checked; the sheet row is a native `details`.

### AF7 · P1 · Home's pocket, level cards, pots, lines · snap

- **Where:** `ui/objects/PaceRow.tsx:78`; `ui/objects/FigureButton.tsx:348-350` (`key={line}` remounts the text); `ui/objects/FilledPocket.tsx:111`; `ui/objects/SpendingBar.tsx:405-414`; also `LevelCard`, `PocketAccountRows` and `Ticket` amounts.
- **Trigger:** a save or a sync changes a figure on screen.
- **Now:** the text is replaced in one frame while the hero beside it rolls or fades.
- **Should:** doc § The number settles, step 4 (_Par jour_, _cette semaine_ cross-fade) and § Changes you didn't cause: cross-fade in place on effectsDefault, Never. The person's own change also moves `offset.change`, except in the hero card.
- **ID:** `sync.remote.edit`, `home.balance.local`. **Web:** built (`cross-fade.tsx` in `pace-row`, `level-card`, `filled-pocket`, `pocket-account-row`, `total-figure`, `money-text`).

### AF8 · P1 · FigureButton stroke · snap

- **Where:** `ui/objects/FigureButton.tsx:398-416` (`setBox` from `onLayout`), `:278` (look), `:193` (digit colour).
- **Trigger:** the hero's number changes width, or crosses zero.
- **Now:** the SVG path is redrawn at the new `box.width` in one step while the digits roll. `look === "swipe" || look === "short" ? <Animated.View…> : null` swaps swipe, hatch and nothing at once; the digits' colour too.
- **Should:** the signature moment, step 3: the swipe follows the width on standard.spatialFast. At zero or below it fades out and the hatch appears on effectsSlow. Reduced: at once for the width.
- **ID:** `home.balance.local`, `home.balance.zero`. **Web:** width built (`.m-swipe-follow`).

### AF9 · P1 · sync segment, month heading · snap

- **Where:** `ui/bars/MonthHeading.tsx:145` (`syncIcon`), `:235-250` (icon and words).
- **Trigger:** offline, sending, synced.
- **Now:** icon and words are replaced at once. The in-progress icon is still.
- **Should:** doc § Sync status: cross-fade on effectsDefault; the in-progress icon turns once per second, linear, only while a sync runs; reduced: no turn. This is the documented loader exception, not a new loop.
- **ID:** `sync.sync.inspect-the-sync-label`. **Web:** `month-heading.tsx` shows no transition either.

### AF10 · P1 · root stack · inconsistent

- **Where:** `app/_layout.tsx:185-195`.
- **Trigger:** opening a detail.
- **Now:** `plan/line/[id]`, `plan/instalment/new`, `plan/set-aside/new` and `subscriptions` use `reducedMotion ? "none" : "slide_from_right"`. Every other route (`transaction/[id]`, `accounts/[id]`, `pots/[id]`, `loans/[id]`, `line/[id]`, `reports`, `settings`) takes the platform default. The comment above the Stack says "Android's default stack transitions for pushed routes".
- **Should:** one option for every pushed route. Doc § Into a detail: native stack push, reduced form a cross-fade, so `"fade"`, not `"none"`. Recommend dropping the four overrides and adding the reduced `"fade"` to `screenOptions`.
- **ID:** `navigation.detail.return`. **Web:** the detail pane cross-fades.

### AF11 · P2 · SlantedLevel · misuse

- **Where:** `ui/objects/SlantedLevel.tsx:24-27`, `:86-89`.
- **Now:** `...springFor(motion.expressive.spatialDefault), overshootClamping: true`; the `plan` branch is `withTiming(to, { duration: motion.budget.plan, easing: Easing.bezier(0.2, 0, 0, 1) })`.
- **Should:** doc § Progress bars: standard.spatialDefault, as `ProgressFill` uses. `plan` needs a named timing (AF12).
- **ID:** `home.bar.record-spending-against-a-line`. **Web:** right (`.obj-level`).

### AF12 · P2 · exit and projection curves · misuse

- **Where:** `ui/system/AddButtonSecond.tsx:174-177`, `ui/objects/SlipStack.tsx:66-69` (`Easing.bezier(0.3, 0, 0.8, 0.15)`); `ui/objects/FilledPocket.tsx:31`, `ui/objects/SlantedLevel.tsx:88` (`Easing.bezier(0.2, 0, 0, 1)`). Outside scope, same copies: `ahead/Forecast.tsx:224`, `close/CloseParts.tsx:72`, `close/PocketSlips.tsx:52`, `activity/SwipeRow.tsx:52`, `activity/ActivityPocketView.tsx:106`, `plan/PlanBoard.tsx:282`, `plan/PlanSplit.tsx:37`, `add/AmountEntry.tsx:60`.
- **Now:** the token's curve retyped by hand. Only `SnackbarHost` reads `web.exit.easing`, through `bezierPoints`; `activity/detail.ts` has a second parser, `cubicBezier`. `motion.test.ts` doesn't catch `Easing.bezier`.
- **Should:** `EXIT` and `timingFor(token)` in `ui/motion.ts`, one parser, and a test that refuses `Easing.bezier(` elsewhere.
- **ID:** cross-cutting. **Web:** reads the CSS variables.

### AF13 · P2 · Unfold, RadioCard, Dock, AddButtonSecond, AddButton · reduced

- **Where:** `ui/objects/Unfold.tsx:47-49`; `ui/system/RadioGroup.tsx:326`; `ui/bars/Dock.tsx:119`, `:289`; `ui/system/AddButtonSecond.tsx:188-193`; `ui/system/AddButton.tsx:207`.
- **Now:** `opacity.value = at ? 1 : withSpring(…)`, `reducedMotion ? target : withSpring(target, CARD_FILL)` and the like: the fade is dropped with the movement.
- **Should:** "Colour, opacity and state layers are unchanged." Positions at once, fades kept with Never. Dock: "Pill and icon cross-fade".
- **ID:** `home.lines.open`, `close.radio.choose-what-happens-to-the-leftover`, `navigation.dock.switch-between-accueil-activite-plan-and-comptes`, `navigation.add.second-action`. **Web:** `.obj-panel` and `.obj-second` also transition only without reduced motion.

### AF14 · P2 · BackToNowAccessory · reduced

- **Where:** `ui/bars/BackToNowAccessory.tsx:22`, `:45-55`.
- **Now:** under reduced motion only the rise is removed. `EFFECTS` has no Never, so `withSpring(1, EFFECTS)` jumps as well.
- **Should:** "Cross-fades in place": Never on the opacity.
- **ID:** `navigation.now.return-to-the-current-month`. **Web:** same gap (`.pocket-accessory` transitions only under `no-preference`).

### AF15 · P2 · BackToNowAccessory · interruption

- **Where:** `ui/bars/BackToNowAccessory.tsx:56-66`.
- **Trigger:** back to the current month while the accessory is still rising.
- **Now:** `exiting` starts from `initialValues: { opacity: 1, transform: [{ translateY: 0 }] }`: it flashes to full, then leaves.
- **Should:** leave from the painted value. Keep it mounted and drive one shared value, as the web does.
- **ID:** `navigation.now.return-to-the-current-month`. **Web:** right (a CSS transition on a mounted element).

### AF16 · P2 · AnimatedSplash · reduced

- **Where:** `ui/splash/exit.ts:19`, `ui/splash/AnimatedSplash.tsx:136`.
- **Now:** `still` mode calls `crossFade()`, but `FADE` has no Never: the splash vanishes in one frame.
- **Should:** cross-fade out on effectsDefault with Never.
- **ID:** missing for the exit. **Web:** n/a.

### AF17 · P2 · Chip · snap

- **Where:** `ui/system/Chip.tsx:140-156`, `:193`.
- **Trigger:** selecting or deselecting a chip with no icon.
- **Now:** the check's slot appears with `paddingLeft: start === "none" ? space[4] : space[2]`: the chip's width jumps and its neighbours move. On deselect the check goes at once.
- **Should:** the width follows on standard.spatialFast (`springLayout(LinearTransition, …)`); reduced: at once, the check still fades.
- **ID:** `add.chip.add-or-remove-an-etiquette`. **Web:** the colour fades; the width was not checked.

### AF18 · P2 · ChoiceStrip, SegmentedButtons · snap

- **Where:** `ui/objects/ChoiceStrip.tsx:107`, `:139-141`; `ui/system/SegmentedButtons.tsx:246`.
- **Now:** the fill fades, but the strip's label changes colour and weight at once (`selected ? "titleSmall" : "labelLarge"`). In segments the label interpolates and its icon takes `look.content` at once.
- **Should:** both on the fill's own progress: interpolate the colour, stack two icon layers. The weight can stay a swap under a cross-fade.
- **ID:** `plan.segment.switch-lignes-and-a-venir`, `add.segment.choose-depense-revenu-or-virement`. **Web:** segments use `transition-colors`.

### AF19 · P2 · disclosure chevrons · snap

- **Where:** `ui/objects/SheetRows.tsx:259` (`open && styles.turned`); `ui/system/Button.tsx:179` (menu); `ui/pocket/ValidateSheet.tsx:208`.
- **Now:** the first flips in one frame; the other two never turn. `SelectField.tsx:154` already does it right, privately.
- **Should:** 180° on expressive.spatialFast; reduced: cross-fade. Extract `Chevron` from `SelectField`.
- **ID:** `expand` (library entry); `missing` for the button's menu. **Web:** the sheet row turns (`sheet-rows.tsx:121`).

### AF20 · P2 · ValidateSheet, MoveSheet · snap

- **Where:** `ui/pocket/ValidateSheet.tsx:165-195` (`details`), its `PotNote`; `ui/pocket/MoveSheet.tsx`: `view.button ? <SheetButton/> : null`, `view.note ? …`.
- **Now:** _Date et compte_ is swapped for two fields in one frame; the sheet jumps by their height. The move's button and note appear the same way.
- **Should:** `Unfold` for the two fields and the note; a fade for the button.
- **ID:** `home.paymentflow.valider-an-upcoming-payment`, `home.amount.confirm-a-move-between-two-lines`. **Web:** not checked.

### AF21 · P2 · AmountEntry in sheets · inconsistent

- **Where:** `ui/objects/AmountEntry.tsx:87-91`, `:133`.
- **Now:** a plain `Text`: digits appear at once and the font size steps down as the amount grows. Add's own `ui/add/AmountEntry.tsx` animates each digit.
- **Should:** doc § Typing an amount: the same digit motion in both. Share Add's digit.
- **ID:** `home.paymentflow.valider-an-upcoming-payment`; digit motion in sheets `missing`. **Web:** no transition found in `objects/amount-entry.tsx`.

### AF22 · P2 · ValidateSheet, MoveSheet · haptic

- **Where:** `ui/pocket/ValidateSheet.tsx`, `save`: `setError(SCHEMA_MESSAGES.amountMissing); return;`; `ui/pocket/MoveSheet.tsx`, `save`: `setError(parseError ?? HOME_COPY.amountRequired); return;`.
- **Now:** a refused save is silent. Add, the line editor, instalments, set-aside, setup lines and the balance sheet all play `reject`.
- **Should:** `haptic("reject")` before the error, as `ui/accounts/BalanceSheet.tsx:200`. The move also saves with no `confirm` (`ui/home/use-home-writes.ts`, `move`) while `validate` and `transferDone` have it. The doc's list doesn't name a move: decide.
- **ID:** `controls.validate.submit-missing-or-invalid-values`. **Web:** silent by rule.

### AF23 · P2 · MonthListSheet · haptic

- **Where:** `ui/bars/MonthListSheet.tsx`, `choose`; `ui/bars/Headers.tsx:106`; `ui/system/SelectField.tsx:140`.
- **Now:** `close(() => { onClose(); … onChoose(month); })`: the tick plays in `onChoose`, after the sheet has gone, not at the tap.
- **Should:** `segmentTick` in `choose`, before `close`, once, and only for another month; remove the two callers' ticks.
- **ID:** `navigation.months.choose-a-closed-current-or-future-month`, `controls.months.choose-a-form-month`. **Web:** silent.

### AF24 · P2 · ChoiceCard · haptic

- **Where:** `ui/system/ChoiceParts.tsx:92-98`; callers `ui/close/CloseParts.tsx:437`, `:475`.
- **Now:** a radio card with no `segmentTick` (the close flow only has `confirm`, `CloseScreen.tsx:526`). Its border goes `transparent` → `primary` and 1.5 → 2 at once.
- **Should:** `segmentTick` when the choice changes; border on effectsFast like `FieldFrame`, with a constant width so the content doesn't shift.
- **ID:** `close.radio.choose-what-happens-to-the-leftover`. **Web:** not checked.

### AF25 · P2 · inline fields · inconsistent

- **Where:** `ui/system/FieldFrame.tsx:160`, `ui/system/InlineTextField.tsx:67`, `ui/system/EntryAmountField.tsx:71`.
- **Now:** `borderBottomWidth: focused || error ? space.half : 0` (the row also shifts 2 dp), `borderBottomColor: focused ? pocket.action : "transparent"`: the focus line snaps. The boxed field fades.
- **Should:** the same `FIELD_SPRING`, effectsFast + Never; a constant width with animated opacity.
- **ID:** `controls.field.focus-type-in-or-clear-a-text-field`. **Web:** the boxed field fades; no inline variant checked.

### AF26 · P2 · FormSheet · interruption

- **Where:** `ui/system/FormSheet.tsx`: `dismiss = () => (dirty ? setAsking(true) : close())`, with the sheet unmounted while `asking`.
- **Trigger:** Back or the scrim with changes, then _Continuer l'édition_.
- **Now:** the sheet disappears in one frame under the dialog, then slides in again.
- **Should:** keep the sheet mounted under the dialog. If Compose can't stack them, hide it with its own exit. Needs a device check first.
- **ID:** `controls.dialog.close-an-edited-form`. **Web:** the dialog opens over the form.

### AF27 · P2 · HomeHeader, MonthHeading · snap

- **Where:** `ui/bars/Headers.tsx:150-187`, `ui/bars/MonthHeading.tsx:145`, `:159`.
- **Trigger:** scrolling under the header; stepping a month.
- **Now:** the row's height and the name's scale ease, but the range line and the icon that replaces it appear and go at once. The new month's name replaces the old at once.
- **Should:** doc § Top-level header, "all on effects.default": fade the range line. The month's name cross-fades on effectsDefault.
- **ID:** `navigation.month.press-previous-or-next-month`; header `missing`. **Web:** the height eases; the name was not checked.

### AF28 · P2 · SlipStack · snap

- **Where:** `ui/objects/SlipStack.tsx:307` (`bring`), `:560` (`Behind`).
- **Now:** the chosen slip rises (`CHOSEN_FROM`), but the former front and the other slips take their new depth, colour and margins in one frame.
- **Should:** "the former one goes behind": the slips behind move on standard.spatialFast; reduced: at once. Undo stays still, as documented.
- **ID:** `home.slips.bring-forward`. **Web:** not compared in detail.

### AF29 · P2 · SnackbarHost · snap

- **Where:** `ui/system/snackbar/model.ts:32-39`; `SnackbarHost.tsx`, `finish`.
- **Now:** a new snackbar gives a new `hostKey`, so the old one is unmounted with no exit; the action button and the TalkBack screen change also call `finish` directly.
- **Should:** `fadeOut` (150 ms) before the swap and after the action. A replaced undo still stands.
- **ID:** `controls.snack.undo-a-recent-change`. **Web:** has a `data-leaving` exit; replacement not checked.

### AF30 · P2 · SpendingBar, FilledPocket · snap

- **Where:** `ui/objects/SpendingBar.tsx:162` (`view.over ? <FadedHatch/> : …`), `:355` (`open && styles.joined`); `ui/objects/FilledPocket.tsx:202` (only `laterLevel` is animated).
- **Now:** a line that goes over swaps its fill for the hatch at once; the bar's lower corners square off at once while the panel unfolds; a pot's level jumps when its balance changes.
- **Should:** hatch in on effectsSlow; corners with the panel's progress; pot level on standard.spatialDefault, clamped.
- **ID:** `home.bar.record-spending-against-a-line`, `home.lines.open`; pot level `missing`. **Web:** `.obj-level` moves; the hatch was not checked.

### AF31 · P2 · SearchField · snap

- **Where:** `ui/system/SearchField.tsx:50`.
- **Now:** `value ? <IconButton icon="close" …/> : null`: the clear button appears and goes at once.
- **Should:** fade on effectsFast with its room reserved.
- **ID:** `activity.search.open-search-and-enter-a-query`. **Web:** no transition found either.

### AF32 · P3 · ResultStrip, CountBadge · inconsistent

`ui/pocket/ResultStrip.tsx:51` uses effectsFast while its header comment (and the web's `useValueFade`) say `effects.default`. Both files dip to 0.75 opacity with the text swapped at once, rather than a cross-fade. ID `controls.result.update`, `navigation.badge.receive-a-pending-transfer-count`. Web: the same 0.75 dip in the strip.

### AF33 · P3 · CountBadge, Dock · snap

`ui/bars/CountBadge.tsx` has an entrance and no exit. In `ui/bars/Dock.tsx:289` the leaving label goes at once ("as it always did"), and `labels[shown] ?? 0` makes the pill widen by spring after the first measure at cold start. Fade the badge out; place the pill without a spring until measured. ID `navigation.badge.receive-a-pending-transfer-count`, `navigation.dock.switch-between-accueil-activite-plan-and-comptes`. Web: not compared.

### AF34 · P3 · RadioGroup · snap

`ui/system/RadioGroup.tsx:293` ring colour, `:356` title colour, and `selected && option.content` have no fade; the content has no exit while the card shrinks around it. Use the fill's progress, and `Unfold` for the content. ID `close.radio.choose-what-happens-to-the-leftover`. Web: the ring uses `transition-colors`.

### AF35 · P3 · Pocket pager dot · snap

`ui/objects/Pocket.tsx:321`: `opacity: current ? 1 : 0.5` snaps while the width springs. Fade it on effectsDefault. ID `home.pocket.turn-the-page`. Web: right (`.obj-dot` fades its opacity).

### AF36 · P3 · SelectMenu · haptic

`ui/system/SelectMenu.tsx:70`: `haptic("segmentTick")` plays before `if (option.value !== value)`, so picking the current value ticks. Segments and radios stay silent then. Move it inside the test. ID `controls.select.choose-an-item-from-a-picker`. Web: silent.

### AF37 · P3 · Button · snap

`ui/system/Button.tsx:103-110`: the leading icon ↔ arc swap after 300 ms, and the flat disabled look (base removed), happen at once. Cross-fade both on effectsFast. ID `controls.pending.submit-a-slow-request`, `controls.disabled.try-an-unavailable-action` (marked `none`: leave the disabled look unless the owner wants it). Web: not compared.

### AF38 · P3 · Switch, ProgressFill, Unfold · misuse

Animated layout properties: `Switch.tsx:112` moves the thumb by left, top, width and height; `ProgressFill.tsx:31` animates `width %`, and jumps when the target is 0 or 100. Prefer transforms, as `Dock` and `SlantedLevel` do. `Unfold` also re-animates when its open content changes height after a sync, a movement nobody asked for. ID `home.lines.open` for Unfold.

### AF39 · P3 · press state and scroll · interruption

`PressBase.tsx:114` goes through `setPressed` and an effect before `withSpring`, so a busy JS thread delays the press-down. `ui/objects/Pocket.tsx:220` handles `onScroll` in JS, and `ScreenScrollView`'s `onScrollY` posts to JS for each frame (`SearchView.tsx:292`, `FieldAnchor.tsx:81`). Write `travel` directly in `onPressIn` and `onPressOut`. ID `controls.button.press`.

### AF40 · P3 · AddButton · dead

`ui/system/AddButton.tsx:89` (`useScrollFold`), `:182` (`ExtendedAddButton`), `FoldingPocket` and `ui/system/add-button.ts:152` (`scrollFold`): no screen imports the scroll fold, and the doc says Add no longer extends since D38. No other file passes `extended`. Delete them with their tests.

### AF41 · P3 · principles.md · inconsistent

Doc drift, no code to change: § Selected segment describes a check that Android no longer draws (code comment FC-11, D16.9); the primary button's gleam (`PressBase.tsx:146`) isn't described. Tabs use the library's 150 ms fade, not `effects.default`, and it plays under reduced motion, as documented.

## Differences from the web, in short

- Web has, Android lacks: arrival, value cross-fade, rows fading in and out on a sync (`row-fades.tsx`), swipe width follow, fading state layers, sheet row chevron, pager dot opacity.
- Android has, web lacks: per-digit typing on Add (the doc marks the web's `.m-digit-roll` not built).
- Missing on both: animated error lines, the sync segment's cross-fade, the accessory's reduced fade.

## Checked and right

- Every spring goes through `springFor` with mass 1; no hand-written stiffness or damping.
- Press-down on standard.spatialFast both ways; no doubled haptic (`MonthCapsule` and `PotEditor` pass null).
- Checkbox draws, or fades when reduced. Switch colours and haptics. Radio dot leaves without a bounce.
- Boxed field: border, halo and label on effectsFast, kept when reduced.
- SelectField's chevron and its reduced cross-fade.
- Objects press with their own ripple: Ticket, FilledPocket, LevelCard, AccountPath, PaceRow, account rows.
- Snackbar timer exit: 150 ms, Never.
- Odometer: the documented overshoot, `stagger.digit`, capped by its budget; a sync cross-fades instead.
- SlipStack: leaves in 150 ms after the save, retargets, handles reduced motion mid-flight; Undo is still.
- Splash runs on the UI thread by transform; the Dock moves by transform only.
- Header heights on effectsDefault, at once when reduced, as documented.
- `home.objects.press` on the hero: expressive.spatialFast matches the web's `.obj-swipe`.
- Skeletons are still. Sheets, dialogs, menus, date pickers and pull to refresh are native.
- Assigning a shared value replaces the running animation: no uncancelled write found.
- Home's back-to-now ticks once per path (`HomeScreen.tsx:174`, `BottomChrome.tsx:133`).

## Not checked

- Device, emulator, TalkBack and slow-motion evidence. Frame cost in AF38 and AF39 is read from the code, not measured.
- `motion:impact`, `motion:check`, `motion:test` and the test suites: not run, as no source changed.
- The platform's default stack animation per Android version in react-native-screens.
- Predictive back and the Add container transform (doc § Transitions): not audited here.
- Compose's own timings for the snackbar entrance and tooltips.
- Web parity where an entry says so.
