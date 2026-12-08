# 6. Motion and haptics

Motion in Pocket answers what you did. It shows where something came from, where it went and what changed. Nothing moves on its own, except one signature moment and loading indicators.

## Motion system

Pocket uses **Material 3 Expressive's motion scheme**: physics-based springs instead of fixed durations and easing curves. Two kinds of spring:

- **Spatial** springs move things (position, size, shape, rotation). They can overshoot a little, which is what makes Expressive feel alive.
- **Effects** springs change color and opacity. They never overshoot.

Each has three speeds. Values below are the `MotionScheme.expressive()` tokens from Compose Material 3 (check them against the Compose source when implementing; Expo UI components use them natively).

| Token                    | Damping ratio | Stiffness | Use                                                                    |
| ------------------------ | ------------- | --------- | ---------------------------------------------------------------------- |
| `spring.spatial.fast`    | 0.6           | 800       | Small things: switch thumb, checkbox, keypad key press, chip select    |
| `spring.spatial.default` | 0.8           | 380       | Medium things: FAB expanding, a row expanding, the hero digits rolling |
| `spring.spatial.slow`    | 0.8           | 200       | Large things: sheet open, screen-level container transform             |
| `spring.effects.fast`    | 1.0           | 3800      | State layers, icon fill change                                         |
| `spring.effects.default` | 1.0           | 1600      | Fades of medium elements, color changes                                |
| `spring.effects.slow`    | 1.0           | 800       | Screen fades, the highlighter fade-out                                 |

**Standard scheme** (`MotionScheme.standard()`: spatial damping 0.9) is used instead of Expressive in two places where overshoot would mislead: **numbers** that settle on a final value in tables and charts, and **progress bars** (a bar must never visibly pass its true value).

### Web equivalents

CSS has no springs; use `linear()` approximations generated from the spring tokens, with durations:

| Token                   | Duration | Easing                                                                  |
| ----------------------- | -------- | ----------------------------------------------------------------------- |
| spatial.fast            | 250ms    | `linear()` spring approximation, or `cubic-bezier(0.34, 1.36, 0.64, 1)` |
| spatial.default         | 400ms    | `linear()` spring approximation, or `cubic-bezier(0.34, 1.2, 0.64, 1)`  |
| spatial.slow            | 550ms    | `cubic-bezier(0.2, 0, 0, 1)` (M3 emphasized)                            |
| effects.fast            | 100ms    | `cubic-bezier(0.2, 0, 0, 1)`                                            |
| effects.default         | 200ms    | `cubic-bezier(0.2, 0, 0, 1)`                                            |
| effects.slow            | 400ms    | `cubic-bezier(0.2, 0, 0, 1)`                                            |
| exit (anything leaving) | 150ms    | M3 emphasized accelerate `cubic-bezier(0.3, 0, 0.8, 0.15)`              |

## Transitions between screens

| Move                                       | Android                                                                                                                    | Web                                                                      |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Between navigation bar destinations        | Fade through (effects.default), no slide                                                                                   | Instant content swap with a 100ms fade                                   |
| Into a detail (line, transaction, account) | Native stack push (Android's default slide + fade), predictive back supported                                              | List-detail: detail pane cross-fades. Compact: forward slide 24px + fade |
| Opening Add from the FAB                   | **Container transform**: the FAB grows into the Add screen (spatial.slow). Closing on save reverses into the FAB position. | Dialog scales from 0.96 + fade (spatial.default)                         |
| Sheets                                     | Native modal bottom sheet (slides up, spatial.slow, follows the finger)                                                    | Same on compact; centered dialog on medium and up                        |
| Month switching (previous / next)          | Shared axis X: content slides 30dp and fades in the direction of time                                                      | Same                                                                     |
| Plan's _Lignes_ ↔ _À venir_ segments       | Shared axis X                                                                                                              | Same                                                                     |

Predictive back (Android 14+): screens shrink and follow the back gesture before committing. Every screen must support it; nothing intercepts back except a form with unsaved changes (which asks once, see [patterns.md](patterns.md#leaving-unsaved-changes)). `app.json` currently has `predictiveBackGestureEnabled: false`; it should be turned on when navigation is built.

## The signature moment: the number settles

The one choreographed animation in Pocket. It plays when you come back to Home after logging an expense (or after anything else changes _Reste à dépenser_ while Home is visible).

1. The Add screen collapses back into the FAB (container transform, spatial.slow).
2. _Reste à dépenser_ **rolls** from the old value to the new one: each digit column scrolls vertically like an odometer, rightmost digits first, staggered 30ms, using spatial.default (a small overshoot, then rest). Cents roll with the euros.
3. The highlighter swipe re-draws behind the number, left to right, 280ms, effects.default, starting when the digits are 70% through.
4. _Par jour_ and _cette semaine_ cross-fade to their new values (effects.default). They don't roll: one moving number is enough.
5. The touched line's progress bar grows to its new length (standard spatial.default, no overshoot).

Total under 700ms. It confirms, without a toast, that the expense counted and how much is left now. If the value went to zero or below, step 3 is replaced by the highlighter fading out (effects.slow).

## Smaller moments

| Moment                             | Motion                                                                                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keypad key press                   | Key morphs from circle to rounded square (spatial.fast) and back on release; state layer 10% of the key's content color.                                                                                                              |
| Typing an amount                   | New digit enters from below 8dp with fade (spatial.fast). Backspace: the digit leaves upward.                                                                                                                                         |
| Line chip selected on Add          | Chip fills (effects.fast); its avatar's icon cross-fades to `check`.                                                                                                                                                                  |
| Saving with the keypad's save key  | Key morphs to a check (icon cross-fade), then the container transform back.                                                                                                                                                           |
| Delete with undo                   | Row collapses its height (spatial.default) while fading (effects.fast); snackbar slides up. Undo reverses it.                                                                                                                         |
| Swipe to delete (Android Activity) | Row follows the finger; past the threshold the trailing icon scales 1 → 1.2 (spatial.fast) with a haptic.                                                                                                                             |
| Auto-logged bill appears           | The row shows with a `pocket.highlight` background that holds 2s, then fades (effects.slow). Only the first time the row is seen.                                                                                                     |
| Due bill confirmed                 | The avatar's dashed ring turns solid, then fades (effects.default); pencil amount becomes ink: slant animates from −10 to 0 (web, variable font) or cross-fades (Android); then the row collapses out of _À venir_ (spatial.default). |
| Progress bar change                | Grows/shrinks, standard spring, no overshoot. The overspend stripes slide in from the plan mark.                                                                                                                                      |
| Pull to refresh (Android lists)    | M3 Expressive pull-to-refresh indicator (native, 40dp, `size.pullToRefreshIndicator`).                                                                                                                                                |
| Month close steps                  | Each step slides in from the right (shared axis X). The final "closed" state: the month name's dot turns from pencil outline to filled ink (spatial.default). No confetti.                                                            |
| Expanding a group in Plan          | Height animates (spatial.default), chevron rotates 180° (spatial.fast).                                                                                                                                                               |

## Loading

- Under 300ms: show nothing.
- 300ms to 2s: skeleton rows (static `surfaceContainerHigh` blocks, text lines with `corner.small`, no shimmer) for lists; `LoadingIndicator` (48dp, `size.loadingIndicator`) for whole-screen waits.
- Over 2s or uncertain: `LoadingIndicator` plus a line of text saying what is happening (_Synchronisation…_).
- Never animate a skeleton. Shimmer is motion without meaning.

## Reduced motion

When Android's _Remove animations_ is on, or `prefers-reduced-motion: reduce` on web:

- Springs become instant changes or 150ms cross-fades.
- The number roll becomes a cross-fade; the highlighter appears without the swipe.
- Container transforms become fades.
- Shape morphs on press are kept (they are tiny and directly caused by the finger) but without overshoot.
- The auto-logged highlight still shows and fades, without movement.

## Haptics (Android)

Use the platform's semantic haptic constants (through `expo-haptics`' Android haptics API, or Compose's `LocalHapticFeedback`). Never custom vibration patterns. Haptics follow the system's touch-feedback setting.

| Event                                                | Constant                       |
| ---------------------------------------------------- | ------------------------------ |
| Keypad digit, comma                                  | `KEYBOARD_TAP`                 |
| Keypad backspace                                     | `KEYBOARD_TAP`                 |
| Long-press backspace (clear amount)                  | `LONG_PRESS`                   |
| Save an expense / confirm a due bill / close a month | `CONFIRM`                      |
| Action refused (save with no amount, invalid field)  | `REJECT`                       |
| Switch on / off                                      | `TOGGLE_ON` / `TOGGLE_OFF`     |
| Segmented button, chip selection, month switch       | `SEGMENT_TICK`                 |
| Time picker wheel steps (reminder time)              | `SEGMENT_FREQUENT_TICK`        |
| Swipe past the delete threshold                      | `GESTURE_THRESHOLD_ACTIVATE`   |
| Swipe released back under the threshold              | `GESTURE_THRESHOLD_DEACTIVATE` |

No haptic on navigation, scrolling, or opening a screen. Web has no haptics.
