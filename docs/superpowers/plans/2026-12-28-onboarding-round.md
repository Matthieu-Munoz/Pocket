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
9. **Lines**: flat bars as drawn; the strip _Marge prévue pour un mois_ reads _X de trop_ below zero and _—_ with no line. A usual line reopens its short sheet; the others open Plan's editor. The starter groups are ensured at the first line saved, when _Autre ligne_ opens, and at _Continuer_.
10. **Old steps**: `/setup/pots` and `/setup/groups` redirect to `/setup/lines`; _Comptes_ stores `lines` next.
11. **Discovery is one record per device**, `pocket.discovery`: the tour, the slips shown with their date, those put away, the features tried, Plan's visits. _One new a day_ is derived from the dates. A slip is last in its stack, behind the tips, and none is new where the screen has something to do. Folded into the count, it wasn't shown.
12. **`DISCOVERY_FROM`** separates Pockets set up before this release, which see no slip. **It must be set to the release moment at ship time.**
13. **`shield`** joins the curated icons for _Assurance_ (_Santé et soins_), with the pinned count and `07-iconography.md`.

## Motions

Approved by the owner on 28 December 2026 for the web and Android, reduced motion included: the pay slides in, a line is coloured in, gesture to gesture, the example empties, a usual line becomes a bar.

## Waves, lanes and files

| Wave | Lane | Owns |
| --- | --- | --- |
| 0 | contracts (phase session) | `packages/shared/src/ui/onboarding/**` and its exports, `09-content.md`, `07-iconography.md`, the curated icon |
| 0 | motion (phase session) | `docs/design/motion/**`: the five entries, previews and generated files |
| 1 | web-tour | `apps/web/src/app/tour/**`, `apps/web/src/ui/tour/**`, `apps/web/src/ui/discover/**` and its page, `first-run.ts`, `first-run-gate.tsx`, the row in Réglages, web icon names, its e2e |
| 1 | web-setup | `apps/web/src/app/setup/**` except the two gate files, `apps/web/src/ui/plan/group-style.ts`, setup's e2e |
| 1 | mobile-tour | `apps/mobile/src/ui/tour/**`, `apps/mobile/src/ui/discover/**`, their routes, `useFirstRun.ts`, `route.ts`, `_layout.tsx`, `ui/account/routes`, the row in Réglages, `symbol-points.ts` |
| 1 | mobile-setup | `apps/mobile/src/ui/setup/**` except `useFirstRun.ts` and `route.ts`, `apps/mobile/src/ui/plan/group-style.ts` |
| 2 | web-slips | The web's Home, Activité, Plan, Comptes, À venir and Rapports pockets, `home-device.ts`, the device record's web side, e2e fixtures |
| 2 | mobile-slips | The same six screens on Android, `use-slips.ts`, the device record's Android side |

A file named in two lanes' reach belongs to the lane listed; the other reports what it needs. The device record's storage hook starts in the tour lanes (it holds _tour seen_) and passes to the slips lanes in wave 2.

After the waves the phase session updates `setup.md`, `home.md`, `sign-in.md`, `settings.md`, `patterns.md` § First-run setup and `04-v1-scope.md`.

## Checks

- **Shared:** the tour's sums against the app's own forecast and `testPurchase` on the same example; the resume rule from each stored step; the starter groups; each usual line, saved twice; the slips' order, one a day, 30 days, a Pocket set up before.
- **Apps:** the tour by touch, mouse, keyboard and TalkBack; a setup stopped at each old step; an existing Pocket sees nothing; a short phone and 130 % text; Android's back; sizes against the prototype.
- **Gate:** `pnpm verify --docker` once, in a clean worktree, on the final commit.

## Ship checklist (on the owner's word)

- [ ] Set `DISCOVERY_FROM` to the release moment.
- [ ] Web and APK together.
