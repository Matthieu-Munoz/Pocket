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
