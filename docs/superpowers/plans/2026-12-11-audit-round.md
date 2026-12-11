# Audit round: the shipped screens rebuilt to the audit's decided specs

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify).

**Goal:** every shipped screen the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md) changed in the specs looks the way `docs/design/` now says, on the web and on Android, with no new feature. Plan leads with _Marge prévue_ as a receipt, its groups are banded by kind with subtotals, a one-line group is one row, adds are quiet and groups sit in containers. Forms pin their computed result above _Enregistrer_. Comptes and setup step 3 nest pots under their account. The month close ends its table with the equation. Reports lead with savings. A negative Home hero names its cause. The money formatting is consistent. Separately, the in-app update's installer opens again after a cancel.

**Architecture:** every new piece of wording or arithmetic that both apps show is one pure function in `packages/shared/src/ui/` (bands and subtotals, the lines not due, the editor's month sentence, the override's result, the close equation and its skipped rows, the hero's biggest contributor), built and tested once in wave A. Wave A also gives each app the components the screens need (a result strip, a pinned footer, menu sections). Wave B rebuilds the screens on top, one lane per app and screen family, so no two lanes own the same file. No schema, route or sync change: every figure the new layouts show is already in the cache, the summary or the close snapshot.

**Tech Stack:** as Phase 6. No new dependency, no native change. The APK still changes (screens and the installer fix), and it ships through the in-app update.

**Spec:** the decided changes in `docs/design/` (`b29e5b6`, `29b7c12`, `0b582b7`), listed at the end of the audit ([Spec changes](../../audits/2026-12-11-visual-hierarchy.md#spec-changes-decided-and-made)). The audit itself is the why; the design docs are the what. When they disagree, the design docs win.

---

## What this round takes from earlier ones

- **`main` is at `f9345a3`** (Phase 6 shipped as `b1b8828`, plus its _Shipped_ docs). Production runs `b1b8828` with APK `versionCode` 1038, signed with Pocket's release key, so this round's APK installs from inside the app. `audit-round` is cut from `f9345a3`.
- **The audit's first half is done:** P5, web Plan's rollover (`92a3010`: `load-plan.ts` passes `carried`); the quick fixes S5, S2, C6 and P15's weekly label (`40399a0`: `overrideAmountLabel`, `OVERRIDE_EXTRA_PLACEHOLDER` in `packages/shared/src/ui/schedule.ts`). The decided spec changes are in `docs/design/`, and Phase 6 built against them (Réglages' start-day sentence already uses the pinned result).
- **What the second half is:** the audit's work orders 3 to 11, as the [Phase 6 plan](2026-12-11-phase-6-habits-data.md#open-questions-for-the-owner) (point 5) names them: Plan's receipt, bands and one-line groups, the amount-first editor, pinned results, P8, P10, S1, S3, P15's sentence, Comptes' nested pots, the close's C1, C3 and C5, Reports' R1 and R2, Home's M1, and the money-formatting sweep. Phase 6 left it to a round of its own because it rebuilds the same screens (`PlanScreen.tsx`, Home's banner, Comptes) and changes layouts, which Phase 7's polish may not.
- **Already right, so not rebuilt** (both maps, 11 December): R2 (the web's chart already highlights the current month); D1 on both apps (the line picker writes _20 € de plus_ through `overChoice`); D2 and Activity's cents on the web. P3 has no spec change: the group header's layout stays as drawn, apart from the container and the one-line row.
- **From Phase 6** (_Gate_, "Known issue, carried"): after the _Installer des applis inconnues_ detour, cancelling Android's installer leaves _Installer_ doing nothing until Pocket restarts. Likely `expo-intent-launcher`'s single pending promise, left set by the settings page's trampoline, with the error swallowed by `handOver`'s catch (`apps/mobile/src/update/updater.ts:132-150`, `openSettings` at :247). Not confirmed with logs.
- **Phase 6's other follow-ups stay on Phase 7** (the sync status's count, the check-in's stale balance, the export's formula cells, the missing component tests, TalkBack on the download's percent): none is a layout.
- **Local-first waits** on `local-first-prep` (worktree `.claude/worktrees/fix-web-plan-rollover-3f65d6`): this round doesn't touch it. Its wave LC rewires the same screens onto a local store, so this plan's _Outcome_ sections name every loader and view builder whose shape changes (Decisions, _What this round hands on_).

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) applies. In particular:

- **No figure changes.** The rebuild moves and restyles figures; it computes none differently. On the seed, Plan's receipt stays _Revenus prévus_ 2 580 €, _Dépenses prévues_ 2 027,65 €, _Marge prévue_ 552,35 € for décembre, and every Home, close, Comptes and Reports figure equals today's to the cent. A test that pinned a figure keeps its figure and changes only its query or its order.
- **No feature.** Nothing a person can do now that they couldn't before, except reaching existing group actions from a one-line group's row (P4) and following the hero's link to Activity (M1), which the spec adds. No schema, route, sync kind or engine-result change.
- Integer cents; UI copy only from 09-content with French typography (a missing string is a contract change request, landed by the orchestrator); tokens only.
- Overspend in words, never a minus on money that went over (03-typography § Money). Real amounts always show cents; planned ones drop `,00` (`formatMoney`'s `centsMode`).
- Don't edit `package.json`, `pnpm-lock.yaml`, `apps/mobile/app.json`, `app.config.ts`, `packages/db/**`, `packages/shared/src/{domain,api,engine,fixtures}/**`, `packages/tokens/**`, `docs/design/**` (orchestrator). `packages/shared/src/ui/**` belongs to lane shared-views in wave A, and to nobody in wave B: a wave B lane that needs a shared change asks for it in its report.
- The phone and the web agree: both apps render the same shared view functions, so their wording and figures can't drift (audit X7).
- Lane ends green: `scripts/swarm/check.sh` for its packages; web lanes also run the E2E specs they touch (`pnpm --filter @pocket/web e2e <spec>`), with axe. Mobile: the emulator lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes), screenshots to `/private/tmp/pocket-shots/audit-<lane>/`, `rmdir` when done.

## Review Focus

1. **The parts add up to the whole.** Plan's four band subtotals add up to the receipt (income = _Revenus prévus_; charges + savings + spending = _Dépenses prévues_), also with a mixed-kind group (its lines count in their own kind's subtotal) and a bill paid from a pot (in its group total, out of _Charges_ as `planSummary` leaves it out). A not-due yearly line counts in neither its group nor a band. A one-line group's row shows its line's amount once. Tests: Tasks SV1, WP1, MP1.
2. **The close's equation equals _Reste du mois_.** Novembre (closed): 2 580 − 1 191,68 − 390,70 − 329,17 − 512,05 − 30 (Cadeaux reported) = **126,40 €**. Décembre opened on 6 January 2027 with Électricité and the provision skipped: 2 580 + 18 (carried from novembre) − 1 120,48 − 252,20 − 300 − 42,50 − 105 (reported) = **777,82 €**, with the two skipped items listed at 0 € (_68 € d’habitude_). A close made before Phase 5's `effects` existed (no `skippedLineIds`) still adds up and simply lists no skipped row. Tests: Tasks SV3, WM1, MM1.
3. **The same screen reads the same on both apps.** The receipt, the bands, the one-line row's text and spoken label, the editor's month sentence (_120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_), the override's result, the equation and the hero's contributor come from one shared function each, and each app's test asserts the same strings on the seed. Tests: Task SV1–SV4, and every wave B lane's tests.
4. **Accessibility doesn't regress.** Band titles are headings, group titles the level below; a one-line group's row says its group first; the result strip is a polite live region that speaks the result once it settles, not on every keystroke; the hero's named part is its own focus stop; 200 % font on Android and 320 px on the web wrap without sideways scroll (`e2e/compact-width.spec.ts`). Tests: every wave B lane's axe and component tests, the emulator passes.
5. **The installer comes back.** Detour to _Installer des applis inconnues_, back, Android's installer cancelled → _Installer_ opens the installer again, without restarting Pocket; an installer that can't open shows the failure with _Réessayer_; the allowance is read again each time Pocket comes back to the front. Tests: Task IF1, emulator Task IF2.

## Waves

| Wave | Lanes (parallel)                                                                | Starts after                                |
| ---- | ------------------------------------------------------------------------------- | ------------------------------------------- |
| K    | orchestrator: Task K1 (round tooling), Task K2 (copy and docs)                  | the owner's review of this plan             |
| A    | shared-views, web-kit, mobile-kit, installer-fix                                | K1 and K2 committed on `audit-round`        |
| B    | web-plan, web-accounts, web-months, mobile-plan, mobile-accounts, mobile-months | A merged and the between-waves step (below) |

Lane branches `audit/<lane>` from `audit-round` (`scripts/swarm/lane.sh new audit <lane>`, after Task K1), run with the `pocket-wave` workflow (`phase: "audit"`), merged into `audit-round` by the orchestrator after review. Merge orders: wave B's web-plan before web-accounts (both touch `e2e/plan.spec.ts`: web-accounts only setup step 3's block), mobile-plan before mobile-accounts. Emulator lock: installer-fix in wave A; in wave B mobile-plan, then mobile-accounts, then mobile-months.

Why two waves: the screens need the shared functions and the kit components first (Phase 3's lesson about coding against stubs). Why these six screen lanes: the maps of 11 December show that Plan's files (`plan-screen.tsx`, `plan-view.ts`, `line-editor.tsx` on the web; `PlanScreen.tsx`, `plan-data.ts`, `LineEditorScreen.tsx`, `LineFields.tsx` on Android) carry most of the work and can't be split, and setup's steps 5 and 6 reuse Plan's view and rows, so they go with Plan. Comptes and setup step 3 share the nested pot row. The close, Reports, Home and the money sweep touch disjoint files, so one lane per app takes them.

Gate: `pnpm verify --docker` green in a clean worktree. Web E2E with axe and `E2E_SHOTS=1` screenshots at 390 and 1280 px, light and dark, of every rebuilt screen on the seed: Plan (receipt, bands, one-line rows, a container, the empty detail pane, the line editor on Cadeaux and on Loyer, the override dialog with its sentence, instalment and set-aside with the strip), setup steps 3, 5 and 6 (an empty database run as `plan.spec.ts` does), Comptes, the close (novembre's summary; décembre's three steps on 6 January), Reports, Home negative (the 900 € test expense). Emulator, the same screens at 100 % and 200 %, light and dark, and the installer run of Task IF2. A subagent re-runs the audit's 3-second test on the new screenshots against the audit's own ([2026-12-11-visual-hierarchy/](../../audits/2026-12-11-visual-hierarchy/)) and returns a verdict per finding: fixed, partly, not. Screenshots shown to the owner.

**Seed figures the lanes check against** (example world, today 2026-12-10 unless said):

- **Plan, décembre:** _Revenus prévus_ 2 580 €, _Dépenses prévues_ 2 027,65 €, _Marge prévue_ 552,35 €; Cadeaux 150 € with 30 € carried from novembre (editor: _120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_); Assurance auto (juillet) and Stockage en ligne (mars) listed but not counted; 5 of the 11 groups have one row (Courses, Sorties, Santé, Animaux, Cadeaux; Transport has two, Carburant and the not-due Assurance auto). The band subtotals are pinned by Task SV1 from `planSummary`'s rule, and they add up to the two receipt figures.
- **Close:** novembre's summary 126,40 € (_Mis dans la poche Voyage_); décembre on 2027-01-06, 882,82 € before the Cadeaux report and 777,82 € after it, Électricité (68 €) and Provision assurance auto (29,17 €) _à valider_.
- **Home negative:** with a 900 € hors plan expense on 10 December, _114,35 € de plus que le plan ce mois-ci, dont 942,50 € hors plan_ (décembre already holds 42,50 € of hors plan), the named part opening Activity filtered on hors plan for décembre.
- **Comptes:** Livret A 6 200,00 €, nested Voyage 1 800,00 €, Épargne générale 4 080,00 €, Provision assurance auto 116,68 €, _Non attribué_ 203,32 €.

## Decisions taken for this round (orchestrator)

- **Scope.** The decided, documented changes (list above), plus the build fixes the audit marks **build** for screens this round already rebuilds, where the spec already says what to do: P9 (web compact rows), P13 (Android dark segmented button tonal), P14 (Plan's _· hors ligne_ and dimmed adds offline), P16 (the override's months), P17 (Android's usual amount as the placeholder), A2 (the pot detail as accounts.md draws it), C4 and C7 (the web close summary), H1 (web Ahead's _Marge prévue_ first), S11 (punctuation after the schedule icon), D2 and V2 (Android's real amounts with cents). The cross-screen patterns and polish findings the owner didn't decide (X1, X2, X4, X8, Y1, H2, M2 to M6, V1, V3, V4, A3 to A5, S7 to S10, the subscriptions row) are out, unless the owner says otherwise (Open questions, point 1).
- **No contract change.** The close's skipped rows come from what's stored: `month_closes.effects.skippedLineIds` (closed months, cached on the phone), the preview's unresolved and skipped resolutions (open months), and the usual amount from `effects.replacedOverrides` or else the line's amount. A close with no `effects` lists no skipped row and its equation still adds up (the skipped items are 0 € in it anyway).
- **The bands.** A group's band is the kind of its first active line in line order (`sortOrder`, the same in every month), skipping bills paid from a pot, which never count in _Charges_ (refined between waves A and B: Transport goes with Carburant), not of the first line due in the month, so a group never jumps between bands from one month to the next. An empty group goes in _Dépenses courantes_. Subtotals count each line in its own kind with `planSummary`'s rule (a bill paid from a pot stays out of _Charges_), so the bands always add up to the receipt, even when a group's own total differs from its band's share.
- **One-line groups (P4).** The row counts the group's lines shown that month, the not-due yearly lines included (a group with one due line and one not-due line has two rows and a header). The editor's ⋮ menu gets a _Groupe_ section with the group actions each app already has. Android has no group reordering today (plan.md's _Déplacer_ and _Réorganiser les groupes_ were never built there), so Android's _Groupe_ section has no _Déplacer_; that gap isn't this round's (Open questions, point 5).
- **The editor's field order (P11)** changes only in Plan's editor. Setup's quick-line sheet (Android `LinesStep.tsx` uses `LineFields`) keeps the new-line order, as setup.md says.
- **M1 on the current month only.** home.md gives the contributor for the current month's negative hero; the past open month's sentence stays as it is.
- **The result strip** is one component per app (wave A), used by instalment, set-aside, the override sheet and setup steps 5 and 6. Android's model is Réglages' `StartDayResult` (`apps/mobile/src/ui/settings/StartDaySheet.tsx:70-80`), which moves into the kit; the web's dialogs get a pinned footer for it.
- **The separator after a _1_ (X3).** The strings are right (U+202F). Wave A's kit lanes measure its advance width in the app font at `bodySmall` and `amount.display` on both platforms; if it is under 0,15 em, they widen it to about 0,2 em in the money text component (web: a span or `word-spacing` on the separator; Android: the same in `MoneyText` and the hero's odometer), never by changing the character, so exports and spoken text don't change. Task K2 writes the rule into 03-typography § Money (Open questions, point 4).
- **The installer fix** (Phase 6's known issue): `openSettings` no longer chains the installer onto the settings page's promise; Pocket reads the allowance again when it comes back to the front (`AppState` `active`) and moves from _permission_ to _ready_ itself; a call to the installer that rejects, or a second call while one is pending, ends in a new failed state with its string (Open questions, point 2) and _Réessayer_, instead of being swallowed.
- **Round tooling.** `lane.sh`, `enter.sh` and the `pocket-wave` workflow accept a named round as well as a phase number: `audit` → base `audit-round`, lane branches `audit/<lane>` (Task K1). A phase number keeps `phase-N` and `pN/<lane>`.
- **The ship** needs no backup-before-migration (no migration), but takes the usual standalone backup. The APK is published with `deploy/publish-apk.sh`; the owner's phone updates from inside the app (from 1038, whose installer has the bug: if they cancel after the detour, restarting Pocket is the workaround one last time).

### What this round hands on

- **To local-first (wave LC rewires these screens):** see _Outcome_ sections; in short, new pure view functions in `packages/shared/src/ui/` (`plan-bands.ts`, additions to `schedule.ts`, `close.ts`, `home.ts`) take only domain values (`Line`, `Group`, `PlannedLine`, `MonthSnapshot`, `MonthClose['effects']`, `LineProgress`), never a loader or a fetch, so they work unchanged on a local store. The loaders whose output changes shape: web `buildPlanView` (`apps/web/src/ui/plan/plan-view.ts`: `bands`, rows with `notDue`), `comptesView` (`apps/web/src/ui/accounts/accounts-view.ts`: pots nested in accounts), `closeTable` (`apps/web/src/ui/close/close-view.ts`: the equation and skipped rows), the web home loader (`HeroInput` gains `lines` and `unplanned`); Android `planView` (`apps/mobile/src/ui/plan/plan-data.ts`), `comptes-model.ts`, `close-model.ts`, `home-model.ts`. Local-first's commands-plan lane decides whether these move to `packages/shared/src/views/`.
- **To Phase 7:** the polish findings left out (point 1) for its owner review; Android's group reordering (point 5); the screenshots of this round as the polish pass's starting point.

### Open questions for the owner

**Settled (11 December):** the owner reviewed the plan and said "Proceed": every recommendation below is taken, and wave K starts.

Each has a recommendation; the plan is written with it.

1. **The undecided findings.** The audit's cross-screen patterns X1 (a total row), X2 (amounts last), X4 (pencil levels), X8 (a trailing action slot), and the polish findings Y1, H2, M2 to M6, V1, V3, V4, A3 to A5, S7 to S10 and the subscriptions row were never put to you and aren't in the docs. Recommended: leave them out of this round. Its job is to build what's decided; each of these needs a design pass first, and Phase 7's polish can't take them either (polish changes no layout), so they go to the roadmap's backlog with that note. Alternative: pick some now; each adds a design pass in wave K before wave B starts. The build-only fixes listed in the Decisions (P9, P13, P14, P16, P17, A2, C4, C7, H1, S11, D2, V2) are in by this recommendation: the spec already says what to do.
2. **The installer's new string** (09-content § App update, Task K2): _L’installation n’a pas pu s’ouvrir. Rien n’a été installé._ with _Réessayer_.
3. **Setup step 5's negative margin** (S4, part of the money sweep). Before any income line, the strip reads _Marge prévue en décembre −311 €_ above _Sans revenu prévu, le reste à dépenser sera négatif._, and a minus on money breaks 03-typography. Recommended: below zero the strip's figure becomes words, _311 € de plus que les revenus prévus_ (pencil), and the note stays. Alternative: keep the signed figure (the note already explains it).
4. **The separator after a _1_.** Recommended: measure, and widen only the rendering if it's under 0,15 em (Decisions). Alternative: leave it.
5. **Android's group reordering.** plan.md has _Déplacer_ and _Réorganiser les groupes_; Android never built them. Recommended: not in this round (a missing feature, not a layout), on the roadmap for you to place. Alternative: add it to lane mobile-plan.

---

## Orchestrator, Wave K

### Task K1: round tooling

- [x] **Step 1:** `scripts/swarm/lane.sh` `cmd_new`, `scripts/swarm/enter.sh` and `.claude/workflows/pocket-wave.js`: a phase id matching `^[0-9]+$` keeps `phase-N` / `pN/<lane>`; one matching `^[a-z][a-z-]*$` gives base `<id>-round` and lane branches `<id>/<lane>`. Run `lane.sh new audit probe` then `lane.sh rm probe` and check the branch and base; delete the probe branch.
- [x] **Step 2:** commit `chore(swarm): lanes for a named round`.

### Task K2: copy and docs

- [x] **Step 1:** 09-content: the installer's failure string (point 2); step 5's negative margin in words (point 3, if taken). Check that every string the decided specs name is in 09-content (the band titles, _[montant] d’habitude_, _Genre : Charge_, _Changer le genre_, _Choisis une ligne pour la modifier_, the result sentences' templates, _rien de prévu_, the equation's labels _Reporté de [mois]_ / _Reporté sur [mois]_, _Pas ce mois-ci_, the hero's _dont [montant] hors plan_, the _Groupe_ menu section); add any missing one here, not in a lane.
- [x] **Step 2:** 03-typography § Money: the separator rule (point 4). patterns.md § App update and settings.md § Version: the installer's failed state.
- [x] **Step 3:** the roadmap: the audit round's card between Phase 6 and local-first (this plan's link, waves, gate), its row in §1, and the backlog note for point 1's findings.
- [x] **Step 4:** commit `docs(content): audit round strings` and `docs(plan): the audit round on the roadmap`.

---

### Outcome of wave K (11 December)

The owner reviewed the plan and said "Proceed": every recommendation of the five open questions is taken.

- **K1** (`bf0cc87`): `lane.sh new`, `enter.sh` and `pocket-wave.js` take a named round: `audit` → base `audit-round`, lane branches `audit/<lane>` (`args.phase: "audit"`). A phase number is unchanged. Checked for real: `lane.sh new audit probe` made `audit/probe` from `audit-round`, `enter.sh audit probe audit/probe` set up an isolated worktree on it; both removed after.
- **K2** (`cd3509f`, and the roadmap commit): 09-content gains the installer's failure row and the Plan sentences plan.md already listed but 09-content lacked (_[montant] · en [mois]_, the editor's month part, the override's result and its weekly label, _Choisis une ligne pour la modifier_), and setup step 5's _[montant] de plus que les revenus prévus_. 03-typography § Money: U+202F widened on screen to about 0,2 em where the font draws it under 0,15 em; the string never changes. patterns.md § App update and settings.md: the allowance read again at each return to the front, the installer reopened after a cancel, the new failure. setup.md: S4. The roadmap has the audit round's card and row, and the backlog holds the undecided findings and Android's group reordering.
- **Checks:** Biome format on every changed doc; `bash -n` on both scripts. No code changed, so no test run.

## Lane shared-views (wave A)

**Owns:** `packages/shared/src/ui/plan-bands.ts` (new), `schedule.ts`, `close.ts`, `home.ts`, their tests, their exports from `@pocket/shared`.

**Reads:** plan.md (§ Android layout notes, § Line editor, § Month overrides, § Data, § Accessibility), month-close.md (§ Step 1, § Step 2, § Data, § Accessibility), home.md (§ States _Negative_, § Interactions, § Accessibility), patterns.md § Month close and § Computed results, 09-content; this plan's Decisions (bands, one-line groups, no contract change, M1).

**Interfaces (produces):**

- `planBands({ groups, lines, planned }: { groups: Group[]; lines: Line[]; planned: PlannedLine[] }): PlanBand[]`, `PlanBand = { kind: LineKind; subtotal: Cents; groupIds: Id[] }`, in the order income, bill, savings, spending, empty bands left out.
- `notDueLines(lines: Line[], month: MonthKey, ctx: PlanContext): { lineId: Id; amount: Cents; dueMonth: MonthKey }[]`: the active lines plan.md keeps listed when not due in `month` (yearly), with the amount and the month they next fall in.
- `editorSummary(form, monthAmount?: { month: MonthKey; planned: Cents; carried: Cents; override: Cents | null })`: unchanged without the second argument; with it, appends this month's part when `planned` differs from the usual amount.
- `overrideResult({ name, month, amount, usual }: { name: string; month: MonthKey; amount: Cents; usual: Cents }): string` (_Loyer : 820 € en janvier au lieu de 780 €_; the caller passes the weekly line's `weeklyBase` + extra as `amount`).
- `overrideMonths(today: IsoDate, rules: MonthStartRule[], closes: MonthClose[]): MonthKey[]` (P16: open months from the current one for 12 months, past open months if any).
- `lineMeta` / `spokenLineLabel` options `{ groupName?: string; notDue?: { dueMonth: MonthKey } }` (the one-line group's row and the not-due row), and S11's punctuation.
- `closeEquation(snapshot: MonthSnapshot, month: MonthKey): { terms: { label: string; amount: Cents; sign: "+" | "−" }[]; result: Cents }` (`result === snapshot.leftover`); `skippedRows({ lineIds, lines, replacedOverrides }): { lineId: Id; name: string; usual: Cents }[]`; `CLOSE_COPY.dueBody` the single sentence (C5); `remainingNotCounted` removed.
- `heroView`'s `HeroInput` gains `lines: LineProgress[]` and `unplanned: Cents`; `HeroView` gains `contributor: { target: Id | "unplanned"; text: string; spoken: string } | null`, set only for the current month's negative hero.

### Task SV1: bands, not-due lines, the one-line row

- [x] **Step 1:** tests on the example world for décembre: the four bands in order with their groups in the owner's order; Σ(bill, savings, spending subtotals) = 202765 and income = 258000 (`planSummary`); a mixed-kind group (test fixture) sits in its first line's band while each line counts in its own kind; an empty group in spending; a bill paid from a pot outside _Charges_; Assurance auto and Stockage en ligne from `notDueLines` with their month and amount, counted nowhere; the one-line row's meta and spoken label (_Transport, Carburant, 80 euros prévus, tous les mois._); the not-due row's text and spoken label (_…prévus en mars, pas ce mois-ci_).
- [x] **Step 2:** implement. Commit `feat(shared): Plan's bands, the lines not due, the one-line group's row`.

### Task SV2: the editor's and the override's sentences

- [x] **Step 1:** tests: `editorSummary` on Cadeaux décembre (_120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_), on an override (_…; 820 € en juillet 2027, montant différent pour ce mois_), unchanged when equal; `overrideResult` for Loyer (_Loyer : 820 € en janvier au lieu de 780 €_) and for a weekly line with an extra; `overrideMonths` on 10 décembre with novembre closed (décembre first, no closed month, no month before the first rule).
- [x] **Step 2:** implement. Commit `feat(shared): the line's month amount and the override's result in words`.

### Task SV3: the close's equation and skipped rows

- [x] **Step 1:** tests: novembre's snapshot → terms and 12640 (Review Focus 2); décembre's preview snapshot on 6 January with the two skipped items → 77782 and the +1800 carry term; `skippedRows` from `effects` with and without a replaced override; a snapshot whose `effects` is absent → no skipped rows, the equation still equal to `leftover`; C5's sentence singular and plural.
- [x] **Step 2:** implement. Commit `feat(shared): the month close's equation and skipped rows`.

### Task SV4: the hero's biggest contributor

- [x] **Step 1:** tests: the 900 € hors plan world → _114,35 € de plus que le plan ce mois-ci, dont 942,50 € hors plan_, target `"unplanned"`, its spoken form; a line over by more than hors plan → that line; a tie → the line (spec: hors plan only when larger); positive hero, future month, past open month → `null`.
- [x] **Step 2:** implement. Commit `feat(shared): the negative hero names its biggest contributor`.

## Lane web-kit (wave A)

**Owns:** `apps/web/src/ui/system/{menu,dialog}.tsx`, `apps/web/src/ui/pocket/{money-text,result-strip}.tsx` (result-strip new), `apps/web/src/app/setup/steps/step-frame.tsx` (`StepButtons`), `apps/web/src/app/globals.css`, their tests.

**Reads:** pocket-components.md § Result strip; patterns.md § Computed results; system-components.md (menus, dialogs); 03-typography § Money; Decisions (the result strip, the separator).

**Interfaces (produces):** `ResultStrip({ label?: string; amount?: Cents; sentence?: string; kind: "planned" | "real"; size?: "title" | "display" })` (a polite live region, cross-fade per pocket-components); `Dialog`'s pinned `footer` slot in form mode (holds a strip and the buttons, stays above the keyboard on mobile browsers); `Menu` with `sections: { title?: string; items: MenuItem[] }[]` and an open from a context-menu event at the pointer; `StepButtons` `pinned` (the strip and the buttons fixed to the window's bottom); `MoneyText size="display"` in pencil.

- [x] **Task WK1:** tests then code for each interface (component tests; the menu's keyboard order across sections and `Escape`; the strip's live region announces once after input stops).
- [x] **Task WK2:** the separator: measure U+202F after a _1_ at `bodySmall` and `amount.display` in the app font (a test page in the lane's dev server, screenshot crops); widen per the Decisions if needed, with a test that the text content is unchanged. Commit `feat(web): result strip, pinned footers, menu sections`.

## Lane mobile-kit (wave A)

**Owns:** `apps/mobile/src/ui/pocket/ResultStrip.tsx` (new, from `StartDayResult`), `apps/mobile/src/ui/settings/StartDaySheet.tsx` (uses it), `apps/mobile/src/ui/pocket/MoneyText.tsx`, `apps/mobile/src/ui/system/` menu support for a section title (if missing), their tests.

**Reads:** as web-kit, plus `apps/mobile/AGENTS.md`.

**Interfaces (produces):** `ResultStrip({ label?: string; amount?: Cents; sentence?: string; kind: "planned" | "real"; size?: "title" | "display" })` for `FormSheet`'s `action` slot and `StepLayout`'s `bottom` slot; menu sections, if the system menu lacks them.

- [x] **Task MK1:** tests then code: `ResultStrip` per state; StartDaySheet unchanged on screen (its tests still pass); the separator measured and widened in `MoneyText` per the Decisions (the hero's odometer is mobile-months'). Commit `feat(mobile): the result strip in the kit`.

## Lane installer-fix (wave A)

**Owns:** `apps/mobile/src/update/**`, `packages/shared/src/ui/update.ts` (the new string).

**Reads:** Phase 6 plan § Gate (known issue) and § Decisions (_The in-app update_); patterns.md § App update; 09-content § App update (after Task K2); the SDK 58 docs of `expo-intent-launcher`.

### Task IF1: the reducer and the updater

- [x] **Step 1:** failing tests in `updater.test.ts` with fake deps: `openInstallSettings` resolves, then `openInstaller` rejects with _Canceled_ → `install()` calls `openInstaller` again; `openInstallSettings` never resolves → coming to the front (`onForeground()`, fed by `AppState`) reads `canInstall` again and moves to `ready`, and `install()` works; `openInstaller` rejects with anything else, or is called while one call is pending → status `failed` with the installer reason; `model.test.ts`: the new event and state.
- [x] **Step 2:** implement: `openSettings` stops at opening the page; an `onForeground` the hook wires to `AppState`; a pending flag for the installer call. Component test of `VersionRow` in the failed state. Commit `fix(mobile): the installer opens again after a cancel`.

### Task IF2: the emulator (lock)

- [x] As Phase 6's U3: release build N installed, a local record and APK for N+1; _Installer_ → the permission detour → back → Android's installer → _Annuler_ → _Installer_ again → the installer opens; then the install completes and Pocket relaunches on N+1. Screenshots.

### Outcome of wave A (11 December)

Four lanes, one review and one fix round each, all four ready; merged into `audit-round` in plan order with no conflict (`8dd48a4`, `40f8577`, `deb180d` and shared-views before them). `scripts/swarm/check.sh shared web mobile` on the merge: lint, typecheck, 4 943 tests, pass.

**What wave B codes against (as built):**

- **shared-views.** `planBands({groups, lines, planned})` → `PlanBand[]` `{kind, subtotal, groupIds}` in the order income, bill, savings, spending, with `PLAN_BAND_TITLES`, `spokenBandLabel` and `planReceiptLabel`; seed décembre: 258000 / 118848 / 32917 / 51000. `notDueLines(lines, month, ctx)` → `{lineId, dueMonth, amount}` and `notDueAmountText` (_29,99 € · en mars_). `lineMeta`/`spokenLineLabel` take `{groupName?, notDue?}`; `LineMeta.lead`; `metaParts(meta, drop)` moved from mobile into shared (S11: no space before the comma). `editorSummary(form, ctx, monthAmount?)` adds the month's part only when a carry or an override changes the amount. `overrideResult`, `overrideMonths`. `closeEquation(snapshot, month)` → `{terms, result, spoken}` (126,40 € novembre; 777,82 € décembre opened on 6 January); `skippedRows`; `dueBodyText(n)`. `remainingNotCounted` and `CLOSE_COPY.dueBody` stay, `@deprecated`: web-months and mobile-months move their callers to `dueBodyText` and wave B's last merge deletes them. `HeroInput` takes `lines`, `unplanned`, `lineNames` (the contributor only when `lineNames` is passed, current month, negative).
- **web-kit.** `ResultStrip({label?, amount?, suffix?, sentence?, kind, size?, spoken?, className?})` (`apps/web/src/ui/pocket/result-strip.tsx`): a label with a sentence shows the label above it; `suffix` for _par mois_. `Dialog`'s `footer` (pinned, the submit reaches its form by `form={formId}`), `StepButtons pinned`, `Menu sections` (titled sections are groups; delete items last after one divider). `MoneyInText({text, pencil?})` for amounts inside running text.
- **mobile-kit.** `ResultStrip({label?, amount?, suffix?, sentence?, kind, size?})` (`apps/mobile/src/ui/pocket/ResultStrip.tsx`), `StartDaySheet` on it with no visible change; the system menu already had section titles. `MoneyText` widens U+202F (`widenSeparators`, `separator.ts`).
- **installer-fix.** `openSettings` stops at opening the settings page; Pocket reads the allowance again on each return to the front (`onForeground`) and only then hands the file to the installer; a second tap while the page is opening is ignored, and `E_ACTIVITY_ALREADY_STARTED` counts as open; a cancelled installer can be opened again; a failure to open shows the new 09-content string with _Réessayer_. IF2 ran on the emulator on the lane's first commit (release 2000 → local record and APK 2001: the permission detour, the installer cancelled, opened again, the install and the relaunch on 2001; `/private/tmp/pocket-shots/audit-installer-fix/01–09`). The fix round's double-tap change is covered by unit tests only; the gate re-runs the emulator path on the final commit.

**The separator, measured.** Web (Chromium, Google Sans Flex): proportional figures in running text 0,121–0,126 em, so widened to about 0,217 em through `MoneyInText` (`.money-sep`); every `MoneyText` size uses tabular figures at 0,162–0,184 em, left as is. Android (emulator, 420 dpi): 0,16 em at `bodySmall`, widened to 7 px; 0,106 em at `amount.display`, widened to 0,201 em. The strings keep U+202F everywhere; tests check it.

**Decided between waves (orchestrator, from the lanes' change requests):**

1. **Spoken cents under 10 keep their zero** (`a4a8a32`): `spokenMoney(51205)` is _512 euros 05_, as month-close.md says; it was _512 euros 5_, which a listener can take for 512,50 €.
2. **A bill paid from a pot doesn't choose its group's band.** It never counts in _Charges_, so banding a group by it put Transport under _Charges_ with nothing of its own there. `bandOf` skips those lines (a group of only those keeps its first line's kind). On the seed Transport sits in _Dépenses courantes_ with two rows (Assurance auto, not due, then Carburant), so it has a header. plan.md's drawing, its band rule and its one-line example (now Santé / Coiffeur) changed to match.
3. **Home's negative example reads _dont 942,50 € hors plan_.** The spec's rule (hors plan's total) on the seed gives 942,50 € because décembre already holds 42,50 € of hors plan; the example was wrong, not the rule. home.md, 09-content, patterns.md, pocket-components.md and this plan's seed figures changed.
4. **5 of the 11 groups have one row in décembre**, not 7; the seed figures changed.
5. **The strip's planned sentence is spoken with the amount's _prévus_** (_Marge prévue en décembre : 311 euros prévus de plus que les revenus prévus_), the one rule for planned amounts; the web passes the same `spoken` text.

**Carried to wave B (review nits the lanes left, now owned by a wave B lane):**

- mobile-plan: Android's `ResultStrip` figure and suffix can't wrap; at 200 % a large set-aside with _par mois_ overflows. Let the row wrap under the label (the file is the lane's for this fix).
- web-plan: the web strip announces the bare label when a result goes back to not computable; it should announce nothing. `overrideResult` names the month without its year while `overrideMonths` can span two years: add the year when it isn't the current one (shared, this lane's one exception, with a test).
- web-plan and mobile-plan: `editorSummary` explains only the carry when a month has both a carry and an override; show the override's amount and keep the carry part.
- Every wave B lane: running text with an amount goes through `MoneyInText` (web) or `MoneyText`/`widenSeparators` (Android); `ComingMonthRow` still calls `formatMoney` directly (mobile-months).
- Not taken: the web strip's cross-fade (a fade-in instead, never rolls, meets the spec's intent), the menu's keyboard-opened position (Chromium never sends 0,0), an archived group's band in its archive month (an edge the seed never reaches; backlog).

**Cost.** `wave-cost.py wf_694514e6-cdd`: weighted 10,57 M tokens (cache read 59,54 M, cache write 1,74 M, output 0,49 M), 14 agents, 48 minutes. Lanes removed.

**Tooling.** The workflow ran from a stale copy (base `phase-audit`, lane start ref `paudit/<lane>`); the lanes found `audit/<lane>` themselves. Wave B runs it by `scriptPath` from `.claude/workflows/pocket-wave.js`.

---

## Orchestrator, between waves

Merge A (shared-views first), run `scripts/swarm/check.sh shared web mobile`, confirm the interfaces wave B codes against (above), write _Outcome of wave A_.

## Lane web-plan (wave B)

**Owns:** `apps/web/src/app/(app)/plan/**`, `apps/web/src/ui/plan/**` (except `pot-tile.tsx`), `apps/web/src/app/setup/steps/{lines-step,already-step}.tsx`, `apps/web/src/app/(app)/ahead/**` (H1), `e2e/plan.spec.ts`, `plan-rollover.spec.ts`, `plan-instalments.spec.ts`, `ahead.spec.ts`.

**Reads:** plan.md in full; setup.md § Step 5, § Step 6; ahead.md § Content hierarchy; pocket-components.md (Group header, Result strip); the shared-views and web-kit interfaces.

- [x] **Task WP1, the list:** `buildPlanView` returns `bands` (from `planBands`) and rows with `notDue` (from `notDueLines`), and `closedPlanView` bands from the snapshot; `plan-screen.tsx` renders the receipt (`plan-summary.tsx`), band headings (h2) and groups (h3) in `surfaceContainerLow` containers, one-line rows, quiet adds (`Button tone="muted"`), keyboard order and _Monter_/_Descendre_ inside a band; P8's empty detail pane; P9's two-line rows below 600 px. Tests: `plan-view.test.ts`, `line-row.test.tsx`, `group-header.test.tsx`; `e2e/plan.spec.ts` updated (summary text with its operator, one-line groups' menus through the row), with the seed's figures unchanged.
- [x] **Task WP2, the editor:** P10 (the selected row's month amount into `editorSummary`), P11 (existing line: _Montant_, _Fréquence_, then _Nom_, the collapsed _Genre_ with _Changer_, _Groupe_; `FIELD_ORDER` follows), P4's _Groupe_ section in the ⋮ menu and the row's right-click; P15's strip in the override dialog (`overrides-section.tsx`, also used from Activity's line header), P16's months; instalment and set-aside with the strip in the pinned footer (P12). Tests: `line-editor.test.tsx`, `override-dialog.test.tsx`, the form tests, `plan-instalments.spec.ts`.
- [x] **Task WP3, setup and Ahead:** steps 5 and 6 with `StepButtons pinned` and the strip (step 6 `display`, ink), step 5's not-due rows and quiet adds, S4 per point 3; H1 on Ahead. `plan.spec.ts`'s setup run and `ahead.spec.ts`. Screenshots per the Gate. Commit per task.

## Lane web-accounts (wave B)

**Owns:** `apps/web/src/ui/accounts/**`, `apps/web/src/app/(app)/accounts/**`, `apps/web/src/app/setup/steps/pots-step.tsx`, `apps/web/src/ui/plan/pot-tile.tsx`, `e2e/accounts.spec.ts`, `pot-flows.spec.ts`, and `plan.spec.ts`'s setup step 3 block only (merge after web-plan).

**Reads:** accounts.md in full; setup.md § Step 3; pocket-components.md (Nested pots).

- [x] **Task WA1:** `comptesView` returns accounts with nested `pots` and `unassigned` (reuse `accountDetail`'s `inside`); one nested pot row in `parts.tsx` (`amount.body`, `bodySmall` bar and lines) with or without a selection; the _Poches_ section gone, its empty state under the savings account; A2's pot detail as accounts.md § Pot detail draws it; setup step 3 with the same rows. Tests: `accounts-view.test.ts`, `accounts-screen.test.tsx`, `pot-tile.test.tsx`; E2E updated, figures unchanged. Screenshots. Commit `feat(web): pots nested under their account`.

## Lane web-months (wave B)

**Owns:** `apps/web/src/ui/close/**`, `apps/web/src/app/(app)/close/**`, `apps/web/src/ui/reports/**`, `apps/web/src/ui/home/**`, `apps/web/src/app/(app)/page.tsx` and its loader, `e2e/close.spec.ts`, `reports.spec.ts`, `home.spec.ts`.

**Reads:** month-close.md in full; reports.md; 08-data-viz.md § Series colors; home.md § States, § Interactions, § Accessibility.

- [x] **Task WM1, the close:** C1 (the summary reuses step 3's block); C3 (`closeTable` gains the equation and skipped rows; Hors plan with _rien de prévu_; the equation in the _Réel_ column at the table's end, in the open step 2 and the summary); C5 (the one sentence, `remainingNotCounted` gone); C4 (stacked rows below 600 px in the summary); C7. Tests: `close-view.test.ts`, `close-screen.test.tsx`; `close.spec.ts` with novembre and décembre on 6 January (Review Focus 2).
- [x] **Task WM2, Reports and Home:** R1 (column order, weight 600 on the first two, `outlineVariant` income with its `outline` edge; the compact rows in the same order); M1 (the home loader passes `lines` and `unplanned`; the hero's named part a link to `unplannedActivityHref` / `lineActivityHref`). Tests: `reports-view.test.ts`, `hero-card-over.test.tsx`; `reports.spec.ts`, `home.spec.ts` (the 900 € expense). Screenshots. Commit per task.

## Lane mobile-plan (wave B)

**Owns:** `apps/mobile/src/ui/plan/**`, `apps/mobile/src/app/(tabs)/plan*`, `apps/mobile/src/app/plan/**`, `apps/mobile/src/ui/setup/steps/{LinesStep,AlreadyStep}.tsx`.

**Reads:** as web-plan; `apps/mobile/AGENTS.md`.

- [x] **Task MP1, the list:** `planView` returns bands and not-due rows; `PlanSummaryFigures` the receipt (operator, rule, `display` margin; stacking at large font kept); `PlanScreen` band headers, containers, one-line rows (`PlanLineRow` with the group's name, `onLongPress` opening the editor's menu), quiet adds; `PlanSkeleton`; P13 (dark segmented button tonal), P14 (_· hors ligne_, dimmed adds). Tests: `plan-data.test.ts` (the yearly-line test becomes the not-due row), `PlanSummaryFigures.test.tsx`.
- [x] **Task MP2, the editor and forms:** P10 (the editor computes the month's `PlannedLine` from the cache, or the summary for months older than the cache, as Plan does), P11 (`LineFields` `order: "existing" | "new"`; the setup sheet passes `"new"`; `line-form.ts`'s `FIELDS` follows), the _Groupe_ section (one menu builder shared by PlanScreen and the editor, in `plan-actions.ts`); P15 (`OverrideSheet` gets `rules` for the weekly base, the strip in `FormSheet`'s action), P16, P17; `PlanFormScreen`'s strip above the button for instalment and set-aside (P12). Tests: `LineFields.test.tsx`, `line-form.test.ts`, `OverrideSheet.test.tsx`, the form tests.
- [x] **Task MP3, setup:** step 5's not-due rows and quiet adds, its margin through `ResultStrip`, S4 per point 3; step 6 `real`, `display`. Emulator (lock): Plan, the editor on Cadeaux and Loyer, a long-press on a one-line group, the override and both forms, setup 5 and 6; 100 % and 200 %, light and dark, offline. Commit per task.

## Lane mobile-accounts (wave B)

**Owns:** `apps/mobile/src/ui/accounts/**`, `apps/mobile/src/app/(tabs)/accounts*`, `apps/mobile/src/ui/setup/steps/PotsStep.tsx`.

**Reads:** as web-accounts.

- [x] **Task MA1:** `comptes-model.ts` nests pots and `unassigned` in each account (extract `inAccount` from `detail-model.ts`); `ComptesScreen` without the _Poches_ section; `PotTile` → a nested pot row in `amount.body` (`PotBar` reused); `ComptesSkeleton`; setup step 3 with the same rows; A2 checked against accounts.md § Pot detail. Tests: `comptes-model.test.ts`, `parts.test.tsx`, `ComptesScreen.test.tsx`. Emulator (lock, after mobile-plan): Comptes and step 3 at 100 % and 200 %, light and dark. Commit `feat(mobile): pots nested under their account`.

## Lane mobile-months (wave B)

**Owns:** `apps/mobile/src/ui/close/**`, `apps/mobile/src/app/close/**`, `apps/mobile/src/ui/home/**`, `apps/mobile/src/ui/activity/{days,copy}.ts`, `apps/mobile/src/ui/add/AddScreen.tsx` (the step title only).

**Reads:** month-close.md; home.md § States, § Interactions; 03-typography § Money.

- [x] **Task MM1, the close:** C1 (one leftover block for step 3 and `ClosedSummary`), C3 (`closeLinesView` gains the equation and skipped rows from `effects.skippedLineIds` / the preview; Hors plan's anatomy; `LinesContent` renders them), C5 (`remainingDueText` and its step-bar line gone). Tests: `close-model.test.ts`, `CloseParts.test.tsx`, `CloseScreen.test.tsx`.
- [x] **Task MM2, Home and the money sweep:** M1 (`home-model.ts` passes `lines` and `unplanned`; `HomeHero` renders the named part as a pressable, its own focus stop, wired to `openLine`); the separator in the hero's odometer; D2 (_450,00 €_) and V2 (day totals with cents), plus any real amount still formatted without `centsMode: "always"` (`ui/activity/copy.ts`). Tests: `HomeHero.test.tsx`, `days.test.ts`. Emulator (lock, last): the close on 6 January and novembre's summary, Home negative and its link, 100 % and 200 %, light and dark. Commit per task.

### Outcome of wave B (11 December)

Six lanes, one review and one fix round each: five ready, web-plan with one important finding left (the override sheet still offered months where the line plans nothing), fixed after the merge. Merged into `audit-round` in plan order with no conflict. Cost: `wave-cost.py wf_10e12f3b-26d`, weighted 32,37 M tokens (cache read 226,71 M, cache write 3,99 M, output 0,94 M), 18 agents, 57 minutes. Lanes removed.

**What changed in shape (for local-first's LC wave, which rewires these loaders and views onto the local store):**

- **Web Plan** (`apps/web/src/ui/plan/plan-view.ts`): `buildPlanView` returns `bands` (`planBands`) and each group's rows with `notDue` (`notDueLines`); `groups` is the bands flattened (setup step 5 re-sorts by `sortOrder` with `stepGroups`). `closedPlanView` takes band totals from the snapshot. New: `plan-band.tsx` (`BandHeading`, `NoLineSelected`), `group-moves.ts` (`bandNeighbour`, `groupMovePatches`: moves stay inside a band; the two groups swap their `sortOrder`), `use-open-key.ts`. `plan-summary.tsx` is the receipt. The override sheet (`overrides-section.tsx`: `dueMonths`, `overrideSheetMonths`) offers only months where `plannedIn` is true and hides _Changer pour un mois_ when none is; `overrideResult` takes `current` and names another year's month with its year.
- **Web Activity** (`load-line-header.ts`): `LineHeaderData.planned` (`plannedIn` for the month); `lineHeaderMenu` drops _Changer pour ce mois seulement_ when false.
- **Web Comptes** (`apps/web/src/ui/accounts/accounts-view.ts`): `comptesView` nests pots under each account (`hasPots`, `emptyPotsUnder`, `unassignedOf`); the flat `pots` list is gone; `potItem.nestedSpoken` (shared `nestedPotSpoken`). `PotTile`/`PotRow` deleted; `pot-tile.tsx` now holds setup step 3's `setupPots`/`SavingsPots`. A2: no _Voir le virement à faire_ link in the pot detail.
- **Web close** (`apps/web/src/ui/close/`): `closeTable(snapshot, lines, month, skipped?)` adds Hors plan's _rien de prévu_, skipped rows and the equation; `openSkipped(preview, overrides)`; the open-close loader (`load-close.ts`) now returns the month's `overrides` (new `listMonthOverrides` in `server/services/months.ts`). New e2e `close-january.spec.ts` and `close-kit.ts`.
- **Web Reports/Home/Ahead**: `MONTHLY_COLUMNS`, `SERIES_LOOK` in `reports-view.ts`; `heroView` gets `lines`, `unplanned`, `lineNames` from the home loader, the contributor a link (`heroContributorHref`); Ahead's `margin-first.ts`, its rows indented under _Marge prévue_, bar values shown.
- **Android Plan** (`apps/mobile/src/ui/plan/plan-data.ts`): `planView` returns `bands` and each group's `rows` with not-due lines; the app's `meta-parts.ts` deleted for shared `metaParts`. New `editor-month.ts` (`editorMonth(view, lineId, ctx)`: the month's amount from the cache, the server summary for older months; a closed month's carry read from its rollover entries), `PlanDialogs.tsx`, `override-sheet.ts` (`overrideSheetMonths`, `overrideOffered`, `overrideStripSentence`), `lineMenu` in `plan-actions.ts` (the Groupe section; Activity's _Changer pour ce mois seulement_ only when `plannedIn`). `LineFields` takes `order: "existing" | "new"`; `PlanFormScreen` a `strip` slot; `OverflowMenu` titled sections; `RadioGroup` `focusOnMount`; `Checkbox` a `detail` slot.
- **Android Comptes** (`comptes-model.ts`): `inAccount(account, pots)` (moved from `detail-model.ts`) shared by the account detail and Comptes; each account item carries its pots; the flat `pots` replaced by `hasPots`. Comptes and the detail screens sit in a gesture-handler root (the pending row's swipe crashed a dev build without it).
- **Android close and Home** (`close-model.ts`): `equationView`, `stepLinesView(preview, {lines, groups, firstMonth, overrides})` (step 2 built from the live preview, so it lists what the close will record), `openSkipped(preview, overrides)`, `LeftoverBlock`; `remainingDueText` and `CloseStepBar`'s `remaining` gone. `heroView` gets lines, hors plan and names; `HomeScreen` passes `onContributor`.
- **Shared**: `remainingNotCounted` and `CLOSE_COPY.dueBody` deleted; `CLOSE_COPY.nothingPlanned`; `nestedPotSpoken`, `unassignedSpoken` (`ui/accounts.ts`); `skippedRows` takes a close stored without `replacedOverrides`.

**Decided between wave B and the gate (orchestrator):**

1. **A skipped line's usual amount** is the owner's own non-zero override for the month, else the line's amount, on both apps (the server's rule; the web used the month's plan, carry included).
2. **The keep option's amount has its cents** (_150,00 € de moins à dépenser en décembre._): X3, a real amount always shows its cents; month-close.md and pocket-components examples changed. The title _Comment couvrir ces 150 € ?_ is unchanged.
3. **Setup step 5 lists groups in the owner's order**, no bands (setup.md draws none).
4. **Docs drawn as built**: accounts.md's web list pane (the nested row, also narrow), pocket-components § Pot tile (no web link, A2), month-close.md's summary figure (`amount.display`, C1), setup.md step 3 (Comptes' nested row: bar, target line).

**Follow-ups (not this round):**

- After a font-scale change Android rows don't restack until the app restarts (font scale isn't read live); seen by two lanes, existing behaviour.
- Android `RadioGroup` option descriptions don't widen U+202F (the close's keep sentence once over 1 000 €).
- Three validations made inside the close stayed _pas encore envoyées_ on the emulator with today pinned (likely dated after the pinned day); checked again at the gate.
- `unassignedOf` shows a negative _Non attribué_ when the pots hold more than the account; both apps agree and the parts still add up; setup hides it behind its over-balance sentence.
- An archived group's band in its archive month (wave A's nit).
- TalkBack's focus after _Changer_ (Genre) is unit-tested only.

## Gate

Run on 11 December. `audit-round` is 79 commits ahead of `main`; the gate added seven fixes on top of wave B (39e6c15 → 5ca35a5). Nothing is pushed, merged into `main`, deployed or published.

**Local CI.** `E2E_SHOTS=1 pnpm verify --docker` in a clean worktree (`.claude/worktrees/gate-verify`): on 39e6c15, all checks passed in 184 s, 133 E2E passed. On the final commit 5ca35a5: unit and integration tests, the Android bundle, the Docker images and smoke test passed; the E2E step had one failure, `bars.spec.ts` compact Home timing out in its scroll wait. The spec alone then passed 12 of 12, and the whole suite again 133 of 133 (`pnpm --filter @pocket/web e2e`), so a timeout under load, not a code fault (nothing on Home changed since 39e6c15). The gate's fix agents ran `scripts/swarm/check.sh web` (1 818 tests, E2E 23 of 23) and `check.sh mobile` (2 150 tests): pass.

**Fixed at the gate.**

- Web: the bolt in a line's meta trimmed to its ink (S11); dark draws the selected segment tonal (P13); the pot detail pane's figures widen the separator (X3); the line editor's pinned _Annuler_ / _Enregistrer_ sit on the pane's surface.
- Android, at 200 % text: a group header's name wraps and its total goes under it from 130 % (_Abonnements_ was cut); detail screens' titles wrap from 130 % instead of ending in an ellipsis (_Paiement en plusieurs fois_); opening a select puts the keyboard away, so it no longer comes back after picking a month on _Mettre de côté_. Screenshots in `/private/tmp/pocket-shots/audit-gate-a11y/`.
- Doc, decided by the orchestrator: system-components' detail bar title is "one line, ellipsis; from 130 % font scale it wraps", as 10-accessibility forbids clipped text at 200 %.

**Android figures** (emulator, 100/200 %, light/dark, `/private/tmp/pocket-shots/audit-gate-android/`, 294 files). Every seed figure matches: Plan's receipt 2 580 / 2 027,65 / 552,35 and its bands (2 580, 1 188,48, 329,17, 510), Transport's two rows in _Dépenses courantes_, the five one-row groups, Cadeaux's _150 € en décembre, dont 30 € reportés de novembre_, Comptes' Livret A 6 200,00 = 1 800,00 + 4 080,00 + 116,68 + 203,32, novembre's close 126,40 €, décembre's close on 6 January 777,82 € (_882,82 € restaient le 4 janvier, moins 105 € reportés sur Cadeaux_), Home negative −114,35 € _dont 942,50 € hors plan_. Setup step 5's _Marge prévue_ 582,35 € is 30 € above Plan's 552,35 €: setup has no carry, and setup.md draws 582,35.

**Validations inside the close** (wave B's follow-up): on the emulator, Électricité and Provision validated inside décembre's close were sent (`POST /api/sync 200`) before the close and show in Activity with no unsent mark. Not reproduced; the follow-up is closed.

**Installer (IF2) on this round's code: passed.** Release 3000 → 3001 through a local `pocket.apk.json`: _Rechercher une mise à jour_ → _Installer_ → the permission sentence and _Ouvrir les réglages_ (a double tap opened one settings page, not marked failed) → allowed → Android's installer opened by itself → _Cancel_ left _Nouvelle version disponible_ / _Installer_ → _Installer_ again opened the installer without restarting Pocket → Play Protect → 3001 installed and relaunched; _Réglages_ shows _Pocket 0.1.0 (3001)_.

**3-second test, web** (after the gate's fixes). Fixed: P1, P2, P4, P6, P8, P11, P12, P13, P15, S1, S3, S4, S11, A1, C1, C3, C4, C5, M1, H1, X3, X9. Partly: P9 (the 1 440 px list cuts names), A2 (180 € still shows three times, as accounts.md draws it), C7 (the equation's _Reste du mois_ then the big figure in the open flow), R1 (the chart's Dépenses bars still the heaviest). Can't judge: P10, P16.

**3-second test, Android.** Fixed: P1, P2, P6, P7, P10, P11, P13, C1, C3, C5, M1, M2, S1, S2, S3, S4, S7, S11. Partly: P3 (the group total stays small, off the amount column; the band subtotal carries the weight), P4 (one-row groups, each still with its _Ajouter une ligne_), P12 (the instalment strip is body text), P15 (see owner item 9), A1 and S6 (the pots are as big as their account; nesting is the only cue), C2 (line amounts about as heavy as the kind totals, equal at 200 %), X4. Not fixed: A4 (the loan row still says _33 paiements sur 48_), M4 (Home's banner pushes the hero down; at 200 % banner and hero fill the screen), S8 (_Espèces / Espèces_). Can't judge (not shot): P14, P16, P17, A2, A5, M3, M5, M6, S9, S10, the Activity and Add findings.

**For the owner (not fixed; each needs a design decision the docs don't make, or changes what they draw):**

1. Ahead's rows are rounded to the euro per cell (Phase 5 rule, exact amount in the tooltip), so they don't add up to the rounded margin (583 vs 582).
2. The close equation shows _− 0,00 €_ rows in an empty month.
3. At compact width the web close has two real-amount columns.
4. The web over-plan tag breaks the _Prévu_ column.
5. Web dialog titles scroll out of view (as designed: only the footer is pinned).
6. One pot, two wordings: _prélevé en juillet_ on Comptes, _objectif juillet_ in setup; its avatar differs too.
7. Web layout: Comptes is cramped at 375 px; Plan's list is narrow at 1 440 px (P9).
8. Plan, both apps: a band and its only group show the same name and figure one under the other (_Revenus 2 580 €_ twice, _Épargne 329,17 €_ twice), as plan.md draws it.
9. The month override's strip compares with the line's usual amount (_Cadeaux : 200 € en décembre au lieu de 120 €_) while décembre plans 150 € with the carry; plan.md's rule says "usual amount", its examples have no carry.
10. Android at 200 %: Plan's receipt stacks and _Marge prévue_ loses its lead over the lines above it; the instalment form leaves only a sliver above the keyboard with the strip and button pinned.
11. Android close step 2 shows no figure on first view: the result (777,82 €) comes after _Toutes les lignes_, and the pinned _Continuer_ covers the equation's start.
12. Comptes, Android: under the 180 € transfer card, Voyage's 1 800,00 € and Épargne générale's 4 080,00 € outweigh Livret A's 6 200,00 €.
13. The line editor's sentence keeps a past start month (_Loyer : … automatique, à partir de janvier_, start 2026-01), as plan.md draws it.

**Follow-ups (not this round).** Wave B's list stands, less the validations item. Added: the set-aside field's € sits below the figure's baseline (cosmetic); Épargne's group lacks a divider between its rows on Android; the emulator's debug build lost its app data in the installer run (a new session points it at Metro with `debug_http_host=localhost:8081`).

## Shipped

Shipped on 11 December, on the owner's word ("Ship fully", relayed by the coordinator).

**Merged:** `audit-round` pushed to origin; `main` fast-forwarded from `f9345a3` to `bbed03e` and pushed.

**Deployed** (11 December, 23:19 Paris):

- **Before:** production ran `b1b8828` (Phase 6). `.env.production` sets neither `POCKET_E2E` nor `POCKET_TODAY`. A standalone backup first (`pocket-20261211-221831.sql.gz`): 16 transactions, 10 lines, 3 accounts, 1 pot, 0 month closes, 24 `sync_ops`, 0 check-ins, 8 migrations. The round has no migration.
- **Deploy of `bbed03e`:** `deploy/deploy.sh` from a clean worktree (its own backup `pocket-20261211-221925.sql.gz`); web container healthy; `/api/health` reports `bbed03e`.
- **After:** every row count unchanged, 8 migrations, no error in the web logs. `/`, `/plan`, `/activity`, `/accounts`, `/accounts/pots/…`, `/ahead`, `/ahead/year`, `/reports`, `/subscriptions`, `/check-in`, `/settings`, `/add`, `/close/2026-11`, `/close/2026-12`, `/setup/lines`, `/setup/already`, `/api/bootstrap`, `/api/settings`, `/api/months/2026-12/summary`, `/api/export.json`, `/api/app/release` answer 200.

**APK:** built from `bbed03e` by `deploy/publish-apk.sh` in the same clean worktree (no `apps/mobile/.env`), signed with Pocket's release key (the pinned certificate), `versionCode` 1119 (47 MB). Published at `https://pocket.matthieu-mnz.fr/pocket.apk` (200, `application/vnd.android.package-archive`); `GET /api/app/release` answers `{versionCode: 1119, commit: bbed03e, sha256: 3f6f886c…}`, and the served file's SHA-256 matches it. Phones on 1038 are offered it through the in-app update.

**Still open, on the roadmap** (Phase 7 card, _From the audit round_): the gate's 13 design questions for the owner, asked at Phase 7's kick-off, and the follow-ups for the polish lane and the a11y-pass. Local-first's wave LC reads _Outcome of wave B_ above.

**Cleaned up:** every wave A and B lane, both gate lanes, the fix agents' worktrees, the verify and ship worktrees. Lane branches stay locally.
