# Finish round: summary (18 Dec)

The visual finish of every screen, web and Android, in regular use: layout, shape, colour and words. Branch `claude/polish-finish-d72e2a` from `main` at `27d77933`. **Not shipped:** nothing merged into `main`, nothing pushed, no deploy, no APK. The owner decides.

- **The matrix:** [matrix.md](matrix.md) lists every screen and condition captured, and the capture conditions that are not defects.
- **The findings:** [findings.md](findings.md) has one row per finding, with its status, cause and crops.
- **Before and after:** [gallery.html](gallery.html) shows the before and after crops per screen. It opens offline.
- **The calls:** every call made without the owner is D16.1–25 in [AUDIT/decisions.md](../decisions.md).

## The owner's three examples

| Example                           | Root cause                                                                                                                                                                                                                                                                     | Fix, everywhere it applied                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activité's bar looks unfinished   | The web bar was a stack of flat rectangles, not the locks' bar. Its parts ended square, _Hors plan_ was a tile with no room for its "…", thin parts vanished, and the empty and future months fell back to a dashed outline. Android drew a different version of the same bar. | D16.1 and D16.3. Both apps now use the locks' slanted cut, with _Hors plan_ last and a 32 px minimum. A thin part shows at least a rounded nub, and a fill near the end is drawn flush with the rounded end. A month to come keeps the filled pocket with an empty pale track and its figure in pencil. Checked by two fresh critics in typical, stress, dark, line-selected, in-out, empty and future months. |
| Square corners among rounded ones | No single cause. It was each part's own fallback: `rounded-none` on an inner fill, a list's first and last rows not rounding to their card, the browser's default focus box and date field, Réglages cards without the kit's surface, and a loan panel's square bottom.        | D16.7, D16.9 and D16.10, plus the kit's surface on every card. A DOM probe counted 691 square surfaces before and 682 after. The rest are the locks' own joins, slants and page-coloured headers, where squares are part of the design. The final critic found no square corner among rounded ones.                                                                                                            |
| Icons touch the pocket's bottom   | The room under a pocket's last row came from the pager's dots. When the dots hid (a line selected, a search, one page), the last row sat on the curve.                                                                                                                         | D16.2: a pocket keeps at least 60 px (60 dp) under its last row, with or without dots, as the Activité lock measures. It applies on every pocket, both apps, and the Comptes total got the same room (FZ-11).                                                                                                                                                                                                  |

## What changed

- **Count:** 136 findings over three looks.
  - The first look (FH, FC, FP, FA, FO and the FW words) found 108.
  - The first fresh critic of the fixed screens (FV) found 14.
  - The final fresh critic (FZ) found 12. Those are in the table below this list, and their statuses are in findings.md.
- **Statuses:** 120 fixed, 10 no change, with the reason (a lock decides it, or the critic misread it), and 6 capture artefacts.
- **The fixes, by theme:**
  - **Pocket and bar shapes:** Activité, Plan, À venir, Clôture and Rapports.
  - **Ink and pencil:** pencil for planned money, ink for real money, the same on both apps (D16.11).
  - **Charts:** no line crosses a label, and the zero line is soft (D16.12).
  - **Split bars:** the labels follow Plan's lock (D16.25).
  - **Long names:** names wrap by words and are never cut, as the locked 200 % zoom specs require.
  - **Browser defaults:** removed (D16.9).
  - **Web Réglages and setup:** rebuilt from the kit's rows (D16.10).
  - **The APK link:** moved to Réglages (D16.4).
  - **Icons:** the locks' icons in the example world, and no dollar sign (D16.6).
  - **Point:** dates on every ticket (D16.19).
  - **Words:** follow 09-content (D16.14, D16.15, D16.18).
- **Fix rounds:** six lanes in round 1, two in round 2 (FV), two in round 3 (FZ), and one lane for the E2E specs. Each ran in its own worktree and was merged here.

## What the method missed, and how it was caught

1. **The critics judged at 1× and accepted the locks' shapes,** so the owner's third example (icons on the pocket's bottom) was not in their findings. My own review against the Activité lock's 60 px measure found it, and it became D16.2 for every pocket.
2. **Lanes fixed one screen and broke a shared part or a lock:**
   - Point's tickets changed Home's tickets.
   - A monthly average replaced Rapports' locked sum.
   - A copy lane widened the range line against 09-content.

   Reviewing each merge against the locks caught these. Each fix was narrowed to its screen (D16.19, D16.21, D16.18).
3. **Truncating long names fixed the look at 1× and broke the locked 200 % zoom specs** (nothing may be cut). The full web E2E run caught it (44 failures). Round 2 brought back wrapping by words.
4. **Round 2's rule of "a label at every value" for Plan's split bar made a staircase.** The final critic read it as unfinished. Round 3 follows the lock exactly (D16.25).
5. **Captures:**
   - The first Android dark set was light, because the script renamed the files but did not switch the theme. It now runs `cmd uimode night yes`.
   - The plan menu's button was renamed, and the capture now finds it by its new name.

   Both were caught by looking at every frame before the critics did.

## Final look (FZ, second fresh critic)

All five main screens pass at a glance on web and Android: Home and Add, Comptes, Plan, Activité and À venir. The critic found no major finding, and nothing on the screens that isn't covered here:

FZ_TABLE

## Deferred, and why each needs the owner

- **The schema for a line's own icon** (D16.24). The legacy server `lines` table has no `icon` column, so a line's icon reaches the server only as its group's. Two server round-trip tests ignore line icons. Adding the column is a schema change and a migration, and that is a shipping decision.
- **Stored icons on existing data.** The example world now uses the locks' icons. A budget created before keeps the icons it stored, such as a document icon on loans and a first-aid box on Coiffeur, as the emulator's data shows (FZ-10). Changing stored data needs the owner's word.
- **Rapports' negative footer** (D16.21). The lock's sum is kept. When that sum is negative, it reads _… € de plus que tes revenus_. The owner may want other words.

## Owner questions

1. Should loans and other existing data move to the locks' icons (a one-off data change), or keep what they stored?
2. Rapports' all-months sum when it is negative: are the words _… € de plus que tes revenus_ right?
3. Should the legacy server get an `icon` column for lines (D16.24), or should line icons stay local-first only?
4. D16.4: the APK link is now only in Réglages on phones. Is that enough?

## Motion report

MOTION_REPORT

## Gate

GATE

## Token cost

COST
