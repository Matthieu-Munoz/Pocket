# Patterns

How Pocket behaves across screens: the flows, the rules behind them, what changes between Android and the web, the edge cases and the exact copy. Components are specified in [components/system-components.md](components/system-components.md) (Material 3) and [components/pocket-components.md](components/pocket-components.md) (Pocket's own); this file links to them and doesn't repeat them. Vocabulary and formulas come from [../spec/02-concepts.md](../spec/02-concepts.md); strings come from [09-content.md](09-content.md).

Conventions in this file:

- French strings are quoted in italics, as in 09-content.md. Apostrophes are typed `'` here as they are in 09; ship them as `’` (see [03-typography.md](03-typography.md#french-typography-details)).
- Every string these patterns use is in [09-content.md](09-content.md#copy-library); flow-specific copy is under [Flow copy](09-content.md#flow-copy).
- "Android" means the Expo app. "Web" means the Next.js app at every width unless a window size class is named (compact, medium, expanded; see [04-layout.md](04-layout.md#web-adaptive)).
- Example amounts and names (*Courses*, *Voyage*, *Sorties*) are illustrations, not data.

---

## Forms and validation

Applies to every form that writes data: Add, transaction edit, line editor, account and pot editors, balance correction, the setup steps, settings, login.

### When to validate

1. **Never before the person has touched a field.** An untouched empty field shows no error, even if it's required.
2. **On leaving a field** (blur on web, focus moving away on Android), once it has been edited: check that field alone.
3. **On submit**: check every field. If any fail, don't submit; move focus to the first invalid field and scroll it into view. On Android, play the `REJECT` haptic.
4. **After an error is shown**, recheck that field on every change, so the error clears the moment the value is fixed. Don't recheck the other fields on each keystroke.
5. **Cross-field rules** (end after start, *De* and *Vers* accounts different) are checked on submit and then live, and the error sits on the second field of the pair (*Jusqu'à*, *Vers*).

Validation is client-side first, using the same zod schemas from `packages/shared` as the API. A server rejection that slipped past the client maps back onto the field when the API names it; otherwise it shows as a form-level message (see [Saving states](#saving-states)).

### Inline errors

- Errors use the M3 text field's error state: `error` color on the outline or indicator and the supporting text, plus the `error` icon as trailing icon. See [components/system-components.md#text-fields](components/system-components.md#text-fields).
- The error text replaces the helper text in the same place; the field doesn't grow or jump. If the field had no helper text, the supporting-text line is reserved only once an error appears, and the layout shift is animated with `spring.spatial.default` (or instant with reduced motion).
- Error text says what to do, in the copy from [09-content.md](09-content.md#errors): *Indique un montant*, *Le montant doit être supérieur à 0*, *Donne un nom à cette ligne*, *Choisis un jour entre 1 et 31*, *La fin doit être après le début*.
- Error color is only for the form error. An amount is never colored red, even an invalid one: the field's outline and message carry the state.
- Non-field rules that aren't errors (a pot doesn't hold enough, a move takes a line over its plan) are shown as neutral helper text in `onSurfaceVariant`, never in error color.

### Required and optional fields

- Most Pocket forms have one or two required fields (an amount, a name). Required fields carry no marker.
- Optional fields say so in their label: *Description (facultatif)*. No asterisks.
- Fields that are optional *and* rarely used sit behind *Plus d'options* (a text button that expands the rest of the form in place, `expand_more` / `expand_less`). The line editor uses it for start and end month, rollover, default account and the automatic flag; setup's line step uses the same.

### The save button

- The primary button (*Enregistrer*, *Continuer*, *Valider*) **stays enabled** when fields are invalid. Tapping it runs validation and shows what's missing. A disabled button doesn't say why it's disabled.
- Two exceptions, where disabled is the honest state:
  - an **edit** form with no changes yet: *Enregistrer* is disabled until something differs from the saved values (and disabled again if the changes are reverted by hand);
  - the **web offline**: every button that writes is disabled, with the offline banner explaining why (see [Offline and sync](#offline-and-sync)).
- While a save is in progress the button ignores further taps (no double submit). See [Saving states](#saving-states).

### Keyboard and IME

**Android**

- Forms pad themselves by the IME inset (`imePadding`) so the focused field and the primary action stay visible above the keyboard. The primary button of a sheet sits at the sheet's bottom and rides above the keyboard.
- Each single-line field sets its IME action: *Suivant* moves to the next field; the last field uses *Terminé*, which closes the keyboard and **does not submit**. Submitting is always an explicit tap, so a stray keyboard tap can't save a half-typed form.
- Field types set the right keyboard: amounts `decimal-pad`, day of month `number-pad`, names `sentences` capitalization, descriptions `sentences` with autocorrect on, tags `none` capitalization with autocorrect off, password `visible-password` off with the platform's autofill hint.
- The Add screen doesn't use the system keyboard for the amount: it uses the [Keypad](components/pocket-components.md#keypad). The system keyboard appears only when Description or Étiquettes is focused, and the keypad slides away while it does.

**Web**

- Enter in a single-line field submits the form (native `<form>` behavior). Enter in a multi-line description inserts a line break.
- `inputmode="decimal"` on amount fields, `inputmode="numeric"` on day fields, `autocomplete` set on login fields, `autocomplete="off"` elsewhere so the browser doesn't offer old amounts.
- Tab order follows the visual order; the primary button is last.

### Amounts outside Add

Everywhere except the Add screen (transaction edit, line amounts, overrides, balances, targets, the *Valider* sheet, setup), an amount is an M3 text field:

- outlined on web, filled on Android (per [components/system-components.md#text-fields](components/system-components.md#text-fields));
- label is what the amount is (*Montant*, *Montant prévu*, *Solde affiché par ta banque*, *Objectif*), suffix `€` inside the field;
- typed with tabular figures in `amount.body`; left aligned like any field value;
- on blur, the value is reformatted to French display (`1234.5` becomes `1 234,50`); the cursor position is not touched while typing;
- the field accepts a sign only where the value can be negative: an account's starting balance and *Solde affiché par ta banque* (an overdrawn current account). Everywhere else the transaction type carries the direction and a `-` is rejected with *Le montant doit être supérieur à 0*.

### Parsing French numbers

One parser in `packages/shared` (next to the money helpers), used by every amount field on both apps and by search. It returns integer cents or a reason.

| Input | Result | Rule |
|---|---|---|
| `12` | 1 200 | Whole euros |
| `12,4` | 1 240 | One decimal digit means tenths |
| `12,40` / `12.40` | 1 240 | Comma **or** dot as the decimal separator |
| `1 234,56` | 123 456 | Spaces (regular, U+00A0, U+202F) are ignored |
| `1.234,56` / `1,234.56` | 123 456 | With two different separators, the last one is the decimal separator; the other must group digits by three |
| `1234,567` | error | *Deux chiffres après la virgule au maximum* |
| `1.234` | error | A single separator followed by three digits is ambiguous (thousands or decimals?); refused with the same message rather than guessed |
| `12 €` / `€12` | 1 200 | Currency sign ignored |
| `−48` / `-48` | −4 800 | Only where the field allows a sign; both minus characters accepted |
| `0` / `0,00` | error | *Le montant doit être supérieur à 0* (except balances, where zero is valid) |
| `abc`, `12,4,5` | error | *Indique un montant* |
| above 999 999,99 | error | *Montant trop élevé* |

Why refuse `1.234` instead of guessing: Pocket is *exact* ([01-direction.md](01-direction.md#personality)); a silent misreading by a factor of 1 000 is worse than one extra keystroke.

### Saving states

Two families of save:

**Local-first (Android only):** creating, editing and deleting transactions, *Valider* on due items, *C'est fait* on pending transfers, and assigning a line in the weekly check-in. These write to the phone's queue and return immediately; there is no loading state. Sending happens in the background (see [Offline and sync](#offline-and-sync)).

**Server saves (everything on the web, and the rest on Android):** plan, accounts, pots, settings, month close, setup.

1. On tap, the button ignores further taps and the form's fields become read-only (not visually disabled; they keep their values legible).
2. If the save takes more than 300 ms, the button's label is replaced by an inline `LoadingIndicator` of the label's height, keeping the button's width ([components/system-components.md#progress-and-loading](components/system-components.md#progress-and-loading)).
3. On success: the form closes (sheet dismisses, screen pops, web detail pane shows the saved item) with the confirmation snackbar named in the relevant pattern, if any. Plain edits have no snackbar: the changed row is the confirmation.
4. On failure: the form stays open with every value intact, fields become editable again, and a message appears at the top of the form (Android: below the top app bar; web: above the first field): *Le serveur ne répond pas. Réessaie dans un moment.* with *Réessayer*. A validation error from the server goes on its field instead.
5. On a 401 the session has expired: see [Authentication](#authentication). The form's values survive the re-login and the save is retried after it.

**Accessibility.** Errors are announced when they appear (Android: the field's error semantics; web: `aria-invalid` plus `aria-describedby` on the supporting text, and on submit a polite live region reads *2 champs à corriger* before focus moves). The saving state is announced once (*Enregistrement…*) via the button's state description; success is announced by the snackbar or by the screen change.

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

| Step | What happens | Time budget |
|---|---|---|
| 1. Open | FAB (Android), *Ajouter* in the sidebar or rail (web), the launcher shortcut, or the daily reminder notification. Android: container transform from the FAB (`spring.spatial.slow`), but the keypad **accepts input from the first frame**; keys typed during the transform are not lost. | ≤ 300 ms warm; ≤ 1.5 s from a cold start via the shortcut |
| 2. Amount | The amount area is focused and empty (`0` in pencil as a placeholder, `,00 €` hidden). Digits fill from the left like a calculator display: `1`, `12`, `12,`, `12,4`, `12,40`. A third decimal digit is refused (`REJECT` haptic, nothing changes). Backspace removes one character; long-press clears (`LONG_PRESS` haptic). | ~1.5 s |
| 3. Line | Tap one of the likely-line chips. The chip fills and shows a check; the line's name replaces *Hors plan* under the amount. Tapping the selected chip again deselects it. *Autre…* (web: *Autre ligne…*) opens the [Line picker](components/pocket-components.md#line-picker) in a sheet. | ~1 s |
| 4. Save | Tap the save key (`check`, content description *Enregistrer*). `CONFIRM` haptic, the key morphs to a check, the screen closes. | ~0.5 s |

The chip **selects**, it doesn't save. A mistaken chip is fixed by tapping another one before saving; a save-on-chip design would turn every mis-tap into an edit.

### Likely lines

- For type *Dépense*: spending lines and bill lines, ranked by how many expenses were logged on them in the last 60 days, ties broken by most recent use. Weekly lines rank the same way.
- Up to five chips in two rows, then *Autre…* as the last chip. Each chip: the group's 24dp avatar and the line name, truncated after one line ([components/system-components.md#chips](components/system-components.md#chips)).
- The order is **recomputed once a day** (first open of the day), not after each save, so chips don't move under the thumb between two expenses.
- A line's own default account doesn't affect ranking.
- In the first weeks, before there's history, chips are the spending lines in Plan order.
- Archived lines never appear. Lines whose plan for this month is zero still appear if used recently (they may have been moved to zero on purpose; the person can still log on them).

### Defaults

| Field | Default | Changes when |
|---|---|---|
| Type | *Dépense* | The type switch at the top; *Remboursement* is a switch in the expense's options |
| Date | Today (*Aujourd'hui*) | Changed in Entry options; future dates are not selectable (a future expense is a plan: use a one-off line) |
| Account | The global *Compte par défaut* | A selected line has its own default account: the account follows the line. If the person picked an account by hand first, their pick wins and the line doesn't override it. |
| Line | none (*Hors plan*) | A chip or the Line picker |
| Description, Étiquettes | empty | Entry options |
| Paid from a pot | off | Entry options, *Payé avec la poche…* |
| *Compte pour* | the budget month containing the date | Set automatically by the counts-for rule, or by hand |

### Switching type

The type is a native segmented button at the top of Add with three segments, *Dépense*, *Revenu*, *Virement* ([components/system-components.md#segmented-buttons](components/system-components.md#segmented-buttons), [components/pocket-components.md#entry-options](components/pocket-components.md#entry-options)). *Remboursement* is not a fourth segment: four French labels don't fit a 328dp row, and a refund is an expense in reverse on the same line, so it is a switch (`undo`) in the expense's options. When it's on, it shows as an extra chip in the options row, so it's never set silently.

Switching type keeps the amount and date; it resets the line if the line doesn't fit the new type.

| Type | Line chips show | Account fields | Notes |
|---|---|---|---|
| *Dépense* | Likely spending and bill lines | *Compte* | Default |
| *Revenu* | Income lines, those **due this month and not settled first**, then others | *Compte* (follows the line's default) | Counts-for suggestion applies. Income with no line still counts. |
| *Remboursement* | Spending lines, ranked like *Dépense* | *Compte* | Lowers the line's spending. With no line, it lowers *Hors plan* spending. |
| *Virement* | Savings lines not yet settled this month (a transfer into their pot settles them) | *De* and *Vers* replace *Compte*. *Vers* lists accounts **and** pots. | No line is needed. *De* and *Vers* must differ: *Choisis deux comptes différents*. |

The Add screen's content description follows the type: *Nouvelle dépense*, *Nouveau revenu*, *Nouveau virement*, *Nouveau remboursement*.

Adjustments are not created from Add; they come from *Corriger le solde* on an account.

### Paid from a pot

For an expense paid by card but meant to come out of a pot (the holiday paid from *Voyage*). See [Pots and pending transfers](#pots-and-pending-transfers) for what happens next.

1. In Entry options, tap *Payé avec la poche…*. A sheet (Android) or menu (web) lists pots with their available amount (balance minus anything already *à reprendre*).
2. Pick a pot. The option now reads *Payé avec la poche Voyage*, with the pot's pocket-shaped avatar.
3. Under the amount, a pencil line says what will happen: *180 € à reprendre de la poche Voyage* (the existing glossary string, with the amount live as you type).
4. **Shortfall**: if the amount is above what the pot has available, the line becomes the information string *La poche Voyage contient 120 €. Les 60 € restants comptent dans ce mois.* It is information, in `onSurfaceVariant`, not an error; saving is allowed.
5. Save. Pocket records the expense on the paying account, marked as paid from the pot for the covered part, and creates a pending transfer pot → paying account for the covered amount.

The line chip is still useful here (the holiday on *Vacances*): the line's spending shows it, but the part covered by the pot doesn't reduce *Reste à dépenser*.

### Counts-for suggestion

The counts-for rule ([../spec/02-concepts.md#transaction](../spec/02-concepts.md#transaction)): a transaction on a dated line that falls within 7 days before that line's due date in the next budget month counts for that next month.

- As soon as the selected line and date meet the rule, Entry options shows an extra chip with `event_repeat`: *Compte pour décembre*. It appears with `spring.effects.default`; no dialog, no confirmation.
- Tapping it opens a two-item menu: the two candidate months (*Compte pour novembre*, *Compte pour décembre*). Only the containing month and the suggested one are offered from Add; any other month is set from the edit screen.
- If the person changes the date or line so the rule no longer applies, the chip disappears and the month falls back to the containing month, unless they had set it by hand (a manual choice stays until they change it).
- The same chip appears on the transaction row afterwards ([Transaction row](components/pocket-components.md#transaction-row)).

### Offline

Saving on Android never needs a connection. The expense goes into the phone's queue, Home and Activity include it at once, and the row carries the pending marker until it's sent. The first time something is queued while offline, the snackbar *Enregistrée sur le téléphone. Envoi dès que possible.* shows, on Home too; later saves in the same offline period are silent (the [Sync status](components/pocket-components.md#sync-status) shows the count). See [Offline and sync](#offline-and-sync).

The web doesn't have this path: offline, *Ajouter* is disabled (see [Offline and sync](#offline-and-sync)).

### After saving

| Opened from | After save |
|---|---|
| Home (FAB) | Add collapses into the FAB, Home plays [the number settles](06-motion-haptics.md#the-signature-moment-the-number-settles). **No snackbar.** Undo is available by deleting the transaction from Activity. |
| Activity, Plan, Comptes, a line detail | Add collapses into the FAB; snackbar *Dépense enregistrée* with *Annuler* (8 s). In Activity the new row appears in its day, under its day header. |
| Launcher shortcut or notification | Add opens on top of Home, so saving lands on Home and plays the settle. Back without saving also lands on Home. |
| Web, any page | The dialog closes; snackbar *Dépense enregistrée* with *Annuler*, except when the page underneath is Home, which settles like Android. |

For other types the snackbar names the type: *Revenu enregistré*, *Virement enregistré*, *Remboursement enregistré*.

Saving keeps nothing on Add. The next open starts empty with fresh defaults; no "add another" loop.

### Validation

- Save with no amount or `0`: `REJECT` haptic, the amount area shows the error state and *Indique un montant* below it, TalkBack announces it. Nothing else is required.
- *Virement* with the same account on both sides: *Choisis deux comptes différents* on *Vers*.
- Too many digits are prevented by the keypad rather than reported (six digits before the comma; the seventh is refused with `REJECT`).
- Leaving Add with an amount typed or an option changed asks first: see [Leaving unsaved changes](#leaving-unsaved-changes).

### Web differences

- Expanded and medium: Add is a dialog (scales from 0.96 and fades, `spring.spatial.default`). Compact: a full-screen dialog, same as Android's layout.
- With a fine pointer and a physical keyboard, the on-screen keypad is hidden; the amount area is a real input in `amount.entry` style that takes digits, `,` and `.` (both become the decimal comma), Backspace, and Enter to save. With a coarse pointer or at compact width, the keypad shows.
- Focus starts in the amount. Tab order: type switch, amount, line chips, *Autre…*, entry options, *Enregistrer*.

### Accessibility

- The amount area is announced as *Montant, 12 euros 40* (not "12 virgule 40"). Each key has a label (*Virgule*, *Effacer*; long-press action *Tout effacer*).
- The line chips are a single-select group; selection is announced (*Courses, sélectionnée*).
- After saving on Home, a polite announcement reads the new figure: *Reste à dépenser : 412 euros 30* (Home's live region, see [Hero amount](components/pocket-components.md#hero-amount)).

---

## Editing, deleting and undo

### Opening a transaction

- **Android**: tap a [Transaction row](components/pocket-components.md#transaction-row) anywhere (Activity, line detail, account history, search results) to push the transaction screen. It's a full screen, not a sheet: it has up to nine fields and the keyboard needs the room. Top app bar: `close`, the type as title (*Dépense*), `delete` as an action, and *Enregistrer* as a text button (disabled until a change, see [Forms and validation](#the-save-button)).
- **Web**: the transaction opens in the detail pane at expanded width and up, or as its own page below that. See [List-detail on web](#list-detail-on-web).
- There is no read-only view mode: the screen is the form.

Fields, in order: *Montant*, type (menu), *Ligne*, *Date*, *Compte* (or *De* / *Vers*), *Description (facultatif)*, *Étiquettes*, *Compte pour*, *Payé avec la poche…*. Fields that don't apply to the type are absent, not disabled.

Rules:

- Type can switch among *Dépense*, *Revenu* and *Remboursement*. A *Virement* or an *Ajustement* can't change type (delete it and add the right thing). An *Avant Pocket* entry can change only its amount and line.
- An entry that logged itself (automatic line) edits like any other. Changing its amount doesn't change the line's plan.
- A transaction still in the Android queue can be edited; the edit replaces the queued operation rather than adding another.

### Deleting

Three ways in, one result:

| Where | How |
|---|---|
| Transaction screen (both apps) | `delete` in the top app bar (Android) or the detail pane's toolbar (web) |
| Activity row, Android | Swipe from the end edge towards the start (right to left) |
| Activity row, web | `more_vert` on the row (visible on hover and focus) → *Supprimer* |

No confirmation dialog. The row collapses (`spring.spatial.default` height, `spring.effects.fast` fade) and the snackbar shows *Dépense supprimée* with *Annuler*. For other types: *Opération supprimée*.

**Swipe to delete (Android)**

- Only end-to-start. Start-to-end does nothing: the left edge is the back gesture's territory, and one direction is easier to learn.
- The row follows the finger; behind it, `surfaceContainerHighest` with the `delete` icon in `onSurfaceVariant` at the trailing edge. No red.
- Threshold at 40% of the row's width: past it, the icon scales to 1.2 with `GESTURE_THRESHOLD_ACTIVATE`; back under, `GESTURE_THRESHOLD_DEACTIVATE`. Release past the threshold deletes; release before springs back.
- Swipe is available in Activity, search results and account history. Not on Home (rows there summarise lines, not transactions) and not on due or pending rows (those have their own actions).
- Accessibility: every swipeable row exposes a custom action *Supprimer*, so TalkBack and switch users never need the gesture.

**Deleting an automatic entry.** If the deleted transaction was logged by an automatic line, that occurrence doesn't get logged again silently. It comes back as *À valider* on its line (still counting at the planned amount), so a wrongly logged rent can be re-entered with the right amount or skipped with *Pas ce mois-ci*.

**Deleting a paid-from-pot expense** also removes its pending transfer if not yet done. If the transfer was already marked *C'est fait*, the transfer stays (it happened at the bank) and only the expense goes.

### Undo

- The snackbar stays 8 seconds, or longer if Android's *Time to take action* accessibility setting or a screen reader asks for it ([components/system-components.md#snackbars](components/system-components.md#snackbars)). It never auto-dismisses while focused.
- One snackbar at a time. A second deletion replaces the first snackbar; the first deletion stands.
- *Annuler* restores the transaction exactly (same id, same values), the row expands back in place, and nothing else is shown.
- Undo is a soft delete on the server: the delete is sent at once (so the web sees it) and *Annuler* sends a restore. Soft-deleted rows are purged later by the server; that's the builder's call.
- Edits have no undo. The person made the edit on purpose and can edit again.

**Undo across the offline queue (Android)**

| State of the deleted transaction | *Annuler* does |
|---|---|
| Created offline, not yet sent | Removes both the create and the delete from the queue. Nothing is ever sent. |
| Sent, deletion still queued | Removes the delete from the queue. |
| Sent, deletion already sent | Queues a restore. |

If the restore fails because the server already purged the row (unlikely within seconds), the failure is shown like any sync failure.

### Editing in a closed month

Transactions in a closed month stay editable: corrections and late receipts really happened, and balances must stay right ([../spec/02-concepts.md#month-close](../spec/02-concepts.md#month-close)).

1. Opening a transaction whose month is closed shows a note above the first field, `info` icon, `bodyMedium`, `onSurfaceVariant`: *Novembre est clôturé. La différence sera reportée sur décembre.*
2. Saving recalculates the closed month's actual figures. The difference with its snapshot shows on that month as *Modifié après clôture : −12 €* (`labelSmall`, `edit_calendar`).
3. The same difference is carried into the current open month as a carried entry: Home's figures move, and the month's Activity shows a row *Report de novembre* with the amount, which can be opened but not edited (it follows the closed month).
4. The leftover choice made at close is not redone.

The same applies to deleting, adding a late transaction dated in a closed month, changing a date across the boundary, and changing *Compte pour* into or out of a closed month. When the edit moves money between two closed months, each shows its own *Modifié après clôture*; the net goes to the open month.

---

## Leaving unsaved changes

Applies to every form: Add, the transaction screen, line, group, account and pot editors, the move-money sheet, settings forms, and the steps of setup and month close.

### Rules

- A form **has changes** when at least one value differs from its starting value. Typing then deleting back to the original is no change. On Add, the starting values are the defaults, so an amount other than empty or any changed option counts.
- No changes: leaving is immediate, with the normal back animation. No dialog.
- Changes: leaving asks once, with the dialog from [09-content.md](09-content.md#confirmation-dialogs): title *Abandonner les modifications ?*, no body, buttons *Abandonner* and *Continuer l'édition*.
- *Continuer l'édition* is the default (focused) button and the result of dismissing the dialog (scrim tap, back).
- The dialog never appears after a successful save, or when leaving is caused by the app (session expiry keeps the values; see [Authentication](#authentication)).
- Setup and month close write nothing until their step's *Continuer* or final button, so leaving them follows the same rule per step. Setup's finished steps are already saved and are never lost.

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

The dialog moves focus to *Continuer l'édition*. On close, focus returns to the control that triggered the leave (or to the field that had focus if the person chose to continue).

---

## Empty, loading and error states

### Loading

Thresholds from [06-motion-haptics.md](06-motion-haptics.md#loading):

| Wait | Show |
|---|---|
| Under 300 ms | Nothing. The previous content stays, or the page is blank for that moment. |
| 300 ms to 2 s | Lists: skeleton rows. Whole screens with no structure yet: `LoadingIndicator`. |
| Over 2 s, or unknown | `LoadingIndicator` plus one line saying what's happening (*Synchronisation…*, *Préparation de l'export…*). |

### Skeleton rules

- Skeletons are static `surfaceContainerHigh` blocks shaped like the real component: for a [Transaction row](components/pocket-components.md#transaction-row), a 40dp circle, two text bars (60% and 35% of the text width, `corner.full`) and a right-aligned amount bar. Never shimmer, never pulse.
- Show as many skeleton rows as fit the viewport, at most eight.
- **Never skeleton a number with a fake value.** The hero never shows `0,00 €` while loading: it shows a block the height of `amount.hero` and the label *Reste à dépenser* above it. A wrong number for 400 ms is worse than no number.
- On Android, if cached data exists, **show the cache, not a skeleton**, and refresh in place. Skeletons appear only on a first load with nothing cached (just after login).
- Day headers, section titles and the top app bar are real from the first frame; only the data is skeleton.

### Empty states

Use the [Empty state](components/pocket-components.md#empty-state) component: one 40dp Material Symbol in `onSurfaceVariant`, a `headlineSmall` sentence, and at most one action. Copy from [09-content.md](09-content.md#empty-states). Placement: `space.12` from the top of the region, centered, inside the region that is empty (a section of Home, not the whole screen).

| Kind | Example | Rule |
|---|---|---|
| Nothing exists yet | Home before setup, Accounts with no pots | Invite the one action that fills it (*Commencer*, *Créer une poche*) |
| Nothing in this period | Activity for a month with no operations | Action to add (*Ajouter une dépense*); only in the current month. Past months say the headline only. |
| Filtered to nothing | Search with no results | Offer to clear (*Effacer la recherche*) |
| Done, nothing left | *Tout est passé ce mois-ci* | No action; it's a good state, said plainly |
| Not available yet | *Les rapports apparaissent après ton premier mois clôturé* | No action |

Home before setup uses the 96dp outlined pocket shape instead of a symbol ([05-shape-elevation.md](05-shape-elevation.md#the-pocket-shape)).

### Errors

| Kind | Shown as | Copy |
|---|---|---|
| A field is invalid | Inline on the field | See [Forms and validation](#inline-errors) |
| A save failed | Message at the top of the form, values kept | *Le serveur ne répond pas. Réessaie dans un moment.* + *Réessayer* |
| One section of a page failed to load | Inside that section, replacing its content: `sync_problem` 24dp, one line, *Réessayer* text button. The rest of the page works. | *Impossible de charger cette partie.* |
| Whole screen failed, nothing cached | Empty state with `cloud_off` | *Le serveur ne répond pas. Réessaie dans un moment.* + *Réessayer* |
| Whole screen failed, cache exists (Android) | The cached screen, plus [Sync status](components/pocket-components.md#sync-status) | none on the screen itself |
| Web offline | Banner under the top of the page | *Pas de connexion. Les modifications ne sont pas enregistrées.* |
| Session expired | See [Authentication](#authentication) | *Ta session a expiré. Reconnecte-toi.* |

Rules:

- **Errors never replace data that's still valid.** Stale data with a note beats an error screen.
- **Retry**: background work (sync, refresh) retries by itself with backoff; anything the person started gets a *Réessayer* button. After *Réessayer*, the button shows the loading state; a second failure shows the same message again (no escalating copy).
- Pull to refresh ([components/system-components.md#pull-to-refresh](components/system-components.md#pull-to-refresh)) on Home, Activity and Comptes on Android triggers a sync and a refetch. The web has no pull to refresh; data refetches when the tab regains focus.
- Error icons (`warning`, `error`, `sync_problem`) never sit next to an amount.

### Accessibility

Loading regions set `aria-busy` (web) or a *Chargement* state description (Android) instead of announcing every skeleton. An empty state's headline is a heading. Errors that appear without user action (a section failing) are announced politely, once.

---

## Offline and sync

### Android: the queue

The phone keeps two things: a **cache** of what it last received (current and previous 12 budget months, the plan, accounts, pots) and a **queue** of operations it hasn't sent.

What can be done offline:

| Offline on Android | |
|---|---|
| Works, queued | Add any transaction; edit and delete transactions; *Valider* a due item; *C'est fait* on a pending transfer; assign a line to an unplanned expense in the weekly check-in; undo any of these |
| Works, read-only | Home, Activity, search (on cached months), Plan, Comptes, Les mois à venir |
| Needs a connection | Plan and line edits, move money, accounts and pots edits, *Corriger le solde*, month close and reopen, setup, settings, export, log in |

Actions that need a connection are shown but disabled offline, and a single line explains it where the action would be: *Disponible en ligne* (Android: supporting text in the sheet or a tooltip-like line under the disabled button; never a dialog).

**Optimistic figures.** Home, line progress and account balances include queued operations, computed on the phone with the same formulas as the server (see [Decisions](#decisions)). The number settles offline exactly as online.

**When it sends.** After each queued save (if online), when connectivity returns, when the app comes to the foreground, and on pull to refresh. Operations are sent in order, one batch per sync, each with a client-generated id so a resend is never a duplicate.

**Retries.** Network failures retry with backoff (about 5 s, 30 s, 2 min) and then wait for the next trigger. They don't count as failures: the status stays *hors ligne* or *en attente*. A **rejection** by the server (validation, a deleted account) is a failure: that operation stops, the others continue.

### Pending markers on rows

- A transaction that isn't on the server yet shows `sync` at 18dp after its meta line (date, account), in `onSurfaceVariant`, content description *Pas encore envoyée*. See [Transaction row](components/pocket-components.md#transaction-row).
- A failed operation shows `sync_problem` instead, with *Pas envoyée*. Tapping the row opens it with a note at the top: the server's reason in plain words, and the actions *Réessayer* and *Supprimer*.
- An unsent transaction is still **real**: ink, upright, solid. It is never dashed or pencil, which would mean planned. Unsent is a delivery state, not a kind of money.

### Sync status

The [Sync status](components/pocket-components.md#sync-status) component shows only when there's something to say. Android: in Home's and Activity's top app bar. Web: at the bottom of the sidebar (expanded) or the top of the page (compact, medium).

| State | Icon | Text | Tap |
|---|---|---|---|
| All sent, online | none (hidden) | | |
| Offline, nothing queued | `cloud_off` | *Pas de connexion* | Sheet explaining what works offline |
| Offline, queued | `cloud_off` | *Pas de connexion, 2 opérations pas encore envoyées* | Sheet listing queued operations |
| Sending | `sync` (rotating, stops with reduced motion) | *Synchronisation…* | |
| Failed | `sync_problem` | *3 opérations n'ont pas pu être envoyées.* | Sheet listing failures, *Réessayer* |

Failures use `error` color on the icon only; the text stays `onSurface`. There's no notification for sync state.

### Conflicts

Pocket has one user and two devices, so conflicts are rare and **last write wins**, per record, by the time the server receives the write.

- An offline edit sent after the same transaction was changed on the web replaces the web change. The transaction screen then shows a note, `info` icon: *Modifiée ailleurs, puis remplacée par cette version.* The note stays until the transaction is next edited.
- An offline edit to a transaction deleted on the web restores it with the edit (the later write wins), with the same note.
- An offline delete of a transaction edited on the web deletes it.
- An expense queued on a line that was archived meanwhile is accepted (archived lines keep history). On a line that was deleted, it's accepted as *Hors plan*, with the note *Sa ligne a été supprimée entre-temps.*
- An expense queued for a month that was closed meanwhile is a late transaction: it's accepted and handled by *Modifié après clôture* (see [Month close](#month-close)).

### Web: online only

- When the browser goes offline (or the API stops answering for more than 10 s), a banner appears at the top of the content: *Pas de connexion. Les modifications ne sont pas enregistrées.* `cloud_off` icon, `surfaceContainerHigh`, not dismissable, gone automatically when back online.
- The page keeps showing what it has. Every control that writes is disabled: *Ajouter*, *Enregistrer*, *Valider*, *C'est fait*, row menus' write actions. Forms already open keep their typed values so they can be saved when the connection returns.
- Nothing is queued on the web. That's deliberate: two queues on two devices is how conflicts start.

### Session expiry

Covered in [Authentication](#authentication). The queue is never dropped by an expired session.

### Accessibility

Sync status changes are announced politely only on transitions to *Pas de connexion* and to failure, not on each send. The pending marker's content description is part of the row's description: *Café, 3 euros 20, Compte courant, pas encore envoyée*.

---

## Confirmations and destructive actions

**Prefer undo.** A dialog interrupts every time to protect against a rare mistake; undo costs nothing when there's no mistake. Pocket confirms only when undo can't fully restore the state, or when the consequence is far from where the person is looking.

| Action | Pattern | Copy |
|---|---|---|
| Delete a transaction | Undo snackbar | *Dépense supprimée* / *Opération supprimée* |
| *Valider* a due item | Undo snackbar | *Électricité validée : 71,20 €* |
| *C'est fait* on a pending transfer | Undo snackbar | *Virement noté* |
| *Corriger le solde* | Undo snackbar | *Solde corrigé : ajustement de −12,40 €* |
| Move money between lines | Undo snackbar | *20 € pris sur Cadeaux pour Sorties* |
| Skip an occurrence (*Pas ce mois-ci*) | Undo snackbar | *Électricité : pas ce mois-ci* |
| Archive a line | Undo snackbar | *Ligne archivée* |
| Archive an account | Undo snackbar | *Compte archivé* |
| Delete a line with no transactions | Undo snackbar | *Ligne supprimée* |
| Delete a line with history | Dialog, archive offered first | 09: *Supprimer « Courses » ?* |
| Delete an account | Dialog; only possible with no operations | 09: *Supprimer « Livret A » ?* |
| Delete a group | Only when it has no lines (archived included). Undo snackbar. Otherwise the menu item is disabled with *Déplace ou supprime ses lignes d'abord.* | *Groupe supprimé* |
| Delete a pot | Only when its balance is zero and nothing is *à reprendre*; undo snackbar. Otherwise disabled with *Vide la poche d'abord.* | *Poche supprimée* |
| Delete a tag | Removes it from all its operations; undo snackbar | *Étiquette supprimée* |
| Remove a month override | Undo snackbar | *Montant de décembre retiré* |
| Change the month start day | Dialog: the current month keeps its dates, the next one is the transition month | *Changer le début du mois ?* / *Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er.* / *Changer*, *Annuler* |
| Close a month | The flow's final button is the confirmation; no extra dialog | *Clôturer novembre* |
| Reopen a month | Dialog | 09: *Rouvrir juillet ?* |
| Log out | Immediate, unless operations are unsent: then the 09 dialog | *2 opérations ne sont pas encore envoyées* |

### Archive versus delete

- **Archive** is the normal way to stop something. It keeps history, can be undone at any time with *Désarchiver*, and is the action offered first in menus. Archived lines and accounts are listed under a collapsed *Archivées* / *Archivés* section at the bottom of Plan and Comptes.
- **Delete** is for mistakes: a line created by error, an account typed twice. When deleting would lose history, the dialog says what happens and offers *Archiver* as the first button.
- Archiving a line ends it from the current month on: its future planned amounts disappear from Les mois à venir; the current month keeps any transactions already on it and its plan for this month. Archiving an account with a non-zero balance is allowed (the bank account was closed and the balance is stale); its balance stops counting in totals.

### Dialog rules

- Title is the question, body the consequence, buttons are verbs ([09-content.md](09-content.md#confirmation-dialogs)). M3 basic dialog on both apps ([components/system-components.md#dialogs](components/system-components.md#dialogs)).
- The destructive button's text is `error` color; it is never the focused default. Focus starts on the safe choice (*Annuler*, or *Archiver* when offered).
- Never stack a dialog on a dialog. Never confirm then also offer undo for the same action.

---

## Search and filter

Applies to Activity. Uses [Search](components/system-components.md#search), [Chips](components/system-components.md#chips), [Day header](components/pocket-components.md#day-header) and [Transaction row](components/pocket-components.md#transaction-row).

### Entry

- **Android**: the M3 search bar at the top of Activity, placeholder *Rechercher une opération*. Tapping it expands the search view (full screen) with the filter chips row beneath the field. Back collapses it and restores the month view.
- **Web**: a search field at the top of the list pane (expanded) or the page (compact, medium), always visible. The filter chips row sits under it.

### What a query matches

The query is matched against several things at once; a transaction is a result if **any** of these match.

| Matches | How |
|---|---|
| Description | Contains the words, case and accents ignored (*vetérinaire* finds *Vétérinaire*) |
| Line name, group name | Same |
| Tag name | Same |
| Account and pot name | Same |
| Amount | If the query parses as an amount with the [French parser](#parsing-french-numbers): `12,40` or `12.40` matches exactly 12,40 €; `12` matches every amount from 12,00 € to 12,99 €; `12,4` matches exactly 12,40 € |

Search runs as you type, 250 ms after the last keystroke, from the first character.

### Filters

The chips row: *Période*, *Ligne*, *Étiquette*, *Compte*, *Type*. Each is a filter chip with a dropdown arrow; once set, it shows the value (*Courses*, *Voyage 2026*, *Compte courant*) and a filled style, and the arrow becomes `close` to clear it.

| Filter | Picker | Values |
|---|---|---|
| *Période* | Date range picker ([Pickers](#pickers)) with quick choices *Ce mois-ci*, *Mois dernier*, *Cette année*, *Tout* | Default *Tout* when a query or another filter is set |
| *Ligne* | Line picker, multi-select, with *Hors plan* as a choice at the top | |
| *Étiquette* | List of tags, multi-select | |
| *Compte* | List of accounts and pots | |
| *Type* | *Dépense*, *Revenu*, *Remboursement*, *Virement*, *Ajustement*, *Avant Pocket* | |

- Filters combine with AND across chips and OR within a chip.
- With no query and no filter, Activity is the current budget month (Month switcher visible). Setting a query or any filter switches to search mode: the Month switcher hides and *Période* governs the scope, default *Tout* ("When did I last pay the vet?" needs all time).
- *Effacer les filtres* appears at the end of the row once two or more filters are set.
- Opening a line's history from Plan or Home is Activity with the *Ligne* filter set.
- **Web**: query and filters live in the URL so a search can be reloaded and the back button undoes a filter change. **Android**: they survive leaving and returning to Activity within the session, and reset on cold start.
- **Android offline** searches the cached months only. If *Période* reaches beyond them, a line under the chips says *Pas de connexion : recherche sur les 13 derniers mois.*

### Results

- Grouped by day, newest first, under [Day headers](components/pocket-components.md#day-header). Day headers include the year when it isn't the current year (*Lundi 7 décembre 2025*).
- Above the results, one summary line in `bodyMedium`: *8 opérations, 214,60 € au total*. The total is expenses minus refunds, the same rule as *spent*. When the results are only income, the total is income; when they mix income or transfers with expenses, those aren't added and the line says *8 opérations, 214,60 € de dépenses*. This is the "total a tag" feature from the spec.
- **Highlighter on matches**: the matched characters in description, line, tag or account names get a `pocket.highlight` background with `pocket.onHighlight` text; an amount match highlights the whole amount. This is the one place where several highlights per screen are allowed ([02-color.md](02-color.md#the-highlighter-where-its-allowed)). Filters alone highlight nothing.
- Results are the same rows as anywhere else: tap to edit, swipe to delete on Android, with undo.
- Results load in pages of 50 as you scroll, with skeleton rows at the end while loading.

### No results

- With a query: the 09 empty state *Aucune opération pour « vétérinaire »* with *Effacer la recherche*.
- Filters only: *Aucune opération avec ces filtres* with *Effacer les filtres*.
- Query and filters: the query version, and the action clears the filters first (*Effacer les filtres*), since filters are the likelier cause.

### Accessibility

The result count is announced politely after each search settles (*8 opérations*). Highlighted matches aren't announced differently. Each filter chip announces its state (*Ligne : Courses, filtre actif*).

---

## Pickers

One table for every picker in Pocket. The choice of container follows M3: a **menu** for short lists chosen from a field, a **bottom sheet** on Android when the list is long, searchable or shows extra information, a **dialog** for the system date picker. On web, sheets become popovers anchored to the field at medium width and up, and bottom sheets at compact width.

| Picker | Items | Android | Web (medium and up) | Notes |
|---|---|---|---|---|
| Account | Usually 3 to 6 | Exposed dropdown menu; each item: account avatar, name, balance (`amount.small`, ink) | Select-style menu, same content | Archived accounts excluded. On *Vers* in a transfer, pots are listed under their account, indented. |
| Line | 10 to 60 | [Line picker](components/pocket-components.md#line-picker) in a modal bottom sheet, with a search field, grouped by group with [Group headers](components/pocket-components.md#group-header) | Combobox popover: type to filter, arrows to move, Enter to choose | Shows only lines that fit the context (type on Add, kind in move money). *Hors plan* is the first item where a transaction can have no line. |
| Group | 5 to 15 | Exposed dropdown menu with group avatars | Select menu | *Nouveau groupe* at the bottom opens the group editor |
| Icon | The curated list from [07-iconography.md](07-iconography.md#group-icons) | Bottom sheet, grid of 48dp cells grouped by theme with `titleSmall` theme titles | Popover grid, 40px cells | Selected cell: `secondaryContainer` fill and a check badge. Arrow keys move in the grid on web. |
| Color | The ten group colors | Inline in the editor: a row of ten 40dp swatches, wrapping | Same, 32px | Each swatch has its French name as label (*Menthe*); selected has a check. Never a free color picker. |
| Date | Any past day up to today | Chips *Aujourd'hui*, *Hier* inline, then the M3 date picker dialog for anything else | Same chips, then the M3-styled date picker in a popover; the field also accepts typing `07/12/2026` | Monday-first weeks. Future days are disabled on transactions. |
| Date range | Two dates | M3 date range picker, full-screen dialog | Two-month popover range picker | Quick choices first (see [Search and filter](#filters)) |
| Month | Budget months | Bottom sheet: a year with `chevron_left` / `chevron_right` and a 3 × 4 grid of month names | Popover with the same grid | Used for *À partir de*, *Jusqu'à*, override months, *Compte pour*, the Month switcher's jump. Closed months show a small filled dot, the current month the highlighter marker. Months that can't be chosen (before the first budget month, closed months for plan edits) are disabled. One exception: *À partir de* on a bill line that has an end month (a loan, an instalment purchase) can go back up to 10 years, so payment counts start at the real first payment. Months before Pocket create no due items and no entries. |
| Day of month | 1 to 31 | Dialog with a 7-column grid of 31 numbers (not a calendar: no weekdays) | Popover grid | Helper under 29, 30, 31: *Les mois plus courts : le dernier jour.* Error from 09 if typed out of range. |
| Frequency | The seven options in the 09 glossary | Exposed dropdown menu | Select menu | *Chaque semaine* only for spending lines. *Une seule fois* then asks a month. Every-N-months options ask the first month. |
| Pot | Pots with available amount | Bottom sheet list with pocket avatars | Menu | Used by *Payé avec la poche…*, leftover, *Couvrir avec une poche* |
| Type (Add, edit) | Four types | Menu | Menu | See [Switching type](#switching-type) |

Rules:

- A picker shows the current value selected when it opens, scrolled into view.
- Choosing in a single-select picker closes it immediately; multi-select pickers (filters) have *Appliquer* at the bottom of the sheet on Android and apply live on web.
- Sheets and popovers never contain a second sheet. *Nouveau groupe* replaces the menu with the editor.
- `SEGMENT_TICK` haptic on selection in grids and menus (Android).
- Accessibility: menus and grids expose list or grid semantics with position (*Menthe, 4 sur 10, sélectionnée*); the day grid says *Le 15*; the month grid says *Juillet 2027, clôturé* where relevant.

---

## Month navigation

Uses the [Month switcher](components/pocket-components.md#month-switcher): `chevron_left`, the month name (tap opens the month picker), `chevron_right`.

### Where it appears

| Screen | Month switcher | Range |
|---|---|---|
| Home | No. Home is always the current budget month. | |
| Activity | Yes (hidden in search mode) | First budget month to the current one. Not future months: transactions can't be dated in the future. |
| Plan | Yes | First budget month to 24 months ahead |
| Rapports (web) | Yes, for *spending by group* | First to current |
| Les mois à venir, Vue année | No: they show many months at once | |
| Month close | No: it's about one month, named in the title | |

The selected month is **shared** between Activity, Plan and Rapports during a session, so looking at July in Activity then switching to Plan shows July's plan. It resets to the current month on a cold start (Android), on page load (web), and on Android after the app has been in the background for 30 minutes.

### Moving

- Chevrons step one budget month. `SEGMENT_TICK` haptic; content slides with shared axis X in the direction of time ([06-motion-haptics.md](06-motion-haptics.md#transitions-between-screens)).
- Tapping the name opens the month picker to jump.
- No horizontal swipe between months: Activity rows already swipe, and the edges belong to the back gesture.
- At the ends of the range, the chevron is disabled.
- The month name follows [03-typography.md](03-typography.md#dates-and-time): *Juillet*, *Juillet 2027* outside the current year, with the date range under it in `bodySmall` when the start day isn't the 1st: *5 juil. → 4 août*.

### Back to today

When the switcher is not on the current month, a text button *Ce mois-ci* appears next to it (Android: in the top app bar's actions; web: right of the switcher). It jumps back with the slide in the right direction. It isn't shown on the current month.

### Kinds of month

| Month | Looks | Can do |
|---|---|---|
| **Current** (open) | Ink for actuals, pencil for plan, as everywhere | Everything |
| **Past, not closed** (the previous month before its close) | Like current, plus a row at the top: *Novembre est terminé* with *Clôturer novembre* | Everything, plus close |
| **Closed** | The name has a filled dot and *Clôturé* in `labelMedium` under it. Plan amounts are read-only (from the snapshot). Actuals are ink. | Edit and add transactions (they carry, see [Editing in a closed month](#editing-in-a-closed-month)). *Rouvrir* in the overflow menu (only the most recently closed month; see [Month close](#reopening)). |
| **Future** | Everything in pencil: planned amounts only, slanted, no actual column. A note under the switcher: *Mois à venir : seulement le plan.* | Change plan amounts for this month (overrides), edit lines |

### Editing plan amounts from a month

When a line's amount is changed while a specific month is selected in Plan, Pocket asks the scope inline in the line editor (two radio options, not a dialog): *Changer pour ce mois seulement* (creates a month override; the field label becomes *Montant différent pour décembre*) or *Changer pour tous les mois* (changes the line; affects every month that isn't closed). Default: this month only when the month isn't the current one; all months when it is the current month. Closed months offer neither.

### Accessibility

The switcher announces *Mois précédent* / *Mois suivant* for the chevrons and *Décembre, du 5 décembre au 4 janvier, mois en cours* for the name. Changing month moves no focus; the region's new heading is announced politely.

---

## Planned vs real

The rules that keep principle 3 true on every screen: *plan and actual never share a cell*. Visual rules are in [03-typography.md](03-typography.md#pencil-and-ink) and [02-color.md](02-color.md#the-pocket-layer); this is how screens apply them.

### What counts as which

| Real (ink) | Planned (pencil) |
|---|---|
| Transactions, including auto-logged and *Avant Pocket* entries | Line amounts and overrides |
| Actual totals (spent on a line, month actual in the grid) | Due items not yet settled (*À valider*, automatic ones before their day) |
| Account and pot balances | Pending transfers (*Virement à faire*, *à reprendre*) |
| A closed month's snapshot actuals | Future months, coming months, projections of pots and loans |
| | *Marge prévue* |

**Mixed figures.** *Reste à dépenser*, *par jour* and *cette semaine* combine actuals with the plan of what's still due. They describe the present state, so they are ink. Coming months' margins are entirely planned, so they are pencil.

### Rules

1. **One figure, one kind.** A cell, a field or a chip shows either a planned or a real amount, never a value that is sometimes one and sometimes the other. When a due bill gets validated, its row changes from pencil to ink with the [due confirmation motion](06-motion-haptics.md#smaller-moments); it doesn't silently swap a number in place.
2. **Real first.** When both appear side by side, real comes first: *92 € sur 140 €*, columns *Réel* then *Prévu*, the year grid's current month with ink above and pencil beneath.
3. **Name them when both are present.** Any view showing both kinds in one place labels them: column headers *Réel* and *Prévu* in tables and the year grid; *sur* between the two in rows. Where a view has only one kind (coming months), the style is enough, plus *prévu* in the section label (*Marge prévue*).
4. **Never prefill.** Future months never display a planned amount in a place where an actual will appear. The actual column of a future month is empty, not a copy of the plan.
5. **Planned cents hide when zero, real cents always show** ([01-direction.md](01-direction.md#design-decisions-log), D12). The difference in format is another cue.
6. **Pencil also means dashed and hatched** in shapes: due rows and pending transfers have the 1.5dp dashed `pocket.pencilLine` outline; planned bars in charts are outlined and hatched. Real items are solid. See [Line progress](components/pocket-components.md#line-progress), [Upcoming row](components/pocket-components.md#upcoming-row), [Pending transfer row](components/pocket-components.md#pending-transfer-row).
7. **A planned figure never becomes an input default that looks real.** The *Valider* sheet's amount field is prefilled with the planned amount, but labelled *Montant réel* and the planned figure stays visible under it in pencil (*Prévu : 68 €*).

### Screen readers

Slant and color are invisible to screen readers, so the words carry it:

- Planned amounts are read with *prévu* / *prévus*; real ones without a qualifier, or with the verb that fits (*dépensés*, *reçus*).
- Line row: *Courses : 92 euros dépensés sur 140 euros prévus. Reste 48 euros.* (Cents read as *92 euros 40*; zero cents are omitted in speech even on real amounts.)
- Due row: *Électricité, à valider, 68 euros prévus, prélevé le 15.*
- Year grid cell, current month: *Décembre, réel 1 240 euros, prévu 1 300 euros.*
- Coming month: *Février, marge prévue 420 euros.*
- Hero: *Reste à dépenser : 412 euros 30.*

These descriptions are built from the same data as the visible text, not maintained separately. See [10-accessibility.md](10-accessibility.md).

---

## Overspending and moving money

Principle 8: overspending is information, not an alarm. Uses [Line progress](components/pocket-components.md#line-progress), [Line row](components/pocket-components.md#line-row), [Hero amount](components/pocket-components.md#hero-amount) and the [Move money sheet](components/pocket-components.md#move-money-sheet).

### What it looks like

| Situation | Visual | Copy |
|---|---|---|
| Line over its monthly plan | Progress bar full in the group accent up to the plan mark, then `pocket.over` stripes on `pocket.overTrack` beyond it | *20 € de plus que prévu* (replaces the *sur 140 €* text) |
| Weekly line over this week's amount | Same, on the weekly bar | *8 € de plus cette semaine* |
| Line exactly on plan | Full bar, no stripes | *Tout est dépensé* |
| *Reste à dépenser* at zero | The highlighter fades out; figure in ink | *Plus rien à dépenser jusqu'au 4 janvier.* |
| *Reste à dépenser* negative | No highlighter; figure in ink with `−` | *48 € de plus que le plan ce mois-ci.* + *Prendre sur une autre ligne* |

Never: red, the `warning` icon, a dialog, a notification, a badge, a shake, the group color changing. The line's position in the list doesn't change either.

### Where the action is

*Prendre sur une autre ligne* (`swap_vert`) appears:

- in the line detail of any spending line, always (not only when over);
- on Home, as a text button under the hero when *Reste à dépenser* is zero or negative;
- in a line row's overflow on web and its long-press menu on Android, for spending lines that are over.

### One pool, so be exact about what moves

*Reste à dépenser* is one pool: spending lines' plans are a guide and don't lock money ([../spec/02-concepts.md#left-to-spend-this-month-one-pool](../spec/02-concepts.md#left-to-spend-this-month-one-pool)). So moving money between two spending lines **rebalances the guides but doesn't change *Reste à dépenser***. Only taking from a savings line that isn't settled yet (saving less this month) raises it. The sheet says which, so the action never promises more than it does.

### The move-money flow

1. Open *Prendre sur une autre ligne*. The [Move money sheet](components/pocket-components.md#move-money-sheet) opens (Android: modal bottom sheet; web: dialog at medium and up).
2. The target is the line the action came from (from the hero: the shortfall itself, no target line). The amount is prefilled with the overspend (*20 €*) or, from a negative hero, the shortfall (*48 €*).
3. Sources come in two sections, each with a sentence that says what it does: *Dépenses courantes* (*Ne change pas le reste à dépenser.*), spending lines with room this month, largest room first, shown as *105 € disponibles* in pencil; then *Épargne pas encore versée* (*Augmente le reste à dépenser d'autant.*), savings lines due this month and not settled. Bill lines are not sources (someone else sets their amount). A weekly line can be a source or a target: its room is this month's plan (weekly × days ÷ 7, plus any extra already moved) minus what's spent this month. From a negative hero only the savings section shows, because moving between spending lines can't change the one pool.
4. The source with the most room is preselected. If it has less room than the amount, the amount is capped to that room and the button says so.
5. The button carries the whole action: *Prendre 20 € sur Cadeaux*.
6. Pocket writes two **month overrides** for the current budget month: the source's planned amount minus the amount, the target's plus the amount. If either line already has an override this month, it's adjusted rather than duplicated.
7. The sheet closes; the bars animate to their new lengths (standard spring, no overshoot); snackbar *20 € pris sur Cadeaux pour Sorties* with *Annuler* (removes both overrides, or restores their previous values).

Edge cases:

- A move can't push the source into overspend: its room is planned minus spent, and the amount is capped at that.
- A weekly line as source or target: the move writes an **extra amount for this month** on the line ([../spec/02-concepts.md](../spec/02-concepts.md#weekly-lines)); the weekly amount itself doesn't change. The extra shows on the current week's bar (*8 € de plus cette semaine* becomes *Tout est dépensé*), and later weeks keep their usual figure.
- A closed month can't move money: the plan is a snapshot. Future months can (it's a plan edit), with the same sheet and the month in its title: *Prendre sur une autre ligne en janvier*.
- Offline on Android: disabled with *Disponible en ligne*.
- If *Reste à dépenser* is negative and no savings line is unsettled, the sheet says *Aucune épargne à décaler ce mois-ci. Tu choisiras quoi faire du reste à la clôture.* The month close offers *Couvrir avec une poche* later.

### Accessibility

Overspend is stated in the line's description (*Sorties : 70 euros dépensés sur 50 euros prévus, 20 euros de plus que prévu*), never conveyed by the stripes alone. Each source's spoken label says what it does (*ne change pas le reste à dépenser* / *augmente le reste à dépenser*), and the button label carries the full action.

---

## Due and automatic items

Dated lines (bills, income, savings) on their day ([../spec/02-concepts.md#lines-on-their-day](../spec/02-concepts.md#lines-on-their-day)). Uses the [Upcoming row](components/pocket-components.md#upcoming-row) and [Transaction row](components/pocket-components.md#transaction-row).

### Before the due day

Every unsettled dated line of the month appears in Home's *À venir ce mois-ci* (Android: Home section; web: Home side pane) as an Upcoming row: pencil amount, dashed outline, relative date (*Demain*, *Dans 3 jours*, *Le 15*), and `bolt` (automatic) or `schedule` (*À valider*). It counts at its planned amount in *Reste à dépenser* until settled.

### Automatic: logs itself

1. On the due day, the server records the transaction at the planned amount, on the line's default account (or, for a provision bill, as paid from its pot; see [Pots and pending transfers](#pots-and-pending-transfers)). It's settled; the Upcoming row leaves *À venir* and the transaction is in Activity.
2. **The first time the transaction is seen** on any screen of that device (Activity, the line detail, the weekly check-in), its row shows the `pocket.highlight` background for 2 s then fades (`spring.effects.slow`). "Seen" is tracked per device; the web and the phone each highlight it once.
3. Home doesn't highlight anything for it: the hero's number didn't change (planned and actual are equal), so there's nothing to look at.
4. If the phone is offline on the due day, nothing changes on screen: the line was already counted at its planned amount. The transaction arrives with the next sync and is highlighted then.

### À valider: waits for one tap

1. On the due day, the Upcoming row's relative date becomes *Aujourd'hui* and its trailing action reads *Valider* (filled tonal button). Before the due day, *Valider* is in the row's menu (validating early is allowed: the salary that came on the 3rd).
2. Tap *Valider*. A sheet (Android) or popover (web) opens with:
   - *Montant réel*, prefilled with the planned amount, focused, the keyboard up (Android: the decimal keyboard);
   - *Prévu : 68 €* in pencil under it;
   - *Date*: the due date if it's today or past, today if validating early;
   - *Compte*: the line's default account;
   - *Compte pour*, shown only when the counts-for rule applies or the date is in another month (see below);
   - *Valider* (filled) and *Annuler*.
3. *Valider* with the amount unchanged is the common case: one more tap. `CONFIRM` haptic, the sheet closes, the row turns from dashed pencil to solid ink with the [due-confirmed motion](06-motion-haptics.md#smaller-moments), then leaves *À venir* (row collapse, `spring.spatial.default`). Snackbar: *Électricité validée : 71,20 €* with *Annuler*.
4. The row's menu also has *Pas ce mois-ci*: the occurrence is skipped (a month override to zero), with undo.

Past due and still not validated: the row stays in *À venir* with the date in plain words (*Le 5*), sorted first. No "late" label, no color change, no reminder in v1. It keeps counting at the planned amount. The month close asks about it (see [Month close](#month-close)).

### Income early or late, and the counts-for rule

| Case | What Pocket does |
|---|---|
| Salary due on the 5th (start of December) arrives on Friday 4 December | Validated or logged on the 4th: the counts-for rule applies (within 7 days before the due date in the next month), so it counts for December. The sheet shows the *Compte pour décembre* chip already set; the row shows it afterwards. |
| Income due on the 28th of November arrives on 2 December | *Valider* from November's row (still in *À venir* or in the close flow): the transaction is dated 2 December but **counts for the month it was due in**, November. *Compte pour novembre* is set and shown. Validating a due item always counts for the item's month. |
| Same, but November is already closed | It's a late transaction: November gets *Modifié après clôture* and the difference carries into December (see [Month close](#late-transactions-after-close)). |
| Income logged from Add without choosing the line | No line, no rule: it counts in the month of its date. The due row stays *À valider*; the weekly check-in shows both, so the person can give the income its line (which settles the due item). |

Assigning a line to an existing transaction that matches an unsettled due item of the same line (same month) settles the item. Pocket doesn't create a second transaction.

### Accessibility

*Valider* has a full label in context (*Valider Électricité, 68 euros prévus*). The 2 s highlight is not announced; auto-logged rows include *enregistrée automatiquement* in their description the first time they're seen.

---

## Pots and pending transfers

Uses [Pot tile](components/pocket-components.md#pot-tile), [Pending transfer row](components/pocket-components.md#pending-transfer-row), [Account row](components/pocket-components.md#account-row) and [Avatars](components/pocket-components.md#avatars).

### Money into a pot: the savings line

A savings line (*Épargne Voyage, 300 € par mois*) settles with a transfer into its pot.

- Automatic on (a standing order at the bank): on the due day Pocket records the transfer current account → pot. Highlighted the first time seen, like any automatic entry.
- Automatic off (the default for savings): an *À valider* row. *Valider* records the transfer with an editable amount. *Pas ce mois-ci* skips it (the month saves less, *Reste à dépenser* rises).
- A transfer logged from Add (*Virement*, *Vers* = the pot) during the month settles the line too; the due row disappears.

### Spending from a pot

From Add with *Payé avec la poche…* (see [Adding an expense](#paid-from-a-pot)), or on a transaction's edit screen.

1. The expense is recorded on the paying account (the current account's balance goes down), marked as paid from the pot. The covered part doesn't count in *Reste à dépenser*.
2. A **pending transfer** pot → paying account is created for the covered amount. It's planned money (not moved at the bank yet), so it's pencil and dashed.
3. The pot tile shows its balance in ink, unchanged (the money is still in the savings account), and under it in pencil *180 € à reprendre de la poche Voyage*. What the pot can still cover is balance minus *à reprendre*.
4. When the person has moved the money at the bank, they tap *C'est fait* on the Pending transfer row. The transfer becomes real: the pot's balance goes down, the paying account's goes up, the row turns solid and leaves. Snackbar *Virement noté* with *Annuler*.

**Shortfall.** If the pot holds less than the expense, the pot covers what it has available and the rest counts as normal spending in the month: *La poche Voyage contient 120 €. Les 60 € restants comptent dans ce mois.* The pending transfer is for 120 €.

**A pot never goes below zero.** The available amount can't be exceeded by a new pot payment, a transfer out, or a leftover cover. When a transfer out of a pot is typed above its available amount: *La poche Voyage contient 120 €.* as an inline error. Editing an earlier pot payment upward re-checks the same limit.

### Where pending transfers live

- **Comptes**: a section *Virements à faire* at the top when there are any, one row per transfer: pot avatar, *De la poche Voyage vers Compte courant* or the reverse, the amount in pencil, the date created, and *C'est fait*.
- **Weekly check-in**: listed in its own step.
- **The pot's detail**: its *à reprendre* line, with the rows.
- **Android navigation**: a small numeric badge on *Comptes* while any are pending ([components/system-components.md#badges](components/system-components.md#badges)). No notification.

A pending transfer can be edited (amount, if the person moved a different sum) or deleted (*Supprimer* in its menu: the pot is then not reimbursed; the expense stays paid from the pot). Deleting has undo.

### Provision: a yearly bill paid from its pot

A provision (*Provision assurance auto : 30 € par mois*) is a pot fed by a savings line, tied to a bill line (*Assurance auto, 350 € en juillet*).

1. Every month, the savings line puts 30 € in (automatic or *À valider*, like any savings line).
2. In July, the bill comes due. Its Upcoming row shows `savings` (or the pocket glyph) and *Payé avec la poche Assurance auto* under the name.
3. Automatic: logged on the day as paid from the pot, with a pending transfer pot → current account. *À valider*: the *Valider* sheet has *Payé avec la poche Assurance auto* already set and shows the shortfall text if the pot is short.
4. The bill settles its line; *Reste à dépenser* isn't hit, except any shortfall.

In Les mois à venir, the bill lowers the pot's projection in July, not July's margin ([../spec/02-concepts.md#coming-months](../spec/02-concepts.md#coming-months)).

### Accessibility

A Pending transfer row reads *Virement à faire : 180 euros prévus, de la poche Voyage vers le compte courant. C'est fait.* The pot tile reads balance first, then *180 euros à reprendre*, then target progress.

---

## Month close

The monthly habit that makes the plan real. Target: about 10 seconds when nothing needs attention. Uses [Close line row](components/pocket-components.md#close-line-row), [Leftover choice](components/pocket-components.md#leftover-choice), [Upcoming row](components/pocket-components.md#upcoming-row), [Pot tile](components/pocket-components.md#pot-tile).

### Entry

- The month-close notification on the first day of the next budget month (see [Notifications](#notifications)): *Novembre est terminé* / *Clôture-le en 10 secondes.*
- On Home, at the top of the page until it's done: a row *Novembre est terminé* with the button *Clôturer novembre*. Calm: no badge, no color, and Home works normally around it.
- In Plan or Activity on that month: the same row under the Month switcher.

A month can be closed once its last day has passed. Months close in order: if two months are waiting (a missed close), the older one is offered first, and the newer one's row says *Clôture d'abord octobre.*

### The flow

Android: full screen, one step per screen, shared axis X between steps, a step indicator *Étape 2 sur 3* under the title. Web: one reading page (720px), steps as sections that reveal in sequence, same content. Nothing is written until the final button; *Retour* goes back a step, and leaving follows [Leaving unsaved changes](#leaving-unsaved-changes) once a choice has been made.

```
 [1 Toujours à valider]  ── only if due items are unsettled
          │
 [2 Lignes]              ── planned vs real, rollover carries
          │
 [3 Reste du mois]       ── leftover and what to do with it
          │
   Clôturer novembre     ── snapshot, closed
```

**Step 1. Toujours à valider**. Only shown if the month has unsettled due items. Each is an Upcoming row with *Valider* and *Pas ce mois-ci*. Body text: *Ces éléments comptent encore au montant prévu.* *Continuer* is allowed with items left, but closing can't snapshot them at their planned amount: that would put a planned figure into the record as if it were real. So with items left, a line appears under the list before continuing: *Les 2 éléments restants ne seront pas comptés.*, and the close skips them for that month (*Pas ce mois-ci*). Validating one later is a late transaction and goes through *Modifié après clôture*.

**Step 2. Lignes.** Every line with a plan or activity this month, grouped by kind (*Revenus*, *Charges*, *Dépenses courantes*, *Épargne*), then *Hors plan*. Each is a [Close line row](components/pocket-components.md#close-line-row): name, real amount (ink) then planned (pencil), and for spending lines the difference in words (*20 € de plus que prévu*, *15 € de moins que prévu*). Rollover lines show their carry beneath: *Report : +12 € sur décembre* (`redo`). This step is for reading; there are no actions except opening a line's transactions (read-only peek, then back). On web, the same as a table with *Réel* and *Prévu* columns.

**Step 3. Reste du mois.** The leftover in `amount.display` (Android) / `displayMedium` style (web), ink, signed only when negative. Under it, how it's made in one line: *Reste à dépenser au 4 décembre, moins les reports.* Then the [Leftover choice](components/pocket-components.md#leftover-choice):

| Leftover | Choices | Detail |
|---|---|---|
| Positive | *Mettre dans une poche* / *Garder pour décembre* | *Mettre dans une poche*: pot picker, amount prefilled with the whole leftover, editable down; any part not sent is kept for next month, shown live: *Gardé pour décembre : 20 €* |
| Negative | *Garder pour décembre* / *Couvrir avec une poche* | *Garder pour décembre* lowers December's *Reste à dépenser*. *Couvrir avec une poche*: pot picker (available amounts shown), amount prefilled with the shortfall, capped at the pot's available amount; the rest is carried. |
| Zero | none | The step shows *Rien à reporter.* and the final button. |

No choice is preselected (the spec default is "Pocket asks each time"). The final button stays enabled; tapping it without a choice shows *Choisis quoi faire du reste* on the choice group.

**Final button: *Clôturer novembre*.**

1. `CONFIRM` haptic. The snapshot is stored: each line's planned and actual, the leftover and the choice.
2. If a pot was chosen, a pending transfer is created (current account → pot, or pot → current account for a cover).
3. Rollover carries and any kept leftover become carried entries in December.
4. The screen returns to where the close was started; snackbar *Novembre clôturé* (no undo: reopening is the undo, deliberately heavier). If a pending transfer was created, the snackbar text is *Novembre clôturé. Virement à faire : 120 € vers la poche Voyage.*, and the transfer is in Comptes.
5. The month's dot in the Month switcher turns from pencil outline to filled ink ([06-motion-haptics.md](06-motion-haptics.md#smaller-moments)). No confetti.

Month close needs a connection on Android (it's a server save). Offline: *Clôturer novembre* is disabled with *Disponible en ligne*, and queued operations are sent before the flow starts so the figures are final. If operations are still queued when the flow opens, step 2 shows *2 opérations pas encore envoyées seront comptées à l'envoi.* and the flow waits for the queue to empty before enabling the final button.

### The closed state

- The closed month's figures are the snapshot. Plan amounts for it can't change.
- Transactions in it can still be added, edited and deleted (see next).
- Plan, Activity and Rapports show *Clôturé* under the month name.

### Late transactions after close

An offline expense from the 4th synced on the 6th, a forgotten receipt, an edit, a validation from step 1's skipped items:

1. Accepted. The closed month's actual figures update; its header shows *Modifié après clôture : −12 €* (`edit_calendar`, `labelSmall`).
2. The difference is carried into the current open month automatically (*Report de novembre*), visible in that month's Activity and counted in *Reste à dépenser*.
3. The leftover choice isn't redone, and no notification or prompt is raised. The weekly check-in mentions it once: *Novembre modifié après clôture : −12 € reportés sur décembre.*

### Reopening

- *Rouvrir* is in the overflow menu of the **most recently closed month** only. Reopening an older month would ripple through every later close; for those, late edits carry instead.
- The 09 dialog: *Rouvrir juillet ?* / *Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.*
- Reopening removes the month's carried entries from the next month and deletes a leftover pending transfer that hasn't been done. A transfer already marked *C'est fait* stays (it happened at the bank) and is shown in step 3 at the next close as *Déjà mis dans la poche Voyage : 120 €*, deducted from what's left to decide. See [Decisions](#decisions).
- After reopening, the month is open like any past month and the Home row offers to close it again.

### Accessibility

Each step has a heading and the step indicator is part of it (*Étape 2 sur 3 : Lignes*). The leftover figure is read with its sign in words (*moins 48 euros*). The final snackbar is announced.

---

## Weekly check-in

*Point de la semaine*: a short weekly review that replaces envelope rituals ([../spec/02-concepts.md#weekly-check-in](../spec/02-concepts.md#weekly-check-in)). Target: under a minute.

### Entry

- The weekly notification (default Sunday 19:00, set in *Réglages*): *Le point de la semaine*, text with this week's numbers.
- *Faire le point* in Home's overflow menu (Android) and in Home's side pane (web), any day.
- Nothing nags if it's skipped. No streaks, no "you missed last week".

### The page

One scrolling page, not a wizard: every section is optional and can be done in any order. Android: full screen pushed over Home. Web: reading page (720px). Sections with nothing to show are omitted.

1. **Cette semaine**. Total spent this week (Monday to today) in `amount.title`, ink. Then each weekly line with its week bar ([Line progress](components/pocket-components.md#line-progress)): *Courses : 22 € sur 35 €*. The week can straddle two budget months; this section shows the whole week, as Home does.
2. **Hors plan à ranger**. Unplanned expenses from this week. Each row has a compact Line picker chip *Choisir une ligne*; picking a line assigns it at once (works offline on Android, queued) with snackbar *Rangée dans Courses* and *Annuler*. Leaving them unplanned is fine; there's no "skip" button to press.
3. **Virements à faire**. Pending transfers with *C'est fait*.
4. **La semaine prochaine**. Bills and income due from next Monday to Sunday, as Upcoming rows (pencil, dashed), with *Valider* on items that are already due.
5. **Solde du compte courant**. Optional balance check: Pocket's balance in ink, and *Corriger le solde* which expands an amount field *Solde affiché par ta banque* in place. Saving records the adjustment with the 09 snackbar. Needs a connection on Android.
6. A one-line note if a closed month was modified after close this week (see [Month close](#late-transactions-after-close)).

Bottom of the page: *Terminé* returns to Home. Nothing is "completed" in the data: the check-in has no state, so opening it twice is harmless.

### Accessibility

Sections are headings; the page can be skimmed by heading. Assigning a line from a row announces the snackbar and moves focus to the next unplanned row.

---

## First-run setup

*Premiers pas*: from nothing to a working month in about ten minutes ([../spec/04-v1-scope.md#screens](../spec/04-v1-scope.md#screens)). Available on both apps; the web is the comfortable place (M1 ships it there first). Uses [Setup progress](components/pocket-components.md#setup-progress), [Account row](components/pocket-components.md#account-row), [Pot tile](components/pocket-components.md#pot-tile), [Group header](components/pocket-components.md#group-header), [Line row](components/pocket-components.md#line-row), [Schedule summary](components/pocket-components.md#schedule-summary).

### Shape

```
 1 Début du mois ─ 2 Comptes ─ 3 Poches ─ 4 Groupes ─ 5 Lignes ─ 6 Avant Pocket
   (~30 s)          (~2 min)    (~1 min)   (~30 s)     (~5 min)    (~1 min)
                                 Passer                             Passer / auto-skip
```

- Android: one step per screen, large top app bar with the step title in `headlineMedium`, Setup progress under it with the current step on the highlighter, *Continuer* at the bottom. Web: reading page (720px), progress at the top, the same steps.
- Every step **saves on *Continuer***. Setup is **resumable**: leave at any time, come back to the step where you were, on either app. Home before setup ([Empty state](components/pocket-components.md#empty-state), *Prépare ton premier mois*) shows *Commencer* the first time and *Continuer* once a step is saved.
- *Passer* (text button, top app bar on Android, beside *Continuer* on web) only on steps that can be empty.
- Back goes to the previous step with its saved values; nothing is lost.

### Steps

**1. Début du mois**. *Quand commence ton mois ?* with the day-of-month picker, default 5. Helper: *Le jour où ta paie arrive, en général.* Below, live: the current budget month's range (*Décembre : 5 déc. → 4 janv.*). No *Passer*: the default is a valid answer.

**2. Comptes.** *Tes comptes aujourd'hui*. Starts with one row prefilled: *Compte courant*, type *Compte courant*, empty balance. *Ajouter un compte* adds a row (type menu with the five account types, name, *Solde aujourd'hui*; balance can be negative). A *Prêt*'s amount is labelled *Reste à payer*. The first current account is the *Compte par défaut*, changeable with a radio on each row. At least one account with a balance is required; there's no *Passer*.

**3. Poches.** *Tes poches*. Only if a *Compte épargne* exists; otherwise the step is skipped silently. Each pot: name, savings account, current balance, optional *Objectif* and date. The account's balance minus its pots shows as *Non attribué : 400 €* so the split is visible. *Passer* allowed.

**4. Groupes.** *Tes groupes*. The starter groups with their fixed colors and icons ([02-color.md](02-color.md#group-colors)), all checked; untick to drop, tap a name to rename. *Ajouter un groupe*. At least one group is needed; there's no *Passer*.

**5. Lignes.** *Ton plan*. Groups listed with *Ajouter une ligne* in each. Adding opens the line editor in its short form: kind, name, amount, frequency, due day (bills, income, savings); the rest under *Plus d'options*. Loans from step 2 appear as prompts at the top: *Ajouter la mensualité du prêt Voiture*, which opens a bill line linked to the loan. At the bottom, a running *Marge prévue* for the current month in pencil, so the plan's balance is visible while it's built. Required: at least one income line, because *Reste à dépenser* needs expected income; with none, *Continuer* shows *Ajoute au moins un revenu* under the *Revenus* group. Typical: 15 to 25 lines in about 5 minutes.

**6. Avant Pocket.** *Ce qui s'est déjà passé ce mois-ci*. Skipped automatically when setup is done on the first day of the budget month.
- *Déjà passé*: checkboxes for income and dated lines due before today this month, each with its planned amount editable (pencil until checked, ink once checked).
- *Déjà dépensé au quotidien*: one amount field for day-to-day spending so far, with *Détailler par ligne* to split it.
- These become *Avant Pocket* entries: they count in the budget, not in balances (the balances from step 2 already include them). *Passer* allowed.

**Finish: *Commencer*.** Home opens with the hero drawing its highlighter for the first time (the settle animation without the roll). On Android, the notification explanation follows (see [Notifications](#permission)).

### Rules

- No step asks for history. Nothing before today is typed except step 6's totals.
- If the start day is changed after setup, the 09-style dialog from [Confirmations](#confirmations-and-destructive-actions) applies.
- The time estimate isn't shown to the person; the steps are short enough not to need it.

### Accessibility

Setup progress announces *Étape 2 sur 6 : Comptes*. Each step title is a heading. Rows added dynamically move focus to their first field.

---

## List-detail on web

Activity, Plan and Comptes at expanded width and up ([04-layout.md](04-layout.md#list-detail-on-web)).

### Rules

- **Selection** opens the item in the detail pane and marks the row with `secondaryContainer`. The URL holds the selected id (`/activite/[id]`, `/plan/lignes/[id]`) so reload and browser back work.
- **No selection**: the detail pane shows the page's context instead of an empty frame: Activity shows the month's summary (total spent, by group); Plan shows the month's *Marge prévue* and group totals; Comptes shows the totals. Never a "select an item" placeholder alone.
- **Creating** (*Ajouter une ligne*, *Ajouter un compte*) opens an empty editor in the detail pane; saving selects the new row. Add (transactions) stays a dialog, as everywhere.
- **Editing** happens in the pane. Selecting another row with unsaved changes triggers [Leaving unsaved changes](#leaving-unsaved-changes).
- **Deleting** the selected item selects the next row (or the previous at the end) and shows the undo snackbar. *Annuler* restores and reselects it.
- **Scroll** positions are independent: the list keeps its scroll when the detail changes.
- **Below expanded** (medium, compact): the detail replaces the list as its own page with `arrow_back`; back returns to the list at the same scroll with the row briefly marked (`secondaryContainer`, fades with `spring.effects.slow`).

### Keyboard

- The list is a listbox: arrow keys move the active row, Enter opens it in the detail, and focus moves to the detail's first field only on Enter (not on arrow movement, which previews without stealing focus).
- Escape in the detail pane returns focus to the selected row in the list (after the unsaved-changes check). It doesn't clear the selection.
- These are standard widget keys, not app shortcuts (keyboard shortcuts are out of scope per the spec).

### Accessibility

The two panes are `region` landmarks labelled *Liste* and *Détail*. Opening a detail announces its heading. The selected row has `aria-selected="true"`.

---

## Notifications

Android only, all local (scheduled on the phone, no push server). Strings from [09-content.md](09-content.md#notifications-android-local).

### What's sent

| Notification | When | Condition | Channel |
|---|---|---|---|
| Daily log reminder | Every day at the set time (default 20:30) | Only if nothing was logged that day on this phone or synced from the web | *Rappels* |
| Weekly check-in | Set day and time (default Sunday 19:00) | Always, if on | *Rappels* |
| Month close | The first day of the new budget month, at 09:00 | The previous month isn't closed | *Clôture du mois* |

No notification for due items, overspending, sync state or pending transfers in v1.

### Scheduling

- Scheduled with `expo-notifications` as local notifications, inexact (no exact-alarm permission): they can arrive a few minutes late, which is fine for reminders.
- The daily reminder for today is cancelled as soon as something is logged, and rescheduled for tomorrow.
- The weekly notification's text has numbers (*142 € dépensés cette semaine. 3 dépenses hors plan à ranger.*). Local notifications freeze their content when scheduled, so it's rescheduled after each sync and each local save, with the figures at that moment. If there's nothing unplanned, the second sentence is dropped.
- The month-close notification is scheduled when the month starts and cancelled if the month is closed first (from the web, say).
- Changing a reminder's time or day in *Réglages* reschedules at once.

### Channels

Two channels, created on first launch so they show in Android's settings: *Rappels* and *Clôture du mois*, default importance (sound per system, no heads-up pop-over). Small icon: the monochrome pocket glyph. Accent color: `primary`.

### Permission

Android 13+ needs `POST_NOTIFICATIONS`. Pocket **doesn't ask at first launch**: a system dialog before the app has shown anything is the most likely to be refused.

1. When setup finishes on Android (or the first time the Android app opens on an account whose setup was done on the web), and the permission is undecided, a screen-level explanation shows over Home. M3 dialog: title *Des rappels ?*, body *Un rappel le soir si tu n'as rien noté, le point du dimanche et la clôture du mois. Tu peux les régler dans Réglages.*, buttons *Activer les rappels* and *Pas maintenant*.
2. *Activer les rappels* triggers the system permission dialog. *Pas maintenant* closes; Pocket doesn't ask again on its own.
3. In *Réglages*, the reminder switches reflect reality. If the permission is denied, they're off and a line above them says *Les notifications sont désactivées pour Pocket.* with *Ouvrir les réglages* (the app's system notification settings). Turning a reminder on while undecided asks the system once more; while denied, it opens the system settings.
4. Below Android 13, notifications are on by default and the explanation dialog isn't shown.

### Tapping a notification

Opens the app at the target (deep links `pocket://ajouter`, `pocket://point`, `pocket://cloture`): Add over Home, the weekly check-in, or the month close for the right month. If the session has expired, login comes first, then the target. If setup isn't finished, setup opens instead.

### Accessibility

Notifications use plain text with amounts formatted as in the app; screen readers read them from the system. No actions inside notifications in v1 (an action button would let a reminder log nothing useful).

---

## Quick-add shortcut

The launcher long-press shortcut from [09-content.md](09-content.md#quick-add-shortcut-launcher-long-press): short label *Dépense*, long label *Ajouter une dépense*, icon `add` on *Encre*.

- A **static** app shortcut (declared in the Android manifest through the app config), so it exists from install, before the app has ever run. It can be pinned to the home screen by the launcher.
- It opens `pocket://ajouter`: Add on top of Home, the keypad ready.
- Cold start target: keypad accepting input within 1.5 s. Add must not wait for a sync: it renders from the cache (likely lines, accounts) and sync runs after.
- Saving lands on Home with the settle; back without saving lands on Home.
- Not logged in: login, then Add. Setup not finished: setup (an expense can't be logged without an account).
- Only one shortcut in v1. No dynamic shortcuts per line (*Courses*), which would be faster still but adds a second way to pick a line.
- The web has no equivalent; *Ajouter* is always in the sidebar, rail or FAB.

---

## Authentication

Single user, on the public internet ([../spec/04-v1-scope.md#left-to-the-builder](../spec/04-v1-scope.md#left-to-the-builder)). The login method is the builder's; these are the screens and behaviors.

### Login

- One screen on both apps: the wordmark, *Identifiant*, *Mot de passe*, *Se connecter* (filled button, full width on Android). Reading page width on web, vertically centered.
- An identifier field is there even for a single user, so password managers save and fill the pair (`autocomplete="username"` and `current-password`; Android autofill hints).
- Password field with a show/hide trailing icon button (`visibility` / `visibility_off`, labels *Afficher le mot de passe* / *Masquer le mot de passe*).
- Errors: *Mot de passe incorrect* on the password field (also for an unknown identifier: don't say which was wrong); *Le serveur ne répond pas. Réessaie dans un moment.* at the top; after repeated failures, the server rate-limits and the form shows *Trop d'essais. Réessaie dans une minute.*
- Submitting shows the saving state on the button. Success goes to Home, or setup, or the deep-link target that required login.

### Sessions

- **Android**: a long-lived token, stored in the platform's secure storage (`expo-secure-store`), renewed silently while the app is used. The person should practically never see the login again on their phone.
- **Web**: a session cookie (HTTP-only), renewed on activity. Its lifetime is the builder's call; expiry is expected now and then.

### Session expiry

**Android**

1. A 401 from the API stops the sync. The queue is kept, untouched.
2. The next time the person interacts, the login screen is shown over everything with *Ta session a expiré. Reconnecte-toi.* above the form. If they were in a form, its values are kept in memory.
3. After login, the queue is sent and the person returns to where they were.
4. Offline logging keeps working while the session is expired; operations simply wait.

**Web**

1. A 401 on a read redirects to login with the message and returns to the same URL after.
2. A 401 on a save opens the login as a **dialog over the page**, so the form isn't lost. After login, the save is retried once automatically.

### Log out

In *Réglages*: *Se déconnecter* (`logout`).

- No unsent operations: logs out immediately, clears the cache and token, shows login. No confirmation.
- Unsent operations (Android): the 09 dialog *2 opérations ne sont pas encore envoyées* / *Si tu te déconnectes maintenant, elles seront perdues.* / *Se déconnecter quand même*, *Annuler*. If online, Pocket tries to send them first, while the dialog shows; if they all go, the dialog closes and logout proceeds.
- Logging out cancels all scheduled notifications on that phone.

---

## Export

*Exporter en CSV* and *Exporter en JSON* in *Réglages* (section *Mes données*), on both apps. Principle 9: full export at any time.

### What's in it

| Format | For | Content |
|---|---|---|
| JSON | Keeping, re-importing later, scripts | Everything: settings, accounts, pots, groups, lines with schedules and overrides, transactions, tags, pending transfers, month snapshots. Amounts as integer cents, dates ISO 8601, ids kept. One file. |
| CSV | Opening in a spreadsheet | A `.zip` with one CSV per table (`operations.csv`, `lignes.csv`, `comptes.csv`, `poches.csv`, `mois.csv`). French-spreadsheet friendly: UTF-8 with BOM, `;` separator, decimal comma, dates `dd/mm/yyyy`, French column headers. |

File names: `pocket-export-2026-12-07.json`, `pocket-export-2026-12-07.zip`.

### Flow

1. Tap an export button. It shows the saving state; over 2 s, the text *Préparation de l'export…* under it.
2. **Web**: the browser downloads the file. Snackbar *Export prêt* (no action needed; the browser shows the download).
3. **Android**: the file is generated by the server and saved through the system's file picker (Storage Access Framework, default to Downloads). Then snackbar *Export prêt* with *Ouvrir*, which opens the file with the system's chooser.
4. Failure: the standard save failure message under the buttons with *Réessayer*.

Offline: export needs the server (the phone's cache isn't the whole history); the buttons are disabled with *Disponible en ligne*. Unsent operations on Android are sent first; if they can't be, the export note says *2 opérations pas encore envoyées ne sont pas dans l'export.*

---

## Strings

All copy these patterns use is in [09-content.md](09-content.md#copy-library). Bracketed parts in patterns are filled in at runtime.

## Decisions

The owner settled these in December 2026; the sections above already follow them.

1. **Moving money and weekly lines.** A move into or out of a weekly line writes an extra amount for that month only, on top of weekly × days ÷ 7; the weekly amount doesn't change ([../spec/02-concepts.md](../spec/02-concepts.md#weekly-lines)). Weekly lines can be sources and targets.
2. **A line chip selects; the save key saves.** One extra tap, and a mis-tap is harmless.
3. **Figures on the phone.** The formulas (*Reste à dépenser*, line progress, balances, close leftover) live in `packages/shared`, used by the server and the Android app, so Home stays right offline with queued operations.
4. **Reopening a month whose leftover transfer is done** is allowed. The done transfer is kept; at the next close it counts as already sent, and only the difference gets a new choice.
5. **Due items still *à valider* at close** are listed first and can be skipped. Anything left counts as *Pas ce mois-ci*; if it was paid after all, logging it goes through *modifié après clôture*.
6. **No future-dated transactions.** Something coming is a one-off planned line, validated on the day.
7. **Daily reminder:** 20:30 by default, only if nothing was logged that day.
8. **One leftover choice per close** in v1: all to one pot, or all kept for next month. No split.
9. **Changing the start day** takes effect from the next budget month; the current month keeps its dates and the next one is the transition month.
10. **Plan is read-only offline on Android.** Operations, *Valider* and *C'est fait* queue; plan, accounts, close and setup need a connection.
