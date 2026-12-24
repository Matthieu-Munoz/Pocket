# Add (Nouvelle dépense)

[Motion decisions](../motion/coverage.md#interaction-add.open) · [Play the reference](../motion-library.html#interaction-add.open) · `pnpm motion:find add`

**Answers:** what did I just spend, and on what?

The most used screen after Home, and the one with the hardest budget: **under five seconds** from opening to saved (spec principle 1). Two steps: the amount, then _C’était quoi ?_, where one tap on the answer saves. Everything else is optional and pre-filled. Redesigned on 10 December 2026 ([design](../../superpowers/specs/2026-12-10-quick-add-design.md), [audit](../../superpowers/specs/quick-add-audit/README.md)).

The same screen also logs income, refunds and transfers, and edits an existing operation.

Routes: Android `/add` (modal stack route, full screen), web `/add` rendered as a dialog over the current page (full page on compact). Query parameters pre-fill it: `?type=income`, `?type=transfer&from=<accountId>`, `?line=<lineId>`, `?pot=<potId>`, `?refund=<transactionId>`, `?edit=<transactionId>`; `from=<accountId>` also puts an expense or an income on that account, which a line then no longer moves. `addPath` in `@pocket/shared` writes them, the same on both apps; the web puts them after `#` instead of `?` (`addHref`), so they stay in the browser. Older links with `?` still open.

The full flow, including the order of decisions and the ranking, is in [Adding an expense](../patterns.md#adding-an-expense).

## Entry points

| From                                               | Opens on                                           | After saving                                                               |
| -------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------- |
| Add button beside the dock, on Home                | Screen 1, expense                                  | Back to Home, the number settles, snackbar with _Annuler_                  |
| Add button beside the dock, on Activity            | Screen 1, expense                                  | Back to Activity, the new row at the top of today, snackbar with _Annuler_ |
| Add button beside the dock, on Plan or Comptes     | Screen 1, expense                                  | Back to the tab, snackbar with _Annuler_                                   |
| Web sidebar _+ Ajouter_, rail Add button           | The dialog, amount focused                         | Dialog closes, snackbar (on Home web the number settles too)               |
| Quick-add shortcut (launcher long-press _Dépense_) | Screen 1, expense                                  | Home, the number settles, snackbar                                         |
| Evening reminder _Une dépense aujourd’hui ?_       | Screen 1, expense                                  | Home                                                                       |
| Account detail _Virement_                          | Screen 1, transfer, _De_ pre-filled                | Back to the account, snackbar _Virement enregistré_                        |
| Pot detail _Payer avec cette poche_                | Screen 1, expense, the tall key _Enregistrer_      | Back to the pot                                                            |
| Line row in Activity (filtered by line) _Ajouter_  | Screen 1, the line set, the tall key _Enregistrer_ | Back to the filtered list                                                  |
| Transaction detail _Modifier_                      | Screen 2 in edit mode ([Edit mode](#edit-mode))    | Back to the detail, no snackbar                                            |

The snackbar after a save from screen 2 says where the money went: _Courses : reste 8,80 €_ (a line), _Courses : 2,40 € de dépassement_ (over its plan), _Boulangerie enregistrée_ (a name with no line), _Dépense enregistrée_ (neither, or a date before the first month’s start, which changes no figure; with a name, _Boulangerie enregistrée_). Every save from screen 2 shows it with _Annuler_, Home included, since a tap saves.

## Android layout

### Screen 1: the amount

```
┌──────────────────────────────────────────┐
│  ✕      ┌─────────┬────────┬──────────┐  │ close + segmented buttons
│         │✓Dépense │ Revenu │ Virement │  │
│         └─────────┴────────┴──────────┘  │
│                                          │
│                                          │
│                 4,20 €                   │ amount.entry, centered, alone
│                                          │
│                                          │
├──────────────────────────────────────────┤
│ ╭──────────────────────────────────────╮ │ keypad panel
│ │   [ 1 ]      [ 2 ]      [ 3 ]   [ ⌫ ]│ │
│ │   [ 4 ]      [ 5 ]      [ 6 ]  ┌────┐│ │
│ │   [ 7 ]      [ 8 ]      [ 9 ]  │ →  ││ │ tall key: Suivant
│ │   [ , ]      [ 0 ]      [00 ]  └────┘│ │
│ ╰──────────────────────────────────────╯ │
└──────────────────────────────────────────┘
```

- Nothing sits between the amount and the keypad: no chips, no name field, no options (they are on screen 2).
- The tall key is _Suivant_ (`arrow_forward`). With no amount it doesn't move on: _Indique un montant_ under the amount, `REJECT` haptic; zero: _Le montant doit être supérieur à 0_.
- When the line is already known (`?line=`, `?pot=`), the tall key is _Enregistrer_ (`check`) and saves from here.
- The chosen type has its check, as on the web, from 411dp wide; on a narrower phone the three labels take the room and the fill marks it (its state is spoken either way).
- No system keyboard on screen 1.

### Screen 2: C’était quoi ?

360dp phone, Thursday 10 December, 4,20 € typed, the example world plus a few named expenses.

```
┌──────────────────────────────────────────┐
│  ←   4,20 €                              │ back to screen 1 (the amount too)
│  ┌────────────────────────────────────┐  │
│  │ 🔍 C’était quoi ?                  │  │ search field, not focused on arrival
│  └────────────────────────────────────┘  │
│  🥐  Boulangerie                          │ remembered name, no line
│      Hors plan                            │
│  🛒  Carrefour               reste 13 €   │ remembered name on a line, emoji in
│      Courses · Carte titres-restaurant    │ the group's colour; the account its
│  (🛒) Courses                reste 13 €   │ tap saves on, when not the default
│      Carte titres-restaurant              │ a line (group avatar)
│  (🍸) Sorties          [▨ 20 € de plus]   │ over its plan: the overspend tag
│  💊  Pharmacie                            │
│      Hors plan                            │
│  ┄⋯┄ Sans nom, hors plan                  │ always last
│                                          │
│  [⊟ Compte courant] [◷ Aujourd’hui] [↶ Remboursement] [≡] [⌗] │ entry options
└──────────────────────────────────────────┘
```

- **A row tap saves** (new operations) and closes, `CONFIRM` haptic. A second tap while saving does nothing.
- Rows are two-line list items: the avatar (the name's emoji, in the line's group colour when it has a line, in the dashed unplanned avatar when not; a bare line shows its group avatar), the title (the name, else the line), the subtitle (the line, else _Hors plan_; a bare line has none), then the account the tap saves on when it isn't the default (_Courses · Carte titres-restaurant_; a bare line whose own default account is another one: _Carte titres-restaurant_), and trailing what's left on the line: this week's for a weekly line, else the month's (_reste 13 €_). Over its plan, the trailing text is the overspend tag instead (owner round 2, item 7): the 12dp hatch swatch, then _20 € de plus_, in `amount.small` weight 600 `pocket.over` on `surfaceContainerHigh`, `corner.small`, padding 1dp × 6dp (4dp before the swatch), never red and never a minus (the Line row's tag, [pocket-components § Line row](../components/pocket-components.md#line-row)). It is not spoken on its own: the row says _Sorties, 20 euros de dépassement, enregistrer_. From 130 % font it goes under the texts, like what's left. The words come from `@pocket/shared` (`overChoice`), so both apps say the same. Add frames a line by what's left (_reste 13 €_) while Home frames it as spent _sur_ planned (_22,00 € sur 35 €_): the difference is deliberate, since Add's question is where the money can go ([Two framings](../09-content.md#overspend-and-calm-states); owner's decision on the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), D1). Over its plan the row never shows a negative figure (_−20 €_): the words say it.
- Up to eight suggestions, then _Sans nom, hors plan_. Due bills are not suggested.
- **Searching:** the field opens the system keyboard; the rows filter as you type (names and lines, without case or accents; a name or line typed in full comes first), then _Créer « Pressing »_ with its guessed emoji and a trailing _Ligne…_ button, then the link _Toutes les lignes_ (the line sheet, by group, with search). The keyboard's action key saves the first row.
- **_Créer « … »_** saves the typed name (trimmed, 60 characters at most) with the guessed emoji (or none), no line, the default account. _Ligne…_ opens _Toutes les lignes_; the pick saves with that line.
- **A new name keeps the lines** (owner, 24 December): once nothing matches what is typed, the lines stay listed under _Créer « Pressing »_, up to eight, in their usual order, then _Sans nom, hors plan_. Each says the name it would take, _Courses_ over _« Pressing »_, with what is left on it, and a tap saves that name on that line, with the emoji of _Créer_: the same as _Ligne…_, in one press. While a line or a known name still matches (_cour_ for _Courses_), the search filters as before.
- **_Toutes les lignes_** opens on the line chosen now, checked and in view, at each opening, and ends with the line that isn’t there: _Nouvelle ligne…_, or _Créer la ligne « Pressing »_ once a search matches no line by that name. Its form opens over the operation, the name, a group and the operation’s month filled in; saved, the operation goes on it; cancelled, nothing has moved. Not for a transfer.
- **Long-press** on a row with a name (or on _Créer_) opens its menu: _Ligne…_ (that name on another line, this time) and _Changer l’émoji_, the sheet _Émoji_; the pick applies to this save and becomes the name's memory. The sheet _Émoji_ of a name has _Ligne…_ under its title too, so nothing is behind the gesture alone. A long-press never saves; bare line rows have no menu. _Sans nom_ has its own emoji button, below.
- **Options row** at the bottom: _Compte_, _Date_, _Note_ (the description), _Étiquettes_, then set extras (_Remboursement_ in _Dépense_, _Payé avec la poche…_ when a pot exists, _Compte pour décembre_). They open today's sheets. An account or date picked here wins over any row's memory. At 100 % font the row fits 360dp without being cut (_Note_ and _Étiquettes_ icon-only until set); at 200 % it wraps.
- **The month it counts for** is the line’s own: its account may start its months on another day than the budget ([accounts.md](accounts.md#account-form)). On 3 January, with the voucher card on the 2nd, _Courses_ sets _Compte pour janvier_, its _reste …_ is janvier’s, before and after the save. The month Pocket suggests is always among _Compte pour_’s choices, the month before included (an account on the 10th, on 7 January: décembre). A month picked by hand that isn’t the line’s leaves the snackbar without a figure.
- **Back** (← or system back) returns to screen 1 with the amount kept. Close on screen 1 asks _Abandonner les modifications ?_ only when an amount, a note or a tag is typed.
- **What is typed stays** when the launcher shortcut is pressed again over it (Add comes back as it was), and when Android closes the app in the background: the next plain Add brings it back, for a day, on this phone only and encrypted there. Saved or abandoned, it is gone.
- Screen 1 → 2: shared-axis horizontal transition; a fade under reduced motion.

### _Sans nom, hors plan_ and its emoji

An unnamed, unplanned expense can still carry an emoji (D14.7, owner, 18 December 2026). It is a mark for this one expense: Activité shows it in the row's dashed circle, so two _Hors plan_ rows can be told apart. It is not a name and it is **not remembered**: no name memory is created, and the next _Sans nom_ starts without one.

- The row's avatar is the button: the dashed unplanned circle shows the chosen emoji, or a quiet `add_reaction` glyph when there is none. It is its own 48dp target; tapping the rest of the row still saves.
- It opens the sheet _Émoji_ with the title _Émoji de cette dépense_ and the supporting line _Il s’affiche dans Activité. Il n’est pas retenu._ The pick stays on the row until the save.
- Once one is chosen the subtitle reads _Hors plan · avec 🍕_.
- Spoken: the button is _Émoji de cette dépense, Sans nom, hors plan_. On Android the row also has the custom action _Choisir l’émoji_; the separate text button _Changer l’émoji_ goes for this row.
- Editing an expense saved this way shows its emoji on the avatar and keeps it until changed or cleared with _Aucun émoji_.
- The words are `ADD_NONAME_COPY` in `@pocket/shared`.

### The sheet _Émoji_

A search field _Rechercher un émoji_ (by French keyword), _Aucun émoji_, then _Récents_ (the last 12 used) when the search is empty, then the grid of the set (about 150), 6 columns of 48dp cells; _Aucun émoji pour « … »_ when nothing matches. One tap picks and closes. Emojis render as Fluent 3D images on both apps; the stored value is the Unicode emoji.

### Revenu

Screen 2 lists income lines (due ones first, with their planned amount) and names used on income (_Vinted_). An income may carry a name and an emoji. A due line opened from its own _Ajouter_ pre-fills its planned amount in pencil on screen 1.

### Virement

Screen 2 shows _De_ and _Vers_ (Pocket select triggers, pots under their account, [Pickers](../patterns.md#pickers)) instead of the search, with _Inverser le sens_ (`swap_vert`) beside the two, which turns them round and keeps the amount (disabled while _Vers_ is empty), the savings line's chip when _Vers_ is a pot with an open savings line (pre-selected, it settles that line), the options row, and an _Enregistrer_ button. No names.

### Refund

_Remboursement_ in the options row (_Dépense_ only) turns the save into a refund: rows read _Remboursement · Courses_; a refund with no line is allowed. Turned on over a bill, it leaves the bill’s line: a refund goes on an everyday line or none.

_Rembourser_ in a purchase’s ⋮ ([activity.md](activity.md)) opens Add on that refund: the amount, the name with its emoji, the line and the account of the purchase, dated today. As in an edit, it opens on screen 2, a row tap selects and _Enregistrer_ saves; closed untouched, nothing is asked. The purchase itself doesn’t change.

## Web layout

Medium and up: a dialog, 560px wide, centered, `corner.extraLarge`, over a scrim, titled like before (_Nouvelle dépense_…).

```
┌──────────────────────────────────────────────────────────┐
│  Nouvelle dépense                                    ✕   │
│  [✓ Dépense | Revenu | Virement]                         │
│                       4,20 €▏                            │ amount field, focused
│  ┌────────────────────────────────────────────────────┐  │
│  │ 🔍 C’était quoi ?                                  │  │ Tab from the amount
│  └────────────────────────────────────────────────────┘  │
│  🥐 Boulangerie · Hors plan                    [🙂]       │ rows; arrows move,
│  🛒 Carrefour · Courses             reste 13 € [🙂]       │ Enter picks and saves
│  🛒 Courses                         reste 13 €            │
│  ⋯  Sans nom, hors plan                                  │
│  Compte   Compte courant                            ▾    │ labelled option rows
│  Date     10/12/2026                                ▾    │
│  Note     Ajouter une note                               │
│  Étiquettes  Ajouter une étiquette                       │
│  Plus d’options                                     ▾    │ pot, refund, counts for
└──────────────────────────────────────────────────────────┘
```

- `Tab` from the amount goes to _C’était quoi ?_; typing filters; arrow keys move the highlight; `Enter` picks and saves. A row with a name carries an emoji button (its sheet has _Ligne…_ too) and the same menu on a right click, or with the menu key on the highlighted row; _Sans nom, hors plan_ carries its avatar button, as on Android ([above](#sans-nom-hors-plan-and-its-emoji)). _Créer « … »_ and _Ligne…_ as on Android.
- In _Toutes les lignes_ the arrows move and `Enter` picks, as in _C’était quoi ?_. In an empty _Étiquettes_ field `Backspace` takes the last tag off. Opened as a page, `Escape` leaves as _Fermer_ does.
- **Not bought yet:** Add takes no day to come. Among the dates, _Pas encore acheté, à prévoir…_ opens the new line as a purchase with no date, with the name and amount typed, in the month after, over Add on both apps. Cancelled, Add is as it was, everything typed still there. Saved, Add closes: nothing was spent, and the snackbar says where it was planned, with _Annuler_. Only for a new expense, not for a refund.
- **Compact (< 600px):** full page, identical to Android, two screens. The date’s sheet has _Aujourd’hui_, _Hier_ and _Autre date…_ as rows: a day is one press.
- Offline: as Android. _Ajouter_ saves the expense in this browser and it is sent later; the first save while offline shows _Enregistrée dans ce navigateur. Envoi dès que possible._ with _Annuler_ ([Offline and sync](../patterns.md#offline-and-sync)).

A date before the first month's start shows its sentence (_Avant le 15 décembre, c’est déjà dans tes soldes…_) under the date field as soon as it is picked, `bodySmall`, a polite live region; gone when the date is the start's day or later.

## States

| State                             | What shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fresh**                         | Screen 1, `0 €` in pencil.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **No history** (first weeks)      | Screen 2's suggestions are the spending lines in Plan order.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **No lines**                      | Screen 2 lists names only and _Sans nom, hors plan_; _Toutes les lignes_ hides.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Save with no amount**           | Screen 1 stays, _Indique un montant_ under the amount, `REJECT`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Line due today chosen**         | Saving confirms the due item; snackbar _Électricité validée : 71,20 €_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Pot doesn't hold enough**       | Information line under the amount on screen 2, save allowed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Date in a closed month**        | Information line (`info`) on screen 2, save allowed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Date before the month’s start** | First month only: information line (`info`) on screen 2, as soon as the date chip’s day is picked: _Avant le 15 décembre, c’est déjà dans tes soldes : ni ton reste à dépenser ni tes comptes ne changent._ On a dated line still to come, the payment is settled whatever the amount typed, and left to spend follows: _… : tes comptes ne changent pas, et Téléphone n’est plus à payer en décembre._ (_à recevoir_, _à verser_). No _à reprendre de la poche_: such a row gets no repay. Save allowed. The edit form says it too, except for an entry typed before the start, whose effect on the balances stays. |
| **Offline (Android)**             | Nothing changes before saving; snackbar _Enregistrée sur le téléphone. Envoi dès que possible._ with _Annuler_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Save error (web)**              | The dialog stays with its values; _Le serveur ne répond pas. Réessaie dans un moment._                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### Edit mode

Opened from a transaction's detail, on screen 2: the current choice first, selected; a row tap **selects** (never saves); _Enregistrer les modifications_ at the bottom saves. Tapping the amount opens screen 1, whose tall key is ✓ and returns to screen 2. _Compte pour_ offers every month from the first one, a closed one marked _clôturé_. Type changes follow [patterns.md](../patterns.md#editing-deleting-and-undo). Before-Pocket entries of the start itself: amount and line only; one that is before Pocket by its date alone is edited like any other, and counts again once its date is corrected. Adjustments open _Corriger le solde_ instead.

## Accessibility

- Android: the screen announces _Nouvelle dépense_, then _C’était quoi ?_ on screen 2. Each row is one node: _Carrefour, Courses, reste 13 euros, enregistrer_ (the action is in the label because a tap saves); in edit mode _…, sélectionnée_. The long-press menu’s items are custom actions: _Ligne…_, _Changer l’émoji_.
- Keypad keys keep their labels; the tall key is _Suivant_ or _Enregistrer_.
- Rows and keys keep 48dp targets; at 200 % font the list scrolls and the options row wraps.
- Web: the dialog has `aria-labelledby` its title; the search is a combobox with a listbox of rows; `aria-activedescendant` follows the arrows.

## Copy

From [09-content.md](../09-content.md#add): _Suivant_, _C’était quoi ?_, _Créer « {nom} »_, _Ligne…_, _Nouvelle ligne…_, _Créer la ligne « {nom} »_, _Sans nom, hors plan_, _Toutes les lignes_, _Note_, _Ajouter une note_, _{ligne} : reste {montant}_, _{ligne} : {montant} de dépassement_, _{montant} de plus_ (a row over its plan, [§ Overspend and calm states](../09-content.md#overspend-and-calm-states)), _{nom} enregistrée_ / _enregistré_, _Changer l’émoji_, _Récents_, _Rechercher un émoji_, _Aucun émoji pour « {recherche} »_, and the existing _Dépense_, _Revenu_, _Virement_, _Remboursement_, _Enregistrer_, _Enregistrer les modifications_, _Indique un montant_, _Le montant doit être supérieur à 0_, _Abandonner les modifications ?_, _Annuler_.
