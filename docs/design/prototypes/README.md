# Prototypes

Screens are redesigned as clickable prototypes first, then built. A prototype shows the look and the behaviour the owner approved. This folder is the copy every agent works from: it needs no account and no access to the conversations where it was made.

Nothing here ships: no app may import from this folder, and Biome doesn't check it.

| Prototype | Screen | Open it | See it without a browser | Status |
| --- | --- | --- | --- | --- |
| Home | Accueil | [home/index.html](home/index.html) | [phone 1](home/shots/phone-1.jpg), [phone 2](home/shots/phone-2.jpg), [desktop](home/shots/desktop.jpg) | Locked by the owner on 16 December 2026 |
| Comptes | Comptes | [comptes/index.html](comptes/index.html) | [phone 1](comptes/shots/phone-1.jpg), [phone 2](comptes/shots/phone-2.jpg), [desktop](comptes/shots/desktop.jpg) | Locked by the owner on 16 December 2026 |

**Locked** means: build it as it is, and don't redesign it unless the owner asks. When a screen's doc in [screens/](../screens/) or its spec says something else, the doc wins if it is newer than the lock, because it also covers what the prototype never showed. Report any other disagreement instead of choosing.

Open `index.html` in a browser: no server is needed. The page loads its two fonts from Google, so it looks slightly different offline. Its own text is in English, the prototype inside is in French. The buttons at the top play each situation.

## The owner's rules for every screen

- Keep the deployed month header, dock and sidebar. On scroll the header shrinks and keeps the page's colour. Never a grey bar.
- _Reste à dépenser_ is the forecast, and the app's one headline figure.
- Reuse the parts of the locked screens. No new shape or colour without a strong reason: the first Comptes version was rejected for that.
- Nothing is drawn at the pocket's bottom: no line, stitching or shadow.
- What can be pressed is exactly what is drawn.
- Say a thing once, or when asked. No permanent explanation, no repeated amount.
- Alignment and padding matter. Simplify, but don't remove what is useful.
- No red and no guilt. Planned money is in pencil (slanted), real money in ink.
- Design the next screen as a prototype here before any app code.

## Home: what was locked

| Part | Decision |
| --- | --- |
| Slips | One per thing to do, above the pocket. The front one has its button, the others show their name. First-use tips use the same slips, once |
| Pocket, page 1 | _Reste à dépenser_ in the yellow stroke, then per day and until Sunday, both from the same forecast |
| Pocket, page 2 | One row per account: today's balance, then the one planned for the month's end. Swipe, dots or arrow keys. Both pages have the same height |
| Spending lines | Thick bars in plan order. The colour left is the money left. Amounts appear when a line opens |
| À venir | Tear-off tickets, joined when they fall on the same day |
| Comptes | The main account's path, the other accounts, then the filled pots |
| + | Hold or hover gives _Tester un achat_ |

<a id="comptes"></a>

## Comptes: what was locked

See the [Comptes redesign spec](../../superpowers/specs/2026-12-16-comptes-redesign-design.md) and [differences from the prototype](../../superpowers/specs/2026-12-16-comptes-redesign-design.md#where-the-build-will-differ-from-the-prototype).

| Part | Decision |
| --- | --- |
| Slips | Transfers to confirm, and a warning when the account will go below zero |
| Blue pocket | The current account leads, with its line: solid to today, dotted to the month's end. Drag, tap or arrow keys read any day. The other everyday accounts are plain rows, and their total is at the bottom |
| Épargne | Total in the heading. Compact filled pots in one row: name, amount, goal. Savings in no pot are one line with _Répartir_ |
| Prêts | Home's bars, filling with what is repaid, with the end date. A loan opens in place to try paying more a month |
| Pot page | Amount per month with − and +, its result in words, and _Viser_ the goal in one tap |
| Account page | Balance, when it was last checked, then one list layout for what is coming and for the past |
| Desktop | The list on the left, the detail always open on the right |
| Star | Becomes _Visible à l'accueil_ in the account's menu |

## Change or check one

`index.html` is generated. Edit the parts beside it (`app.js` holds the example data, the wording and the behaviour), then run:

```bash
sh docs/design/prototypes/home/build.sh
```

```bash
sh docs/design/prototypes/comptes/build.sh
```

The checks drive Chrome through the repo's Playwright (`pnpm install` first). Run them with `node` from a scratch folder, because they write their screenshots where they run.

| Check | What it plays |
| --- | --- |
| `home/checks/behaviour.mjs` | Hold and hover on +, the arithmetic, the slips, opening a line, widths from 320 to 1440 px |
| `home/checks/pager.mjs` | Swipe, dots, arrow keys and mouse drag between the pocket's two pages |
| `home/checks/touch-zones.mjs` | What each point of the pocket opens |
| `comptes/checks/behaviour.mjs` | Sums, reading a day, transfers, pots, loans, the warning, menus, widths from 320 to 1440 px |
| `*/checks/shots.mjs` | Screenshots of every state (`d` for dark) |

## Known limits

Checked in Chrome only: no Safari, real phone or screen reader. Figures are the example budget on 10 December, and some of the past is invented (Home's line history from July to October, Comptes' operations in November). Comptes has no archived accounts in the prototype. Loading, offline and large-text states aren't drawn. Trying a bigger loan payment ignores interest, which Pocket doesn't track.

The same two pages are published privately in the owner's Claude account: [Home](https://claude.ai/artifact/LPQXA5viFJGfCnYLpxGAKu), [Comptes](https://claude.ai/artifact/6KiWVg8J9dgeUeMEB4uMMS). The files here are identical to them, so no agent needs those links.
