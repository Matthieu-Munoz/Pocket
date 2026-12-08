# 10. Accessibility

Pocket targets **WCAG 2.2 level AA** on web and the equivalent on Android (Material accessibility guidance, Google Play's accessibility checks). It's a one-person app, but that person will use it tired, in the sun, one-handed at a till, and possibly with larger text one day.

## Color and contrast

| Requirement                      | Pocket                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Body text ≥ 4.5:1                | `onSurface` 16.3:1 (light) / 14.3:1 (dark); `onSurfaceVariant` (pencil, secondary text) 8.9:1 / 10.8:1 |
| Large text ≥ 3:1                 | All display and headline roles use `onSurface` or `primary`                                            |
| UI components and graphics ≥ 3:1 | Group accents 3.6:1 (light) / 8.6:1 (dark); `outline` 4.3:1 / 5.9:1                                    |
| Interactive text                 | `primary` 6.2:1 / 10.9:1                                                                               |
| Highlighted text                 | `pocket.onHighlight` on `pocket.highlight`: 13.2:1 / 7.3:1                                             |
| Disabled                         | Exempt, but still legible (38% opacity)                                                                |

`outlineVariant` (1.6:1) is only for decorative dividers and hatching, never for a boundary someone needs to see to use a control.

**Never color alone.** Every color meaning has a second signal:

| Meaning                                   | Color                | Second signal                                                                                                                            |
| ----------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Planned                                   | pencil grey          | slanted numerals, dashed outline or hatch, the word _prévu_ in labels                                                                    |
| Overspend                                 | neutral grey stripes | stripes pattern, plan tick mark, sentence _20 € de plus que prévu_                                                                       |
| Interactive                               | `primary` (Encre)    | button shape, underline for inline links, state layer on hover/press                                                                     |
| Selected                                  | secondaryContainer   | check icon or filled icon                                                                                                                |
| Highlight (current month, today, matches) | yellow               | bold weight for matches; _en cours_ for the current month and _aujourd’hui_ for today in spoken labels                                   |
| Group                                     | group color          | icon and name                                                                                                                            |
| Error                                     | error red            | icon and message text (in dark high contrast `error` is almost as pale as `primary`, so the icon and words are the only reliable signal) |

**High contrast:** the generated high-contrast schemes ([02-color.md](02-color.md#material-3-color-roles)) apply when Android's contrast setting is high or `prefers-contrast: more` on web. In high contrast, hatch patterns use `outline` instead of `outlineVariant`, the highlighter keeps its standard values with ink on it, and light group accents take their on-container value so progress fills stay above 3:1 on the darker track ([02-color.md](02-color.md#the-pocket-layer)).

**Forced colors (Windows high contrast) on web:** use system colors; hatches become `CanvasText` lines; the highlighter becomes `Mark`/`MarkText`.

## Touch and pointer

- Touch targets ≥ 48 × 48dp on Android and touch web; ≥ 24 × 24px with spacing on mouse-first web controls (WCAG 2.5.8), Pocket uses 40px.
- Keypad keys ≥ 64dp tall (`size.keypadKeyMinHeight`; 72dp `size.keypadKeyHeight` when the screen has room).
- No action requires a gesture only: swipe-to-delete on a transaction row always has the same action in the row's detail and its long-press menu. Drag to reorder (groups, lines) always has _Monter_ / _Descendre_ menu actions.
- No action depends on long-press only; long-press is a shortcut.
- Nothing is triggered on pointer down; actions fire on release and can be cancelled by moving away.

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

The visual slant of planned figures is invisible to a screen reader, so the word _prévus_ is always spoken for planned amounts.

### The home number

- The hero is the screen's first heading (`heading` role on Android, `<h1>` on web) with the label _Reste à dépenser : 785 euros 65, jusqu’au 4 janvier._ The summary figures are the next stop: _30 euros 21 par jour, 120 euros 86 cette semaine._ ([Hero amount](components/pocket-components.md#hero-amount)).
- When it changes while the screen is open (an auto-logged bill, a sync), it's announced once through a **polite** live region. Not on every digit of the roll animation.

### Structure

- Each screen has one level-1 heading; sections (_Dépenses courantes_, _À venir ce mois-ci_) are level-2 headings so TalkBack users can jump between them.
- Rows are single focusable items with one combined description, not a stop for each text fragment. Actions inside a row (e.g. _Valider_ on a due bill) are exposed as TalkBack custom actions and as separate tab stops on web.
- Reading order follows visual order. The FAB comes after the main content in focus order but is reachable directly (it's a landmark-level control).
- Decorative icons (next to a labelled text) are hidden from screen readers. Icon-only buttons have labels (_Mois précédent_, _Réglages_, _Supprimer_).
- Progress bars expose value and range in euros (_50 sur 80_) and their row's description; the bar itself isn't a separate stop.
- Charts: see [08-data-viz.md](08-data-viz.md#accessibility).

### Announcements

| Event                    | Announcement                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Snackbar                 | Read automatically (polite). With TalkBack on, snackbars with an action stay until dismissed instead of timing out. |
| Validation error on save | Focus moves to the first invalid field; its error is read.                                                          |
| Expense saved on Home    | _Dépense enregistrée, reste à dépenser 743 euros 15_ (after a 42,50 € expense)                                      |
| Offline save             | _Enregistrée sur le téléphone. Envoi dès que possible._                                                             |
| Month closed             | _Novembre clôturé. Virement à faire : 126,40 €._ (the close snackbar)                                               |

## Keyboard (web)

Pocket has no custom keyboard shortcuts (spec: _Never_), but everything must work with a keyboard using standard keys.

- Logical tab order: sidebar, then page header, then content, then side pane.
- **Visible focus ring** on every focusable element: 2px `primary` outline, 2px offset outside the element, following its corners. Never removed; `:focus-visible` only (not on mouse click).
  - On `inverseSurface` (snackbars, plain tooltips) the ring is `inversePrimary`: `primary` disappears there in light high contrast.
  - Elements that touch their container's edges (full-bleed list rows, web sidebar items) take an **inset** ring (−2px offset) so it isn't clipped. Inset rings use `primary`, except on a selected row (`secondaryContainer` or `primaryContainer` fill), where they use `onSecondaryContainer`: `primary` on those fills drops to 1.5:1 in high contrast.
  - Outside rings stay `primary` even around a selected element (a selected chip, a selected segment): they sit on the page, not on the selected fill. Only an inset ring on a selected container uses `onSecondaryContainer`.
- A _Aller au contenu_ skip link as the first tab stop: visually hidden until focused, then shown at the top start as a filled tonal button (`secondaryContainer`), `space.2` from the edges, with the focus ring.
- Lists of rows: each row is one tab stop; `Enter` opens it; actions inside are reachable with `Tab`.
- Year grid: a real `<table>` with `<th scope>`; arrow keys move between cells once the grid has focus (roving tabindex); `Enter` opens the cell's detail.
- Dialogs: native `<dialog>` (focus trapped, `Escape` closes, focus returns to the trigger).
- Menus and selects: arrow keys, `Enter`, `Escape`, type-ahead.
- The Add dialog: focus starts in the amount field; `Enter` saves when the form is valid.
- Amount fields accept both `,` and `.` as the decimal separator.

## Text size and zoom

- Android: supports system font scale up to 200% (Android 14 nonlinear scaling). Rows reflow: amount drops under the label at 130%+; nothing truncates an amount; buttons grow in height.
- Web: works at 200% browser zoom and at 320 CSS px width (reflow, WCAG 1.4.10) without horizontal scrolling, except the year grid which scrolls horizontally inside its own container with sticky first column.
- Text spacing overrides (WCAG 1.4.12) must not clip text: no fixed heights on text containers.

## Motion

- Respect Android _Remove animations_ and `prefers-reduced-motion`; see [06-motion-haptics.md](06-motion-haptics.md#reduced-motion).
- Nothing flashes. Nothing auto-plays except loading indicators.

## Time limits

- Undo snackbars last 8 seconds, and stay until dismissed when TalkBack is on. In v1 the snackbar is the only place to undo a delete, so its timing matters (see [patterns.md#editing-deleting-and-undo](patterns.md#editing-deleting-and-undo)).
- Session expiry never loses typed data: the form is kept and re-submitted after login.

## Forms

- Every field has a visible label (floating label is fine) and, when needed, helper text. Placeholders never replace labels.
- Errors: text below the field in `error`, the field's indicator in `error`, an error icon, and the message read by the screen reader. Errors describe the fix (_Indique un montant_).
- Required fields are few; optional ones say _(facultatif)_ in the label rather than marking required ones with `*`.
- Autocomplete: login fields use `username` / `current-password` so password managers work.

## Testing checklist

Before a screen is considered done:

1. TalkBack: every element reachable, every amount spoken with its meaning, headings navigable, custom actions present.
2. Android Accessibility Scanner: no contrast or target-size warnings.
3. Font size 200% on Android: no clipped or overlapping text, no truncated amount.
4. Dark mode and high contrast both checked.
5. Web: axe (or equivalent) with zero violations; keyboard-only pass through the whole flow; 200% zoom; 320px width.
6. Reduced motion on: nothing slides or rolls.
7. Greyscale screenshot: planned vs real and overspend still distinguishable.
