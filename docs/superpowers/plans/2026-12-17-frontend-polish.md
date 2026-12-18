# Front-end polish round: map, audit, review, fix, verify

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Orient with `graphify query` before reading code (CLAUDE.md § graphify). The audit's own deliverables are in [`AUDIT/`](../../../AUDIT/SUMMARY.md); this plan is the record for later sessions.

**Goal:** the owner's words, 17 December 2026: "Turn it into a polished, consistent, production-quality application", by a coordinated swarm that maps the whole front end (web `apps/web`, Android `apps/mobile`), audits everything, critically evaluates every finding and fixes accordingly, then verifies until a full pass finds nothing meaningful. The owner left right after asking and asked for full autonomy.

**Architecture:** no new architecture. The design system already has one source of truth (`docs/design/tokens.json` → `packages/tokens` → web CSS variables and the Android theme); the round enforces it, fixes defects at the shared component first, and polishes screens toward their locked prototypes, never away from them.

**Branch:** `polish-audit`, cut from `main` at `03e204f2`. The swarm scripts name a round's base `<round>-round` and its lanes `<round>/<lane>`, and git can't hold `polish-audit` beside `polish-audit/<lane>`, so the round is called `polish` and `refs/heads/polish-round` is a symbolic ref to `polish-audit` (removed at the end). Nothing is pushed, merged into `main`, deployed or published: those wait for the owner.

## What this round takes from earlier ones

- `main` at `03e204f2`: Home, Comptes, Plan, Activité, À venir and Abonnements redesigns built and shipped on both apps; the Rapports, Clôture and Point de la semaine prototypes are locked (17 December) — see _Decisions_ for what was found built.
- Phase 7's polish lane carried items (roadmap, _From the audit round_ and _Left by local-first_): read by the auditors and either fixed here or carried again with a reason.

## Decisions

Numbered as in [`AUDIT/decisions.md`](../../../AUDIT/decisions.md), which holds the full log with reasons.

## Waves

The audit (Phase 1 map, Phase 2 eleven auditors, Phase 3 two reviewers and a consolidator) produced [`AUDIT/findings.md`](../../../AUDIT/findings.md): 185 findings under 30 root causes. Its _Fix lanes_ section is the lane cards: each lane's task is its row there (findings, owned paths, dependencies, checks) and every finding ID in that row, read in the ledger's _Findings_ and _Root causes_ tables. Lanes run with `pocket-wave` (`phase: "polish"`, lanes `polish/<lane>` from `polish-round` = `polish-audit`).

| Wave | Lanes                                                                                                                                    | Starts after                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| A0   | tokens-shared (docs, tokens, `packages/shared` copy and helpers; the orchestrator's paths, delegated to one lane)                        | the ledger                            |
| A    | web-kit ‖ web-objects ‖ android-kit ‖ android-objects                                                                                    | A0 merged                             |
| B    | web-today ‖ web-plan ‖ web-money ‖ web-months ‖ android-today ‖ android-plan ‖ android-money                                             | A merged, ratchet allow-lists checked |
| V    | fresh verifiers (web tour and click pass, emulator pass, re-audit against the ledger), then fixes, until a pass finds nothing meaningful | B merged                              |

Rules for every lane, beyond `pocket-lane.md`: the ledger's _Rules for every lane_; locks win (D1); D2's three screens are not moved toward or away from their locks; no schema, contract or engine change (D3) beyond the two engine files tokens-shared owns for the require cycle; motion receipts for every touched UI file (D4); targeted checks while building, the full `pnpm verify` once per wave by the orchestrator in a clean worktree.

## Outcome

### Outcome of the audit (17–18 December)

- Map: [`AUDIT/app-map.md`](../../../AUDIT/app-map.md). Screen tours: web `apps/web/e2e/audit-tour.spec.ts` (every route, 360/768/1024/1440, light and dark, console, overflow and axe: all clean before the round) and `audit-clicks.spec.ts` (522 controls activated, no console or page error); Android, 147 emulator shots at 1.0 and 2.0, light and dark, with logcat.
- Eleven auditors, two reviewers, one consolidator: 218 raw findings → 185 in [`AUDIT/findings.md`](../../../AUDIT/findings.md), 0 critical, 20 major, 111 minor, 54 polish, under 30 root causes. The biggest: 23 Tailwind default classes that make no CSS because the token theme resets their scales (RC1), focus rings cancelled by `outline-none` (RC2), Android money strings that skip the U+202F widening (RC8), the object type sizes the locks use but tokens lacked (RC4).
- Rapports, Clôture and Point de la semaine run their pre-lock designs on both apps; rebuilding them is a phase of its own (D2).
- Baseline `pnpm verify` on `03e204f2`: green, E2E 437 passed, 1 skipped (D7).

### Outcome of wave A0 (18 December)

tokens-shared merged (`2b260dba`): object type roles, `narrow` (300) and `compactSmall` (390) breakpoints, palette roles for the locks' segment, month and rule colours (contrast exemption D8), tray shadow, object scrim, hatch and stroke tokens, empty-state lock sizes; in `@pocket/shared`, `plural`, `dayOrdinal`, `parisTime`, the copy objects `OUTLOOK_COPY`, `SUBSCRIPTIONS_COPY`, `ACTIVITY_COPY`, `FAILURE_COPY` and their sentence helpers, the plan band order fixed, the engine's `first-month` ↔ `schedule` cycle broken without a figure change, and a guard (`format/words-guard.test.ts`) against hand-written plurals, with a ratchet on 11 left in `api/`, `keys/` and `views/` files. Open nits carried: `OUTLOOK_COPY.linesMonth` keeps the app's _Mois des lignes_ where the À venir lock's scrubber says _Mois affiché_. Cost: weighted 6.32M, 4 agents.

### Outcome of wave A (18 December)

Four lanes, each reviewed and fixed once, merged into `polish-audit` (merges of `worktree-wf_d3558505-f2b-12`, `-9`, `-14`, `-6`), then one integration commit (`ca601f48`).

- **web-kit** (`9b58027d`): the RC1 dead classes, RC2 focus rings, RC4 type roles, RC5 breakpoints, RC19 flush buttons and RC24 nowrap swept over `apps/web/src` outside the objects; `useModalDialog` replaces five dialog lifecycles (RC18), and it keeps a dialog closed when Next hides and shows its screen again (the reviewer's must-fix, with lifecycle tests); top app bars stop putting a back arrow before the title from medium up; form helpers in `ui/system`; dead modules deleted (RC17); the ratchet guards in `ui/system/tokens-usage.test.ts`, with allow-lists naming exactly what Wave B still has.
- **web-objects** (`a4354943`): `PickRow`, `Tray`, `PocketClose`, `PocketSkeleton`, `MonthHeaderSkeleton`, `ClosedMonthNote`, `SheetError`, the page column, the `EmptyState` lock variant and `chart-marks.ts`, each with tests and a kit entry, measured against the locks' CSS; the sweeps over its own files.
- **android-kit** (`cc91874e`): `MoneyInText` and the money-in-JSX scan (RC8), `FieldRow` (RC9), `StoreGate` (RC21), one `ConfirmDialog` and one `OverflowMenu` out of `ui/plan` (RC27), the `EmptyState` lock variant, spoken amounts from cents at the ledger's sites (AS-05), the kit-literals ratchet. Its motion owners' move needed a contract change, applied by the orchestrator.
- **android-objects** (`b3e33737`): the Ticket slot, `PocketFigure`, type roles and hatch tokens in the objects and bars, the thin gap widened in the objects' amounts.
- **Integration** (`ca601f48`): the motion owners' new paths and regenerated coverage; four more TalkBack labels from cents; `AmountEntry`'s supporting text widened, with a guard test that fails on the old code; web ratchet entries web-objects fixed removed; the scrubber named _Mois affiché_. Then `6e9c1d35` moved the shared package's last hand-written plural and _1er_ rules to the helpers. Decisions in D9.
- **Checks**: `scripts/swarm/check.sh web mobile shared` on the merged tree: motion, lint, typecheck pass, 9300 tests passed, 2 skipped. `pnpm motion:check` and `pnpm motion:test` pass.
- **Carried to Wave B** in the lanes' notes: `useModalDialog` in `ui/objects/sheet.tsx` (web-today), the ticket strip's clipped focus ring (WT7), the skeleton month name on a payday start, Plan's month row at 360 px with the check, ArchivedLines' back arrow, `Tray` on Abonnements' wide layout, `PickRow`'s narrow column at the lock's 350 px, the À venir stack band (368–389 px), the `-ms-3` back-arrow wrappers, ForecastBar's spoken suffix, `onChoice` optional on `TicketFace`, Comptes' spoken foot total and `looseText` widening, the Activité search render-time write (AS-16), and device shots of the sheet and slip amounts (AS-15).
- **Left for Wave V**: wiring tests the reviewer asked for (the `useModalDialog` hook as a whole, the menu's first-item focus, the month list header at medium, `MoneyField`'s focus swap), `EmptyState` lock dropping a `body` silently, `FieldRow` losing its chevron when it stacks, the unused `{ grouped }` option of `amountInputText`.
- **Cost**: weighted 29.30M (implement 23.63M, fix 2.68M, review 2.39M, re-review 0.60M), 16 agents.

### Outcome of wave B (18 December)

Seven lanes in two workflows (web: `wf_3d4d4291-87d`, Android: `wf_ccfc2829-9fc`), each reviewed and fixed once, merged into `polish-audit`, then two integration commits (`743b4d0c`, `200232d7`) and one for shared pieces (`fb5a6911`).

- **web-today** (`52fa7eec`): Add on a phone opens the sheet holding a refused field; a line's month in Activité shows the whole bar with the line pressed; the editor stacks under 300 px; `useModalDialog` in the object sheet; Home's page column; the foreign spec patch applied by the orchestrator.
- **web-plan** (`0e8f0d9a`): setup step 5 on Plan's locked editor and bars (WP-10), ArchivedLines' back arrow gone from medium, Abonnements' tray on the wide layout, WT1's month row at 360 px, lock icons, Groupes header, list-detail grid, Abonnements copy and pick rows. Open: the setup editor's month scope and tray margin (two important review findings), the legacy instalment dialog (WP-11, needs web-today's purchase test), four nits.
- **web-money** (`1855dd3f`): À venir and Comptes to their locks' sizes and copy (`OUTLOOK_COPY`), PocketClose, the year grid removed, the scrubber _Mois affiché_, ahead.spec's lock wording.
- **web-months** (`068f1593`): Rapports, Clôture, Point, Réglages, keys and public pages' defects fixed without leaving their pre-lock designs (D2); _Terminer_ returns to the screen.
- **android-today** (`93adbf04`): the weekly line back on a line page, an empty line keeps its pocket, the bench seed's November, device shots. Open: the editor's raw inputs (RC9) need two system parts, `InlineTextField` and `EntryAmountField`.
- **android-plan** (`4ec79b44`): Plan's captions and split, the line editor on FieldRow, À venir origin-aware Back, Abonnements on the Ticket slot, `OUTLOOK_COPY.linesMonth`, ForecastBar's spoken suffix. The orchestrator replaced its Abonnements Back (RC26) with `dismissTo` and restored two cumulative receipts.
- **android-money** (`bed11a9d`): Comptes, the account forms, the archive empty state, Réglages' sections and targets, devices. Open: `+ Ajouter`'s menu hint needs a `Button` trailing icon (AM17).
- **Checks**: `scripts/swarm/check.sh web mobile shared` on the merged tree: motion, lint, typecheck pass; 9318 tests passed, 2 skipped. `pnpm motion:check` passes.
- **Verify on the Wave A tree** (`b6c7a274`, clean worktree, before Wave B merged): unit, Metro bundle and motion pass; E2E 487 passed, 4 failed. Two were load timing (visual's axe saw a fade mid-way, the click probe hit its 5 min limit; visual passes alone). Two were real: ahead.spec's stale wording (fixed by web-money) and `/subscriptions` asking for 405 kB of JavaScript against its 393 kB budget (Wave V).
- **Cost**: weighted 41.35M (web 19.59M, 14 agents; Android 21.76M, 12 agents).

### Outcome of wave V (18 December)

Three fix lanes ([`AUDIT/wave-v.md`](../../../AUDIT/wave-v.md), workflow `wf_a366806e-762`) closed what waves A and B left open. v-web-plan (`d2917be8`) fixed setup step 5's editor, the legacy instalment dialog and Abonnements' first load. v-web-polish (`30cb3678`) moved À venir to the lock's column, added the wiring tests and the 350 px `slim` step. v-android (`8a7174bc`) added `InlineTextField` and `EntryAmountField` (RC9, AS-09), Abonnements' Back with `dismissTo`, Rappels' two targets and `+ Ajouter`'s trailing icon.

The integration (`050973fa`, `13ef0ca6`) added cumulative receipts, formatted two design docs, and made `SUBSCRIPTIONS_COPY.inPlan` take a nullable day.

**Checks.** The full `pnpm verify` on `13ef0ca6` passed unit, Metro and motion. E2E had 505 passed and 17 failed:

- À venir and Abonnements at 200 % zoom
- setup's line editor at short heights
- _8 245_ on À venir
- `/confidentialite` at 304.5 kB
- the click probe

Lane v-e2e fixed all of them (merged at `afefc81b`). The cause of the last one was in the spec: it waited forever for a _Fermer_ that WS-16 hides from medium up (D12). The strict audit tour on the same tree was clean everywhere.

**Cost.** Weighted 15.49M, 12 agents, plus v-e2e at about 0.2M.

### Outcome of the fresh verification (18 December)

Four fresh verifiers (workflow `wf_24a861bf-ed1`) re-checked every finding against the code, and checked Android on the emulator (`/private/tmp/pocket-shots/verify-android`). Their verdicts:

- 165 fixed
- 13 still open
- 7 deferred
- 22 new defects, mostly polish: spoken amounts not built from cents, a few _0 … s_ plurals, z-index and breakpoint literals left on the allow-lists, a skeleton on the old column, the loan menu's _Supprimer_ and the dialog title size on Android

The orchestrator fixed four shared leftovers: `OUTLOOK_COPY.lines`, the unused banner strings, the amount field's doc (D11) and the `inPlan` doc comment. Everything else became wave W.

**Cost.** Weighted 7.70M, 4 agents.

### Outcome of wave W (18 December)

Three lanes ([`AUDIT/wave-w.md`](../../../AUDIT/wave-w.md), workflow `wf_4f60c805-461`), each reviewed (Android ones fixed once), merged with an integration commit (`4d4df60d`).

- **w-web-system** (`d330b9ff`):
  - named z layers, so the z-index allow-list is empty (WS-18)
  - named breakpoints and container steps, so the RC5 and object allow-lists are empty (WS-07a/b)
  - amount roles `step`, `potGoal` and `entryPane`; the font-size scan now covers `clamp()`/`min()`/`max()` (WS-04b)
  - pace amounts that no longer break mid-figure, with an E2E test
  - Abonnements' skeleton on the page column
  - `object.sectionTitle`'s own axes
  - `dayOrdinal()` in the last two web files, and a web words guard
- **w-android-copy** (`b92d1f84`):
  - spoken amounts from cents for _Fin du mois_, Plan's changes and the forecast band (D9, AS-05)
  - `plural()` for Clôture and search
  - copy moved into the copy files (AS-12a/b)
  - `addedText` (RA-06)
  - type roles in `sync-mode`, `safety`, `keys` and `notifications`, with the scans widened to all of `src` (RA-03)
  - _Viser 3 000 €_ widened
  - the filter that closes a line page, Comptes' menu state, the entry field's size step, PlanSplit's zero legend, and the gap in À venir's rows
- **w-android-layout** (`512c7500`):
  - the account form's Switch inline (AP-08)
  - the lock EmptyState's action centred (RA-05)
  - ConfirmDialog's headline title
  - the loan menu's _Supprimer_ in danger with its divider
  - LineFields stacking from 130 %
  - MonthNote's inset, flush text buttons, `breakpoint.slim` in Comptes' savings, and the entry amount's 60 line height
  - `bars/` free of literals; `objects/` from 117 to 107 under a ratchet (AS-10b is partly fixed, D13)
  - the reviewer turned down an unapproved scroll-into-view for Home's opened line; the dock's bottom padding is used instead (D13)
- **Ledger.** 177 fixed, 1 partly fixed, 7 deferred, each with its decision.
- **Cost.** Weighted 11.90M, 10 agents.

## Gate

`pnpm verify --docker` passed in a clean worktree on `c8225ba1`, with E2E at 523 passed and 2 skipped. The gate before it, on `4d4df60d`, had 3 E2E failures, and lane w-e2e fixed them:

- Abonnements' month initials at 200 % zoom (v-e2e's axis gap)
- Abonnements' first load at 393.17 kB, now 380.25 kB with the forecast header split
- a race in the click pass's report pieces

## Shipped

On 18 December 2026, on the owner's word ("Fully deploy"):

- `main` is at `b937b7cc`, a merge of `polish-audit` (the same tree as `c8225ba1`), pushed.
- `deploy/deploy.sh` took the backup `pocket-20261218-061855.sql.gz`. No migration ran: there was no schema change.
- Production at https://pocket-app.fr reports itself healthy on `b937b7cc`. The build hash matches, except the Cloudflare-managed `robots.txt` and the signed-out redirect of `/devices`.
- The APK, version code 2504, is published at `/pocket.apk`.

Follow-ups for later phases:

- WP-19, the `plan-screen.tsx` split
- the D2 rebuilds of Rapports, Clôture and Point (Clôture and Point need data model changes)
- AS-10b's lock tokens
- the owner questions in `AUDIT/SUMMARY.md` § Limitations
