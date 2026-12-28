# Onboarding round: plan

**Status:** building, on `onboarding-round`, cut from `main` at `902778d0`.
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

## Ship checklist (on the owner's word)

- [ ] Set `DISCOVERY_FROM` to the release moment.
- [ ] Web and APK together.
