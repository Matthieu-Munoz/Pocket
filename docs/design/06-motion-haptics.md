# 6. Motion and haptics

Motion in Pocket answers what you did. It shows where something came from, where it went and what changed. This page is the catalogue: every motion in the app, what causes it, what moves, its tokens, how each platform builds it, its haptic and its reduced form. Component and screen specs link here instead of restating values; where one disagrees with this page, this page wins.

Every entry can be played in the design system's **Motion** cards (_Rejouer_ replays it, _Mouvement réduit_ shows the reduced form).

## Principles

1. **Movement answers the person.** Motion with movement (rolls, slides, staggers, growing bars, height changes) only answers what the person did in this session, on this device: a tap, a save, a navigation. Nothing loops or plays by itself; the only motion without a touch is a loading indicator while something loads.
2. **Changes you didn't cause cross-fade in place.** A sync, an edit from the other device, a bill logged automatically or a day rolling over shows as a **quiet cross-fade** (`spring.effects.default`): changed values, new rows and removed rows fade, the layout settles without moving, nothing rolls, nothing staggers, arrival never replays.
3. **Screens arrive when you go to them.** One shared arrival pattern ([Screen arrival](#screen-arrival)) plays on forward navigation, a tab change, first load and app start. Never on back, refresh or sync.
4. **Money never overshoots.** Numbers and bars use the **standard** springs (no overshoot), so nothing visibly passes its true value. **One exception:** the digit wheels of the hero roll and of digits typed on Add keep the expressive spring's small overshoot. A wheel may briefly pass its digit by a fraction of a glyph (the hero's spring overshoots by about 1.5 % of its travel and is back within about 0.3 s); the value it lands on is exact. No other number and no bar overshoots.
5. **Calm, never alarmed.** No shake on error, no flashing, no red pulses, no confetti. Errors stay text, icon and the `REJECT` haptic.
6. **Never in the way.** Every animation is interruptible and retargets from where it is; a tap during a transition acts at once. Content is interactive from the first frame of an arrival.

**Budgets:**

- A reaction to a touch starts within one frame.
- Screen arrival finishes within 400 ms.
- The signature moment finishes within 700 ms, counted from the moment Add has collapsed into the FAB.
- Anything leaving takes 150 ms or less: exits are faster than entrances.

## Tokens

Pocket uses **Material 3 Expressive's motion scheme**: physics-based springs, not fixed durations. **Spatial** springs move things (position, size, shape, rotation) and may overshoot a little; **effects** springs change colour and opacity and never overshoot. Each comes in three speeds. Values are the `MotionScheme.expressive()` and `MotionScheme.standard()` tokens from Compose Material 3.

| Token                             | Damping ratio | Stiffness | Use                                                                   |
| --------------------------------- | ------------- | --------- | --------------------------------------------------------------------- |
| `spring.spatial.fast`             | 0.6           | 800       | Small things: press shape morph, switch thumb, radio dot, badges      |
| `spring.spatial.default`          | 0.8           | 380       | Medium things: FAB expanding, dialogs, menus, the hero digits rolling |
| `spring.spatial.slow`             | 0.8           | 200       | Large things: screen container transform (Add ↔ FAB), search view     |
| `spring.effects.fast`             | 1.0           | 3800      | State layers, icon swaps, chip fill and check                         |
| `spring.effects.default`          | 1.0           | 1600      | Fades, screen fade through, colour changes, the quiet cross-fade      |
| `spring.effects.slow`             | 1.0           | 800       | The highlighter swipe and fade-out, a highlight or mark fading        |
| `spring.standard.spatial.fast`    | 0.9           | 1400      | Numbers that change in place (with their 4 dp move), reduced morphs   |
| `spring.standard.spatial.default` | 0.9           | 700       | Progress bars, chart bars, screen arrival, height changes             |
| `spring.standard.spatial.slow`    | 0.9           | 300       | Bottom sheets entering (a sheet must not lift off the bottom edge)    |

**On web**, each spring is a CSS `linear()` curve generated from its damping ratio and stiffness (mass 1), with the duration set to the moment the spring stays within 1 % of its travel. The curve ends exactly on 1, so the cut is invisible. Tokens: `--duration-*` and `--easing-*` (`tokens.css`).

| Web token                  | Duration | From                              | Fallback without `linear()`         |
| -------------------------- | -------- | --------------------------------- | ----------------------------------- |
| `spatial-fast`             | 221 ms   | `spring.spatial.fast`             | `cubic-bezier(0.34, 1.36, 0.64, 1)` |
| `spatial-default`          | 325 ms   | `spring.spatial.default`          | `cubic-bezier(0.34, 1.2, 0.64, 1)`  |
| `spatial-slow`             | 449 ms   | `spring.spatial.slow`             | `cubic-bezier(0.2, 0, 0, 1)`        |
| `effects-fast`             | 107 ms   | `spring.effects.fast`             | `cubic-bezier(0.2, 0, 0, 1)`        |
| `effects-default`          | 165 ms   | `spring.effects.default`          | `cubic-bezier(0.2, 0, 0, 1)`        |
| `effects-slow`             | 234 ms   | `spring.effects.slow`             | `cubic-bezier(0.2, 0, 0, 1)`        |
| `standard-spatial-fast`    | 137 ms   | `spring.standard.spatial.fast`    | `cubic-bezier(0.2, 0, 0, 1)`        |
| `standard-spatial-default` | 193 ms   | `spring.standard.spatial.default` | `cubic-bezier(0.2, 0, 0, 1)`        |
| `standard-spatial-slow`    | 296 ms   | `spring.standard.spatial.slow`    | `cubic-bezier(0.2, 0, 0, 1)`        |
| `exit` (anything leaving)  | 150 ms   | M3 emphasized accelerate          | `cubic-bezier(0.3, 0, 0.8, 0.15)`   |

`linear()` is supported by every browser Pocket targets; the fallbacks are for older engines only.

**Choreography tokens** (same names on both platforms; dp on Android, px on web):

| Token                   | Value | Use                                                   |
| ----------------------- | ----- | ----------------------------------------------------- |
| `stagger-list`          | 20 ms | Rows arriving, one after another                      |
| `stagger-digit`         | 30 ms | Hero digit columns, rightmost first                   |
| `stagger-menu`          | 15 ms | Menu items fading in                                  |
| `stagger-cap`           | 8     | Items after the eighth arrive with the eighth         |
| `offset-shared-axis`    | 30    | Shared axis X slide, stack push on compact web        |
| `offset-arrive`         | 8     | How far a row rises when it arrives                   |
| `offset-snackbar`       | 16    | How far a snackbar rises                              |
| `offset-change`         | 4     | An amount's move in the direction of its change       |
| `scale-dialog-enter`    | 0.96  | Dialog (and web Add) start scale                      |
| `scale-tooltip-enter`   | 0.8   | Tooltip start scale                                   |
| `scale-menu-enter`      | 0.8   | Menu start height scale                               |
| `scale-predictive-back` | 0.9   | Smallest scale of a screen following the back gesture |
| `scale-swipe-threshold` | 1.2   | Trailing icon scale past the swipe threshold          |

**Building it.** Android: components from Expo UI (Jetpack Compose Material 3) use these springs natively; custom views use Reanimated `withSpring` with the token's damping ratio and stiffness. Web: the shared motion layer in the design system's `bundle.css` (`.morph`, `.nav-ind`, `.fill-on-select`, `.ripple`, and play classes `.m-*`), CSS transitions and animations on `transform`, `translate`, `scale` and `opacity`, and the View Transitions API between pages.

## Touch reactions

Every interactive component reacts the frame it is touched.

| Entry                     | Trigger and what moves                                                                                                                                                                                                                                                                                                  | Tokens                                          | Android / web                                                                                                       | Haptic                     | Reduced form                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------- |
| State layers              | Hover, focus, press, drag: the content colour over the container at 8, 10, 10 and 16 %                                                                                                                                                                                                                                  | `effects.fast`                                  | Native ripple from the touch point / state layer, plus a ripple from the pointer on buttons, chips, rows, nav items | none                       | Same (opacity only)                               |
| Press shape morph         | While pressed, buttons, icon buttons, FAB, keypad keys, segmented buttons and chips tighten their corners: `corner.full` → `corner.medium` (small buttons, keys) or `corner.largeIncreased` (medium buttons, the save key); others one step down (FAB `large` → `medium`, chip `small` → `extraSmall`); back on release | `spatial.fast`                                  | Compose shape morph / `.morph` with `--morph-radius`                                                                | the control's own          | Kept, with `standard.spatial.fast` (no overshoot) |
| Selected indicator        | Navigation bar and rail: the pill grows from its centre to full width while the icon fills (`FILL` 0 → 1; its weight stays 500); web sidebar item likewise                                                                                                                                                              | `spatial.fast` (pill), `effects.default` (icon) | Native NavigationBar / `.nav-ind`, `.fill-on-select`                                                                | none                       | Pill and icon cross-fade                          |
| Selected segment          | The check enters by widening the segment; label shifts to make room                                                                                                                                                                                                                                                     | `spatial.fast`                                  | Native SegmentedButton / width transition                                                                           | `SEGMENT_TICK`             | Check cross-fades, no width change                |
| Toggle icon button        | Selected goes round → `corner.medium` (v1 has no toggle icon button; for when one is added)                                                                                                                                                                                                                             | `spatial.fast`                                  | Native / `.morph`                                                                                                   | none                       | Shape cross-fades                                 |
| Focus ring (web)          | Grows outward from the edge to 2 px and settles, as Material Web does; inset rings grow inward                                                                                                                                                                                                                          | `spatial-fast`                                  | Web only (`:focus-visible`)                                                                                         | none                       | Ring appears at once                              |
| Switch                    | Thumb grows while pressed, slides with a small overshoot, its icon cross-fades                                                                                                                                                                                                                                          | `spatial.fast`, `effects.fast`                  | Native Switch / thumb `translate`                                                                                   | `TOGGLE_ON` / `TOGGLE_OFF` | Thumb jumps, colours cross-fade                   |
| Checkbox                  | Container fills, the check path draws in                                                                                                                                                                                                                                                                                | `effects.default`                               | Native / SVG stroke                                                                                                 | none                       | Check cross-fades                                 |
| Radio button              | Inner dot scales from 0                                                                                                                                                                                                                                                                                                 | `spatial.fast`                                  | Native / `scale`                                                                                                    | `SEGMENT_TICK`             | Dot cross-fades                                   |
| Chip select               | Chip fills; its leading icon (or line avatar's icon on Add) cross-fades to `check`                                                                                                                                                                                                                                      | `effects.fast`                                  | Native FilterChip / colour transition                                                                               | `SEGMENT_TICK`             | Same                                              |
| Text field                | On focus the label floats and shrinks, the active indicator thickens 1 → 2                                                                                                                                                                                                                                              | `spatial.default`, `effects.fast`               | Native TextField / label `translate` + `scale`                                                                      | none                       | Label moves at once, indicator cross-fades        |
| Keypad key                | Circle → rounded square while pressed (the press morph), state layer 10 % of the key's content colour                                                                                                                                                                                                                   | `spatial.fast`                                  | Custom key (Reanimated) / `.morph`                                                                                  | `KEYBOARD_TAP`             | Morph kept without overshoot                      |
| Drag (sheet, swipe, back) | Follows the finger 1:1; springs only on release                                                                                                                                                                                                                                                                         | release: the entry's spring                     | Gesture handler / pointer events                                                                                    | thresholds only            | Follows the finger; release jumps or cross-fades  |
| Two-state icon            | Meaning flips (`add` ↔ `close`, `visibility` ↔ `visibility_off`): cross-fade with a 90° turn; `expand_more` turns 180°; outlined ↔ filled through the `FILL` axis                                                                                                                                                       | `spatial.fast` (turn), `effects.fast` (fade)    | Compose `AnimatedContent` / `rotate` + `opacity`; `font-variation-settings` on web                                  | none                       | Cross-fade without the turn                       |

## Containers

Containers grow out of what opened them and leave faster than they came.

| Entry        | Trigger and what moves                                                                                                                                             | Tokens                                                  | Android / web                                                            | Haptic                                                                       | Reduced form                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------ |
| Dialog       | Opens: fades in and scales from `scale-dialog-enter`; closes: fades                                                                                                | `spatial.default` + `effects.default`; `exit`           | Native AlertDialog / `.m-dialog-in`, `.m-dialog-out`                     | `CONFIRM` when its confirming action completes a key action (reopen, delete) | 150 ms cross-fade              |
| Bottom sheet | Slides up over a fading scrim and follows the finger; dismiss slides down                                                                                          | `standard.spatial.slow`; `exit`                         | Native ModalBottomSheet / `.m-sheet-in`, `.m-sheet-out`                  | none                                                                         | Cross-fade, scrim fades        |
| Menu         | Expands from its anchor: height scales from `scale-menu-enter` with a fade; items fade in `stagger-menu` apart                                                     | `spatial.default`, `effects.default`                    | Native DropdownMenu / `.m-menu-in` (set `--i` on items)                  | none                                                                         | Menu fades in, items together  |
| Tooltip      | Fades in and scales from `scale-tooltip-enter` (plain and rich)                                                                                                    | `spatial.fast` + `effects.fast`                         | Native TooltipBox / `.m-tooltip-in`                                      | none                                                                         | Fade                           |
| Snackbar     | Rises `offset-snackbar` and fades in; leaves by fading                                                                                                             | `spatial.default` + `effects.default`; `exit`           | Native Snackbar / `.m-snackbar-in`, `.m-snackbar-out`                    | none                                                                         | Fade in, fade out              |
| Home banner  | Opens: its height grows and pushes content down while it fades in; closes by collapsing                                                                            | `standard.spatial.default`; `exit`                      | `AnimatedVisibility(expandVertically)` / `.m-banner-open`, `.m-collapse` | none                                                                         | Appears and leaves with a fade |
| Search       | Android: the `search` icon button grows into the search view (container transform). Web: the always-visible field takes focus and its results panel opens below it | `spatial.slow` (Android), `spatial.default` (web panel) | Native SearchBar / panel height + fade                                   | none                                                                         | Fade                           |
| FAB          | Collapses to 56 on scroll down and expands on scroll up; the label fades before the width shrinks                                                                  | `spatial.default`, `effects.fast`                       | Native ExtendedFloatingActionButton `expanded` / width transition        | none                                                                         | Label cross-fades, width jumps |

## Transitions between screens

| Move                                             | Android                                                                                                                                                                                              | Web                                                                                                                                       | Reduced form                                       |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Between navigation destinations                  | Fade through (`effects.default`), no slide                                                                                                                                                           | View transition cross-fade (`effects-fast`)                                                                                               | Same                                               |
| Into a detail (line, transaction, account)       | Native stack push, predictive back supported                                                                                                                                                         | List-detail: the detail pane cross-fades. Compact: slides in `offset-shared-axis` with a fade                                             | Cross-fade                                         |
| Opening Add from the FAB                         | **Container transform**: the FAB grows into the Add screen (`spatial.slow`); saving reverses it into the FAB                                                                                         | Dialog: fades in and scales from `scale-dialog-enter` (`spatial-default`)                                                                 | Cross-fade                                         |
| Sheets                                           | Native modal bottom sheet ([Containers](#containers))                                                                                                                                                | Same on compact; centred dialog on medium and up                                                                                          | Cross-fade                                         |
| Month switching (previous / next)                | Shared axis X: content slides `offset-shared-axis` and fades, in the direction of time (`spatial.default` + `effects.default`); replaces arrival                                                     | Same                                                                                                                                      | Cross-fade                                         |
| Plan's _Lignes_ ↔ _À venir_, other view switches | Shared axis X                                                                                                                                                                                        | Same                                                                                                                                      | Cross-fade                                         |
| Back (predictive)                                | The screen follows the finger, scales down to `scale-predictive-back` while its corners round to `corner.extraLarge`, the previous screen shows behind; commit or cancel springs (`spatial.default`) | Browser back: the reverse view transition, no arrival                                                                                     | Screen follows without scaling; commit cross-fades |
| Top app bar                                      | Medium flexible bar collapses with the scroll (scroll-linked, not timed); its container colour changes when content scrolls under it (`effects.default`)                                             | Same; the colour change is toggled once content is under the bar (a scroll listener, or a `scroll-state` container query where supported) | Colour changes at once                             |

Predictive back (Android 14+) on every screen; nothing intercepts back except a form with unsaved changes (which asks once, see [patterns.md](patterns.md#leaving-unsaved-changes)). `app.json` currently has `predictiveBackGestureEnabled: false`; turn it on when navigation is built. On web, a browser without the View Transitions API swaps the content without animation.

## Screen arrival

**When:** forward navigation, a top-level tab change, first load after a skeleton, app start. **Never** on back navigation, refresh, sync or any data update. When month switching (shared axis X) applies, it replaces arrival.

**What moves:** the screen's content rises `offset-arrive` and fades in, top to bottom, rows `stagger-list` apart, capped at `stagger-cap` (rows after the eighth arrive with the eighth), on `standard.spatial.default` (no bounce on text) with an `effects.default` fade. In the same pass:

- progress bars grow from zero to their value (`standard.spatial.default`);
- the Home hero's highlighter swipes in left to right (`effects.slow`); the hero digits do not roll on arrival;
- report charts grow from the baseline (`standard.spatial.default`);
- pot tiles fill their target bar (`standard.spatial.default`).

Content is interactive from the first frame; a tap during arrival acts at once. The whole pass finishes within 400 ms (web: 193 ms + 7 × 20 ms = 333 ms).

**Build:** Android: one shared modifier that animates rows' alpha and translation from the list's index; bars animate from 0 on first composition. Web: `.m-arrive` on each row with `--i` set to its index, `.m-bar-grow`, `.m-highlight-swipe`. **Haptic:** none. **Reduced:** the whole content fades in once over 150 ms; bars, highlighter and charts appear at their value.

## Data changing in place

Movement only for the person's own actions; everything else is the quiet cross-fade ([Principles](#principles)).

### The signature moment: the number settles

The one choreographed animation in Pocket. It plays when you come back to Home after logging, editing, deleting or validating something that changes _Reste à dépenser_ (785,65 € → 743,15 € after a 42,50 € expense).

1. The Add screen collapses back into the FAB (container transform, `spatial.slow`). The 700 ms budget starts when this ends.
2. _Reste à dépenser_ **rolls** from the old value to the new one: each digit column scrolls vertically like an odometer, rightmost digits first, `stagger-digit` apart, on `spatial.default`: the overshoot exception, a fraction of a glyph past, then rest on the exact value. Cents roll with the euros.
3. The highlighter swipe re-draws behind the number, left to right (`effects.slow`), starting when the digits are 70 % through.
4. _Par jour_ and _cette semaine_ cross-fade to their new values (`effects.default`). They don't roll: one moving number is enough.
5. The touched line's progress bar grows to its new length (`standard.spatial.default`, no overshoot).

It confirms, without a snackbar, that the expense counted and how much is left now. If the value went to zero or below, step 3 is replaced by the highlighter fading out (`effects.slow`). **A sync** that changes _Reste à dépenser_ cross-fades the hero instead of rolling it, and nothing else in the sequence plays. **Haptic:** `CONFIRM` on save (step 1). **Reduced:** the hero cross-fades to its new value, the highlighter appears without the swipe, the bar takes its new length at once. **Web:** each digit column holds a 0–9 strip that a script translates from the old digit to the new one (`spatial-default`, rightmost first, `stagger-digit` apart; the `DataChange` card shows it), then `.m-highlight-swipe`; the line's fill animates its width from the old value (`.m-bar-grow` is for bars growing from zero on arrival). `.m-digit-roll` is for digits typed on Add.

### Other changes

| Entry                      | Trigger and what moves                                                                                                                                                                                                               | Tokens                                             | Android / web                                                    | Haptic                                            | Reduced form                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------- |
| Typing an amount (Add)     | A new digit enters from below 8 with a fade (the overshoot exception); backspace: the digit leaves upward                                                                                                                            | `spatial.fast`, `effects.fast`; `exit`             | Reanimated per digit / `.m-digit-roll`                           | `KEYBOARD_TAP`; long-press backspace `LONG_PRESS` | Digits cross-fade                               |
| Other amounts changing     | After your action: the new value cross-fades in with a `offset-change` move in the direction of the change (up when it grows)                                                                                                        | `effects.default` + `standard.spatial.fast`        | `AnimatedContent` / `.m-crossfade` + `translate`                 | none                                              | Cross-fade only                                 |
| Progress bars              | Grow or shrink to the new value, never past it; overspend stripes slide in from the plan mark                                                                                                                                        | `standard.spatial.default`                         | Custom bar (Reanimated) / `.m-bar-grow`, `scale` transition      | none                                              | New length at once                              |
| Saving with the save key   | The key morphs and its `check` fills (`FILL` 0 → 1), then the container transform back to Home                                                                                                                                       | `spatial.fast`, `effects.fast`                     | Custom key / `font-variation-settings` transition                | `CONFIRM`                                         | Check fills, no morph overshoot                 |
| List insert                | Your new row: its height opens, then its content fades in                                                                                                                                                                            | `standard.spatial.default`, `effects.default`      | `animateItem()` / `.m-banner-open` pattern + fade                | none                                              | Row fades in                                    |
| Delete with undo           | The row fades, then its height collapses; the snackbar rises; _Annuler_ reverses it                                                                                                                                                  | `exit` (≤ 150 ms in all)                           | `animateItem()` / `.m-collapse`                                  | none                                              | Row fades out; undo fades it back               |
| Swipe to delete (Activity) | The row follows the finger; past the threshold the trailing icon scales 1 → `scale-swipe-threshold`                                                                                                                                  | `spatial.fast`                                     | `SwipeToDismissBox` / pointer events                             | `GESTURE_THRESHOLD_ACTIVATE` / `_DEACTIVATE`      | Row follows the finger; icon cross-fades colour |
| Reorder                    | The lifted row rises to elevation 2; others move aside                                                                                                                                                                               | `spatial.default`                                  | `animateItem()` / FLIP on web                                    | `SEGMENT_TICK` on each slot                       | Others take their place at once                 |
| Filter change              | Rows leaving fade; remaining rows move to their new place; new rows arrive `stagger-list` apart                                                                                                                                      | `exit`, `spatial.default`, arrival                 | `animateItem()` / FLIP + `.m-arrive`                             | none                                              | Cross-fade of the list                          |
| Group expand / collapse    | Height animates, the `expand_more` chevron turns 180°                                                                                                                                                                                | `standard.spatial.default`, `spatial.fast`         | `AnimatedVisibility` / `.m-banner-open`, `.m-collapse`           | none                                              | Rows fade, chevron swaps                        |
| Pencil → ink               | A planned amount becomes real (due bill confirmed, pending transfer done): the dashed ring turns solid then fades; the slant animates −10 → 0 (web, variable font) or cross-fades (Android); then the row collapses out of _À venir_ | `effects.default`, `standard.spatial.default`      | Cross-fade / `font-variation-settings` transition, `.m-collapse` | `CONFIRM`                                         | Cross-fades; row fades out                      |
| Auto-logged bill appears   | Not your action: the row cross-fades in with a `highlight` background that holds 2 s, then fades. Only the first time the row is seen. No movement                                                                                   | `effects.default`, `effects.slow`                  | Cross-fade / `.m-crossfade`                                      | none                                              | Same                                            |
| Badge                      | Appears: scales in from 0; count changes: cross-fade                                                                                                                                                                                 | `spatial.fast`, `effects.default`                  | Native Badge / `scale` + `.m-crossfade`                          | none                                              | Fades in                                        |
| Sync status                | The icon cross-fades between states; the in-progress icon turns slowly only while a sync runs                                                                                                                                        | `effects.default`; turn 1 s per revolution, linear | Custom / `rotate` animation while sending                        | none                                              | No turn; states cross-fade                      |
| Month close steps          | Each step slides in from the right (shared axis X); the final step: the month's dot fills from pencil outline to ink. No confetti                                                                                                    | `spatial.default`                                  | Shared axis / `translate` + fade                                 | `CONFIRM` on closing the month                    | Steps cross-fade; dot cross-fades               |
| Setup progress             | The highlighter moves to the next step                                                                                                                                                                                               | `spatial.default`                                  | Custom / `translate`                                             | none                                              | Highlighter cross-fades                         |
| Row you come back to       | After saving an edit or going back from a detail: the row you were on holds a `secondaryContainer` background, then fades. No movement                                                                                               | `effects.slow`                                     | Cross-fade / `.m-crossfade`                                      | none                                              | Same                                            |
| Changes you didn't cause   | Sync, the other device, auto-logged rows, a day rolling over: values, new rows and removed rows cross-fade in place                                                                                                                  | `effects.default`                                  | Cross-fade / `.m-crossfade`                                      | none                                              | Same                                            |

## Loading

- Under 300 ms: show nothing.
- 300 ms to 2 s: skeleton rows (static `surfaceContainerHigh` blocks, text lines with `corner.small`, no shimmer) for lists; `LoadingIndicator` (48 dp, `size.loadingIndicator`) for whole-screen waits.
- Over 2 s or uncertain: `LoadingIndicator` plus a line of text saying what is happening (_Synchronisation…_).
- Never animate a skeleton. Shimmer is motion without meaning. Skeleton → content cross-fades straight into the [arrival](#screen-arrival) pattern.

| Entry               | What moves                                                                                         | Android / web                                           | Reduced form                              |
| ------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------- |
| `LoadingIndicator`  | M3 Expressive: seven shapes morph into each other while the whole rotates; runs only while loading | Native LoadingIndicator / SVG path morph + rotation     | A static shape with the text; no rotation |
| Contained indicator | Same, on a `primaryContainer` circle: pull to refresh (40 dp, `size.pullToRefreshIndicator`)       | Native PullToRefreshBox / CSS for the contained variant | Static shape, pull distance still follows |
| Button progress     | A server save taking over 300 ms shows an 18 dp arc in the button (expense logging never does)     | Native CircularProgressIndicator / CSS rotation         | Static arc in place of the icon           |

No wavy progress indicators.

## Haptics (Android)

Use the platform's semantic haptic constants (through `expo-haptics`' Android haptics API, or Compose's `LocalHapticFeedback`). Never custom vibration patterns. Haptics follow the system's touch-feedback setting. Each catalogue entry above names its pair.

| Event                                                                                                                                                                  | Constant                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Keypad digit, comma                                                                                                                                                    | `KEYBOARD_TAP`                 |
| Keypad backspace                                                                                                                                                       | `KEYBOARD_TAP`                 |
| Long-press backspace (clear amount)                                                                                                                                    | `LONG_PRESS`                   |
| Save an expense or a line, confirm a due bill or a pending transfer, finish setup or the weekly check-in, close a month, a dialog's confirming action (reopen, delete) | `CONFIRM`                      |
| Action refused (save with no amount, invalid field)                                                                                                                    | `REJECT`                       |
| Switch on / off                                                                                                                                                        | `TOGGLE_ON` / `TOGGLE_OFF`     |
| Segmented button, chip selection, radio button, selection in a menu or picker grid, month switch, reorder slot                                                         | `SEGMENT_TICK`                 |
| Time picker wheel steps (reminder time)                                                                                                                                | `SEGMENT_FREQUENT_TICK`        |
| Swipe past the delete threshold                                                                                                                                        | `GESTURE_THRESHOLD_ACTIVATE`   |
| Swipe released back under the threshold                                                                                                                                | `GESTURE_THRESHOLD_DEACTIVATE` |

No haptic on navigation, scrolling, opening a screen or arrival. Web has no haptics.

## Reduced motion

When Android's _Remove animations_ is on, or `prefers-reduced-motion: reduce` on web, every entry takes the reduced form named in its row. The defaults:

- Moves, scales, staggers and height changes become 150 ms cross-fades or instant changes.
- Arrival becomes a single 150 ms fade of the whole content.
- The number roll becomes a cross-fade; the highlighter appears without the swipe; bars take their value at once.
- Container transforms and screen transitions become cross-fades.
- Shape morphs on press stay (they are tiny and directly caused by the finger), on the standard spring, without overshoot.
- Colour, opacity and state layers are unchanged. The auto-logged highlight still shows and fades.
- Loading indicators stop rotating; the text says what is happening.

**Web:** reduced is the default in the shared CSS; movement opts in under `@media (prefers-reduced-motion: no-preference)`. Only `opacity`, colours, `border-radius`, `box-shadow` and `font-variation-settings` animate in the reduced form. No global rule shortens every duration (that would also kill the reduced cross-fades).

## Component index

Each design-system card and the catalogue entries it uses.

| Card                 | Entries                                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AccountRow`         | [State layers](#touch-reactions), [quiet cross-fade](#other-changes) of the balance                                                                      |
| `AddScreen`          | [Opening Add](#transitions-between-screens), [typing](#other-changes), [save key](#other-changes), [signature](#the-signature-moment-the-number-settles) |
| `AmountEntry`        | [Typing an amount](#other-changes) (overshoot exception), pencil → ink                                                                                   |
| `Avatars`            | [Pencil → ink](#other-changes) (due ring turns solid), [chip select](#touch-reactions) icon swap                                                         |
| `Badges`             | [Badge](#other-changes)                                                                                                                                  |
| `BottomSheets`       | [Bottom sheet](#containers), [drag](#touch-reactions)                                                                                                    |
| `Buttons`            | [Press shape morph](#touch-reactions), [state layers](#touch-reactions), [button progress](#loading)                                                     |
| `Cards`              | [State layers](#touch-reactions), [arrival](#screen-arrival)                                                                                             |
| `Chips`              | [Chip select](#touch-reactions), [press shape morph](#touch-reactions)                                                                                   |
| `CloseLineRow`       | [Month close steps](#other-changes), [arrival](#screen-arrival)                                                                                          |
| `ComingMonthRow`     | [Progress bars](#other-changes) grow on first display, [view switch](#transitions-between-screens)                                                       |
| `DatePickers`        | [Dialog](#containers), [bottom sheet](#containers), time wheel haptic                                                                                    |
| `DayHeader`          | [Quiet cross-fade](#other-changes) of the day total, [arrival](#screen-arrival)                                                                          |
| `Dialogs`            | [Dialog](#containers)                                                                                                                                    |
| `Dividers`           | [Arrival](#screen-arrival) (with their row), no motion of their own                                                                                      |
| `EmptyState`         | [Arrival](#screen-arrival), [state layers](#touch-reactions) on its action                                                                               |
| `EntryOptions`       | [Selected segment](#touch-reactions), [chip select](#touch-reactions), [bottom sheet](#containers)                                                       |
| `FAB`                | [FAB](#containers) collapse, [press shape morph](#touch-reactions), [opening Add](#transitions-between-screens)                                          |
| `GroupHeader`        | [Group expand / collapse](#other-changes), [two-state icon](#touch-reactions)                                                                            |
| `HeroAmount`         | [Signature](#the-signature-moment-the-number-settles), [arrival](#screen-arrival) highlighter, sync cross-fade                                           |
| `HomeBanner`         | [Home banner](#containers)                                                                                                                               |
| `HomeScreen`         | [Arrival](#screen-arrival), [signature](#the-signature-moment-the-number-settles), [top app bar](#transitions-between-screens)                           |
| `HomeWeb`            | [Arrival](#screen-arrival), [signature](#the-signature-moment-the-number-settles), [between destinations](#transitions-between-screens)                  |
| `IconButtons`        | [Press shape morph](#touch-reactions), [two-state icon](#touch-reactions), [tooltip](#containers)                                                        |
| `InstalmentProgress` | [Pencil → ink](#other-changes) per payment, [arrival](#screen-arrival)                                                                                   |
| `Keypad`             | [Keypad key](#touch-reactions), [save key](#other-changes)                                                                                               |
| `LeftoverChoice`     | [Radio button](#touch-reactions), [month close steps](#other-changes)                                                                                    |
| `LinePicker`         | [Chip select](#touch-reactions), [bottom sheet](#containers)                                                                                             |
| `LineProgress`       | [Progress bars](#other-changes), overspend stripes                                                                                                       |
| `LineRow`            | [Progress bars](#other-changes), [other amounts](#other-changes), [arrival](#screen-arrival)                                                             |
| `Lists`              | [State layers](#touch-reactions), [insert, delete, reorder](#other-changes), [auto-logged](#other-changes)                                               |
| `LoanRow`            | [Pencil → ink](#other-changes), [quiet cross-fade](#other-changes)                                                                                       |
| `Menus`              | [Menu](#containers)                                                                                                                                      |
| `Money`              | [Other amounts changing](#other-changes), [quiet cross-fade](#other-changes)                                                                             |
| `MonthSwitcher`      | [Month switching](#transitions-between-screens), month dot in [month close](#other-changes)                                                              |
| `MoveMoneySheet`     | [Bottom sheet](#containers), [other amounts](#other-changes)                                                                                             |
| `NavigationBar`      | [Selected indicator](#touch-reactions), [between destinations](#transitions-between-screens)                                                             |
| `NavigationRail`     | [Selected indicator](#touch-reactions), [FAB](#containers)                                                                                               |
| `PendingTransferRow` | [Pencil → ink](#other-changes)                                                                                                                           |
| `PotTile`            | [Progress bars](#other-changes), [arrival](#screen-arrival) fill                                                                                         |
| `Progress`           | [Loading](#loading)                                                                                                                                      |
| `PullToRefresh`      | [Contained indicator](#loading), [drag](#touch-reactions)                                                                                                |
| `ScheduleSummary`    | [Quiet cross-fade](#other-changes) when the schedule changes                                                                                             |
| `Search`             | [Search](#containers), [text field](#touch-reactions), [filter change](#other-changes)                                                                   |
| `SegmentedButtons`   | [Selected segment](#touch-reactions), [press shape morph](#touch-reactions), [view switch](#transitions-between-screens)                                 |
| `SelectionControls`  | [Switch, checkbox, radio button](#touch-reactions)                                                                                                       |
| `SetupProgress`      | [Setup progress](#other-changes)                                                                                                                         |
| `Snackbars`          | [Snackbar](#containers), [delete with undo](#other-changes)                                                                                              |
| `SubscriptionTotals` | [Other amounts changing](#other-changes)                                                                                                                 |
| `SummaryFigures`     | [Signature](#the-signature-moment-the-number-settles) step 4 cross-fade                                                                                  |
| `SyncStatus`         | [Sync status](#other-changes)                                                                                                                            |
| `TextFields`         | [Text field](#touch-reactions), [focus ring](#touch-reactions)                                                                                           |
| `Tooltips`           | [Tooltip](#containers)                                                                                                                                   |
| `TopAppBars`         | [Top app bar](#transitions-between-screens), [month switching](#transitions-between-screens)                                                             |
| `TransactionRow`     | [Swipe to delete](#other-changes), [auto-logged](#other-changes), [delete with undo](#other-changes)                                                     |
| `UpcomingRow`        | [Pencil → ink](#other-changes), [auto-logged](#other-changes)                                                                                            |
| `WebSidebar`         | [Selected indicator](#touch-reactions), [focus ring](#touch-reactions)                                                                                   |
| `YearGrid`           | [Quiet cross-fade](#other-changes), [view switch](#transitions-between-screens)                                                                          |
