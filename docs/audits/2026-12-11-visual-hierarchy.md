# Visual hierarchy audit: every Pocket screen

11 December 2026. Report only: no code or design doc was changed. Screenshots are in [2026-12-11-visual-hierarchy/](2026-12-11-visual-hierarchy/) (`web/`, `android/`, and `crops/` for the close-ups used below).

Second pass, the same day: the owner's decisions on the open questions are recorded in [Owner decisions](#owner-decisions), and the screens the first pass couldn't reach (Setup, the month close on an open month, the month-override sheet) are now audited ([2.3](#23-month-close-open-month-and-closed-summary), [2.11](#211-setup-premiers-pas), P15 to P17). Two first-pass claims about missing thousands separators turned out to be wrong and are corrected in R3 and X3.

The test for every screen: on a first look (about 3 seconds, no tapping), can you tell (1) what the screen is for, (2) which number matters most and what it means, (3) what needs attention, and (4) how the other items relate to each other?

## How this was checked

- **Data:** `pnpm db:seed` (the example world, Reste à dépenser 785,65 €). The local database was missing migrations 0004 to 0006, so I ran `pnpm db:migrate` first. The web server ran with `POCKET_TODAY=2026-12-10`.
- **Web:** Chrome through Playwright, compact (390 × 844 at 2×) and expanded (1280 × 800), light and dark, browser clock fixed at 10 December 11:00, motion off. The captures are full page, so fixed elements (the dock, the sidebar, the Next.js dev badge "N") show up partway down the long pages. That comes from the capture method, not from the app. Spot checks were done in the live browser.
- **Android:** a fresh debug build of `phase-5` at `2c93be6` on my own emulator (1080 × 2400, 420 dpi), at 100% and 200% font size, light and dark. Another session was driving the shared emulator (`emulator-5554`): it kept switching the font back to 200% and was running a build with different Plan and Home code. Nothing from that emulator is used here.
- **Edge states:** overspent (a 900 € hors plan test expense, removed afterwards by reseeding), future and empty month (janvier 2027), offline (Android, network off), due items (Électricité and Provision _à valider_ are in the seed), long lists (Plan, Activity), 200% font.
- **Date caveat:** the Android clock and some labels used the real date, 11 December. That's why _31,42 € par jour_ shows instead of the spec's 30,21 €, why Activity's first day says _Hier_, and why Accounts says _Soldes au 11 déc._ None of the findings depend on it.
- **Second pass, Setup:** a separate, empty, migrated database (`pocket_audit`, on the dev Postgres; the seeded `pocket` database was not touched), web server pinned to 10 December. A Playwright script entered the example world through steps 2 to 6 exactly as `apps/web/e2e/plan.spec.ts` does (5 accounts, 3 pots, 17 lines), plus _Déjà dépensé au quotidien_ 276,70 €, capturing every step and sheet at both widths in light and dark. Step 6's preview reached **785,65 €**, the spec's figure, and the first Home showed the same. For Android, the same database had its setup flag reopened so the app showed every step already filled in. Because of that, Android's step 6 shows an empty day-to-day field (the web run had already saved it). That is an artifact of the method and no finding relies on it.
- **Second pass, month close:** the seeded database with the server pinned to **6 January 2027**, so décembre is over and not closed, with Électricité and Provision assurance auto still _à valider_. The emulator's date was set to 6 January in Android's settings. Nothing was closed or validated: steps were opened and captured, then left.
- **Second pass, overrides sheet:** opened on Loyer (monthly) and Courses (weekly) on the web at both widths and on Android, with values typed and not saved.

### Not audited, and why

| Screen                                 | Why                                                                                                                              |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Weekly check-in                        | Not built: no route on Android or on the web.                                                                                    |
| Settings                               | Web shows a placeholder (_Cet écran arrive bientôt_). There is no Android route, and Home has no settings entry on Android.      |
| Setup's add and edit sheets on Android | The Android walk reused data entered on the web, so its account, pot and line sheets weren't opened. The web sheets were (2.11). |

### Owner decisions

Answered on 11 December. Each decision is repeated as a **Decision** line on its finding, and the spec changes they imply are listed at the end ([Spec changes](#spec-changes-decided-and-made)).

| Finding                 | Decision                                                                                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 Plan summary         | _Marge prévue_ leads, written as an equation: income and expenses above it as a small receipt with a rule, the margin one or two steps bigger.                                      |
| P2 Group order          | Band by kind with subtotals: _Revenus_, _Charges_, _Épargne_, _Dépenses courantes_, each with a subtotal that adds up to the summary. The owner's order is kept inside each band.   |
| P4 One-line groups      | A group with one line is one row, and splits into header and lines at two.                                                                                                          |
| P6 _Ajouter une ligne_  | Keep it in every group, in a quieter style (`onSurfaceVariant` icon and label). Containers separate groups.                                                                         |
| P5 Web Plan rollover    | A bug fix in its own session, now, separate from the redesign.                                                                                                                      |
| A1 Pots on Accounts     | Pots nested under their account, with _Non attribué_, in the same balance style as accounts.                                                                                        |
| C3 Close reconciliation | Yes: the equation at the end of the table, and _Hors plan_ gets the same row anatomy (_rien de prévu_).                                                                             |
| R2 Reports highlighter  | Allowed on the current month in charts, everywhere, as in the year grid. `reports.md` changes to match `02-color.md`.                                                               |
| M1 Overspent Home       | The hero sentence names the biggest contributor and links to it.                                                                                                                    |
| P11 Editor field order  | Existing line: _Montant_ and _Fréquence_ first, _Genre_ collapsed to one row with _Changer_. A new line keeps the full radio group first.                                           |
| D1 Add wording          | Keep _reste 13 €_. Overspend in words: _20 € de plus que prévu_.                                                                                                                    |
| P12 Form results        | A live result strip pinned just above _Enregistrer_.                                                                                                                                |
| P2 Mixed-kind group     | A group goes in the band of its first line's kind; an empty group in _Dépenses courantes_. (Asked when the spec was written.)                                                       |
| M1 Biggest contributor  | The line with the largest overspend, or _hors plan_ if its total is larger; the link opens Activity filtered on it.                                                                 |
| C5 Close step 1         | One sentence replaces the two: _Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €._                                                                      |
| P8 Web detail pane      | With no line selected, a quiet empty state: _Choisis une ligne pour la modifier_ and the text button _Nouvelle ligne_. No figures.                                                  |
| P10 Editor sentence     | Names this month's amount and why when it differs from the usual one (rollover, override): _120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_.               |
| S1 Setup previews       | Steps 5 and 6 pinned above the buttons on the web as on Android; step 6's figure in `amount.display`, ink, on both.                                                                 |
| S3 Lines not due        | Yearly lines not due in the month stay listed in Setup step 5 and Plan, yearly amount in pencil with the month (_350 € · en juillet_), counted in neither the group nor the margin. |
| P15 Override result     | A live result sentence in pencil, pinned above _Enregistrer_ (X9): _Courses : 175 € en janvier au lieu de 155 €_.                                                                   |
| R1 Reports emphasis     | _Épargné_ and _Reste du mois_ first in the table, heavier; in the chart _Entrées_ and _Dépenses_ neutral, _Épargné_ the accent.                                                     |
| P4 One-line group menu  | The group's actions go in a _Groupe_ section of the line editor's ⋮ menu; long-press (Android) or right-click (web) on the row opens it. No visible ⋮ on rows.                      |

---

## 1. Benchmark: what already works

These screens pass the 3-second test. They are the reference for everything below.

| Screen                                                                                                                                                                                                                                        | Why it works                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Home**, hero and spending lines ([android/home-1.png](2026-12-11-visual-hierarchy/android/home-1.png), [web/home--expanded-light.png](2026-12-11-visual-hierarchy/web/home--expanded-light.png))                                            | One figure, two steps bigger than anything else, on the only brand surface, with its label in words right above it. The two supporting figures are one step down, side by side, each with a word label (_par jour_, _cette semaine_). Each spending row reads the same way every time: name on the left, real amount in ink (bold, upright) on the right, the plan in pencil (slanted, grey) under it as _sur 35 €_, then a bar. Real comes before planned, and the eye always finds the amounts on the same right edge. |
| **Account, pot and loan details** ([android/account-livret-1.png](2026-12-11-visual-hierarchy/android/account-livret-1.png), [android/loan-pret-auto.png](2026-12-11-visual-hierarchy/android/loan-pret-auto.png))                            | One `amount.display` figure with a plain-word label (_Reste à payer_, _Compte épargne_), the actions right under it, then the parts. Livret A's _Dans ce compte_ lists the three pots **plus _Non attribué_**, so the parts visibly add up to the 6 200,00 € at the top. That is the best total-and-parts presentation in the app.                                                                                                                                                                                       |
| **Subscriptions** ([android/subscriptions.png](2026-12-11-visual-hierarchy/android/subscriptions.png))                                                                                                                                        | The total comes first and big (_31,98 € par mois_), the yearly figure one step down, then the count, then the rows. The unit is part of the figure, so it can't be misread.                                                                                                                                                                                                                                                                                                                                              |
| **Add, amount step** ([android/add-amount.png](2026-12-11-visual-hierarchy/android/add-amount.png))                                                                                                                                           | Nothing on screen competes with the amount being typed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Activity** ([android/activity-1.png](2026-12-11-visual-hierarchy/android/activity-1.png), [web/activity-detail--expanded-light.png](2026-12-11-visual-hierarchy/web/activity-detail--expanded-light.png))                                   | Day headers (bold, with the day total) carry the structure, and the amounts' right edge is the spine. Income is the only signed amount (`+2 400,00 €`). The transaction detail repeats the Home pattern: one big figure and a one-line sentence (_Dépense, mardi 8 décembre_).                                                                                                                                                                                                                                           |
| **Coming months on Android** ([android/ahead-1.png](2026-12-11-visual-hierarchy/android/ahead-1.png))                                                                                                                                         | Each month is one block: the month name on the left, _Marge prévue_ big and right-aligned, the details small underneath, and a chip only when something changes (_Prêt étudiant terminé_).                                                                                                                                                                                                                                                                                                                               |
| **Future month and offline states** ([web/empty-home-janvier--compact-light.png](2026-12-11-visual-hierarchy/web/empty-home-janvier--compact-light.png), [android/offline-home.png](2026-12-11-visual-hierarchy/android/offline-home.png))    | The state is shown once, in the right place. A future month swaps the hero for _Marge prévue_ in pencil with no yellow swipe. Offline adds _· hors ligne_ to the range line. Neither adds noise.                                                                                                                                                                                                                                                                                                                         |
| **Line editor's summary sentence** ([web/plan-line-courses--expanded-light.png](2026-12-11-visual-hierarchy/web/plan-line-courses--expanded-light.png))                                                                                       | _35 € chaque semaine, soit 155 € en décembre_ explains the line before any field does.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Month close, step 3 on Android** ([android/close-decembre-step3.png](2026-12-11-visual-hierarchy/android/close-decembre-step3.png))                                                                                                         | _Reste du mois 777,82 €_ in `amount.display`, one sentence that explains it (_882,82 € restaient le 4 janvier, moins 105 € reportés sur Cadeaux_), then the only decision as two cards. Nothing else on screen.                                                                                                                                                                                                                                                                                                          |
| **Setup step 1, and Android setup step 5** ([web/setup-start-day--compact-light.png](2026-12-11-visual-hierarchy/web/setup-start-day--compact-light.png), [android/setup-lines-2.png](2026-12-11-visual-hierarchy/android/setup-lines-2.png)) | One question, three answers, and a live sentence that shows the effect (_Ton mois de décembre ira du 5 décembre au 4 janvier_). On Android step 5, _Marge prévue en décembre 582,35 €_ stays pinned above the buttons while the list scrolls, so every line you add shows its effect.                                                                                                                                                                                                                                    |

**The principles they share:**

1. **One figure per screen**, at least two type steps above the rest, with a word label attached to it (not floating in a header).
2. **Pairs read real first, then plan:** ink amount, then pencil _sur X_, stacked on the same right edge.
3. **A total looks different from its parts** (bigger or heavier), and when the parts are listed, they visibly add up to the total (Livret A's _Non attribué_).
4. **A sentence explains a number** where the number alone would be ambiguous (_20 € de plus que prévu_, _soit 155 € en décembre_).
5. **Amounts are the last thing in a row**, always in the same column. Controls never sit between an amount and the edge.
6. **A state is said once**, in one place (no swipe for the future month, _hors ligne_ in the range line).

Most of the problems below break one of these six rules.

---

## 2. Per screen

Severity: **Blocks** (blocks understanding), **Slows** (slows it down), **Polish**.
"Spec" says where the problem comes from: **build** (the build differs from `docs/design/screens/<screen>.md`) or **spec** (the spec itself gets the hierarchy wrong).

### 2.1 Plan (lines, line editor, group editor, instalment, set-aside)

Screenshots: [web/plan--expanded-light.png](2026-12-11-visual-hierarchy/web/plan--expanded-light.png), [web/plan--compact-light.png](2026-12-11-visual-hierarchy/web/plan--compact-light.png), [android/plan-1.png](2026-12-11-visual-hierarchy/android/plan-1.png) to [plan-4.png](2026-12-11-visual-hierarchy/android/plan-4.png), [android/dark-plan.png](2026-12-11-visual-hierarchy/android/dark-plan.png), [android/plan-font200.png](2026-12-11-visual-hierarchy/android/plan-font200.png).

**3-second test.**
_Now:_ three equal pencil numbers at the top, then a long column of grey slanted amounts, every group header and line in nearly the same size, and eleven blue _Ajouter une ligne_ links. The eye lands on the blue links and on the month's yellow swipe, not on a figure. You can't tell which figure is the bottom line, whether 2 580 € under _Revenus_ is coming in or going out, or how the groups relate to _Dépenses prévues_.
_Should:_ "I plan to keep **552,35 €** this month: 2 580 € in, 2 027,65 € out." Then the groups, read as income first, then fixed costs, savings and day-to-day spending, each with a subtotal that adds up to the line above.

#### P1 · Blocks · _Marge prévue_ doesn't lead, and nothing shows how the three figures relate

![Plan summary, web](2026-12-11-visual-hierarchy/crops/plan-web-summary.png)
![Plan summary and first group, Android](2026-12-11-visual-hierarchy/crops/plan-android-summary-groups.png)

- **Element:** the summary (web: a card with three figures side by side; Android: three label and value rows).
- **What's wrong:** all three amounts use the same style (`amount.title` pencil, same size, same weight). On the web they're in reading order, so _Revenus prévus_ is seen first and _Marge prévue_ last. On Android only the _Marge prévue_ **label** is bold. Its value is identical to the other two. Nothing says that 2 580 − 2 027,65 = 552,35. On the web the card spans 960px but its content uses the left 400px, so it reads as a banner, not as a figure.
- **Fix direction:** make _Marge prévue_ the screen's one figure, one or two steps up (`amount.display` in pencil, or `headlineSmall` size). Show the other two as its explanation, smaller and arranged as an equation: _2 580 € prévus − 2 027,65 € = 552,35 €_, or two right-aligned rows with a rule and the result underneath, like a receipt. Size the web card to its content, or drop the card.
- **Spec:** **spec.** [plan.md § Content hierarchy](../design/screens/plan.md#content-hierarchy) item 1 lists "the three summary figures" as one level. Change it to "_Marge prévue_, explained by income and expenses".
- **Decision:** the receipt. _Revenus prévus 2 580 €_ and _Dépenses prévues − 2 027,65 €_ right-aligned, a rule, then _Marge prévue 552,35 €_ one or two steps bigger.

#### P2 · Blocks · The list doesn't map onto the summary: income sits among the expense groups

![Groups, web](2026-12-11-visual-hierarchy/crops/plan-web-groups.png)

- **Element:** the group list and its order.
- **What's wrong:** the summary splits _Revenus_ from _Dépenses_, but the list doesn't. _Revenus 2 580 €_ is the 10th of 11 groups, after _Épargne_ and before _Prêts_, in exactly the same style as a spending group. A reader scanning the column can't tell which amounts are coming in, and can't find the parts of _Dépenses prévues 2 027,65 €_: they're spread across 10 groups and no subtotal exists.
- **Fix direction:** band the list by kind (_Revenus_ first, then _Charges_, _Épargne_, _Dépenses courantes_), each band with its subtotal on the same amount column as the summary, so the bands add up to the summary's figures.
- **Spec:** **spec.** Groups are owner-ordered with no regard to kind ([plan.md § Android layout](../design/screens/plan.md#android-layout-lines)), and nothing groups kinds.
- **Decision:** band by kind with subtotals; the owner's order is kept inside each band. A group whose lines are of different kinds (none in the example) goes in the band of its first line's kind; an empty group in _Dépenses courantes_.

#### P3 · Blocks · Group totals are as weak as their lines and sit in a different column

- **Element:** the group header (icon, name, total, chevron, overflow).
- **What's wrong:** the total (_Logement 848 €_) is the same size as, or smaller than, the line amounts under it (_780 €_), in the same pencil. The chevron and the `more_vert` after it push it about 56px left of the line amounts' column on both platforms. So the total and its parts are two unrelated numbers in two columns. At 200% font the line amounts drop under the names while the group total stays on the right, so the two columns drift even further apart ([android/plan-font200.png](2026-12-11-visual-hierarchy/android/plan-font200.png)).
- **Fix direction:** the total goes on the amount column, last in the row. Move the chevron before the icon or make the whole header the toggle. Move the overflow to a long press, or to hover on the web. Make the total one step heavier or larger than its lines (see X1, the shared total row).
- **Spec:** **build and spec.** The spec draws the total in line with the line amounts but puts the chevron after it.

#### P4 · Slows · Half the numbers on the page are duplicates

![One-line groups](2026-12-11-visual-hierarchy/crops/plan-web-one-line-groups.png)

- **Element:** groups that hold a single line.
- **What's wrong:** 7 of the 11 groups have exactly one line (_Courses / Courses 155 €_, _Sorties / Sorties 60 €_, _Animaux / Animaux 40 €_, _Cadeaux_, _Transport / Carburant_, _Santé / Coiffeur_, …). Each costs three rows (header, line, add link) to show one figure, and the figure appears twice. About a third of the amounts on Plan repeat the one above them, which is a large part of why the page feels like a wall of equal numbers.
- **Fix direction:** a group with one line renders as a single row (group icon and name, the line's schedule as meta, one amount), and expands into header and lines only once it holds two or more.
- **Spec:** **spec** (the header-and-lines structure is unconditional).
- **Decision:** one row until the group holds two lines. Its group actions (rename, move, archive) go in a _Groupe_ section of the line editor's ⋮ menu, which a long-press (Android) or right-click (web) on the row also opens; rows gain no visible ⋮.

#### P5 · Blocks · Web and Android show different plan figures for the same month

- **Element:** the summary and _Cadeaux_ on web Plan.
- **What's wrong:** web Plan shows _Cadeaux 120 €_, _Dépenses prévues 1 997,65 €_ and _Marge prévue 582,35 €_. Android Plan, Home on both platforms and the spec all show _Cadeaux 150 €_ (with 30 € carried from novembre), _2 027,65 €_ and _552,35 €_. Web Plan leaves out the rollover. This is a correctness bug, not a layout one, but it's listed here because no hierarchy fix helps if the bottom line differs between the phone and the computer.
- **Fix direction:** web Plan's month amounts must include carried entries, as Android's do. Then show the rollover the same way on both (_150 €_ with the `redo` marker, which Android already does).
- **Spec:** **build.**
- **Decision:** fixed in its own session, now, apart from the redesign (branch `fix-web-plan-rollover`, test first). The second pass confirms only Plan has the bug: the month close for décembre shows _Cadeaux 150 €_ with _105 € reportés sur janvier_ ([web/close-decembre--expanded-light.png](2026-12-11-visual-hierarchy/web/close-decembre--expanded-light.png)).

#### P6 · Slows · Eleven brand-blue _Ajouter une ligne_ links are the loudest repeated element

- **Element:** the text button at the end of every expanded group.
- **What's wrong:** it's the only saturated color on the page, repeated eleven times. On a scroll the eye goes from one link to the next. The links also end up acting as the separators between groups, which is the wrong job for an action.
- **Fix direction:** keep the action but make it quieter: an `onSurfaceVariant` icon and label. Separate groups with containers (P7), not with the add link.
- **Spec:** **spec** ([Decisions](../design/screens/README.md#decisions) 11 asks for a visible text button in every group).
- **Decision:** keep it in every group, quieter, with containers separating the groups. Setup step 5 has the same eleven links ([web/setup-lines--expanded-light.png](2026-12-11-visual-hierarchy/web/setup-lines--expanded-light.png)) and should get the same style.

#### P7 · Slows · Groups have no container, and dividers are used inconsistently

- **Element:** spacing between groups and lines.
- **What's wrong:** groups are separated only by whitespace, which the add link already takes up. Inside a group, Android draws a divider between _Loyer_ and _Électricité_ but not in other multi-line groups (_Téléphone / Netflix_ has one, _Épargne_'s three lines don't), and the web draws none.
- **Fix direction:** one rule for everything: each group sits in a `surfaceContainerLow` block, or a hairline above every group header and none inside.
- **Spec:** **build** (inconsistent dividers), **spec** (no container).

#### P8 · Slows · The web detail pane repeats the group totals when no line is selected

![Right pane](2026-12-11-visual-hierarchy/crops/plan-web-right-pane.png)

- **Element:** the right pane at expanded width with nothing selected.
- **What's wrong:** it lists the eleven groups with their totals again. These are the same numbers as the group headers 400px to the left, in the same style, so the page shows every group total twice and the pane adds nothing.
- **Fix direction:** use the pane for the equation P1 and P2 are missing (income, charges, savings and spending subtotals that sum to _Marge prévue_), or show an empty state (_Choisis une ligne pour la modifier_).
- **Spec:** **build.** The spec says the detail is always an editor.
- **Decision:** a quiet empty state, _Choisis une ligne pour la modifier_ with _Nouvelle ligne_, and no figures.

#### P9 · Slows · On the web, the schedule sentence fights the name and gets cut off at compact width

- **Element:** line row meta (_Tous les mois, prélevé le 5, automatique ⚡_).
- **What's wrong:** on the web the meta runs on the same line as the name, at nearly the same size, so long meta pushes the amount around. At compact width it truncates mid-word (_Tous les moi_, _Provision assurance …_, _Tous_). Android puts the meta on a second line and reads cleanly.
- **Fix direction:** below 600px, use the Android two-line row. At expanded width, give the meta its own left-aligned column so name, meta and amount line up in three columns.
- **Spec:** **build** at compact width. At expanded width the spec's dense row allows it, but it needs a column.

#### P10 · Slows · The line editor hides this month's amount

![Cadeaux editor](2026-12-11-visual-hierarchy/android/line-editor-cadeaux.png)

- **Element:** the summary sentence at the top of the line editor.
- **What's wrong:** opening _Cadeaux_ from a row that says **150 €** shows _120 € tous les mois, à partir de juillet_, and 120 € in the amount field. The 30 € rollover that made it 150 € is nowhere. _Courses_ does it right (_35 € chaque semaine, soit 155 € en décembre_).
- **Fix direction:** whenever this month's figure differs from the line's amount, add it to the sentence: _120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_.
- **Spec:** **build.**
- **Decision:** as the fix direction, for rollovers and month overrides alike; unchanged when the two amounts are equal.

#### P11 · Polish · In the editor the amount sits below four radio rows

- **Element:** field order in the line editor (and the web detail pane).
- **What's wrong:** _Genre_ (four radio rows) and _Groupe_ fill the top third. _Montant_, the field people come to change, starts at mid-screen on Android and below the fold in the web pane.
- **Fix direction:** when editing an existing line, put _Montant_ and _Fréquence_ first and collapse _Genre_ into a one-line summary (_Dépense courante · Changer_). Keep the full radio group for a new line.
- **Spec:** **spec** (the field order is fixed).
- **Decision:** as above: amount first when editing, the full _Genre_ group first for a new line.

#### P12 · Polish · Instalment and set-aside put their answer last

![Forms](2026-12-11-visual-hierarchy/android/set-aside.png)

- **Element:** _Paiement en plusieurs fois_ preview and _Provision_'s _À mettre de côté_.
- **What's wrong:** the computed result (_4 paiements de 300 €_, _29,17 € par mois_) comes after six or seven inputs. On a phone it sits under the pinned _Enregistrer_, so you fill in the form without seeing what it will create.
- **Fix direction:** a live result strip pinned just above _Enregistrer_ (pencil, `amount.title`) that updates as fields change.
- **Spec:** **spec** ([plan.md § Set-aside](../design/screens/plan.md#set-aside-provision) draws it at the end).
- **Decision:** the pinned live strip. The same rule fits Setup steps 5 and 6 on the web (S1) and the override sheet (P15), so it belongs in the patterns as one rule (X9).

#### P13 · Polish · Dark mode: the selected segment becomes the loudest thing on Plan

- **Element:** _Lignes | À venir_ segmented button ([android/dark-plan.png](2026-12-11-visual-hierarchy/android/dark-plan.png)).
- **What's wrong:** in light mode the selected segment is a pale tint. In dark mode it's a saturated brand-blue fill directly above the summary, louder than any figure.
- **Fix direction:** use a tonal `secondaryContainer` in dark mode too.
- **Spec:** **build** (token mapping).

#### P14 · Polish · Offline, Plan still looks editable

- **Element:** Plan while offline ([android/offline-plan.png](2026-12-11-visual-hierarchy/android/offline-plan.png), [android/offline-line-editor.png](2026-12-11-visual-hierarchy/android/offline-line-editor.png)).
- **What's wrong:** the plan is read-only offline, and the editor says so clearly once opened (_Pas de connexion. Le plan se modifie en ligne._). The list still shows eleven active-looking _Ajouter une ligne_ links, and the range line under _Décembre_ didn't show _hors ligne_ in my capture, unlike Home.
- **Fix direction:** add _· hors ligne_ to Plan's range line as on Home, and disable or dim the add links.
- **Spec:** **build** (the spec puts the offline state in the range line).

#### P15 · Slows · The override sheet doesn't say what the amount means, or what it will do

![Override sheet, weekly line](2026-12-11-visual-hierarchy/web/override-courses--expanded-light.png)

- **Element:** _Changer pour un mois_ on Courses (weekly) and Loyer (monthly) ([web/override-courses-empty--compact-light.png](2026-12-11-visual-hierarchy/web/override-courses-empty--compact-light.png), [web/override-loyer--compact-light.png](2026-12-11-visual-hierarchy/web/override-loyer--compact-light.png), [android/override-loyer-sheet.png](2026-12-11-visual-hierarchy/android/override-loyer-sheet.png)).
- **What's wrong:** both sheets label the field _Montant_. For Loyer it replaces the month's amount (type 820, janvier becomes 820 €). For Courses it's an amount **on top of** the weekly base (the spec's _+20 € en décembre_), and only the placeholder _0_ hints at that. Typing 20 could mean "20 € for the month" or "20 € more", and nothing on the sheet says which. Neither sheet shows the result before saving.
- **Fix direction:** label the weekly field _En plus ou en moins en janvier_ with a signed placeholder (_+0 €_). Under the field on both kinds, a live sentence in pencil: _Courses : 175 € en janvier au lieu de 155 €_, _Loyer : 820 € en janvier au lieu de 780 €_ (the pinned result of X9).
- **Spec:** **build** for the weekly label ([plan.md § Month overrides](../design/screens/plan.md#month-overrides) describes an extra amount); **spec** for the missing result sentence.
- **Decision:** the weekly label was fixed as a quick build fix; the result sentence is a pinned result strip in pencil (X9).

#### P16 · Polish · The override month picker offers 61 months

- The _Mois_ select runs from janvier 2025 to janvier 2030. That includes the closed novembre 2026, which the spec makes read-only, and two years before Pocket holds any data. The default is right (the month shown in Plan). Offer the open months from the current one onwards, and past open months only if there are any.
- **Spec:** **build.**

#### P17 · Polish · On Android the usual amount sits under the field, unlabeled

- The Loyer sheet on Android shows _780 €_ as small helper text under an empty field. The spec puts the usual amount in pencil as the field's placeholder, and the web does that. Use the placeholder, or label the helper _780 € d’habitude_.
- **Spec:** **build.**

The group editor ([android/group-editor.png](2026-12-11-visual-hierarchy/android/group-editor.png)) is fine: a name and an icon grid, with nothing that competes.

### 2.2 Accounts (list, account, pot and loan detail)

Screenshots: [web/accounts--expanded-light.png](2026-12-11-visual-hierarchy/web/accounts--expanded-light.png), [web/pot-voyage--expanded-light.png](2026-12-11-visual-hierarchy/web/pot-voyage--expanded-light.png), [android/accounts-1.png](2026-12-11-visual-hierarchy/android/accounts-1.png) to [accounts-3.png](2026-12-11-visual-hierarchy/android/accounts-3.png).

**3-second test.** _Now:_ the pending transfer is clearly the thing to act on (good). After that, the largest, boldest figures are the pots (1 800,00 €, 4 080,00 €), louder than the accounts that hold them, so the page seems to be about pots. _Should:_ "One thing to do (180 € to move back). Here is where my money is: four accounts, with Livret A split into three pots."

The detail screens are benchmarks (section 1). The findings are about the list.

#### A1 · Slows · Pots out-shout the account that holds them

![Accounts vs pots](2026-12-11-visual-hierarchy/crops/accounts-web-accounts-vs-pots.png)

- **Element:** account rows (`amount.body`, plain rows) vs pot tiles (`amount.title`, bold, white cards with the pocket curve).
- **What's wrong:** _Livret A 6 200,00 €_ (the total) is smaller and lighter than _Voyage 1 800,00 €_ (one of its parts). The link between them is only the small meta _Livret A_ under each pot, and the 203,32 € _Non attribué_ doesn't appear on the list, so the pots don't visibly add up to anything.
- **Fix direction:** one balance style for every row. Show pots nested under _Livret A_ (indented, with _Non attribué_), as the Livret A detail already does. Keep the progress and the plan sentence on the pot rows, smaller.
- **Spec:** **spec.** [accounts.md § Content hierarchy](../design/screens/accounts.md#content-hierarchy) asks for `amount.title` on pot tiles and `amount.body` on account rows.
- **Decision:** nested under their account, with _Non attribué_, one balance style. Setup step 3 uses the same pot tiles and should follow (S6).

#### A2 · Slows · The same pending transfer shows three times

- **Element:** web expanded with a pot open ([web/pot-voyage--expanded-light.png](2026-12-11-visual-hierarchy/web/pot-voyage--expanded-light.png)).
- **What's wrong:** the 180 € transfer appears as the list card, as a card in the pot detail, and as a _Voir le virement à faire_ link. Each repeat costs attention and pushes the pot's own history down.
- **Fix direction:** keep the list card. In the pot detail, use one line under the balance, _dont 180 € à reprendre_, as Livret A's detail does.
- **Spec:** **build.**

#### A3 · Polish · The same list has two looks on the web

- Pots are big cards when nothing is selected and compact rows when a pot is open (expanded web). Use one row style in both states.

#### A4 · Polish · Loans count payments two ways

- The list says _33 paiements sur 48_ (paid). The detail says _Restants 15 paiements_ (remaining). Pick one framing (remaining matches _Reste à payer_) and use it in both places.

#### A5 · Polish · Action styles differ between detail screens

- Loan: tonal + text. Livret A: tonal + outlined. Pot: text link + tonal + outlined. Use one primary tonal button and text buttons for the rest everywhere.

### 2.3 Month close: open month and closed summary

Screenshots, closed summary (`/close/2026-11`): [web/close-novembre--expanded-light.png](2026-12-11-visual-hierarchy/web/close-novembre--expanded-light.png), [android/close-novembre-1.png](2026-12-11-visual-hierarchy/android/close-novembre-1.png), [android/close-novembre-2.png](2026-12-11-visual-hierarchy/android/close-novembre-2.png).
Screenshots, open month (`/close/2026-12` on 6 January): web [expanded](2026-12-11-visual-hierarchy/web/close-decembre--expanded-light.png) (one page), compact [step 1](2026-12-11-visual-hierarchy/web/close-decembre--compact-light.png), [step 2](2026-12-11-visual-hierarchy/web/close-decembre-step2--compact-light.png), [step 3 with a pot](2026-12-11-visual-hierarchy/web/close-decembre-pot--compact-light.png); Android [Home banner](2026-12-11-visual-hierarchy/android/close-janvier-home.png), [step 1](2026-12-11-visual-hierarchy/android/close-decembre-step1.png), [_Valider_ sheet](2026-12-11-visual-hierarchy/android/close-decembre-validate-sheet.png), [step 2](2026-12-11-visual-hierarchy/android/close-decembre-step2.png) and [scrolled](2026-12-11-visual-hierarchy/android/close-decembre-step2b.png), [step 3](2026-12-11-visual-hierarchy/android/close-decembre-step3.png), [step 3 with a pot](2026-12-11-visual-hierarchy/android/close-decembre-step3-pot.png).

**3-second test, closed summary.** _Now:_ "Novembre, closed. A table of real vs planned." _Reste du mois 126,40 €_ is there but no bigger than _Charges 1 191,68 €_, and you can't see how it was reached. _Should:_ "Novembre left **126,40 €**, which went to Voyage. Here's where it came from."

**3-second test, open month.** _Now:_ on Android each step passes on its own, and step 3 is a benchmark. Step 1 contradicts itself (C5). On the web the three steps are sections of one page and the big figure is at the bottom, which suits reading top to bottom. At compact web width the first row of step 1 breaks (C6). _Should:_ "Two things are still unconfirmed; décembre left **777,82 €**; put it in a pot or keep it."

The real / planned / difference layout of the web table is good: ink and pencil columns, and the differences written in words. The Home entry point is clear on both platforms (_Décembre est terminé · Clôture-le en 10 secondes · Clôturer_).

![Close, Android](2026-12-11-visual-hierarchy/crops/close-android-top.png)

#### C1 · Blocks · _Reste du mois_ isn't the big figure

- **Element:** _Reste du mois 126,40 €_.
- **What's wrong:** it's `amount.title` size (22). On the web it's even left-aligned and smaller than the page title. The kind totals right under it are the same size, so it doesn't stand out as the result of the month.
- **Fix direction:** `amount.display` (36), as the spec says, with _Mis dans la poche Voyage_ as its sentence.
- **Spec:** **build.** [month-close.md § Content hierarchy](../design/screens/month-close.md#content-hierarchy) item 2: "the screen's one big figure".
- **Second pass:** the open-month flow already does this on both platforms (_777,82 €_ in `amount.display`, with its sentence). Only the closed summary is wrong, so the fix is to make the summary reuse step 3's block.

#### C2 · Slows · Kind totals and line amounts look the same

![Close table, web](2026-12-11-visual-hierarchy/crops/close-web-table.png)

- **Element:** _Charges 1 191,68 €_ vs _Électricité 71,20 €_, _Dépenses courantes 390,70 €_ vs _Courses 141,30 €_.
- **What's wrong:** only the label weight differs. The amounts use the same size and weight, and on the web the line names are indented but their amounts aren't. The spec says the kind totals carry the page, but they don't stand out.
- **Fix direction:** the shared total row (X1). Totals heavier or one step up, lines in `amount.body` with their amounts indented or in a lighter tone.
- **Spec:** **build.**
- **Second pass:** the same in the open flow. On Android step 2 the lines are heavier than the totals: each line has a 40dp avatar, two text rows and a bold amount, and the kind totals have none of that ([android/close-decembre-step2b.png](2026-12-11-visual-hierarchy/android/close-decembre-step2b.png)).

#### C3 · Slows · Nothing shows how the parts make 126,40 €

- **Element:** the table as a whole.
- **What's wrong:** 2 580 − 1 191,68 − 390,70 − 329,17 − 512,05 = 156,40, not 126,40. The missing 30 € is Cadeaux's rollover to décembre, mentioned only in a difference cell. _Hors plan 512,05 €_, the largest gap from plan that month, is the last row, unstyled, with no planned figure.
- **Fix direction:** close the table with the equation, either as a final block (_Entrées − sorties − épargne − hors plan − reporté = reste du mois_) or with a subtle sum rule above _Reste du mois_ if that moves to the bottom. Give _Hors plan_ the same row anatomy as the others (_rien de prévu_).
- **Spec:** **spec** (no reconciliation is specified).
- **Decision:** the equation at the end of the table, and _Hors plan_ with the same row anatomy. In the open flow the equation also has to show the skipped items (C5): on 6 January, 2 580 − 1 120,48 − 252,20 − 300 − 42,50 = 864,82, not the 882,82 € the sentence gives. The 18 € gap is what novembre carried into décembre (the _+18 € carried from novembre_ in [setup.md § Data](../design/screens/setup.md#data)), which appears nowhere on the close screen, so it needs its own line too.

#### C4 · Polish · At compact web width the difference wraps into three-line cells

- [web/close-novembre--compact-light.png](2026-12-11-visual-hierarchy/web/close-novembre--compact-light.png). Use Android's stacked row (amount on the right, _prévu 68 €_ under the name, the difference as a sentence) below 600px. The open flow's compact step 2 already does this ([web/close-decembre-step2--compact-light.png](2026-12-11-visual-hierarchy/web/close-decembre-step2--compact-light.png)), so the summary can reuse it.

#### C5 · Slows · Step 1 says the unconfirmed items count, then says they won't

![Close step 1, Android](2026-12-11-visual-hierarchy/android/close-decembre-step1.png)

- **Element:** _Toujours à valider_ (Électricité 68 €, Provision assurance auto 29,17 €).
- **What's wrong:** the body reads _Ces éléments comptent encore au montant prévu._ and the line under _Continuer_ reads _Les 2 éléments restants ne seront pas comptés._ They're on the same screen on Android and compact web, and on the same page on expanded web. Both are true at different moments (now on Home, and after the close), but nothing says so, and the first sentence is the one in body size at the top. The table below already uses the second meaning: _Charges_ shows 1 120,48 € planned, the plan without Électricité, so the planned column silently changes too. The pencil _68 €_ in the row says "this will count".
- **Fix direction:** one sentence that says what the button does: _Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €._ Keep _Pas ce mois-ci_ and _Valider_. In the table, list skipped items as rows (_Électricité · pas ce mois-ci · prévu 68 €_) so the planned column still adds up.
- **Spec:** **spec.** Both sentences come from [month-close.md § Step 1](../design/screens/month-close.md#step-1-toujours-à-valider-only-when-needed) and [09-content.md](../design/09-content.md).
- **Decision:** the one sentence above; skipped items listed as rows in step 2 (C3).

#### C6 · Slows · At compact web width the first step-1 row collapses

![Close step 1, compact web](2026-12-11-visual-hierarchy/web/close-decembre--compact-light.png)

- **Element:** the _Toujours à valider_ rows on the web below 600px.
- **What's wrong:** _Électricité_ keeps both text buttons on its row, so its meta wraps one word per line (_Prévu / le / 10, / à / valider_) and the amount floats in the middle. The next row, with a longer name, drops its buttons to their own line. Two rows of the same list have two layouts.
- **Fix direction:** use Android's layout (buttons on their own line, right-aligned) below 600px, or the trailing-action slot (X8).
- **Spec:** **build.**

#### C7 · Polish · _Reste du mois_ is said twice on the web

- Expanded web shows a section heading _Reste du mois_ and, right under it, the figure's label _Reste du mois_. Keep the label next to the figure and drop the heading, as Android does.

### 2.4 Ahead: year grid (web)

Screenshot: [crops/ahead-year-grid.png](2026-12-11-visual-hierarchy/crops/ahead-year-grid.png).

**3-second test.** _Now:_ a grid of small numbers, two per cell. The current month is clearly marked (yellow header, tinted column: good). _Fin du mois_, the row that answers "how much is left each month", looks like any other row. _Should:_ the eye goes along the _Fin du mois_ row, then down into groups.

#### Y1 · Slows · Group rows, line rows and the result row all look the same

- Group rows (_Logement 848_) differ from their lines only by indent and avatar size. _Fin du mois_ is a plain row at the bottom. In past cells, real over planned differ mostly by slant at 14/12px.
- **Fix direction:** shared total row for group rows (X1). _Fin du mois_ heavier, with a top rule, and sticky. Real figures in ink at `amount.small`, planned at `amount.caption` in pencil, with more space between them.
- **Spec:** **spec** (no row levels defined).

### 2.5 Reports (web)

Screenshot: [web/reports--expanded-light.png](2026-12-11-visual-hierarchy/web/reports--expanded-light.png).

**3-second test.** _Now:_ blue bars (_Entrées_) dominate the chart. The table's columns all carry the same weight. _Should:_ "Did I save money? Yes, about 300 to 560 € a month."

#### R1 · Slows · The answer to the report's question is the least visible series

- The spec says report 1 answers _did I save money?_ In the chart, _Épargné_ is the smallest, darkest bar next to two tall ones, and in the table it's the third of four equal columns.
- **Fix direction:** lead with _Épargné_ (and _Reste du mois_): put them first in the table in a heavier style, and make _Entrées_ and _Dépenses_ neutral in the chart with the savings series as the accent.
- **Spec:** **spec** (it fixes the question but not the emphasis).
- **Decision:** as the fix direction: _Épargné_ and _Reste du mois_ first and heavier in the table; _Entrées_ and _Dépenses_ neutral in the chart, savings the accent.

#### R2 · Polish · Contradictory highlighter rule

- The chart's _déc._ label carries the highlighter. [reports.md](../design/screens/reports.md#content-hierarchy) says "No highlighter on this page", but [02-color.md](../design/02-color.md#the-highlighter-where-its-allowed) allows it on chart month headers. The spec needs to settle which rule wins.
- **Decision:** allowed on the current month in charts, everywhere. The build is already right; `reports.md` changes to match `02-color.md`.

#### R3 · Polish · The thousands separator is there but can't be seen (corrected)

- The first pass said the total under _Dépenses par groupe_ (_2106,43 € sur 1663,48 € prévus_) was missing its separator. That's wrong: the HTML has U+202F (`2 106,43`), and so does the pot meta (`1 800,00 € sur 3 000 €`). What I saw is real, though: at `bodySmall`, after a **1**, the narrow no-break space in the app's font is nearly zero width, so _1 800,00_ reads as _1800,00_ while _3 000_ two words later shows its gap ([crops/separator-after-1.png](2026-12-11-visual-hierarchy/crops/separator-after-1.png)). The Android hero shows the same at display size (_1 062,35 €_ on 6 January, [android/close-janvier-home.png](2026-12-11-visual-hierarchy/android/close-janvier-home.png)). See X3.

### 2.6 Ahead: coming months

Screenshots: [web/ahead--expanded-light.png](2026-12-11-visual-hierarchy/web/ahead--expanded-light.png), [android/ahead-1.png](2026-12-11-visual-hierarchy/android/ahead-1.png).

**3-second test.** Android passes (see the benchmark). The web view doesn't: it's a 12-column table under a hatched chart with no values, and _Marge prévue_ is the fifth row.

#### H1 · Slows · On the web, _Marge prévue_ is buried in the table

- _Revenus_, _Charges_, _Épargne_ and _Dépenses courantes_ come before _Marge prévue_, all at the same size. The chart above has bars with no values or axis. The subtitle _Les mois à venir_ repeats the selected segment.
- **Fix direction:** make _Marge prévue_ the first row, heavy, with the others as indented detail. Add values to the chart bars or remove the chart, since the table carries the same figures. Drop the repeated subtitle.
- **Spec:** **build** ([ahead.md](../design/screens/ahead.md#content-hierarchy): "the margin per month is the figure").

#### H2 · Polish · On Android, unchanging figures repeat on every month

- _Revenus 2 580 €_ and the _Marge prévue_ label repeat on all twelve rows. The months that change (juillet +195 €) are flagged only by a chip. Consider showing only the figures that change from the previous month, or a small difference (_+195 €_) next to the margin.

### 2.7 Add (line picker step)

Screenshots: [android/add-line-pick.png](2026-12-11-visual-hierarchy/android/add-line-pick.png), [web/add--expanded-light.png](2026-12-11-visual-hierarchy/web/add--expanded-light.png).

**3-second test.** Passes: amount at the top, lines to choose from below. Two problems with how the numbers are worded.

![Add line pick](2026-12-11-visual-hierarchy/crops/add-android-line-pick.png)

#### D1 · Slows · Overspend appears as a negative number, and "remaining" is shown nowhere else

- _Sorties −20 €_ breaks the rule that overspend is described in words ([03-typography.md](../design/03-typography.md#money)). The other rows show _reste 13 €_, while Home shows the same budget as _22,00 € sur 35 €_. Moving between Home and Add means translating from one framing to the other.
- **Fix direction:** _20 € de plus que prévu_ for Sorties. Keep _reste_ on the other rows: it answers Add's question (where can this go?).
- **Spec:** **build** (sign rule).
- **Decision:** keep _reste 13 €_; overspend in words. Home keeps _22,00 € sur 35 €_. The two framings are deliberate, so [09-content.md](../design/09-content.md) should say which screen uses which (X7).

#### D2 · Polish · The step title drops the cents

- The title reads _450 €_. Real amounts always show cents: _450,00 €_.

### 2.8 Home

Screenshots: [android/home-1.png](2026-12-11-visual-hierarchy/android/home-1.png) to [home-4.png](2026-12-11-visual-hierarchy/android/home-4.png), [web/home--expanded-light.png](2026-12-11-visual-hierarchy/web/home--expanded-light.png), [android/overspent-home.png](2026-12-11-visual-hierarchy/android/overspent-home.png), [web/overspent-home--expanded-light.png](2026-12-11-visual-hierarchy/web/overspent-home--expanded-light.png).

**3-second test.** Passes: "785,65 € left until 4 janvier, about 30 € a day. One thing to do (180 € transfer)." Findings are about the second half of the page and the overspent state.

#### M1 · Slows · When the hero goes negative, Home doesn't say why

- Overspent (−114,35 €): the hero and its sentence are clear, but the cause (_Hors plan 942,50 €_) is the last row of the side pane (web) or the last row of the page (Android), unstyled.
- **Fix direction:** when the hero is negative, the sentence names the biggest contributor (_dont 900,00 € hors plan le 10 déc._), or links to it.
- **Spec:** **spec** (the overspent hero is specified without a cause).
- **Decision:** name the biggest contributor in the sentence, e.g. _114,35 € de plus que le plan ce mois-ci, dont 900,00 € hors plan_, and make it tappable. The biggest is the largest overspent line, or hors plan if larger; the link opens Activity filtered on it.

#### M2 · Slows · _Valider_ buttons on their own rows break the À venir rhythm

- _Électricité_ and _Provision assurance auto_ each get an extra row with a right-aligned _Valider_ and a large gap, so due items are twice as tall as the others and the eye trips over the gaps.
- **Fix direction:** a trailing action slot (X8), with _Valider_ in the meta line or under the amount, at row height.

#### M3 · Slows · _Hors plan_ floats without a heading

- After À venir there's a big gap, then _Hors plan 42,50 €_ in ink. It reads as one more À venir item, or as stray.
- **Fix direction:** either its own small section heading, or move it to the end of _Dépenses courantes_ as the last row (it's spending, and it counts in the hero).

#### M4 · Polish · The banner wraps to three lines on Android

- _180 € à reprendre de la poche Voyage_ wraps, and _Voir_ takes its own line, pushing the hero down by about 60dp. At 200% font it takes a quarter of the screen ([android/overspent-home-font200.png](2026-12-11-visual-hierarchy/android/overspent-home-font200.png)). Put _Voir_ next to the close button, or make the whole banner the target.

#### M5 · Polish · Four yellows compete on Android

- Month swipe, hero swipe, the dock's selected pill and the Add button's yellow lip are all visible at once. Each is allowed, but together they weaken "yellow means look here". See X6.

#### M6 · Polish · The hero is centered on Android and left-aligned on compact web

- Same component, same width, two alignments. Pick one.

### 2.9 Activity and transaction detail

Screenshots: [android/activity-1.png](2026-12-11-visual-hierarchy/android/activity-1.png) to [activity-3.png](2026-12-11-visual-hierarchy/android/activity-3.png), [web/activity-detail--expanded-light.png](2026-12-11-visual-hierarchy/web/activity-detail--expanded-light.png).

**3-second test.** Passes (benchmark).

![Day header](2026-12-11-visual-hierarchy/crops/activity-android-day-header.png)

#### V1 · Slows · Day header with two totals: the first one is unlabeled

- _Samedi 5 décembre: 780 € 2 580 € entrés_. Only the second number says what it is.
- **Fix direction:** _780,00 € dépensés · 2 580,00 € entrés_, or put income on a second line.

#### V2 · Polish · Android day totals drop the cents

- _64 €_, _780 €_ on Android; _64,00 €_ on the web. Real amounts always show cents (X3).

#### V3 · Polish · Transfers look like expenses

- _Virement vers Voyage 126,40 €_ uses the same ink weight as an expense, and Monday 7 then shows no day total (transfers are excluded, correctly), which looks like a missing total. Give transfers a quieter amount (`onSurfaceVariant`) or the `⇄` treatment, so it's clear they don't count.

#### V4 · Polish · Truncated meta with room to spare

- Web list pane: _Compte coura…_, _Virement vers Éparg…_. Let the meta wrap to a second line before truncating the account name.

### 2.10 Subscriptions

Benchmark. One polish point: _Stockage en ligne_'s amount reads _29,99 € par an (2,50 € par mois)_, which breaks the column of monthly figures. Show _2,50 € par mois_ in the amount column and _29,99 € par an_ as meta.

### 2.11 Setup (Premiers pas)

Added in the second pass. By severity it sits between Accounts and the month close.

Screenshots, web (each at compact and expanded, light and dark): [step 1](2026-12-11-visual-hierarchy/web/setup-start-day--expanded-light.png), step 2 [empty](2026-12-11-visual-hierarchy/web/setup-accounts-empty--expanded-light.png) and [filled](2026-12-11-visual-hierarchy/web/setup-accounts--expanded-light.png), [account sheet](2026-12-11-visual-hierarchy/web/setup-accounts-sheet--compact-light.png), [loan sheet](2026-12-11-visual-hierarchy/web/setup-accounts-loan-sheet--compact-light.png), [validation](2026-12-11-visual-hierarchy/web/setup-accounts-validation--expanded-light.png), [discard dialog](2026-12-11-visual-hierarchy/web/setup-accounts-discard--expanded-light.png), step 3 [empty](2026-12-11-visual-hierarchy/web/setup-pots-empty--compact-light.png), [pot sheet](2026-12-11-visual-hierarchy/web/setup-pots-sheet--compact-light.png) and [filled](2026-12-11-visual-hierarchy/web/setup-pots--expanded-light.png), [step 4](2026-12-11-visual-hierarchy/web/setup-groups--expanded-light.png) and its [group editor](2026-12-11-visual-hierarchy/web/setup-groups-editor--expanded-light.png), step 5 [before any line](2026-12-11-visual-hierarchy/web/setup-lines-start--compact-light.png), [line sheet](2026-12-11-visual-hierarchy/web/setup-lines-sheet--compact-light.png) and [filled](2026-12-11-visual-hierarchy/web/setup-lines--expanded-light.png), step 6 [as it opens](2026-12-11-visual-hierarchy/web/setup-already--expanded-light.png), [with 276,70 €](2026-12-11-visual-hierarchy/web/setup-already-filled--compact-light.png) and [detailed by line](2026-12-11-visual-hierarchy/web/setup-already-detail--expanded-light.png), then the first month: [Home](2026-12-11-visual-hierarchy/web/first-month-home--expanded-light.png), [Plan](2026-12-11-visual-hierarchy/web/first-month-plan--expanded-light.png), [Accounts](2026-12-11-visual-hierarchy/web/first-month-accounts--expanded-light.png), [Activity](2026-12-11-visual-hierarchy/web/first-month-activity--compact-light.png).
Android: [Home before setup ends](2026-12-11-visual-hierarchy/android/setup-resume-home.png), [step 2](2026-12-11-visual-hierarchy/android/setup-accounts.png), [step 3](2026-12-11-visual-hierarchy/android/setup-pots.png), [step 4](2026-12-11-visual-hierarchy/android/setup-groups.png), step 5 [top](2026-12-11-visual-hierarchy/android/setup-lines-1.png) to [bottom](2026-12-11-visual-hierarchy/android/setup-lines-6.png), step 6 [top](2026-12-11-visual-hierarchy/android/setup-already-1.png) and [scrolled](2026-12-11-visual-hierarchy/android/setup-already-2.png).

**3-second test.** _Now:_ steps 1 to 4 pass: one title, one question, one list, one button, and the progress bar's yellow segment says where you are. Steps 5 and 6 are where the setup pays off (the margin, then _Reste à dépenser_), and there the payoff is the weakest thing on screen on the web: at the bottom of a 2 700px page on step 5, and on step 6 smaller than the number you just typed. _Should:_ "My plan leaves **582,35 €** a month" on step 5, and "**785,65 €** left to spend today, the same as my bank says" on step 6, both always in view.

The sums are right: with the example world entered by hand, step 5 shows _Marge prévue en décembre 582,35 €_ (a first month has no rollover), step 6 shows **785,65 €** once 276,70 € is typed, and the first Home opens on the same 785,65 €.

#### S1 · Slows · The previews that reward each step are small, and on the web not in view

![Step 6, web](2026-12-11-visual-hierarchy/web/setup-already-filled--compact-light.png)

- **Element:** _Marge prévue en décembre_ (step 5) and _Reste à dépenser aujourd’hui_ (step 6).
- **What's wrong:** on the web both sit at the end of the content, not pinned. Step 5's margin is below eleven groups, about 2 700px down at expanded width, so you add lines without seeing their effect. On step 6 the result _785,65 €_ is `titleMedium`-sized bold, smaller than the _276,70 €_ in the input above it, so the eye lands on the input, not the result. Android pins both above the buttons (good), but draws step 6's figure in pencil (it reads _1062,35 €_ because of how the Android walk was set up; its style is the point), while the web uses ink and Home, which the preview is meant to match, uses ink at hero size.
- **Fix direction:** pin both previews above the buttons on the web, as Android does (X9). Give step 6's figure `amount.display` in ink on both platforms, with the sentence the spec implies: _C’est ce que l’accueil affichera._
- **Spec:** **spec and build.** [setup.md § Content hierarchy](../design/screens/setup.md#content-hierarchy) calls the preview "the reward" but places it "at the bottom" and gives it no size.
- **Decision:** both previews pinned above the buttons on the web as on Android; step 6's figure `amount.display` in ink on both platforms.

#### S2 · Slows · Android step 6 prints the spoken label as the row text

![Step 6, Android](2026-12-11-visual-hierarchy/android/setup-already-2.png)

- **Element:** the check rows of _Revenus et charges_.
- **What's wrong:** each row reads _Salaire, 2400 euros prévus · 2 400,00 €_. The accessibility label (_Salaire, 2400 euros prévus_) is shown as the visible name, so every amount appears twice, once in words without a separator, and long names wrap (_Titres-restaurant, 180 euros prévus_). The web shows _Salaire · 2 400,00 €_.
- **Fix direction:** show the line name only; keep the label for TalkBack.
- **Spec:** **build.**

#### S3 · Slows · Yearly lines show 0 € on the web and vanish on Android

- **Element:** step 5 rows for lines not due this month: _Assurance auto_ (juillet) and _Stockage en ligne_ (mars).
- **What's wrong:** the web shows them with _0 €_ in the amount column ([web/setup-lines--expanded-light.png](2026-12-11-visual-hierarchy/web/setup-lines--expanded-light.png)), as if they cost nothing. Android leaves them out of the list, so a line you've just saved disappears (_Abonnements_ shows _Téléphone_ and _Netflix_ only, [android/setup-lines-2.png](2026-12-11-visual-hierarchy/android/setup-lines-2.png)).
- **Fix direction:** list them on both platforms, with the yearly amount in pencil and the month as meta: _350 € · en juillet_, without counting them in the month's margin. The same applies to Plan for a month where they're not due.
- **Spec:** **spec** (setup and Plan show "amounts for the chosen month" and say nothing about lines at zero).
- **Decision:** as the fix direction, in Setup step 5 and Plan on both platforms; they count in neither the group total nor the margin.

#### S4 · Slows · Step 5 shows a negative margin as a signed number

- Before any income line, step 5 reads _Marge prévue en décembre −311 €_ ([web/setup-lines-start--compact-light.png](2026-12-11-visual-hierarchy/web/setup-lines-start--compact-light.png)), then _Sans revenu prévu, le reste à dépenser sera négatif._ The rule is overspend in words: _311 € de plus que les revenus prévus_ (X3). Here the note already says it, so the signed figure is the redundant part.
- **Spec:** **build.**

#### S5 · Slows · On compact web, hidden tooltips make pages scroll sideways

- **Element:** the hidden `.pocket-tooltip` of each pencil (edit) button.
- **What's wrong:** the tooltips are laid out while invisible and stick out past the right edge, so a 390px screen gets a 530px-wide page on step 2, 482px on step 6 and 494px on Plan. On a phone the page drags sideways. (Found because the compact captures came out wider than 390px; confirmed by measuring `scrollWidth` with a fresh browser.)
- **Fix direction:** `display: none` (or `position: fixed` with collision handling) while the tooltip is hidden; a quick check across routes would catch others.
- **Spec:** **build.**

#### S6 · Polish · Step 3's real check is the smallest line

- Three large pot tiles (`amount.title` bold) come first; the line that answers the step's question, _Livret A : 6 200,00 €, dont 203,32 € non attribués_, is body text under them. Apply A1's decision here too: Livret A as the header with its balance, the pots nested under it, _Non attribué_ as the last row.

#### S7 · Polish · Loans read like money you have

- Step 2 lists _Prêt auto 3 240,00 €_ and _Prêt étudiant 1 235,00 €_ in the same ink, size and column as _Livret A 6 200,00 €_, with _Reste à payer_ as small meta. Put loans under a small _Prêts_ subheading, or show the amount as _3 240,00 € à rembourser_.

#### S8 · Polish · Meta repeats the name

- _Carte titres-restaurant / Carte titres-restaurant_ and _Compte courant / Compte courant, par défaut_: when the name is the kind's default name, show only what's new (_par défaut_, or nothing).

#### S9 · Polish · _Détailler par ligne_ doesn't connect to the total

- Opening it adds six empty fields (_Courses_, _Carburant_, …) under the 276,70 € total with no link between them: nothing says whether the total is split, replaced or added to. Show _276,70 € à répartir_ counting down, and each line's plan as the placeholder (_sur 155 €_).

#### S10 · Polish · Step 4's checkboxes look disabled on Android

- On Android every checked group is a grey box with a grey label ([android/setup-groups.png](2026-12-11-visual-hierarchy/android/setup-groups.png)); on the web they're brand blue with dark labels. If the boxes are locked because the groups already hold lines, say so (_Utilisé par 2 lignes_); otherwise use the enabled style.

#### S11 · Polish · Punctuation after the schedule icon

- Line meta reads _versé le 5, à valider ⏲ , jusqu’à juin 2027_ (a space before the comma, after the icon) on web step 5 (Voyage, Prêt auto). Plan uses the same row, so check it there too. Move the end month before the status icon, or drop the space.

---

## 3. Cross-screen patterns (fix once)

| #      | Pattern                                                                                                                                                                                            | Seen on                                                                                                                                                                                                               | Fix once in                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **X1** | **No shared "total row".** Group and kind totals use the same size and weight as their parts, often in another column.                                                                             | Plan group headers (P3), month close kind totals (C2), year grid group rows (Y1), Activity day headers                                                                                                                | A **Total row** component and token: label `titleSmall`, amount one step up from the rows it sums (or `amount.body` at weight 600), on the same amount column, optional rule above. Livret A's _Dans ce compte_ + _Non attribué_ is the model.                                                                                                                                                                      |
| **X2** | **Controls placed after the amount.** Chevrons and overflow menus push amounts off their column.                                                                                                   | Plan group headers, Accounts rows (`more_vert` after the balance)                                                                                                                                                     | A row rule in [patterns.md](../design/patterns.md): the amount is always the last element. Controls go before it, or on hover or long press.                                                                                                                                                                                                                                                                        |
| **X3** | **Money formatting misses.** Real amounts without cents, overspend as a negative number, and a thousands separator that's present but invisible after a _1_.                                       | Activity day totals (Android), Add title _450 €_, Add _−20 €_, Setup step 5 _−311 €_ (S4); separator: pot meta _1 800,00 €_, Reports total _2 106,43 €_, Android hero _1 062,35 €_ (R3, corrected)                    | Route every interpolated amount through `formatMoney` with a real or planned flag, including strings built from templates. For the separator, the strings are right (U+202F is there): check U+202F's advance width in the app font on both platforms, and if it's near zero after _1_, widen it (a font feature or a few hundredths of an em of letter-spacing on the separator) rather than switching characters. |
| **X4** | **All-pencil screens have no levels.** When everything is planned, slant and color can't create hierarchy, and size and weight are nearly flat.                                                    | Plan, Ahead (web), year grid future columns                                                                                                                                                                           | Define pencil levels the way ink has them: pencil `amount.display` for the screen's figure, pencil `amount.title` for totals, pencil `amount.body` for lines. Use them on Plan and Ahead.                                                                                                                                                                                                                           |
| **X5** | **Inline add actions in brand blue draw more attention than the data.**                                                                                                                            | Plan (11 × _Ajouter une ligne_), Accounts (_Ajouter un compte_, _Créer une poche_, _Ajouter un prêt_)                                                                                                                 | A quieter "inline add" text-button variant (`onSurfaceVariant` icon and label) for adds inside lists. Brand blue stays for the page's one primary action.                                                                                                                                                                                                                                                           |
| **X6** | **Yellow loses its meaning.** Several yellows per screen. The Reports page breaks its own rule. In dark mode, the selected segment becomes the loudest element.                                    | Home and every Android tab (month swipe, dock pill, Add lip, hero), Reports chart, dark Plan                                                                                                                          | Re-check the highlighter budget per screen in [02-color.md](../design/02-color.md#the-highlighter-where-its-allowed). The Reports contradiction is settled (R2: allowed on the current month). Map the selected segmented button to a tonal container in dark mode.                                                                                                                                                 |
| **X7** | **The same quantity shown in different ways on different screens.**                                                                                                                                | Paid vs remaining payments (loan list vs detail), Plan figures web vs Android (P5), the _Reste à dépenser_ preview in ink (web) vs pencil (Android) in Setup (S1), yearly lines at 0 € (web) vs hidden (Android) (S3) | One framing per quantity, written down in [09-content.md](../design/09-content.md), and one data path for the plan's month amounts. Exception by decision (D1): Add says _reste 13 €_ and Home says _22,00 € sur 35 €_, on purpose; 09-content.md should record which screen uses which.                                                                                                                            |
| **X8** | **Row actions on their own rows.** _Valider_, _Prendre sur une autre ligne_, _C’est fait_ each take a full row with a gap. On compact web the same actions kept inline crush the row instead (C6). | Home À venir, Home spending lines, Accounts pending transfer, month close step 1                                                                                                                                      | A trailing-action slot in the shared row component, at row height.                                                                                                                                                                                                                                                                                                                                                  |
| **X9** | **A computed result is shown after the inputs, out of view.** Forms that compute something put the answer last; Android pins some of them and the web doesn't.                                     | Instalment and set-aside (P12), Setup steps 5 and 6 on the web (S1), the override sheet (P15, no result at all)                                                                                                       | One pattern in [patterns.md](../design/patterns.md): a live result strip pinned above the form's primary button, in the style of the figure it previews (pencil for a plan, ink for _Reste à dépenser_). Android Setup step 5 is the model.                                                                                                                                                                         |

---

## 4. Suggested order of work

1. **Fix web Plan's month amounts (P5).** It's a correctness bug: the two platforms show different margins for the same month. In progress in its own session (branch `fix-web-plan-rollover`).
2. **Quick build fixes, no spec needed:** the tooltip overflow on compact web (S5), Android Setup's spoken label shown as text (S2), the compact close step 1 row (C6), the weekly override label (P15, first half). Each is small and independent.
3. **Change the Plan spec, then build it (P1, P2, P4, P6, P11, P12).** All decided: the receipt-style summary, the list banded by kind with subtotals, one-line groups as one row, quieter add links, amount first in the editor, results pinned above _Enregistrer_. Plan goes from the worst screen to a readable one.
4. **Shared total row and the amounts-last rule (X1, X2).** One component, and it fixes Plan group headers (P3), the month close kind totals (C2), year grid group rows (Y1) and Activity's two-total day header (V1).
5. **Pinned result strip (X9).** One pattern for instalment, set-aside, Setup steps 5 and 6 on the web, and the override sheet (S1, P12, P15).
6. **Quieter inline adds and group containers (X5, P7),** on Plan, Setup step 5 and Accounts.
7. **Month close: the summary reuses step 3's figure (C1), the reconciliation with skipped items and the carry (C3), and one sentence for step 1 (C5).** C3 and C5 are one spec change.
8. **Accounts and Setup step 3: pots nested under their account (A1, S6), then A2.**
9. **Money formatting sweep (X3)**, including the separator's width after _1_. Mechanical. Good to hand to a lane with a test.
10. **Pencil levels for Plan and Ahead (X4, H1)**, then Reports' emphasis (R1), then the overspent sentence on Home (M1).
11. **Polish:** the rest, in any order.

### Spec changes (decided and made)

All decided by the owner on 11 December (the twelve first, then the mixed-kind group, the biggest contributor and C5, then P8, P10, S1, S3, P15, R1 and the one-line group's menu) and written into the design docs the same day. Nothing below is open. The cross-screen patterns other than X9 (X1 to X8) were not put to the owner and are not in the docs.

- [plan.md](../design/screens/plan.md) § Content hierarchy and layouts: _Marge prévue_ leads as a receipt (income, expenses, rule, margin); groups banded by kind with subtotals, the owner's order inside each band, a mixed-kind group with its first line; a one-line group is one row, its group actions in the line editor's ⋮ menu; the editor puts _Montant_ and _Fréquence_ first for an existing line, with _Genre_ collapsed; instalment and set-aside results pinned above _Enregistrer_; the web detail pane's empty state with no line selected (P8); the editor's sentence naming this month's amount (P10); yearly lines shown with their month when not due (S3); the override sheet's pinned result sentence (P15).
- [README.md § Decisions](../design/screens/README.md#decisions) 11: _Ajouter une ligne_ stays in every group, in `onSurfaceVariant`; containers separate groups.
- [accounts.md](../design/screens/accounts.md) § Content hierarchy: one balance style; pots nested under their account with _Non attribué_. [setup.md](../design/screens/setup.md) step 3 follows.
- [month-close.md](../design/screens/month-close.md): the reconciliation at the end of the table, _Hors plan_ with the same row anatomy, skipped items listed as rows, the carry from the previous month as a line; step 1's two sentences replaced by one (C5, with [09-content.md](../design/09-content.md) and [patterns.md § Month close](../design/patterns.md#month-close)): _Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €._
- [reports.md](../design/screens/reports.md): the highlighter is allowed on the current month in charts, matching [02-color.md](../design/02-color.md); _Épargné_ and _Reste du mois_ lead the table, heavier, and savings is the chart's only accent (R1, with [08-data-viz.md](../design/08-data-viz.md) and 02-color.md).
- [home.md](../design/screens/home.md): when the hero is negative, its sentence names the biggest contributor (the largest overspent line, or hors plan if larger) and links to Activity filtered on it.
- [add.md](../design/screens/add.md) and [09-content.md](../design/09-content.md): the line picker keeps _reste_; overspend in words; record that Add and Home frame the budget differently on purpose.
- [setup.md](../design/screens/setup.md): previews pinned above the buttons on both platforms, step 6's figure at `amount.display` in ink (S1); yearly lines not due stay listed in step 5 (S3).
- [patterns.md](../design/patterns.md) and [pocket-components.md](../design/components/pocket-components.md): the pinned result strip (X9, which the P12 decision implies), used by instalment, set-aside, the override sheet and setup steps 5 and 6. A Total row, the amounts-last rule, a trailing-action slot and pencil levels (X1, X2, X8, X4) were not put to the owner and are not in the docs.
