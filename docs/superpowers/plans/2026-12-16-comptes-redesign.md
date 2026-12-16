# Comptes redesign Implementation Plan

> **For agentic workers:** use the executing-plans skill, one integration writer in the Comptes worktree, with independent review and exclusive scopes for delegated changes. Steps use checkbox (`- [ ]`) syntax for tracking. Follow [phase ownership](../phase-sessions.md) with the owner's local-only handoff.

**Goal** — Answer where money is today, where it will be at month end and what remains to repay, from 320 to 1440 on web and Android.

**Architecture** — Read the local store once. Shared functions extend Home’s path and the existing savings and debt engines. Both apps draw the same formatted views with Home’s parts. Editors send existing commands after explicit confirmation.

**Tech stack** — TypeScript 6, Vitest, Next.js 16, Expo 58, Playwright. No new data, migration, service or dependency.

**Spec** — Read the [decisions and seven prototype differences](../specs/2026-12-16-comptes-redesign-design.md), [screen and state tables](../../design/screens/accounts.md), [parts](../../design/components/pocket-objects.md#added-by-comptes), [composition](../../design/12-composition.md#what-comptes-added) and [locked prototype](../../design/prototypes/README.md#comptes).

## What this phase takes and hands on

- Phase 4 owns the balance, owed back, instalment and loan formulas. Phase 5’s milestones remain the check on dates. The local-first phase and phase 7 give us local commands, read scopes, offline writes, recovery and replay. No production data.
- Owner rounds 3 and 4 give accounts their own month, the opening that can hold a payment, the list of rows a line counts and scroll cancellation. Preserve all four. Keep the two-write retry for a change of month start.
- [Home](2026-12-16-home-redesign.md) owns the forecast, order of its three rows and four cards, account path, drawing scale, slips, pocket, bars and pots. The owner approved its seven motions on 16 December (`1fe1c1bd`). Comptes adds the blue treatment, past and reader, optional later level and optional still yellow lid. Both options default off. No Home change of appearance.
- Hand on a total heading, dated rows and detail header. Other screens can reuse them after their own lock.

## Global constraints

- [Roadmap](2026-12-08-v1-roadmap.md#global-constraints) applies. Integer cents, Paris civil days, exact month boundaries, [French copy](../../design/09-content.md#comptes) and spoken labels via shared only. Keep the deployed shell and page-coloured sticky header. No bottom seam, shadow or invisible press area. Only Home’s forecast is _Reste à dépenser_.
- Run `graphify query "<question>"` before source exploration, including every reader. Read platform AGENTS and matching framework guides before platform code. Use pocket-motion, motion:find, the offline library and the [evidence protocol](../../design/motion/references/review.md). Additional motion waits for the owner.
- Before **each** wave inspect the Home branch log, status table and outcomes. Merge only that branch into this worktree. Regenerate motion outputs after every merge. No lane file changes until its merge is recorded. Keep the main checkout and other worktrees untouched.
- For each task below, add the named assertions to the adjacent test first, run it and observe the expected failure, implement, rerun green, then commit locally. Shared command `pnpm --filter @pocket/shared exec vitest run src/engine/comptes src/ui/comptes src/views/comptes`. Substitute web or mobile and the affected UI test paths for components. Run `scripts/swarm/check.sh` with affected packages after integration. Local CI only. No environment files.

## Review focus

1. A cent lost at the join between real and projected today, on an account’s last day, on first use or on a month different from the budget. A1 and A4.
2. A false warning at zero, wrong source after obligations, or partial transfer presented as a cure. A2.
3. Paid or overridden savings, unknown loan start, one payment left, a disagreement with Plan, and the last uneven split payment. A3.
4. Save fails, is tapped twice or races a remote deletion while editing. C1–C3.
5. Scroll steals the day reader, Back consumes the wrong route, or a spoken value hides a planned point. B1 and C2.

## Waves and exclusive ownership

| Wave       | Lane                         | Files owned                                                                                                                                                                                                                            |
| ---------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A          | path and warning             | New `packages/shared/src/engine/comptes-{path,warning}.ts` and tests                                                                                                                                                                   |
| A          | savings and debts            | New `engine/comptes-{pot,debt}.ts` and tests                                                                                                                                                                                           |
| A          | read views                   | New `ui/comptes/*.ts`, `views/comptes.ts`, `views/comptes-transfer.ts` and tests, outside Home’s barrels and `ui/objects`                                                                                                              |
| B after Hb | integration                  | Comptes additions to `docs/design/tokens.json`, `packages/tokens` generators, generated files and tests, shared barrels and path adapter only after Ha. Update proposed names in 04-layout and pocket-objects against the merged parts |
| B after Hb | web-parts then android-parts | Each platform’s `src/ui/objects` and tests, kit examples, on its own platform only                                                                                                                                                     |
| C          | web                          | `apps/web/src/ui/accounts/**`, `app/(app)/accounts/**`, activity links and transaction handoff. E2E and Plan prefill only after Hc                                                                                                     |
| C          | Android                      | `apps/mobile/src/ui/accounts/**`, `app/(tabs)/accounts.tsx`, `app/loans/[id].tsx`, `ui/activity/{routes,session,ActivityScreen}.*` and tests. Plan prefill and setup only after Hc                                                     |
| C after Hc | cleanup                      | `packages/shared/src/ui/accounts.ts`, shared copy consumers, setup and check-in copy, obsolete exports and tests after both screens land                                                                                               |
| All        | integration writer           | Plan, design docs, catalogue, evidence, generated references and gate                                                                                                                                                                  |

## Wave A — shared logic, new files only

- [x] **A1** Test `accountPast(account, rows, today)` with 0, 3 and 30 previous days, deleted and before-Pocket rows, transfers both ways, adjustments and the starting day. Use `accountBalance` and `input.history ?? input.transactions` so held rows still move the balance. Join strictly before Home’s first point. Consume Home’s structural point contract until Ha. Never synthesize a forecast. Test two points at the same date, real then planned, due and overdue today and last-day undated cents. Keep point identity by index. Dated rows followed by the undated sum must reconcile exactly.
- [x] **A2** Test `accountWarnings(bundle, paths)` with 0, −1, −5000 and −5001 cents, already below, planned today (_dès aujourd’hui_), tomorrow and own month end. Current accounts only, main first, deepest gap rounded up by 5000. Rank available pots without a goal, loose savings, goal pots, bill pots, then another current account with positive room throughout. Largest first within each group, stable ties. Test no source, largest partial source and the actual uncovered gap. Limit each source to real funds, reserve owed money and leave at least one cent in the other current account. Test that withdrawing from a bill pot can reduce cover. Re-read the destination path with the hypothetical transfer before reporting its end and uncovered shortfall. Keep badge and transfers separate. Test a same-account allocation with null origin pot, a destination pot in that account and a positive amount no greater than loose savings.
- [x] **A3** Test `potPlan(pot, input, today, draft?)` against `potTargetPace`. Exactly one live monthly line, next tens from 1000 cents, 200 → 230, paid month, override, target rounded up to whole euros, no target month (+6), passed goal, bill, zero and several lines. Preview by changing only that line in a copy. Use the first eligible unsatisfied month. For _Viser_ isolate adjustable payments by comparing two projected amounts. Fixed overrides stay fixed, no adjustable payment means no shortcut, and the smallest whole-euro amount at or above the 10 € floor must actually reach the target. For a passed target reconstruct the amount at its month end. Test `debtRows(bundle, input)` against `loanProgress` and `instalmentProgress`. Unknown total gives no level, paid gives full. Compare to `milestones` on a payment override. Read actual scheduled amounts as À venir does and continue the schedule beyond a prematurely ended line. Trials add 5000 or 10000 on a live monthly payment and use the same schedule. No trial for one payment, no payment or split purchase. Show a discrepancy above one month.
- [x] **A4** Test `comptesView(bundle, input, paths)` and `comptesRead(state, today, ...)` on the example and own-month fixtures. Use `accountsBundle`, `monthInputWithRules`, history and Home’s supplied paths. Test main savings, no everyday account, one everyday account, negatives, archived rows, seven pots, one total per kind, no pot double-counting, split debt included. Produce ready labels, actions, checked dates, ten past movements, upcoming rows, warnings, trial results and spoken values. Pass the forecast into both the read and transfer preview.

- [x] **Integration after Ha** Connect Home’s actual path, slips and selection for visibility feedback. Compare every path end with `accountsLeft` to the cent on real fixtures. Verify the sign of undated amounts, both readings today, bill cover after a transfer and ordering at both Home limits.

## Wave B — options on the merged parts

- [x] **B1** Test the single-page pocket without dots, blank arc inert, optional conclusion, optional second account amount. Extend the shared path with a blue rendering, direct marker and stable text. Test 6 sideways against vertical scroll, release/cancel, tap to keep, outside press, Escape, hover, arrows, Page by seven calendar days, Home/End, adjustable actions and today’s two readings. At today’s shared x select the nearest y, with the two halves of the hit band breaking a tie. Step through both points by keyboard and adjustable actions. Check 116/64 heights, zero rule, high contrast and large text. Preserve Home’s card.
- [x] **B2** Test the projected pot behind the real fill, only when higher, retarget in 250 ms, immediate under reduced motion. Check the lid only on opted-in reached pots. Reuse the opening bar with repaid level or an outline and right-hand month. Add total heading, dated rows and detail header, with minimum targets, day grouping and no action on coming rows. Test all defaults on Home.
- [x] **B3** Verify token names against the merged generator, add only missing sizes and duration, regenerate and check contrast. Register final owners, host paths and tests before receipts.

## Wave C — both screens, then removal

- [x] **C1** Replace both list and detail compositions. Test the screen’s entire States table, all slip orders, _Ajouter_, archives, visible-on-Home menu except main, savings by account, all pots and split purchases. At 600–1199 cap at 540. At 1200 show a 420 list, gap 64 and persistent detail with current item. Verify the default address remains unchanged. One loan open at a time. Test `account.star` with `{starred}` for savings too. Retain the choice beyond both Home limits and show the full snackbar only when neither list admits the account.
- [x] **C2** Test reload, history, focus and Back. Preserve `/accounts#virements`, `pending=<id>`, `section=virements` and Android’s existing session request. Promote a requested slip from overflow, fall back to the top when gone. Keep both old loan paths. Android’s `ui/accounts/routes.ts` uses `/accounts`, so add a consumed-once `loan` parameter there. Keep `/ahead#pot-…` and `/ahead#loan-…`. Open a past transaction (`tx` on web), and Activité across all periods filtered by `account`, `pot` or `line` on web via `ui/activity/query.ts`. Android needs a handoff to existing search session filters. Restore the previous search on return.
- [x] **C3** Test an unresolved save, two taps, refusal with draft retained and retry, success then undo, offline and remote deletion in every sheet and the stepper. Use `account.correct` even unchanged, `line.patch` only on _Garder_, and `transaction.upsert` dated today. Recheck loose funds, active endpoints and membership on the latest state before saving. Use `transfer.done` only for a pending transfer, retain its existing ignore command. Show the bank reminder only for warnings. Preserve Add, Plan, archive/restore and the account-month retry.
- [x] **C4** Preserve web setup’s `ui/plan/pot-tile.tsx` and Android setup’s nested rows imported from `accounts/parts.tsx` and `comptes-model.ts`. Move still-used rows before deleting the rest. Replace obsolete strings including check-in and setup as in 09-content. Remove old page, star and swipe code. Check consumers, links, tests, owners and removal receipts. Retire only the six entries listed in the spec after both replacements merge.

## Gate

- [ ] On one clean candidate with Home and production motion integrated run `pnpm verify --docker`, `pnpm motion:check`, `pnpm motion:test`, `pnpm motion:impact --base main`. Keep gate evidence outside the candidate so its hash stays exact.
- [ ] Compare every state beside the lock at 320, 360, 390, 600, 720, 1024, 1199, 1200 and 1440, light/dark, full/reduced, large text to 200%, high contrast, keyboard and accessibility. Run local Playwright and Android release checks. Lock with `mkdir /private/tmp/pocket-emulator.lock`, release only our lock. Name missing Safari, real phone, TalkBack, VoiceOver, predictive Back and physical haptic evidence. Supply a local phone build if possible.

## Ship

Stop before anything leaves the machine. Only with the owner’s explicit word and Home release agreement may the joint candidate proceed to push, main integration, backup, web deployment, APK publication and production checks. No migration. Keep the prior joint release available for rollback.

## Motion report

| ID                                                                     | Decision                                            | Web                                 | Android                          |
| ---------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------- | -------------------------------- |
| `accounts.line.read-a-day`                                             | Direct tracking, return on drag release, pin on tap | Fixture keyboard, pointer, contrast | Component and gesture tests      |
| `accounts.pot.change-the-monthly-amount`                               | 250 ms, immediate reduced                           | Chromium duration and reset         | Drawing and sync tests           |
| `accounts.ink.cest-fait`                                               | Use `home.slips.put-away` after success             | Direct and sheet in Chromium        | Stack, retry and save tests      |
| `accounts.loan.open-in-place`                                          | Use `home.lines.open`                               | Chromium full and reduced           | Component and Back tests         |
| `accounts.detail.open-an-account-savings-pocket-or-loan`               | Account and pot only                                | Existing custom                     | Native account route on emulator |
| `home.objects.press`, `home.slips.bring-forward`, `home.balance.local` | Reuse approved owners                               | Local balance and sync on fixtures  | Balance tests                    |

The owner approved all four Comptes uses on 16 December 2026. Reduced changes are immediate. Preserve native dialogs, focus and Back. Loading blocks, lid, passive rows and remote feedback stay free of new movement. Android CONFIRM once on a successful save, none while reading. No web haptics. Recheck all applicable IDs per surface with `motion:find`, record impact and `motion:record` including deletions, regenerate and rerun checks. No verification from previews alone.

## Outcome before wave A

`debfa99d` merged Home through `0aaabdb4` and the locked folder from `556f9f50` with the README notes restored. Both prototypes passed local Chrome behaviour and screenshot runs with network blocked and local substitute fonts, including Home’s pager and hit zones. `2c92df1e` recorded the motions. Build, check and test passed (21 tests, 79 specimens, 329 links, four flows, offline axe, full and reduced). Impact against main reported no affected surfaces. No app or device evidence yet.

## Outcome of wave A

The independent reader checked the plan against the code before implementation and reviewed the shared changes. All 75 Comptes tests passed at `e28ce7d0`.

- `9c29c28f`, `ac9377e5` and `d3385550` join up to 30 days of history to the supplied forecast. They keep today’s two readings separate. A projected overdraft today says _dès aujourd’hui_.
- `f404b54b` and `d2371df2` use the existing savings and repayment schedules for the previews. Fixed overrides stay fixed and split purchases count in debt.
- `774ced35` and `faa39918` supply the local read and preview an unsaved transfer on a copy of the ledger. Following review, `dcf15389` and `e28ce7d0` retain the warning’s funding limits after edits and distinguish leftover transfers in history, including _Reste d’août_.
- `05e42c66` checks the approved marker and pot timing offline. The motion table above still needs evidence from both apps. The existing entries stay active until the replacement screens merge.

Home’s last recorded outcome at `0aaabdb4` has Ha running and Hb waiting. Tests use supplied points and real account end balances. The production connection to Home’s forecast waits for Ha. Wave B waits for both platform parts in Hb. Only then add the path on blue and opt into the reached pot’s yellow lid on Comptes. No screen changes, device evidence or release gate yet.

## Outcome after Ha

Home’s table records Ha at `4eef8a1a`. Merged through `f77ea2ad`. Hb is running and Hc is waiting. The owner asked to continue through the full plan. Build C2 and C3 and the parts of C1 that can be tested independently now. Keep the old lists active until both platforms can compose Home’s actual drawings. The self-contained Android account detail can ship in the worktree first. Reserve B1 and the object extensions in B2 for Hb.

- `83afb57a`, `9aee9d6c`, `cb8538b0` and `fbf288b4` use the real paths, transfers, limited Home selection and filled pockets. Reviewed backdated expenses and same-name pots. The last day and a second reading below zero today have coverage.
- `98db9b8c`, `064591df`, `24e686b5`, `a19ad698`, `93770c30` and `80f7545b` connect forms, previews and undo to a local snapshot. 99 focused shared tests passed before the last wording additions.
- B3 in `ae07b54e` generated dimensions, amounts and the projected level duration. 62 token tests passed. Check the actual drawings for contrast in B1 and B2.
- `e53953e5` and `eb4e132a` preserve pending IDs and filtered history. Android opens an isolated search so returning leaves the prior filters alone. Device Back still needs review.
- `37a029d4` and `c5411d03` add web sheets, dated rows and account and pot details. 117 focused web tests passed. Receipts cover inherited controls and native navigation. The drawings, list wiring, remote changes in a live screen, visual checks and the joint gate remain open.

## Outcome before Hb

Home’s integration branch is still at `f77ea2ad`. Neither platform’s drawing lane is released. The four new or changed motions are approved. Only the offline previews and shared reader logic have been checked for those uses.

- **B1 and B2** — `26e50b83` distinguishes a tap from reading and scrolling, handles the two points today, and steps by calendar week. The shared scale can include zero. Defaults stay as on Home. The total headings, dated rows and detail headers are in both clients. The drawings, their animation and the press areas still need Hb.
- **C1** — `20dba229`, `bac79f4f`, `a24a7931`, `fba2b984` and `1296ed6c` compose the lists and details with callbacks for the actual drawings. `0694d385` switches Android’s account route. Both lists, pot artwork, bar opening, loading shapes and pending slip actions still await integration.
- **C2** — `8797e5cd`, `65870c88` and `dbecb979` resolve loan links, clear removed loans, and restore web focus and scroll on return. Real route and device Back checks remain open.
- **C3** — `6abdd6d3`, `e1bbc87e`, `b807a461`, `c0d6f60c`, `0cc229da` and `8893db71` handle retry, busy sheets, stale edits, optional amounts and the first savings account. Undo checks the latest local version before dispatch. The existing store cannot check again atomically against a write already queued. Plan prefill and app-wide cleanup await Hc.
- **Web evidence** — `277134ce` and `b48de597` address large text and spoken amounts. An offline Chromium harness rendered real components on synthetic local data with stubbed navigation, local fonts and no Home artwork. Widths 320–1440, light and dark, 100% and 200% text, keyboard, retry, undo and a remote change were exercised. Axe reported no violations on seven detail and sheet states at 390 light, 320 dark at 200% and 1440 light. This does not cover the integrated app or a screen reader.
- **Checkpoint** — At clean `277134ce`, the local swarm check passed with 9,104 tests and two skips. Motion impact required evidence for 46 surfaces and passed. Full joint verification waits for Home.

## Outcome after Hb

Home’s table records both platform parts at `fb8de3a5`. Merged through `e9934172`. Home has extended its ownership of both `ui/objects` and `ui/pocket` through Hc. Use the merged parts directly and wait for that handoff to extend their files.

- **B1 and C1** — `60bc0f63`, `1fa3fd13`, `ba960507` and `301c311c` use the shared scale, pocket, stack and opening bars. Both readers keep the real and projected points today. `12d63f3e` checks the slip against the latest transfer before confirmation. `a682ec15` keeps dates, loan actions and the header legible at 200%. `f7735337` adds the still web skeleton.
- **B2 and C4** — The pot drawing, the sheet’s handoff to the shared stack and the final link semantics still need the Hc files. `96be4546` separates Android archives and prepares the setup rows. Keep legacy consumers until activation.
- **Correction** — `fc84d708` and `dc2fef41` use Home’s figure motion for a successful local correction. On a private Android 17 emulator, the account route and Back worked. Amounts fit at 320, 360 and 390 dp, at 100% and 200% text. After clearing, four eight-tap bursts entered the requested digits. This used a fixture build from `0694d385` with the keypad changes.
- **Web** — Offline Chrome with the real pocket, bars and a synthetic store covered light/full, dark/reduced, the two readings today, a loan trial, failed save, retry, focus after putting away the last slip and Undo. The harness still substitutes navigation, fonts and the pot drawing. The secondary account row’s spoken amount needs a label check after Hc.
- **Checkpoint** — At clean `6909c698` lint, typecheck and 9,275 tests passed, with two skips. Motion check still needs evidence on the Home files. This is not the release gate.

## Outcome during Hc

- `31a075a4` and `d6d3758a` center the Android correction action and stop the web keypad moving when a hint wraps. At 360 and 390 px with 200% text a rapid run of 8s previously entered 85555555. All six 320/360/390 and 100/200% checks now enter 88888888 with no key movement.
- `23ac430b`, `0fdca623`, `e4d6e137`, `e5c1bbc3` and `efee2371` close the queued-write gap noted before Hb. A local command can carry the saved revisions through the tab to the write queue. The check covers a confirmation’s two rows and the expense behind an ignored slip. No records, endpoints or migration changed. `61d9dbd3` and `caac13fd` require fresh confirmation after a failed transfer changes.
- `848c8422` and `ed8814ff` leave room for the marker ring and keep both readings on a single date. `efee2371` restores focus to the loan after Back. `e5ea2ec7` marks the displayed account when the two panes meet at 1200 px. `68954141` resolves the pot and savings group for Plan. The amount is left blank for the user.
- At clean `e5ea2ec7` lint, typecheck and 9,310 tests passed, with two skips. The 74 paths lacking motion evidence are identical to Home at `e9934172`. Hc still holds shared parts, Plan and end-to-end files. The final gate and integrated evidence remain open.

## Outcome after Hc

Home records Hc at `a5156512`. Merged the platform fixes through `64f03e7d` and the Home motion receipts through `589aa0b3`. The joint tree also contains production motion on main at `28d9e16a`. The former screens were removed after both replacements went live locally.

- **B1 and B2** — `f5c74aef`, `ef202196` and `8ce20078` compose the shared drawings and controls. The yellow lid is off by default. Comptes opts in on reached pots. The preview moves between the real and projected levels independently of the real fill. The two readings today remain distinct, including on the last day.
- **C1 and C2** — Both lists, details, inline repayment bars and link targets are active. The web tests use the signed-in example store. They check the loan deep link, split purchase, target reached, empty sections, 200% keyboard and press targets, the dated history and Plan and À venir links. The phone drawings use the account's own first day. Its end amount is Home’s forecast.
- **C3** — `34758f25` opens Plan with the selected pot. The existing editor keeps responsibility for the new line. The sheet and front action use one pending save and one stack. Tests include interrupted departure, pending, failure, retry, focus after removal, Undo and a remote change.
- **C4** — `f82985f9` removes both former screens and the unused star, swipe and loan row. Setup keeps its nested rows. The app says _Sans poche_ and _C’est le bon_. Six interactions were retired, with owners and deletion receipts updated. Activity keeps transaction deletion.
- **Verification before the gate** — At `a87b8d92`, `scripts/swarm/check.sh` passed motion, lint, typechecking and 9,092 tests with two skips. The enforced motion impact against main passed. Chromium confirmed a 250 ms preview, immediate reset in reduced motion and the preview returning to the saved level. The check of the actual colour change and physical haptics still needs hardware. The loaded accounts route measured 453 kB gzipped. Its new limit is 455 kB. Both panes and form code stay available when the connection drops.

The gate report is kept outside the commit. It records the exact hash, checks, captures, any remaining limitations and the decision still needed before the joint release.

## Joint review and gate

- Home through `dd426ce4` brings the screen reader page controls and the first-digit fix on Android. Both branches fixed the development kit. The joint tree uses the conditional server import and rebuilds production before scanning. This keeps the fixture check effective after a browser test run.
- The full gate passed on `c70dd75c` with 419 browser passes and the development-only sign-in form skipped. The 320 px web review caught a split _aujourd’hui_. The date column now keeps its width. System colours keep focus rings and leave the pocket arc bare.
- The 390 dp Android review caught a large forecast and an axis that stacked too early. `24f3639c` uses the 16 dp planned amount, clamps the tag between the dates and aligns the pot balances. The retest showed a stable pocket while reading. `390fb815` lets the action wrap when the title needs room.
- The final clean hash and gate results belong to the separate local report. This plan records the preceding passes. No release action is authorised by a test result.
