# Onboarding round: plan

**Status:** built, on `onboarding-round`, cut from `main` at `902778d0`.
**Goal:** a new Pocket is understood by using it, set up in four steps, and the rest is met on the day it helps.
**Design, locked by the owner on 28 December 2026:** [spec](../specs/2026-12-28-onboarding-design.md), [Découverte prototype](../../design/prototypes/README.md#decouverte).
**Not in this round:** pushing, merging into `main`, deploying, publishing the APK. They need the owner's word, and the web and the APK ship together.

## Rules for every lane

- Read [CLAUDE.md](../../../CLAUDE.md), the spec, the prototype's section and its `tour.css`, and the app's `AGENTS.md`. Run `graphify query "<question>"` before a grep or a source read.
- The prototype is the reference. Measure sizes, weights, positions and colours against it; don't judge by eye.
- Copy comes from `@pocket/shared` and `09-content.md`. A lane that needs a new sentence reports it; it doesn't invent one.
- Only the five new motions below, and those already approved. Reduced motion makes every change immediate. Anything else needs the owner.
- The tour runs no command and writes nothing to the store or the relay.
- Light checks: `scripts/swarm/check.sh` on the package touched, and the specs named for the lane. The full gate runs once, at the end.
- `packages/shared/src/{domain,api,ui}`, the tokens and the db schema belong to the phase session. No migration in this round.
- Nothing is pushed. `.env*` files are never committed.

## Decisions

Taken by the phase session where the lock is silent. The first three go back to the owner in the report.

1. **_Épargne_ needs a pot.** A savings line can't be stored without one, and the _Poches_ step is gone. The short sheet uses a pot there is, else creates the pot _Épargne_ in the first savings account, else creates _Compte épargne_ at 0 € with its pot. The sheet says so in one line.
2. **_En deux fois_ in the tour.** The app's _Tester un achat_ offers now, three times or next month. The tour is built as locked, in two payments. Question for the owner.
3. **Home before setup** becomes the slip the prototype draws: _Prépare ton premier mois_ · _Quatre étapes, à ton rythme._ · _Commencer_. Left halfway, the button is _Reprendre_. The spec doesn't list this change.
4. **After a large overspend** the prototype's test verdict and figure are wrong. The model uses the app's own `testPurchase` verdict and shortfall. Copy: _Bien plus que prévu._ and _Il manque X pour finir le mois._
5. **Tour seen** is written on _Passer_ or on reaching _À toi_, which also marks Home's three tips seen. _Plus tard_ writes nothing more: a flag for the session keeps the web gate from redirecting, and the next launch opens setup.
6. **Replayed from _Découvrir_**, the tour ends on _À toi._ with one button, _Terminer_. _Passer_, back on gesture 1 and _Terminer_ return to _Découvrir_.
7. **A gesture made in the tour counts as tried** in _Découvrir_, as drawn.
8. **Accounts** are drafts saved at _Continuer_, with stable ids so a second press never doubles them. An empty balance is 0. The row's name opens the existing sheet. _Prêt_ stays offered and keeps its sheet.
9. **Lines**: flat bars as drawn; the strip _Marge prévue pour un mois_ reads _X de trop_ below zero and _—_ with no line. The prototype has no _Aucun revenu prévu._ note, so it goes. A usual line reopens its short sheet; the others open Plan's editor. The starter groups are ensured at the first line saved, when _Autre ligne_ opens, and at _Continuer_.
10. **Old steps**: `/setup/pots` and `/setup/groups` redirect to `/setup/lines`; _Comptes_ stores `lines` next.
11. **Discovery is one record per device**, `pocket.discovery`: the tour, the slips shown with their date, those put away, the features tried, Plan's visits. _One new a day_ is derived from the dates. A slip is last in its stack, behind the tips, and none is new where the screen has something to do. Folded into the count, it wasn't shown.
12. **`DISCOVERY_FROM`** separates Pockets set up before this release, which see no slip. **It must be set to the release moment at ship time.**
13. **`shield`** joins the curated icons for _Assurance_ (_Santé et soins_), with the pinned count and `07-iconography.md`.

## Motions

Approved by the owner on 28 December 2026 for the web and Android, reduced motion included: the pay slides in, a line is coloured in, gesture to gesture, the example empties, a usual line becomes a bar.

## Waves, lanes and files

| Wave | Lane                      | Owns                                                                                                                                                                                    |
| ---- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | contracts (phase session) | `packages/shared/src/ui/onboarding/**` and its exports, `09-content.md`, `07-iconography.md`, the curated icon                                                                          |
| 0    | motion (phase session)    | `docs/design/motion/**`: the five entries, previews and generated files                                                                                                                 |
| 1    | web-tour                  | `apps/web/src/app/tour/**`, `apps/web/src/ui/tour/**`, `apps/web/src/ui/discover/**` and its page, `first-run.ts`, `first-run-gate.tsx`, the row in Réglages, web icon names, its e2e   |
| 1    | web-setup                 | `apps/web/src/app/setup/**` except the two gate files, `apps/web/src/ui/plan/group-style.ts`, setup's e2e                                                                               |
| 1    | mobile-tour               | `apps/mobile/src/ui/tour/**`, `apps/mobile/src/ui/discover/**`, their routes, `useFirstRun.ts`, `route.ts`, `_layout.tsx`, `ui/account/routes`, the row in Réglages, `symbol-points.ts` |
| 1    | mobile-setup              | `apps/mobile/src/ui/setup/**` except `useFirstRun.ts` and `route.ts`, `apps/mobile/src/ui/plan/group-style.ts`                                                                          |
| 2    | web-slips                 | The web's Home, Activité, Plan, Comptes, À venir and Rapports pockets, `home-device.ts`, the device record's web side, e2e fixtures                                                     |
| 2    | mobile-slips              | The same six screens on Android, `use-slips.ts`, the device record's Android side                                                                                                       |

A file named in two lanes' reach belongs to the lane listed; the other reports what it needs. The device record's storage hook starts in the tour lanes (it holds _tour seen_) and passes to the slips lanes in wave 2.

After the waves the phase session updates `setup.md`, `home.md`, `sign-in.md`, `settings.md`, `patterns.md` § First-run setup, `pocket-components.md` § Setup progress and `04-v1-scope.md`.

## Lane cards

Everything shared is in `@pocket/shared` (`packages/shared/src/ui/onboarding`): the tour's model, texts and copy, `firstRunScreen`, `SETUP_FLOW`, `flowStep`, `setupSlip`, the usual lines and their commands, the discovery record and slips, the features. The screens draw it and add no rule of their own. The prototype's sizes are in [tour.css](../../design/prototypes/decouverte/tour.css), its behaviour in [app.js](../../design/prototypes/decouverte/app.js). The motions are `tourPay`, `tourColour`, `tourStep`, `tourEmpty` and `usualBar` in the catalogue, under `setup.tour.*` and `setup.plan.add-a-usual-line`. Each lane records its files with `pnpm motion:record`, and leaves the catalogue's owners and status to the phase session.

### Task T-web: the tour and Découvrir on the web

1. **The device record.** A small module over `localStorage` under `DISCOVERY_STORAGE_KEY`, read with `parseDiscovery`, subscribable, safe when storage refuses (then it lives in memory). The slips lane uses it next.
2. **Route `/tour`**, outside the app's shell like `/setup`, with its own code that no other page loads. `useReducer(tourReducer)`, no command, no store write, no request. Five gestures and the end, as drawn: top bar (back, five segments, _Passer_), sentence, mouth, pocket, lines, foot.
3. **Every gesture by touch, mouse and keyboard.** Pointer capture, `pointercancel` puts things back, a tap does the same as the drag, no text selection or page scroll while drawing across a line (`touch-action: pan-y`). + opens the example's own small sheets for the expense and the test; hold, hover, tap or arrow up offers _Tester un achat_ at gesture 4. The months are a slider with arrows, Home and End. The result is spoken once.
4. **The gate.** `firstRunScreen` decides: `/tour`, then `/setup/start-day`, only once the first full pull is done, never from `/phrase` or `/settings`. `/tour` opened by hand with setup begun or done is a replay. _Passer_ and _À toi_ write _tour seen_; _À toi_ also marks Home's tips seen (`home-device.ts`, used and not edited) and stores what was tried (`TOUR_TRIES`). _Plus tard_ keeps the gate quiet for this browser session.
5. **_Découvrir Pocket_** at `/decouvrir` in the app's shell, opened by a row in _Réglages_: `FEATURES`, `triedFeatures`, _Refaire le tour_ opening `/tour`. Each row opens its real place. Tried rows in ink, the others in the app's pencil.
6. A short window or large text scrolls the stage and keeps the button at the bottom. From 600 px, the prototype's desktop layout.
7. **E2E** `tour.spec.ts`: by pointer, by keyboard, skipped, reloaded halfway, a reload after the end, a replay, an existing Pocket never stopped, axe, and no write to the store. Existing specs that start from an empty Pocket keep their meaning: the shared fixture presets _tour seen_ where they test setup.

### Task S-web: setup in four steps on the web

1. `SETUP_FLOW` drives the steps, the indicator and Back. `/setup/pots` and `/setup/groups` redirect to `/setup/lines`; every entry (Home, Plan, the gate) that resumes a stored step goes through `flowStep`.
2. **_Comptes_**: _Compte courant_ is there with its balance field, the other kinds are added in one tap, _Prêt_ keeps its sheet. Drafts saved at _Continuer_ with stable ids: a second press, a reload and Back never double an account. Accounts already stored show with their balance. The name opens the existing sheet.
3. **_Ton plan_**: the usual lines as buttons, the short sheet (`usualLineCommands`, amount keypad as drawn, the day with − and +, where _Épargne_'s money goes), flat bars on one scale, the pinned margin. A usual line reopens its short sheet with _Enregistrer_ and _Supprimer_; another opens Plan's editor, and so does _Autre ligne_. The starter groups are ensured at the first line, before the editor opens and at _Continuer_, all with one `newStarterIds` made when the step opens (`newUsualIds(newId, groups)`).
4. `STARTER_GROUPS` in `ui/plan/group-style.ts` re-exports the shared one. The two old steps' code goes, unless Plan still uses it.
5. **E2E**: the four steps end to end, a setup stopped at each old step (`pots`, `groups` with and without groups), a failed save retried, axe, 320 px and 130 % text.

### Task T-mobile: the tour and Découvrir on Android

The same as T-web in React Native, with Gesture Handler and Reanimated as the app uses them:

1. The device record over the app's kv-store, same key and same functions.
2. Route `/tour`, declared in `SIGNED_IN_ROUTES`, after the choice of where the budget lives and the 12 words. `useFirstRun` opens `firstRunScreen`'s answer, once per run.
3. Android's back returns to the previous gesture; on the first one it leaves the app, and in a replay it returns to _Découvrir_.
4. TalkBack: each gesture is a button or an adjustable control, the result announced once. One light tick (`SEGMENT_TICK`) when the pay goes in and when a line is full. Reduced motion: everything immediate.
5. Short phones and text from 130 %: the stage scrolls, the button stays.
6. _Découvrir Pocket_ and its row in _Réglages_. The two missing symbols come from `symbol-points.mjs`.
7. Component tests for all of it; the phase session runs the emulator.

### Task S-mobile: setup in four steps on Android

The same as S-web in `apps/mobile/src/ui/setup`, on native sheets as the app uses them, with the back button, the keyboard and large text checked in component tests.

### Tasks D-web and D-mobile: the discovery slips

1. Home before setup is `setupSlip` on a dry pocket.
2. `discoverySlip` on each of the six screens, with `discoveryFacts`; `stackDiscovery` where the screen has a stack, else one slip in the pocket's mouth as the prototype draws. `busy` where the screen shows something to do outside a stack.
3. A slip drawn with its name is stored as shown. _Compris_ and _Plus tard_ put it away. The gestures are recorded where they happen: a colour touched in Activité (`colour`), one month's amount changed (`month`), a day read on Comptes, a project tried, a month read in Rapports (`compare`), a purchase tested, a search, an export, Abonnements and À venir opened, Plan's visits.
4. Tests for each slip's arrival, its button and its leaving; nothing for a Pocket set up before.

## Checks

- **Shared:** the tour's sums against the app's own forecast and `testPurchase` on the same example; the resume rule from each stored step; the starter groups; each usual line, saved twice; the slips' order, one a day, 30 days, a Pocket set up before.
- **Apps:** the tour by touch, mouse, keyboard and TalkBack; a setup stopped at each old step; an existing Pocket sees nothing; a short phone and 130 % text; Android's back; sizes against the prototype.
- **Gate:** `pnpm verify --docker` once, in a clean worktree, on the final commit.

## Motion report

Against `main` `902778d0`.

- **New IDs, the five the owner approved:** `setup.tour.put-the-pay-in-the-pocket`, `setup.tour.colour-a-planned-line`, `setup.tour.go-to-another-gesture`, `setup.tour.empty-the-example`, `setup.plan.add-a-usual-line`. No other new movement. Reduced motion makes each immediate.
- **Decisions:** 142 receipts added or renewed: 82 `reuse`, 55 `unchanged`, 4 `extend`, 1 `none`.
- **One entry reworded:** `setup.radio.pick-a-start-day-or-un-autre-jour`. The day list now sits in the chosen row and fades in with the part that opened the old field. The prototype shows it at once. The owner has not seen this one.
- **Dropped with their screens:** `setup.step.skip-an-optional-step`, `setup.check.select-suggested-budget-groups`.
- **Checks:** `motion:build`, `motion:check`, `motion:impact --require-evidence` and `motion:test` pass (91 samples, full and reduced motion, light and dark).
- **Seen:** end states in Chromium at 390 and 1280, and on an Android 16 emulator at 411 and 360 dp, debug build, with animations on and removed.
- **Gaps:** the five new IDs stay `unverified` on both platforms: no real phone, Safari or Firefox, and no verdict on smoothness, timing or haptics.

## Outcome

Built on 28 December 2026 in one day, on `onboarding-round`. No migration. Six lanes in two waves, each reviewed by an agent that didn't write it, then a comparison with the prototype on the web, two emulator checks and two more reviews of the fixes they led to.

**What a person can now do**

- **The tour (`/tour`, both apps):** learn Pocket by five gestures on an example month: put the pay in, colour the planned lines, note an expense, test a purchase, look at the months ahead. By finger, mouse, keyboard or TalkBack. It shows only for a Pocket whose setup hasn't begun, and never again on a device once finished or skipped. It writes nothing to the store or the relay, and its sums are tested against the app's own forecast.
- **Setup in four steps (both apps):** the month's start, the accounts, the lines, the summary. A usual line takes one amount and becomes a bar. A setup stopped at `pots` or `groups` resumes at the lines, with the starter groups.
- **Discovery slips:** on Accueil, Activité, Plan, Comptes, À venir and Rapports, one new a day, behind what needs doing, for 30 days, never for a Pocket set up before the release.
- **_Découvrir Pocket_**, from Réglages: the features tried and left to try, and the tour again.

**Found by the emulator and the reviews, fixed**

- A stroke started at the left edge went Back instead of colouring a line. The tour's lines now sit in a small native view, `modules/pocket-edges`, that keeps the gesture off them. **The APK has a new native module.** Its first version showed one line of four: only a device can catch that.
- TalkBack landed on _Geste précédent_ after a sheet. It is asked to move 1.5 s after the screen is back, and in the tour the bar is kept from it for 4 s.
- On a short phone the last lines were hidden; at text 2.0 an account's name broke letter by letter; on the web at 200 % the day list covered its own label.

**Known limits, accepted**

- _Épargne_ makes a pot, and an account if there is none. Deleting the line in setup leaves them.
- A line that starts later or skips this month shows 0 € in setup.
- A starter set cut by a failure, then a reload, isn't finished.
- For 4 s after a sheet in the tour, TalkBack can't reach _Passer_ or the back arrow. Android's back works.
- Step 3 has no such guard: if TalkBack takes more than 1.5 s to look at the screen, it can still end on the arrow (not seen in 9 tries).
- Android keeps the top 5 dp of _Loyer_ at the very edge for its back gesture (its 200 dp limit).
- At 320 px with text at 200 %, the web's day list still covers about 18 px of _Un autre jour_.
- Android's select menus open at the first item, so day 27 is out of sight. As everywhere in the app.
- Comptes' day slip isn't shown without a curve, Activité's while the list is filtered, Plan's on a past month.

**Differences from the prototype left as they are**

- Home before setup: no + and, until step 1 is saved, no dates under the month.
- Parts shared with the rest of the app keep their size: radios (20 against 22), field borders, disabled buttons, the sheet's backdrop and corners (28 against 24), _Découvrir_'s back button (40 against 48).
- _Passer_ is 0.9 dp high; the amount in step 3's sheet is 12 dp further from the keys; slip text on Android is about 8 dp off.
- The usual line's sheet has no keypad at 1280.
- The prototype says _décembre_ for the 27th; the app says _novembre_, as the spec does.

**Questions for the owner**

1. The tour says _En deux fois_; _Tester un achat_ offers now, three times or next month. Change the tour's words, or leave them?
2. _Épargne_ creates a pot, and an account if there is none ([decision 1](#decisions)). Keep it?
3. Home before setup: the prototype shows +, opening setup; the app hides it, as before. Keep it hidden?
4. In a new Pocket's first month, _Repartir d'aujourd'hui_ comes before _Ta dernière dépense ?_. Right order for a first day?
5. The day list in setup's first step fades in; the prototype shows it at once. Keep the fade?

**Not checked:** a real phone, a release build, three-button navigation, Safari, Firefox, what TalkBack says aloud, TalkBack on the slips and the day menu, _Garder sur ce téléphone_, _Plus tard_ on _À toi_ (Android), step 1 in the dark at large text.

**Cost:** 26 agents and about 30.3 M weighted tokens for the two waves (web-tour and web-setup 12.1, mobile-tour and mobile-setup 8.9, web-slips 6.1, mobile-slips 3.2), without the checks and the reviews after them.

## Gate

**`pnpm verify --docker` on `a08f9250`, 28 December 2026, 20:16 to 20:32: every step passed, in one run,** in a clean worktree, with one package tested at a time and five workers (other programs were loading the Mac). Only this plan changed after it.

| Step                                                                                               | Result                       |
| -------------------------------------------------------------------------------------------------- | ---------------------------- |
| Install, tokens, `motion:check`, migrations, lint, stress parts, typecheck, web build, no dev door | pass                         |
| Browser suite, every spec                                                                          | 852 pass, 0 fail, 68 skipped |
| Unit and integration tests: shared, Android, database, tokens, web, admin                          | pass                         |
| Motion previews, Android bundle                                                                    | pass                         |
| Production Docker images, migration and start                                                      | pass                         |

**Skipped:** 67 only take screenshots (`E2E_SHOTS`): 52 of `finish-shots`, 8 of `discovery`, 6 of `tour`, 1 of `objects`. 1 of `auth` needs `next dev`.

**A first run, on `e30bd8f5`, was red.** Two tests of `setup-settings-keys.wiring.test.ts` still described setup's first step as it was: the current segment by its old colour, and a day field that opened its height. The screens were right; `a08f9250` changes the tests alone. That file sits under `ui/settings`, so the targeted runs on `app/setup` had missed it.

**After the last emulator check,** three small changes were made that it did not see: the tour's guard restarts for a second sheet, setup calls off TalkBack's move when another sheet opens, and a test. Calling a move off is unit tested; the guard's restart is not.

## Shipped

**29 December 2026, on the owner's word ("Perfect, fully deploy to prod"): `main` and production `85fcf774`, APK 3820.** Web live at 12:22, APK at 12:26 (Paris). No migration. `DISCOVERY_FROM` is 12:00 that day. The five questions above are still open, and nothing was changed for them. The five motions stay unverified on a phone.

**Checked in production**

- **Backup:** `/opt/pocket-backups/pocket-20261229-111926.sql.gz`, restored in a throwaway database: the same counts as production, table by table. The deploy took its own, `pocket-20261229-112213.sql.gz`.
- **Web:** health, version and build hash; every table's row count the same before and after (130 records, 3 devices); no error in the web log; the sign-in page in Chromium and WebKit.
- **APK:** the published file's checksum, version code, commit and release key; a fresh install starts on the sign-in page in an emulator. The update check offers 3820.

**Not checked:** anything signed in, a real phone, the update over 3756 (no older release was left to start from).

**Going back:** the web's previous image is `pocket-web:previous` (`902778d0`), first case of [deploy/README.md § 6](../../../deploy/README.md); the server's nightly clean-up removes it, then rebuild from `902778d0`. No database restore. Android refuses a lower version code: revert on `main`, deploy, then publish again.

### The release gate: three red runs, then a green one

`pnpm verify --docker` on `85fcf774` (`f34f184f` and the slips' start date), 29 December. Load is the Mac's one-minute average; the red runs shared it with other projects.

| Run | Time           | Load         | Result                                                                                             |
| --- | -------------- | ------------ | -------------------------------------------------------------------------------------------------- |
| 1   | 09:14 to 09:54 | 60 to 80     | 763 browser tests pass, 2 fail, 88 not run; unit tests cut short                                   |
| 2   | 10:07 to 10:31 | about 35     | 850 pass, 2 fail; every other step passes                                                          |
| 3   | 11:05 to 11:33 | 15, up to 78 | 1 unit test fails, 2 browser tests fail, the browser suite cut short                               |
| 4   | 11:56 to 12:19 | 7 at start   | **Every step passes:** 852 browser tests, 68 skipped as before; unit tests, bundle, Docker, motion |

No test was changed, skipped or loosened between the runs.

- `activity-actions.spec.ts:55` ran out of its 30 s; `french-typography.test.ts` too, for 2 s of work alone.
- `plan.spec.ts:361` met the race below.
- `typed-amounts.spec.ts:139`, 25 times under load: 11 failures on `902778d0`, 4 on `85fcf774`. Older than the round; cause not pinned down.
- `typed-amounts.spec.ts:163`: its forced click most likely hit a keypad key while the sheet was still rising (from the trace). 0 failures in 25 on both commits.
- `addresses.spec.ts:764` and `plan-rollover.spec.ts:384`: details lost, the run was stopped before writing them. 3 passes out of 3 alone.

### Found: automatic lines posted during setup

Older than this round, and in production. Opening Home asks for the due automatic lines (`useAutomaticEntries`), which waits for the running sync. Back in setup by then, an automatic line due today is posted as soon as it is added. Step 4 no longer lists it, the balance shown already includes it, and Plan marks it _avant Pocket_. The totals were right in the case reproduced; a payment taken before the balance was typed would count twice until that balance is corrected.

To reproduce: in `plan.spec.ts`, delay `/api/sync/changes` and `/api/devices/key` by 1.5 s before the click on _Reprendre les premiers pas_.

Fixed apart, not shipped: `f83429e4` on `claude/elated-saha-1c271c`, both apps. It still needs the full gate.
