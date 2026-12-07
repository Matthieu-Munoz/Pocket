# Add (Nouvelle dépense)

**Answers:** what did I just spend, and on what?

The most used screen after Home, and the one with the hardest budget: **under five seconds** from opening to saved (spec principle 1). Open, type the amount, tap a line (or not), tap save. Everything else is optional and pre-filled.

The same screen also logs income, refunds and transfers, and edits an existing operation.

Routes: Android `/add` (modal stack route, full screen), web `/add` rendered as a dialog over the current page (full page on compact). Query parameters pre-fill it: `?type=income`, `?type=transfer&from=<accountId>`, `?line=<lineId>`, `?pot=<potId>`, `?edit=<transactionId>`.

The full flow, including the order of decisions, is in [Adding an expense](../patterns.md#adding-an-expense).

## Entry points

| From | Opens as | After saving |
|---|---|---|
| FAB *Dépense* on Home | Expense, container transform from the FAB | Back to Home, the number settles (no snackbar) |
| FAB *Dépense* on Activity | Expense | Back to Activity, new row appears at the top of today, snackbar *Dépense enregistrée* with *Annuler* |
| Web sidebar *+ Ajouter*, rail FAB | Expense, dialog | Dialog closes, snackbar *Dépense enregistrée* (on Home web the number settles instead) |
| Quick-add shortcut (launcher long-press *Dépense*) | Expense, straight to the keypad | Home, the number settles |
| Daily reminder notification *Une dépense aujourd'hui ?* | Expense | Home |
| Account detail *Virement* | Transfer, *De* pre-filled | Back to the account, snackbar *Virement enregistré* |
| Pot detail *Payer avec cette poche* | Expense, *Payé avec la poche Voyage* on | Back to the pot |
| Line row in Activity (filtered by line) *Ajouter* | Expense, line pre-selected | Back to the filtered list |
| Transaction detail *Modifier* | Edit mode (see [Editing](#edit-mode)) | Back to the detail, snackbar *Opération modifiée* with *Annuler* |

## Android layout

360dp phone, expense mode, amount typed, *Courses* selected (so the account switched to the meal-voucher card).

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
│  ┌──────────┐ ┌─────────┐ ┌───────────┐  │ likely lines (filter chips)
│  │✓ Courses │ │ Sorties │ │ Carburant │  │ max 2 rows, no scrolling
│  └──────────┘ └─────────┘ └───────────┘  │
│  ┌─────────┐ ┌─────────┐ ┌────────────┐  │
│  │ Animaux │ │ Cadeaux │ │ Autre…   ▾ │  │ opens the line picker
│  └─────────┘ └─────────┘ └────────────┘  │
│                                          │
│  ⊟ Titres-resto   ◷ Aujourd'hui   ≡   ⌗  │ entry options row
│                                          │ (account, date, description, tags)
├──────────────────────────────────────────┤
│ ╭──────────────────────────────────────╮ │ keypad panel, surfaceContainerLow,
│ │   ( 1 )      ( 2 )      ( 3 )   ( ⌫ )│ │ top corners 28dp
│ │                                      │ │
│ │   ( 4 )      ( 5 )      ( 6 )  ┌────┐│ │
│ │                                │    ││ │
│ │   ( 7 )      ( 8 )      ( 9 )  │ ✓  ││ │ save key, Encre, spans 3 rows
│ │                                │    ││ │
│ │   ( , )      ( 0 )      (00 )  └────┘│ │
│ ╰──────────────────────────────────────╯ │
└──────────────────────────────────────────┘
```

- The keypad sits at the bottom, in thumb reach; the amount sits in the middle of the screen; chips and options sit between them so one thumb covers the whole flow. The exact key grid is owned by [Keypad](../components/pocket-components.md#keypad); the wireframe shows intent (digits on the left, backspace top right, a tall save key bottom right). If the component spec differs, the component wins.
- No visible title. The segmented button says what kind of operation this is.
- No system keyboard on open. The system keyboard appears only when the description or a tag field is focused, and the keypad panel slides away while it's up.
- When no line is selected the caption under the chips reads *Hors plan si aucune ligne n'est choisie* in `bodySmall`, pencil color. Selecting a chip hides it.
- When a line with its own default account is selected, the account chip changes (*Compte courant* → *Titres-resto*) with an effects.default cross-fade. Tapping the same chip again deselects it and restores the global default account.

### Revenu mode

Chips show income lines, due ones first (*Salaire*, *Titres-restaurant*). The selected line pre-fills its planned amount in pencil inside the amount display until a key is pressed; pressing save without typing confirms the planned amount. Content description: *Nouveau revenu*.

### Virement mode

```
│                 300,00 €                 │
│                                          │
│  De     ⊟ Compte courant              ▾  │ select rows
│  Vers   ⊔ Poche Voyage (Livret A)     ▾  │ pots listed under their account
│                                          │
│  ┌───────────────────────────────────┐   │ only when Vers is a pot fed by a
│  │✓ Épargne Voyage, 200 € prévus     │   │ savings line due this month:
│  └───────────────────────────────────┘   │ settles that line
│  ◷ Aujourd'hui   ≡                       │
```

No line chips. If the destination is a pot with a savings line not yet settled this month, one chip offers that line, pre-selected, so the transfer settles it ([Transaction](../../spec/02-concepts.md#transaction)). Content description: *Nouveau virement*.

### Entry options

The options row holds four icon-and-label chips; extra options open from the description chip's sheet. Full spec in [Entry options](../components/pocket-components.md#entry-options).

| Option | Default | Shown |
|---|---|---|
| Compte (`account_balance_wallet`) | line default, else the global default | Always |
| Date (`calendar_today`) | *Aujourd'hui* | Always; opens the [date picker](../components/system-components.md#date-and-time-pickers) with *Hier* and *Avant-hier* as quick chips |
| Description (`notes`) | empty, placeholder *Ajouter une description* | Always |
| Étiquettes (`sell`) | none | Always; recent tags as chips, type to create |
| Payé avec la poche… (`savings`) | off | Expense mode, only when at least one pot exists; switch then pot select |
| Remboursement (`undo`) | off | Expense mode, inside the options sheet; turns the expense into a refund on the selected line |
| Compte pour (`event_repeat`) | the date's budget month | Shown only when set automatically (salary on the 4th counts for the next month) or opened from the options sheet |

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
│  [✓ Courses] [Sorties] [Carburant] [Animaux] [Cadeaux]   │
│  [Autre ligne…]                                          │
│                                                          │
│  Compte        Carte titres-restaurant               ▾   │ inline fields, one per row
│  Date          10/12/2026                            ▾   │
│  Description   Ajouter une description                   │
│  Étiquettes    Ajouter une étiquette                     │
│  Plus d'options                                      ▾   │ pot, refund, counts for
│                                                          │
│                              Annuler    [ Enregistrer ]  │ filled button
└──────────────────────────────────────────────────────────┘
```

- No on-screen keypad on medium and up: the physical keyboard types the amount, which is focused on open.
- Options are shown as labelled rows instead of a chip row, since there is room and a mouse.
- **Compact (< 600px):** full page, identical to Android, including the on-screen keypad (touch devices).
- Web dialogs are titled (*Nouvelle dépense*, *Nouveau revenu*, *Nouveau virement*, *Modifier la dépense*) because a dialog needs a visible name.

## Content hierarchy

1. **The amount**, `amount.entry`, centered, the only large thing. Empty state shows `0 €` in pencil.
2. **Likely lines**: the one decision most expenses need.
3. **Entry options**: pre-filled, rarely touched, one row.
4. **Keypad and save**: the hands' area, visually separated by the raised panel.

The segmented button at the top is small on purpose: 90% of uses are *Dépense*, already selected.

## Components

| Part | Component |
|---|---|
| Close | [Icon buttons](../components/system-components.md#icon-buttons) |
| Type switch | [Segmented buttons](../components/system-components.md#segmented-buttons) |
| Amount display | [Amount entry](../components/pocket-components.md#amount-entry) |
| Likely lines | [Line picker](../components/pocket-components.md#line-picker) (chip row + full picker sheet) using [Chips](../components/system-components.md#chips) |
| Options | [Entry options](../components/pocket-components.md#entry-options) |
| Keypad and save key | [Keypad](../components/pocket-components.md#keypad) |
| Account, pot, from/to | [Menus and selects](../components/system-components.md#menus-and-selects), [Pickers](../patterns.md#pickers) |
| Date | [Date and time pickers](../components/system-components.md#date-and-time-pickers) |
| Description, tags | [Text fields](../components/system-components.md#text-fields) |
| Web container | [Dialogs](../components/system-components.md#dialogs) |
| Confirmation | [Snackbars](../components/system-components.md#snackbars) |

## Data

- **Likely lines order** (up to five chips, then *Autre…*): lines due today or overdue and *à valider* first; then lines ranked by use in the last 30 days, weighted to recent use; archived lines never. Income mode uses income lines, transfer mode the savings lines due. The exact ranking is in [Line picker](../components/pocket-components.md#line-picker).
- **Default account**: the line's default, else the global default from Settings ([Account](../../spec/02-concepts.md#account)).
- **Budget month**: the one containing the date, unless *compte pour* applies: set automatically when the transaction is on a dated line and falls within 7 days before that line's due date in the next budget month ([Transaction](../../spec/02-concepts.md#transaction)).
- **Pot payment**: records the expense on the paying account, excluded from *spent*, and creates a pending transfer pot → account for the same amount. If the pot holds less, the pot covers what it has and the rest counts as spending; the screen says so before saving: *La poche Voyage contient 120 €. Les 60 € restants comptent dans ce mois.* ([Pot](../../spec/02-concepts.md#pot)).
- **Amount**: integer cents. The keypad builds the value left to right; two digits after the comma maximum; up to 99 999,99 €.

## States

| State | What shows |
|---|---|
| **Fresh** | `0 €` in pencil, no line selected, caption *Hors plan si aucune ligne n'est choisie*. |
| **Amount typed, no line** | Save allowed: saves as *Hors plan*. |
| **Save with no amount** | Save key shakes horizontally 4dp (spatial.fast), `REJECT` haptic, the amount display shows *Indique un montant* in `error` under it. Zero: *Le montant doit être supérieur à 0*. |
| **No lines yet** (first use, nothing planned) | Chip row replaced by *Aucune ligne pour l'instant. La dépense sera hors plan.* Save works. |
| **Line due today selected** (*Électricité*, automatic off) | Amount pre-filled with 68 € in pencil; saving with the planned amount or a typed one confirms the due item; snackbar becomes *Électricité validée : 71,20 €*. |
| **Pot doesn't hold enough** | Information line above the options (not an error), save allowed. |
| **Date in a closed month** | Information line: *Novembre est clôturé. Cette dépense y sera ajoutée et la différence reportée sur décembre.* Save allowed ([Month close](../../spec/02-concepts.md#month-close)). |
| **Offline (Android)** | Nothing changes before saving. On save: queued locally, Home's number settles from local data, snackbar *Enregistrée sur le téléphone. Envoi dès que possible.* |
| **Offline (web)** | The dialog opens but *Enregistrer* is disabled with *Pas de connexion. Les modifications ne sont pas enregistrées.* above the buttons. |
| **Save error (web, server)** | Dialog stays open with values; inline error *Le serveur ne répond pas. Réessaie dans un moment.* and the button becomes *Réessayer*. |
| **Future month / closed month on Home** | Add always defaults to today, whatever month Home is showing. After saving from a non-current month, Home stays on that month and shows the snackbar instead of the settle animation. |

### Edit mode

Opened from a transaction's detail. Same screen, pre-filled, with:

- title (web) or content description (Android) *Modifier la dépense* / *Modifier le revenu* / *Modifier le virement*;
- the type can change among *Dépense*, *Revenu* and refund; a *Virement*, an *Ajustement* or an *Avant Pocket* entry can't change type (delete it and add the right thing), see [patterns.md](../patterns.md#editing-deleting-and-undo);
- the save key content description *Enregistrer les modifications*;
- back with changes asks once: *Abandonner les modifications ?* ([Leaving unsaved changes](../patterns.md#leaving-unsaved-changes)).

Adjustments and before-Pocket entries are not edited here; they open their own small sheets from the detail (see [activity.md](activity.md#transaction-detail)).

## Interactions

| Target | Gesture | Result |
|---|---|---|
| Digit, comma, `00` | Tap | Appends; `KEYBOARD_TAP`. A second comma or a third decimal is ignored with `REJECT`. |
| Backspace | Tap / long-press | Removes one character / clears the amount (`LONG_PRESS`). |
| Save key | Tap | Saves, `CONFIRM`, key morphs to a check, screen closes back to its origin. |
| Line chip | Tap | Selects (single choice); tap again to deselect. `SEGMENT_TICK`. |
| *Autre…* | Tap | [Line picker](../components/pocket-components.md#line-picker) sheet: search field, lines by group, *Hors plan* at the top. |
| Segmented button | Tap | Switches mode; amount is kept, line selection cleared. |
| Account / date / description / tags chip | Tap | Its picker sheet (Android) or inline field (web). |
| Amount display | Long-press | Paste a copied amount (Android clipboard), parsed in French format. |
| Close `✕` / back | Tap / gesture | Closes. If an amount was typed, asks once (*Abandonner les modifications ?*). Predictive back shrinks the screen toward the FAB. |
| Swipe down on the screen | Gesture | Nothing (avoids accidental dismiss mid-entry). |

**Web keyboard:** digits, `,` and `.` (both become the comma), `Backspace` in the amount field; `Tab` moves amount → line chips (arrow keys move between chips, `Space` selects) → account → date → description → tags → *Enregistrer*. `Enter` anywhere outside the description saves. `Escape` closes (asking once if an amount was typed).

## Motion

- Open from the FAB: container transform (spatial.slow); web: dialog scale from 0.96 and fade ([Transitions](../06-motion-haptics.md#transitions-between-screens)).
- Typing: digits enter from below, backspace leaves upward; keypad keys morph circle → rounded square while pressed ([Smaller moments](../06-motion-haptics.md#smaller-moments)).
- Chip selected: fill and check draw-in.
- Save: key morphs to a check, then the reverse container transform into the FAB and, on Home, [the number settles](../06-motion-haptics.md#the-signature-moment-the-number-settles).
- Reduced motion: container transform becomes a fade; digits appear without movement.

## Accessibility

- Android: the screen announces *Nouvelle dépense* on open (pane title). Focus starts on the amount display, whose label is *Montant : 42 euros 50* (empty: *Montant : aucun*).
- Keypad keys are buttons labelled *1* to *9*, *0*, *virgule*, *double zéro*, *effacer* (long-press action *tout effacer* exposed as a custom action), *Enregistrer*.
- Each line chip label includes its state: *Courses, sélectionnée* / *Électricité, à valider aujourd'hui, 68 euros prévus*.
- The caption *Hors plan si aucune ligne n'est choisie* is read after the chip group.
- Errors are announced as an assertive live region.
- Web: the dialog has `aria-labelledby` the title, focus is trapped, the amount input is `inputmode="decimal"` with `aria-describedby` the error.
- Keypad keys are at least 64dp tall; chips 48dp touch targets even though they render at 32dp.

## Copy

From [09-content.md](../09-content.md): *Dépense*, *Revenu*, *Virement*, *Remboursement*, *Nouvelle dépense*, *Nouveau revenu*, *Nouveau virement*, *Enregistrer*, *Ajouter une description*, *Étiquettes*, *Payé avec la poche…*, *Compte pour novembre*, *Hors plan*, *Indique un montant*, *Le montant doit être supérieur à 0*, *Dépense enregistrée*, *Annuler*, *Enregistrée sur le téléphone. Envoi dès que possible.*, *La poche Voyage contient 120 €. Les 60 € restants comptent dans ce mois.*, *Électricité validée : 71,20 €*, *Abandonner les modifications ?*, *Abandonner*, *Continuer l'édition*, *Pas de connexion. Les modifications ne sont pas enregistrées.*

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *Hors plan si aucune ligne n'est choisie*, *Autre…*, *Autre ligne…*, *De*, *Vers*, *Aujourd'hui* (chip), *Hier*, *Avant-hier*, *Ajouter une étiquette*, *Plus d'options*, *Aucune ligne pour l'instant. La dépense sera hors plan.*, *Novembre est clôturé. Cette dépense y sera ajoutée et la différence reportée sur décembre.*, *Virement enregistré*, *Revenu enregistré*, *Opération modifiée*, *Modifier la dépense*, *Modifier le revenu*, *Modifier le virement*, *Enregistrer les modifications*, *Payer avec cette poche*, *Montant*, keypad labels *virgule*, *double zéro*, *effacer*, *tout effacer*.
