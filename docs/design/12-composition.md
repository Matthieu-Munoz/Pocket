# 12. Composing a screen

How to put a Pocket screen together. The other files say what a color, a size or a component is; this one says **which part to pick, in what order, and what to leave out**. It comes from the Home redesign (16 December 2026, decisions D42 to D49 in [01-direction.md](01-direction.md#design-decisions-log)) and is the starting point for the screens that follow.

The parts are specified in [components/pocket-objects.md](components/pocket-objects.md). Home applies all of them: [screens/home.md](screens/home.md).

## Rules

### 1. One screen, one question, one figure

Write the question the screen answers before drawing anything. Home: _combien puis-je encore dépenser ?_ The answer is one figure, the biggest thing on the screen, and it is the only one that size. A screen with no figure to give (Activité) answers with its list, and has no big number at all.

Every other amount near it must come **from** it. If two figures on a screen can't both come true, one of them is wrong or belongs elsewhere.

### 2. Remove before you add

A figure the app can compute is not a figure the screen must show. Ask what someone does differently after reading it. If nothing, it goes in the sheet that explains the main figure, or out. A sentence that relates two figures means there is one figure too many.

### 3. Say the state, not the operation

The closed view says what is left, what is waiting and what is coming. How it was computed is one press away, under the thing it explains. Nothing on the screen teaches how the app works.

### 4. What to do comes first, and leaves when done

Something waiting for you sits at the top, as a [slip](components/pocket-objects.md#slip), one per thing, with its button. Doing it removes it. A screen where nothing waits shows nothing about it: no _Tout est à jour_.

### 5. What looks pressable is, and nothing else is

A touch zone is exactly what you see: a stroke, a row, a bar, a ticket, a dot. Its pressed fill shows its edge. No invisible zone, no zone bigger than its drawing (except the few dp that bring a small one up to size, inside its own gap). Two zones never open the same sheet, and a sheet is named after what you pressed.

### 6. Draw the amount when a comparison is the point

Where lines, days or pots are compared, the shape carries the answer and the amount waits for a press: a bar's level, a pocket's fill, a path's slope. Where one amount is the answer, write it. Never both at the same strength.

The shape is never alone: the accessible name says the amount, and any state that matters has a word (_dépassé_).

### 7. Pencil, ink, colour, yellow

- **Pencil** (grey, slanted) for what is planned; **ink** for what is real. A card about the end of the month shows its figure in pencil.
- **Group colour** says which, never how well. It empties; it doesn't change.
- **Yellow** once in the content: the main figure. The dock's current tab has its own.
- **Hatching** for over or short. No red, no orange, no warning icon.

### 8. Once, or on request

An explanation shows once, as a tip slip on first use, or when someone presses the thing it explains. Permanent help text is a sign the part isn't clear: change the part.

### 9. A second way to act hides behind the first

One visible action per place. Something more specific for people who look for it can sit behind a hold or a hover ([second action](components/pocket-objects.md#second-action)), but only if it is also reachable without the gesture.

### 10. Each subject has its own shape

Payments are tickets, pots are small pockets, an account is a path or a level, a budget line is a bar. A shape keeps its subject on every screen: if pots are filled pockets on Home, they are on Comptes too. A new subject earns a new shape; a new screen doesn't.

## Which part for which question

| The screen must say…                                | Use                                                                                                                       | Not                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| The one figure                                      | [Figure button](components/pocket-objects.md#figure-button) in a [pocket](components/pocket-objects.md#pocket-with-pages) | A card of several totals              |
| A second view of the same money                     | A [page](components/pocket-objects.md#pocket-with-pages) of the pocket                                                    | A second big card                     |
| That figure, per day or week                        | [Pace row](components/pocket-objects.md#pace-row)                                                                         | A sentence with a division            |
| Something to do                                     | [Slip](components/pocket-objects.md#slip)                                                                                 | A banner, a badge, a button in a list |
| Something to know once                              | A tip [slip](components/pocket-objects.md#slip)                                                                           | A tour, a help line                   |
| What is left, line by line                          | [Spending bar](components/pocket-objects.md#spending-bar)                                                                 | Rows with five amounts                |
| What falls on a day                                 | [Ticket](components/pocket-objects.md#ticket)                                                                             | Rows with a date column               |
| What falls on a day, over many months or in a sheet | Rows: date, name, amount                                                                                                  | Tickets: past a dozen they tire       |
| How a balance moves until a date                    | [Account path](components/pocket-objects.md#account-path)                                                                 | Two balances side by side             |
| How much of a balance stays                         | [Level card](components/pocket-objects.md#level-card)                                                                     | A percentage                          |
| How far from a goal                                 | [Filled pocket](components/pocket-objects.md#filled-pocket)                                                               | A thin bar under a name               |
| Where a figure comes from                           | [Sheet rows](components/pocket-objects.md#sheet-rows) that add up                                                         | A paragraph                           |
| A long list of facts                                | The existing [rows](components/pocket-components.md), dense and plain                                                     | Any of the above                      |

## Order on the page

1. **The header**: when, or where. It shrinks and keeps the page's colour when you scroll.
2. **What waits** (slips), then **the figure** (pocket). On a 390 × 844 phone these two and the first lines of 3 fit without scrolling.
3. **What you act on most**: for Home, the spending lines.
4. **What comes next**, by date.
5. **Where it all stands**: accounts, pots, totals.

On a wide screen 1, 2 and 3 take the first column and 4 and 5 stand beside them, in the same reading order. Nothing appears only on a wide screen.

Sections are separated by 22 and a title at 18/24 weight 600: no card around a section, no rule between them.

## How loud a part may be

| Level | What                                                      | How many on a screen |
| ----- | --------------------------------------------------------- | -------------------- |
| 1     | The brand pocket and its yellow stroke                    | One                  |
| 2     | Colour-filled objects: bars, ticket stubs, filled pockets | One kind per section |
| 3     | Paper: slips, ticket bodies, opened bars                  | As needed            |
| 4     | Text rows on the page                                     | As needed            |

If two sections shout at the same level, the second drops one level. Objects are for a handful of things; a list longer than about ten goes back to rows.

## States every screen draws

| State                  | Rule                                                                              |
| ---------------------- | --------------------------------------------------------------------------------- |
| Normal                 | The example day, 10 December                                                      |
| Nothing waiting        | No slips, no message about it                                                     |
| Several things waiting | Three slips at most, then a count                                                 |
| Short                  | Same layout, hatching, a word, one offer to fix it                                |
| First use              | Tips one at a time; empty sections are left out rather than explained             |
| Other month            | A pencil pocket ahead, a night pocket behind. Only what is true of that month     |
| Loading                | The real parts' shapes, still. Nothing moves when the data arrives                |
| Offline                | Everything works. The header's range line says _Hors ligne_; nothing else changes |
| Large text             | Heights grow, amounts go under names, nothing is cut. Checked at 200 %            |

## Copy

- The label is the noun the figure is (_Reste à dépenser_), not an instruction.
- A shortfall is a positive amount with a word: _Il manque 52,15 €_, not _−52,15 €_.
- One figure has **one name in the whole app**, and one name means one figure. Before naming an amount, look it up in [09-content.md](09-content.md#glossary).
- Dates name the day: _jusqu’à dimanche_, _au 4 janvier_. Never _fin de période_.
- Buttons are the action in one or two words: _Valider_, _C’est fait_, _Choisir_, _Rattraper_.

## Redesigning the next screen

1. Write its question and its one figure (or _none_). List every amount it shows today and what each one makes someone do.
2. Map what remains to the table above. If nothing fits, describe the new part first, in [components/pocket-objects.md](components/pocket-objects.md), with when not to use it.
3. Prototype the nine states, with the example data, at 320, 390 and 1440 wide, light and dark. Press everything.
4. List the movements. Each one needs an approved entry in the [catalogue](motion/README.md) before it is built.
5. Have the owner lock the prototype; keep it in [prototypes/](prototypes/README.md).
6. Build shared logic first (figures, words, accessible names in `@pocket/shared`), then both platforms from the same states.
7. Update the screen's file here, and delete what it replaces.

Starting points already agreed, from the critique of 16 December:

| Screen          | Direction                                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------------- |
| Comptes         | The same filled pockets and account path, with history; everyday money, savings and loans each with a subtotal |
| Plan            | Lines as pencil strokes sized by amount, one add button, an editor that stays in view                          |
| Activité        | What was bought first, its line as a colour; days group the list                                               |
| À venir         | Tickets for the next month, then what changes: a yearly bill, a loan that ends                                 |
| Rapports        | One sentence that concludes, then the chart that proves it                                                     |
| Abonnements     | A view inside Plan, by next payment                                                                            |
| Check-in, close | The same slips, one at a time, until the pocket closes                                                         |
