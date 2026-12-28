# Onboarding round: design

**Status:** decided. The owner delegated the choices, then locked the look and the five new motions on 28 December 2026.
**The look:** the [Découverte prototype](../../design/prototypes/README.md#decouverte), playable.
**Builds on:** [setup.md](../../design/screens/setup.md), [home.md § First use](../../design/screens/home.md#first-use), [sign-in.md](../../design/screens/sign-in.md), and the parts of [pocket-objects.md](../../design/components/pocket-objects.md).

## Why

A new Pocket asks for ten minutes of typing before showing what it does. Then three tips explain Home, and nothing introduces the other screens.

**Goals:** understand Pocket by using it, in about a minute; reach a right _Reste à dépenser_ with fewer steps; meet every other feature on the day it helps.

**Not goals:** video, mascots, points, streaks, a checklist to complete, a demo mode that stores data.

**It fails if** the tour teaches a rule the app doesn't follow, a slip hides something to do, or someone who already uses Pocket is stopped by any of it.

## The three layers

### 1. The tour: five gestures

One example month, one pocket that never moves. Each gesture leaves a part of Home on the screen.

| #   | Sentence                              | Gesture                            | Result                                                      | Teaches                                  |
| --- | ------------------------------------- | ---------------------------------- | ----------------------------------------------------------- | ---------------------------------------- |
| 1   | _Glisse ta paie dans la poche._       | Drag the slip down, or tap it      | 2 000 € in the yellow stroke                                | Income, pocket, figure                   |
| 2   | _Colorie ce qui est prévu._           | Draw across each line, or tap it   | Loyer 780, Courses 320, Sorties 100, Voyage 200: 600 € left | Plan, bills, savings, _Reste à dépenser_ |
| 3   | _Tu achètes quelque chose ? Note-le._ | +, an amount, a line               | The line shortens, the figure stays still                   | Adding, colour, planned spending         |
| 4   | _Envie d’un achat ? Garde + appuyé._  | Hold +, slide a price              | _Oui_ up to 600 €, in two payments above                    | _Tester un achat_, several payments      |
| 5   | _Et dans six mois ?_                  | Run along the months               | Voyage reaches 1 400 € in June                              | Pots, goals, months ahead                |
| End | _À toi._                              | _Préparer mon mois_ or _Plus tard_ | The example empties, setup opens                            |                                          |

- _Passer_ is always there and goes straight to setup.
- A gesture never fails. A drag let go early comes back. Any amount is accepted in gesture 3: above the plan, the line says _dépassé_ and the figure covers the difference, by the app's own rule.
- _Continuer_ appears only after the gesture. Back, and Android's back, return to the previous gesture; on the first one, Android's back leaves the app.
- The amounts live in memory. No command runs, and nothing reaches the store or the relay.
- On a phone shorter than the content, or from 130 % text, the stage scrolls and the button stays at the bottom.

### 2. Setup: four steps instead of six

| Step                              | Change                                                                                                                                                                                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _Début du mois_                   | None                                                                                                                                                                                                                                                                   |
| _Comptes_                         | _Compte courant_ is there from the start with its balance field; the others are added with one tap. A loan keeps its sheet                                                                                                                                             |
| _Ton plan_                        | The usual lines as buttons: _Salaire_, _Loyer_, _Courses_, _Électricité_, _Téléphone_, _Transport_, _Sorties_, _Assurance_, _Épargne_. Each asks for an amount and, when dated, a day. _Autre ligne_ opens Plan's editor. A line already added reopens its short sheet |
| _Ce qui reste à venir ce mois-ci_ | None                                                                                                                                                                                                                                                                   |

- **Groupes** leaves. The ten starter groups are saved with the first line, exactly what an untouched step 4 saves today. _Plan_ › _Groupes_ edits them.
- **Poches** leaves. _Comptes_ offers the first pot (layer 3).
- Stored step names don't change. A setup stopped at `pots` or `groups` reopens at `lines`, creating the starter groups if there are none. An older app still finds a step it knows.
- _Assurance_ is monthly here. A yearly one goes through _Autre ligne_, which offers to spread it.

### 3. One slip, on its own screen

| Screen   | Slip                                                                | Button    | Shows when                 | Leaves when                   |
| -------- | ------------------------------------------------------------------- | --------- | -------------------------- | ----------------------------- |
| Accueil  | _Ta dernière dépense ?_ · _Note-la, tu l’as encore en tête._        | _Noter_   | Setup done, no expense yet | First expense                 |
| Activité | _Une couleur, une ligne_ · _Touche la barre pour ne voir qu’elle._  | _Compris_ | Two lines have spending    | A colour is touched           |
| Plan     | _Un mois différent ?_ · _Change un montant pour ce mois seulement._ | _Voir_    | Second visit               | One month's amount is changed |
| Comptes  | _Un projet en tête ?_ · _Une poche met l’argent de côté._           | _Créer_   | A savings account, no pot  | A pot exists                  |
| Comptes  | _Lis n’importe quel jour_ · _Fais glisser le doigt sur la courbe._  | _Compris_ | After the one above        | The line is dragged           |
| À venir  | _Et ton prochain projet ?_ · _Donne un prix, Pocket te dit quand._  | _Essayer_ | First visit                | A project is tried            |
| Rapports | _Compare deux mois_ · _Touche un mois pour le voir de près._        | _Compris_ | A closed month             | A month is read               |

- At most one new slip a day in the whole app, always behind what needs doing, only in the 30 days after `setupDoneAt`.
- Doing the gesture first removes the slip before it was ever shown.
- With a mouse, _Fais glisser le doigt_ becomes _Passe la souris_.
- Home's three tips stay for whoever pressed _Passer_. Finishing the tour marks them seen.

### Découvrir Pocket

A page opened from _Réglages_: _Refaire le tour_, then every feature under _Prévoir_, _Noter_, _Voir_, _Faire le point_, _Garder_. A row opens the real place. What was already tried is in ink, the rest in pencil, the app's own code for real and planned. No count and no percentage.

## Who sees what

| Person                                          | Result                                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| New Pocket                                      | Web: sign-in, tour, setup. Android: sign-in, where the budget lives, the 12 words, tour, setup |
| Closed halfway                                  | The tour restarts from gesture 1 while step 1 of setup isn't saved                             |
| Skipped or finished, setup not begun            | Next launch opens setup, not the tour                                                          |
| Setup already begun or done, or a second device | No tour. _Découvrir Pocket_ only                                                               |
| Setup done before this release                  | No slip from layer 3                                                                           |

## Data

No schema change and no migration. Per device, beside the tips (`pocket.home.tips` on the web, `pocket.tips.seen` on Android): the tour seen, the slips seen, the features tried, the date of the last new slip. Never synced. A second device may show a slip again within the 30 days.

## Changes to earlier decisions

1. The Home lock says the tips mean "there is no separate tour to build". This adds one, before Home exists.
2. Setup has always been six steps. It becomes four.
3. The spec says lines are created by hand. The amounts still are; the usual names are offered.

## Accessibility and motion

- Every gesture is a button or a slider, so a tap, a double tap with TalkBack and a keyboard all do it. The result is spoken once.
- Nothing moves without a touch, nothing loops, no sound, no praise.
- Reuse: `home.balance.local`, `home.bar.record-spending-against-a-line`, `holdAdd`, the slips' and À venir's month reader.
- New, approved with the lock on 28 December 2026: slide the pay in, colour in a line, gesture to gesture, the example empties, a usual line becomes a bar.
- Android: one light tick when the pay goes in and when a line is full. Reduced motion: every change is immediate.

## Build

One phase session, on `onboarding-round`, as in [phase-sessions.md](../phase-sessions.md).

| Wave | Lane                    | Scope                                                                                                                                                                                                                               |
| ---- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | contracts               | `packages/shared`: the tour's state and sums as a pure model, copy, the discovery slips and their rules, the feature list, the usual lines, the four-step order and the resume rule. The five motion entries. `09-content.md` first |
| 1    | web-tour                | Route `/tour`, the gate in `first-run.ts` and `first-run-gate.tsx`, _Découvrir Pocket_                                                                                                                                              |
| 1    | web-setup               | `apps/web/src/app/setup`: four steps, usual lines, starter groups                                                                                                                                                                   |
| 1    | mobile-tour             | Route `/tour`, `useFirstRun` and `route.ts`, _Découvrir Pocket_                                                                                                                                                                     |
| 1    | mobile-setup            | `apps/mobile/src/ui/setup`: the same four steps                                                                                                                                                                                     |
| 2    | web-slips, mobile-slips | The slips on Home, Activité, Plan, Comptes, À venir, Rapports                                                                                                                                                                       |

The tour is its own route, so no other page loads its code. Web and APK ship together.

**Checks:** the model's sums against the app's own forecast on the same example; the tour by touch, mouse, keyboard and TalkBack; a setup stopped at each old step; the slips' order, the one-a-day rule and the 30 days; an existing Pocket seeing nothing; sizes against the prototype; then the full local gate.

**Docs to update with the build:** setup.md, home.md, sign-in.md, settings.md, patterns.md § First-run setup, 09-content.md, 04-v1-scope.md.
