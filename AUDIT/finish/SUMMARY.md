# Finish round: summary (18 Dec)

The visual finish of every screen on web and Android, in regular use: layout, shape, colour and words. The branch is `claude/polish-finish-d72e2a`, cut from `main` at `27d77933`. **The round shipped on 18 December** at the owner's word. Its leftovers were fixed and shipped the same day (see [Shipped](#shipped)).

- [matrix.md](matrix.md): every screen and state captured, and the capture conditions that are not defects.
- [findings.md](findings.md): one row per finding, with its status, cause and crops.
- [gallery.html](gallery.html): before and after crops per screen. It opens offline and starts with your three examples.
- [AUDIT/decisions.md](../decisions.md), D16.1 to D16.35: every call made without the owner.

## The owner's three examples

### 1. Activité's "progress bar" looks strange or unfinished

Four faults added up (FA-01 to FA-04):

- A small stub with no icon came after the "…" tile, so the bar never seemed to end.
- The outline of "…" broke where the tile's slant started.
- Each part had one straight side and one slanted side, so the gaps were wedges, not even strips.
- Small lines were all forced to one width and looked like piano keys.

The bar now follows its lock on both apps (D16.1): lines from largest to smallest, _Hors plan_ last, even 3 px gaps, and one rule for when an icon shows. A month to come shows an empty track, not a dashed outline (FV-04).

### 2. Square corners where everything around is rounded

There was no single cause. Each part had its own fallback:

- Bar fills ended in a slanted wedge near 0 % and 100 % (D16.3).
- The browser's focus box showed around an amount and a loan tile (D16.9).
- Chart caps were shorter than their own rounding (D16.3).
- Android's legend swatches were tiny sharp squares.
- Web Réglages and setup used plain form controls instead of the kit's cards (D16.10).

Squares still exist where the locks join two parts, such as an opened line and its panel. The last critics looked for this and found none out of place.

### 3. Icons touch the pocket's bottom edge

There were two causes, and the one you most likely meant was the last thing fixed:

- **The savings pots.** On Comptes, on Clôture and on a pot's own page, the icon sat 4 or 9 px above the curve. That is how the locks draw it, so every critic passed it. Your remark came after the locks, so it wins: the icon now has 12 px of room on a tile and 16 px on the pot's page, on both apps (D16.32). Home's small pots centre their icon and didn't change.
- **The blue pocket.** The room under its last row came from the page dots. When the dots were hidden (a line selected, a search, a one-page pocket), the room went too. A pocket now keeps at least 60 px (60 dp) under its last row (D16.2). Nothing is drawn there.

## What changed

There are 183 findings: 122 from the first look at every screen, and 61 from five later looks at the fixed main screens.

| Status           | Count | Meaning                                                                 |
| ---------------- | ----- | ----------------------------------------------------------------------- |
| Fixed            | 163   | Changed on the branch                                                   |
| No change        | 12    | The lock or 09-content asks for what the critic saw, or old stored data |
| Capture artefact | 8     | The screenshot was wrong, not the screen                                |

Besides the three examples, these are the changes you will notice:

- **Names are never cut with "…"** on the main screens. They wrap by words (D16.26).
- **Planned money is in pencil and real money in ink** the same way on both apps (D16.11).
- **Plan's bar labels follow the lock:** one row, and a part too thin for its label hides it (D16.25).
- **Icons:** a savings line shows its pot's icon (D16.27), and no icon a user can pick shows a dollar sign (D16.6).
- **Charts:** no line crosses a label (D16.12).
- **Web Réglages and setup** use the same cards and rows as Android (D16.10).
- **The Android app link** left the foot of every web phone page. It is now a row in Réglages (D16.4).
- **Words:** one set for what waits to sync, and one title for Point (D16.15, D16.18).

Two app bugs surfaced while fixing the end-to-end tests, and both are fixed:

- **Signing out could skip its warning.** Just after Réglages loaded on web, "Se déconnecter" could be pressed before the app had counted the unsent changes. It said nothing was waiting, and sent nothing. The button now waits for the count.
- **The loan's "⋮" wrapped to a second line** on a 360 px wide screen.

## What the method missed, and what caught it

1. **The owner's third example was never in a critic's findings.** They judged against the locks, and the lock itself draws the pots' icons close to the curve. Measuring found the blue pocket's part of it. The pots' part was only found at the very end, by rereading the owner's words next to the screens.
2. **Fixes to shared parts broke locked screens.** Point's ticket change altered Home's tickets, and a monthly average replaced Rapports' locked sum. Reviewing each merge against the locks caught both.
3. **Cutting long names looked tidy and broke a locked rule.** The 200 % zoom tests caught most of it on web (the first full end-to-end run had 44 failures). Android has no such test, so a two-line clamp added there in round 2 was only caught by the third critic.
4. **The first rule for Plan's labels made a staircase.** The second critic caught it, and the lock's own rule replaced it.
5. **The first Android dark captures were in light mode.** The script named the files dark without switching the theme.
6. **Unit runs left out `packages/db`,** so a test broken by the new example icons only failed at the final gate.

## The last looks

Five fresh critics looked at the fixed main screens, one after another. Major findings per look: 1, 0, 1, 3, then 0. One of the three in the fourth look is what the locks draw (question 4). The rest are fixed.

The closing critic passed every main screen on web and Android at a glance, and found 5 minor and 6 polish points. Two were faults of the screenshots, checked again on the final build. The other nine were left over then, and are fixed now. The pots' icons were raised after that look, then checked on new captures of both apps.

## The leftovers

All nine findings left by the closing look are fixed (FL-01 to FL-04 and FL-07 to FL-11 in [findings.md](findings.md)), and so is the size of Clôture's pot amount (34 px, as the lock). One point stays as it is: on web phones under 390 px wide, "+ Ligne" ends 8 px past the column (D16.33).

**Clôture on Android had never been looked at.** It can be reached after all, through a closed month's figure on Home. It had four faults, all fixed:

- **A late purchase with no name read ", 12 €, ajoutée le…".** It now says _Hors plan_, as web does. This was a bug, and it has a test.
- The bar's parts had straight ends and a dot legend. They now have the lock's slanted ends and captions (D16.34).
- The total was not on the highlighter.
- The pot's amount was 22 sp, where the pot's own page uses 34.

The bar's captions, on Plan too, sat 5 to 7 dp to the right of their parts. They now start where their part starts (D16.35).

**Not captured:** the empty states of Home, Comptes and Plan on Android, and the steps that close a month on Android (the test budget has no month left to close).

## Deferred, because each needs the owner

- **A line's own icon on the old server tables** (D16.24). The `lines` table has no icon column, so only the group's icon reaches it. The apps are not affected. Adding the column is a migration.
- **Icons already stored in existing budgets** (FZ-10). The example budget now uses the locks' icons, but a budget created earlier keeps what it stored.

## Questions for the owner

1. Should existing budgets move to the new icons, or keep the ones they have?
2. In Rapports, when the total kept is negative, it reads _62 € de plus que tes revenus_. Is that the wording you want?
3. Should the old server tables get an icon column for lines?
4. When three slips are stacked, the back one's label starts right at the slip's edge (FX-01). Every lock draws it that way, so it stays (D16.30). Do you want room there?

**Answered 21 Dec: "Use your suggestions".** 1: yes, moved on devices by `icons.move` (D16.36). 2: _62 € dépensés de plus que tes revenus_ (D16.37). 3: no column (D16.39). 4: yes, 6 px before the far slip's label (D16.38). Shipped 21 Dec (see [Shipped](#shipped)). Still open: the car icon crossing a nearly empty pot's fill line on web Comptes (D16.40).

## Motion report

- **Motion added, retimed or removed:** none, with one exception. The check mark in a selected segment is gone because no lock has one, and its pop-in went with it (D16.20).
- **Decisions:** `reuse` for the segmented buttons on both apps, `unchanged` for every other affected file. The IDs are in the receipts in `docs/design/motion/coverage/surfaces.json`.
- **Checks:** `pnpm motion:impact --base 27d77933`, then a receipt for every listed file. `pnpm motion:check` and `pnpm motion:test` pass.
- **Visual evidence:** still captures only, on web (390 and 1440) and the Android emulator, light and dark.
- **Gaps:** no recording of movement on a device. Files with no motion ID of their own were recorded under a related one.

## Shipped

The first two on 18 December, the owner's answers on 21 December; none had a migration. The deploy takes its backup before it changes anything.

| What                | Web        | Backup                          | APK version code |
| ------------------- | ---------- | ------------------------------- | ---------------- |
| The round           | `bb828277` | `pocket-20261218-173548.sql.gz` | 2787             |
| The leftovers       | `5ea91a46` | `pocket-20261218-191618.sql.gz` | 2793             |
| The owner's answers | `d1d1efbd` | `pocket-20261221-090814.sql.gz` | 2800             |

The health check, the public pages and the published file hashes pass on the second one.

## Gate

The full gate ran on each of the two commits, in a clean worktree with the emulator off. Only documents were written after the second one.

| Check                                       | `bb828277`, shipped    | `500ffc64`, the leftovers |
| ------------------------------------------- | ---------------------- | ------------------------- |
| `pnpm verify --docker`                      | pass, 599 s            | pass, 586 s               |
| Web end-to-end tests (part of verify)       | 530 passed, 56 skipped | 530 passed, 56 skipped    |
| Units, Android bundle, Docker images (part) | pass                   | pass                      |
| `pnpm motion:check` and `pnpm motion:test`  | pass                   | pass                      |

54 of the skipped tests are the screenshot specs, which only run on demand.

The leftovers needed three more runs before that pass. Each found something in a test, not in the app:

- A new test used a type it didn't import.
- `spending-bar-reveal.wiring.test.ts` failed once under load. It waited 100 ms by the clock and expected no scroll yet. That check is gone, because the same test already times the scroll from the press.
- `ahead.spec.ts` compared the month frame's style as text. It now measures that the frame sits on its bar, for the first and the last month.

## Token cost

About 59 million weighted tokens, where input counts 1, a cache write 1.25, a cache read 0.1 and output 5.

| Part                               | Cache reads | Output | Weighted |
| ---------------------------------- | ----------- | ------ | -------- |
| Coordinator (Opus 5.5)             | 118.5 M     | 0.32 M | 15.1 M   |
| Opus 5.5 lanes and critics         | 226.8 M     | 1.08 M | 33.7 M   |
| Sonnet 5.5 agents                  | 63.0 M      | 0.28 M | 10.2 M   |
| **Total**, 28 subagent transcripts | 408.3 M     | 1.69 M | 59.0 M   |
