# Home redesign: design

**Status:** approved by the owner on 16 December 2026, with every recommendation, the twelve differences and the seven motions.
**Plan:** [2026-12-16-home-redesign.md](../plans/2026-12-16-home-redesign.md).
**The look:** the [locked prototype](../../design/prototypes/README.md).
**The rules:** [12-composition.md](../../design/12-composition.md) (how to compose a screen), [pocket-objects.md](../../design/components/pocket-objects.md) (each part), [home.md](../../design/screens/home.md) (the screen, its data and states).

## Why

The critique of 16 December found seven amounts in Home's blue card. Two of them told different stories: _Reste à dépenser_ 507,85 €, and 30,21 € a day, which spends 785,65 € and ends the month at zero. The bill to confirm today sat 1 457 px down the page, and one spending line and a half fit on the first screen.

The owner asked for a Home that answers one question, and for a design language the next screens can start from.

## Goals

- One figure on arrival, and a pace that agrees with it.
- What needs the owner today is on the first screen.
- The spending lines can be compared at a glance.
- The parts and rules are documented and reusable, so the next screen starts from them.

**Not goals:** redesigning Comptes, Plan, Activité or any other screen. They change only where a shared part changes (the header, +) or where they show _Reste à dépenser_.

**It fails if** a sentence has to explain the page, or if two places show the same name with different amounts.

## Fixed by the owner

- _Reste à dépenser_ is the forecast, and the only headline.
- The header, the dock and the sidebar stay as deployed. On scroll the header shrinks, hides the range and keeps the page's colour.
- The pocket has two pages: the month, then the accounts as a list. Nothing is drawn at its bottom. What is drawn is what can be pressed.
- The spending bars are thick. Amounts show when a line is opened.
- Explanations are said once, or on request.
- _Tester un achat_ is behind a hold or a hover on +.
- _À venir_ is tickets. _Comptes_ is a path, level cards and filled pockets.

## Approaches

|                                           | What                                                                                                                        | Trade-off                                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **A. Shared objects, then Home (chosen)** | One set of parts per platform in `ui/objects`, with their logic and words in `packages/shared`. Home is assembled from them | More work first. The next screens reuse the parts as they are                                      |
| B. Rebuild Home in place                  | Change today's Home files                                                                                                   | Faster for this screen. The parts would have to be extracted later                                 |
| C. Ship it piece by piece                 | Header first, then the bars, then the pocket                                                                                | Smaller releases, but for a while Home would mix two meanings of the pace and two visual languages |

## Open points, each with a recommendation

### 1. The pace

Build 19,53 € a day and 78,13 € until Sunday: _Reste à dépenser_ ÷ the days left, as in the approved prototype. Today's Home says 30,21 € and 120,86 €, because it divides the money before the plan is taken off. The new figures mean "on top of my plan". The row disappears when nothing is left, and on the month's last day.

### 2. One meaning in the whole app

_Reste à dépenser_ also appears in the weekly check-in, the last step of setup, _Repartir d’aujourd’hui_, the year view and the move to encrypted mode. Today they show the other amount. Recommendation: they all move to the forecast in the same release, figure and words only, with no change to their layout.

**What this does not change:** a month that has ended keeps _Il restait_, the money really left. It can be higher than the last _Reste à dépenser_, because what the lines didn't use is free by then.

### 3. The accounts

| Place                    | What it shows                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| The pocket's second page | Three rows at most: the main account, then starred accounts, then other everyday accounts                                             |
| _Comptes_, further down  | The main account's path, up to four cards (other everyday accounts, then starred savings), up to six pots, then a link to all of them |

The star keeps its job: it decides who gets a row. The account's own page in the pocket goes away. Tapping an account opens its sheet, with what is still to come and the planned balance. The alternative is to list every account in the pocket: past three it would make the first page taller too, since both pages share one size.

### 4. What the prototype invented

| Drawn                                    | Does Pocket know it?                    | What will be built                                                                                                             |
| ---------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Six months of a spending line            | Partly: only the months lived in Pocket | Up to five past months and this one. A month Pocket doesn't know isn't drawn, never shown as zero. No history at all: no chart |
| _D’habitude 75 € par mois_               | Only with history                       | Shown from three complete months on. The first, partial month is drawn but not counted                                         |
| The path of an account                   | Yes, from dated items                   | What has no day goes down evenly. The last day equals the planned balance to the cent                                          |
| The next two months in _Tester un achat_ | Yes, the same margins as _À venir_      | As drawn                                                                                                                       |
| _D’où vient ton reste_                   | Yes                                     | Extra rows appear when a bill, an income or a saving differs from its plan. The rows always add up exactly                     |
| A pot's level                            | Yes, when it has a goal                 | Without a goal it is drawn full, with _sans objectif_                                                                          |

### 5. Motion

Seven interactions, six previews, approved by the owner on 16 December 2026. They play in the [motion library](../../design/motion-library.html).

| Preview                  | Interaction                                       | What it does                                                                                 |
| ------------------------ | ------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Pocket pages             | `home.pocket.turn-the-page`                       | The whole page follows the finger; the pocket keeps its size. Replaces today's account strip |
| Quiet header             | `navigation.header.keep-the-page-colour`          | Today's shrink, without the grey. Replaces today's entry                                     |
| Second action behind Add | `navigation.add.second-action`                    | _Tester un achat_ rises out of +                                                             |
| Slip into the pocket     | `home.slips.put-away`, `home.slips.bring-forward` | A done slip goes down into the pocket; a slip behind comes forward                           |
| Pressing an object       | `home.objects.press`                              | The stroke slides 5 px; tickets and pots lift 3 px under a mouse                             |
| Open a spending line     | `home.lines.open`                                 | The details open under the bar, which doesn't move                                           |

### 6. The motion branch

`codex/production-motion` isn't in `main`, and this work is built on it: Home's figure, bars and header use its code. Shipping Home ships it too.

Recommendation: one gate and one release for both. The motion branch's open device checks join this gate. It has none marked verified: physical haptics, predictive back, TalkBack and interrupted gestures on a real phone. The alternative is to ship motion first, alone; that needs its own gate and a second update of the phone.

Its last five commits aren't in this branch yet. They are merged before the first wave.

## Where the build will differ from the prototype

1. **_Ajouter au plan_ opens the line form**, filled in. A line needs a name and a group, which the prototype skipped.
2. **More than three slips:** the last one becomes _et 2 autres_ and opens the list. The prototype never had more than three.
3. **_D’où vient ton reste_ starts from Plan's own _Marge prévue_**, the same amount under the same name. A line you add or an amount you change moves that margin, so the prototype's rows _Ajouté au plan_ and _Repris sur tes lignes_ aren't needed.
4. **A weekly line over its week, with money left this month,** says _dépassé cette semaine_ and stays calm. The prototype had no such case.
5. **The sync icon stays** in the shrunken header when the range, which carries it, is hidden.
6. **Taking money from another line** works for a short month too. Today Pocket only offers savings there.
7. **The + tooltip goes away:** its gesture now opens the second action.
8. **Existing users see the three tips once,** because the pace changes meaning for them. A short month or a bill to confirm stays in front of the tips; the prototype put the tips first.
9. **Add keeps its two steps.** The prototype page also showed _Add in one step_. It wasn't among the locked parts, and it redesigns another screen. It can be its own phase.
10. **_Montant de la facture_ keeps the date, the account and the month it counts for,** behind one row, _Date et compte_. Without them a late bill couldn't be dated.
11. **No offline banner on Home on the web:** the header on a phone and the sidebar on a wide screen already say it. The other screens keep theirs.
12. **_Tester un achat_ judges only the months the purchase touches.** With a short December, a purchase in January can still be a yes.

## Data and release

- No database migration. No new kind of record.
- Tips and _Plus tard_ are remembered on the device.
- The phone and the web change together, so both show the same pace on the same day.

## What has to be checked that the prototype never was

Safari, a physical phone, TalkBack and VoiceOver, text at 130 %, 160 % and 200 %, high contrast, reduced motion, offline and loading. What can't be checked is named at the gate, not assumed.
