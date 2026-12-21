# Decisions

Every significant decision this round made on its own, since the owner asked for full autonomy ("Decide yourself from the design system, codebase patterns and UI/UX best practice; log every significant decision"). Newest last. Each says what, why, and what it means for the owner.

## D1. The locked prototypes win over any redesign

The prototypes in `docs/design/prototypes` are the owner's rulings. Screens are polished toward them, never away from them. A screen without a locked prototype may be redesigned within the design system, and each such redesign is logged here.

## D2. Rapports, Clôture and Point de la semaine are not rebuilt to their locks in this round

The three prototypes were locked on 17 December, but the app still runs their earlier designs on both platforms (map, [app-map.md](app-map.md)). Building them is not polish:

- Clôture needs a closed month to store two amounts (the share between a pot and next month), and Point de la semaine needs _Laisser hors plan_ remembered: both are data model changes, which this round doesn't make (no schema or business-logic change beyond what a UI fix needs).
- Rapports has two questions the owner left open (Android, and a line for surprises), and the README says to ask before building them.
- The motions their locks list were not approved.

So each is a redesign phase of its own, on the owner's word. This round still fixes defects on the screens as they are (functional bugs, accessibility, tokens, overflow, states), without moving them further from the lock. Logged as deferred in [findings.md](findings.md).

## D3. No schema, contract or engine change

Money stays integer cents, figures stay as computed. A finding whose fix needs a schema, route or engine change is deferred with that reason.

## D4. Motions

Motions not yet approved stay as they are unless they are a defect. Every touched UI file gets its motion receipt (`pnpm motion:record`), and the round ends with a Motion report.

## D5. Branch and round name

The work is on `polish-audit`, cut from `main` at `03e204f2`. The swarm scripts call a named round's base `<round>-round` and its lanes `<round>/<lane>`, and git can't hold a branch `polish-audit` beside `polish-audit/<lane>`. So the round is named `polish`, and `refs/heads/polish-round` is a symbolic ref to `polish-audit` for the duration, removed at the end. Nothing is pushed, merged, deployed or published.

## D6. The design system already has one source of truth

`docs/design/tokens.json` (colours generated from `packages/tokens/scripts/palette.ts`) → `packages/tokens` → web CSS and Android theme, checked by `pnpm verify`. The round doesn't create another. It removes values that bypass it (see the token findings) and extends the checks that already exist (`tokens-usage.test.ts`, `kit-literals.test.ts`) only where a fix makes a folder clean, so the drift can't come back.

## D7. Baseline

`pnpm verify` on `03e204f2`, in a clean worktree, passed before any change: E2E 437 passed, 1 skipped. Any failure later is a regression of this round.

## D8. The locks' segment and month colours keep their values, with a contrast exemption

Wave A0 turned the colours the locks draw outside the palette (Plan's bar segments and their future versions, the month bars and levels, the lock's rule) into palette roles, so they come from tokens like everything else. In standard light and dark, `planSegmentSavings` (1.9:1 on the brand surface in light, 2.1:1 in dark), the `…Future` segments, `monthBar`, `monthBarHover` and `rule` are under the 3:1 non-text minimum. They keep the locked values: each segment is a part of a bar whose label and amount are written beside it in text that passes, so the colour carries no meaning alone (10-accessibility, colour independence), and the owner locked these exact colours. High contrast enforces 3:1. `packages/tokens/src/contrast.test.ts` lists the exemption.

## D9. Wave A integration calls

- **Pocket pager `aria-current`.** web-objects changed the pager dots from `aria-current="page"` to `"true"`: they mark the current page of a pager inside one screen, not the current page of the site, so `"true"` is the right token. The one expected value in `home-pages.spec.ts` (web-today's file in Wave B) changed with it; web-today was told.
- **Moved Android owners.** android-kit moved `GroupAvatar`, the confirm dialog and the overflow menu out of `ui/plan` (RC27). The motion catalogue's owners now name the new files (`docs/design/motion/components.json`), and `pnpm motion:build` regenerated the coverage pages.
- **Spoken amounts on Android.** Every TalkBack label that says an amount is built from the cents (`spokenMoney`), never from the shown string. The orchestrator moved the four sites the review found (À venir chart reader, plan history columns, the margin, the board's fallback label).
- **ForecastBar's spoken suffix.** android-kit asked whether amounts such as À venir's margins and Abonnements' prices should be read without _prévus_. They are planned amounts, so they keep _prévus_, as 10-accessibility § Money says. The visual suffix (_/an_, _ / 3 mois_) is not read as is: ForecastBar gets a spoken suffix (_par an_, _tous les 3 mois_). Assigned to android-plan in Wave B.
- **Scrubber name.** The À venir lock names the _Ligne par ligne_ scrubber _Mois affiché_. `OUTLOOK_COPY.linesMonth` now says that, and both apps take it from there (web-money, android-plan; the orchestrator updates the two other E2E specs that name it).
- **Plural guard.** Every hand-written plural and _1er_ rule in `packages/shared` moved to `plural()` and `dayOrdinal()`. The guard keeps two allowances, both whole-sentence variants (`quarantineLine`, _demain_) that its pattern can't tell from a word rule.
- **RC20 scan.** The scan for a raw `e.message` now ignores block comments: `SheetError`'s doc comment named the rule it enforces and tripped it.

## D10. Wave B integration calls

- **MoveMoneySheet's web owner.** Activité's line header and its move dialog went with WT2, so `ui/pocket/move-dialog.tsx` had no importer and was deleted (RC17). Home's _Rattraper_ sheet (`ui/home/cover-sheet.tsx`) is the one place left that moves money between lines, so the motion catalogue names it MoveMoneySheet's web owner. Same motion, same outcome.
- **LineRow's web owner.** Setup step 5 now lists its lines with Plan's bars (WP-10), so `ui/plan/line-row.tsx` and `use-fit-drop.ts` had no importer and were deleted; the catalogue names `ui/plan/plan-bars.tsx`. `line-meta.ts`, used only by tests, is `line-meta.testing.ts`.
- **Setup step 5 with the locked editor.** `setup.md` now says what the editor does in setup: no month scope (an amount changes the line), no tray margin (the step's footer gives the full-month margin), no _Voir tous les abonnements_ link, the group's pre-set kind, and a not-yet-started line saying when it starts. Wave V builds the code side (the web-plan review's two important findings).
- **Zero in Plan's tray.** At 0 the _Dès / seulement_ choice disappears instead of showing a disabled segment (pocket-controls: disabled segments are not used; plan.md: zero skips the month). Kept.
- **The Date sheet on a phone (Add).** Dismissing the sheet (Escape, scrim, _Fermer_) drops a refused day and keeps the chip's day, which is what saves; only _OK_ refuses to close. That is a sheet's cancel, kept.
- **Abonnements from the Android line editor (RC26).** The editor's link dismisses the editor down to the Plan tab (`router.dismissTo`) instead of stacking a second tab navigator over it. Back on Abonnements then goes to Plan's lines, the dock is the only dock, and a row opens its editor again. Device check in Wave V.
- **Rappels rows (AM7).** The evening reminder and Point de la semaine rows keep two 48 dp targets (the time value opens the picker, the rest toggles), so they are taller than _Clôture du mois_. `settings.md` now says so; accessibility wins over equal heights.
- **The week line on an Android line page (AT-02).** _Cette semaine : 0,00 € sur 35 €_ uses the existing pattern _{réel} sur {prévu}_ (09-content § Component copy); no new string.
- **A 350 px breakpoint.** Plan's pick rows, À venir's _Ligne par ligne_ and Comptes' balance all tighten at `max-width: 350px` in their locks. `breakpoint.slim` (350dp, `max-slim:`) replaces the literal and the remap to 300 or 390.
- **Shared copy.** À venir's four web-only strings and Comptes' two Android-only strings moved into `OUTLOOK_COPY` and `ACCOUNTS_COPY`; Wave V switches both apps to them and removes `AHEAD_COPY` once Android stops importing it.
- **Lanes' edits outside their folders,** accepted at integration: web-today's change to Home's cover sheet and two view tests' expected URLs (the `focus=` link shape WT2 requires), web-plan's and android-plan's receipt files, android-plan's `TotalRow` and `kit-focus.test.tsx` edits, web-objects' `home-pages.spec.ts` value. Each was the minimum to keep its checks green, and each was disclosed.

## D11 — After the fresh verification (18 Dec)

- **WP-19 is deferred.** Splitting `plan-screen.tsx` (1 334 lines) into detail/dialogs/actions would change no screen. It would also rewrite the file every Plan fix of this round touched, and that is the riskiest kind of change to land at the end of a round. Do it in a cleanup lane after the merge into `main`, with the Plan E2E as its net.
- **AS-18 is deferred.** The remaining _ExpoUI invalid measurement_ lines come from a library host. They do not change what is drawn (checked on the emulator). Report it upstream.
- **The amount field groups at rest on both apps.** `pocket-components.md` used to say it grouped live; neither app does, and live grouping broke the caret on Android (AS-09).
- **`SUBSCRIPTIONS_COPY.inPlan` takes `day: number | null`.** A bill with no due day is no longer announced _le 1er_.
- **KEYS_COPY's banner strings are removed.** The Home slip takes its 09-content wording from `SLIPS`.
- **Wave W** closes what the verifiers left open (`AUDIT/wave-w.md`). Lane v-e2e fixes the 17 E2E failures of the Wave V verify at the same time.

## D12: The 200 % zoom calls from lane v-e2e (18 Dec)

- **Ligne par ligne under 300 px (200 % zoom).** The chart keeps its 320 px layout and scrolls sideways inside its section. The page itself does not scroll sideways. WCAG 1.4.10 exempts charts from reflow. Stacking each name above its strip would mean rebuilding the scrubber overlay, so that option goes to the owner.
- **The anchored month list has no _Fermer_ from medium up (WS-16).** Escape, a click outside and Back close it, as they do for menus. Below medium it is a sheet and keeps _Fermer_.
- **Compact titles break inside a word only under 300 px** (`max-narrow:wrap-break-word`), and only when the word alone is wider than its room.
- **The forecast total widens its thousands separator** (`wideSeparators`), so _8 245_ doesn't read as _8245_ in proportional figures.

## D13: Wave W integration (18 Dec)

- **AS-10b is only partly fixed.** `bars/` is clean. `objects/` went from 117 raw numbers to 107, and the ratchet is capped at that count. The values left are off-grid sizes taken from the locks (for example gap 7, 11 and 13). Moving them to the nearest token would move the locked layout, so each one needs a named token. That work is deferred to a token pass with the owner.
- **Home's opened line under the dock.** It does not scroll itself into view, because no approved motion scrolls the screen. The list's bottom padding for the dock lets the user scroll to the line's actions, as on web. An approved _reveal above the dock_ (extending `home.lines.open`) is an owner question.
- **New named sizes on web:**
  - Container steps: `object-sm` 15rem, `object-md` 17.5rem, `dock-sm` 12rem, `dock-md` 16rem and `segment-icon`.
  - Amount roles: `amount.step` 20/24, `amount.potGoal` 34/40 and `amount.entryPane` 46/60.
  - `object.sectionTitle` carries ROND 60, as the lock's `.sec h4` does.
  - The only width where a layout moved is about 274 px (840 px window), where the slip row now steps.
- **Text that leaves a scan:**
  - `editor.module.css`'s fluid `clamp()` sizes stay as literals. They are the lock's own, and each is listed with its reason.
  - The web words guard allows four whole-sentence plurals. Moving them to `plural()` is a follow-up.
- **`ui/ahead/layout.ts` is deleted** (no importer left). Android's `ahead-model.ts` is deleted too, and `buildAhead` moved into the test support file.

## D14: The owner's answers to the open questions (18 Dec, after the ship)

The owner answered every open question in `AUDIT/SUMMARY.md` § Limitations. Each one supersedes the deferral it names.

1. **D2 is lifted.** Rapports, Clôture and Point de la semaine are built to their locks. The two data model changes they need are approved, with migrations under the usual rule and a backup at deploy (supersedes D2 and D3 for these screens):
   - Clôture: a closed month stores its two amounts.
   - Point: _Laisser hors plan_ is remembered.
2. **Rapports comes to Android,** opened from Plan as the prototype README proposes.
3. **The surprises line works as locked.** _Prévoir_ on _Achats ponctuels_ creates a line at the monthly average of unplanned spending, and purchases outside the plan count in it. _Reste à dépenser_ therefore starts lower every month.
4. **Home's opened line scrolls above the dock.** This is a new motion extending `home.lines.open`, on web and Android, with a reduced-motion fallback (supersedes the D13 note).
5. **Ligne par ligne stacks under 300 px.** Each name sits above its strip and amount, with no sideways scroll; the scrubber overlay is reworked for it (supersedes D12's first point).
6. **Lines get their own icon** (AM13, RA-07). It is an optional field that defaults to the group's icon, with a picker in the line editor on both apps (supersedes D3 for this field).
7. **_Sans nom, hors plan_ keeps its emoji button** (WT6b). `add.md` is updated, and the row's design must make sense: it should be clear what the emoji is for and what it changes.
8. **Android's off-grid lock values become named lock tokens** with their exact values. There is no visual change, and the `objects/` ratchet ends at 0 (AS-10b, supersedes D13's first point).
9. **Every locked screen's changed motions are approved as in the locks:** Home, Comptes, Plan, Activité, À venir, Rapports, Clôture/Point and Abonnements. They are built on web and Android with reduced-motion fallbacks (supersedes D4 for these motions).

MoveMoneySheet's web owner stays `ui/home/cover-sheet.tsx` (D10): the motion and the outcome are the same.

## D15: Calls made while building D14 (18 Dec, X1 → XV)

The X1 lanes raised questions that are the owner's in principle. The owner asked for no stops, so these follow the existing locks and parts. Each can be reversed in a word.

- **Point's _Non, corriger_ takes a signed amount the same way Comptes does.** Android Comptes already corrects a balance with the _Changer de signe_ key and a signed figure (09-content § Amount field). Point reuses that, not the _Solde négatif_ switch the lane added, so the figure and TalkBack show the sign.
- **The line editor's icon field is _Icône_, and the choice that keeps the group's icon is _Celle du groupe_** (spoken _Celle du groupe, Voiture_). Both go into 09-content.
- **Under 300 px, À venir's month track spans the full width** above the stacked rows. The strip column is about 60 px at 195 px, too narrow for two month captions. This follows D14.5's stacked layout.
- **Clôturer's slip falls to the end before the closed summary replaces the screen.** The approved motion is the slip dropping into the pocket. A route swap that cuts it is a defect, not a design choice.
- **The Rapports e2e figures are checked against the lock's world.** They differ from the lock by novembre's 12 € purchase after the close. If the e2e world is meant to be the lock's, the seed is fixed; if not, the e2e keeps its own figures and says why.
- **WP-19 and AS-18 come back into scope** (supersedes D11 on both): the owner asked for every remaining finding to be fixed. WP-19 is split with the Plan E2E as its net. AS-18 gets the `Refreshable` fix; if the library still logs, its upstream cause is recorded.
- **`home-line-row.tsx` is deleted on web.** x-web-close-point replaced its last user, and no file imports it.
- **Point's _Oui_ gets an _Annuler_ too** (weekly-check-in.md § Slips: every answer can be undone). With no correction written, undoing it brings the balance slip back. _Plus tard_ defers rather than answers, so it has no snackbar.
- **Point's _Ranger dans_ tiles go one a row from the same large-text threshold Clôture uses** (`lock.ratio.twoARowAt`, 1.6). They are the same kind of tile row, so one token serves both.

## D16: The finish round's calls (18 Dec)

The owner asked for a visual finish of every screen with no stops (`AUDIT/finish/`). Where a lock is silent, or looks unfinished at the app's size, these calls follow its evident intent. Each can be reversed in a word.

1. **Activité's pocket bar is finished, not redrawn** (the owner's first example; FA-01–04, FA-08, FA-21). It keeps the locks' slanted cut, which Plan, Clôture and Rapports share. _Hors plan_ is always the last part, after the lines sorted largest first, so the bar never ends on a stub after "…". Every gap is a parallel 3 px strip: inner parts are cut on both sides with the same 4 px slant. The first and last parts keep straight ends rounded 8. _Hors plan_ is the lock's outlined tile (an inset 1.5 px outline that follows its own shape). A part is at least 12 px wide, as in the lock, so small lines stay proportional. It shows its icon only when the icon fits with 6 px each side, whatever its share. In dark mode a part takes the tone of its line's row tile. The same on Android.
2. **A pocket keeps at least 60 px (60 dp) under its last row, dots or not** (the owner's third example). The Activité lock measures 60 px from the last row to the pocket's lowest point. When the pager's dots were hidden (a line selected, search results, a one-page pocket), the last row lost their room and sat on the arc (53.5 px web, about 53 dp Android). Hidden dots now keep their room, in the shared pocket part on both platforms. Nothing is drawn there.
3. **One rule for bar ends at edge values** (FH-01, FH-03, FA-07, FA-17, FP-08). A non-zero fill shows at least a rounded nub. A fill within the slant's width of the end, or at 97 % and more, is drawn flush with the track's rounded end. A chart cap under 4 px is drawn 4 px tall or not at all.
4. **The web phone pages lose their foot link to the APK** (FP-04, FP-10, FC-13, FH-09, FA-15, FO-23). It sat under every list like a browser's default link. On a phone it is offered once, as a row in Réglages next to the reminders sentence; the sidebar and rail keep their item.
5. **Dark mode's "+" and the dock badge keep the brand fill and a white glyph** (FH-02, FC-06), as in the Home lock's dark shot.
6. **The example world uses the locks' icons** (Coiffeur `content_cut`, Prêt auto `directions_car`, Prêt étudiant `school`, Titres-restaurant `restaurant`), and loan tiles show their loan line's icon. **No icon a user can pick shows a dollar sign** (FP-07, FC-12, FH-14, FO-05).
7. **A pot's fill level has a line on Home and none on Comptes and Clôture,** as each lock draws it (FC-05, FO-12, FX-12). Home's lock gives its small pots a 2 px gold line; the bigger pots of Comptes and Clôture only change tone. The first version of this call removed the line on web everywhere, which was wrong for Home.
8. **The web expense's date is a row value in the app's words** (_Aujourd’hui_, _Hier_, _8 déc._) that opens the browser's date picker (FA-10); the browser's own field never shows.
9. **No browser defaults show** (FC-11, FA-14, FH-06, FO-24, FO-28): no check mark in a selected segment (tint only, as locked), focus rings only on `:focus-visible`, no focus box around the amount, setup uses the kit's controls, and links in text use the app's link style.
10. **Web Réglages and setup follow Android's Réglages** (FO-17–19, FO-24–27). They have no lock. Each section is one surface card with the kit's rows and one left edge, one button style per column, and a designed empty state like the locks' `.nil`.
11. **Pencil and ink are the same on both platforms, as locked** (FC-08, FC-16, FA-09, FA-13, FA-19, FP-06, FP-08, FO-13). The big amount is always the pocket's figure (big euros, smaller _,cents €_, no gap before the cents).
12. **A chart's line never crosses a label** (FC-02, FC-03, FH-08, FC-14). The end label moves above the line near the end. Below zero, the zero line is a soft dotted line of the pocket's light role with a small _0 €_. The _aujourd’hui_ chip is centred under its dot.
13. **Split bars keep the lock's labels under their parts** (FP-01, FP-02, FO-01). A label wider than its part wraps by words; if it still doesn't fit, it aligns to the bar's end. Android's dot legend goes.
14. **The words follow the locks and 09-content where a critic asked otherwise:** _Épargné_ in Rapports and _Épargne_ in Clôture, as each lock has it (FW-07). The blocked close keeps _Clôture de [mois]_, as 09-content lists it (FW-26). Point keeps _Tes achats_ and the notification _dépenses_, as 09-content has them (FW-05). Activité's bar stays a full-width split, as locked, not a progress bar (FA-05). The empty month keeps the lock's layout (FA-16).
15. **Point's title is _Point de la semaine_ while it loads too** (FW-13). The loading state used the old _Le point de la semaine_, so the title changed when the screen arrived. The notification keeps _Le point de la semaine_ (09-content).
16. **The finish capture's web world has novembre's rows,** as the Android dev seed has, so Clôture and Rapports show a real past month (FO-02 was the seed, not the screen).
17. **The loan card keeps its "⋮" at the end of its action row, on both apps** (FC-10). The lock shows none, but the menu holds the loan's edit, delete and months ahead, and there is no other way to reach them.
18. **One set of words for what waits to sync** (FW-01). The state is _Hors ligne_. What waits is a _modification_, because in Activité _opération_ means a bank transaction and the queue also holds plan changes. Unsent items read _[n] modification(s) pas encore envoyée(s)_, and _n’a pas pu / n’ont pas pu être envoyée(s)_ after a failure. 09-content is updated to match. The range line keeps its short segments, _hors ligne · 3 en attente_ and _3 non envoyées_, because they sit beside the month at 200 % text.
19. **Point's tickets print a date on every stub and have no tile to À venir, as Point's lock does** (FO-07, FO-08). Home keeps one date per day and its outlined _Voir les mois à venir_ tile, as Home's lock does. The shared part takes `datesEach`, and the tile is drawn only when given `allHref`.
20. **Selected segments lose their check mark, and the check's pop-in goes with it** (FC-11, D16.9). No segment in the locks has a check. The fill and label colour change is unchanged.
21. **Rapports' all-months footer sums what was kept, as the lock does** (FO-16). The lock's behaviour check pins _18 € gardés pour décembre_. A lane's change to a monthly average was reverted. When the sum is negative it reads _62 € de plus que tes revenus_ beside a monthly figure, which is the lock's own wording; that is an owner question.
22. **Android Réglages no longer shows the server address** (FO-21, FW-12). It was a developer line.
23. **Plan's pocket bar and Clôture's strips keep their locks' cut** (D16.1). They are drawn by their own parts, not Activité's, and no critic saw a defect in them.
24. **Lines' own icon reaches the server's legacy tables only as the group's** (a lane's contract note). The domain `Line` has an optional `icon` (D14.6) and the local-first store keeps it, but the legacy server `lines` table has no column for it. Two server round-trip tests now ignore line icons. Adding the column is a schema change, left for the owner's next schema round.
25. **Plan's split bar follows its lock's labels exactly; this replaces 13** (FP-01, FV-01, FZ-01). Keeping every label at every value produced a staircase of label rows under thin parts, which two fresh critics read as unfinished. The lock has one label row of at most two lines. A part under 13 % hides its label, except _Épargne_, and _Marge_ shows only above 14 %, aligned to the end. If two visible labels would still overlap, the lower-priority one hides (_Marge_, then _À date fixe_, _Au fil du mois_, _Épargne_). A part keeps its full name in its accessible name and its tap target.
26. **A name the user typed is never cut with "…" on a screen** (FY-01, FZ-03, FV-08). Lines, pots, accounts, groups and tags wrap by words, even over several lines. This goes past the Comptes lock's two-line clamp on pot names and the old truncation line in 03-typography, because the locked 200 % specs already say nothing may be cut. Choice-list titles, app-bar titles, select values, chips and a chart's reading label keep to one line.
27. **A savings line shows its pot's icon** (FY-04). The order is the line's own icon, then its pot's, then its group's, on every screen, as the locks draw it.
28. **A field's value is set at 500 on both apps** (FY-09), as the locks' forms are. Android used the regular weight.
29. **_Ligne par ligne_'s axis keeps both years, as its lock does** (FY-08). On phones the row runs past the last bar into the empty space under the amounts, so nothing is shortened.
30. **The back slip's label keeps starting at its slip's edge** (FX-01; superseded by 38, the owner's answer). When three slips are stacked, every lock sets the back one with no left padding (`.slip.back:has(+.slip.back)`), so the labels of all three share one column. A critic read it as a missing padding. It is a question for the owner, not a fix.
31. **What ends a row ends on the content column** (FX-04, FX-07, FX-10). The header's action, a pocket's close cross and a text button at the end of a row are drawn up to the column's edge. Their touch target may go past it.
32. **A pot's icon has clear air under it** (the owner's third example). Comptes', Clôture's and the pot page's icons sat 4 and 9 px above the curve, as the locks draw them, and looked stuck to the pot's bottom. The owner's word came after the lock and wins: 12 px on a tile and 16 px on a pot's own page, on both apps. Home's small pots centre their icon and don't change.
33. **"+ Ligne" keeps its 8 px past the column on web phones under 390 px wide.** The other ways are to drop the word _Ligne_ or to cut _Septembre_, and both are worse than 8 px in the page's own margin.
34. **Android's Clôture follows its lock's drawing** (this narrows 23). No critic had seen it, because its link was thought to open Home. Reached through a closed month's figure, it differed from the lock: straight cuts, a dot legend, no highlighter on the total. It now draws Plan's slanted parts and one row of captions, with the total on the highlighter. At large text it keeps the legend, because captions don't fit under the parts.
35. **A caption starts exactly where its part starts** on Android's Plan and Clôture. They were 5 to 7 dp to the right, because the gaps and the parts' least width were left out of the sum.

## D16 (continued): the owner's answers to the finish round (21 Dec)

The owner answered the four questions in AUDIT/finish/SUMMARY.md with "Use your suggestions".

36. **Existing budgets move to the new icons, on their own devices** (the owner's answer 1). The budget is end-to-end encrypted, so no server job can read or change it. A command, `icons.move` (`packages/shared/src/commands/icons.ts`), runs on every device right after the automatic entries (at launch, on foreground and after each pull), on web and Android. It changes:
    - any group, pot or line whose own icon is a retired one: `request_quote` → `account_balance` (D16.6), `local_grocery_store` → `shopping_basket` (AM16);
    - a line named Coiffeur, Titres-restaurant, Prêt auto or Prêt étudiant (any case or spacing) that has no icon of its own, when its group shows another icon and the line was last saved before the 18 Dec ship (2026-12-18T17:35:48Z): it gets the icon the locks give it (`content_cut`, `restaurant`, `directions_car`, `school`).

    It leaves alone every other line, any line saved since the ship, and every icon picked by hand that isn't retired. It writes with the device's real clock, as an edit would, so a later edit wins. Run again, or on a second device, it writes nothing. Undo: pick the icon again in the group, pot or line editor; a retired icon can't be picked again, so getting one back means reverting this command.
37. **Rapports' over-income sentence says what was spent: _62 € dépensés de plus que tes revenus_** (the owner's answer 2). Web and Android share the words (`reports-copy.ts`), and the content list and Rapports' screen spec follow. The locked prototype keeps its first version; its README notes the change.
38. **The far slip's label has 6 px before it, like the slip in front of it** (the owner's answer 4, FX-01; supersedes 30). With three slips stacked, the locks start the far slip's label right at its edge (`.slip.back:has(+.slip.back)`, no left padding). The owner's word came after the lock and wins, as in 32. The far slip keeps its own 6 px, so its label sits 6 px right of the other two. This applies on Home and Comptes (the slip stack, both apps) and on web Clôture, whose far slip Android already padded.
39. **No icon column for lines in the old server tables** (the owner's answer 3; closes 24). There is no migration. The local-first store keeps a line's icon, and the legacy tables are only an old export path.
40. **The two small things the coordinator asked about.**
    - Web À venir's _8 193,21 € de marge d'ici là_ is fine: its thousands space measures 5 px, against 1.5 to 2 px between digits (`moneyInTextParts` widens it, as Android's `widenSeparators` does).
    - Web Comptes' _Provision assurance auto_ car icon does cross its pot's fill line, by about 4 px, because the pot is nearly empty and the icon now sits 12 px up (32). Any fix changes how a pot is drawn (sink the icon below the line, or float it above), so it is left for the owner.
