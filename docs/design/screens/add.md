# Add (Nouvelle dépense)

**Answers:** what did I just spend, and on what?

The most used screen after Home, and the one with the hardest budget: **under five seconds** from opening to saved (spec principle 1). Open, type the amount, tap a line (or not), tap save. Everything else is optional and pre-filled.

The same screen also logs income, refunds and transfers, and edits an existing operation.

Routes: Android `/add` (modal stack route, full screen), web `/add` rendered as a dialog over the current page (full page on compact). Query parameters pre-fill it: `?type=income`, `?type=transfer&from=<accountId>`, `?line=<lineId>`, `?pot=<potId>`, `?edit=<transactionId>`.

The full flow, including the order of decisions, is in [Adding an expense](../patterns.md#adding-an-expense).

## Entry points

| From                                               | Opens as                                         | After saving                                                                                         |
| -------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Add button beside the dock, on Home                | Expense, container transform from the Add button | Back to Home, the number settles (no snackbar)                                                       |
| Add button beside the dock, on Activity            | Expense, container transform from the Add button | Back to Activity, new row appears at the top of today, snackbar _Dépense enregistrée_ with _Annuler_ |
| Add button beside the dock, on Plan or Comptes     | Expense, container transform from the Add button | Back to the tab, snackbar _Dépense enregistrée_ with _Annuler_                                       |
| Web sidebar _+ Ajouter_, rail Add button           | Expense, dialog                                  | Dialog closes, snackbar _Dépense enregistrée_ (on Home web the number settles instead)               |
| Quick-add shortcut (launcher long-press _Dépense_) | Expense, straight to the keypad                  | Home, the number settles                                                                             |
| Evening reminder _Une dépense aujourd’hui ?_       | Expense                                          | Home                                                                                                 |
| Account detail _Virement_                          | Transfer, _De_ pre-filled                        | Back to the account, snackbar _Virement enregistré_                                                  |
| Pot detail _Payer avec cette poche_                | Expense, _Payé avec la poche Voyage_ on          | Back to the pot                                                                                      |
| Line row in Activity (filtered by line) _Ajouter_  | Expense, line pre-selected                       | Back to the filtered list                                                                            |
| Transaction detail _Modifier_                      | Edit mode (see [Editing](#edit-mode))            | Back to the detail, no snackbar: the changed detail is the confirmation (edits have no undo)         |

## Android layout

360dp phone on Thursday 10 December, expense mode, amount typed, _Courses_ selected (so the account switched to the meal-voucher card). Électricité is due today and not yet validated, so its chip comes first with its planned amount in pencil.

```
┌──────────────────────────────────────────┐
│  ✕      ┌─────────┬────────┬──────────┐  │ close + segmented buttons
│         │✓Dépense │ Revenu │ Virement │  │
│         └─────────┴────────┴──────────┘  │
│                                          │
│                                          │
│                42,50 €                   │ amount.entry, centered
│                                          │
│                                          │
│  ┌───────────────────┐ ┌───────────┐     │ likely lines (Pocket chips), wrapping,
│  │(⌁)Électricité 68 €│ │(✓)Courses │     │ max 2 rows, no scrolling; due line
│  └───────────────────┘ └───────────┘     │ first, planned amount in pencil
│  ┌───────────┐ ┌──────────┐              │ 360dp: three line chips fit,
│  │(◎)Sorties │ │ Autre… ▾ │              │ then Autre… (opens the line picker)
│  └───────────┘ └──────────┘              │
│                                          │
│  [⊟ Titres-resto]  [◷ Aujourd’hui]  [≡] [│ entry options: one chip row scrolling
│                                          │ sideways; Compte and Date
│                                          │ labelled, Description and Étiquettes icon-only
├──────────────────────────────────────────┤
│ ╭──────────────────────────────────────╮ │ keypad panel, surfaceContainerLow,
│ │   [ 1 ]      [ 2 ]      [ 3 ]   [ ⌫ ]│ │ top corners 28dp; white keys,
│ │   ▔▔▔▔▔      ▔▔▔▔▔      ▔▔▔▔▔   ▔▔▔▔▔│ │ corner.large, each on its base
│ │   [ 4 ]      [ 5 ]      [ 6 ]  ┌────┐│ │
│ │                                │    ││ │
│ │   [ 7 ]      [ 8 ]      [ 9 ]  │ ✓  ││ │ save key, `primary` on its
│ │                                │    ││ │ Encre base, spans 3 rows
│ │   [ , ]      [ 0 ]      [00 ]  └────┘│ │
│ ╰──────────────────────────────────────╯ │
└──────────────────────────────────────────┘
```

- The keypad sits at the bottom, in thumb reach; the amount sits in the middle of the screen; chips and options sit between them so one thumb covers the whole flow. The exact key grid is owned by [Keypad](../components/pocket-components.md#keypad); the wireframe shows intent (digits on the left, backspace top right, a tall save key bottom right). If the component spec differs, the component wins.
- No visible title. The segmented button says what kind of operation this is.
- No system keyboard on open. The system keyboard appears only when the description, a tag field or the name field is focused, and the keypad panel slides away while it's up.
- When no line is selected the caption under the chips reads _Hors plan si aucune ligne n’est choisie_ in `bodySmall`, pencil color. Selecting a chip hides it.
- When a line with its own default account is selected, the account chip changes (_Compte courant_ → _Titres-resto_) with an effects.default cross-fade. Tapping the same chip again deselects it and restores the global default account.

### Name and emoji (an expense with no line)

In _Dépense_ mode (a refund included) with no line chosen, one row sits under the chips' caption: the emoji button and the field _Nom_.

```
│  ┌───────────────────┐ ┌───────────┐     │ same chips, none selected
│  │(⌁)Électricité 68 €│ │(⊕)Courses │     │
│  └───────────────────┘ └───────────┘     │
│  ┌───────────┐ ┌──────────┐              │
│  │(◎)Sorties │ │ Autre… ▾ │              │
│  └───────────┘ └──────────┘              │
│  Hors plan si aucune ligne n’est choisie │ caption, bodySmall, pencil
│  ┌╌╌╌┐  ┌─────────────────────────────┐  │ name row: emoji button (the dashed
│  ╎ ⋯ ╎  │ Ajouter un nom              │  │ unplanned avatar, 40dp) and the
│  └╌╌╌┘  └─────────────────────────────┘  │ field Nom; both optional
│                                          │
│  [⊟ Compte courant]  [◷ Aujourd’hui]  [≡]│ entry options, as above
```

- The emoji button is the dashed unplanned [avatar](../components/pocket-components.md#avatars) itself (40dp, a 48dp target), so it previews the row: `more_horiz` until an emoji is picked, then the emoji. It opens the sheet _Émoji_: _Aucun émoji_, then a grid of 48 everyday emojis, 6 columns of 48dp cells; one tap picks and closes. No keyboard.
- The field _Nom_ (placeholder _Ajouter un nom_, 60 characters at most, sentence capitalization) opens the system keyboard; the keypad panel slides away while it's up and comes back when it closes. Its IME action _Terminé_ closes the keyboard and doesn't save.
- Both are optional, each on its own: Add still saves in one tap with neither, and nothing asks for them. The saved expense is titled by its name in every list and shows its emoji in its avatar ([Transaction row](../components/pocket-components.md#transaction-row)).
- Choosing a line hides the row and keeps what was typed; deselecting the line shows it again. _Revenu_ and _Virement_ never show it, and save neither.
- At 360 × 640dp and 100 % font, the amount, the chips, the caption, the name row, the options row and the whole keypad fit with no scrolling; the keypad and the save key keep their size and place.

### Revenu mode

Chips show income lines, due ones first (_Salaire_, _Titres-restaurant_). The selected line pre-fills its planned amount in pencil inside the amount display until a key is pressed; pressing save without typing confirms the planned amount. Content description: _Nouveau revenu_.

### Virement mode

```
│                 29,17 €                  │
│                                          │
│  De     ⊟ Compte courant              ▾  │ Pocket select triggers: avatar, name,
│  Vers   ⊔ Provision assurance auto    ▾  │ balance; pots under their account
│                                          │
│  ┌───────────────────────────────────┐   │ only when Vers is a pot fed by a
│  │(✓)Provision assurance auto 29,17 €│   │ savings line not settled this
│  └───────────────────────────────────┘   │ month: settles that line
│  ◷ Aujourd’hui   ≡                       │
```

No line chips. _De_ and _Vers_ are Pocket select triggers ([Text field family](../components/pocket-controls.md#text-field-family)) whose menu items show the account's avatar, name and balance, with pots listed under their account ([Pickers](../patterns.md#pickers)). If the destination is a pot with a savings line not yet settled this month, one chip offers that line, pre-selected, so the transfer settles it ([Transaction](../../spec/02-concepts.md#transaction)). In the example, Voyage and Épargne générale were settled on the 5th; only Provision assurance auto (29,17 €, versé le 28, à valider) is still open, so a transfer to that pot offers its chip. Content description: _Nouveau virement_.

### Entry options

The options row holds four chips: _Compte_ and _Date_ with icon and label, _Description_ and _Étiquettes_ icon-only (32dp, the label as content description) until set. It is one horizontally scrolling chip row (like Activity's filters): labelled chips measure about 128dp each in `labelLarge` (_Compte courant_ about 162dp), so the row doesn't fit 328dp and the last chip is cut by the edge. Set extras (_Compte pour décembre_, _Remboursement_, _Poche Voyage_) come right after _Date_. Extra options open from the description chip's sheet. Full spec in [Entry options](../components/pocket-components.md#entry-options).

| Option                            | Default                                      | Shown                                                                                                                                                                                                                 |
| --------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compte (`account_balance_wallet`) | line default, else the global default        | Always                                                                                                                                                                                                                |
| Date (`calendar_today`)           | _Aujourd’hui_                                | Always; opens quick choices _Aujourd’hui_, _Hier_, _Autre date…_ (sheet on Android and web compact, popover medium+); _Autre date…_ opens the [date picker](../components/system-components.md#date-and-time-pickers) |
| Description (`notes`)             | empty, placeholder _Ajouter une description_ | Always; icon-only until set                                                                                                                                                                                           |
| Étiquettes (`sell`)               | none                                         | Always, icon-only until set; recent tags as chips, type to create                                                                                                                                                     |
| Payé avec la poche… (`savings`)   | off                                          | Expense mode, only when at least one pot exists; switch then pot select                                                                                                                                               |
| Remboursement (`undo`)            | off                                          | Expense mode, inside the options sheet; turns the expense into a refund on the selected line                                                                                                                          |
| Compte pour (`event_repeat`)      | the date's budget month                      | Shown only when set automatically (salary on the 4th counts for the next month) or opened from the options sheet                                                                                                      |

The name and the emoji of an expense with no line are not options: they have their own row under the chips' caption ([Name and emoji](#name-and-emoji-an-expense-with-no-line)), and the options row doesn't change.

## Web layout

Medium and up: a dialog, 560px wide, centered, `corner.extraLarge`, over a scrim.

```
┌──────────────────────────────────────────────────────────┐
│  Nouvelle dépense                                    ✕   │ headlineSmall title on web
│  ┌──────────┬────────┬──────────┐                        │
│  │✓ Dépense │ Revenu │ Virement │                        │
│  └──────────┴────────┴──────────┘                        │
│                                                          │
│                       42,50 €▏                           │ amount field, focused,
│                                                          │ caret visible
│  Ligne                                                   │
│  [Électricité 68 €] [✓ Courses] [Sorties] [Carburant]    │
│  [Animaux] [Autre ligne…]                                │
│                                                          │
│  Compte        Carte titres-restaurant               ▾   │ labelled rows: label column,
│  Date          10/12/2026                            ▾   │ Pocket fields, 52dp, white, bordered
│  Description   Ajouter une description                   │
│  Étiquettes    Ajouter une étiquette                     │
│  Plus d’options                                      ▾   │ pot, refund, counts for
│                                                          │
│                              Annuler    [ Enregistrer ]  │ text button, primary button
└──────────────────────────────────────────────────────────┘
```

With no line chosen in _Dépense_ mode, the row _Nom (facultatif)_ sits between _Ligne_ and _Compte_:

```
│  Ligne                                                   │
│  [Électricité 68 €] [Courses] [Sorties] [Carburant]      │ no line chosen
│  [Animaux] [Autre ligne…]                                │
│                                                          │
│  Nom (facultatif)  (⋯)  Ajouter un nom                   │ emoji button (dashed avatar,
│  Compte        Compte courant                        ▾   │ 40px) and name field, only
│  Date          10/12/2026                            ▾   │ while no line is chosen
```

- No on-screen keypad on medium and up: the physical keyboard types the amount, which is focused on open.
- Options are shown as labelled rows instead of a chip row, since there is room and a mouse: a label column, then a Pocket field (`size.textField`, 52dp, [Text field family](../components/pocket-controls.md#text-field-family)); the label column is each field's visible `<label>`, the one place besides web settings where the label sits beside the field instead of above ([../04-layout.md](../04-layout.md#alignment)). The dense 40dp field is only for the weekly check-in balance ([../04-layout.md](../04-layout.md)).
- **Compact (< 600px):** full page, identical to Android, including the on-screen keypad (touch devices).
- Web dialogs are titled (_Nouvelle dépense_, _Nouveau revenu_, _Nouveau virement_, _Modifier la dépense_) because a dialog needs a visible name.

## Content hierarchy

1. **The amount**, `amount.entry`, centered, the only large thing. Empty state shows `0 €` in pencil.
2. **Likely lines**: the one decision most expenses need.
3. **Entry options**: pre-filled, rarely touched, one row.
4. **Keypad and save**: the hands' area, visually separated by the raised panel.

The segmented button at the top is small on purpose: 90% of uses are _Dépense_, already selected.

## Components

| Part                  | Component                                                                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Close                 | [Icon buttons](../components/pocket-controls.md#icon-buttons)                                                                                      |
| Type switch           | [Segmented buttons](../components/pocket-controls.md#segmented-buttons)                                                                            |
| Amount display        | [Amount entry](../components/pocket-components.md#amount-entry)                                                                                    |
| Likely lines          | [Line picker](../components/pocket-components.md#line-picker) (chip row + full picker sheet) using [Chips](../components/pocket-controls.md#chips) |
| Options               | [Entry options](../components/pocket-components.md#entry-options)                                                                                  |
| Keypad and save key   | [Keypad](../components/pocket-components.md#keypad)                                                                                                |
| Account, pot, from/to | [Menus and selects](../components/system-components.md#menus-and-selects), [Pickers](../patterns.md#pickers)                                       |
| Date                  | [Date and time pickers](../components/system-components.md#date-and-time-pickers)                                                                  |
| Description, tags     | [Text fields](../components/pocket-controls.md#text-field-family)                                                                                  |
| Web container         | [Dialogs](../components/system-components.md#dialogs)                                                                                              |
| Confirmation          | [Snackbars](../components/system-components.md#snackbars)                                                                                          |

## Data

- **Likely lines order** (up to five chips, then _Autre…_; chips that don't fit two rows drop from the end, so three show at 360dp): lines due today or overdue and _à valider_ first; then lines ranked by use in the last 30 days, weighted to recent use; archived lines never. Income mode uses income lines, transfer mode the savings lines due. The exact ranking is in [Line picker](../components/pocket-components.md#line-picker).
- **Default account**: the line's default, else the global default from Settings ([Account](../../spec/02-concepts.md#account)).
- **Budget month**: the one containing the date, unless _compte pour_ applies: set automatically when the transaction is on a dated line and falls within 7 days before that line's due date in the next budget month ([Transaction](../../spec/02-concepts.md#transaction)).
- **Pot payment**: records the expense on the paying account, excluded from _spent_, and creates a pending transfer pot → account for the same amount. If the pot holds less, the pot covers what it has and the rest counts as spending; the screen says so before saving, e.g. a 150 € expense paid with the provision: _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants comptent dans ce mois._ ([Pot](../../spec/02-concepts.md#pot)).
- **Amount**: integer cents. The keypad builds the value left to right; two digits after the comma maximum; up to 99 999,99 €.

## States

| State                                                      | What shows                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fresh**                                                  | `0 €` in pencil, no line selected, caption _Hors plan si aucune ligne n’est choisie_.                                                                                                                                                                                                                                                                   |
| **Amount typed, no line**                                  | Save allowed: saves as _Hors plan_. The name row shows; a name or an emoji, if given, are saved with it, and with neither the expense is a plain _Hors plan_ one.                                                                                                                                                                                       |
| **Save with no amount**                                    | Save key doesn't move (no shake on error), `REJECT` haptic, the amount display shows _Indique un montant_ in `error` under it. Zero: _Le montant doit être supérieur à 0_.                                                                                                                                                                              |
| **No lines yet** (first use, nothing planned)              | Chip row replaced by _Aucune ligne pour l’instant. La dépense sera hors plan._ Save works.                                                                                                                                                                                                                                                              |
| **Line due today selected** (_Électricité_, automatic off) | Amount pre-filled with 68 € in pencil; saving with the planned amount or a typed one confirms the due item; snackbar becomes _Électricité validée : 71,20 €_.                                                                                                                                                                                           |
| **Pot doesn't hold enough**                                | Information line above the options (not an error), save allowed.                                                                                                                                                                                                                                                                                        |
| **Date in a closed month**                                 | Information line (`info`): _Novembre est clôturé. La différence sera reportée sur décembre._ Save allowed ([Month close](../../spec/02-concepts.md#month-close)).                                                                                                                                                                                       |
| **Offline (Android)**                                      | Nothing changes before saving. On save: queued locally, Home's number settles from local data, snackbar _Enregistrée sur le téléphone. Envoi dès que possible._                                                                                                                                                                                         |
| **Offline (web)**                                          | Add doesn't open: the web's _Ajouter_ is disabled while offline, like every control that writes ([../patterns.md](../patterns.md#web-online-only)). If the connection drops while Add is open, it stays open with what was typed, and _Enregistrer_ is disabled with _Pas de connexion. Les modifications ne sont pas enregistrées._ above the buttons. |
| **Save error (web, server)**                               | Dialog stays open with values; inline error _Le serveur ne répond pas. Réessaie dans un moment._ and the button becomes _Réessayer_.                                                                                                                                                                                                                    |
| **Future month / closed month on Home**                    | Add always defaults to today, whatever month Home is showing. After saving from a non-current month, Home stays on that month and shows the snackbar instead of the settle animation.                                                                                                                                                                   |

### Edit mode

Opened from a transaction's detail. Same screen, pre-filled, with:

- title (web) or content description (Android) _Modifier la dépense_ / _Modifier le revenu_ / _Modifier le virement_;
- the type can change among _Dépense_, _Revenu_ and refund; a _Virement_, an _Ajustement_ or an _Avant Pocket_ entry can't change type (delete it and add the right thing), see [patterns.md](../patterns.md#editing-deleting-and-undo);
- the save key content description _Enregistrer les modifications_;
- back with changes asks once: _Abandonner les modifications ?_ ([Leaving unsaved changes](../patterns.md#leaving-unsaved-changes));
- an expense's name and emoji pre-filled; an expense with a line keeps them while the name row is hidden, and they show again if the line is deselected. A change of either counts as a change.

Before-Pocket entries are edited here too, with only the amount and the line editable (no account, date, type, name or emoji). Adjustments are not edited here; they open the [Correct balance](accounts.md#correct-balance) sheet from the detail (see [activity.md](activity.md#transaction-detail)).

## Interactions

| Target                                   | Gesture          | Result                                                                                                                                  |
| ---------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Digit, comma, `00`                       | Tap              | Appends; `KEYBOARD_TAP`. A second comma or a third decimal is ignored with `REJECT`.                                                    |
| Backspace                                | Tap / long-press | Removes one character / clears the amount (`LONG_PRESS`).                                                                               |
| Save key                                 | Tap              | Saves on release, `CONFIRM`; the key presses down and its check fills, screen closes back to its origin.                                |
| Line chip                                | Tap              | Selects (single choice); tap again to deselect. `SEGMENT_TICK`.                                                                         |
| _Autre…_                                 | Tap              | [Line picker](../components/pocket-components.md#line-picker) sheet: search field, lines by group, _Hors plan_ at the top.              |
| Segmented button                         | Tap              | Switches mode; amount is kept, line selection cleared.                                                                                  |
| Account / date / description / tags chip | Tap              | Its picker sheet (Android) or inline field (web).                                                                                       |
| Amount display                           | Long-press       | Paste a copied amount (Android clipboard), parsed in French format.                                                                     |
| Close `✕` / back                         | Tap / gesture    | Closes. If an amount was typed, asks once (_Abandonner les modifications ?_). Predictive back shrinks the screen toward the Add button. |
| Swipe down on the screen                 | Gesture          | Nothing (avoids accidental dismiss mid-entry).                                                                                          |

**Web keyboard:** digits, `,` and `.` (both become the comma), `Backspace` in the amount field; `Tab` moves amount → line chips (arrow keys move between chips, `Space` selects) → emoji button → name (these two only while no line is chosen) → account → date → description → tags → _Enregistrer_. `Enter` anywhere outside the description saves, the name field included. The emoji popover is a radio grid: arrow keys move, `Enter` or `Space` picks and closes, `Escape` closes. `Escape` closes (asking once if an amount was typed).

## Motion

- Open from the Add button: container transform (spatial.slow); web: dialog scale from 0.96 and fade ([Transitions](../06-motion-haptics.md#transitions-between-screens)).
- Typing: digits enter from below, backspace leaves upward; keypad keys press down onto their base ([Touch reactions](../06-motion-haptics.md#touch-reactions), [typing](../06-motion-haptics.md#other-changes)).
- Chip selected: fill, and the leading icon cross-fades to a check ([chip select](../06-motion-haptics.md#touch-reactions)).
- Save: the key presses down and its check fills, then the reverse container transform into the Add button and, on Home, [the number settles](../06-motion-haptics.md#the-signature-moment-the-number-settles).
- Reduced motion: container transform becomes a fade; digits appear without movement.

## Accessibility

- Android: the screen announces _Nouvelle dépense_ on open (pane title). Focus starts on the amount display, whose label is _Montant : 42 euros 50_ (empty: _Montant : aucun_).
- Keypad keys are buttons labelled _1_ to _9_, _0_, _Virgule_, _Double zéro_, _Effacer_ (long-press action _Tout effacer_ exposed as a custom action), _Enregistrer_.
- Each line chip label includes its state: _Courses, sélectionnée_ / _Électricité, à valider aujourd’hui, 68 euros prévus_.
- The caption _Hors plan si aucune ligne n’est choisie_ is read after the chip group.
- The emoji button is named _Choisir un émoji_ (none chosen) or _Changer l’émoji_ (one chosen). In the picker each cell is a radio, spoken as the emoji itself; the first is _Aucun émoji_.
- Errors are announced as an assertive live region.
- Web: the dialog has `aria-labelledby` the title, focus is trapped, the amount input is `inputmode="decimal"` with `aria-describedby` the error.
- Keypad keys are at least 64dp tall; chips 48dp touch targets even though they render at 32dp.

## Copy

From [09-content.md](../09-content.md): _Dépense_, _Revenu_, _Virement_, _Remboursement_, _Nouvelle dépense_, _Nouveau revenu_, _Nouveau virement_, _Enregistrer_, _Ajouter une description_, _Étiquettes_, _Payé avec la poche…_, _Compte pour novembre_, _Hors plan_, _Indique un montant_, _Le montant doit être supérieur à 0_, _Dépense enregistrée_, _Annuler_, _Enregistrée sur le téléphone. Envoi dès que possible._, _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants comptent dans ce mois._, _Électricité validée : 71,20 €_, _Abandonner les modifications ?_, _Abandonner_, _Continuer l’édition_, _Pas de connexion. Les modifications ne sont pas enregistrées._, _Nom_, _Nom (facultatif)_, _Ajouter un nom_, _Choisir un émoji_, _Changer l’émoji_, _Émoji_, _Aucun émoji_, _60 caractères au maximum_, _Terminé_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Hors plan si aucune ligne n’est choisie_, _Autre…_, _Autre ligne…_, _De_, _Vers_, _Aujourd’hui_ (chip), _Hier_, _Autre date…_, _Ajouter une étiquette_, _Plus d’options_, _Aucune ligne pour l’instant. La dépense sera hors plan._, _Novembre est clôturé. La différence sera reportée sur décembre._, _Virement enregistré_, _Revenu enregistré_, _Modifier la dépense_, _Modifier le revenu_, _Modifier le virement_, _Enregistrer les modifications_, _Payer avec cette poche_, _Montant_, keypad labels _Virgule_, _Double zéro_, _Effacer_, _Tout effacer_.
