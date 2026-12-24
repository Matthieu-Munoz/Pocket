# Patterns

[Motion rules and exceptions](06-motion-haptics.md) · [Interaction catalogue](motion/coverage.md)

How Pocket behaves across screens: the flows, the rules behind them, what changes between Android and the web, the edge cases and the exact copy. Components are specified in [components/pocket-controls.md](components/pocket-controls.md) (Pocket's controls), [components/system-components.md](components/system-components.md) (native containers) and [components/pocket-components.md](components/pocket-components.md) (Pocket's own components); this file links to them and doesn't repeat them. Every state machine behind these flows (its states, events, guards and the tests that pin them) is tabled in [states.md](states.md). Vocabulary and formulas come from [../spec/02-concepts.md](../spec/02-concepts.md); strings come from [09-content.md](09-content.md).

Conventions in this file:

- French strings are quoted in italics, as in 09-content.md. Apostrophes are typed `'` here as they are in 09; ship them as `’` (see [03-typography.md](03-typography.md#french-typography-details)).
- Every string these patterns use is in [09-content.md](09-content.md#copy-library); flow-specific copy is under [Flow copy](09-content.md#flow-copy).
- "Android" means the Expo app. "Web" means the Next.js app at every width unless a window size class is named (compact, medium, expanded; see [04-layout.md](04-layout.md#web-adaptive)).
- Example amounts and names follow the [Example data](components/pocket-components.md#example-data) (Thursday 10 December 2026, budget month _Décembre_, 5 déc. → 4 janv.); they are illustrations, not data.

---

## Forms and validation

Applies to every form that writes data: Add, transaction edit, line editor, account and pot editors, balance correction, the setup steps, settings.

### When to validate

1. **Never before the person has touched a field.** An untouched empty field shows no error, even if it's required.
2. **On leaving a field** (blur on web, focus moving away on Android), once it has been edited: check that field alone.
3. **On submit**: check every field. If any fail, don't submit; move focus to the first invalid field and scroll it into view. On Android, play the `REJECT` haptic.
4. **After an error is shown**, recheck that field on every change, so the error clears the moment the value is fixed. Don't recheck the other fields on each keystroke.
5. **Cross-field rules** (end after start, _De_ and _Vers_ accounts different) are checked on submit and then live, and the error sits on the second field of the pair (_Jusqu’à_, _Vers_).

Validation is client-side first, using the same zod schemas from `packages/shared` as the API. A server rejection that slipped past the client maps back onto the field when the API names it; otherwise it shows as a form-level message (see [Saving states](#saving-states)).

### Inline errors

- Errors use the Pocket field's error state: a 2dp `error` border, the message under the field in `error` with the `error` icon (the label stays `onSurface`; never color alone). See [Text field family](components/pocket-controls.md#text-field-family).
- The error text replaces the helper text in the same place; the field doesn't grow or jump. If the field had no helper text, the supporting-text line is reserved only once an error appears, and the layout shift is animated with `spring.standard.spatial.default` (or instant with reduced motion).
- Error text says what to do, in the copy from [09-content.md](09-content.md#errors): _Indique un montant_, _Le montant doit être supérieur à 0_, _Donne un nom à cette ligne_, _Choisis un jour entre 1 et 31_, _La fin doit être après le début_.
- Error color is only for the form error. An amount is never colored red, even an invalid one: the field's outline and message carry the state.
- Non-field rules that aren't errors (a pot doesn't hold enough, a move takes a line over its plan) are shown as neutral helper text in `onSurfaceVariant`, never in error color.

### Required and optional fields

- Most Pocket forms have one or two required fields (an amount, a name). Required fields carry no marker.
- Optional fields say so in their label: _Description (facultatif)_. No asterisks.
- Fields that are optional _and_ rarely used sit behind _Plus d’options_ (a text button that expands the rest of the form in place, `expand_more` / `expand_less`). The line editor uses it for start and end month, rollover, default account and the automatic flag; setup's line step uses the same.

### The save button

- The primary button (_Enregistrer_, _Continuer_, _Valider_) **stays enabled** when fields are invalid. Tapping it runs validation and shows what's missing. A disabled button doesn't say why it's disabled.
- An **edit** form with no changes keeps _Enregistrer_ enabled too: tapping it closes the form, since there is nothing to save ([Decisions](#decisions), 15).
- One exception, where disabled is the honest state: an action that needs a connection, offline (the close and reopen with sync on, the key, device, sync-mode and account actions). It is disabled with _Disponible en ligne_ under it (see [Offline and sync](#offline-and-sync)). Every other write works offline, on both apps.
- While a save is in progress the button ignores further taps (no double submit). See [Saving states](#saving-states).

### Computed results

A form that computes something shows the result where it can't be missed: in a **[Result strip](components/pocket-components.md#result-strip) pinned just above the primary button**, updating live as the fields change, so the person never fills in a form without seeing what it will create (owner's decision on the [visual hierarchy audit](../audits/2026-12-11-visual-hierarchy.md), P12 and X9).

- The strip is drawn in the style of the figure it previews: pencil for a plan figure (_4 paiements de 300 €_, _29,17 € par mois_, _Marge prévue en décembre 582,35 €_), ink for a real one (_Reste à dépenser_).
- It stays in view while the fields scroll under it, and rides above the keyboard with the button.
- It's never an action and never an error: a result that can't be computed yet shows its label alone.
- Uses: instalment purchase, set-aside and the month override sheet ([plan.md](screens/plan.md#instalment-purchase)), and setup's steps 5 and 6 on both platforms ([setup.md](screens/setup.md#step-5-lines); Android's footers were the model).

### Keyboard and IME

**Android**

- Forms pad themselves by the IME inset (`imePadding`) so the focused field and the primary action stay visible above the keyboard. The primary button of a sheet sits at the sheet's bottom and rides above the keyboard.
- On a screen with a pinned action bar, the focused field scrolls to `space.4` above the bar **plus the line under it** (supporting text or error: `space.1` and one `bodySmall` line at the font scale), so _du mois_ under _Prélevé le_ is never cut by _Enregistrer_ (`fieldClearance`, `supportingRoom`; round 2, item 4).
- Each single-line field sets its IME action: _Suivant_ moves to the next field; the last field uses _Terminé_, which closes the keyboard and **does not submit**. Submitting is always an explicit tap, so a stray keyboard tap can't save a half-typed form.
- A form for something **new** opens on its first empty field; one that edits opens with no field focused. The field is marked `data-autofocus` in a web dialog, `autoFocus` elsewhere.
- Field types set the right keyboard: amounts `decimal-pad`, day of month `number-pad`, names `sentences` capitalization, descriptions `sentences` with autocorrect on, tags `none` capitalization with autocorrect off.
- The Add screen doesn't use the system keyboard for the amount: it uses the [Keypad](components/pocket-components.md#keypad). The system keyboard appears only when Description, Étiquettes or an expense's name (_Nom_) is focused, and the keypad slides away while it does.

**Web**

- Enter in a single-line field submits the form (native `<form>` behavior). Enter in a multi-line description inserts a line break.
- `inputmode="decimal"` on amount fields, `inputmode="numeric"` on day fields, `autocomplete="off"` on every field so the browser doesn't offer old amounts.
- Tab order follows the visual order; the primary button is last.

### Amounts outside Add

Everywhere except the Add screen (transaction edit, line amounts, overrides, balances, targets, the _Valider_ sheet, setup), an amount is a Pocket amount field:

- the same field on web and Android, label above (per [Text field family](components/pocket-controls.md#text-field-family));
- label is what the amount is (_Montant_, _Montant prévu_, _Solde affiché par ta banque_, _Objectif_), suffix `€` inside the field;
- typed with tabular figures in the amount style (a form's main amount at `headlineSmall` size, others at `titleLarge` size), right aligned, `€` suffix in pencil;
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
| above 99 999,99         | error   | _Montant trop élevé_ for a transaction amount; balances, plan amounts and targets go up to 99 999 999,99 (the server's bound)        |

**Sums** (actions round). Every amount field also reads a sum, `12+3,50`: each term by the table above, `+` the only sign, and nothing that could be read two ways (`readSum` in `packages/shared`).

- It shows as typed. Its total comes in the field's one supporting line once there is something to add (`12+3`, not `12+`) and stays while the sum is incomplete again; an error or the maximum takes that line instead. The total cross-fades ([controls.value.update](motion-library.html#interaction-controls.value.update)) and is said after the typing pauses.
- Leaving the field, or Enter where it goes on, turns the text into its total. Saving sends the total and leaves the text as it stands.
- A key never joins what is around it into another amount: `15-2,5` and `1,234,56` are refused whole, not read 152,5 or 1,23.
- A **paste** that is no amount leaves the text on screen and the same line says why, with `REJECT` on Android. The amount behind it can’t be saved until the field is edited (a key, _Effacer_, a cut, a good paste, the sign) or its amount is changed from outside (the − / + steps, a suggestion): it was about to be replaced, so it isn’t what the person asks to save ([KD3](../../AUDIT/keel/decisions.md)).
- A field left blank, or on a sign alone, says nothing. Left on what is worth nothing yet (`12+`, `1.234`), it says why.
- Android's keypads have no `+`: a sum comes from a paste or a real keyboard. Add shows a pasted sum as it stands; the sheets' big amount takes its total at once.

Why refuse `1.234` instead of guessing: Pocket is _exact_ ([01-direction.md](01-direction.md#personality)); a silent misreading by a factor of 1 000 is worse than one extra keystroke.

### Saving states

Two families of save:

**Local-first (both apps):** every write to the budget (transactions, _Valider_, _C’est fait_, the plan, accounts, pots, settings, setup, the weekly check-in). These write to the device's store (the phone's, or this browser's) and return almost at once; the steps below show only if a write is slow. Sending happens in the background (see [Offline and sync](#offline-and-sync)).

**Server saves:** the month close and reopen with sync on, and the key, device, sync-mode and account actions.

1. On tap, the button ignores further taps and the form's fields become read-only (not visually disabled; they keep their values legible).
2. If the save takes more than 300 ms, the button's icon (or the start of its label) is replaced by an 18dp circular progress indicator (`size.buttonProgress`), keeping the button's width ([components/system-components.md#progress-and-loading](components/system-components.md#progress-and-loading)).
3. On success: the form closes (sheet dismisses, screen pops, web detail pane shows the saved item) with the confirmation snackbar named in the relevant pattern, if any. Plain edits have no snackbar: the changed row is the confirmation.
4. On failure: the form stays open with every value intact, fields become editable again, and a message appears at the top of the form (Android: below the top app bar; web: above the first field): _Le serveur ne répond pas. Réessaie dans un moment._ with _Réessayer_. A validation error from the server goes on its field instead.

**Accessibility.** Errors are announced when they appear (Android: the field's error semantics; web: `aria-invalid` plus `aria-describedby` on the supporting text, and on submit a polite live region reads _2 champs à corriger_ before focus moves). The saving state is announced once (_Enregistrement…_) via the button's state description; success is announced by the snackbar or by the screen change.

---

## Adding an expense

The most frequent task in Pocket, and principle 1 of the vision: under five seconds from intent to saved. Uses [Amount entry](components/pocket-components.md#amount-entry), [Keypad](components/pocket-components.md#keypad), [Line picker](components/pocket-components.md#line-picker) and [Entry options](components/pocket-components.md#entry-options).

### The five-second flow

```
 tap Add / shortcut / notification
        │  ≤ 300 ms to a keypad that accepts input
        ▼
 ┌──────────────────────────────────┐   screen 1, the amount
 │ ✕   [Dépense|Revenu|Virement]    │   close, type switch (segmented)
 │                                  │
 │             4,20 €               │   amount (amount.entry), alone
 │                                  │
 │ ( 1 ) ( 2 ) ( 3 ) ( ⌫ )          │   keypad, 4 columns
 │ ( 4 ) ( 5 ) ( 6 ) (   )          │
 │ ( 7 ) ( 8 ) ( 9 ) ( → )          │   tall key: Suivant
 │ ( , ) ( 0 ) ( 00) (   )          │
 └──────────────────────────────────┘
        │ type 3–4 keys (~1.5 s), tap → (~0.3 s)
        ▼
 ┌──────────────────────────────────┐   screen 2, C’était quoi ?
 │ ←  4,20 €                        │
 │ ( 🔍 C’était quoi ?            ) │   search, not focused
 │ 🥐 Boulangerie         Hors plan │   remembered names and lines,
 │ 🛒 Carrefour · Courses  reste 13 €│   ranked by use; a tap saves
 │ 🛒 Courses              reste 13 €│
 │ ⋯  Sans nom, hors plan           │
 │ [Compte courant] [Aujourd’hui] … │   entry options
 └──────────────────────────────────┘
        │ tap one row (~1 s): saved
        ▼
 back where Add was opened: the number settles, the snackbar says where it went
```

| Step      | What happens                                                                                                                                                                                                                                                                                                                                                    | Time budget                                               |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1. Open   | The Add button beside the dock (Android and web compact, on all four tabs), _Ajouter_ in the sidebar or rail (web), the launcher shortcut, or the _Rappel du soir_ notification. Android: container transform from the Add button (`spring.spatial.slow`), but the keypad **accepts input from the first frame**; keys typed during the transform are not lost. | ≤ 300 ms warm; ≤ 1.5 s from a cold start via the shortcut |
| 2. Amount | The amount area is empty (`0` in pencil). Digits fill from the left like a calculator display: `1`, `12`, `12,`, `12,4`, `12,40`. A third decimal digit is refused (`REJECT` haptic). Backspace removes one character; long-press clears (`LONG_PRESS` haptic). The tall key reads _Suivant_.                                                                   | ~1.5 s                                                    |
| 3. What   | Screen 2, _C’était quoi ?_: up to eight rows mixing remembered names and lines, then _Sans nom, hors plan_. Typing in the search filters them; a new name gets _Créer « … »_, with the lines still under it to save it on.                                                                                                                                      | ~1 s                                                      |
| 4. Save   | **The row tap saves.** `CONFIRM` haptic, the screen closes, and the snackbar (with _Annuler_, on every tab including Home) says where it went: _Courses : reste 8,80 €_.                                                                                                                                                                                        | (the same tap)                                            |

**The row saves.** The answer to "what was it?" is the last decision of an everyday expense, so the tap that gives it also saves (quick add, 10 December). A mis-tap is undone with the snackbar's _Annuler_, which every save from screen 2 shows, Home included, where the number settles at the same time. Edits are the exception: there a row tap selects and _Enregistrer les modifications_ saves.

When the line is known before Add opens (a line's _Ajouter_, `#line=` on the web, _Payer avec cette poche_), the tall key reads _Enregistrer_ and saves from screen 1.

### What was it: names and lines

- **A name** is the expense's own title (_Boulangerie_, _Carrefour_, _Vinted_ for an income). Any expense, refund or income may carry one, with or without a line, and an emoji. In lists the name titles the row and the line (or _Hors plan_) leads its second line.
- **Suggestions** on screen 2: every name used in the last 180 days and the mode's lines, ranked by use (a use 0–30 days ago weighs `1 ÷ (1 + jours ÷ 7)`, 31–180 days ago 0,05), then the most recent, then plan order, then alphabetical. Names compare without case or accents; the latest spelling shows. Operations on a line with no name count for the bare line row. Due bills are not suggested; the search finds them, and _Toutes les lignes_ lists every line by group.
- **A name's memory:** its latest use's emoji, line and account. A line archived since, or not offered in this mode, gives no line; an archived account gives the default. An account or date picked by hand in the options wins.
- **A new name** saves at once from _Créer « Pressing »_, outside the plan, with the emoji guessed from its words (_pressing_ 👔, _essence_ ⛽); a line under it, or _Ligne…_ on the same row, saves it there. Long-press on a row with a name opens the emoji sheet for this save (web: the row's emoji button).
- In the first weeks, before there's history, the suggestions are the spending lines in Plan order. Archived lines never appear.
- The suggestions are **computed when screen 2 opens** and don't move while it's open.

### Defaults

| Field                              | Default                              | Changes when                                                                                                                                                                |
| ---------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type                               | _Dépense_                            | The type switch at the top; _Remboursement_ is a toggle in the options row of screen 2                                                                                      |
| Date                               | Today (_Aujourd’hui_)                | Changed in Entry options; future dates are not selectable (a future expense is a plan: use a one-off line)                                                                  |
| Account                            | The global _Compte par défaut_       | A selected line has its own default account: the account follows the line. If the person picked an account by hand first, their pick wins and the line doesn't override it. |
| Line                               | none (_Hors plan_)                   | The row tapped on screen 2 (a line, or a name's remembered line), _Toutes les lignes_, or _Ligne…_ on a new name                                                            |
| Note (the description), Étiquettes | empty                                | Entry options on screen 2                                                                                                                                                   |
| Name, emoji                        | none                                 | The row tapped on screen 2 (a remembered name brings its emoji), or _Créer « … »_ with a guessed emoji; both optional, never asked                                          |
| Paid from a pot                    | off                                  | Entry options, _Payé avec la poche…_                                                                                                                                        |
| _Compte pour_                      | the budget month containing the date | Set automatically by the counts-for rule, or by hand                                                                                                                        |

### Switching type

The type is a Pocket segmented button at the top of Add with three segments, _Dépense_, _Revenu_, _Virement_ ([components/pocket-controls.md#segmented-buttons](components/pocket-controls.md#segmented-buttons), [components/pocket-components.md#entry-options](components/pocket-components.md#entry-options)). _Remboursement_ is not a fourth segment: four French labels don't fit a 328dp row, and a refund is an expense in reverse on the same line, so it is a switch (`undo`) in the expense's options. When it's on, it shows as an extra chip in the options row, so it's never set silently.

Switching type keeps the amount and date; it resets the line if the line doesn't fit the new type.

| Type            | Screen 2 offers                                                                   | Account fields                                                        | Notes                                                                              |
| --------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| _Dépense_       | Likely spending and bill lines                                                    | _Compte_                                                              | Default                                                                            |
| _Revenu_        | Income lines, those **due this month and not settled first**, then others         | _Compte_ (follows the line's default)                                 | Counts-for suggestion applies. Income with no line still counts.                   |
| _Remboursement_ | Spending lines and names, ranked like _Dépense_                                   | _Compte_                                                              | Lowers the line's spending. With no line, it lowers _Hors plan_ spending.          |
| _Virement_      | Savings lines not yet settled this month (a transfer into their pot settles them) | _De_ and _Vers_ replace _Compte_. _Vers_ lists accounts **and** pots. | No line is needed. _De_ and _Vers_ must differ: _Choisis deux comptes différents_. |

The Add screen's content description follows the type: _Nouvelle dépense_, _Nouveau revenu_, _Nouveau virement_, _Nouveau remboursement_.

Adjustments are not created from Add; they come from _Corriger le solde_ on an account.

### Paid from a pot

For an expense paid by card but meant to come out of a pot (the holiday paid from _Voyage_). See [Pots and pending transfers](#pots-and-pending-transfers) for what happens next.

1. In Entry options, tap _Payé avec la poche…_. A sheet (Android) or menu (web) lists pots with their available amount (balance minus anything already _à reprendre_).
2. Pick a pot. The option now reads _Payé avec la poche Voyage_, with the pot's pocket-shaped avatar.
3. Under the amount, a pencil line says what will happen: _180 € à reprendre de la poche Voyage_ (the existing glossary string, with the amount live as you type).
4. **Shortfall**: if the amount is above what the pot has available, the line becomes the information string, here for 150 € paid with the provision: _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants comptent dans ce mois._ It is information, in `onSurfaceVariant`, not an error; saving is allowed.
5. Save. Pocket records the expense on the paying account, marked as paid from the pot for the covered part, and creates a pending transfer pot → paying account for the covered amount.

A line chip is still useful here: the line's spending shows the expense, but the part covered by the pot doesn't reduce _Reste à dépenser_. With no line, it stays _Hors plan_, like the example's _Billets de train_ (180 €, paid with the poche Voyage on 1er décembre).

### Counts-for suggestion

The counts-for rule ([../spec/02-concepts.md#transaction](../spec/02-concepts.md#transaction)): a transaction on a dated line that falls within 7 days before that line's due date in the next budget month counts for that next month.

- As soon as the selected line and date meet the rule, Entry options shows an extra chip with `event_repeat`: _Compte pour décembre_. It appears with `spring.effects.default`; no dialog, no confirmation.
- Tapping it opens a two-item menu: the two candidate months (_Compte pour novembre_, _Compte pour décembre_). Only the containing month and the suggested one are offered from Add; any other month is set from the edit screen, whose list has them all, a closed one marked _clôturé_.
- If the person changes the date or line so the rule no longer applies, the chip disappears and the month falls back to the containing month, unless they had set it by hand (a manual choice stays until they change it).
- The same chip appears on the transaction row afterwards ([Transaction row](components/pocket-components.md#transaction-row)).

### Offline

Saving never needs a connection, on either app. The expense goes into the device's store, Home and Activity include it at once, and with Cloud Sync on the row carries the pending marker until it's sent. The first time something is saved while offline, the snackbar _Enregistrée sur le téléphone. Envoi dès que possible._ shows (the web: _Enregistrée dans ce navigateur. Envoi dès que possible._), on Home too; Android keeps later saves silent in the same offline period and web Add shows the browser notice on each offline creation (the [Sync status](components/pocket-components.md#sync-status) shows the count). With Cloud Sync off there's nothing to send: no marker, no snackbar. See [Offline and sync](#offline-and-sync).

### After saving

| Opened from                            | After save                                                                                                                                                                                                                             |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home (Add button)                      | Online Quick Add from step two shows its existing notice and _Annuler_. Only a changed visible forecast [settles](06-motion-haptics.md#the-signature-moment-the-number-settles). Android direct saves keep the origin-specific branch. |
| Activity, Plan, Comptes, a line detail | Add collapses into the Add button; snackbar _Dépense enregistrée_ with _Annuler_ (8 s). In Activity the new row appears in its day, under its day header.                                                                              |
| Launcher shortcut or notification      | Add opens on top of Home, so saving lands on Home and only a changed forecast settles. Back without saving also lands on Home.                                                                                                         |
| Web, any page                          | Creation online shows _Annuler_ including Home. Offline creation shows the browser notice, with _Annuler_ too. Editing closes without a creation notice.                                                                               |

For other types the snackbar names the type: _Revenu enregistré_, _Virement enregistré_, _Remboursement enregistré_.

Saving keeps nothing on Add. The next open starts empty with fresh defaults; no "add another" loop. What was typed and neither saved nor abandoned is brought back on Android for a day ([add.md](screens/add.md)).

### Validation

- Save with no amount or `0`: `REJECT` haptic, the amount area shows the error state and _Indique un montant_ below it, TalkBack announces it. Nothing else is required.
- _Virement_ with the same account on both sides: _Choisis deux comptes différents_ on _Vers_.
- Too many digits are prevented by the keypad rather than reported (five digits before the comma, so at most 99 999,99 €; the sixth is refused with `REJECT`). This cap on a transaction is narrower than the server's bound (99 999 999,99 €, which balances and plans need) on purpose: no single expense is that large, and a stray extra digit is caught at once.
- Leaving Add with an amount typed or an option changed asks first: see [Leaving unsaved changes](#leaving-unsaved-changes).

### Web differences

- Expanded and medium: Add is a dialog (scales from 0.96 and fades, `spring.spatial.default`). Compact: a full-screen dialog, same as Android's layout.
- With a fine pointer and a physical keyboard, the on-screen keypad is hidden; the amount area is a real input in `amount.entry` style that takes digits, `,` and `.` (both become the decimal comma), Backspace, and Enter to save. With a coarse pointer or at compact width, the keypad shows.
- Focus starts in the amount. Tab order: type switch, amount, line chips, _Autre…_, entry options, _Enregistrer_.

### Accessibility

- The amount area is announced as _Montant, 12 euros 40_ (not "12 virgule 40"). Each key has a label (_Virgule_, _Effacer_; long-press action _Tout effacer_).
- The line chips are a single-select group; selection is announced (_Courses, sélectionnée_).
- After saving on Home, a polite announcement reads the new figure when it moved: _Reste à dépenser, 495 euros 45_ (507,85 € before a 12,40 € expense with no line). An expense its line had planned doesn't move it: only _Dépense enregistrée_ is said ([home.md](screens/home.md#accessibility)).

---

## Editing, deleting and undo

### Opening a transaction

Open the [operation form](screens/activity.md#transaction-detail) directly. Android pushes the transaction screen. Web uses a detail pane from 1200 px and a full page below. The phone dock leaves. The amount comes first, followed by relevant fields. Offer lines directly under an unplanned expense. The first change reveals the save tray and the new forecast if it changes.

The menu holds _Refaire aujourd’hui_ and _Séparer une partie_ for eligible everyday expenses, _Rembourser_ for a purchase, _Changer de ligne_ when the editor has no _Ligne_ row, plus _Supprimer_. Save locally, restore the list position, briefly tint the surviving row and offer _Annuler_. An edit, split or repeat can only undo its own changes.

Rules:

- Type can switch among _Dépense_, _Revenu_ and _Remboursement_. A _Virement_ or an _Ajustement_ can't change type (delete it and add the right thing). An _Avant Pocket_ entry can change only its amount and line.
- An entry that logged itself (automatic line) edits like any other. Changing its amount doesn't change the line's plan.
- A transaction not sent yet can be edited, on either app; the outbox keeps only its latest version, so the edit goes out as one write with the rest.

### Deleting

Three ways in, one result:

| Where                          | How                                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| Transaction screen (both apps) | _Supprimer_ in the top app bar's `more_vert` menu (Android) or the detail's `more_vert` (web) |
| Activity row, Android          | Swipe from the end edge towards the start (right to left)                                     |
| Activity row, web              | Delete on the focused row, a compact swipe or _Supprimer_ inside the operation                |

No confirmation dialog. The row fades, then collapses ([Delete with undo](06-motion-haptics.md#other-changes)), and the snackbar shows _Dépense supprimée_ with _Annuler_. For other types: _Opération supprimée_.

**Swipe to delete (Android)**

- Only end-to-start. Start-to-end does nothing: the left edge is the back gesture's territory, and one direction is easier to learn.
- The row follows the finger; behind it, `surfaceContainerHighest` with the `delete` icon in `onSurfaceVariant` at the trailing edge. No red.
- Threshold at 40% of the row's width: past it, the icon scales to 1.2 with `GESTURE_THRESHOLD_ACTIVATE`; back under, `GESTURE_THRESHOLD_DEACTIVATE`. Release past the threshold deletes; release before springs back.
- Swipe deletes a transaction in Activity or search results. The dated rows on Comptes open the transaction. To [ignore a pending transfer](#ignoring-a-pending-transfer), open its slip.
- Accessibility: every swipeable row exposes a custom action _Supprimer_, so TalkBack and switch users never need the gesture.

**Deleting an automatic entry.** If the deleted transaction was logged by an automatic line, that occurrence doesn't get logged again silently. It comes back as _À valider_ on its line (still counting at the planned amount), so a wrongly logged rent can be re-entered with the right amount or skipped with _Pas ce mois-ci_.

**Deleting a paid-from-pot expense** also removes its pending transfer if not yet done. If the transfer was already marked _C’est fait_, the transfer stays (it happened at the bank) and only the expense goes.

### Undo

- The snackbar stays 8 seconds, or longer if Android's _Time to take action_ accessibility setting or a screen reader asks for it ([components/system-components.md#snackbars](components/system-components.md#snackbars)). It never auto-dismisses while focused.
- One snackbar at a time. A second deletion replaces the first snackbar; the first deletion stands.
- _Annuler_ restores the transaction exactly (same id, same values), the row expands back in place, and nothing else is shown.
- Undo is a soft delete: the delete is a write like any other, kept in the device's store and sent with the next sync so the other devices see it, and _Annuler_ restores the same record. A deleted record stays as a tombstone whose contents are wiped after 30 days; its id stays, so a device that was offline that long can't bring it back ([design § 5.2](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#52-records)).
- Edits have no undo: the person made the edit on purpose and can edit again. On Android, a line saved over several months is an exception, as they can’t be put back by hand: _Plan modifié_ with _Annuler_ (actions round). A purchase in several payments or a provision just made has _Annuler_ too. An account’s, a pot’s or a loan’s form is the exception, as it can change several things at once: _Compte modifié_ with _Annuler_ (actions round); not _Début du mois_.

**Undo and the outbox.** The outbox keeps each record's latest state only, so a delete undone before the next send sends the record as it was, and a delete already sent is followed by the restore. The Phase 6 queue's own undo rules (removing queued operations) went with the queue.

### Editing in a closed month

Transactions in a closed month stay editable: corrections and late receipts really happened, and balances must stay right ([../spec/02-concepts.md#month-close](../spec/02-concepts.md#month-close)).

1. Opening a transaction whose month is closed shows a note above the first field, `info` icon, `bodyMedium`, `onSurfaceVariant`: _Novembre est clôturé. La différence sera reportée sur décembre._
2. Saving recalculates the closed month's actual figures. The difference with its snapshot shows on that month as _Modifié après clôture : −12 €_ (`labelSmall`, `edit_calendar`).
3. The same difference is carried into the current open month as a carried entry: Home's figures move, and the month's Activity shows a row _Reporté de novembre_ with the amount, which can be opened but not edited (it follows the closed month).
4. The leftover choice made at close is not redone.

The same applies to deleting, adding a late transaction dated in a closed month, changing a date across the boundary, and changing _Compte pour_ into or out of a closed month. When the edit moves money between two closed months, each shows its own _Modifié après clôture_; the net goes to the open month.

---

## Leaving unsaved changes

Applies to every form: Add, the transaction screen, line, group, account and pot editors, the move-money sheet, settings forms, and the steps of setup and month close.

### Rules

- A form **has changes** when at least one value differs from its starting value. Typing then deleting back to the original is no change. On Add, the starting values are the defaults, so an amount other than empty or any changed option counts.
- No changes: leaving is immediate, with the normal back animation. No dialog.
- Changes: leaving asks once, with the dialog from [09-content.md](09-content.md#confirmation-dialogs): title _Abandonner les modifications ?_, no body, buttons _Abandonner_ and _Continuer l’édition_.
- _Continuer l’édition_ is the default (focused) button and the result of dismissing the dialog (scrim tap, back).
- The dialog never appears after a successful save, or when leaving is caused by the app.
- Setup and month close write nothing until their step's _Continuer_ or final button, so leaving them follows the same rule per step. Setup's finished steps are already saved and are never lost.

### Android: predictive back

Predictive back must be on (`predictiveBackGestureEnabled: true`; see [06-motion-haptics.md](06-motion-haptics.md#transitions-between-screens)).

- **No changes**: the screen shrinks and follows the gesture (system preview); releasing commits, cancelling springs back.
- **Changes**: the form registers a back handler, so the system shows no preview. Releasing the gesture opens the dialog. The same happens for the `close` / `arrow_back` button in the top app bar.
- **Bottom sheets with a form** (Valider, move money, line editor on Android): with changes, dragging the sheet down or tapping the scrim doesn't dismiss; the sheet springs back and the dialog opens. Without changes, the sheet dismisses normally.
- **A menu action that takes the item away** (archive, delete, from a line's editor): with changes, the same dialog first; _Abandonner_ goes on with the action, a delete still asking its own question.

### Web

- In-app navigation (sidebar, a link, another row in list-detail, closing a dialog with Escape) is intercepted with the same dialog.
- Closing the tab or reloading uses the browser's own `beforeunload` prompt, only when there are changes. Its text can't be customised.
- Browser back closes the dialog open over the page and leaves the page; with something typed in it, the dialog asks first, as Escape does. The question itself closes the same way, as _Continuer l’édition_. Add is a page: back leaves it (asking with changes). A dialog that waits for the network can't close: back leaves its page. With no dialog open, back is treated like in-app navigation. Setup follows the same rules.

### Accessibility

The dialog moves focus to _Continuer l’édition_. On close, focus returns to the control that triggered the leave (or to the field that had focus if the person chose to continue).

---

## Empty, loading and error states

### Loading

Thresholds from [06-motion-haptics.md](06-motion-haptics.md#loading):

| Wait                 | Show                                                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| Under 300 ms         | Nothing. The previous content stays, or the page is blank for that moment.                                 |
| 300 ms to 2 s        | Lists: skeleton rows. Whole screens with no structure yet: `LoadingIndicator`.                             |
| Over 2 s, or unknown | `LoadingIndicator` plus one line saying what's happening (_Synchronisation…_, _Préparation de l’export…_). |

### Skeleton rules

- Skeletons are static `surfaceContainerHigh` blocks shaped like the real component: for a [Transaction row](components/pocket-components.md#transaction-row), a 40dp circle, two text bars (60% and 35% of the text width, `corner.small`) and a right-aligned amount bar. Never shimmer, never pulse.
- Show as many skeleton rows as fit the viewport, at most eight.
- **Never skeleton a number with a fake value.** The hero never shows `0,00 €` while loading: it shows a block the size of the figure under its label. A wrong number for 400 ms is worse than no number.
- Both apps read the device's store, so a sync never shows a skeleton: figures change in place. Skeletons appear only while the store opens (at launch, and on the web until the browser has its key) and on a new device until its first sync has brought the budget.
- Day headers, section titles and the header (or the top app bar on a pushed screen) are real from the first frame; only the data is skeleton.

### Empty states

Use the [Empty state](components/pocket-components.md#empty-state) component: the pocket composition (a 96dp pocket in the context's color with one 40dp Material Symbol), a `headlineSmall` sentence, and at most one action. Copy from [09-content.md](09-content.md#empty-states). Placement: `space.12` from the top of the region, centered, inside the region that is empty (a section of Home, not the whole screen).

| Kind                   | Example                                                                                                              | Rule                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Nothing exists yet     | Home before setup, Accounts with no pots                                                                             | Invite the one action that fills it (_Commencer_, _Créer une poche_)                     |
| Nothing in this period | Activity for a month with no operations                                                                              | No pocket. Offer _Ajouter une dépense_ or, in a future month, _Voir le plan de janvier_. |
| Filtered to nothing    | Search with no results                                                                                               | Offer to clear (_Effacer la recherche_)                                                  |
| Done, nothing left     | _Tout est passé ce mois-ci_                                                                                          | No action; it's a good state, said plainly                                               |
| Not available yet      | _Les rapports apparaissent après ton premier mois clôturé_; a destination not built yet: _Cet écran arrive bientôt._ | No action                                                                                |

Activité keeps its empty months and searches to a sentence and one action. Other screens use the [pocket composition](components/pocket-components.md#empty-state).

### Errors

| Kind                                  | Shown as                                                                                                                        | Copy                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A field is invalid                    | Inline on the field                                                                                                             | See [Forms and validation](#inline-errors)                                                          |
| A save failed                         | Message at the top of the form, values kept                                                                                     | _Le serveur ne répond pas. Réessaie dans un moment._ + _Réessayer_                                  |
| One section of a page failed to load  | Inside that section, replacing its content: `sync_problem` 24dp, one line, _Réessayer_ text button. The rest of the page works. | _Impossible de charger cette partie._                                                               |
| A screen that needs the server failed | Empty state with `cloud_off` (sign-in, _Appareils_, the account's actions; the budget's screens read the device's store)        | _Le serveur ne répond pas. Réessaie dans un moment._ + _Réessayer_                                  |
| The server can't be reached           | The screen as it is, from the device's store, plus [Sync status](components/pocket-components.md#sync-status)                   | none on the screen itself                                                                           |
| Web offline                           | Banner under the top of the page, except on Home (its header says it)                                                           | _Pas de connexion. Les modifications sont gardées dans ce navigateur et seront envoyées plus tard._ |

Rules:

- **Errors never replace data that's still valid.** Stale data with a note beats an error screen.
- **Retry**: background work (sync, refresh) retries by itself with backoff; anything the person started gets a _Réessayer_ button. After _Réessayer_, the button shows the loading state; a second failure shows the same message again (no escalating copy).
- Pull to refresh ([components/system-components.md#pull-to-refresh](components/system-components.md#pull-to-refresh)) on Home, Activity and Comptes on Android triggers a sync. The web has no pull to refresh; it syncs when the tab comes back to the front and when the connection returns.
- Error icons (`warning`, `error`, `sync_problem`) never sit next to an amount.

### Accessibility

Loading regions set `aria-busy` (web) or a _Chargement_ state description (Android) instead of announcing every skeleton. An empty state's headline is a heading. Errors that appear without user action (a section failing) are announced politely, once.

---

## Offline and sync

With local-first ([design § 7](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#7-sync-and-conflicts), [phase plan](../superpowers/plans/2026-12-11-local-first.md)), each device holds the whole budget, encrypted, and every write to it works offline, on both apps. It replaced, in December 2026, Android's cache and queue (transactions only) and the web's online-only rule (_Pas de connexion. Les modifications ne sont pas enregistrées._); this file before 12 December 2026 describes them.

### Both apps: the store and the outbox

Each device keeps the whole budget in its encrypted store (Android: SQLite; web: IndexedDB, opened by one leading tab). Every screen reads the store, and every write is applied to it first, so the figures settle at once, online or not, with the same formulas everywhere.

With sync on, each write also goes into the device's **outbox**: the records it hasn't sent yet. With sync off, the data home has no outbox, because there's nowhere to send to: no markers, no sync status, no _Enregistrée…_ snackbar.

What works offline:

|                                 |                                                                                                                                                                                                                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Works offline, both apps        | Every write to the budget: transactions (add, edit, delete, undo), _Valider_, _C’est fait_, _Ignorer_, the plan and its lines, month overrides, move money, accounts and pots, _Corriger le solde_, setup, settings, the weekly check-in; the export; search over the whole history |
| Works offline with sync off too | Month close and reopen (there is only one device)                                                                                                                                                                                                                                   |
| Needs a connection              | Month close and reopen **with sync on**; adding a device, removing one with a key change, changing the 12 words, turning sync on or off, signing in and the account's actions, the app update                                                                                       |

**_Disponible en ligne_.** Of the budget's actions, only the close and the reopen with sync on use it: the device must be caught up (online, its outbox sent, pulled within the last few seconds), so two offline devices can't close the same month with different data ([design § 7.5](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#75-closing-a-month)). Offline, _Clôturer_ is shown but disabled with _Disponible en ligne_ under it (never a dialog). Online but not caught up, the close sends first, _Envoi de tes modifications avant la clôture…_, then runs locally and pushes in one request. The key, device, sync-mode and account actions say the same line when offline, where the action would be.

**When it sends.** After each write (if online), when connectivity returns, when the app comes to the foreground, and on pull to refresh (Android). Several writes to one record before a send go as one. A record is sent with its id and clock, so a resend is never a duplicate. Each send also pulls what the other devices wrote since the last one and merges it.

**Retries.** Network failures retry with backoff (about 5 s, 30 s, 2 min) and then wait for the next trigger. They don't count as failures: the status stays _hors ligne_, with the count. The server refusing a record is a failure: that record stops, the others continue. An expired session stops sending until the person signs in again, with Home's slip _Reconnecte-toi_ ([sign-in.md](screens/sign-in.md)); sync turned off on another device shows that device's screen ([sync.md](screens/sync.md#the-other-phones-afterwards)).

### Pending markers on rows

- A transaction that hasn't been sent yet shows `sync` at 18dp after its meta line (date, account), in `onSurfaceVariant`, content description _Pas encore envoyée_. See [Transaction row](components/pocket-components.md#transaction-row).
- A failed one shows `sync_problem` instead, with _Pas envoyée_. Tapping the row opens it with a note at the top: the reason in plain words, and the actions _Réessayer_ and _Supprimer_.
- An unsent transaction is still **real**: ink, upright, solid. It is never dashed or pencil, which would mean planned. Unsent is a delivery state, not a kind of money.
- No markers with sync off.

The first write saved while offline shows the snackbar _Enregistrée sur le téléphone. Envoi dès que possible._ (the web: _Enregistrée dans ce navigateur. Envoi dès que possible._), on Home too; later ones in the same offline period are silent on Android. Web Add shows the browser notice for each offline creation.

### Sync status

The [Sync status](components/pocket-components.md#sync-status) component (_Synchronisation_) shows only when there's something to say, with sync on. Android, and the web at compact width: a segment at the end of the header's range line, after `·` (Home's month heading, Activité's month strip and Comptes' subtitle), with a 14dp icon in `onSurfaceVariant` (`error` when failed) and short words instead of a count badge. It is part of the heading's spoken label, a button of its own on the web when it opens the sheet, and never takes an action slot ([bars spec](../superpowers/specs/2026-12-09-bars-design.md#sync-status-in-the-range-line)). Web at medium and expanded: the sidebar item _Synchronisation_ above _App Android_ (expanded) or an icon-only status above _App Android_ on the rail (medium), with the same states. Each opens the sheet _Pas encore envoyées_ when something waits or failed, and is text otherwise. _Réglages › Synchronisation_ repeats the state in its switch row's meta, with _à jour_ when everything is sent and _en échec_ when a sync failed with nothing to send, and has a row _Pas encore envoyées_ that opens the same sheet ([sync.md](screens/sync.md)).

| State                   | Range-line segment                      | Spoken                                               | Tap                                                        |
| ----------------------- | --------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------- |
| All sent, online        | none                                    |                                                      |                                                            |
| Offline, nothing queued | `cloud_off` _hors ligne_                | _Pas de connexion_                                   | Nothing: it is text                                        |
| Offline, queued         | `cloud_off` _hors ligne · 2 en attente_ | _Pas de connexion, 2 opérations pas encore envoyées_ | Sheet _Pas encore envoyées_ listing the unsent changes     |
| Sending (over 300 ms)   | `sync` _envoi…_                         | _Synchronisation…_                                   | Nothing                                                    |
| Failed                  | `sync_problem` _3 non envoyées_         | _3 opérations n’ont pas pu être envoyées._           | Sheet _Pas encore envoyées_ listing them, with _Réessayer_ |

Failures use `error` color on the icon only; the words stay `onSurfaceVariant`. Failed also keeps its slip on Home, on both apps; its _Réessayer_ syncs from there. There's no notification for sync state.

**Records this device can't read.** A record another device wrote with a newer version of the app, or one of an older key that a restored copy brought back, is kept aside (quarantine), never shown and never lost. The status sheet says so above _Réessayer_, `info` _3 éléments ne peuvent pas être lus sur cet appareil. Ils sont gardés de côté._ A newer one applies after the update; an older key's can't be opened by any update, so the line promises none.

### Conflicts

Pocket has one person and a few devices, so conflicts are rare. **The later write wins**, per record, by a hybrid logical clock: the time the write was made on its device, kept from going backwards, not the time the server received it.

- When two devices changed the same record since they last synced, the later write wins everywhere, and the operation's detail shows a note under the amount, `info`: _Modifiée ailleurs, puis remplacée par cette version._ The note stays until the operation is next edited. (The design pass's board drew `history`; `info` stays, because `history` already marks _Avant Pocket_ entries, [07-iconography](07-iconography.md#transaction-types).)
- A delete is a write like any other: an edit later than the delete restores the operation with the edit, and a delete later than an edit deletes it.
- An expense written on a line that was archived meanwhile is kept (archived lines keep history). On a line that was deleted, it becomes _Hors plan_, with the note _Sa ligne a été supprimée entre-temps._
- An expense written for a month that was closed meanwhile is a late transaction: it counts through _Modifié après clôture_, now derived from the operations themselves (see [Month close](#month-close)).

### The web

- The web opens its store once its key is there: kept in the browser (_Se souvenir de ce navigateur_, the default) or in memory only, in which case a reload or a long idle time shows the locked page ([pairing.md](screens/pairing.md#web-unlocking-a-browser)). Pages show their skeletons until the store is open.
- One tab leads: it holds the store and syncs; the other tabs go through it.
- Offline, the web works as Android does: writes saved in the browser and sent later, the status above; a banner under the top of every page but Home says so, _Pas de connexion. Les modifications sont gardées dans ce navigateur et seront envoyées plus tard._ (the error table's _Web offline_ row).
- The web is always synced: with sync off, it shows the data-home screen instead of figures ([sync.md](screens/sync.md#the-data-home-screen)).

### Accessibility

Sync status changes are announced politely on three transitions, as in [Sync status](components/pocket-components.md#sync-status): going offline (_Pas de connexion_), back online with the outbox sent, and a failure. Nothing is announced while sending. The pending marker's content description is part of the row's description: _Animaux, 12 euros 90, Croquettes, compte courant, aujourd’hui, pas encore envoyée._

---

## Confirmations and destructive actions

**Prefer undo.** A dialog interrupts every time to protect against a rare mistake; undo costs nothing when there's no mistake. Pocket confirms only when undo can't fully restore the state, or when the consequence is far from where the person is looking.

| Action                                | Pattern                                                                                                                                                                                                                                          | Copy                                                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Delete a transaction                  | Undo snackbar                                                                                                                                                                                                                                    | _Dépense supprimée_ / _Opération supprimée_                                                                                                           |
| _Valider_ a due item                  | Undo snackbar                                                                                                                                                                                                                                    | _Électricité validée : 71,20 €_                                                                                                                       |
| _C’est fait_ on a pending transfer    | Undo snackbar                                                                                                                                                                                                                                    | _Virement noté_                                                                                                                                       |
| _Corriger le solde_                   | Undo snackbar                                                                                                                                                                                                                                    | _Solde corrigé : ajustement de −12,40 €_                                                                                                              |
| Move money between lines              | Undo snackbar                                                                                                                                                                                                                                    | _20 € pris sur Cadeaux pour Sorties_                                                                                                                  |
| Skip an occurrence (_Pas ce mois-ci_) | Undo snackbar                                                                                                                                                                                                                                    | _Électricité : pas ce mois-ci_                                                                                                                        |
| Archive a line                        | Undo snackbar                                                                                                                                                                                                                                    | _Ligne archivée_                                                                                                                                      |
| Archive a group                       | Dialog when it has lines, no undo after it; else undo snackbar                                                                                                                                                                                   | _Groupe archivé_                                                                                                                                      |
| Restore an archived line              | Undo snackbar: its records go back as they were, the archive’s date included                                                                                                                                                                     | _Ligne désarchivée_                                                                                                                                   |
| Archive an account                    | Undo snackbar                                                                                                                                                                                                                                    | _Compte archivé_                                                                                                                                      |
| Delete a line with no transactions    | Undo snackbar                                                                                                                                                                                                                                    | _Ligne supprimée_                                                                                                                                     |
| Delete a line with history            | Dialog, archive offered first                                                                                                                                                                                                                    | 09: _Supprimer « Courses » ?_                                                                                                                         |
| Delete an archived line               | As for a live line, without archiving offered                                                                                                                                                                                                    | 09: _Supprimer « Courses » ?_                                                                                                                         |
| Delete an account                     | Dialog; only possible with no operations                                                                                                                                                                                                         | 09: _Supprimer « Livret A » ?_                                                                                                                        |
| Delete a group                        | Only when it has no lines (archived included). Undo snackbar. Otherwise the snackbar _Déplace ou supprime ses lignes d’abord._                                                                                                                   | _Groupe supprimé_                                                                                                                                     |
| Delete a pot                          | Only when its balance is zero and nothing is _à reprendre_; undo snackbar. Otherwise disabled with _Vide la poche d’abord._ One that lines use, or that a closed month's split names, is archived instead: its item is disabled with the reason. | _Poche supprimée_                                                                                                                                     |
| Delete a tag                          | Removes it from all its operations; undo snackbar                                                                                                                                                                                                | _Étiquette supprimée_                                                                                                                                 |
| Remove a month override               | Undo snackbar                                                                                                                                                                                                                                    | _Montant de décembre retiré_                                                                                                                          |
| Change the month start day            | Dialog: the current month keeps its dates, the next one is the transition month                                                                                                                                                                  | _Changer le début du mois ?_ / _Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er._ / _Changer_, _Annuler_ |
| Close a month                         | The flow's final button is the confirmation; no extra dialog                                                                                                                                                                                     | _Clôturer novembre_                                                                                                                                   |
| Reopen a month                        | Dialog                                                                                                                                                                                                                                           | 09: _Rouvrir novembre ?_                                                                                                                              |

### Archive versus delete

- **Archive** is the normal way to stop something. It keeps history, can be undone at any time with _Désarchiver_, and is the action offered first in menus. Archived lines are hidden from Plan and listed under _Lignes archivées_ in its overflow menu, the same way as _Comptes archivés_. Archived accounts are hidden from Comptes and reached from _Comptes archivés_ in its overflow menu.
- **Delete** is for mistakes: a line created by error, an account typed twice. When deleting would lose history, the dialog says what happens and offers _Archiver_ as the first button.
- Archiving a line ends it from the current month on: its future planned amounts disappear from Les mois à venir; the current month keeps any transactions already on it and its plan for this month. Archiving an account with a non-zero balance is allowed (the bank account was closed and the balance is stale); its balance stops counting in totals.

### Dialog rules

- Title is the question, body the consequence, buttons are verbs ([09-content.md](09-content.md#confirmation-dialogs)). M3 basic dialog on both apps ([components/system-components.md#dialogs](components/system-components.md#dialogs)).
- The destructive button's text is `error` color; it is never the focused default. Focus starts on the safe choice (_Annuler_, or _Archiver_ when offered).
- Never stack a dialog on a dialog. Never confirm then also offer undo for the same action.

---

## Search and filter

[Activité](screens/activity.md#search-and-filters) combines the selected month, a spending pocket and search.

### Entry

On a phone, search replaces the month header. Desktop keeps the field in the header. Before typing on a phone, choose an existing tag, everyday line or account. Back returns to the month.

### What a query matches

Each word must match somewhere in the same operation. Ignore case and accents. A month name matches the counted budget month, including account-specific dates and _Compte pour_.

| Matches               | How                                                                                                                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Description           | Contains the words, case and accents ignored (_vetérinaire_ finds _Vétérinaire_)                                                                                                                                  |
| An expense's own name | Same, in the local ledger (_pharm_ finds _Pharmacie_)                                                                                                                                                             |
| Line name, group name | Same                                                                                                                                                                                                              |
| Tag name              | Same                                                                                                                                                                                                              |
| Account and pot name  | Same                                                                                                                                                                                                              |
| Day                   | The date written whole: _12 décembre_, _8 déc. 2025_, _12/12_, _hier_, _aujourd’hui_. With no year, that day in any year                                                                                          |
| Amount                | If the query parses as an amount with the [French parser](#parsing-french-numbers): `12,40` or `12.40` matches exactly 12,40 €; `12` matches every amount from 12,00 € to 12,99 €; `12,4` matches exactly 12,40 € |

Search runs as you type, 250 ms after the last keystroke, from the first character.

### Filters

Choose a single line or flow in the pocket. The amount follows that selection. Press again or choose _Tout afficher_ to return. Queries cover the entire local history, including offline. Keep structured links from other screens. No chips or date range selector.

### Results

- Grouped by day, newest first, under [Day headers](components/pocket-components.md#day-header). Day headers include the year when it isn't the current year (_Lundi 7 décembre 2025_).
- The pocket totals all matches, including later pages. With spending present, give net spending and identify the contributing subset. With only transfers or only income, give that total.
- **Highlighter on matches**: the matched characters in description, line, tag or account names get a `pocket.highlight` background with `pocket.onHighlight` text; an amount match highlights the whole amount. This is the one place where several highlights per screen are allowed ([02-color.md](02-color.md#the-highlighter-where-its-allowed)). Filters alone highlight nothing.
- Results are the same rows as anywhere else: tap to edit, swipe to delete on Android, with undo.
- Results load in pages of 50 as you scroll, with skeleton rows at the end while loading.

### No results

- With a query: the 09 empty state _Aucune opération pour « vétérinaire »_ with _Effacer la recherche_.
- Filters only: _Aucune opération avec ces filtres_ with _Effacer les filtres_.
- Query and filters: the query version, and the action clears the filters first (_Effacer les filtres_), since filters are the likelier cause.

### Accessibility

The result count is announced politely after each search settles. Each segment announces its amount and selection state.

---

## Pickers

One table for every picker in Pocket. The choice of container follows M3: a **menu** opened from the Pocket select trigger for short lists chosen from a form field, a **bottom sheet** on Android when the choice comes from a chip or the list is long, searchable or shows extra information, a **dialog** for the system date picker. On web, sheets become popovers (listboxes for lists) anchored to the trigger at medium width and up, and stay bottom sheets at compact width.

| Picker           | Items                                                                    | Android                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Web (medium and up)                                                                                                                              | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account          | Usually 3 to 6                                                           | From Add's account chip and transaction edit: bottom sheet of [Account rows](components/pocket-components.md#account-row), picker variant (avatar, name, balance; the current one shows `check`). In forms (line editor _Compte par défaut_, transfer _De_ / _Vers_): the select trigger's menu, items with avatar, name, balance                                                                                                                                             | Popover listbox from the chip; the select trigger in forms, same content                                                                         | Archived accounts excluded. On _Vers_ in a transfer, pots are listed under their account, indented. See [Decisions](#decisions), 12.                                                                                                                                                                                                                                                                                                                                                                                                     |
| Line             | 10 to 60                                                                 | [Line picker](components/pocket-components.md#line-picker) in a modal bottom sheet, with the search field _Rechercher une ligne_ always at the top, grouped by group with [Group headers](components/pocket-components.md#group-header)                                                                                                                                                                                                                                       | Combobox popover: type to filter, arrows to move, Enter to choose                                                                                | Shows only lines that fit the context (type on Add, kind in move money). _Hors plan_ is the first item where a transaction can have no line.                                                                                                                                                                                                                                                                                                                                                                                             |
| Group            | 5 to 15                                                                  | Select trigger, menu with group avatars                                                                                                                                                                                                                                                                                                                                                                                                                                       | Select menu                                                                                                                                      | _Nouveau groupe_ at the bottom opens the group editor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Icon             | The curated list from [07-iconography.md](07-iconography.md#group-icons) | Bottom sheet, grid of 48dp cells grouped by theme with `titleSmall` theme titles                                                                                                                                                                                                                                                                                                                                                                                              | Popover grid, 40px cells                                                                                                                         | Selected cell: `secondaryContainer` fill and a check badge. Arrow keys move in the grid on web.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Color            | The fifteen group colors                                                 | Inline in the editor: a row of fifteen 40dp swatches, wrapping                                                                                                                                                                                                                                                                                                                                                                                                                | Same, 32px                                                                                                                                       | Each swatch has its French name as label (_Menthe_); selected has a check, one already taken shows its group's icon. Never a free color picker.                                                                                                                                                                                                                                                                                                                                                                                          |
| Date             | Any past day up to today                                                 | Add's date chip opens the quick choices _Aujourd’hui_, _Hier_, _Autre date…_ in a bottom sheet; _Autre date…_ opens the M3 date picker dialog. Date fields elsewhere open the dialog directly                                                                                                                                                                                                                                                                                 | Quick choices in a popover (bottom sheet at compact), then the Pocket date field (`<input type="date">`) with the browser's picker; typing works | Monday-first weeks. Future days are disabled on transactions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Date range       | Two dates                                                                | M3 date range picker, full-screen dialog                                                                                                                                                                                                                                                                                                                                                                                                                                      | Two date fields, start and end                                                                                                                   | Activité's _Période_ chip, shown while searching or filtering (D38, bars spec B9)                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Month            | Budget months                                                            | The month list, a listbox in a bottom sheet titled _Choisir un mois_: one row per month, newest first, opened scrolled to the selected month, with the month name (year when not the current one), its dates on every row, the month's state in words at the end (_Clôturé_, _À venir_, _En cours_), a future month's name in pencil, no status dot; the current month's name carries the highlighter as a text-box fill; _Revenir à ce mois-ci_ at the top when away from it | Popover listbox with the same rows (bottom sheet at compact)                                                                                     | Used for the month heading, _À partir de_, _Jusqu’à_, _Compte pour_, override months and pot targets. Months that can't be chosen (before the first budget month, closed months for plan edits) are shown disabled, not hidden: it is a listbox, not a menu. One exception: _À partir de_ on a bill line that has an end month (a loan, an instalment purchase) can go back up to 10 years, so payment counts start at the real first payment. Months before Pocket create no due items and no entries. See [Decisions](#decisions), 11. |
| Day of month     | 1 to 31                                                                  | Dialog with a 7-column grid of 31 numbers (not a calendar: no weekdays)                                                                                                                                                                                                                                                                                                                                                                                                       | Popover grid                                                                                                                                     | Helper under 29, 30, 31: _Les mois plus courts : le dernier jour._ Error from 09 if typed out of range.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Frequency        | The seven options in the 09 glossary                                     | Select trigger and menu                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Select menu                                                                                                                                      | _Chaque semaine_ only for spending lines, then the select _Jour_ (_Pas de jour fixe_, _Lundi_ … _Dimanche_). _Une seule fois_ then asks a month. Every-N-months options ask the first month.                                                                                                                                                                                                                                                                                                                                             |
| Pot              | Pots with available amount                                               | Bottom sheet list with pocket avatars                                                                                                                                                                                                                                                                                                                                                                                                                                         | Menu                                                                                                                                             | Used by _Payé avec la poche…_, leftover, _Couvrir avec une poche_                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Type (Add, edit) | _Dépense_, _Revenu_, _Virement_ + _Remboursement_                        | Not a picker: a three-segment segmented button, and _Remboursement_ is a switch (`undo`) in the expense's options                                                                                                                                                                                                                                                                                                                                                             | Same                                                                                                                                             | See [Switching type](#switching-type). Not a four-item menu: four labels don't fit 328dp, and a refund is an expense in reverse.                                                                                                                                                                                                                                                                                                                                                                                                         |

Rules:

- A picker shows the current value selected when it opens, scrolled into view.
- A form's group, pot or account picker ends with _Nouveau groupe_, _Nouvelle poche_ or _Nouveau compte_: its editor opens over the draft, and what it makes comes back chosen. Cancelled, the draft is as it was. A form whose host can't open the editor (Premiers pas, _Tester un achat_) doesn't offer it.
- Choosing in a single-select picker closes it immediately; multi-select pickers (filters) have _Appliquer_ at the bottom of the sheet on Android and apply live on web.
- Sheets and popovers never contain a second sheet. _Nouveau groupe_ replaces the menu with the editor.
- `SEGMENT_TICK` haptic on selection in grids and menus (Android).
- Accessibility: menus and grids expose list or grid semantics with position (_Menthe, 4 sur 10, sélectionnée_); the day grid says _Le 15_; the month list says _Novembre, du 5 novembre au 4 décembre, clôturé_ where relevant.

---

## Month navigation

Uses the [Month switcher](components/pocket-components.md#month-switcher): the month heading (name and range; tap opens the month list, [Pickers](#pickers)) and the two month keys at the end of its row (`chevron_left`, `chevron_right`, each on a press base). The header says when, the dock says where ([bars spec](../superpowers/specs/2026-12-09-bars-design.md), D38).

### Where it appears

| Screen                      | Month switcher                                                     | Range                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Home                        | Yes, the month heading is the page heading (Android and web)       | First budget month to 12 months ahead                                                                                                   |
| Activity                    | Yes, the sticky month heading                                      | First budget month to 12 months ahead. A future month can already hold recorded operations ([activity.md](screens/activity.md#states)). |
| Plan                        | Yes, the sticky month strip under the title row                    | First budget month to 12 months ahead                                                                                                   |
| Rapports (web)              | Yes, for _spending by group_                                       | First to current                                                                                                                        |
| Les mois à venir, Vue année | No: they show many months at once                                  |                                                                                                                                         |
| Month close                 | No: it's about one month, named in the title                       |                                                                                                                                         |
| Comptes                     | No: balances aren't monthly; the subtitle says _Soldes au 10 déc._ |                                                                                                                                         |

The selected month is **shared** between Activity, Plan and Rapports during a session, so looking at July in Activity then switching to Plan shows July's plan. It resets to the current month on a cold start (Android), on page load (web), and on Android after the app has been in the background for 30 minutes.

### Moving

- The month keys step one budget month. `SEGMENT_TICK` haptic; content slides with shared axis X in the direction of time ([06-motion-haptics.md](06-motion-haptics.md#transitions-between-screens)).
- Tapping the month heading opens the month list to jump.
- A horizontal swipe on the month heading itself (at least 40dp) steps the month: right is the previous month, left the next, with `SEGMENT_TICK`. There is no swipe on the content: Activity rows already swipe, and the edges belong to the back gesture.
- At the ends of the range, the chevron is disabled.
- The month name follows [03-typography.md](03-typography.md#dates-and-time): _Juillet_, _Juillet 2027_ outside the current year, with the date range under it in `bodySmall` when the start day isn't the 1st: _5 juil. → 4 août_.

### Back to today

When Home, Activité or Plan shows a month other than the current one, the [back-to-now accessory](components/system-components.md#back-to-now-accessory) _Revenir à décembre_ rises 12dp above the dock (Android and web compact). On web medium and up, where there is no dock, the month row ends with the text button _Revenir à décembre_ instead (Rapports too). Neither takes a slot in the header, so no header goes past two actions ([Decisions](#decisions), 16). It jumps back with the slide in the right direction. It isn't shown on the current month. A second tap on the current Accueil tab in the dock, once at the top, also comes back ([Navigation dock](components/system-components.md#navigation-dock)).

### Kinds of month

| Month                                                      | Looks                                                                                                                                                                                                                                                                                                                    | Can do                                                                                                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Current** (open)                                         | Ink for actuals, pencil for plan, as everywhere                                                                                                                                                                                                                                                                          | Everything                                                                                                                                                                                                |
| **Past, not closed** (the previous month before its close) | Its own night pocket, plus the slip _Novembre est terminé_ / _Clôture-le en 10 secondes._ with _Clôturer_                                                                                                                                                                                                                | Everything, plus close                                                                                                                                                                                    |
| **Closed**                                                 | The name is followed by a filled `task_alt`; no _Clôturé_ line in the header (the month list and the spoken label say _clôturé_). Plan amounts are read-only (from the snapshot). Actuals are ink.                                                                                                                       | Edit and add transactions (they carry, see [Editing in a closed month](#editing-in-a-closed-month)). _Rouvrir_ in the overflow menu (only the most recently closed month; see [Month close](#reopening)). |
| **Future**                                                 | The month name in pencil; everything in pencil: planned amounts only, slanted, no actual column. The note _Mois à venir : seulement le plan._ is the first line of the content (Android) or sits under the dates (web), like _Modifié après clôture_ ([Month switcher](components/pocket-components.md#month-switcher)). | Change plan amounts for this month (overrides), edit lines                                                                                                                                                |

### Editing plan amounts from a month

When a line's amount is changed while a specific month is selected in Plan, Pocket asks the scope inline in the line editor (two radio options, not a dialog): _Changer pour ce mois seulement_ (creates a month override; the field label becomes _Montant différent pour décembre_) or _Changer pour tous les mois_ (changes the line; affects every month that isn't closed). Default: this month only when the month isn't the current one; all months when it is the current month. Closed months offer neither.

### Accessibility

The month keys announce _Mois précédent_ / _Mois suivant_ and the month heading _Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois._ (a future month says _à venir_; the sync segment joins the label when there is one). Changing month moves no focus; the region's new heading is announced politely.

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

**Mixed figures.** _Reste à dépenser_, _par jour_ and _jusqu’à dimanche_ combine actuals with the plan of what's still due. They describe the present state, so they are ink. Coming months' margins are entirely planned, so they are pencil.

### Rules

1. **One figure, one kind.** A cell, a field or a chip shows either a planned or a real amount, never a value that is sometimes one and sometimes the other. When a due bill gets validated, its row changes from pencil to ink with the [due confirmation motion](06-motion-haptics.md#other-changes); it doesn't silently swap a number in place.
2. **Real first.** When both appear side by side, real comes first: _50,00 € sur 80 €_, columns _Réel_ then _Prévu_, the year grid's current month with ink above and pencil beneath.
3. **Name them when both are present.** Any view showing both kinds in one place labels them: column headers _Réel_ and _Prévu_ in tables and the year grid; _sur_ between the two in rows. Where a view has only one kind (coming months), the style is enough, plus _prévu_ in the section label (_Marge prévue_).
4. **Never prefill.** Future months never display a planned amount in a place where an actual will appear. The actual column of a future month is empty, not a copy of the plan.
5. **Planned cents hide when zero, real cents always show** ([01-direction.md](01-direction.md#design-decisions-log), D12). The difference in format is another cue.
6. **Pencil also means dashed and hatched** in shapes: due rows and pending transfers have the 1.5dp dashed `pocket.pencilLine` outline; planned bars in charts are outlined and hatched. Real items are solid. See [Line progress](components/pocket-components.md#line-progress), [Upcoming row](components/pocket-components.md#upcoming-row), [Pending transfer row](components/pocket-components.md#pending-transfer-row).
7. **A planned figure never becomes an input default that looks real.** The _Valider_ sheet's amount field is prefilled with the planned amount, but labelled _Montant réel_ and the planned figure stays visible under it in pencil (_Prévu : 68 €_).

### Screen readers

Slant and color are invisible to screen readers, so the words carry it:

- Planned amounts are read with _prévu_ / _prévus_; real ones without a qualifier, or with the verb that fits (_dépensés_, _reçus_).
- Line row: _Carburant, 50 euros dépensés sur 80 prévus, reste 30 euros._ (Cents read as _64 euros 30_; zero cents are omitted in speech even on real amounts.)
- Due row: _Électricité, 68 euros prévus, à valider aujourd’hui._
- Year grid cell, current month: _Décembre, Sorties, réel 80 euros, prévu 60 euros._
- Coming month: _Février 2027, marge prévue 597 euros 35._
- Home's figure: _Reste à dépenser, 507 euros 85._

These descriptions are built from the same data as the visible text, not maintained separately. See [10-accessibility.md](10-accessibility.md).

---

## Overspending and moving money

Principle 8: overspending is information, not an alarm. Uses [Line progress](components/pocket-components.md#line-progress), [Line row](components/pocket-components.md#line-row), [Hero amount](components/pocket-components.md#hero-amount) and the [Move money sheet](components/pocket-components.md#move-money-sheet).

### What it looks like

| Situation                           | Visual                                                                                                                                                                                                            | Copy                                                                                                                  |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Line over its monthly plan          | Progress bar full in the group accent up to a taller plan mark, then the overspend segment beyond it: the ink hatch (`pocket.over` on `pocket.overTrack`), taller than the bar; the tag `+20 €` before _sur 60 €_ | _20 € de plus que prévu_ under the bar, in ink at weight 600 after a hatch swatch                                     |
| Weekly line over this week's amount | Same, on the weekly bar; the tag `+8 €` before _sur 35 €_                                                                                                                                                         | _8 € de plus cette semaine_                                                                                           |
| Line exactly on plan                | Full bar, no hatch, no tag                                                                                                                                                                                        | _Tout est dépensé_                                                                                                    |
| _Reste à dépenser_ at zero          | No stroke; the figure in `pocket.onBrand`                                                                                                                                                                         | _Ton plan utilise tout le budget._                                                                                    |
| The month falls short               | A hatched stroke replaces the yellow one; the amount is positive, the label says what it is                                                                                                                       | _Il manque_ _52,15 €_, _pour tenir ton plan jusqu’au 4 janvier_, and the slip _Le mois est trop juste_ with _Choisir_ |
| A line on Home                      | Its bar loses its colour: ink hatching and an outline                                                                                                                                                             | _dépassé_; open: _20 € de trop, 80 € sur 60 €_ and _Rattraper_                                                        |

Never: red, the `warning` icon, a dialog, a notification, a badge, a shake, the group color changing. The line's position in the list doesn't change either.

### Where the action is

- On Home, in an overspent line's open bar (_Rattraper_), and on the slip _Le mois est trop juste_ (_Choisir_).
- In the line detail of any spending line, always, as _Prendre sur une autre ligne_ (`swap_vert`); in an over line's overflow on web and its long-press menu on Android, in the lists that keep [line rows](components/pocket-components.md#line-row).

### What a move changes

_Reste à dépenser_ is what remains once every line has used its plan ([../spec/02-concepts.md](../spec/02-concepts.md#left-to-spend-this-month-one-pool)). So:

| Taken from                     | Given to                    | _Reste à dépenser_                              |
| ------------------------------ | --------------------------- | ----------------------------------------------- |
| A line with room               | An overspent line           | Goes up by the amount that covers the overspend |
| A line with room               | Nothing: the month is short | Goes up by the amount                           |
| A line with room               | Another line with room      | Doesn't move                                    |
| A savings line not settled yet | Any of them                 | Goes up by the amount                           |

### The move-money flow

1. _Rattraper_ or _Choisir_ opens the [Move money sheet](components/pocket-components.md#move-money-sheet), its title naming what is missing: _Rattraper 20 €_, _Trouver 52,15 €_.
2. It lists the spending lines with room this month, largest first (Sorties 20 € over on 10 December: _Cadeaux_ 105 €, _Courses_ 90,70 €, _Carburant_ 30 €, _Animaux_ 27,10 €, _Coiffeur_ 25 €), then savings not settled yet (_Provision assurance auto_ 29,17 €). A weekly line's room is this month's plan minus what was spent this month.
3. One tap takes what is missing, or what the line has. Pocket writes **month overrides** for this budget month: the source minus the amount, the target plus the amount. An existing override is adjusted, not doubled.
4. The sheet closes, the bars take their new lengths, the figure settles; snackbar _20 € pris sur Cadeaux pour Sorties_ with _Annuler_, which puts the previous values back.

Edge cases:

- A move can't push the source into overspend: it stops at the line's room.
- A weekly line as source or target: the move writes an **extra amount for this month** on the line ([../spec/02-concepts.md](../spec/02-concepts.md#weekly-lines)); the weekly amount itself doesn't change.
- A closed month can't move money: the plan is a snapshot. Future months can (it's a plan edit), from the line's detail, with the month in the title: _Prendre sur une autre ligne en janvier_.
- Offline it works as any write, on both apps.
- Nothing to take from: _Aucune ligne n’a de reste ce mois-ci. Tu choisiras quoi faire à la clôture._ The month close offers _Couvrir avec une poche_ later.

### Accessibility

Overspend is stated in the line's description (_Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu._), never conveyed by the hatch alone. Each source's name carries the full action: _Prendre 20 euros sur Cadeaux, 105 euros disponibles_.

---

## Due and automatic items

Dated lines (bills, income, savings) on their day ([../spec/02-concepts.md#lines-on-their-day](../spec/02-concepts.md#lines-on-their-day)). Uses the [Upcoming row](components/pocket-components.md#upcoming-row) and [Transaction row](components/pocket-components.md#transaction-row).

### Before the due day

Every unsettled dated line of the month is a [Ticket](components/pocket-objects.md#ticket) in Home's _À venir_: its day, pencil amount, and _automatique_ with `bolt` or _à valider_ with `schedule`. Dense lists (check-in, close) use the [Upcoming row](components/pocket-components.md#upcoming-row). It counts at its planned amount in _Reste à dépenser_ until settled.

### Automatic: logs itself

1. On the due day, the device records the transaction at the planned amount, on the line's default account (or, for a provision bill, as paid from its pot; see [Pots and pending transfers](#pots-and-pending-transfers)). It's settled; the Upcoming row leaves _À venir_ and the transaction is in Activity.
2. Activité labels automatic entries in words only. Elsewhere, **the first time the transaction is seen** on any screen of that device (the line detail, the weekly check-in), its row shows the `pocket.highlight` background for 2 s then fades (`spring.effects.slow`). "Seen" is tracked per device; the web and the phone each highlight it once.
3. Home doesn't highlight anything for it: the hero's number didn't change (planned and actual are equal), so there's nothing to look at.
4. Every device records the same entry on its own, offline too, under the same id and at the zero clock, so two devices never make two of it, and a delete or an edit made anywhere beats it ([design § 5.3](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#53-commands)). The line was already counted at its planned amount, so nothing moves on screen.

### À valider: waits for one tap

1. On the due day, the ticket leaves _À venir_ and the item becomes a [Slip](components/pocket-objects.md#slip) on the pocket, with _Valider_. Before the due day, _Valider_ is in the ticket's sheet (validating early is allowed: the salary that came on the 3rd).
2. Tap _Valider_. The sheet _Montant de la facture_ opens (income: _Montant reçu_; savings: _Montant versé_) with:
   - _Montant réel_, prefilled with the planned amount, focused, the keyboard up (Android: the decimal keyboard);
   - _Prévu : 68 €_ in pencil under it;
   - one row, _Date et compte_, that says both (_10 déc. · Compte courant_) and opens them; open by itself when _Compte pour_ shows:
   - _Date_: the due date if it's today or past, today if validating early;
   - _Compte_: the line's default account;
   - _Compte pour_, shown only when the counts-for rule applies or the date is in another month (see below);
   - _Valider_ (primary button) and _Annuler_.
3. _Valider_ with the amount unchanged is the common case: one more tap. `CONFIRM` haptic, the sheet closes, the slip goes down into the pocket (elsewhere the row turns from pencil to ink with the [due-confirmed motion](06-motion-haptics.md#other-changes) and collapses). Snackbar: _Électricité validée : 71,20 €_ with _Annuler_.
4. The slip's detail, the ticket's sheet and the row's menu also have _Pas ce mois-ci_: the occurrence is skipped (a month override to zero), with undo.

Past due and still not validated: the slip stays, the oldest first, with the date in plain words (_68 € prévus le 5_). No "late" label, no color change, no reminder in v1. It keeps counting at the planned amount. The month close asks about it (see [Month close](#month-close)).

### Income early or late, and the counts-for rule

| Case                                                                                       | What Pocket does                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Salary due on the 5th (start of December) arrives on Friday 4 December                     | Validated or logged on the 4th: the counts-for rule applies (within 7 days before the due date in the next month), so it counts for December. The sheet shows the _Compte pour décembre_ chip already set; the row shows it afterwards.                               |
| Income due on the 28th of November arrives on Monday 7 December, before November is closed | _Valider_ from November's row (still in _À venir_ or in the close flow): the transaction is dated 7 December but **counts for the month it was due in**, November. _Compte pour novembre_ is set and shown. Validating a due item always counts for the item's month. |
| Same, but November is already closed                                                       | It's a late transaction: November gets _Modifié après clôture_ and the difference carries into December (see [Month close](#late-transactions-after-close)).                                                                                                          |
| Income logged from Add without choosing the line                                           | No line, no rule: it counts in the month of its date. The due row stays _À valider_; the weekly check-in shows both, so the person can give the income its line (which settles the due item).                                                                         |

Assigning a line to an existing transaction that matches an unsettled due item of the same line (same month) settles the item. Pocket doesn't create a second transaction.

### Accessibility

_Valider_ has a full label in context (_Valider Électricité, 68 euros prévus_). The 2 s highlight is not announced; auto-logged rows include _enregistrée automatiquement_ in their description the first time they're seen.

---

## Pots and pending transfers

Uses [Pot tile](components/pocket-components.md#pot-tile), [Pending transfer row](components/pocket-components.md#pending-transfer-row), [Account row](components/pocket-components.md#account-row) and [Avatars](components/pocket-components.md#avatars).

### Money into a pot: the savings line

A savings line (_Voyage, 200 € par mois_) settles with a transfer into its pot.

- Automatic on (a standing order at the bank): on the due day Pocket records the transfer current account → pot. Highlighted the first time seen, like any automatic entry.
- Automatic off (the default for savings): an _À valider_ row. _Valider_ records the transfer with an editable amount. _Pas ce mois-ci_ skips it (the month saves less, _Reste à dépenser_ rises).
- A transfer logged from Add (_Virement_, _Vers_ = the pot) during the month settles the line too; the due row disappears.

### Spending from a pot

From Add with _Payé avec la poche…_ (see [Adding an expense](#paid-from-a-pot)), or on a transaction's edit screen.

1. The expense is recorded on the paying account (the current account's balance goes down), marked as paid from the pot. The covered part doesn't count in _Reste à dépenser_.
2. A **pending transfer** pot → paying account is created for the covered amount. It's planned money (not moved at the bank yet), so it's pencil and dashed.
3. The pot tile shows its balance in ink, unchanged (the money is still in the savings account), and under it in pencil _180 € à reprendre de la poche Voyage_. What the pot can still cover is balance minus _à reprendre_.
4. When the person has moved the money at the bank, they tap _C’est fait_ on its slip. The transfer becomes real: the pot's balance goes down, the paying account's goes up, the slip goes into the pocket. The snackbar says where the money is (_180 € sur ton compte courant_), with _Annuler_. If they won't move it, _Ignorer_ drops it ([Ignoring a pending transfer](#ignoring-a-pending-transfer)).

**Shortfall.** If the pot holds less than the expense, the pot covers what it has available and the rest counts as normal spending in the month. A 150 € expense paid with the provision: _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants comptent dans ce mois._ The pending transfer is for 116,68 €.

**A pot never goes below zero.** The available amount can't be exceeded by a new pot payment, a transfer out, or a leftover cover. When a transfer out of a pot is typed above its available amount: _La poche Provision assurance auto contient 116,68 €._ as an inline error. Editing an earlier pot payment upward re-checks the same limit.

### Where pending transfers live

- **Comptes**: one [slip](components/pocket-objects.md#slip) per transfer in the pocket's mouth, as on Home: _Reprendre 180 €_, _de la poche Voyage_, with _C’est fait_. Its detail says where the money goes, why it exists and since when, with _Ignorer_ ([screens/accounts.md](screens/accounts.md#what-waits)).
- **Home**: one slip per transfer, _Reprendre 180 €_ with _C’est fait_; _Ignorer_ is in its detail ([screens/home.md](screens/home.md#what-waits)).
- **The pot's page**: _dont 180 € à reprendre_.
- **Navigation**: a numeric badge on _Comptes_ while any are pending, on the dock's _Comptes_ tab, the rail and the web sidebar ([components/system-components.md#badges](components/system-components.md#badges)). No notification.

A pending transfer can be edited (amount, if the person moved a different sum), confirmed (_C’est fait_) or ignored.

### Ignoring a pending transfer

_Ignorer_, in the slip's detail, says the transfer won't be made. It is the pending transfer's delete (`transfer.delete`, the same as _Supprimer_ in the transfer's detail), with its undo (`transfer.restore`). Offline it works as any write: saved in the device's own store and sent later. It uses the delete's own haptic; `CONFIRM` stays for _C’est fait_.

Nothing moves: the money simply stays where it is. What that means depends on the kind, and the snackbar says it, with _Annuler_:

| Kind            | What ignoring means                                                                                                                                             | Snackbar                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `potRepay`      | The money stays in the pot, so the expense is no longer paid from it and counts whole in its month (_Reste à dépenser_ goes down; the pot's _à reprendre_ goes) | _Virement ignoré. [dépense] compte dans [mois]._         |
| `leftoverToPot` | The month's leftover stays on the account it was on. The closed month isn't reopened and its figures don't change                                               | _Virement ignoré. Les [montant] restent sur [compte]._   |
| `coverFromPot`  | The pot keeps its money; the deficit stays on the account. The closed month isn't reopened and its figures don't change                                         | _Virement ignoré. La poche [poche] garde ses [montant]._ |

For a close's transfer, the closed month's summary keeps the choice and adds, in `bodySmall` `onSurfaceVariant`: _Mis dans la poche Voyage, virement ignoré : l’argent est resté sur le compte courant._ or _Couvert par la poche Voyage, virement ignoré : la poche a gardé son argent._ ([Closed month summary](screens/month-close.md#closed-month-summary)).

Open a pending slip on Home or Comptes and choose _Ignorer_. TalkBack also offers _Ignorer_ directly on the slip. Only a successful local write removes it. _Annuler_ brings it back.

### Provision: a yearly bill paid from its pot

A provision (_Provision assurance auto : 29,17 € par mois_) is a pot fed by a savings line, tied to a bill line (_Assurance auto, 350 € en juillet_).

1. Every month, the savings line puts 29,17 € in (automatic or _À valider_, like any savings line); twelve payments from août 2026 make 350,04 € by the bill on 30 juillet.
2. In July, the bill comes due. Its Upcoming row shows `savings` (or the pocket glyph) and _Payé avec la poche Provision assurance auto_ under the name.
3. Automatic: logged on the day as paid from the pot, with a pending transfer pot → current account. _À valider_: the _Valider_ sheet has _Payé avec la poche Provision assurance auto_ already set and shows the shortfall text if the pot is short.
4. The bill settles its line; _Reste à dépenser_ isn't hit, except any shortfall.

In Les mois à venir, the bill lowers the pot's projection in July, not July's margin ([../spec/02-concepts.md#coming-months](../spec/02-concepts.md#coming-months)).

### Accessibility

A Pending transfer row reads _Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre._, with the custom actions _C’est fait_ and _Ignorer_ (Android) or two buttons (web). The pot tile reads balance first, then _180 euros à reprendre_, then target progress.

---

## Month close

The monthly habit that makes the plan real. Target: about 10 seconds when nothing needs attention. Uses [Close line row](components/pocket-components.md#close-line-row), [Leftover choice](components/pocket-components.md#leftover-choice), [Upcoming row](components/pocket-components.md#upcoming-row), [Pot tile](components/pocket-components.md#pot-tile).

### Entry

- The month-close notification on the first day of the next budget month (see [Notifications](#notifications)): _Novembre est terminé_ / _Clôture-le en 10 secondes._
- On Home until it's done: the slip _Novembre est terminé_ / _Clôture-le en 10 secondes._ with _Clôturer_ (accessible name _Clôturer novembre_). Calm: no badge, no color, and Home works normally around it.
- In Plan or Activity on that month: the same words and button as the first row of the content, under the month strip.

A month can be closed once its last day has passed. Months close in order: if two months are waiting (a missed close), the older one is offered first, and the newer one's slip says _Clôture d’abord octobre._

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

**Step 1. Toujours à valider**. Only shown if the month has unsettled due items. Each is an Upcoming row with _Valider_ and _Pas ce mois-ci_. Body text, one sentence that says what the close does to them: _Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €._ _Continuer_ is allowed with items left, but closing can't snapshot them at their planned amount: that would put a planned figure into the record as if it were real. So the close skips them for that month (_Pas ce mois-ci_), and step 2 lists them as such. Validating one later is a late transaction and goes through _Modifié après clôture_.

**Step 2. Lignes.** Every line with a plan or activity this month, grouped by kind (_Revenus_, _Dépenses à date fixe_, _Dépenses au fil du mois_, _Épargne_), then _Hors plan_. Each is a [Close line row](components/pocket-components.md#close-line-row): name, real amount (ink) then planned (pencil), and for spending lines the difference in words (_8,70 € de moins que prévu_ on Courses, 141,30 € sur 150 €; a bill over its plan reads the same way, _3,20 € de plus que prévu_ on Électricité). Rollover lines show their carry beneath: _30 € reportés sur décembre_ (`redo`) on Cadeaux, 90,00 € sur 120 €. _Hors plan_ has the kinds' anatomy, its plan reading _rien de prévu_. The step ends with the month's equation: the kind totals, _Hors plan_ and the carries out (and in, from the previous month, when there are any), a rule, then _Reste du mois_, so the parts visibly make the leftover; items skipped at close stay in their kind as _Pas ce mois-ci_ rows counting 0 € ([month-close.md](screens/month-close.md#step-2-lignes); owner's decision on the [visual hierarchy audit](../audits/2026-12-11-visual-hierarchy.md), C3). This step is for reading; there are no actions except opening a line's transactions (read-only peek, then back). On web, the same as a table with _Réel_ and _Prévu_ columns.

**Step 3. Reste du mois.** The leftover in `amount.display` on both platforms, ink, signed only when negative. Under it, how it's made in one line: _156,40 € restaient le 4 décembre, moins 30 € reportés sur Cadeaux._ In the example, novembre closes with 126,40 €. Then the [Leftover choice](components/pocket-components.md#leftover-choice), titled _Que faire des 126,40 € ?_ (positive) or _Comment couvrir ces 150 € ?_ (negative):

| Leftover | Choices                                           | Detail                                                                                                                                                                                                                                                                                                                                |
| -------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Positive | _Mettre dans une poche_ / _Garder pour décembre_  | _Mettre dans une poche_: pot picker; the whole leftover goes to the pot, no split in v1 ([Decisions](#decisions), 8). _Garder pour décembre_: _126,40 € de plus à dépenser en décembre._                                                                                                                                              |
| Negative | _Garder pour décembre_ / _Couvrir avec une poche_ | _Garder pour décembre_ lowers December's _Reste à dépenser_. _Couvrir avec une poche_: pot picker (available amounts shown), amount prefilled with the shortfall, capped at the pot's available amount; the rest is carried: _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants seront gardés pour décembre._ |
| Zero     | none                                              | The step shows _Rien à reporter._ and the final button.                                                                                                                                                                                                                                                                               |

No choice is preselected (the spec default is "Pocket asks each time"). The final button stays enabled; tapping it without a choice shows _Choisis quoi faire du reste_ on the choice group.

**Final button: _Clôturer novembre_.**

1. `CONFIRM` haptic. The snapshot is stored: each line's planned and actual, the leftover and the choice.
2. If a pot was chosen, a pending transfer is created (current account → pot, or pot → current account for a cover).
3. Rollover carries and any kept leftover become carried entries in December.
4. The screen returns to where the close was started; snackbar _Novembre clôturé_ (no undo: reopening is the undo, deliberately heavier). If a pending transfer was created, the snackbar text is _Novembre clôturé. Virement à faire : 126,40 €._, and the transfer is in Comptes.
5. A filled `task_alt` appears after the month's name in the header ([06-motion-haptics.md](06-motion-haptics.md#other-changes)). No confetti.

With Cloud Sync on, the close and the reopen need the device to be caught up, on both apps ([Offline and sync](#offline-and-sync), [design § 7.5](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#75-closing-a-month)): offline, _Clôturer novembre_ is disabled with _Disponible en ligne_ (Android also says _Pas de connexion. Tu pourras clôturer une fois en ligne._ above the figure); online, the close sends and pulls first, then runs on the device and sends its records in one go. With Cloud Sync off the close works offline. The Phase 6 queue's note, _2 opérations pas encore envoyées seront comptées à l’envoi._, went with the queue.

### The closed state

- The closed month's figures are the snapshot. Plan amounts for it can't change.
- Transactions in it can still be added, edited and deleted (see next).
- Home, Plan, Activity and Rapports show a filled `task_alt` after the month name; the month list and the spoken label say _clôturé_.

### Late transactions after close

A forgotten receipt (in the example, a 12 € expense dated 3 décembre, added on mardi 8 décembre after novembre closed on the 5th), an offline expense synced after the close, an edit, a validation from step 1's skipped items:

1. Accepted. The closed month's actual figures update; its header shows _Modifié après clôture : −12 €_ (`edit_calendar`, `labelSmall`).
2. The difference is carried into the current open month automatically (_Reporté de novembre_), visible in that month's Activity and counted in _Reste à dépenser_. The carry is derived, never stored: every device works it out from the records, less what a later close already took in ([02-concepts](../spec/02-concepts.md#month-close)), so two devices that wrote into the month offline agree once synced.
3. The leftover choice isn't redone, and no notification or prompt is raised. The weekly check-in mentions it once: _Novembre modifié après clôture : −12 € reportés sur décembre._

### Reopening

- _Rouvrir_ is in the overflow menu of the **most recently closed month** only. Reopening an older month would ripple through every later close; for those, late edits carry instead.
- The 09 dialog: _Rouvrir novembre ?_ / _Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé._
- Reopening removes the month's carried entries from the next month and deletes a leftover pending transfer that hasn't been done. A transfer already marked _C’est fait_ stays (it happened at the bank) and is shown in step 3 at the next close as _Déjà mis dans la poche Voyage : 126,40 €_, deducted from what's left to decide. See [Decisions](#decisions).
- After reopening, the month is open like any past month and the Home row offers to close it again.

### Accessibility

Each step has a heading and the step indicator is part of it (_Étape 2 sur 3 : Lignes_). The leftover figure is read with its sign in words (_moins 150 euros_). The final snackbar is announced.

---

## Weekly check-in

_Point de la semaine_: a short weekly review that replaces envelope rituals ([../spec/02-concepts.md#weekly-check-in](../spec/02-concepts.md#weekly-check-in)). Target: under a minute.

### Entry

- The weekly notification (default Sunday 19:00, set in _Réglages_): _Le point de la semaine_ / _Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._
- Home's slip _Point de la semaine_ / _3 dépenses à ranger_ (or _189 € dépensés_) with _Commencer_, from the reminder time until the end of Monday if not done.
- The weekly entry point is Home’s slip. Activité has no check-in action.
- Nothing nags if it's skipped. No streaks, no "you missed last week".

### The page

One scrolling page, not a wizard: every section is optional and can be done in any order. Android: full screen pushed over Home. Web: reading page (720px). Sections with nothing to show are omitted. Figures below are the example's, dimanche 13 décembre at 19:05, week of 7 → 13 décembre.

1. **Cette semaine**. Total spent this week (Monday to today) in `amount.title`, ink: 189,00 €. Then each weekly line with its week bar ([Line progress](components/pocket-components.md#line-progress)): _Courses_ 34,50 € sur 35 €. Then the month in one line: _Reste à dépenser en décembre_ 500,45 €, _21,75 € par jour jusqu’au 4 janvier_. The week can straddle two budget months; this section shows the whole week, as Home does.
2. **Hors plan à ranger**. Unplanned expenses from this week (_Pharmacie_ 7,40 €, _Boulangerie_ 4,20 €). Each row has suggestion chips, the two most used spending lines by name then _Autre…_ (the [Line picker](components/pocket-components.md#line-picker)), as [weekly-check-in.md](screens/weekly-check-in.md) shows; tapping one assigns the line at once (works offline on Android, queued): the row shows _Rangée dans Courses_ with _Annuler_ inline, then collapses. Leaving them unplanned is fine; there's no "skip" button to press.
3. **La semaine prochaine**. Bills and income due from next Monday to Sunday, as Upcoming rows (pencil, dashed), with _Valider_ on items that are already due (_Netflix_ 13,49 € and _Prêt étudiant_ 95 €, le 15).
4. **Solde du compte courant**. Optional balance check: Pocket's balance in ink (_Solde dans Pocket_ 1 395,16 €), and _Corriger le solde_ which expands an amount field _Solde affiché par ta banque_ in place. Saving records the adjustment with the 09 snackbar. Needs a connection on Android (_Disponible en ligne_ offline).
5. A one-line note if a closed month was modified after close this week (see [Month close](#late-transactions-after-close)).

Bottom of the page: _Terminer_ marks the week's check-in as done (Home's slip goes away) and returns to where it was opened. Opening it again is harmless.

### Accessibility

Sections are headings; the page can be skimmed by heading. Assigning a line from a row announces the snackbar and moves focus to the next unplanned row.

---

## First-run setup

_Premiers pas_: from nothing to a working month in about ten minutes ([../spec/04-v1-scope.md#screens](../spec/04-v1-scope.md#screens)). Available on both apps; the web is the comfortable place (M1 ships it there first). Uses [Setup progress](components/pocket-components.md#setup-progress), [Account row](components/pocket-components.md#account-row), [Pot tile](components/pocket-components.md#pot-tile), [Group header](components/pocket-components.md#group-header), [Line row](components/pocket-components.md#line-row), [Schedule summary](components/pocket-components.md#schedule-summary).

### Shape

```
 1 Début du mois ─ 2 Comptes ─ 3 Poches ─ 4 Groupes ─ 5 Lignes ─ 6 À venir
   (~30 s)          (~2 min)    (~1 min)   (~30 s)     (~5 min)    (~1 min)
                                 Passer
```

[setup.md](screens/setup.md) is the source for each step: its layout, fields, strings and states. This pattern keeps the flow.

- Android: one step per screen, Setup progress under the top app bar with the current step on the highlighter, the step title in `headlineMedium`, the buttons at the bottom. Web: reading page (720px), progress at the top, the same steps.
- Every step **saves on _Continuer_**. Setup is **resumable**: leave at any time, come back to the step where you were, on either app. Home before setup ([Empty state](components/pocket-components.md#empty-state), _Prépare ton premier mois_) shows _Commencer_ the first time and _Reprendre les premiers pas_ once a step is saved.
- _Passer_ (text button beside _Continuer_) only on steps that can be empty.
- Back goes to the previous step with its saved values; nothing is lost.
- Every step saves to the device's store, offline too, and resumes on the other app once synced. A save the store refuses shows the message at the top of the step with _Réessayer_ ([Saving states](#saving-states)); the fields are read-only while saving.

### Steps

1. **Début du mois**: the start day ([setup.md § Step 1](screens/setup.md#step-1-start-day)).
2. **Comptes**: accounts and loans with today's balances ([§ Step 2](screens/setup.md#step-2-accounts)).
3. **Poches**: pots in savings accounts ([§ Step 3](screens/setup.md#step-3-pots)).
4. **Groupes**: the starter groups ([§ Step 4](screens/setup.md#step-4-groups)).
5. **Lignes**: the plan, with a running _Marge prévue_ ([§ Step 5](screens/setup.md#step-5-lines)).
6. **À venir**: what is still to come this month, from today's balances ([§ Step 6](screens/setup.md#step-6-what-is-still-to-come)).

**Finish: _Commencer_.** Home opens with its [screen arrival](06-motion-haptics.md#screen-arrival), which draws the figure's stroke in for the first time (no roll), and its three [first-use tips](screens/home.md#first-use). On Android, the notification explanation follows (see [Notifications](#permission)).

### Rules

- No step asks for history. Nothing before today is typed: the balances already hold it.
- If the start day is changed after setup, the 09-style dialog from [Confirmations](#confirmations-and-destructive-actions) applies.
- The time estimate isn't shown to the person; the steps are short enough not to need it.

### Accessibility

Each step title is a heading and carries the progress (_Étape 5 sur 6, Ton plan._, [setup.md § Accessibility](screens/setup.md#accessibility)). Rows added dynamically move focus to their first field.

---

## List-detail on web

Activity, Plan and Comptes from large width (1200px) up ([04-layout.md](04-layout.md#list-detail-on-web)).

### Rules

- **Selection** opens the item in the detail pane and marks the row with `secondaryContainer`. The URL holds the selected id in its fragment, which the browser never sends (`/activity#tx=<id>`, `/plan#line=<id>`; a new line is `/plan#line=new&group=<id>`) so reload and browser back work. Paths are English, like every web route.
- **No selection**: the detail pane shows the page's context instead of an empty frame: Activity shows everyday and fixed spending by line; Plan shows the month's _Marge prévue_ and group totals. Comptes opens on the account that leads its pocket, so its detail is always there and nothing moves when you choose another ([accounts.md](screens/accounts.md#wide-layout-web)). Never a "select an item" placeholder alone.
- **Creating** (_Ajouter une ligne_, _Ajouter un compte_) opens an empty editor in the detail pane; saving selects the new row. Add (transactions) stays a dialog, as everywhere.
- **Editing** happens in the pane. Selecting another row with unsaved changes triggers [Leaving unsaved changes](#leaving-unsaved-changes).
- **Deleting** the selected item selects the next row (or the previous at the end) and shows the undo snackbar. _Annuler_ restores and reselects it.
- **Scroll** positions are independent: the list keeps its scroll when the detail changes.
- **Below large** (expanded, medium, compact): the detail replaces the list as its own page at the same URL, with `close` for an editor (Plan's line editor) and `arrow_back` for a read-only detail (a transaction); either returns to the list at the same scroll with the row briefly marked (`secondaryContainer`, fades with `spring.effects.slow`; [row you come back to](06-motion-haptics.md#other-changes)).

### Keyboard

- The list is a listbox: arrow keys move the active row, Enter opens it in the detail, and focus moves to the detail's first field only on Enter (not on arrow movement, which previews without stealing focus).
- Escape in the detail pane closes it, after the unsaved-changes check, and returns focus to its row in the list: the same in Plan and Activité (owner, 24 December).
- These are standard widget keys, not app shortcuts (keyboard shortcuts are out of scope per the spec).

### Accessibility

The two panes are `region` landmarks labelled _Liste_ and _Détail_. Opening a detail announces its heading. The selected row has `aria-selected="true"`.

---

## Notifications

Android only, all local (scheduled on the phone, no push server). Strings from [09-content.md](09-content.md#notifications-android-local).

### What's sent

| Notification     | When                                            | Condition                                                                | Channel           |
| ---------------- | ----------------------------------------------- | ------------------------------------------------------------------------ | ----------------- |
| _Rappel du soir_ | Every day at the set time (default 20:30)       | Only if nothing was logged that day on this phone or synced from the web | _Rappels_         |
| Weekly check-in  | Set day and time (default Sunday 19:00)         | Always, if on                                                            | _Rappels_         |
| Month close      | The first day of the new budget month, at 09:00 | The previous month isn't closed                                          | _Clôture du mois_ |

No notification for due items, overspending, sync state or pending transfers in v1.

### Scheduling

- Scheduled with `expo-notifications` as local notifications, inexact (no exact-alarm permission): they can arrive a few minutes late, which is fine for reminders.
- Today's _Rappel du soir_ is cancelled as soon as something is logged, and rescheduled for tomorrow.
- The weekly notification's text carries no figures (_Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._): Android shows a notification in full on a lock screen left at its default, and neither the app's channel nor expo-notifications can hide it there. Local notifications freeze their content when scheduled, so it's rescheduled after each sync and each local save; if there's nothing unplanned, the second sentence is dropped.
- The month-close notification is scheduled when the month starts and cancelled if the month is closed first (from the web, say).
- Changing a reminder's time or day in _Réglages_ reschedules at once.

### Channels

Two channels, created on first launch so they show in Android's settings: _Rappels_ and _Clôture du mois_, default importance (sound per system, no heads-up pop-over). Small icon: the monochrome pocket glyph. Accent color: `primary`.

### Permission

Android 13+ needs `POST_NOTIFICATIONS`. Pocket **doesn't ask at first launch**: a system dialog before the app has shown anything is the most likely to be refused.

1. When setup finishes on Android (or the first time the Android app opens on an account whose setup was done on the web), and the permission is undecided, a screen-level explanation shows over Home. M3 dialog: title _Des rappels ?_, body _Un rappel le soir si tu n’as rien noté, le point du dimanche et la clôture du mois. Tu peux les régler dans Réglages._, buttons _Activer les rappels_ and _Pas maintenant_.
2. _Activer les rappels_ triggers the system permission dialog. _Pas maintenant_ closes; Pocket doesn't ask again on its own.
3. In _Réglages_, the reminder switches reflect reality. If the permission is denied, they're off and a line above them says _Les notifications sont désactivées pour Pocket._ with _Ouvrir les réglages_ (the app's system notification settings). Turning a reminder on while undecided asks the system once more; while denied, it opens the system settings.
4. Below Android 13, notifications are on by default and the explanation dialog isn't shown.

### Tapping a notification

Opens the app at the target (deep links `pocket://ajouter`, `pocket://point`, `pocket://cloture`): Add over Home, the weekly check-in, or the month close for the right month. Android's own notification settings for Pocket link back to _Réglages_, where _Rappels_ is (`pocket://rappels`). If setup isn't finished, setup opens instead.

### Accessibility

Notifications use plain text with amounts formatted as in the app; screen readers read them from the system. No actions inside notifications in v1 (an action button would let a reminder log nothing useful).

---

## Quick-add shortcut

The launcher long-press shortcut from [09-content.md](09-content.md#quick-add-shortcut-launcher-long-press): short label _Dépense_, long label _Ajouter une dépense_, icon `add` on _Encre_.

- Two more (owner, 23 December 2026): _Revenu_ and _Virement_, the + button's other choices, each opening Add on its type. _Dépense_ stays first.
- A **static** app shortcut (declared in the Android manifest through the app config), so it exists from install, before the app has ever run. It can be pinned to the home screen by the launcher.
- It opens `pocket://ajouter`: Add on top of Home, the keypad ready.
- Cold start target: keypad accepting input within 1.5 s. Add must not wait for a sync: it renders from the device's store (likely lines, accounts) and sync runs after.
- Saving lands on Home with the settle; back without saving lands on Home.
- Setup not finished: setup (an expense can't be logged without an account).
- Not over an Add being typed: it stays as it is, whatever link comes.
- No dynamic shortcuts per line (_Courses_), which would be faster still but adds a second way to pick a line.
- The web has no equivalent; _Ajouter_ is always in the sidebar, rail or Add button.

**A text shared to Pocket** (Android's _Partager_ on a bank's message or a receipt) opens Add the same way, with the text as the description and its amount on the keypad when it names exactly one in euros. With two (the purchase and the balance left) or none, the keypad stays empty; so it does when a number just before the amount could be its thousands (_Facture 45 120,00 €_). Nothing is saved until the person saves it.

---

## App update (Android)

Pocket is installed from its own APK (`/pocket.apk`), so it updates itself: no store. Decided 11 December 2026 (Phase 6). The server publishes a record of the APK beside it (version code, version name, commit, SHA-256, size, date), read from `GET /api/app/release`.

### When it checks

- At launch, at most every 6 hours, online only. Never on the quick-add shortcut's cold start: Add opens first and nothing interrupts it.
- On demand from the version row in _Réglages_ (_Rechercher une mise à jour_).
- A build is newer when its version code (the commit count) is higher than the installed one.

### Flow

1. A newer build at launch: the dialog _Nouvelle version de Pocket_ / _Elle s’installe par-dessus l’actuelle. Tes données sont conservées._ with _Installer_ and _Plus tard_. _Plus tard_ is remembered for that build: the dialog comes back for the next one, and the version row keeps _Nouvelle version disponible_ with _Installer_.
2. _Installer_ downloads the APK into the app's cache, with _Téléchargement… [n] %_ under the version row (the dialog closes; the rest of the app stays usable).
3. Pocket checks the file's SHA-256 against the record, then reads the file itself (Android's `PackageManager`): it must be Pocket's own package name, at the record's version code, signed with the same key as the running app (the server gives both the file and the record, and Android refuses another key only for the same package name). A mismatch deletes the file and shows _Le fichier reçu ne correspond pas à la version publiée. Rien n’a été installé._ with _Réessayer_.
4. Android may need Pocket to be allowed to install apps: _Autorise Pocket à installer des applis pour finir la mise à jour._ with _Ouvrir les réglages_; back from the system page, the install goes on. Pocket reads the allowance again each time it comes back to the front, so a detour that ends any way (allowed, refused, back pressed) leaves _Installer_ working.
5. Pocket hands the file to Android's installer, which asks the owner to confirm. The new version replaces the old one and keeps the app's data (the encrypted store, its outbox and its key). Cancelled, the file stays ready and _Installer_ opens the installer again. If the installer can't open: _L’installation n’a pas pu s’ouvrir. Rien n’a été installé._ with _Réessayer_.

Other outcomes: a failed download shows _Le téléchargement n’a pas abouti._ with _Réessayer_; a manual check with nothing new shows the snackbar _Pocket est à jour._; offline, the version row's action is disabled with _Disponible en ligne_. Unsent changes are not lost by an update (they stay in the store's outbox), but Pocket tries to send them before the download starts.

### Rules

- The states (idle, checking, available, downloading, verifying, permission needed, ready, failed) are one pure reducer, tested without a device.
- Every release is signed with the same private key (kept outside the repo, with a backup); an APK signed with another key can't install over the current one, so the key is never changed.
- No update on the web: it is always the deployed version.

---

## Authentication

Google sign-in on both apps ([screens/sign-in.md](screens/sign-in.md)), replacing the password login removed on 8 December 2026 ([screens/login.md](screens/login.md)). Both apps send Google's ID token to the server, which opens a session; there is no password and no code exchange. Sign-up is limited to the owner's address until ANSSI answers ([design § 9.4](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#94-compliance)): anyone else reads _Pocket n’accepte pas encore de nouveaux comptes._

- **The session is not the key.** A session is needed to sync and for the account's actions (_Appareils_, the 12 words, the sync mode, signing out everywhere, deleting the account), never to use the budget: when it expires, the app keeps working on its local data and Home asks _Reconnecte-toi pour synchroniser_. The budget opens with its key, which the device keeps (Android: the Keystore; the web: remembered in this browser or held in memory, [pairing.md](screens/pairing.md#web-unlocking-a-browser)); the 12 words and pairing bring it to a new device ([recovery-phrase.md](screens/recovery-phrase.md), [pairing.md](screens/pairing.md)).
- **One Google account per installed app.** Another account can sign in only once this one's data is removed, by signing out.
- **Signing out removes this device's copy** of the budget. Unsent changes are sent first; any left are counted in the dialog, which then asks for _SUPPRIMER_ typed and offers _Exporter mes données_. On the data home with Cloud Sync off, the phone is the only copy: the dialog offers the backup file first and asks for _SUPPRIMER_ too ([settings.md § Compte Google](screens/settings.md#compte-google)).
- **Deleting the account** takes 30 days and is cancelled by signing back in; the server's rows go, the ciphertext included. The device then asks whether its own copy goes too, keeping it by default. The public page `/compte/supprimer` says how, for someone without the app at hand.
- **Before sign-in**, Android opens only the sign-in screen and the few routes `ui/account/routes.ts` places before the gate (every route is listed on one side, and a test fails on one that isn't); each new screen's lane chooses, and a screen that must work without an account, such as a restore on a new phone, goes before it. The web's public pages are `/connexion`, `/confidentialite` and `/compte/supprimer`.

---

## Export

_Exporter en CSV_ and _Exporter en JSON_ in _Réglages_ (section _Mes données_), on both apps. Principle 9: full export at any time. The device builds the file from its own store, offline too: the server can't read the budget, so it can't make the export (the privacy page says so). The export is plain and readable by anyone who gets the file, and _Mes données_ says so under the buttons; the encrypted copy is the backup file ([backup.md](screens/backup.md)).

### What's in it

| Format | For                                  | Content                                                                                                                                                                                                                                                                                                                                                         |
| ------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON   | Keeping, re-importing later, scripts | Everything: settings, month-start rules, accounts, pots, groups, lines with schedules and overrides, transactions (deleted ones too, with their deletion date), tags, pending transfers, carried amounts, month closes and their snapshots, done check-ins, the log of writes into closed months. Amounts as integer cents, dates ISO 8601, ids kept. One file. |
| CSV    | Opening in a spreadsheet             | A `.zip` with one CSV per table (`operations.csv`, `lignes.csv`, `comptes.csv`, `poches.csv`, `mois.csv` and the rest: 09-content § Export files lists them with their headers). French-spreadsheet friendly: UTF-8 with BOM, `;` separator, decimal comma, a plain `-` for negatives, no thousands separator, dates `dd/mm/yyyy`, French column headers.       |

File names: `pocket-export-2026-12-07.json`, `pocket-export-2026-12-07.zip`.

### Flow

1. Tap an export button. It shows the saving state; over 2 s, the text _Préparation de l’export…_ under it.
2. **Web**: the browser downloads the file. Snackbar _Export prêt_ (no action needed; the browser shows the download).
3. **Android**: the file is built on the phone and saved through the system's file picker (Storage Access Framework, default to Downloads). Then snackbar _Export prêt_ with _Ouvrir_, which opens the file with the system's chooser.
4. Failure: _L’export n’a pas abouti._ with _Réessayer_.

Offline the export works as online: every write is in the device's store before it is sent, so nothing unsent is missing from the file. (Until local-first, Android's export came from the server, needed a connection and could leave out queued operations: _2 opérations pas encore envoyées ne sont pas dans l’export._)

The sign-out dialog and the sync-off screens offer the plain export too (_Exporter mes données_), so changes that never reached another device can be kept; it comes from the same builders ([sync.md](screens/sync.md), local-only's LO2).

---

## Strings

All copy these patterns use is in [09-content.md](09-content.md#copy-library). Bracketed parts in patterns are filled in at runtime.

## Decisions

The owner settled these in December 2026; the sections above already follow them.

1. **Moving money and weekly lines.** A move into or out of a weekly line writes an extra amount for that month only, on top of the line's month base (weekly × the number of times its day falls in the month; with no day, weekly × days ÷ 7): Courses on Wednesdays in décembre, 20 € moved in, plans 160 €, not 175 €; the weekly amount doesn't change ([../spec/02-concepts.md](../spec/02-concepts.md#weekly-lines)). Weekly lines can be sources and targets.
2. **A line chip selects; the save key saves.** One extra tap, and a mis-tap is harmless.
3. **Figures on the phone.** The formulas (_Reste à dépenser_, line progress, balances, close leftover) live in `packages/shared`. Since local-first, every device computes every figure from its own store, both apps alike, and the server computes none.
4. **Reopening a month whose leftover transfer is done** is allowed. The done transfer is kept; at the next close it counts as already sent, and only the difference gets a new choice.
5. **Due items still _à valider_ at close** are listed first and can be skipped. Anything left counts as _Pas ce mois-ci_; if it was paid after all, logging it goes through _modifié après clôture_.
6. **No future-dated transactions.** Something coming is a one-off planned line, validated on the day.
7. **_Rappel du soir_:** 20:30 by default, only if nothing was logged that day.
8. **One leftover choice per close** in v1: all to one pot, or all kept for next month. No split.
9. **Changing the start day** takes effect from the next budget month; the current month keeps its dates and the next one is the transition month.
10. ~~**Plan is read-only offline on Android.**~~ Superseded by local-first: every write works offline on both apps; only the close and the reopen with Cloud Sync on need a connection ([Offline and sync](#offline-and-sync)).
11. **One month list.** Every month choice (the month heading, _À partir de_, _Jusqu’à_, _Compte pour_, overrides, pot targets) opens the same list: a bottom sheet on Android and web compact, a popover listbox on web medium+. No 3 × 4 grid and no menu: each budget month needs its dates and status, and a list crosses years without a second control.
12. **Account picker.** From Add's account chip and transaction edit, a bottom sheet (popover listbox on web medium+) of account rows; in forms (_Compte par défaut_, _De_ / _Vers_), the Pocket select trigger opening a menu with the same avatar, name and balance.
13. **Activity search and filters.** The locked 17 December design replaces chips with combined search and a single pocket selection.
14. ~~**Web sync status is offline only.**~~ Superseded by local-first: the web has an outbox too, so its sidebar item and rail icon take the same states as the range line ([Sync status](#sync-status)): `cloud_off` offline (the queue in the spoken name), `sync` turning while a sync has run over 300 ms, `sync_problem` in `error` when it failed. Built in wave LD's fixes; the label stays _Synchronisation_, with no count.
15. **_Enregistrer_ stays enabled on an unchanged edit form.** Tapping it closes the form. Since local-first, offline disables no write to the budget on either app, the web's Add button included. With Cloud Sync on, _Clôturer [mois]_ and the reopen are the exceptions: offline they are disabled with _Disponible en ligne_, because the close needs the device caught up ([Month close](#month-close)). The account, key, device and sync-mode actions need the server, so offline they say _Disponible en ligne_ too.
16. ~~**_Ce mois-ci_ sits in the month switcher's row**, except on Android Home, where it is the `today` icon button.~~ Superseded by D38: the way back is the back-to-now accessory _Revenir à [mois]_ above the dock (Android, web compact) and a text button _Revenir à [mois]_ ending the month row on web medium+. That keeps every header at two actions; the month list's _Revenir à ce mois-ci_ is the other way back.
17. **_Clôturer [mois]_ stays enabled without a leftover choice.** Like every save button, tapping it shows the error _Choisis quoi faire du reste_ on the choice group instead of being disabled with a hint.
18. **Sync status taps and announcements.** A tap on the range-line segment opens _Pas encore envoyées_ only when changes wait in the outbox or failed; otherwise it does nothing (it is text). So do the web's sidebar item and rail icon. Announcements are polite, on going offline, back online with the queue sent, and failure; never while sending.
19. **Closed and future months in the switcher.** Closed is a filled `task_alt` after the name and future is the name in pencil (D38; no status dot), with no _Clôturé_ line in the header; a future month's note _Mois à venir : seulement le plan._ is the content's first line, like _Modifié après clôture_.
20. **Month ranges.** Home, Activity and Plan go from the first budget month to 12 months ahead; Rapports stops at the current month.
21. **Archived items have their own lists.** Open _Lignes archivées_ from the Plan menu. _Comptes archivés_ is the last row of Comptes and appears only when there are archived accounts or pots. Both offer _Désarchiver_.
22. **Computed results are pinned above the primary button** ([Computed results](#computed-results)): instalment and set-aside show what they'll create in a live result strip, not after the last field (visual hierarchy audit, P12, X9; 11 December 2026).
23. **The month close shows its equation.** Step 2 and the closed summary end with how the kind totals, _Hors plan_ and the carries make _Reste du mois_, and _Hors plan_ reads like a kind (_rien de prévu_) (visual hierarchy audit, C3; 11 December 2026).
