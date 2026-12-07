# Patterns

How Pocket behaves across screens: the flows, the rules behind them, what changes between Android and the web, the edge cases and the exact copy. Components are specified in [components/system-components.md](components/system-components.md) (Material 3) and [components/pocket-components.md](components/pocket-components.md) (Pocket's own); this file links to them and doesn't repeat them. Vocabulary and formulas come from [../spec/02-concepts.md](../spec/02-concepts.md); strings come from [09-content.md](09-content.md).

Conventions in this file:

- French strings are quoted in italics, as in 09-content.md. Apostrophes are typed `'` here as they are in 09; ship them as `’` (see [03-typography.md](03-typography.md#french-typography-details)).
- Every string these patterns use is in [09-content.md](09-content.md#copy-library); flow-specific copy is under [Flow copy](09-content.md#flow-copy).
- "Android" means the Expo app. "Web" means the Next.js app at every width unless a window size class is named (compact, medium, expanded; see [04-layout.md](04-layout.md#web-adaptive)).
- Example amounts and names (_Courses_, _Voyage_, _Sorties_) are illustrations, not data.

---

## Forms and validation

Applies to every form that writes data: Add, transaction edit, line editor, account and pot editors, balance correction, the setup steps, settings, login.

### When to validate

1. **Never before the person has touched a field.** An untouched empty field shows no error, even if it's required.
2. **On leaving a field** (blur on web, focus moving away on Android), once it has been edited: check that field alone.
3. **On submit**: check every field. If any fail, don't submit; move focus to the first invalid field and scroll it into view. On Android, play the `REJECT` haptic.
4. **After an error is shown**, recheck that field on every change, so the error clears the moment the value is fixed. Don't recheck the other fields on each keystroke.
5. **Cross-field rules** (end after start, _De_ and _Vers_ accounts different) are checked on submit and then live, and the error sits on the second field of the pair (_Jusqu'à_, _Vers_).

Validation is client-side first, using the same zod schemas from `packages/shared` as the API. A server rejection that slipped past the client maps back onto the field when the API names it; otherwise it shows as a form-level message (see [Saving states](#saving-states)).

### Inline errors

- Errors use the M3 text field's error state: `error` color on the outline or indicator and the supporting text, plus the `error` icon as trailing icon. See [components/system-components.md#text-fields](components/system-components.md#text-fields).
- The error text replaces the helper text in the same place; the field doesn't grow or jump. If the field had no helper text, the supporting-text line is reserved only once an error appears, and the layout shift is animated with `spring.spatial.default` (or instant with reduced motion).
- Error text says what to do, in the copy from [09-content.md](09-content.md#errors): _Indique un montant_, _Le montant doit être supérieur à 0_, _Donne un nom à cette ligne_, _Choisis un jour entre 1 et 31_, _La fin doit être après le début_.
- Error color is only for the form error. An amount is never colored red, even an invalid one: the field's outline and message carry the state.
- Non-field rules that aren't errors (a pot doesn't hold enough, a move takes a line over its plan) are shown as neutral helper text in `onSurfaceVariant`, never in error color.

### Required and optional fields

- Most Pocket forms have one or two required fields (an amount, a name). Required fields carry no marker.
- Optional fields say so in their label: _Description (facultatif)_. No asterisks.
- Fields that are optional _and_ rarely used sit behind _Plus d'options_ (a text button that expands the rest of the form in place, `expand_more` / `expand_less`). The line editor uses it for start and end month, rollover, default account and the automatic flag; setup's line step uses the same.

### The save button

- The primary button (_Enregistrer_, _Continuer_, _Valider_) **stays enabled** when fields are invalid. Tapping it runs validation and shows what's missing. A disabled button doesn't say why it's disabled.
- Two exceptions, where disabled is the honest state:
  - an **edit** form with no changes yet: _Enregistrer_ is disabled until something differs from the saved values (and disabled again if the changes are reverted by hand);
  - the **web offline**: every button that writes is disabled, with the offline banner explaining why (see [Offline and sync](#offline-and-sync)).
- While a save is in progress the button ignores further taps (no double submit). See [Saving states](#saving-states).

### Keyboard and IME

**Android**

- Forms pad themselves by the IME inset (`imePadding`) so the focused field and the primary action stay visible above the keyboard. The primary button of a sheet sits at the sheet's bottom and rides above the keyboard.
- Each single-line field sets its IME action: _Suivant_ moves to the next field; the last field uses _Terminé_, which closes the keyboard and **does not submit**. Submitting is always an explicit tap, so a stray keyboard tap can't save a half-typed form.
- Field types set the right keyboard: amounts `decimal-pad`, day of month `number-pad`, names `sentences` capitalization, descriptions `sentences` with autocorrect on, tags `none` capitalization with autocorrect off, password `visible-password` off with the platform's autofill hint.
- The Add screen doesn't use the system keyboard for the amount: it uses the [Keypad](components/pocket-components.md#keypad). The system keyboard appears only when Description or Étiquettes is focused, and the keypad slides away while it does.

**Web**

- Enter in a single-line field submits the form (native `<form>` behavior). Enter in a multi-line description inserts a line break.
- `inputmode="decimal"` on amount fields, `inputmode="numeric"` on day fields, `autocomplete` set on login fields, `autocomplete="off"` elsewhere so the browser doesn't offer old amounts.
- Tab order follows the visual order; the primary button is last.

### Amounts outside Add

Everywhere except the Add screen (transaction edit, line amounts, overrides, balances, targets, the _Valider_ sheet, setup), an amount is an M3 text field:

- outlined on web, filled on Android (per [components/system-components.md#text-fields](components/system-components.md#text-fields));
- label is what the amount is (_Montant_, _Montant prévu_, _Solde affiché par ta banque_, _Objectif_), suffix `€` inside the field;
- typed with tabular figures in `amount.body`; left aligned like any field value;
- on blur, the value is reformatted to French display (`1234.5` becomes `1 234,50`); the cursor position is not touched while typing;
- the field accepts a sign only where the value can be negative: an account's starting balance and _Solde affiché par ta banque_ (an overdrawn current account). Everywhere else the transaction type carries the direction and a `-` is rejected with _Le montant doit être supérieur à 0_.

### Parsing French numbers

One parser in `packages/shared` (next to the money helpers), used by every amount field on both apps and by search. It returns integer cents or a reason.

| Input                   | Result  | Rule                                                                                                                                 |
| ----------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `12`                    | 1 200   | Whole euros                                                                                                                          |
| `12,4`                  | 1 240   | One decimal digit means tenths                                                                                                       |
| `12,40` / `12.40`       | 1 240   | Comma **or** dot as the decimal separator                                                                                            |
| `1 234,56`              | 123 456 | Spaces (regular, U+00A0, U+202F) are ignored                                                                                         |
| `1.234,56` / `1,234.56` | 123 456 | With two different separators, the last one is the decimal separator; the other must group digits by three                           |
| `1234,567`              | error   | _Deux chiffres après la virgule au maximum_                                                                                          |
| `1.234`                 | error   | A single separator followed by three digits is ambiguous (thousands or decimals?); refused with the same message rather than guessed |
| `12 €` / `€12`          | 1 200   | Currency sign ignored                                                                                                                |
| `−48` / `-48`           | −4 800  | Only where the field allows a sign; both minus characters accepted                                                                   |
| `0` / `0,00`            | error   | _Le montant doit être supérieur à 0_ (except balances, where zero is valid)                                                          |
| `abc`, `12,4,5`         | error   | _Indique un montant_                                                                                                                 |
| above 999 999,99        | error   | _Montant trop élevé_                                                                                                                 |

Why refuse `1.234` instead of guessing: Pocket is _exact_ ([01-direction.md](01-direction.md#personality)); a silent misreading by a factor of 1 000 is worse than one extra keystroke.

### Saving states

Two families of save:

**Local-first (Android only):** creating, editing and deleting transactions, _Valider_ on due items, _C'est fait_ on pending transfers, and assigning a line in the weekly check-in. These write to the phone's queue and return immediately; there is no loading state. Sending happens in the background (see [Offline and sync](#offline-and-sync)).

**Server saves (everything on the web, and the rest on Android):** plan, accounts, pots, settings, month close, setup.

1. On tap, the button ignores further taps and the form's fields become read-only (not visually disabled; they keep their values legible).
2. If the save takes more than 300 ms, the button's label is replaced by an inline `LoadingIndicator` of the label's height, keeping the button's width ([components/system-components.md#progress-and-loading](components/system-components.md#progress-and-loading)).
3. On success: the form closes (sheet dismisses, screen pops, web detail pane shows the saved item) with the confirmation snackbar named in the relevant pattern, if any. Plain edits have no snackbar: the changed row is the confirmation.
4. On failure: the form stays open with every value intact, fields become editable again, and a message appears at the top of the form (Android: below the top app bar; web: above the first field): _Le serveur ne répond pas. Réessaie dans un moment._ with _Réessayer_. A validation error from the server goes on its field instead.
5. On a 401 the session has expired: see [Authentication](#authentication). The form's values survive the re-login and the save is retried after it.

**Accessibility.** Errors are announced when they appear (Android: the field's error semantics; web: `aria-invalid` plus `aria-describedby` on the supporting text, and on submit a polite live region reads _2 champs à corriger_ before focus moves). The saving state is announced once (_Enregistrement…_) via the button's state description; success is announced by the snackbar or by the screen change.

---

## Adding an expense

The most frequent task in Pocket, and principle 1 of the vision: under five seconds from intent to saved. Uses [Amount entry](components/pocket-components.md#amount-entry), [Keypad](components/pocket-components.md#keypad), [Line picker](components/pocket-components.md#line-picker) and [Entry options](components/pocket-components.md#entry-options).

### The five-second flow

```
 tap FAB / shortcut / notification
        │  ≤ 300 ms to a keypad that accepts input
        ▼
 ┌──────────────────────────────────┐
 │ ✕   [Dépense|Revenu|Virement]    │  close, type switch (segmented)
 │             12,40 €              │  amount (amount.entry)
 │ [Courses] [Essence] [Café]       │  likely lines (chips)
 │ [Sorties] [Pharmacie] [Autre…]   │
 │ [Aujourd'hui] [Compte courant]   │  entry options (compact chips)
 │ ( 1 ) ( 2 ) ( 3 ) ( ⌫ )          │  keypad, 4 columns
 │ ( 4 ) ( 5 ) ( 6 ) (   )          │
 │ ( 7 ) ( 8 ) ( 9 ) ( ✓ )          │  save key spans three rows,
 │ ( , ) ( 0 ) ( 00) (   )          │  bottom right
 └──────────────────────────────────┘
        │ type 3–4 keys (~1.5 s), tap a chip (~1 s), tap ✓ (~0.5 s)
        ▼
 back on Home: the number settles (< 700 ms, not counted)
```

| Step      | What happens                                                                                                                                                                                                                                                                                                                  | Time budget                                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1. Open   | FAB (Android), _Ajouter_ in the sidebar or rail (web), the launcher shortcut, or the daily reminder notification. Android: container transform from the FAB (`spring.spatial.slow`), but the keypad **accepts input from the first frame**; keys typed during the transform are not lost.                                     | ≤ 300 ms warm; ≤ 1.5 s from a cold start via the shortcut |
| 2. Amount | The amount area is focused and empty (`0` in pencil as a placeholder, `,00 €` hidden). Digits fill from the left like a calculator display: `1`, `12`, `12,`, `12,4`, `12,40`. A third decimal digit is refused (`REJECT` haptic, nothing changes). Backspace removes one character; long-press clears (`LONG_PRESS` haptic). | ~1.5 s                                                    |
| 3. Line   | Tap one of the likely-line chips. The chip fills and shows a check; the line's name replaces _Hors plan_ under the amount. Tapping the selected chip again deselects it. _Autre…_ (web: _Autre ligne…_) opens the [Line picker](components/pocket-components.md#line-picker) in a sheet.                                      | ~1 s                                                      |
| 4. Save   | Tap the save key (`check`, content description _Enregistrer_). `CONFIRM` haptic, the key morphs to a check, the screen closes.                                                                                                                                                                                                | ~0.5 s                                                    |

The chip **selects**, it doesn't save. A mistaken chip is fixed by tapping another one before saving; a save-on-chip design would turn every mis-tap into an edit.

### Likely lines

- For type _Dépense_: spending lines and bill lines, ranked by how many expenses were logged on them in the last 60 days, ties broken by most recent use. Weekly lines rank the same way.
- Up to five chips in two rows, then _Autre…_ as the last chip. Each chip: the group's 24dp avatar and the line name, truncated after one line ([components/system-components.md#chips](components/system-components.md#chips)).
- The order is **recomputed once a day** (first open of the day), not after each save, so chips don't move under the thumb between two expenses.
- A line's own default account doesn't affect ranking.
- In the first weeks, before there's history, chips are the spending lines in Plan order.
- Archived lines never appear. Lines whose plan for this month is zero still appear if used recently (they may have been moved to zero on purpose; the person can still log on them).

### Defaults

| Field                   | Default                              | Changes when                                                                                                                                                                |
| ----------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type                    | _Dépense_                            | The type switch at the top; _Remboursement_ is a switch in the expense's options                                                                                            |
| Date                    | Today (_Aujourd'hui_)                | Changed in Entry options; future dates are not selectable (a future expense is a plan: use a one-off line)                                                                  |
| Account                 | The global _Compte par défaut_       | A selected line has its own default account: the account follows the line. If the person picked an account by hand first, their pick wins and the line doesn't override it. |
| Line                    | none (_Hors plan_)                   | A chip or the Line picker                                                                                                                                                   |
| Description, Étiquettes | empty                                | Entry options                                                                                                                                                               |
| Paid from a pot         | off                                  | Entry options, _Payé avec la poche…_                                                                                                                                        |
| _Compte pour_           | the budget month containing the date | Set automatically by the counts-for rule, or by hand                                                                                                                        |

### Switching type

The type is a native segmented button at the top of Add with three segments, _Dépense_, _Revenu_, _Virement_ ([components/system-components.md#segmented-buttons](components/system-components.md#segmented-buttons), [components/pocket-components.md#entry-options](components/pocket-components.md#entry-options)). _Remboursement_ is not a fourth segment: four French labels don't fit a 328dp row, and a refund is an expense in reverse on the same line, so it is a switch (`undo`) in the expense's options. When it's on, it shows as an extra chip in the options row, so it's never set silently.

Switching type keeps the amount and date; it resets the line if the line doesn't fit the new type.

| Type            | Line chips show                                                                   | Account fields                                                        | Notes                                                                              |
| --------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| _Dépense_       | Likely spending and bill lines                                                    | _Compte_                                                              | Default                                                                            |
| _Revenu_        | Income lines, those **due this month and not settled first**, then others         | _Compte_ (follows the line's default)                                 | Counts-for suggestion applies. Income with no line still counts.                   |
| _Remboursement_ | Spending lines, ranked like _Dépense_                                             | _Compte_                                                              | Lowers the line's spending. With no line, it lowers _Hors plan_ spending.          |
| _Virement_      | Savings lines not yet settled this month (a transfer into their pot settles them) | _De_ and _Vers_ replace _Compte_. _Vers_ lists accounts **and** pots. | No line is needed. _De_ and _Vers_ must differ: _Choisis deux comptes différents_. |

The Add screen's content description follows the type: _Nouvelle dépense_, _Nouveau revenu_, _Nouveau virement_, _Nouveau remboursement_.

Adjustments are not created from Add; they come from _Corriger le solde_ on an account.

### Paid from a pot

For an expense paid by card but meant to come out of a pot (the holiday paid from _Voyage_). See [Pots and pending transfers](#pots-and-pending-transfers) for what happens next.

1. In Entry options, tap _Payé avec la poche…_. A sheet (Android) or menu (web) lists pots with their available amount (balance minus anything already _à reprendre_).
2. Pick a pot. The option now reads _Payé avec la poche Voyage_, with the pot's pocket-shaped avatar.
3. Under the amount, a pencil line says what will happen: _180 € à reprendre de la poche Voyage_ (the existing glossary string, with the amount live as you type).
4. **Shortfall**: if the amount is above what the pot has available, the line becomes the information string _La poche Voyage contient 120 €. Les 60 € restants comptent dans ce mois._ It is information, in `onSurfaceVariant`, not an error; saving is allowed.
5. Save. Pocket records the expense on the paying account, marked as paid from the pot for the covered part, and creates a pending transfer pot → paying account for the covered amount.

The line chip is still useful here (the holiday on _Vacances_): the line's spending shows it, but the part covered by the pot doesn't reduce _Reste à dépenser_.

### Counts-for suggestion

The counts-for rule ([../spec/02-concepts.md#transaction](../spec/02-concepts.md#transaction)): a transaction on a dated line that falls within 7 days before that line's due date in the next budget month counts for that next month.

- As soon as the selected line and date meet the rule, Entry options shows an extra chip with `event_repeat`: _Compte pour décembre_. It appears with `spring.effects.default`; no dialog, no confirmation.
- Tapping it opens a two-item menu: the two candidate months (_Compte pour novembre_, _Compte pour décembre_). Only the containing month and the suggested one are offered from Add; any other month is set from the edit screen.
- If the person changes the date or line so the rule no longer applies, the chip disappears and the month falls back to the containing month, unless they had set it by hand (a manual choice stays until they change it).
- The same chip appears on the transaction row afterwards ([Transaction row](components/pocket-components.md#transaction-row)).

### Offline

Saving on Android never needs a connection. The expense goes into the phone's queue, Home and Activity include it at once, and the row carries the pending marker until it's sent. The first time something is queued while offline, the snackbar _Enregistrée sur le téléphone. Envoi dès que possible._ shows, on Home too; later saves in the same offline period are silent (the [Sync status](components/pocket-components.md#sync-status) shows the count). See [Offline and sync](#offline-and-sync).

The web doesn't have this path: offline, _Ajouter_ is disabled (see [Offline and sync](#offline-and-sync)).

### After saving

| Opened from                            | After save                                                                                                                                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home (FAB)                             | Add collapses into the FAB, Home plays [the number settles](06-motion-haptics.md#the-signature-moment-the-number-settles). **No snackbar.** Undo is available by deleting the transaction from Activity. |
| Activity, Plan, Comptes, a line detail | Add collapses into the FAB; snackbar _Dépense enregistrée_ with _Annuler_ (8 s). In Activity the new row appears in its day, under its day header.                                                       |
| Launcher shortcut or notification      | Add opens on top of Home, so saving lands on Home and plays the settle. Back without saving also lands on Home.                                                                                          |
| Web, any page                          | The dialog closes; snackbar _Dépense enregistrée_ with _Annuler_, except when the page underneath is Home, which settles like Android.                                                                   |

For other types the snackbar names the type: _Revenu enregistré_, _Virement enregistré_, _Remboursement enregistré_.

Saving keeps nothing on Add. The next open starts empty with fresh defaults; no "add another" loop.

### Validation

- Save with no amount or `0`: `REJECT` haptic, the amount area shows the error state and _Indique un montant_ below it, TalkBack announces it. Nothing else is required.
- _Virement_ with the same account on both sides: _Choisis deux comptes différents_ on _Vers_.
- Too many digits are prevented by the keypad rather than reported (six digits before the comma; the seventh is refused with `REJECT`).
- Leaving Add with an amount typed or an option changed asks first: see [Leaving unsaved changes](#leaving-unsaved-changes).

### Web differences

- Expanded and medium: Add is a dialog (scales from 0.96 and fades, `spring.spatial.default`). Compact: a full-screen dialog, same as Android's layout.
- With a fine pointer and a physical keyboard, the on-screen keypad is hidden; the amount area is a real input in `amount.entry` style that takes digits, `,` and `.` (both become the decimal comma), Backspace, and Enter to save. With a coarse pointer or at compact width, the keypad shows.
- Focus starts in the amount. Tab order: type switch, amount, line chips, _Autre…_, entry options, _Enregistrer_.

### Accessibility

- The amount area is announced as _Montant, 12 euros 40_ (not "12 virgule 40"). Each key has a label (_Virgule_, _Effacer_; long-press action _Tout effacer_).
- The line chips are a single-select group; selection is announced (_Courses, sélectionnée_).
- After saving on Home, a polite announcement reads the new figure: _Reste à dépenser : 412 euros 30_ (Home's live region, see [Hero amount](components/pocket-components.md#hero-amount)).

---

## Editing, deleting and undo

### Opening a transaction

- **Android**: tap a [Transaction row](components/pocket-components.md#transaction-row) anywhere (Activity, line detail, account history, search results) to push the transaction screen. It's a full screen, not a sheet: it has up to nine fields and the keyboard needs the room. Top app bar: `close`, the type as title (_Dépense_), `delete` as an action, and _Enregistrer_ as a text button (disabled until a change, see [Forms and validation](#the-save-button)).
- **Web**: the transaction opens in the detail pane at expanded width and up, or as its own page below that. See [List-detail on web](#list-detail-on-web).
- There is no read-only view mode: the screen is the form.

Fields, in order: _Montant_, type (menu), _Ligne_, _Date_, _Compte_ (or _De_ / _Vers_), _Description (facultatif)_, _Étiquettes_, _Compte pour_, _Payé avec la poche…_. Fields that don't apply to the type are absent, not disabled.

Rules:

- Type can switch among _Dépense_, _Revenu_ and _Remboursement_. A _Virement_ or an _Ajustement_ can't change type (delete it and add the right thing). An _Avant Pocket_ entry can change only its amount and line.
- An entry that logged itself (automatic line) edits like any other. Changing its amount doesn't change the line's plan.
- A transaction still in the Android queue can be edited; the edit replaces the queued operation rather than adding another.

### Deleting

Three ways in, one result:

| Where                          | How                                                                      |
| ------------------------------ | ------------------------------------------------------------------------ |
| Transaction screen (both apps) | `delete` in the top app bar (Android) or the detail pane's toolbar (web) |
| Activity row, Android          | Swipe from the end edge towards the start (right to left)                |
| Activity row, web              | `more_vert` on the row (visible on hover and focus) → _Supprimer_        |

No confirmation dialog. The row collapses (`spring.spatial.default` height, `spring.effects.fast` fade) and the snackbar shows _Dépense supprimée_ with _Annuler_. For other types: _Opération supprimée_.

**Swipe to delete (Android)**

- Only end-to-start. Start-to-end does nothing: the left edge is the back gesture's territory, and one direction is easier to learn.
- The row follows the finger; behind it, `surfaceContainerHighest` with the `delete` icon in `onSurfaceVariant` at the trailing edge. No red.
- Threshold at 40% of the row's width: past it, the icon scales to 1.2 with `GESTURE_THRESHOLD_ACTIVATE`; back under, `GESTURE_THRESHOLD_DEACTIVATE`. Release past the threshold deletes; release before springs back.
- Swipe is available in Activity, search results and account history. Not on Home (rows there summarise lines, not transactions) and not on due or pending rows (those have their own actions).
- Accessibility: every swipeable row exposes a custom action _Supprimer_, so TalkBack and switch users never need the gesture.

**Deleting an automatic entry.** If the deleted transaction was logged by an automatic line, that occurrence doesn't get logged again silently. It comes back as _À valider_ on its line (still counting at the planned amount), so a wrongly logged rent can be re-entered with the right amount or skipped with _Pas ce mois-ci_.

**Deleting a paid-from-pot expense** also removes its pending transfer if not yet done. If the transfer was already marked _C'est fait_, the transfer stays (it happened at the bank) and only the expense goes.

### Undo

- The snackbar stays 8 seconds, or longer if Android's _Time to take action_ accessibility setting or a screen reader asks for it ([components/system-components.md#snackbars](components/system-components.md#snackbars)). It never auto-dismisses while focused.
- One snackbar at a time. A second deletion replaces the first snackbar; the first deletion stands.
- _Annuler_ restores the transaction exactly (same id, same values), the row expands back in place, and nothing else is shown.
- Undo is a soft delete on the server: the delete is sent at once (so the web sees it) and _Annuler_ sends a restore. Soft-deleted rows are purged later by the server; that's the builder's call.
- Edits have no undo. The person made the edit on purpose and can edit again.

**Undo across the offline queue (Android)**

| State of the deleted transaction | _Annuler_ does                                                               |
| -------------------------------- | ---------------------------------------------------------------------------- |
| Created offline, not yet sent    | Removes both the create and the delete from the queue. Nothing is ever sent. |
| Sent, deletion still queued      | Removes the delete from the queue.                                           |
| Sent, deletion already sent      | Queues a restore.                                                            |

If the restore fails because the server already purged the row (unlikely within seconds), the failure is shown like any sync failure.

### Editing in a closed month

Transactions in a closed month stay editable: corrections and late receipts really happened, and balances must stay right ([../spec/02-concepts.md#month-close](../spec/02-concepts.md#month-close)).

1. Opening a transaction whose month is closed shows a note above the first field, `info` icon, `bodyMedium`, `onSurfaceVariant`: _Novembre est clôturé. La différence sera reportée sur décembre._
2. Saving recalculates the closed month's actual figures. The difference with its snapshot shows on that month as _Modifié après clôture : −12 €_ (`labelSmall`, `edit_calendar`).
3. The same difference is carried into the current open month as a carried entry: Home's figures move, and the month's Activity shows a row _Report de novembre_ with the amount, which can be opened but not edited (it follows the closed month).
4. The leftover choice made at close is not redone.

The same applies to deleting, adding a late transaction dated in a closed month, changing a date across the boundary, and changing _Compte pour_ into or out of a closed month. When the edit moves money between two closed months, each shows its own _Modifié après clôture_; the net goes to the open month.

---

## Leaving unsaved changes

Applies to every form: Add, the transaction screen, line, group, account and pot editors, the move-money sheet, settings forms, and the steps of setup and month close.

### Rules

- A form **has changes** when at least one value differs from its starting value. Typing then deleting back to the original is no change. On Add, the starting values are the defaults, so an amount other than empty or any changed option counts.
- No changes: leaving is immediate, with the normal back animation. No dialog.
- Changes: leaving asks once, with the dialog from [09-content.md](09-content.md#confirmation-dialogs): title _Abandonner les modifications ?_, no body, buttons _Abandonner_ and _Continuer l'édition_.
- _Continuer l'édition_ is the default (focused) button and the result of dismissing the dialog (scrim tap, back).
- The dialog never appears after a successful save, or when leaving is caused by the app (session expiry keeps the values; see [Authentication](#authentication)).
- Setup and month close write nothing until their step's _Continuer_ or final button, so leaving them follows the same rule per step. Setup's finished steps are already saved and are never lost.

### Android: predictive back

Predictive back must be on (`predictiveBackGestureEnabled: true`; see [06-motion-haptics.md](06-motion-haptics.md#transitions-between-screens)).

- **No changes**: the screen shrinks and follows the gesture (system preview); releasing commits, cancelling springs back.
- **Changes**: the form registers a back handler, so the system shows no preview. Releasing the gesture opens the dialog. The same happens for the `close` / `arrow_back` button in the top app bar.
- **Bottom sheets with a form** (Valider, move money, line editor on Android): with changes, dragging the sheet down or tapping the scrim doesn't dismiss; the sheet springs back and the dialog opens. Without changes, the sheet dismisses normally.

### Web

- In-app navigation (sidebar, a link, another row in list-detail, closing a dialog with Escape) is intercepted with the same dialog.
- Closing the tab or reloading uses the browser's own `beforeunload` prompt, only when there are changes. Its text can't be customised.
- Browser back is treated like in-app navigation.

### Accessibility

The dialog moves focus to _Continuer l'édition_. On close, focus returns to the control that triggered the leave (or to the field that had focus if the person chose to continue).

---

## Empty, loading and error states

### Loading

Thresholds from [06-motion-haptics.md](06-motion-haptics.md#loading):

| Wait                 | Show                                                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| Under 300 ms         | Nothing. The previous content stays, or the page is blank for that moment.                                 |
| 300 ms to 2 s        | Lists: skeleton rows. Whole screens with no structure yet: `LoadingIndicator`.                             |
| Over 2 s, or unknown | `LoadingIndicator` plus one line saying what's happening (_Synchronisation…_, _Préparation de l'export…_). |

### Skeleton rules

- Skeletons are static `surfaceContainerHigh` blocks shaped like the real component: for a [Transaction row](components/pocket-components.md#transaction-row), a 40dp circle, two text bars (60% and 35% of the text width, `corner.full`) and a right-aligned amount bar. Never shimmer, never pulse.
- Show as many skeleton rows as fit the viewport, at most eight.
- **Never skeleton a number with a fake value.** The hero never shows `0,00 €` while loading: it shows a block the height of `amount.hero` and the label _Reste à dépenser_ above it. A wrong number for 400 ms is worse than no number.
- On Android, if cached data exists, **show the cache, not a skeleton**, and refresh in place. Skeletons appear only on a first load with nothing cached (just after login).
- Day headers, section titles and the top app bar are real from the first frame; only the data is skeleton.

### Empty states

Use the [Empty state](components/pocket-components.md#empty-state) component: one 40dp Material Symbol in `onSurfaceVariant`, a `headlineSmall` sentence, and at most one action. Copy from [09-content.md](09-content.md#empty-states). Placement: `space.12` from the top of the region, centered, inside the region that is empty (a section of Home, not the whole screen).

| Kind                   | Example                                                    | Rule                                                                                                 |
| ---------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Nothing exists yet     | Home before setup, Accounts with no pots                   | Invite the one action that fills it (_Commencer_, _Créer une poche_)                                 |
| Nothing in this period | Activity for a month with no operations                    | Action to add (_Ajouter une dépense_); only in the current month. Past months say the headline only. |
| Filtered to nothing    | Search with no results                                     | Offer to clear (_Effacer la recherche_)                                                              |
| Done, nothing left     | _Tout est passé ce mois-ci_                                | No action; it's a good state, said plainly                                                           |
| Not available yet      | _Les rapports apparaissent après ton premier mois clôturé_ | No action                                                                                            |

Home before setup uses the 96dp outlined pocket shape instead of a symbol ([05-shape-elevation.md](05-shape-elevation.md#the-pocket-shape)).

### Errors

| Kind                                        | Shown as                                                                                                                        | Copy                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| A field is invalid                          | Inline on the field                                                                                                             | See [Forms and validation](#inline-errors)                         |
| A save failed                               | Message at the top of the form, values kept                                                                                     | _Le serveur ne répond pas. Réessaie dans un moment._ + _Réessayer_ |
| One section of a page failed to load        | Inside that section, replacing its content: `sync_problem` 24dp, one line, _Réessayer_ text button. The rest of the page works. | _Impossible de charger cette partie._                              |
| Whole screen failed, nothing cached         | Empty state with `cloud_off`                                                                                                    | _Le serveur ne répond pas. Réessaie dans un moment._ + _Réessayer_ |
| Whole screen failed, cache exists (Android) | The cached screen, plus [Sync status](components/pocket-components.md#sync-status)                                              | none on the screen itself                                          |
| Web offline                                 | Banner under the top of the page                                                                                                | _Pas de connexion. Les modifications ne sont pas enregistrées._    |
| Session expired                             | See [Authentication](#authentication)                                                                                           | _Ta session a expiré. Reconnecte-toi._                             |

Rules:

- **Errors never replace data that's still valid.** Stale data with a note beats an error screen.
- **Retry**: background work (sync, refresh) retries by itself with backoff; anything the person started gets a _Réessayer_ button. After _Réessayer_, the button shows the loading state; a second failure shows the same message again (no escalating copy).
- Pull to refresh ([components/system-components.md#pull-to-refresh](components/system-components.md#pull-to-refresh)) on Home, Activity and Comptes on Android triggers a sync and a refetch. The web has no pull to refresh; data refetches when the tab regains focus.
- Error icons (`warning`, `error`, `sync_problem`) never sit next to an amount.

### Accessibility

Loading regions set `aria-busy` (web) or a _Chargement_ state description (Android) instead of announcing every skeleton. An empty state's headline is a heading. Errors that appear without user action (a section failing) are announced politely, once.

---

## Offline and sync

### Android: the queue

The phone keeps two things: a **cache** of what it last received (current and previous 12 budget months, the plan, accounts, pots) and a **queue** of operations it hasn't sent.

What can be done offline:

| Offline on Android |                                                                                                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Works, queued      | Add any transaction; edit and delete transactions; _Valider_ a due item; _C'est fait_ on a pending transfer; assign a line to an unplanned expense in the weekly check-in; undo any of these |
| Works, read-only   | Home, Activity, search (on cached months), Plan, Comptes, Les mois à venir                                                                                                                   |
| Needs a connection | Plan and line edits, move money, accounts and pots edits, _Corriger le solde_, month close and reopen, setup, settings, export, log in                                                       |

Actions that need a connection are shown but disabled offline, and a single line explains it where the action would be: _Disponible en ligne_ (Android: supporting text in the sheet or a tooltip-like line under the disabled button; never a dialog).

**Optimistic figures.** Home, line progress and account balances include queued operations, computed on the phone with the same formulas as the server (see [Decisions](#decisions)). The number settles offline exactly as online.

**When it sends.** After each queued save (if online), when connectivity returns, when the app comes to the foreground, and on pull to refresh. Operations are sent in order, one batch per sync, each with a client-generated id so a resend is never a duplicate.

**Retries.** Network failures retry with backoff (about 5 s, 30 s, 2 min) and then wait for the next trigger. They don't count as failures: the status stays _hors ligne_ or _en attente_. A **rejection** by the server (validation, a deleted account) is a failure: that operation stops, the others continue.

### Pending markers on rows

- A transaction that isn't on the server yet shows `sync` at 18dp after its meta line (date, account), in `onSurfaceVariant`, content description _Pas encore envoyée_. See [Transaction row](components/pocket-components.md#transaction-row).
- A failed operation shows `sync_problem` instead, with _Pas envoyée_. Tapping the row opens it with a note at the top: the server's reason in plain words, and the actions _Réessayer_ and _Supprimer_.
- An unsent transaction is still **real**: ink, upright, solid. It is never dashed or pencil, which would mean planned. Unsent is a delivery state, not a kind of money.

### Sync status

The [Sync status](components/pocket-components.md#sync-status) component shows only when there's something to say. Android: in Home's and Activity's top app bar. Web: at the bottom of the sidebar (expanded) or the top of the page (compact, medium).

| State                   | Icon                                         | Text                                                 | Tap                                 |
| ----------------------- | -------------------------------------------- | ---------------------------------------------------- | ----------------------------------- |
| All sent, online        | none (hidden)                                |                                                      |                                     |
| Offline, nothing queued | `cloud_off`                                  | _Pas de connexion_                                   | Sheet explaining what works offline |
| Offline, queued         | `cloud_off`                                  | _Pas de connexion, 2 opérations pas encore envoyées_ | Sheet listing queued operations     |
| Sending                 | `sync` (rotating, stops with reduced motion) | _Synchronisation…_                                   |                                     |
| Failed                  | `sync_problem`                               | _3 opérations n'ont pas pu être envoyées._           | Sheet listing failures, _Réessayer_ |

Failures use `error` color on the icon only; the text stays `onSurface`. There's no notification for sync state.

### Conflicts

Pocket has one user and two devices, so conflicts are rare and **last write wins**, per record, by the time the server receives the write.

- An offline edit sent after the same transaction was changed on the web replaces the web change. The transaction screen then shows a note, `info` icon: _Modifiée ailleurs, puis remplacée par cette version._ The note stays until the transaction is next edited.
- An offline edit to a transaction deleted on the web restores it with the edit (the later write wins), with the same note.
- An offline delete of a transaction edited on the web deletes it.
- An expense queued on a line that was archived meanwhile is accepted (archived lines keep history). On a line that was deleted, it's accepted as _Hors plan_, with the note _Sa ligne a été supprimée entre-temps._
- An expense queued for a month that was closed meanwhile is a late transaction: it's accepted and handled by _Modifié après clôture_ (see [Month close](#month-close)).

### Web: online only

- When the browser goes offline (or the API stops answering for more than 10 s), a banner appears at the top of the content: _Pas de connexion. Les modifications ne sont pas enregistrées._ `cloud_off` icon, `surfaceContainerHigh`, not dismissable, gone automatically when back online.
- The page keeps showing what it has. Every control that writes is disabled: _Ajouter_, _Enregistrer_, _Valider_, _C'est fait_, row menus' write actions. Forms already open keep their typed values so they can be saved when the connection returns.
- Nothing is queued on the web. That's deliberate: two queues on two devices is how conflicts start.

### Session expiry

Covered in [Authentication](#authentication). The queue is never dropped by an expired session.

### Accessibility

Sync status changes are announced politely only on transitions to _Pas de connexion_ and to failure, not on each send. The pending marker's content description is part of the row's description: _Café, 3 euros 20, Compte courant, pas encore envoyée_.

---

## Confirmations and destructive actions

**Prefer undo.** A dialog interrupts every time to protect against a rare mistake; undo costs nothing when there's no mistake. Pocket confirms only when undo can't fully restore the state, or when the consequence is far from where the person is looking.

| Action                                | Pattern                                                                                                                                          | Copy                                                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Delete a transaction                  | Undo snackbar                                                                                                                                    | _Dépense supprimée_ / _Opération supprimée_                                                                                                           |
| _Valider_ a due item                  | Undo snackbar                                                                                                                                    | _Électricité validée : 71,20 €_                                                                                                                       |
| _C'est fait_ on a pending transfer    | Undo snackbar                                                                                                                                    | _Virement noté_                                                                                                                                       |
| _Corriger le solde_                   | Undo snackbar                                                                                                                                    | _Solde corrigé : ajustement de −12,40 €_                                                                                                              |
| Move money between lines              | Undo snackbar                                                                                                                                    | _20 € pris sur Cadeaux pour Sorties_                                                                                                                  |
| Skip an occurrence (_Pas ce mois-ci_) | Undo snackbar                                                                                                                                    | _Électricité : pas ce mois-ci_                                                                                                                        |
| Archive a line                        | Undo snackbar                                                                                                                                    | _Ligne archivée_                                                                                                                                      |
| Archive an account                    | Undo snackbar                                                                                                                                    | _Compte archivé_                                                                                                                                      |
| Delete a line with no transactions    | Undo snackbar                                                                                                                                    | _Ligne supprimée_                                                                                                                                     |
| Delete a line with history            | Dialog, archive offered first                                                                                                                    | 09: _Supprimer « Courses » ?_                                                                                                                         |
| Delete an account                     | Dialog; only possible with no operations                                                                                                         | 09: _Supprimer « Livret A » ?_                                                                                                                        |
| Delete a group                        | Only when it has no lines (archived included). Undo snackbar. Otherwise the menu item is disabled with _Déplace ou supprime ses lignes d'abord._ | _Groupe supprimé_                                                                                                                                     |
| Delete a pot                          | Only when its balance is zero and nothing is _à reprendre_; undo snackbar. Otherwise disabled with _Vide la poche d'abord._                      | _Poche supprimée_                                                                                                                                     |
| Delete a tag                          | Removes it from all its operations; undo snackbar                                                                                                | _Étiquette supprimée_                                                                                                                                 |
| Remove a month override               | Undo snackbar                                                                                                                                    | _Montant de décembre retiré_                                                                                                                          |
| Change the month start day            | Dialog: the current month keeps its dates, the next one is the transition month                                                                  | _Changer le début du mois ?_ / _Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er._ / _Changer_, _Annuler_ |
| Close a month                         | The flow's final button is the confirmation; no extra dialog                                                                                     | _Clôturer novembre_                                                                                                                                   |
| Reopen a month                        | Dialog                                                                                                                                           | 09: _Rouvrir juillet ?_                                                                                                                               |
| Log out                               | Immediate, unless operations are unsent: then the 09 dialog                                                                                      | _2 opérations ne sont pas encore envoyées_                                                                                                            |

### Archive versus delete

- **Archive** is the normal way to stop something. It keeps history, can be undone at any time with _Désarchiver_, and is the action offered first in menus. Archived lines and accounts are listed under a collapsed _Archivées_ / _Archivés_ section at the bottom of Plan and Comptes.
- **Delete** is for mistakes: a line created by error, an account typed twice. When deleting would lose history, the dialog says what happens and offers _Archiver_ as the first button.
- Archiving a line ends it from the current month on: its future planned amounts disappear from Les mois à venir; the current month keeps any transactions already on it and its plan for this month. Archiving an account with a non-zero balance is allowed (the bank account was closed and the balance is stale); its balance stops counting in totals.

### Dialog rules

- Title is the question, body the consequence, buttons are verbs ([09-content.md](09-content.md#confirmation-dialogs)). M3 basic dialog on both apps ([components/system-components.md#dialogs](components/system-components.md#dialogs)).
- The destructive button's text is `error` color; it is never the focused default. Focus starts on the safe choice (_Annuler_, or _Archiver_ when offered).
- Never stack a dialog on a dialog. Never confirm then also offer undo for the same action.

---

## Search and filter

Applies to Activity. Uses [Search](components/system-components.md#search), [Chips](components/system-components.md#chips), [Day header](components/pocket-components.md#day-header) and [Transaction row](components/pocket-components.md#transaction-row).

### Entry

- **Android**: the M3 search bar at the top of Activity, placeholder _Rechercher une opération_. Tapping it expands the search view (full screen) with the filter chips row beneath the field. Back collapses it and restores the month view.
- **Web**: a search field at the top of the list pane (expanded) or the page (compact, medium), always visible. The filter chips row sits under it.

### What a query matches

The query is matched against several things at once; a transaction is a result if **any** of these match.

| Matches               | How                                                                                                                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Description           | Contains the words, case and accents ignored (_vetérinaire_ finds _Vétérinaire_)                                                                                                                                  |
| Line name, group name | Same                                                                                                                                                                                                              |
| Tag name              | Same                                                                                                                                                                                                              |
| Account and pot name  | Same                                                                                                                                                                                                              |
| Amount                | If the query parses as an amount with the [French parser](#parsing-french-numbers): `12,40` or `12.40` matches exactly 12,40 €; `12` matches every amount from 12,00 € to 12,99 €; `12,4` matches exactly 12,40 € |

Search runs as you type, 250 ms after the last keystroke, from the first character.

### Filters

The chips row: _Période_, _Ligne_, _Étiquette_, _Compte_, _Type_. Each is a filter chip with a dropdown arrow; once set, it shows the value (_Courses_, _Voyage 2026_, _Compte courant_) and a filled style, and the arrow becomes `close` to clear it.

| Filter      | Picker                                                                                                         | Values                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| _Période_   | Date range picker ([Pickers](#pickers)) with quick choices _Ce mois-ci_, _Mois dernier_, _Cette année_, _Tout_ | Default _Tout_ when a query or another filter is set |
| _Ligne_     | Line picker, multi-select, with _Hors plan_ as a choice at the top                                             |                                                      |
| _Étiquette_ | List of tags, multi-select                                                                                     |                                                      |
| _Compte_    | List of accounts and pots                                                                                      |                                                      |
| _Type_      | _Dépense_, _Revenu_, _Remboursement_, _Virement_, _Ajustement_, _Avant Pocket_                                 |                                                      |

- Filters combine with AND across chips and OR within a chip.
- With no query and no filter, Activity is the current budget month (Month switcher visible). Setting a query or any filter switches to search mode: the Month switcher hides and _Période_ governs the scope, default _Tout_ ("When did I last pay the vet?" needs all time).
- _Effacer les filtres_ appears at the end of the row once two or more filters are set.
- Opening a line's history from Plan or Home is Activity with the _Ligne_ filter set.
- **Web**: query and filters live in the URL so a search can be reloaded and the back button undoes a filter change. **Android**: they survive leaving and returning to Activity within the session, and reset on cold start.
- **Android offline** searches the cached months only. If _Période_ reaches beyond them, a line under the chips says _Pas de connexion : recherche sur les 13 derniers mois._

### Results

- Grouped by day, newest first, under [Day headers](components/pocket-components.md#day-header). Day headers include the year when it isn't the current year (_Lundi 7 décembre 2025_).
- Above the results, one summary line in `bodyMedium`: _8 opérations, 214,60 € au total_. The total is expenses minus refunds, the same rule as _spent_. When the results are only income, the total is income; when they mix income or transfers with expenses, those aren't added and the line says _8 opérations, 214,60 € de dépenses_. This is the "total a tag" feature from the spec.
- **Highlighter on matches**: the matched characters in description, line, tag or account names get a `pocket.highlight` background with `pocket.onHighlight` text; an amount match highlights the whole amount. This is the one place where several highlights per screen are allowed ([02-color.md](02-color.md#the-highlighter-where-its-allowed)). Filters alone highlight nothing.
- Results are the same rows as anywhere else: tap to edit, swipe to delete on Android, with undo.
- Results load in pages of 50 as you scroll, with skeleton rows at the end while loading.

### No results

- With a query: the 09 empty state _Aucune opération pour « vétérinaire »_ with _Effacer la recherche_.
- Filters only: _Aucune opération avec ces filtres_ with _Effacer les filtres_.
- Query and filters: the query version, and the action clears the filters first (_Effacer les filtres_), since filters are the likelier cause.

### Accessibility

The result count is announced politely after each search settles (_8 opérations_). Highlighted matches aren't announced differently. Each filter chip announces its state (_Ligne : Courses, filtre actif_).

---

## Pickers

One table for every picker in Pocket. The choice of container follows M3: a **menu** for short lists chosen from a field, a **bottom sheet** on Android when the list is long, searchable or shows extra information, a **dialog** for the system date picker. On web, sheets become popovers anchored to the field at medium width and up, and bottom sheets at compact width.

| Picker           | Items                                                                    | Android                                                                                                                                                                                      | Web (medium and up)                                                                                 | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account          | Usually 3 to 6                                                           | Exposed dropdown menu; each item: account avatar, name, balance (`amount.small`, ink)                                                                                                        | Select-style menu, same content                                                                     | Archived accounts excluded. On _Vers_ in a transfer, pots are listed under their account, indented.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Line             | 10 to 60                                                                 | [Line picker](components/pocket-components.md#line-picker) in a modal bottom sheet, with a search field, grouped by group with [Group headers](components/pocket-components.md#group-header) | Combobox popover: type to filter, arrows to move, Enter to choose                                   | Shows only lines that fit the context (type on Add, kind in move money). _Hors plan_ is the first item where a transaction can have no line.                                                                                                                                                                                                                                                                                                                                                                                      |
| Group            | 5 to 15                                                                  | Exposed dropdown menu with group avatars                                                                                                                                                     | Select menu                                                                                         | _Nouveau groupe_ at the bottom opens the group editor                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Icon             | The curated list from [07-iconography.md](07-iconography.md#group-icons) | Bottom sheet, grid of 48dp cells grouped by theme with `titleSmall` theme titles                                                                                                             | Popover grid, 40px cells                                                                            | Selected cell: `secondaryContainer` fill and a check badge. Arrow keys move in the grid on web.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Color            | The ten group colors                                                     | Inline in the editor: a row of ten 40dp swatches, wrapping                                                                                                                                   | Same, 32px                                                                                          | Each swatch has its French name as label (_Menthe_); selected has a check. Never a free color picker.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Date             | Any past day up to today                                                 | Chips _Aujourd'hui_, _Hier_ inline, then the M3 date picker dialog for anything else                                                                                                         | Same chips, then the M3-styled date picker in a popover; the field also accepts typing `07/12/2026` | Monday-first weeks. Future days are disabled on transactions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Date range       | Two dates                                                                | M3 date range picker, full-screen dialog                                                                                                                                                     | Two-month popover range picker                                                                      | Quick choices first (see [Search and filter](#filters))                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Month            | Budget months                                                            | Bottom sheet: a year with `chevron_left` / `chevron_right` and a 3 × 4 grid of month names                                                                                                   | Popover with the same grid                                                                          | Used for _À partir de_, _Jusqu'à_, override months, _Compte pour_, the Month switcher's jump. Closed months show a small filled dot, the current month the highlighter marker. Months that can't be chosen (before the first budget month, closed months for plan edits) are disabled. One exception: _À partir de_ on a bill line that has an end month (a loan, an instalment purchase) can go back up to 10 years, so payment counts start at the real first payment. Months before Pocket create no due items and no entries. |
| Day of month     | 1 to 31                                                                  | Dialog with a 7-column grid of 31 numbers (not a calendar: no weekdays)                                                                                                                      | Popover grid                                                                                        | Helper under 29, 30, 31: _Les mois plus courts : le dernier jour._ Error from 09 if typed out of range.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Frequency        | The seven options in the 09 glossary                                     | Exposed dropdown menu                                                                                                                                                                        | Select menu                                                                                         | _Chaque semaine_ only for spending lines. _Une seule fois_ then asks a month. Every-N-months options ask the first month.                                                                                                                                                                                                                                                                                                                                                                                                         |
| Pot              | Pots with available amount                                               | Bottom sheet list with pocket avatars                                                                                                                                                        | Menu                                                                                                | Used by _Payé avec la poche…_, leftover, _Couvrir avec une poche_                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Type (Add, edit) | Four types                                                               | Menu                                                                                                                                                                                         | Menu                                                                                                | See [Switching type](#switching-type)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

Rules:

- A picker shows the current value selected when it opens, scrolled into view.
- Choosing in a single-select picker closes it immediately; multi-select pickers (filters) have _Appliquer_ at the bottom of the sheet on Android and apply live on web.
- Sheets and popovers never contain a second sheet. _Nouveau groupe_ replaces the menu with the editor.
- `SEGMENT_TICK` haptic on selection in grids and menus (Android).
- Accessibility: menus and grids expose list or grid semantics with position (_Menthe, 4 sur 10, sélectionnée_); the day grid says _Le 15_; the month grid says _Juillet 2027, clôturé_ where relevant.

---

## Month navigation

Uses the [Month switcher](components/pocket-components.md#month-switcher): `chevron_left`, the month name (tap opens the month picker), `chevron_right`.

### Where it appears

| Screen                      | Month switcher                               | Range                                                                                                |
| --------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Home                        | No. Home is always the current budget month. |                                                                                                      |
| Activity                    | Yes (hidden in search mode)                  | First budget month to the current one. Not future months: transactions can't be dated in the future. |
| Plan                        | Yes                                          | First budget month to 24 months ahead                                                                |
| Rapports (web)              | Yes, for _spending by group_                 | First to current                                                                                     |
| Les mois à venir, Vue année | No: they show many months at once            |                                                                                                      |
| Month close                 | No: it's about one month, named in the title |                                                                                                      |

The selected month is **shared** between Activity, Plan and Rapports during a session, so looking at July in Activity then switching to Plan shows July's plan. It resets to the current month on a cold start (Android), on page load (web), and on Android after the app has been in the background for 30 minutes.

### Moving

- Chevrons step one budget month. `SEGMENT_TICK` haptic; content slides with shared axis X in the direction of time ([06-motion-haptics.md](06-motion-haptics.md#transitions-between-screens)).
- Tapping the name opens the month picker to jump.
- No horizontal swipe between months: Activity rows already swipe, and the edges belong to the back gesture.
- At the ends of the range, the chevron is disabled.
- The month name follows [03-typography.md](03-typography.md#dates-and-time): _Juillet_, _Juillet 2027_ outside the current year, with the date range under it in `bodySmall` when the start day isn't the 1st: _5 juil. → 4 août_.

### Back to today

When the switcher is not on the current month, a text button _Ce mois-ci_ appears next to it (Android: in the top app bar's actions; web: right of the switcher). It jumps back with the slide in the right direction. It isn't shown on the current month.

### Kinds of month

| Month                                                      | Looks                                                                                                                                 | Can do                                                                                                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Current** (open)                                         | Ink for actuals, pencil for plan, as everywhere                                                                                       | Everything                                                                                                                                                                                                |
| **Past, not closed** (the previous month before its close) | Like current, plus a row at the top: _Novembre est terminé_ with _Clôturer novembre_                                                  | Everything, plus close                                                                                                                                                                                    |
| **Closed**                                                 | The name has a filled dot and _Clôturé_ in `labelMedium` under it. Plan amounts are read-only (from the snapshot). Actuals are ink.   | Edit and add transactions (they carry, see [Editing in a closed month](#editing-in-a-closed-month)). _Rouvrir_ in the overflow menu (only the most recently closed month; see [Month close](#reopening)). |
| **Future**                                                 | Everything in pencil: planned amounts only, slanted, no actual column. A note under the switcher: _Mois à venir : seulement le plan._ | Change plan amounts for this month (overrides), edit lines                                                                                                                                                |

### Editing plan amounts from a month

When a line's amount is changed while a specific month is selected in Plan, Pocket asks the scope inline in the line editor (two radio options, not a dialog): _Changer pour ce mois seulement_ (creates a month override; the field label becomes _Montant différent pour décembre_) or _Changer pour tous les mois_ (changes the line; affects every month that isn't closed). Default: this month only when the month isn't the current one; all months when it is the current month. Closed months offer neither.

### Accessibility

The switcher announces _Mois précédent_ / _Mois suivant_ for the chevrons and _Décembre, du 5 décembre au 4 janvier, mois en cours_ for the name. Changing month moves no focus; the region's new heading is announced politely.

---

## Planned vs real

The rules that keep principle 3 true on every screen: _plan and actual never share a cell_. Visual rules are in [03-typography.md](03-typography.md#pencil-and-ink) and [02-color.md](02-color.md#the-pocket-layer); this is how screens apply them.

### What counts as which

| Real (ink)                                                     | Planned (pencil)                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Transactions, including auto-logged and _Avant Pocket_ entries | Line amounts and overrides                                               |
| Actual totals (spent on a line, month actual in the grid)      | Due items not yet settled (_À valider_, automatic ones before their day) |
| Account and pot balances                                       | Pending transfers (_Virement à faire_, _à reprendre_)                    |
| A closed month's snapshot actuals                              | Future months, coming months, projections of pots and loans              |
|                                                                | _Marge prévue_                                                           |

**Mixed figures.** _Reste à dépenser_, _par jour_ and _cette semaine_ combine actuals with the plan of what's still due. They describe the present state, so they are ink. Coming months' margins are entirely planned, so they are pencil.

### Rules

1. **One figure, one kind.** A cell, a field or a chip shows either a planned or a real amount, never a value that is sometimes one and sometimes the other. When a due bill gets validated, its row changes from pencil to ink with the [due confirmation motion](06-motion-haptics.md#smaller-moments); it doesn't silently swap a number in place.
2. **Real first.** When both appear side by side, real comes first: _92 € sur 140 €_, columns _Réel_ then _Prévu_, the year grid's current month with ink above and pencil beneath.
3. **Name them when both are present.** Any view showing both kinds in one place labels them: column headers _Réel_ and _Prévu_ in tables and the year grid; _sur_ between the two in rows. Where a view has only one kind (coming months), the style is enough, plus _prévu_ in the section label (_Marge prévue_).
4. **Never prefill.** Future months never display a planned amount in a place where an actual will appear. The actual column of a future month is empty, not a copy of the plan.
5. **Planned cents hide when zero, real cents always show** ([01-direction.md](01-direction.md#design-decisions-log), D12). The difference in format is another cue.
6. **Pencil also means dashed and hatched** in shapes: due rows and pending transfers have the 1.5dp dashed `pocket.pencilLine` outline; planned bars in charts are outlined and hatched. Real items are solid. See [Line progress](components/pocket-components.md#line-progress), [Upcoming row](components/pocket-components.md#upcoming-row), [Pending transfer row](components/pocket-components.md#pending-transfer-row).
7. **A planned figure never becomes an input default that looks real.** The _Valider_ sheet's amount field is prefilled with the planned amount, but labelled _Montant réel_ and the planned figure stays visible under it in pencil (_Prévu : 68 €_).

### Screen readers

Slant and color are invisible to screen readers, so the words carry it:

- Planned amounts are read with _prévu_ / _prévus_; real ones without a qualifier, or with the verb that fits (_dépensés_, _reçus_).
- Line row: _Courses : 92 euros dépensés sur 140 euros prévus. Reste 48 euros._ (Cents read as _92 euros 40_; zero cents are omitted in speech even on real amounts.)
- Due row: _Électricité, à valider, 68 euros prévus, prélevé le 15._
- Year grid cell, current month: _Décembre, réel 1 240 euros, prévu 1 300 euros._
- Coming month: _Février, marge prévue 420 euros._
- Hero: _Reste à dépenser : 412 euros 30._

These descriptions are built from the same data as the visible text, not maintained separately. See [10-accessibility.md](10-accessibility.md).

---

## Overspending and moving money

Principle 8: overspending is information, not an alarm. Uses [Line progress](components/pocket-components.md#line-progress), [Line row](components/pocket-components.md#line-row), [Hero amount](components/pocket-components.md#hero-amount) and the [Move money sheet](components/pocket-components.md#move-money-sheet).

### What it looks like

| Situation                           | Visual                                                                                                                | Copy                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Line over its monthly plan          | Progress bar full in the group accent up to the plan mark, then `pocket.over` stripes on `pocket.overTrack` beyond it | _20 € de plus que prévu_ (replaces the _sur 140 €_ text)               |
| Weekly line over this week's amount | Same, on the weekly bar                                                                                               | _8 € de plus cette semaine_                                            |
| Line exactly on plan                | Full bar, no stripes                                                                                                  | _Tout est dépensé_                                                     |
| _Reste à dépenser_ at zero          | The highlighter fades out; figure in ink                                                                              | _Plus rien à dépenser jusqu'au 4 janvier._                             |
| _Reste à dépenser_ negative         | No highlighter; figure in ink with `−`                                                                                | _48 € de plus que le plan ce mois-ci._ + _Prendre sur une autre ligne_ |

Never: red, the `warning` icon, a dialog, a notification, a badge, a shake, the group color changing. The line's position in the list doesn't change either.

### Where the action is

_Prendre sur une autre ligne_ (`swap_vert`) appears:

- in the line detail of any spending line, always (not only when over);
- on Home, as a text button under the hero when _Reste à dépenser_ is zero or negative;
- in a line row's overflow on web and its long-press menu on Android, for spending lines that are over.

### One pool, so be exact about what moves

_Reste à dépenser_ is one pool: spending lines' plans are a guide and don't lock money ([../spec/02-concepts.md#left-to-spend-this-month-one-pool](../spec/02-concepts.md#left-to-spend-this-month-one-pool)). So moving money between two spending lines **rebalances the guides but doesn't change _Reste à dépenser_**. Only taking from a savings line that isn't settled yet (saving less this month) raises it. The sheet says which, so the action never promises more than it does.

### The move-money flow

1. Open _Prendre sur une autre ligne_. The [Move money sheet](components/pocket-components.md#move-money-sheet) opens (Android: modal bottom sheet; web: dialog at medium and up).
2. The target is the line the action came from (from the hero: the shortfall itself, no target line). The amount is prefilled with the overspend (_20 €_) or, from a negative hero, the shortfall (_48 €_).
3. Sources come in two sections, each with a sentence that says what it does: _Dépenses courantes_ (_Ne change pas le reste à dépenser._), spending lines with room this month, largest room first, shown as _105 € disponibles_ in pencil; then _Épargne pas encore versée_ (_Augmente le reste à dépenser d'autant._), savings lines due this month and not settled. Bill lines are not sources (someone else sets their amount). A weekly line can be a source or a target: its room is this month's plan (weekly × days ÷ 7, plus any extra already moved) minus what's spent this month. From a negative hero only the savings section shows, because moving between spending lines can't change the one pool.
4. The source with the most room is preselected. If it has less room than the amount, the amount is capped to that room and the button says so.
5. The button carries the whole action: _Prendre 20 € sur Cadeaux_.
6. Pocket writes two **month overrides** for the current budget month: the source's planned amount minus the amount, the target's plus the amount. If either line already has an override this month, it's adjusted rather than duplicated.
7. The sheet closes; the bars animate to their new lengths (standard spring, no overshoot); snackbar _20 € pris sur Cadeaux pour Sorties_ with _Annuler_ (removes both overrides, or restores their previous values).

Edge cases:

- A move can't push the source into overspend: its room is planned minus spent, and the amount is capped at that.
- A weekly line as source or target: the move writes an **extra amount for this month** on the line ([../spec/02-concepts.md](../spec/02-concepts.md#weekly-lines)); the weekly amount itself doesn't change. The extra shows on the current week's bar (_8 € de plus cette semaine_ becomes _Tout est dépensé_), and later weeks keep their usual figure.
- A closed month can't move money: the plan is a snapshot. Future months can (it's a plan edit), with the same sheet and the month in its title: _Prendre sur une autre ligne en janvier_.
- Offline on Android: disabled with _Disponible en ligne_.
- If _Reste à dépenser_ is negative and no savings line is unsettled, the sheet says _Aucune épargne à décaler ce mois-ci. Tu choisiras quoi faire du reste à la clôture._ The month close offers _Couvrir avec une poche_ later.

### Accessibility

Overspend is stated in the line's description (_Sorties : 70 euros dépensés sur 50 euros prévus, 20 euros de plus que prévu_), never conveyed by the stripes alone. Each source's spoken label says what it does (_ne change pas le reste à dépenser_ / _augmente le reste à dépenser_), and the button label carries the full action.

---

## Due and automatic items

Dated lines (bills, income, savings) on their day ([../spec/02-concepts.md#lines-on-their-day](../spec/02-concepts.md#lines-on-their-day)). Uses the [Upcoming row](components/pocket-components.md#upcoming-row) and [Transaction row](components/pocket-components.md#transaction-row).

### Before the due day

Every unsettled dated line of the month appears in Home's _À venir ce mois-ci_ (Android: Home section; web: Home side pane) as an Upcoming row: pencil amount, dashed outline, relative date (_Demain_, _Dans 3 jours_, _Le 15_), and `bolt` (automatic) or `schedule` (_À valider_). It counts at its planned amount in _Reste à dépenser_ until settled.

### Automatic: logs itself

1. On the due day, the server records the transaction at the planned amount, on the line's default account (or, for a provision bill, as paid from its pot; see [Pots and pending transfers](#pots-and-pending-transfers)). It's settled; the Upcoming row leaves _À venir_ and the transaction is in Activity.
2. **The first time the transaction is seen** on any screen of that device (Activity, the line detail, the weekly check-in), its row shows the `pocket.highlight` background for 2 s then fades (`spring.effects.slow`). "Seen" is tracked per device; the web and the phone each highlight it once.
3. Home doesn't highlight anything for it: the hero's number didn't change (planned and actual are equal), so there's nothing to look at.
4. If the phone is offline on the due day, nothing changes on screen: the line was already counted at its planned amount. The transaction arrives with the next sync and is highlighted then.

### À valider: waits for one tap

1. On the due day, the Upcoming row's relative date becomes _Aujourd'hui_ and its trailing action reads _Valider_ (filled tonal button). Before the due day, _Valider_ is in the row's menu (validating early is allowed: the salary that came on the 3rd).
2. Tap _Valider_. A sheet (Android) or popover (web) opens with:
   - _Montant réel_, prefilled with the planned amount, focused, the keyboard up (Android: the decimal keyboard);
   - _Prévu : 68 €_ in pencil under it;
   - _Date_: the due date if it's today or past, today if validating early;
   - _Compte_: the line's default account;
   - _Compte pour_, shown only when the counts-for rule applies or the date is in another month (see below);
   - _Valider_ (filled) and _Annuler_.
3. _Valider_ with the amount unchanged is the common case: one more tap. `CONFIRM` haptic, the sheet closes, the row turns from dashed pencil to solid ink with the [due-confirmed motion](06-motion-haptics.md#smaller-moments), then leaves _À venir_ (row collapse, `spring.spatial.default`). Snackbar: _Électricité validée : 71,20 €_ with _Annuler_.
4. The row's menu also has _Pas ce mois-ci_: the occurrence is skipped (a month override to zero), with undo.

Past due and still not validated: the row stays in _À venir_ with the date in plain words (_Le 5_), sorted first. No "late" label, no color change, no reminder in v1. It keeps counting at the planned amount. The month close asks about it (see [Month close](#month-close)).

### Income early or late, and the counts-for rule

| Case                                                                   | What Pocket does                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Salary due on the 5th (start of December) arrives on Friday 4 December | Validated or logged on the 4th: the counts-for rule applies (within 7 days before the due date in the next month), so it counts for December. The sheet shows the _Compte pour décembre_ chip already set; the row shows it afterwards.                               |
| Income due on the 28th of November arrives on 2 December               | _Valider_ from November's row (still in _À venir_ or in the close flow): the transaction is dated 2 December but **counts for the month it was due in**, November. _Compte pour novembre_ is set and shown. Validating a due item always counts for the item's month. |
| Same, but November is already closed                                   | It's a late transaction: November gets _Modifié après clôture_ and the difference carries into December (see [Month close](#late-transactions-after-close)).                                                                                                          |
| Income logged from Add without choosing the line                       | No line, no rule: it counts in the month of its date. The due row stays _À valider_; the weekly check-in shows both, so the person can give the income its line (which settles the due item).                                                                         |

Assigning a line to an existing transaction that matches an unsettled due item of the same line (same month) settles the item. Pocket doesn't create a second transaction.

### Accessibility

_Valider_ has a full label in context (_Valider Électricité, 68 euros prévus_). The 2 s highlight is not announced; auto-logged rows include _enregistrée automatiquement_ in their description the first time they're seen.

---

## Pots and pending transfers

Uses [Pot tile](components/pocket-components.md#pot-tile), [Pending transfer row](components/pocket-components.md#pending-transfer-row), [Account row](components/pocket-components.md#account-row) and [Avatars](components/pocket-components.md#avatars).

### Money into a pot: the savings line

A savings line (_Épargne Voyage, 300 € par mois_) settles with a transfer into its pot.

- Automatic on (a standing order at the bank): on the due day Pocket records the transfer current account → pot. Highlighted the first time seen, like any automatic entry.
- Automatic off (the default for savings): an _À valider_ row. _Valider_ records the transfer with an editable amount. _Pas ce mois-ci_ skips it (the month saves less, _Reste à dépenser_ rises).
- A transfer logged from Add (_Virement_, _Vers_ = the pot) during the month settles the line too; the due row disappears.

### Spending from a pot

From Add with _Payé avec la poche…_ (see [Adding an expense](#paid-from-a-pot)), or on a transaction's edit screen.

1. The expense is recorded on the paying account (the current account's balance goes down), marked as paid from the pot. The covered part doesn't count in _Reste à dépenser_.
2. A **pending transfer** pot → paying account is created for the covered amount. It's planned money (not moved at the bank yet), so it's pencil and dashed.
3. The pot tile shows its balance in ink, unchanged (the money is still in the savings account), and under it in pencil _180 € à reprendre de la poche Voyage_. What the pot can still cover is balance minus _à reprendre_.
4. When the person has moved the money at the bank, they tap _C'est fait_ on the Pending transfer row. The transfer becomes real: the pot's balance goes down, the paying account's goes up, the row turns solid and leaves. Snackbar _Virement noté_ with _Annuler_.

**Shortfall.** If the pot holds less than the expense, the pot covers what it has available and the rest counts as normal spending in the month: _La poche Voyage contient 120 €. Les 60 € restants comptent dans ce mois._ The pending transfer is for 120 €.

**A pot never goes below zero.** The available amount can't be exceeded by a new pot payment, a transfer out, or a leftover cover. When a transfer out of a pot is typed above its available amount: _La poche Voyage contient 120 €._ as an inline error. Editing an earlier pot payment upward re-checks the same limit.

### Where pending transfers live

- **Comptes**: a section _Virements à faire_ at the top when there are any, one row per transfer: pot avatar, _De la poche Voyage vers Compte courant_ or the reverse, the amount in pencil, the date created, and _C'est fait_.
- **Weekly check-in**: listed in its own step.
- **The pot's detail**: its _à reprendre_ line, with the rows.
- **Android navigation**: a small numeric badge on _Comptes_ while any are pending ([components/system-components.md#badges](components/system-components.md#badges)). No notification.

A pending transfer can be edited (amount, if the person moved a different sum) or deleted (_Supprimer_ in its menu: the pot is then not reimbursed; the expense stays paid from the pot). Deleting has undo.

### Provision: a yearly bill paid from its pot

A provision (_Provision assurance auto : 30 € par mois_) is a pot fed by a savings line, tied to a bill line (_Assurance auto, 350 € en juillet_).

1. Every month, the savings line puts 30 € in (automatic or _À valider_, like any savings line).
2. In July, the bill comes due. Its Upcoming row shows `savings` (or the pocket glyph) and _Payé avec la poche Assurance auto_ under the name.
3. Automatic: logged on the day as paid from the pot, with a pending transfer pot → current account. _À valider_: the _Valider_ sheet has _Payé avec la poche Assurance auto_ already set and shows the shortfall text if the pot is short.
4. The bill settles its line; _Reste à dépenser_ isn't hit, except any shortfall.

In Les mois à venir, the bill lowers the pot's projection in July, not July's margin ([../spec/02-concepts.md#coming-months](../spec/02-concepts.md#coming-months)).

### Accessibility

A Pending transfer row reads _Virement à faire : 180 euros prévus, de la poche Voyage vers le compte courant. C'est fait._ The pot tile reads balance first, then _180 euros à reprendre_, then target progress.

---

## Month close

The monthly habit that makes the plan real. Target: about 10 seconds when nothing needs attention. Uses [Close line row](components/pocket-components.md#close-line-row), [Leftover choice](components/pocket-components.md#leftover-choice), [Upcoming row](components/pocket-components.md#upcoming-row), [Pot tile](components/pocket-components.md#pot-tile).

### Entry

- The month-close notification on the first day of the next budget month (see [Notifications](#notifications)): _Novembre est terminé_ / _Clôture-le en 10 secondes._
- On Home, at the top of the page until it's done: a row _Novembre est terminé_ with the button _Clôturer novembre_. Calm: no badge, no color, and Home works normally around it.
- In Plan or Activity on that month: the same row under the Month switcher.

A month can be closed once its last day has passed. Months close in order: if two months are waiting (a missed close), the older one is offered first, and the newer one's row says _Clôture d'abord octobre._

### The flow

Android: full screen, one step per screen, shared axis X between steps, a step indicator _Étape 2 sur 3_ under the title. Web: one reading page (720px), steps as sections that reveal in sequence, same content. Nothing is written until the final button; _Retour_ goes back a step, and leaving follows [Leaving unsaved changes](#leaving-unsaved-changes) once a choice has been made.

```
 [1 Toujours à valider]  ── only if due items are unsettled
          │
 [2 Lignes]              ── planned vs real, rollover carries
          │
 [3 Reste du mois]       ── leftover and what to do with it
          │
   Clôturer novembre     ── snapshot, closed
```

**Step 1. Toujours à valider**. Only shown if the month has unsettled due items. Each is an Upcoming row with _Valider_ and _Pas ce mois-ci_. Body text: _Ces éléments comptent encore au montant prévu._ _Continuer_ is allowed with items left, but closing can't snapshot them at their planned amount: that would put a planned figure into the record as if it were real. So with items left, a line appears under the list before continuing: _Les 2 éléments restants ne seront pas comptés._, and the close skips them for that month (_Pas ce mois-ci_). Validating one later is a late transaction and goes through _Modifié après clôture_.

**Step 2. Lignes.** Every line with a plan or activity this month, grouped by kind (_Revenus_, _Charges_, _Dépenses courantes_, _Épargne_), then _Hors plan_. Each is a [Close line row](components/pocket-components.md#close-line-row): name, real amount (ink) then planned (pencil), and for spending lines the difference in words (_20 € de plus que prévu_, _15 € de moins que prévu_). Rollover lines show their carry beneath: _Report : +12 € sur décembre_ (`redo`). This step is for reading; there are no actions except opening a line's transactions (read-only peek, then back). On web, the same as a table with _Réel_ and _Prévu_ columns.

**Step 3. Reste du mois.** The leftover in `amount.display` (Android) / `displayMedium` style (web), ink, signed only when negative. Under it, how it's made in one line: _Reste à dépenser au 4 décembre, moins les reports._ Then the [Leftover choice](components/pocket-components.md#leftover-choice):

| Leftover | Choices                                           | Detail                                                                                                                                                                                                                       |
| -------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Positive | _Mettre dans une poche_ / _Garder pour décembre_  | _Mettre dans une poche_: pot picker, amount prefilled with the whole leftover, editable down; any part not sent is kept for next month, shown live: _Gardé pour décembre : 20 €_                                             |
| Negative | _Garder pour décembre_ / _Couvrir avec une poche_ | _Garder pour décembre_ lowers December's _Reste à dépenser_. _Couvrir avec une poche_: pot picker (available amounts shown), amount prefilled with the shortfall, capped at the pot's available amount; the rest is carried. |
| Zero     | none                                              | The step shows _Rien à reporter._ and the final button.                                                                                                                                                                      |

No choice is preselected (the spec default is "Pocket asks each time"). The final button stays enabled; tapping it without a choice shows _Choisis quoi faire du reste_ on the choice group.

**Final button: _Clôturer novembre_.**

1. `CONFIRM` haptic. The snapshot is stored: each line's planned and actual, the leftover and the choice.
2. If a pot was chosen, a pending transfer is created (current account → pot, or pot → current account for a cover).
3. Rollover carries and any kept leftover become carried entries in December.
4. The screen returns to where the close was started; snackbar _Novembre clôturé_ (no undo: reopening is the undo, deliberately heavier). If a pending transfer was created, the snackbar text is _Novembre clôturé. Virement à faire : 120 € vers la poche Voyage._, and the transfer is in Comptes.
5. The month's dot in the Month switcher turns from pencil outline to filled ink ([06-motion-haptics.md](06-motion-haptics.md#smaller-moments)). No confetti.

Month close needs a connection on Android (it's a server save). Offline: _Clôturer novembre_ is disabled with _Disponible en ligne_, and queued operations are sent before the flow starts so the figures are final. If operations are still queued when the flow opens, step 2 shows _2 opérations pas encore envoyées seront comptées à l'envoi._ and the flow waits for the queue to empty before enabling the final button.

### The closed state

- The closed month's figures are the snapshot. Plan amounts for it can't change.
- Transactions in it can still be added, edited and deleted (see next).
- Plan, Activity and Rapports show _Clôturé_ under the month name.

### Late transactions after close

An offline expense from the 4th synced on the 6th, a forgotten receipt, an edit, a validation from step 1's skipped items:

1. Accepted. The closed month's actual figures update; its header shows _Modifié après clôture : −12 €_ (`edit_calendar`, `labelSmall`).
2. The difference is carried into the current open month automatically (_Report de novembre_), visible in that month's Activity and counted in _Reste à dépenser_.
3. The leftover choice isn't redone, and no notification or prompt is raised. The weekly check-in mentions it once: _Novembre modifié après clôture : −12 € reportés sur décembre._

### Reopening

- _Rouvrir_ is in the overflow menu of the **most recently closed month** only. Reopening an older month would ripple through every later close; for those, late edits carry instead.
- The 09 dialog: _Rouvrir juillet ?_ / _Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé._
- Reopening removes the month's carried entries from the next month and deletes a leftover pending transfer that hasn't been done. A transfer already marked _C'est fait_ stays (it happened at the bank) and is shown in step 3 at the next close as _Déjà mis dans la poche Voyage : 120 €_, deducted from what's left to decide. See [Decisions](#decisions).
- After reopening, the month is open like any past month and the Home row offers to close it again.

### Accessibility

Each step has a heading and the step indicator is part of it (_Étape 2 sur 3 : Lignes_). The leftover figure is read with its sign in words (_moins 48 euros_). The final snackbar is announced.

---

## Weekly check-in

_Point de la semaine_: a short weekly review that replaces envelope rituals ([../spec/02-concepts.md#weekly-check-in](../spec/02-concepts.md#weekly-check-in)). Target: under a minute.

### Entry

- The weekly notification (default Sunday 19:00, set in _Réglages_): _Le point de la semaine_, text with this week's numbers.
- _Faire le point_ in Home's overflow menu (Android) and in Home's side pane (web), any day.
- Nothing nags if it's skipped. No streaks, no "you missed last week".

### The page

One scrolling page, not a wizard: every section is optional and can be done in any order. Android: full screen pushed over Home. Web: reading page (720px). Sections with nothing to show are omitted.

1. **Cette semaine**. Total spent this week (Monday to today) in `amount.title`, ink. Then each weekly line with its week bar ([Line progress](components/pocket-components.md#line-progress)): _Courses : 22 € sur 35 €_. The week can straddle two budget months; this section shows the whole week, as Home does.
2. **Hors plan à ranger**. Unplanned expenses from this week. Each row has a compact Line picker chip _Choisir une ligne_; picking a line assigns it at once (works offline on Android, queued) with snackbar _Rangée dans Courses_ and _Annuler_. Leaving them unplanned is fine; there's no "skip" button to press.
3. **Virements à faire**. Pending transfers with _C'est fait_.
4. **La semaine prochaine**. Bills and income due from next Monday to Sunday, as Upcoming rows (pencil, dashed), with _Valider_ on items that are already due.
5. **Solde du compte courant**. Optional balance check: Pocket's balance in ink, and _Corriger le solde_ which expands an amount field _Solde affiché par ta banque_ in place. Saving records the adjustment with the 09 snackbar. Needs a connection on Android.
6. A one-line note if a closed month was modified after close this week (see [Month close](#late-transactions-after-close)).

Bottom of the page: _Terminé_ returns to Home. Nothing is "completed" in the data: the check-in has no state, so opening it twice is harmless.

### Accessibility

Sections are headings; the page can be skimmed by heading. Assigning a line from a row announces the snackbar and moves focus to the next unplanned row.

---

## First-run setup

_Premiers pas_: from nothing to a working month in about ten minutes ([../spec/04-v1-scope.md#screens](../spec/04-v1-scope.md#screens)). Available on both apps; the web is the comfortable place (M1 ships it there first). Uses [Setup progress](components/pocket-components.md#setup-progress), [Account row](components/pocket-components.md#account-row), [Pot tile](components/pocket-components.md#pot-tile), [Group header](components/pocket-components.md#group-header), [Line row](components/pocket-components.md#line-row), [Schedule summary](components/pocket-components.md#schedule-summary).

### Shape

```
 1 Début du mois ─ 2 Comptes ─ 3 Poches ─ 4 Groupes ─ 5 Lignes ─ 6 Avant Pocket
   (~30 s)          (~2 min)    (~1 min)   (~30 s)     (~5 min)    (~1 min)
                                 Passer                             Passer / auto-skip
```

- Android: one step per screen, large top app bar with the step title in `headlineMedium`, Setup progress under it with the current step on the highlighter, _Continuer_ at the bottom. Web: reading page (720px), progress at the top, the same steps.
- Every step **saves on _Continuer_**. Setup is **resumable**: leave at any time, come back to the step where you were, on either app. Home before setup ([Empty state](components/pocket-components.md#empty-state), _Prépare ton premier mois_) shows _Commencer_ the first time and _Continuer_ once a step is saved.
- _Passer_ (text button, top app bar on Android, beside _Continuer_ on web) only on steps that can be empty.
- Back goes to the previous step with its saved values; nothing is lost.

### Steps

**1. Début du mois**. _Quand commence ton mois ?_ with the day-of-month picker, default 5. Helper: _Le jour où ta paie arrive, en général._ Below, live: the current budget month's range (_Décembre : 5 déc. → 4 janv._). No _Passer_: the default is a valid answer.

**2. Comptes.** _Tes comptes aujourd'hui_. Starts with one row prefilled: _Compte courant_, type _Compte courant_, empty balance. _Ajouter un compte_ adds a row (type menu with the five account types, name, _Solde aujourd'hui_; balance can be negative). A _Prêt_'s amount is labelled _Reste à payer_. The first current account is the _Compte par défaut_, changeable with a radio on each row. At least one account with a balance is required; there's no _Passer_.

**3. Poches.** _Tes poches_. Only if a _Compte épargne_ exists; otherwise the step is skipped silently. Each pot: name, savings account, current balance, optional _Objectif_ and date. The account's balance minus its pots shows as _Non attribué : 400 €_ so the split is visible. _Passer_ allowed.

**4. Groupes.** _Tes groupes_. The starter groups with their fixed colors and icons ([02-color.md](02-color.md#group-colors)), all checked; untick to drop, tap a name to rename. _Ajouter un groupe_. At least one group is needed; there's no _Passer_.

**5. Lignes.** _Ton plan_. Groups listed with _Ajouter une ligne_ in each. Adding opens the line editor in its short form: kind, name, amount, frequency, due day (bills, income, savings); the rest under _Plus d'options_. Loans from step 2 appear as prompts at the top: _Ajouter la mensualité du prêt Voiture_, which opens a bill line linked to the loan. At the bottom, a running _Marge prévue_ for the current month in pencil, so the plan's balance is visible while it's built. Required: at least one income line, because _Reste à dépenser_ needs expected income; with none, _Continuer_ shows _Ajoute au moins un revenu_ under the _Revenus_ group. Typical: 15 to 25 lines in about 5 minutes.

**6. Avant Pocket.** _Ce qui s'est déjà passé ce mois-ci_. Skipped automatically when setup is done on the first day of the budget month.

- _Déjà passé_: checkboxes for income and dated lines due before today this month, each with its planned amount editable (pencil until checked, ink once checked).
- _Déjà dépensé au quotidien_: one amount field for day-to-day spending so far, with _Détailler par ligne_ to split it.
- These become _Avant Pocket_ entries: they count in the budget, not in balances (the balances from step 2 already include them). _Passer_ allowed.

**Finish: _Commencer_.** Home opens with the hero drawing its highlighter for the first time (the settle animation without the roll). On Android, the notification explanation follows (see [Notifications](#permission)).

### Rules

- No step asks for history. Nothing before today is typed except step 6's totals.
- If the start day is changed after setup, the 09-style dialog from [Confirmations](#confirmations-and-destructive-actions) applies.
- The time estimate isn't shown to the person; the steps are short enough not to need it.

### Accessibility

Setup progress announces _Étape 2 sur 6 : Comptes_. Each step title is a heading. Rows added dynamically move focus to their first field.

---

## List-detail on web

Activity, Plan and Comptes at expanded width and up ([04-layout.md](04-layout.md#list-detail-on-web)).

### Rules

- **Selection** opens the item in the detail pane and marks the row with `secondaryContainer`. The URL holds the selected id (`/activite/[id]`, `/plan/lignes/[id]`) so reload and browser back work.
- **No selection**: the detail pane shows the page's context instead of an empty frame: Activity shows the month's summary (total spent, by group); Plan shows the month's _Marge prévue_ and group totals; Comptes shows the totals. Never a "select an item" placeholder alone.
- **Creating** (_Ajouter une ligne_, _Ajouter un compte_) opens an empty editor in the detail pane; saving selects the new row. Add (transactions) stays a dialog, as everywhere.
- **Editing** happens in the pane. Selecting another row with unsaved changes triggers [Leaving unsaved changes](#leaving-unsaved-changes).
- **Deleting** the selected item selects the next row (or the previous at the end) and shows the undo snackbar. _Annuler_ restores and reselects it.
- **Scroll** positions are independent: the list keeps its scroll when the detail changes.
- **Below expanded** (medium, compact): the detail replaces the list as its own page with `arrow_back`; back returns to the list at the same scroll with the row briefly marked (`secondaryContainer`, fades with `spring.effects.slow`).

### Keyboard

- The list is a listbox: arrow keys move the active row, Enter opens it in the detail, and focus moves to the detail's first field only on Enter (not on arrow movement, which previews without stealing focus).
- Escape in the detail pane returns focus to the selected row in the list (after the unsaved-changes check). It doesn't clear the selection.
- These are standard widget keys, not app shortcuts (keyboard shortcuts are out of scope per the spec).

### Accessibility

The two panes are `region` landmarks labelled _Liste_ and _Détail_. Opening a detail announces its heading. The selected row has `aria-selected="true"`.

---

## Notifications

Android only, all local (scheduled on the phone, no push server). Strings from [09-content.md](09-content.md#notifications-android-local).

### What's sent

| Notification       | When                                            | Condition                                                                | Channel           |
| ------------------ | ----------------------------------------------- | ------------------------------------------------------------------------ | ----------------- |
| Daily log reminder | Every day at the set time (default 20:30)       | Only if nothing was logged that day on this phone or synced from the web | _Rappels_         |
| Weekly check-in    | Set day and time (default Sunday 19:00)         | Always, if on                                                            | _Rappels_         |
| Month close        | The first day of the new budget month, at 09:00 | The previous month isn't closed                                          | _Clôture du mois_ |

No notification for due items, overspending, sync state or pending transfers in v1.

### Scheduling

- Scheduled with `expo-notifications` as local notifications, inexact (no exact-alarm permission): they can arrive a few minutes late, which is fine for reminders.
- The daily reminder for today is cancelled as soon as something is logged, and rescheduled for tomorrow.
- The weekly notification's text has numbers (_142 € dépensés cette semaine. 3 dépenses hors plan à ranger._). Local notifications freeze their content when scheduled, so it's rescheduled after each sync and each local save, with the figures at that moment. If there's nothing unplanned, the second sentence is dropped.
- The month-close notification is scheduled when the month starts and cancelled if the month is closed first (from the web, say).
- Changing a reminder's time or day in _Réglages_ reschedules at once.

### Channels

Two channels, created on first launch so they show in Android's settings: _Rappels_ and _Clôture du mois_, default importance (sound per system, no heads-up pop-over). Small icon: the monochrome pocket glyph. Accent color: `primary`.

### Permission

Android 13+ needs `POST_NOTIFICATIONS`. Pocket **doesn't ask at first launch**: a system dialog before the app has shown anything is the most likely to be refused.

1. When setup finishes on Android (or the first time the Android app opens on an account whose setup was done on the web), and the permission is undecided, a screen-level explanation shows over Home. M3 dialog: title _Des rappels ?_, body _Un rappel le soir si tu n'as rien noté, le point du dimanche et la clôture du mois. Tu peux les régler dans Réglages._, buttons _Activer les rappels_ and _Pas maintenant_.
2. _Activer les rappels_ triggers the system permission dialog. _Pas maintenant_ closes; Pocket doesn't ask again on its own.
3. In _Réglages_, the reminder switches reflect reality. If the permission is denied, they're off and a line above them says _Les notifications sont désactivées pour Pocket._ with _Ouvrir les réglages_ (the app's system notification settings). Turning a reminder on while undecided asks the system once more; while denied, it opens the system settings.
4. Below Android 13, notifications are on by default and the explanation dialog isn't shown.

### Tapping a notification

Opens the app at the target (deep links `pocket://ajouter`, `pocket://point`, `pocket://cloture`): Add over Home, the weekly check-in, or the month close for the right month. If the session has expired, login comes first, then the target. If setup isn't finished, setup opens instead.

### Accessibility

Notifications use plain text with amounts formatted as in the app; screen readers read them from the system. No actions inside notifications in v1 (an action button would let a reminder log nothing useful).

---

## Quick-add shortcut

The launcher long-press shortcut from [09-content.md](09-content.md#quick-add-shortcut-launcher-long-press): short label _Dépense_, long label _Ajouter une dépense_, icon `add` on _Encre_.

- A **static** app shortcut (declared in the Android manifest through the app config), so it exists from install, before the app has ever run. It can be pinned to the home screen by the launcher.
- It opens `pocket://ajouter`: Add on top of Home, the keypad ready.
- Cold start target: keypad accepting input within 1.5 s. Add must not wait for a sync: it renders from the cache (likely lines, accounts) and sync runs after.
- Saving lands on Home with the settle; back without saving lands on Home.
- Not logged in: login, then Add. Setup not finished: setup (an expense can't be logged without an account).
- Only one shortcut in v1. No dynamic shortcuts per line (_Courses_), which would be faster still but adds a second way to pick a line.
- The web has no equivalent; _Ajouter_ is always in the sidebar, rail or FAB.

---

## Authentication

Single user, on the public internet ([../spec/04-v1-scope.md#left-to-the-builder](../spec/04-v1-scope.md#left-to-the-builder)). The login method is the builder's; these are the screens and behaviors.

### Login

- One screen on both apps: the wordmark, _Identifiant_, _Mot de passe_, _Se connecter_ (filled button, full width on Android). Reading page width on web, vertically centered.
- An identifier field is there even for a single user, so password managers save and fill the pair (`autocomplete="username"` and `current-password`; Android autofill hints).
- Password field with a show/hide trailing icon button (`visibility` / `visibility_off`, labels _Afficher le mot de passe_ / _Masquer le mot de passe_).
- Errors: _Mot de passe incorrect_ on the password field (also for an unknown identifier: don't say which was wrong); _Le serveur ne répond pas. Réessaie dans un moment._ at the top; after repeated failures, the server rate-limits and the form shows _Trop d'essais. Réessaie dans une minute._
- Submitting shows the saving state on the button. Success goes to Home, or setup, or the deep-link target that required login.

### Sessions

- **Android**: a long-lived token, stored in the platform's secure storage (`expo-secure-store`), renewed silently while the app is used. The person should practically never see the login again on their phone.
- **Web**: a session cookie (HTTP-only), renewed on activity. Its lifetime is the builder's call; expiry is expected now and then.

### Session expiry

**Android**

1. A 401 from the API stops the sync. The queue is kept, untouched.
2. The next time the person interacts, the login screen is shown over everything with _Ta session a expiré. Reconnecte-toi._ above the form. If they were in a form, its values are kept in memory.
3. After login, the queue is sent and the person returns to where they were.
4. Offline logging keeps working while the session is expired; operations simply wait.

**Web**

1. A 401 on a read redirects to login with the message and returns to the same URL after.
2. A 401 on a save opens the login as a **dialog over the page**, so the form isn't lost. After login, the save is retried once automatically.

### Log out

In _Réglages_: _Se déconnecter_ (`logout`).

- No unsent operations: logs out immediately, clears the cache and token, shows login. No confirmation.
- Unsent operations (Android): the 09 dialog _2 opérations ne sont pas encore envoyées_ / _Si tu te déconnectes maintenant, elles seront perdues._ / _Se déconnecter quand même_, _Annuler_. If online, Pocket tries to send them first, while the dialog shows; if they all go, the dialog closes and logout proceeds.
- Logging out cancels all scheduled notifications on that phone.

---

## Export

_Exporter en CSV_ and _Exporter en JSON_ in _Réglages_ (section _Mes données_), on both apps. Principle 9: full export at any time.

### What's in it

| Format | For                                  | Content                                                                                                                                                                                                                          |
| ------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON   | Keeping, re-importing later, scripts | Everything: settings, accounts, pots, groups, lines with schedules and overrides, transactions, tags, pending transfers, month snapshots. Amounts as integer cents, dates ISO 8601, ids kept. One file.                          |
| CSV    | Opening in a spreadsheet             | A `.zip` with one CSV per table (`operations.csv`, `lignes.csv`, `comptes.csv`, `poches.csv`, `mois.csv`). French-spreadsheet friendly: UTF-8 with BOM, `;` separator, decimal comma, dates `dd/mm/yyyy`, French column headers. |

File names: `pocket-export-2026-12-07.json`, `pocket-export-2026-12-07.zip`.

### Flow

1. Tap an export button. It shows the saving state; over 2 s, the text _Préparation de l'export…_ under it.
2. **Web**: the browser downloads the file. Snackbar _Export prêt_ (no action needed; the browser shows the download).
3. **Android**: the file is generated by the server and saved through the system's file picker (Storage Access Framework, default to Downloads). Then snackbar _Export prêt_ with _Ouvrir_, which opens the file with the system's chooser.
4. Failure: the standard save failure message under the buttons with _Réessayer_.

Offline: export needs the server (the phone's cache isn't the whole history); the buttons are disabled with _Disponible en ligne_. Unsent operations on Android are sent first; if they can't be, the export note says _2 opérations pas encore envoyées ne sont pas dans l'export._

---

## Strings

All copy these patterns use is in [09-content.md](09-content.md#copy-library). Bracketed parts in patterns are filled in at runtime.

## Decisions

The owner settled these in December 2026; the sections above already follow them.

1. **Moving money and weekly lines.** A move into or out of a weekly line writes an extra amount for that month only, on top of weekly × days ÷ 7; the weekly amount doesn't change ([../spec/02-concepts.md](../spec/02-concepts.md#weekly-lines)). Weekly lines can be sources and targets.
2. **A line chip selects; the save key saves.** One extra tap, and a mis-tap is harmless.
3. **Figures on the phone.** The formulas (_Reste à dépenser_, line progress, balances, close leftover) live in `packages/shared`, used by the server and the Android app, so Home stays right offline with queued operations.
4. **Reopening a month whose leftover transfer is done** is allowed. The done transfer is kept; at the next close it counts as already sent, and only the difference gets a new choice.
5. **Due items still _à valider_ at close** are listed first and can be skipped. Anything left counts as _Pas ce mois-ci_; if it was paid after all, logging it goes through _modifié après clôture_.
6. **No future-dated transactions.** Something coming is a one-off planned line, validated on the day.
7. **Daily reminder:** 20:30 by default, only if nothing was logged that day.
8. **One leftover choice per close** in v1: all to one pot, or all kept for next month. No split.
9. **Changing the start day** takes effect from the next budget month; the current month keeps its dates and the next one is the transition month.
10. **Plan is read-only offline on Android.** Operations, _Valider_ and _C'est fait_ queue; plan, accounts, close and setup need a connection.
