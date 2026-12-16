# 10. Accessibility

[Motion rules and exceptions](06-motion-haptics.md) · [Interaction catalogue](motion/coverage.md)

Pocket targets **WCAG 2.2 level AA** on web and the equivalent on Android (Material accessibility guidance, Google Play's accessibility checks). It's a one-person app, but that person will use it tired, in the sun, one-handed at a till, and possibly with larger text one day.

## Color and contrast

| Requirement                      | Pocket                                                                                                                                                                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Body text ≥ 4.5:1                | On the tinted page: `onSurface` 15.5:1 (light) / 14.4:1 (dark); `onSurfaceVariant` (pencil, secondary text) 8.4:1 / 10.9:1. On a white field or object: 17.1:1 and 9.3:1 (light)                                                                          |
| Large text ≥ 3:1                 | All display and headline roles use `onSurface`, `primary` or `pocket.onBrand`                                                                                                                                                                             |
| Text on a brand surface          | `pocket.onBrand` 6.5:1 / 7.2:1; `pocket.brandPencil` (secondary text, pencil amounts) 5.0:1 / 5.5:1                                                                                                                                                       |
| The hero digits                  | `pocket.onHeroSwipe` on `pocket.heroSwipe`: 13.3:1 in light and dark                                                                                                                                                                                      |
| UI components and graphics ≥ 3:1 | Field border (`pocket.fieldBorder`) 4.5:1 against the field and 4.1:1 against the page (light), 5.2:1 and 5.9:1 (dark); the focused field's `primary` border 6.5:1 / 9.6:1 on the field; group accents 3.4:1 / 8.6:1 on the page; `outline` 4.1:1 / 5.9:1 |
| Interactive text                 | `primary` 5.9:1 / 10.9:1 on the page, 6.5:1 / 9.6:1 on a field                                                                                                                                                                                            |
| Highlighted text                 | `pocket.onHighlight` on `pocket.highlight`: 13.3:1 / 7.2:1; the active navigation icon (`pocket.onNavIndicator` on `pocket.navIndicator`) 7.2:1 / 7.2:1                                                                                                   |
| Disabled                         | Exempt, but still legible (38% opacity)                                                                                                                                                                                                                   |

**Group accents** pass 3:1 on the progress track and on the page in every scheme since the repass (light accents at T50), and the contrast test checks them.

`outlineVariant` (1.6:1) is only for decorative dividers and hatching, never for a boundary someone needs to see to use a control. One accepted exception: the 1.5dp `outlineVariant` border of unselected chips and segments (1.7:1 on `pocket.field`, 1.5:1 on the light page). The border isn't what identifies them: each has a visible text label (or, for icon-only chips, its icon) that says what it is and where to press, and selection is carried by the `primaryContainer` fill and the `check`, so WCAG 1.4.11 doesn't require the border to reach 3:1. Don't rely on that border anywhere a control has no label.

**Never color alone.** Every color meaning has a second signal:

| Meaning                                   | Color                                                             | Second signal                                                                                                                                                                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planned                                   | pencil grey                                                       | slanted numerals, dashed outline or hatch, the word _prévu_ in labels                                                                                                                                                            |
| Overspend                                 | ink hatch (`pocket.over`, `onSurface`)                            | hatch pattern, the segment taller than the bar, the taller plan mark, the `+20 €` tag, sentence _20 € de plus que prévu_ led by a hatch swatch; on a negative hero, the hatched swipe and _48 € de plus que le plan ce mois-ci._ |
| Interactive                               | `primary` (Encre)                                                 | button shape, underline for inline links, state layer on hover/press                                                                                                                                                             |
| Selected                                  | `primaryContainer` (chips, segments), `secondaryContainer` (rows) | check icon or filled icon                                                                                                                                                                                                        |
| Active navigation item                    | yellow pill                                                       | filled icon, the label shown in the dock's pill, `aria-current="page"` / selected state                                                                                                                                          |
| Brand surface vs button                   | _Encre_                                                           | shape: brand surfaces are large and never pills or on a base; buttons are pills on a base, with a label                                                                                                                          |
| Highlight (current month, today, matches) | yellow                                                            | bold weight for matches; _en cours_ for the current month and _aujourd’hui_ for today in spoken labels                                                                                                                           |
| Month state (month heading and strip)     | yellow swipe (current), pencil (future)                           | a filled `task_alt` after a closed month's name, the pencil's slant for a future one, and _en cours_, _clôturé_, _à venir_ in the spoken label and the month list                                                                |
| Group                                     | group color                                                       | icon and name                                                                                                                                                                                                                    |
| Error                                     | error red                                                         | icon and message text (in dark high contrast `error` is almost as pale as `primary`, so the icon and words are the only reliable signal)                                                                                         |

**High contrast:** the generated high-contrast schemes ([02-color.md](02-color.md#material-3-color-roles)) apply when Android's contrast setting is high or `prefers-contrast: more` on web. In high contrast, hatch patterns use `outline` instead of `outlineVariant`, the highlighter keeps its standard values with ink on it, light group accents take their on-container value so progress fills stay above 3:1 on the darker track, brand surfaces fall back to the high-contrast `primary` (with `onPrimary` for all their text, pencil included), the hero swipe uses the high-contrast fixed roles, and the focus halo is removed: the 2dp border carries focus on its own ([02-color.md](02-color.md#the-pocket-layer)).

### The contrast test

`packages/tokens/src/contrast.test.ts` computes WCAG relative luminance contrast from the generated theme, in all four schemes (light, dark and both high-contrast schemes), and fails the build when a pair drops below its minimum. Any token change that breaks a pair is caught before a component is touched.

| Kind                 | Minimum | Pairs (foreground / background)                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text                 | 4.5:1   | `onSurface`, `onSurfaceVariant`, `primary` on `surface` (the tinted page); `onSurface`, `onSurfaceVariant`, `primary`, `error` on `pocket.field`; `pocket.onBrand` and `pocket.brandPencil` on `pocket.brand`; `pocket.onHeroSwipe` on `pocket.heroSwipe`; `onPrimary` on `primary`; `onPrimaryContainer` on `primaryContainer`; `pocket.onNavIndicator` on `pocket.navIndicator`; `onSurface` on `pocket.object` |
| Boundaries and focus | 3:1     | `pocket.fieldBorder` against `pocket.field` and against `surface`; `primary` (the focused field's border, focus rings) against `surface` and against `pocket.field`                                                                                                                                                                                                                                               |
| Group colors         | 4.5:1   | every group's `onFill` on `fill` and `onContainer` on `container`; and at 3:1, every group's `accent` on `surface` and on `surfaceContainerHigh` (the progress track)                                                                                                                                                                                                                                             |

The halo is not tested: it is decorative, and the border inside it carries the 3:1. The test also checks `pocket.onHighlight` on `pocket.highlight` (4.5:1), which high contrast relies on.

**Forced colors (Windows high contrast) on web:** use system colors; hatches become `CanvasText` lines; the highlighter becomes `Mark`/`MarkText`.

## Touch and pointer

- Touch targets ≥ 48 × 48dp on Android and touch web; ≥ 24 × 24px with spacing on mouse-first web controls (WCAG 2.5.8), Pocket uses 40px.
- Keypad keys ≥ 64dp tall (`size.keypadKeyMinHeight`; 72dp `size.keypadKeyHeight` when the screen has room).
- No action requires a gesture only: swipe-to-delete on a transaction row always has the same action in the transaction's `more_vert` menu and as a TalkBack custom action (_Supprimer_), and the swipe on a pending transfer row has its _Ignorer_ button and custom action. Long-press only shows a tooltip (the dock's icon-only tabs, icon buttons). The month heading's horizontal swipe always has the capsule's chevrons and the month list beside it. Drag to reorder (groups, lines) always has _Monter_ / _Descendre_ menu actions.
- No action depends on long-press only; long-press is a shortcut.
- Nothing is triggered on pointer down; actions fire on release and can be cancelled by moving away. The rebrand's press-down doesn't change this: the object moves down while held, the action fires on release with no delay (never after the animation), and sliding off cancels and lifts it back ([06-motion-haptics.md](06-motion-haptics.md#touch-reactions)). A disabled button has no base and doesn't move.

## Screen readers (TalkBack, web screen readers)

### Language

- Android: the app's locale is French; content descriptions are in French.
- Web: `<html lang="fr">`.

### Money

Screen readers must hear amounts the way a person would say them. Every amount component exposes a spoken label:

| Display                               | Spoken (content description / `aria-label`)                                                                      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `1 234,56 €`                          | _1234 euros 56_                                                                                                  |
| `35 €` (planned)                      | _35 euros prévus_                                                                                                |
| `−48 €`                               | _moins 48 euros_                                                                                                 |
| `+2 400,00 €`                         | _plus 2400 euros_                                                                                                |
| Line row _Carburant 50,00 € sur 80 €_ | _Carburant, 50 euros dépensés sur 80 prévus, reste 30 euros_                                                     |
| Over line                             | _Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu_                                           |
| Weekly line (Courses)                 | _Courses, cette semaine 22 euros dépensés sur 35 prévus, reste 13 euros. Ce mois-ci 64 euros 30 sur 155 prévus._ |
| Transfer slip on Home                 | _À faire : reprendre 180 euros de la poche Voyage_, then its button _C’est fait_                                 |

The visual slant of planned figures is invisible to a screen reader, so the word _prévus_ is always spoken for planned amounts.

### The home number

- It is the first stop after the month and the front slip, under a level-2 heading _Reste à dépenser_: _Reste à dépenser, 507 euros 85. Voir le calcul._ Short: _Il manque 52 euros 15._ The pace is the next stop: _19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme._ ([Figure button](components/pocket-objects.md#figure-button))
- When it changes while the screen is open (an auto-logged bill, a sync), it's announced once through a **polite** live region. Not on every digit of the roll animation, and not when it didn't change.

### Amounts that are only drawn

Home's bars, paths and pockets draw amounts instead of writing them ([composition rule 6](12-composition.md#6-draw-the-amount-when-a-comparison-is-the-point)). Each one is a button whose name says the amount in full, and whose state has a word on screen when it matters (_dépassé_). The drawing is hidden from assistive technology.

### Structure

- Each screen has one level-1 heading; sections (_Dépenses au fil du mois_, _À venir_) are level-2 headings so TalkBack users can jump between them.
- Rows are single focusable items with one combined description, not a stop for each text fragment. Actions inside a row (e.g. _Valider_ on a due bill) are exposed as TalkBack custom actions and as separate tab stops on web.
- Reading order follows visual order. The bottom chrome (Android, web compact) comes after the main content in focus order: the back-to-now accessory when shown, then the dock's tabs, then the Add button; it is reachable directly (TalkBack's tab list, a landmark on web). The dock is a tab list: _Activité, onglet, 2 sur 4_ ([Navigation dock](components/system-components.md#navigation-dock)). The web sidebar's and rail's Add button is first in the navigation landmark, before the destinations, as drawn; the skip link _Aller au contenu_ jumps past it.
- Decorative icons (next to a labelled text) are hidden from screen readers. Icon-only buttons have labels (_Mois précédent_, _Réglages_, _Supprimer_).
- Progress bars expose value and range in euros (_50 sur 80_) and their row's description; the bar itself isn't a separate stop.
- Charts: see [08-data-viz.md](08-data-viz.md#accessibility).

### Announcements

| Event                    | Announcement                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Snackbar                 | Read automatically (polite). With TalkBack on, snackbars with an action stay until dismissed instead of timing out.                               |
| Validation error on save | Focus moves to the first invalid field; its error is read.                                                                                        |
| Expense saved on Home    | _Dépense enregistrée, reste à dépenser 465 euros 35_ (after a 42,50 € expense with no line; one that was planned says only _Dépense enregistrée_) |
| Offline save             | _Enregistrée sur le téléphone. Envoi dès que possible._                                                                                           |
| Month closed             | _Novembre clôturé. Virement à faire : 126,40 €._ (the close snackbar)                                                                             |

## Keyboard (Android)

With a keyboard, a D-pad or a switch attached, a focused Pocket control draws the same ring as on the web: 2dp `primary`, 2dp outside the control, following its corners (`pocket.onBrand` on a brand surface). It is drawn inside the edge in a segmented button, a row, a switch, a checkbox, a radio, an icon button, a dock tab and the back-to-now accessory, and on a chosen fill it takes that fill’s content color. A trigger field (date, time, select) takes its own focused border and halo instead. A finger never focuses a control, so a touch leaves no ring, and Android's own grey rectangle never shows on one. Native containers keep Material's focus.

## Keyboard (web)

Pocket has no custom keyboard shortcuts (spec: _Never_), but everything must work with a keyboard using standard keys.

- Logical tab order: sidebar, then page header, then content, then side pane.
- **Visible focus ring** on every focusable element: 2px `primary` outline, 2px offset outside the element, following its corners. Never removed; `:focus-visible` only (not on mouse click).
  - Fields (text, amount, select, date, search, notes) are the exception: their focus indicator is their own 2dp `primary` border plus the 4dp `pocket.focusHalo` outside it, shown on any focus (keyboard or pointer), with no extra ring. The border alone passes 3:1 against the field and the page; the halo makes it obvious. In high contrast the halo is removed. A field focused while in error keeps its 2dp `error` border and its halo turns `errorContainer`.
  - On `inverseSurface` (snackbars, plain tooltips) the ring is `inversePrimary`: `primary` disappears there in light high contrast.
  - Elements that touch their container's edges (full-bleed list rows, web sidebar items, segments inside their row) take an **inset** ring (−2px offset) so it isn't clipped. Inset rings use `primary`, except on a selected fill, where they take that fill's content color: `onPrimaryContainer` on `primaryContainer` (a selected segment), `onSecondaryContainer` on `secondaryContainer` (a selected line or list row). `primary` on those fills drops to 1.5:1 in high contrast.
  - Outside rings stay `primary` even around a selected element (a selected chip): they sit on the page, not on the selected fill. Only an inset ring on a selected fill takes the fill's content color.
- A _Aller au contenu_ skip link as the first tab stop: visually hidden until focused, then shown at the top start as a tonal button (`primaryContainer` pill, [components/pocket-controls.md](components/pocket-controls.md#buttons)), `space.2` from the edges, with the focus ring.
- Lists of rows: each row is one tab stop; `Enter` opens it; actions inside are reachable with `Tab`. One exception: the list of a list-detail screen (Plan, Activity) is a listbox with roving focus, one tab stop for the whole list, `↑`/`↓` between rows and `Enter` to open the row in the detail ([List-detail on web](patterns.md#keyboard)).
- Year grid: a real `<table>` with `<th scope>`; arrow keys move between cells once the grid has focus (roving tabindex); `Enter` opens the cell's detail.
- Dialogs: native `<dialog>` (focus trapped, `Escape` closes, focus returns to the trigger).
- Menus and selects: arrow keys, `Enter`, `Escape`, type-ahead.
- The Add dialog: focus starts in the amount field; `Enter` saves when the form is valid.
- Amount fields accept both `,` and `.` as the decimal separator.

## Text size and zoom

- Android: supports system font scale up to 200% (Android 14 nonlinear scaling). Rows reflow: amount drops under the label at 130%+; nothing truncates an amount; buttons grow in height. The bars keep one layout ([bars spec](../superpowers/specs/2026-12-09-bars-design.md)): Accueil's header splits into two rows above 1.15, the month strip wraps the capsule under the name, the dock's selected label is capped at 1.15 (a deliberate cap: every tab's name is also its spoken label and its long-press tooltip), and so is the back-to-now accessory's label (its spoken label is the same words). Floating chrome may cover the bottom of the content at rest; scrolling clears it.
- Web: works at 200% browser zoom and at 320 CSS px width (reflow, WCAG 1.4.10) without horizontal scrolling, except the year grid which scrolls horizontally inside its own container with sticky first column.
- Text spacing overrides (WCAG 1.4.12) must not clip text: no fixed heights on text containers.

## Motion

- Respect Android _Remove animations_ and `prefers-reduced-motion`; see [06-motion-haptics.md](06-motion-haptics.md#reduced-motion).
- Nothing flashes. Nothing auto-plays except loading indicators.

## Time limits

- Undo snackbars last 8 seconds, and stay until dismissed when TalkBack is on. In v1 the snackbar is the only place to undo a delete, so its timing matters (see [patterns.md#editing-deleting-and-undo](patterns.md#editing-deleting-and-undo)).

## Forms

- Every field has a visible label above it (never floating inside it) and, when needed, supporting text below. Placeholders never replace labels.
- Errors: the field's border turns 2dp `error`, an `error` icon sits at the end of the field, and the message sits below it in `error` with the icon, read by the screen reader (`aria-invalid`, `aria-describedby`, a live region; Android `accessibilityLiveRegion`). The label stays `onSurface`. Errors describe the fix (_Indique un montant_).
- Pocket's own controls on Android ([components/pocket-controls.md](components/pocket-controls.md)) expose the same roles, states and labels as the native ones they replaced: a field's accessible label is its visible label, buttons are buttons, a switch is a switch (`accessibilityRole="switch"`, checked state), segments are radios in a radio group, chips report selection.
- Required fields are few; optional ones say _(facultatif)_ in the label rather than marking required ones with `*`.

## Testing checklist

This checklist is part of every screen lane's definition of done, in every phase, not a pass saved for the end. The web E2E runs `@axe-core/playwright` on every page it visits and fails on any violation. Before a screen is considered done:

1. TalkBack: every element reachable, every amount spoken with its meaning, headings navigable, custom actions present; Pocket controls announced like the native ones (role, state, label).
2. Android Accessibility Scanner: no contrast or target-size warnings.
3. Font size 200% on Android: no clipped or overlapping text, no truncated amount, no dock tab under 48dp.
4. Dark mode and high contrast both checked.
5. Web: axe with zero violations (the E2E's `@axe-core/playwright` check); keyboard-only pass through the whole flow; 200% zoom; 320px width.
6. Reduced motion on: nothing slides or rolls.
7. Greyscale screenshot: planned vs real and overspend still distinguishable, on the page, in a field and on the brand card.
8. Press and slide off every button with a base: nothing fires, the button rises back.
