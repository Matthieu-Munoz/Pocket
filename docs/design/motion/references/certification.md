# Phase 0 adoption record

**16 December 2026 · documentation gate passed at `6ce3b5c0`.** The paired web and Android pilot can use the catalogue. This record freezes the documentation baseline. Read the [generated coverage report](../coverage.md) for subsequent work, current owners, gaps and evidence.

## What passed

| Batch     | Evidence                                                                                                                                                                                                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preserve  | `f92f4ed5` contains the original standalone HTML. Its SHA-256 matches [the migration inventory](../coverage/legacy.json).                                                                                                                                                                                   |
| Structure | 71 specimens, four connected demonstrations, 11 collections and every original interaction ID survive. The [schema](../schema.json), validation and generator operate locally.                                                                                                                              |
| Reconcile | The 296 original interactions gained 22 records. All 34 original detail uses have specific navigation contexts. The index covers the original 59 components plus ResultStrip, TotalRow and HomePages.                                                                                                       |
| Reference | All three outputs matched their pre-build SHA-256 after regeneration. The [library](../../motion-library.html), [guide](../../06-motion-haptics.md) and [coverage](../coverage.md) share the same inputs.                                                                                                   |
| Enforce   | `89339a3e` requires both [implementation](../../../../.agents/skills/pocket-motion/SKILL.md) and [authoring](../../../../.agents/skills/pocket-motion-authoring/SKILL.md) skills. `b8ebf84d` includes both registries in fresh checkouts. Local verification and lane checks require reviewed UI revisions. |
| Certify   | A clean archive of `6ce3b5c0` passed catalogue, evidence, deterministic build, Biome, 17 Node tests and offline Chromium checks.                                                                                                                                                                            |

## Baseline for the paired batches

The 318 approved decisions span 18 areas. Approval covers the behavior within the existing product and chapter 06 constraints. The [visibility example](../../motion-library.html#sample-visibility) remains a study. Recovery words already display immediately. There are no proposed interactions awaiting promotion in this snapshot.

| Platform | Custom | Inherited | Native | Still | Outside scope | Applicable |
| -------- | -----: | --------: | -----: | ----: | ------------: | ---------: |
| Web      |    258 |         4 |     11 |     3 |            42 |        276 |
| Android  |    193 |         3 |     85 |     6 |            31 |        287 |

All 563 applicable platform decisions started unverified. The 463 source fingerprints are a change detector. Neither these fingerprints nor a passing preview establishes product behavior. Nine initial gaps flag dock and header behavior, Add entry, keypad feedback and swipe feedback for device or visual review.

## Reproduce the checks

1. Run `pnpm motion:find controls.result.update`. Inspect the matching link in both motion modes. Check the user action, resulting state, ownership and interruption handling.
2. Run `pnpm motion:impact --base <batch-base> --require-evidence` and `pnpm motion:check`. A separate local fixture confirmed that a new UI file failed, an approved `motion:record` receipt passed, and a further edit invalidated it. See [the review protocol](review.md).
3. Run `pnpm motion:build` on a clean revision and check that all generated files are unchanged. Run `pnpm motion:test` with the repository's Playwright Chromium installed.
4. Open the standalone file with networking disabled. Inspect the map, sample and interaction deep links, search, platform filters, pause, replay, reset, keyboard focus and the four [connected flows](flows.md). Check a compact phone and expanded desktop. Verify that native and still decisions are labeled separately from any related example.

The automated browser run exercised all 71 examples at full and reduced motion, checked all 318 interaction-to-preview mappings and replayed all flows for both platform settings. It exercised Quick Add and Undo, below-threshold and committed Activity swipes with restoration, a modified payment and reversal, and reconnection. Axe checks covered the light and dark catalogue, map, inspector and flows. The browser reported no network requests or script failures. Agent visual inspection covered desktop and phone layouts. The skill exercise covered press cancellation, native dates, computed results and the recovery study.

## First production review

| Family      | Start with                                                                                                                                                                             | Preserve                                                                                    |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ResultStrip | [controls.result.update](../../motion-library.html#interaction-controls.result.update)                                                                                                 | Stable geometry, current amount only, existing pause before speech.                         |
| TotalRow    | [controls.total.static](../../motion-library.html#interaction-controls.total.static) · [controls.total.disclose](../../motion-library.html#interaction-controls.total.disclose)        | Leave static rows still. Let the parent own disclosure.                                     |
| AddScreen   | [add.open](../../motion-library.html#interaction-add.open) · `add.step.continue` · `add.edit.open` · `add.expense.save-suggestion` · `add.save.interrupt` · `add.save.failure`         | Retain draft, save and Undo branches, existing native back handling and notice eligibility. |
| HomePages   | [home.accounts.swipe](../../motion-library.html#interaction-home.accounts.swipe) · `home.accounts.select` · `home.accounts.keyboard` · `home.accounts.reorder` · `home.accounts.recap` | Only the strip pages. Keep the budget fixed and retain the account by ID.                   |

Check [home.balance.local](../../motion-library.html#interaction-home.balance.local) against [the production fixture](../../../../packages/shared/src/views/home-forecast.test.ts). For the in-plan Courses expense the forecast stays at 507,85 €. The illustrative Quick Add roll shows available funds changing from 785,65 € to 781,45 €.

Use [the batch report](review.md#batch-report) and record actual evidence before changing status. Production acceptance still requires visual review, reduced motion, accessibility and applicable device evidence, including physical Android haptics. Repository-wide `pnpm verify` belongs to the integration gate.
