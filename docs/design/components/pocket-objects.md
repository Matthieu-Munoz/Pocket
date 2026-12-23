# Pocket objects

[Composition rules](../12-composition.md) · [Required motion workflow](../motion/README.md) · [Home, the first screen built with them](../screens/home.md) · [Prototype](../prototypes/README.md)

The parts Home introduced on 16 December 2026, written so other screens can reuse them: the pocket and its pages, the figure, the pace, slips, spending bars, tickets, the account path, level cards, filled pockets, the quiet header and the second action behind Add. [12-composition.md](../12-composition.md) says which part answers which question; this file says how each one is built.

How to read a section:

- Sizes are in dp (Android) and CSS px at 100 % text (web, written in `rem`). Heights that hold text are **minimums**: the part grows with the text.
- Colors are token names. The new ones are in [02-color.md](../02-color.md#object-colors), the sizes in [04-layout.md](../04-layout.md#object-sizes).
- French strings live in `@pocket/shared`; a string written here is the reference for its wording. Examples use [the example data](pocket-components.md#example-data).
- Each section names its motion by its [catalogue](../motion/coverage.md) ID. A movement without an approved ID isn't built.

## Index

| Part                                                      | Answers                                        | Web and Android owner (planned)                        |
| --------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------ |
| [Pocket with pages](#pocket-with-pages)                   | What holds my money this month?                | `ui/objects/pocket-pager` · `ui/objects/Pocket`        |
| [Figure button](#figure-button)                           | How much?                                      | `ui/objects/figure` · `ui/objects/Figure`              |
| [Pace row](#pace-row)                                     | How much a day?                                | `ui/objects/pace-row` · `ui/objects/PaceRow`           |
| [Account rows in the pocket](#account-rows-in-the-pocket) | What is in each account, today and then?       | `ui/objects/pocket-account-row` · `PocketAccountRows`  |
| [Slip](#slip)                                             | What do I have to do? What should I know once? | `ui/objects/slip-stack` · `ui/objects/SlipStack`       |
| [Spending bar](#spending-bar)                             | What is left on each line?                     | `ui/objects/spending-bar` · `ui/objects/SpendingBar`   |
| [Ticket](#ticket)                                         | What falls on which day?                       | `ui/objects/ticket` · `ui/objects/Ticket`              |
| [Account path](#account-path)                             | How does this balance get from today to then?  | `ui/objects/account-path` · `ui/objects/AccountPath`   |
| [Level card](#level-card)                                 | How much of today stays?                       | `ui/objects/level-card` · `ui/objects/LevelCard`       |
| [Filled pocket](#filled-pocket)                           | How far is this pot from its goal?             | `ui/objects/filled-pocket` · `ui/objects/FilledPocket` |
| [Second action](#second-action)                           | What else can this button do?                  | `ui/system/add-button` · `ui/system/AddButton`         |
| [Sheet rows](#sheet-rows)                                 | Where does this figure come from?              | `ui/objects/sheet-rows` · `ui/objects/SheetRows`       |

The quiet header is a change to an existing part: [Top app bars](system-components.md#top-app-bars).

---

## Pocket with pages

**Purpose.** The screen's one container for money: one figure first, and up to a few more pages of the same size behind it.

**Use it when** a screen has one main figure and a second view of the same money that is worth a swipe. **Not when** the second view is a different subject (that is a section), when there are more than three pages, or for a list that can grow: the pocket's height is fixed by its tallest page.

**Anatomy.**

```
   ╭────────────────────────────────╮     slips, behind the mouth (optional)
 ╭─┴────────────────────────────────┴─╮   18 top corners
 │ Reste à dépenser                   │   label 16/22 weight 500, 13 above, 20 from the edge
 │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓╲          │   the figure's stroke starts outside the pocket
 │▓▓ 507,85 €            › ▓▓        │
 │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓╲         │
 │ 19,53 €        78,13 €           › │   the pace row
 │ par jour       jusqu’à dimanche    │
  ╲              ━━  ●               ╱    dots, in the arc
    ╲______________________________╱      42 deep bottom arc
```

- **Shape.** Top corners 18, bottom arc 42 deep, filled with `pocket.brand`. Nothing is drawn on the arc: no line, no stitching, no border, no shadow, and no base. Inside, every text starts 20 from the edge, the slips' text included.
- **Height.** The content's, then 40 under the last row for the arc. With pages, the pocket takes the **tallest page** and keeps it: turning a page never resizes the pocket or moves what is under it.
- **Dots.** One per page, centred in the arc, 44 high: 8 wide, the current one 20 wide. Each dot's target is 40 × 44.
- **Blank blue does nothing** but carry the swipe. Only drawn zones are pressable.

**States.**

| State         | Pocket                                                           | Pages |
| ------------- | ---------------------------------------------------------------- | ----- |
| Current month | `pocket.brand`                                                   | 1–3   |
| Future month  | No fill, 1.5 dashed `pocket.pencilLine` outline, pencil content  | One   |
| Past month    | `pocket.past` (a night-blue pocket), white content               | One   |
| Loading       | `pocket.brand`, with skeleton blocks in `pocket.onBrand` at 12 % | One   |

**Behavior.** Swipe (touch), drag over 50 (mouse), tap a dot, or use the arrow keys on a dot. The page you leave can't be focused or read. The page is not remembered: the pocket opens on its first page.

**Motion.** `home.pocket.turn-the-page`: the whole page follows the finger and lands; the pocket, its dots' place and everything outside hold still. Reduced motion: the page changes at once.

**Accessibility.** The dots are a group named _Pages de la poche_; each is a button, _Comptes, page 2 sur 2_, the current one marked as current. With TalkBack on, the pocket doesn't scroll, only the dots turn the page: TalkBack scrolls what it has read to the end of, and went past the accounts. The page change is announced by its name. At large text both pages grow and the pocket keeps the taller height.

**Platform.** Web: a native scroll-snap row (`scroll-snap-stop: always`), `inert` on the hidden page. Android: a horizontal paged `ScrollView` inside the pocket's clip, as Home's account pages already do; height measured from both pages before the first paint.

**Don't.** Put two pockets on one screen. Put cards inside the pocket. Use the blue of the pocket for a section's background.

---

## Figure button

**Purpose.** The one number the screen exists to answer, on a highlighter stroke you can press.

**Use it** once per screen, for a figure whose calculation is worth reading. **Not for** a second total, a figure with no calculation to open, or a figure of another month (that one has no stroke).

**Anatomy.**

- Type: `amount.hero` at 80 over a 58 line, width 110, round 100, weight 600; cents and `€` at 36, weight 550, on the same baseline, the space before `€` the narrow one. No tracking; digits keep their own width (`pnum`), since a lone figure lines up with nothing. From 1 000 € up: 64 and 30. Under 350 wide: 70 and 31.
- Stroke: `pocket.heroSwipe` behind the whole figure, 17 above and below the digits. It starts **outside** the pocket's left edge and ends 17 after the chevron, with an uneven end and a slight slant: a highlighter that came in from the margin. The digits' left edge stays on the 20 edge.
- A `chevron_right` 24 at 70 % at the end of the stroke says it opens.
- The label above is text, not part of the button.

**States.**

| State    | Label            | Figure                                             | Stroke                                                         | Under it                                                                |
| -------- | ---------------- | -------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Positive | Reste à dépenser | `507,85 €`, `pocket.onHeroSwipe`                   | Yellow                                                         | [Pace row](#pace-row)                                                   |
| Zero     | Reste à dépenser | `0,00 €`, `pocket.onBrand`                         | None; the chevron stays                                        | _Ton plan utilise tout le budget._                                      |
| Short    | **Il manque**    | `52,15 €`, **no minus sign**: the label carries it | Hatched, outlined, in `pocket.onBrand` (no yellow, no red)     | _pour tenir ton plan jusqu’au 4 janvier_, and a slip offers to cover it |
| Future   | Reste prévu      | Pencil, slanted, `pocket.pencil`                   | None, not a button                                             | _18,78 €_ _par jour_, in pencil                                         |
| Past     | Il restait       | White                                              | None; a button only when the month has a close summary to open | Where it went: _Partis dans la poche Voyage_                            |

**Behavior.** Press opens [the calculation](#sheet-rows). The figure moves only when its value changes: logging a purchase that was already planned leaves it still, on purpose.

**Motion.** A change you made settles with the digit roll (`home.balance.local`); a synced one cross-fades (`sync.remote.edit`). Pressing moves the stroke 5 towards the edge it came from (`home.objects.press`).

**Shrink to fit.** Large text applies first, then the size steps down until the stroke fits the pocket. If it still doesn't at the floor, cents go under the euros. Never truncated.

**Accessibility.** One button: _Reste à dépenser, 507 euros 85. Voir le calcul._ Short: _Il manque 52 euros 15. Voir le calcul._ The stroke is decoration. The focus ring is drawn inside the stroke in `pocket.onHeroSwipe`. Digits on yellow 13.3:1.

**Platform.** Android needs a wide, round **and slanted** instance for the pencil state (`PocketHero-Pencil`), built by `pnpm brand` like the others: Android can't slant a static font.

---

## Pace row

**Purpose.** Turns the figure into a day's and a week's worth.

**Anatomy.** Under the stroke, 8 from the pocket's edges, radius 14, at least 44 high. Two columns (1 : 1.2): the amount 23/28 weight 600, its label 14/19 in `pocket.brandPencil`; `chevron_right` at the end. The whole row is one button; its hover and pressed fills show exactly that zone.

**Rules.**

- **Per day** = the figure ÷ the days left, today included, rounded **down** to the cent. **Until Sunday** = the figure × the days left in the week ÷ the days left, rounded down. 507,85 € over 26 days is 19,53 € a day and 78,13 € until Sunday.
- Both come from the same figure as the stroke above, never from another total: following the pace brings you to zero on the last day, spending nothing more brings you to the figure. The row and the figure can't tell two stories.
- When the budget month ends before Sunday or on it, the second column would repeat the figure: only _par jour_ shows. The same on the week's last day. On the month's last day the row isn't there, it would repeat the figure.
- Hidden at zero and below. On a future month: _par jour_ only, in pencil, not a button.

**Opens** _Ton rythme_: the two figures with their number of days, then _Il te resterait le 4 janvier_ at 0 €, at about half the pace and at the pace, as three bars. Half is rounded to the nearest 5 € from 10 € a day, down to the cent below. At the pace it is 0 €: the cents lost to rounding aren't a result.

**Accessibility.** _19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme._

---

## Account rows in the pocket

**Purpose.** The pocket's second page: each everyday account, today and at the end of the month, in one glance.

**Anatomy.** Header line: _Comptes_ as the label, and _aujourd’hui, puis au 4 janv._ at 13 in `pocket.brandPencil` on its right, which says once what the two amounts are. Then up to **three** rows, 53 high at least, 8 from the edges, radius 14: icon 22, name 16 weight 500, today's balance 18/23 weight 600 over the planned one at 14/18 in pencil, chevron 20.

**Rules.**

- Three rows, because the two pages share one height. The main account first, then starred accounts in list order, then the other everyday accounts. More accounts stay in the section below and on Comptes.
- Every amount shows its cents, so the columns line up.
- An account with [its own month](../../spec/02-concepts.md#an-accounts-own-month) that ends on another day writes it: _au 30 déc._ before its planned amount. Same on its card and its path.
- Each row is a button and opens that account's [sheet](#sheet-rows): today, everything still to come, the end. The rows add up exactly.

**Accessibility.** _Compte courant, 1 482 euros 35 aujourd’hui, 1 253 euros 60 prévus au 4 janvier._ At 130 % text the amounts go under the name.

---

## Slip

**Purpose.** One paper slip per thing to do, waiting in the pocket's mouth. Doing it slides the slip in. An empty mouth means nothing is waiting.

**Use it for** a task with one obvious next step (confirm a bill, move money back, weekly check-in, close the month, cover a short month, a sync that failed) and for a first-use tip. **Not for** news, marketing, offline (the header's range line says it), anything without an action, or a fact the screen already shows.

**Anatomy.**

- **Front slip.** `pocket.slip`, top corners 14, 8 inside the pocket's sides, 62 visible above the pocket and 38 hidden behind it. Title 16/21 weight 600, detail 14/19 pencil, then **one** tonal button.
- **Slips behind.** Up to two, each 30 visible, 6 narrower a side than the one in front, `pocket.slipBehind` then `pocket.slipFar`, title only at 14 weight 500. Beyond three, the last one is a count, _et 2 autres_, and opens the list _À faire_.
- **Tip.** The same slip, 20 taller so the sentence can take two lines. Its button is _Compris_.

**Rules.**

- **One slip per thing**, named by its subject, not by a category: _Électricité_, _Reprendre 180 €_, _Point de la semaine_.
- Detail: the amount and when, or what is waiting: _68 € aujourd’hui_, _de la poche Voyage_, _3 dépenses à ranger_.
- Order: what blocks your data (the 12 words, a failed sync, an expired session), a restart to finish, a month that falls short, bills to confirm (late first, then today), a first-use tip, a month to close, the weekly check-in, transfers.
- A tap on a slip behind brings it to the front. A tap on the front slip's text opens its detail, where the second choices live (_Ignorer_, _Plus tard_, _Modifier_). A slip is never swiped away: it can't be lost by accident.
- A slip that asks for an amount opens a sheet with that amount filled in; one that doesn't acts at once and offers _Annuler_ in a snackbar.
- Slips belong to the current month. A past month that isn't closed shows one: closing it.
- A tip shows once per device and never returns. Tips come one after another. What needs the person today stays in front of them, what can wait shows behind, and their order is the order the parts appear on the screen.

**Motion.** `home.slips.put-away`: the front slip goes down behind the pocket, then the next is there. `home.slips.bring-forward`: the chosen slip rises to the front. Reduced motion: no travel.

**Accessibility.** A group named _À faire, 3_. Reading order: front slip first, whatever the drawing order. The button names its object: _Valider Électricité_. After an action, focus goes to the next slip's button, or to the figure if none is left; the snackbar is announced.

**Contrast.** Title on slip 17.1:1 light, 11.1:1 dark; pencil on the slips behind 6.8:1 at least.

**Don't.** Put two buttons on a slip. Colour a slip by urgency. Keep a slip for something already done.

---

## Spending bar

**Purpose.** A budget line as a level: the colour left is the money left.

**Use it for** a line with a plan, in a list where lines compare. **Not for** income, a bill with one payment, a pot ([Filled pocket](#filled-pocket)) or an account ([Level card](#level-card)). [Line progress](pocket-components.md#line-progress) stays the thin bar of dense lists that show _spent_; never mix the two on one screen.

**Anatomy.**

- Full width, 46 high, 7 apart, radius 8. Group icon 22 in ink, 12 from the edge, then the name, 16 weight 550; the word at the end 15 weight 450, pencil.
- **Level**: the group's `fill`, from the start edge, as wide as what is left ÷ the plan; its end is cut at a slant (5), like a highlighter lifted. A full bar is square at the end.
- **Track**: the group's `track`, the same colour nearly washed out.
- **No amount on the closed bar.** The level answers "is there any left?"; opening answers "how much?".

**States.**

| State                                       | Bar                                                                                | Word at the end         |
| ------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------- |
| Some left                                   | Level on track                                                                     | none                    |
| Nothing left                                | Track only                                                                         | none                    |
| Overspent                                   | No colour; ink hatching from the end and a 1.5 outline, ink at 33 % (40 % in dark) | _dépassé_               |
| Weekly line over its week, month still fine | Track only                                                                         | _dépassé cette semaine_ |
| Nothing planned                             | No level, no track, outline only when something was spent                          | none                    |
| _Hors plan_                                 | No level: there is no plan. Transparent, `more_horiz`                              | _3 dépenses_            |
| Future month                                | Full, at 50 %, the name slanted, weight 450, in ink                                | none                    |
| Past month                                  | Its final level                                                                    | _dépassé_ if it was     |

- A weekly line shows the **week**: the smaller of what the week and the month leave, over the week's plan.
- Lines keep the **plan's order** in every state, so a line is always found at the same place.
- The whole bar is a button, its target reaching half the gap above and below (53).

**Open.** The bar opens in place under itself, on `pocket.slip`, one line at a time:

1. The sentence: _Il reste **13 €** jusqu’à dimanche_ and under it _et 90,70 € jusqu’au 4 janvier_; or _Il reste **105 €** sur 150 €_; or _**20 €** de trop, 80 € sur 60 €_. A weekly line over its week only: _**8 €** de trop cette semaine_, _et 40 € jusqu’au 4 janvier_, and no _Rattraper_: the month still holds. The amount is 26/30, the plan in pencil.
2. Six months of what was spent, this one outlined, with its amount above each column and _D’habitude 64 € par mois_. Months Pocket doesn't know aren't drawn, and the sentence waits for three complete months.
3. Actions: _Rattraper_ first when overspent, then _Ajouter_ (opens Add on this line) and _Opérations_. The current month only, as is the chart; _Opérations_ also shows on a past month not closed yet (owner, 23 December 2026).

_Hors plan_ opens on its total and its expenses, each opening its operation, then _Opérations_.

**Motion.** Opening: `home.lines.open`. A level you changed shortens to its new length without passing it: `home.bar.record-spending-against-a-line`.

**Accessibility.** A button that says what the colour says: _Courses, reste 13 euros cette semaine_, _Sorties, 20 euros de trop_, expanded or collapsed. The level against its track is only 1.2:1 in light and 2:1 in dark: it is never the only carrier. The label, the open state and, for overspending, the word and the hatch repeat it, and high contrast adds a 2 ink edge at the level's end. The history is one image with every month in its description.

---

## Ticket

**Purpose.** A dated payment, as something you tear off on its day.

**Use it for** payments and income that fall on a known day and are still to come. **Not for** a spending line (no day), something to confirm today (a [slip](#slip)) or past operations (rows).

**Anatomy.** 134 wide on a phone, 124 where they wrap; radius 12; `pocket.slip`.

- **Stub**, 56 high, in the group's `fill`: the day at 34/40 (wide, round), the weekday abbreviated at 14 beside it, the group's icon at the end.
- **Perforation**: two 5 half-circles in the page colour where the stub meets the body.
- **Body**: the name at 15/19 on up to three lines, the amount at 18/24 in **pencil**, then _automatique_ with `bolt` or _à valider_ with `schedule` at 13.
- Income shows a plus, _+2 400 €_.
- **Same day**: tickets join into one strip, the date on the first, a dashed line between them.
- **Last ticket**: outlined, _Voir les mois à venir_, opens À venir.

**Rules.** By day, then in plan order. Phone: one row that scrolls sideways, the next ticket always showing at the edge. From 840 wide: they wrap, two rows at most, then _Tout afficher (12)_, which shows the rest in place. A ticket in the next calendar month writes it: _2 janv._ Nothing left: the last ticket alone, with _Plus rien à venir avant le 4 janvier_.

**Opens** its sheet: day, amount, account, _automatique_ or _à valider_; then _Valider_ if it is waiting, _Modifier_, _Pas ce mois-ci_. On the web an automatic one starts with _Changer pour ce mois seulement_.

**Motion.** `home.objects.press`. **Accessibility.** A list; each ticket is one button: _Netflix, 13 euros 49, mardi 15, automatique_. On Android, the row answers TalkBack's scroll gestures; the perforation and the dashes are hidden.

---

## Account path

**Purpose.** How one account gets from today's balance to the end of the month.

**Use it for** one account at a time, the one that moves most. **Not for** comparing accounts ([Level card](#level-card)).

On Home’s card the two points today are one step apart, so the starting balance stays visible. On the blue pocket, Comptes aligns both readings with today’s date.

**Home shows** today to the month's end, as one button. The part also takes past days and a day reader, both off by default: Comptes needs them, and its own docs will say how they look. Home passes neither.

**Anatomy.** A card 176 high, radius 16, `pocket.path`, full width: icon and name at the start, the final balance at 30/36 in **pencil** at the end, and under them a step line 112 high over its own tint, in `pocket.pathLine`, 2.5 thick. Two words under it: _aujourd’hui_, _4 janv._ No axis, no grid, no intermediate figure: the sheet has them.

**Rules.**

- It starts at today's real balance and ends **exactly** on the planned one, the same figure as the pocket's second page.
- Dated payments and income drop or rise on their day. What has no day (what's left of the lines, undated items) goes down evenly over the days after today; the last day takes the cents left by rounding. A transfer to make counts tomorrow.
- Today has a real point and, when something lands today or today ends the account’s month, a second point with `real: false`. The second includes today’s and overdue items, and on the last day everything left. Comptes reads them separately by point index.
- If it passes below zero before the end, a zero line appears with the sentence _Sous zéro le 28 décembre_, in ink. No red.
- Steps, not a curve: money moves on a day.

**Accessibility.** One button: _Compte courant, 1 253 euros 60 prévus au 4 janvier_, with _au plus bas 1 180 euros le 28 décembre_ when the lowest day isn't the last. The drawing is hidden. Line on card 5.0:1 light, 6.5:1 dark.

---

## Level card

**Purpose.** For the other accounts: what is planned to stay, out of what is there today.

**Anatomy.** Half width, at least 118 high, radius 16, the group's `container`: icon and name, the planned balance at 24/30 in pencil, then a 12 level at the bottom in the group's `fill`, as wide as planned ÷ today, with the same slanted end as a [spending bar](#spending-bar).

**Rules.** Four cards at most on Home; an odd last one takes the full width. Planned above today (money comes in): the level is full. Planned below zero: no level, the hatch, and the amount with its minus. Savings accounts only when starred.

**Accessibility.** A button: _Titres-resto, 52 euros 80 prévus au 4 janvier, 143 euros 50 aujourd’hui_.

---

## Filled pocket

**Purpose.** A savings pot, as a small pocket filled up to its goal.

**Use it for** pots. **Not for** lines or accounts: only a pot has this shape.

**Anatomy.** Three columns. A pocket 82 × 64 in the pot's `container`, filled from the bottom with its `fill` up to what it holds ÷ its goal, under a 2 surface line in `group.<color>.edge`, drawn above the level, so a full pocket shows none; its icon 24 in the middle. Under it: name 14, amount 17/23 weight 600, then _sur 3 000 €_ or _sans objectif_ at 13.

**Rules.** No goal: full. Goal reached: full, and _objectif atteint_. Empty: no fill, _0 €_. Six at most on Home, in Comptes' order, then _Toutes les poches (9)_. One or two pots keep their column width, from the start edge. The part also takes a second, later level, absent by default and never on Home: Comptes' docs will say how it looks.

**Opens** the pot on Comptes. **Motion** `home.objects.press`. **Accessibility.** A button: _Voyage, 1 800 euros sur 3 000 euros_.

---

## Second action

**Purpose.** What else the Add button can do, for those who look for it: Add's shortcuts.

**Use it** only on Add, for the things it opens besides a new expense: _Revenu_, _Virement_ and _Tester un achat_, top to bottom. **Never** as the only way in: the same actions stay reachable from Add's own screen (_Revenu_, _Virement_), from the keyboard and from TalkBack's actions. Three at most: a fourth is a menu, and Add isn't one.

**Anatomy.** Pills 52 high, radius 14, 8 apart and as wide as the widest, icon (`payments`, `swap_horiz`, `shopping_bag`) 22. The stack stands 20 above Add on a phone (end edges aligned), 22 to the right of it on the rail and in the sidebar, its first pill level with Add. `pocket.object`, text in `primary`; the one under the finger or the mouse fills with `primary`. On a phone the page behind fades to 74 % of its own colour; on a desktop nothing is veiled.

| Input    | Shows them                             | Chooses one                                  | Puts them away      |
| -------- | -------------------------------------- | -------------------------------------------- | ------------------- |
| Touch    | Hold 380 ms, one `LONG_PRESS` tick     | Slide onto it and lift, or lift and tap it   | Tap elsewhere, Back |
| Mouse    | Hover 140 ms                           | Click; the gaps between are part of the zone | Leave for 260 ms    |
| Keyboard | Arrow up on Add (on _Tester un achat_) | Arrow up and down, then Enter                | Escape, back on Add |
| TalkBack | Each is an action in Add's menu        | The same                                     |                     |

The mouse and keyboard rows are the web's. Android answers the hold and TalkBack's actions only: hover, arrow up and Escape need events React Native has turned off.

A plain tap still opens Add on an expense, at once, with no delay. The pills replace Add's tooltip, which said the same word as its label.

**Motion.** `navigation.add.second-action`.

---

## Sheet rows

**Purpose.** The inside of the sheets these parts open: short rows that add up.

**Rules.**

- The sheet has the **name of the thing you pressed**: _D’où vient ton reste_, _Ton rythme_, _Compte courant_, _Netflix_. Two parts never open sheets with the same title.
- Rows are 40 high at least: name, amount, hairline. First and last rows are the start and the end: the name at 16 weight 600, the amount at 22 weight 900 (700 for a row that counts inside the sheet, as in _Ton rythme_).
- Order: what has a day, by day; then transfers to make, whose day is yours; then what has none.
- **They add up exactly.** The last row equals the figure you pressed; a test checks it on every budget it generates.
- Only what isn't zero. _D’où vient ton reste_ starts from the plan's margin and lists only what moved it: _Marge prévue_, _Montants changés pour décembre_, _Reporté de novembre_, _Hors plan_, _Dépassements_, _Écart sur les factures_. Each row opens on its details, and a detail on its line's month or its operation.
- A row that names a payment waiting on its own opens that payment's sheet in its place. At rest it looks like the others.
- What is planned is in pencil, what happened in ink.
- One closing sentence at most, only for what the rows can't say.
- Title at the start, ✕ at the end, no handle. Buttons are **centred** at the foot, `object` size ([Sizes](pocket-controls.md#sizes)).
- A sheet that asks for an amount shows it in `amount.entrySheet` (54/64), centred, and brings **Pocket's own keypad** on a phone: three columns, keys 46 high, 22 weight 500, at the sheet's foot. The first key replaces the amount proposed. The system keyboard never opens for it. From 600 wide, or under 480 high (a turned phone, a page zoomed in), the field takes the real keyboard.
- Options are a `plain` strip ([Segmented buttons](pocket-controls.md#segmented-buttons)).
- The scrim behind it is `scrim` at 47 % (`elevation.scrimOpacityObject`, the locks' `.scrim`), darker than a dialog's 32 %: the sheet is an object lifted off the page.

**Platform.** Web: the native `<dialog>`, at the bottom under 600, 430 wide and centred above. Android: the Compose sheet Home already uses (`InfoSheet`, `FormSheet`).

---

# Added by Comptes

Seven uses of the parts above, from the [Comptes redesign](../../superpowers/specs/2026-12-16-comptes-redesign-design.md) (16 December 2026). No new shape: each one is an option of a part Home owns, or a way to lay out what isn't an object. They follow the same rules, and [accounts.md](../screens/accounts.md) applies all of them.

| Use                                                           | Answers                                               | Web and Android owner (planned)                        |
| ------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ |
| [A pocket with one page](#a-pocket-with-one-page)             | What holds my money, when there is one view of it?    | `ui/objects/pocket-pager` · `ui/objects/PocketPager`   |
| [Account line](#account-line)                                 | How did this balance get here, and where is it going? | `ui/objects/account-line` · `ui/objects/AccountLine`   |
| [Later level](#later-level)                                   | Where will this pot be by its month?                  | `ui/objects/filled-pocket` · `ui/objects/FilledPocket` |
| [Repaid bar](#repaid-bar)                                     | How much of this loan is behind me?                   | `ui/objects/spending-bar` · `ui/objects/SpendingBar`   |
| [Section heading with a total](#section-heading-with-a-total) | How much, all together?                               | `ui/objects/total-heading` · `ui/objects/TotalHeading` |
| [Dated rows](#dated-rows)                                     | What is coming, and what happened?                    | `ui/objects/dated-rows` · `ui/objects/DatedRows`       |
| [Detail page](#detail-page)                                   | Everything about one thing                            | `ui/objects/detail-head` · `ui/objects/DetailHead`     |

## A pocket with one page

**Use it when** a screen has a subject to hold but no second view of it. Same pocket, same arc, same 40 under the last row, same slips behind the mouth.

- **No dots.** Their place takes **one line of text** that concludes what the pocket holds, centred, 14/20: the amount in `pocket.onBrand` weight 600, the words in `pocket.brandPencil`: _**1 665,85 €** en tout_. With nothing to conclude, it stays empty.
- **No yellow stroke.** The stroke is a [figure](#figure-button) with a calculation behind it. A balance is a fact: 48/54 weight 600, round, cents at 26, in white. Yellow marks today on the line instead, so it is still there once.
- A row inside shows one amount when today is all that matters. The planned one under it is Home's choice, not the row's rule.

## Account line

Comptes extends Home’s card [account path](#account-path) with its past, the blue-pocket treatment and a way to read it. It is drawn on the pocket's blue, not on a card.

```
 Compte courant                         ›   name and balance: one button
 1 482,35 €
 ▁▁▔▔▔╲__╱▔▔╲___●                           116 high, edge to edge
                  · · · ·  ·     1 253,60 €  the end, at the line's end
 10 nov.     ▓aujourd’hui▓        4 janv.   axis, 26
```

- **Past:** solid, 2.5, `pocket.onBrand`, over a fade of the same white (30 % to nothing). **Planned:** dotted, 2, `pocket.brandPencil`. The change of stroke says what is real; the two never overlap.
- **Today:** a 14 dot in `pocket.heroSwipe` with a 4 ring of the pocket's blue, and _aujourd’hui_ on the same yellow under it. It is the only yellow on the screen.
- **Scale:** the whole width is the window, from 30 days back to the month's end. The height goes from the lowest to the highest balance, zero included, so a level near the floor means little money. Below zero, a line at zero appears at 45 % white.
- **No past** (an account opened today): the planned part only, 64 high, starting at today.
- No grid, no amounts on the axis: reading a day gives them.

**Reading a day.** The name becomes the day (_Samedi 5 décembre_), the balance becomes that day's (in pencil if it is planned), the axis gives way to what moved: _Salaire +2 400 €, Loyer −780 € et 2 de plus_. A 14 white marker with a soft ring sits on the line. Today's dot stays.

| Input       | Reads                                              | Back to today                              |
| ----------- | -------------------------------------------------- | ------------------------------------------ |
| Touch, drag | After 6 sideways. A vertical move scrolls the page | On release                                 |
| Touch, tap  | That day                                           | Same day again, a press elsewhere, leaving |
| Mouse       | Over the line                                      | On leave                                   |
| Keyboard    | ← → a day, Page a week, Home and End               | Escape, or leaving the line                |
| TalkBack    | Swipe up or down: a day                            | Moving on                                  |

**Rules.** When today has two points, touch and mouse use the nearer height at the shared x. If they coincide, the left and right halves of today’s hit area give the real and planned reading respectively. Keyboard and adjustable actions reach both. Page skips seven calendar days. The text block above the line keeps its height while reading, so nothing moves under the finger. A point is always an amount the app can justify: no smoothing, no trend.

**Motion.** `accounts.line.read-a-day`. **Accessibility.** One slider, its value the day, the balance and the movements. On Android an adjustable element with the increment and decrement actions.

**Use it for** the account a screen is about. **Not for** comparing accounts, a month's spending, or a list: one per screen.

## Later level

A [filled pocket](#filled-pocket) with a second, paler level above the first: where the pot will be by its goal month at the amount set now.

- Colour: 45 % of the pot's `fill` in its `container`. In high contrast, the same area with a 1.5 ink top edge. Drawn behind the real level, only when it is higher.
- Only on the pot's own page, where the amount can be changed. In a list a pot shows what it holds.
- Size on that page: 116 high, its icon 28.
- **Reached:** full. Comptes opts into a small yellow lid above its mouth and _objectif atteint_. Also in the list. It is a state, not a celebration: it doesn't move. The lid defaults off on Home and elsewhere. This is the second yellow the rules allow, because it marks something that just became true, and the words carry it.
- **Motion.** `accounts.pot.change-the-monthly-amount`. **Accessibility.** The level is decoration; the sentence beside the stepper says it: _2 820 euros en juin_.

## Repaid bar

A [spending bar](#spending-bar) whose level is what is **done**, not what is left, with a word at the end.

- Level: what is repaid ÷ the total, in the loan's `fill`. The end carries the last month, _mars 2028_, 15/20 in ink.
- **Spending empties, a debt fills.** Both read the same way: more colour is better. Never put the two kinds in one section.
- Start unknown: outline only, the month still at the end. Paid off: full, _remboursé_.
- Opened, the panel answers "and then?": what is left, a try, its actions.
- **Accessibility.** _Prêt auto, reste 3 240 euros à payer, fini en mars 2028_.

## Section heading with a total

A section's title, its total at the end of the line: 18/24 weight 600 both, 44 high.

- **Carry a total when** the rows under it are the same kind of money, the sum answers a question of its own (_how much have I put aside?_), and no row already shows it.
- **Not when** the sum mixes kinds (savings and debts), when there is one row that shows the amount, or when the screen already has its figure and this would be a second one.
- When the section is about one thing, the heading **is** that thing: its name at 15 in pencil beside the title, a chevron, and the whole line is its button. The thing then has no row of its own.
- The total adds what is under it, to the cent. A test checks it.
- **Accessibility.** The heading says the total: _Épargne, Livret A, 6 200 euros. Ouvrir_.

## Dated rows

One list layout for what is coming and what happened.

| Column | Coming                                        | Past                       |
| ------ | --------------------------------------------- | -------------------------- |
| Day    | 76 wide, 14, pencil: _aujourd’hui_, _12 déc._ | The same: _hier_, _5 déc._ |
| Name   | 16, up to two lines                           | The same                   |
| Amount | Signed, **pencil**, slanted                   | Signed, **ink**            |

- The day shows once for rows that share it; they sit closer together, with no line between them.
- 42 high at least, a hairline between days.
- Coming goes forward from today, and what has no day comes last, without one. Past goes back from today, ten rows, then _Voir tout_.
- The heading of what is coming carries where it ends: _D’ici au 4 janvier_ … _1 253,60 €_, and the rows add up to it.
- A past row opens its operation. A coming row isn't a button: what can be done about it is a [slip](#slip), or in Plan.
- **Not for** a long, filtered history: that is Activité, with its own rows.

## Detail page

What the page of one thing looks like, in this order:

1. **Header:** back, the name, a menu. On a wide screen, the name and the menu head the pane.
2. **Its figure, in its own shape:** an account's balance at 48/54 (36/44 in a pane); a pot as a large filled pocket beside its amount. One small fact under it at most (_vérifié le 29 nov._, _sur 3 000 €_).
3. **What you can change or do:** one tonal button, one text button. A setting whose effect shows in the figure is changed right here, with its result in words, and is saved by a button that names the new value (_Garder 230 €_).
4. **What it is made of**, if anything.
5. **What is coming, then what happened:** [dated rows](#dated-rows).

Everything else is in the menu. Nothing is repeated from the list that led here, except the figure.
