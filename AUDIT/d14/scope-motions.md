# D14 scope: motions

Read-only scoping brief from 18 Dec (fresh agent). Check against the code before relying on a line.

BRIEF: motions (D14 items 9 and 4). Scope is read-only. Every catalogue ID below was checked in docs/design/motion/interactions/*.json. When an entry has no `status` of its own, it takes the status of its specimen, and every specimen involved here is `approved`.

## 1. Where each locked screen stands

**Already approved and built, no catalogue work needed (only device evidence is missing):**

- **Home** (16 Dec):
  - `home.pocket.turn-the-page` (replaces the retired `home.accounts.swipe`)
  - `navigation.header.keep-the-page-colour` (replaces the retired `navigation.header.scroll-under-a-top-bar-and-back`)
  - `navigation.add.second-action` (hold +)
  - `home.slips.put-away` / `home.slips.bring-forward`
  - `home.objects.press`
  - `home.lines.open`
  - All are approved, web and Android are `custom`, implementation is `partial`.
- **Comptes** (16 Dec): `accounts.ink.cest-fait` (slip), `accounts.loan.open-in-place`, `accounts.line.read-a-day`, `accounts.pot.change-the-monthly-amount`. All approved, partial on both platforms. `accounts.detail.open-an-account-savings-pocket-or-loan` is approved through its specimen, unverified.
- **Plan** (17 Dec, per docs/design/motion/references/plan-redesign.md:7):
  - The `context` text already describes the locked behaviour for `plan.detail.select-a-line-or-single-line-group`, `plan.save.save-a-line-or-group` (450 ms, fading outline) and `plan.radio.change-this-month-or-all-months` (two buttons).
  - `plan.margin.preview` is approved: web custom, Android n/a. It is desktop only.
  - All of these are unverified.
- **Activité** (17 Dec, references/activity-redesign.md): `activity.pocket.filter`, `activity.transaction.edit` and `activity.detail.inspect-a-transaction` are approved and unverified.
- **À venir + Abonnements** (references/outlook-redesign.md): `ahead.pocket.read`, `ahead.lines.read`, `ahead.detail.open-a-coming-month`, `ahead.detail.open-a-subscription` and `ahead.amount.change-a-subscription` are approved and built on both platforms, unverified.

**The real gaps: changed in the lock, never described in the catalogue**

| Screen        | Change in the lock                                      | Catalogue ID                                                                          | Catalogue now                                                                          | Web                                                           | Android   |
| ------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------- |
| Rapports      | The figure follows the finger and the other months fade | `reports.chart.select-a-month`                                                        | specimen `chart`; android `n/a`; no context or reduced                                 | partial, old chart (apps/web/src/ui/reports/report-motion.ts) | none      |
| Rapports      | Bars slide to the length of the month being read        | `reports.month.change-the-breakdown-month`                                            | specimen `month`; android n/a                                                          | partial, old                                                  | none      |
| Rapports      | A bar opens in place instead of going to Activité       | `reports.detail.choose-a-group-bar-or-hors-plan`                                      | specimen `detail`; context still says "Carry the selected report filter into Activity" | not built                                                     | none      |
| Clôture       | A slip drops in and the pocket moves up                 | `close.step.continue-or-return-through-the-review`                                    | specimen `step` (step slide); no context                                               | not built (old stepper)                                       | not built |
| Clôture/Point | The yellow stroke closes the pocket                     | `close.close.cloturer-the-budget-month`, `check-in.finish.terminer-the-weekly-review` | specimens `close` and `finish`; partial, old mark/exit                                 | old                                                           | old       |
| Clôture       | Pot levels move as the choice changes                   | `close.radio.choose-what-happens-to-the-leftover`                                     | specimen `radio`; owner is radio-group                                                 | not built                                                     | not built |
| Point         | What can be spent counts up when a purchase gets a line | `check-in.chip.assign-a-line-to-an-unplanned-transaction`                             | specimen `chip`                                                                        | not built                                                     | not built |

These are also the only screens whose prototype README text is still stale:

- docs/design/prototypes/README.md line 82 (Plan) says "Get that decision before building them", although Plan's motions were approved on 17 Dec.
- Line 175 (Rapports) and line 232 (Clôture/Point) say the same.
- Lines 160-163 still list the Android and surprises questions as open.

## 2. How to mark the changes approved (catalogue)

Follow .agents/skills/pocket-motion-authoring and docs/design/motion/README.md.

1. Edit the canonical inputs only:
   - docs/design/motion/interactions/reports.json
   - docs/design/motion/interactions/close.json
   - docs/design/motion/interactions/check-in.json
   - docs/design/motion/interactions/home.json
   - Never edit the generated coverage.md, chapter 06 or motion-library.html.
2. For each entry:
   - Set `"status": "approved"` explicitly. Today the status is only inherited; an explicit value makes the owner decision visible, as the Comptes and Home entries do.
   - Rewrite `outcome` and `context` to describe the locked behaviour, and fill `reduced` ("immediate final values…"), `access`, `interrupt` and `owners` (web/android paths).
   - Keep `implementation` at `unverified` or `partial`, with a `gap` noting the D14 approval of 18 Dec 2026 and the device checks still owed.
3. Rapports on Android (D14 item 2): change `android` from `n/a` to `custom` on all six `reports.*` entries (the three above plus `reports.chart.open-the-report`, `reports.chart.hover-or-focus-a-month` and `reports.segment.switch-between-six-and-twelve-months`). Add `"android": "unverified"` to `implementation`.
   - `reports.segment.*` should be retired: the lock replaces 6/12 months with the single control. Retire it with a `gap` and a `replacement` pointing to `reports.chart.select-a-month`.
4. Pick the specimen (`preview`) for each changed entry, reusing approved specimens where possible:
   - `reports.chart.select-a-month` → `readMonth` (the same reader as À venir; Abonnements already shares it)
   - `reports.month.change-the-breakdown-month` → `bar`
   - `reports.detail.*` → `lineOpen`
   - `close.step.*` → `slip`
   - `close.radio.*` → `laterLevel`
   - `check-in.chip.*` → `balance` or `amount`
   - For the "yellow stroke closes the pocket" change (`close.close.*` / `check-in.finish.*`), no specimen matches. Add a new specimen (e.g. `pocketClose`) in specimens/completion-recovery.json with `status: approved` (D14 is the recorded decision). Add an offline renderer in docs/design/motion/preview/examples/index.js and add its name to the runtime list (preview/runtime.js:682).
5. Record the decision in a reference note. Create a new docs/design/motion/references/reports-close-redesign.md modelled on activity-redesign.md, plus a line in docs/design/01-direction.md's decisions log. Update prototypes/README.md lines 82, 160-163, 175 and 232 to say approved, with a link.
6. Then run:
   - `pnpm motion:build && pnpm motion:check && pnpm motion:test`
   - `pnpm motion:record --decision extend|reuse --ids … -- <files>` for every UI file touched
   - `pnpm motion:impact --base polish-round --require-evidence`
   - Commit the regenerated outputs with their inputs, then run `graphify update`.

## 3. What each platform must build

These motions depend on the D14 item 1 and 2 screen rebuilds. The motion lane should land inside or after those lanes, never on the old screens.

**Rapports**

- Web: apps/web/src/ui/reports/{reports.tsx, reports-content.tsx, report-motion.ts}.
  - Replace range-buttons.tsx (6/12) with the readMonth reader. Reuse the reader from apps/web/src/ui/ahead/forecast.tsx (`ahead.pocket.read`).
  - Count the figure; bars animate width on the standard spatial curve.
  - Open the bar in place with the `.obj-panel` treatment (apps/web/src/ui/objects/objects.css:320 and :731).
- Android: new apps/mobile/src/ui/reports/ (none exists), opened from Plan. Reuse the reader from ui/ahead/Forecast.tsx, `SpendingBar`/`Unfold` and `SlantedLevel`.
- Tests: reports.test.tsx (web), a new ReportsScreen.test.tsx with a reduced-motion mock (pattern: SpendingBar.test.tsx mocks ../system/useReducedMotion), and e2e reports.spec.ts.

**Clôture / Point**

- Web: apps/web/src/ui/close/{close-screen.tsx, leftover-choice.tsx} and apps/web/src/ui/checkin/checkin-screen.tsx.
- Android: apps/mobile/src/ui/close/{CloseScreen.tsx, CloseParts.tsx} and apps/mobile/src/ui/checkin/{CheckInScreen.tsx, CheckInParts.tsx}.
- Reuse:
  - Home's slip stack (`home.slips.put-away`) for the slip that drops in
  - the pot `laterLevel` (`accounts.pot.change-the-monthly-amount`) for the leftover pots
  - the digit roll in `home.balance.local` for _Reste à dépenser_ counting up
- New: the stroke-closing animation, on both platforms.
- Reduced motion: everything goes straight to its final state.

**Data contracts:** none for the motions themselves. The closed-month amounts and the remembered _Laisser hors plan_ are D14 item 1 (zod in packages/shared; migration per CLAUDE.md), owned by the screen lanes.

## 4. The new Home reveal (D14 item 4, extending `home.lines.open`)

**Catalogue.** Add a new entry rather than editing the existing one, because the outcome differs (the screen moves):

- `home.lines.reveal` (or `home.lines.open-above-the-dock`): preview `lineOpen`, status approved, web and Android `custom`.
- Context: "When the opened line's panel would end under the floating dock, the page scrolls by the overrun plus space.4 so its actions clear the dock. It never scrolls the bar's top above the view, never scrolls back up, does nothing on closing, and does nothing when there is no dock (web medium+)."
- reduced: the scroll happens at once.
- interrupt: "Opening another line while one above is still closing measures the settled layout."
- Add a cross-link in the `home.lines.open` context. Update docs/design/screens/home.md and AUDIT/decisions.md (D13's note is superseded).

**Android.** The code existed and was removed in commit 512c7500; restore it from `git show 512c7500^`:

- apps/mobile/src/ui/system/reveal.ts (pure `revealBy`) and reveal.test.ts
- `useRevealAboveDock` in apps/mobile/src/ui/system/screen-scroll.ts. It uses `ScreenScrollContext` (`scroller`, `scrollY`, `bottomPadding`), which still exists and is provided in Screen.tsx:239.
- The `onOpened(height)` prop on apps/mobile/src/ui/objects/Unfold.tsx, called once per tapped opening and never for a line drawn open.
- `Bar` in apps/mobile/src/ui/objects/SpendingBar.tsx: a ref plus the bar height from onLayout, calling `reveal(line.current, barHeight + height)`.

Fix the reason it was dropped: it "scrolled too far when the line above was still closing". `measureInWindow` reads the top while the panel above is still collapsing.

- Fix: in `SpendingBars`, when `open` moves from an index above to one below, pass the closing panel's height (Unfold's `tall`) as an offset and subtract it from `top`. Alternatively, measure after the closing spring settles (`OUT_MS`), but that is late.
- Make it opt-in (`reveal` prop on SpendingBars, set only in ui/home/HomeContent.tsx), so that Forecast.tsx, RepaymentBar.tsx and SheetRows.tsx do not scroll.
- `scrollTo({animated: !reduced})`.
- Tests:
  - Replace the current "never scrolls the screen" test in SpendingBar.test.tsx with: scrolls by the overrun; no scroll when it fits; no scroll on close; correct amount when the line above is closing; reduced motion gives `animated: false`.
  - Restore the revealBy cases.

**Web.**

- apps/web/src/ui/objects/spending-bar.tsx `SpendingBars` (lines 237-291) already holds the bar in place when the line above closes, using the `still` flag and `scrollBy` instant. Nothing scrolls on opening today.
- Add: after an opening, compute the panel's final bottom (the bar's rect.bottom plus the panel's `scrollHeight`, since the grid-rows 0fr→1fr transition is still running). Compare it with `innerHeight - dockClearance`, where dockClearance = `env(safe-area-inset-bottom) + spacing(4) + var(--spacing-dock) + spacing(6) + var(--dock-lift)`. This matches the main padding in apps/web/src/ui/system/navigation-shell.tsx:140; expose it as a CSS custom property (e.g. `--dock-clearance` in globals.css near :1256) and read it with getComputedStyle.
- Then `window.scrollBy({top, behavior: reduced ? "instant" : "smooth"})`. Get `reduced` from the existing web reduced-motion hook in ui/system.
- Only below `medium` (no dock), only for the Home host (opt-in prop from ui/home/home-screen.tsx), never on close. Compose with the existing `hold` logic: apply the reveal after `keep()`.
- Pure helper: share `revealBy` semantics. Put it in packages/shared only if both apps import it; otherwise mirror it in apps/web/src/ui/objects/reveal.ts with a test.
- Tests: spending-bar unit test (jsdom: mock rects), and e2e home.spec.ts at 375 px, where the last line opened shows _Ajouter_ above the dock, plus `prefers-reduced-motion` emulation.

**Risks**

- Double correction with browser scroll anchoring. Measure, as `keep()` does.
- Smooth scroll fighting the 0fr→1fr transition.
- Android predictive Back or TalkBack focus jumps.
- The shared SpendingBar is used by Comptes loans and À venir, hence the opt-in.
- A web `scrollBy` while the dock retargets (`c7bb7aa7`).
- Rapports and Clôture motions depend on the screen-rebuild lanes. Coordinate the catalogue edits so only one lane regenerates the references.
- The gate refuses `verified` without Android device evidence; leave `partial` or `unverified` with a gap.
