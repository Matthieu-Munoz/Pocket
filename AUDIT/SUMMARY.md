# Front-end polish round: summary

**Read this first.** Branch `polish-audit`, cut from `main` at `03e204f2`, 17–18 December 2026. Web (`apps/web`) and Android (`apps/mobile`).

**Not done, because these need your word:**

- push
- merge into `main`
- deploy
- APK

The plan and each wave's outcome are in [docs/superpowers/plans/2026-12-17-frontend-polish.md](../docs/superpowers/plans/2026-12-17-frontend-polish.md). The other files in this folder:

- [app-map.md](app-map.md): every route, part and flow, with its status
- [findings.md](findings.md): the ledger, 185 findings under 30 root causes, each with its status
- [decisions.md](decisions.md): D1–D13 with their reasons

## What changed

| Area                           | Before                                                                                                                  | After                                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Audit                          | Nothing mapped                                                                                                          | 11 auditors and 2 reviewers. 185 findings: 0 critical, 20 major, 111 minor, 54 polish                                                                 |
| Outcome                        | —                                                                                                                       | **177 fixed, 1 partly fixed, 7 deferred**, each with a decision. A fresh verification checked them against the code and on the emulator               |
| Dead CSS (RC1)                 | 23 Tailwind default classes drew nothing, because the token theme resets their scales                                   | Replaced by token roles. A ratchet test stops them coming back                                                                                        |
| Focus (RC2)                    | `outline-none` cancelled focus rings                                                                                    | The ring shows everywhere, including on the ticket strip (WT7)                                                                                        |
| Type (RC4, WS-04b)             | The locks' object and amount sizes were not tokens                                                                      | They are tokens on both apps. Web's font-size scan is strict, including inside `clamp()`, `min()` and `max()`                                         |
| Breakpoints and layers         | Raw `21rem`/`22rem`/`1200px` and container literals; z-index magic numbers                                              | Named breakpoints (`narrow` 300, `slim` 350, `compact-small` 390), named container steps and named layers. Every allow-list is empty                  |
| Money on Android (RC8)         | Thousands separators left narrow (_1 120_ read _1120_)                                                                  | Widened wherever an amount shows, enforced by a money-in-JSX scan. TalkBack amounts are built from cents (D9)                                         |
| Fields on Android (RC9, AS-09) | Raw inputs; live grouping moved the caret                                                                               | `FieldRow`, `InlineTextField`, `EntryAmountField`: grouped at rest, a backspace in the middle works                                                   |
| Copy                           | Strings in screens, hand-written plurals (_0 opérations_), _1er_ by hand                                                | Shared copy objects (`OUTLOOK_COPY`, `SUBSCRIPTIONS_COPY`, `ACTIVITY_COPY`, `FAILURE_COPY`), `plural()`/`dayOrdinal()`, word guards in shared and web |
| Dialogs (RC18)                 | Five hand-made dialog lifecycles                                                                                        | `useModalDialog`. Setup's line editor keeps _Ajouter au plan_ in view                                                                                 |
| Screens to their locks         | Several screens drifted from their locks                                                                                | Home, Activité, Add, Plan (with setup step 5), À venir, Abonnements and Comptes measured against their locks                                          |
| Navigation                     | Back from Abonnements opened from a line editor stacked a second Plan (RC26); À venir's Back ignored where it came from | `dismissTo`, and an origin-aware Back. Confirmed on the emulator                                                                                      |
| Dead code (RC17)               | Unused modules, the old year grid, the move dialog, the line row                                                        | Deleted, with a ratchet test on both apps                                                                                                             |
| 200 % zoom                     | À venir, Abonnements' title and setup's editor were cut                                                                 | Whole at 195 px (D12)                                                                                                                                 |
| First load                     | `/subscriptions` 405 kB (budget 393 kB), `/confidentialite` 304.5 kB (budget 302 kB)                                    | Both under budget; `/confidentialite` is now 272.6 kB                                                                                                 |

### Checks the round added

- **Web:**
  - `tokens-usage.test.ts`: RC1, RC2, RC5, RC11, RC17, RC20, RC24, the z layers and font sizes
  - `objects/literals.test.ts`
  - `lib/words-guard.test.ts`
  - `e2e/audit-tour.spec.ts`: every route at 360/768/1024/1440 in light and dark, with console, overflow, clipped text and axe; `AUDIT_STRICT=1` fails on any of them
  - `e2e/audit-clicks.spec.ts`: 522 controls activated
- **Android:**
  - `kit-literals`, `money-in-jsx`, `unused-modules`, `copy-only` and `drawer-scan`, now scanning all of `src`
- **Shared:**
  - `format/words-guard.test.ts`

## Checks on the final tree

See _Final verification_ below for the commands and results.

## Limitations and what needs you

1. **The Rapports, Clôture and Point de la semaine locks were not built (D2).** Their defects were fixed on the designs they have now.
   - Clôture's lock needs a closed month to store two amounts, and Point's lock needs _Laisser hors plan_ to be remembered. Both are data model changes (D3), so each needs a phase of its own.
   - Rapports has two open questions for you: its Android screen, and the surprises line.
2. **Motions.** No motion was added, retimed or removed (D4). The locked screens' motions are still unapproved, as in memory. Every touched UI file has a receipt. Two motion questions are open:
   - a _reveal above the dock_ for Home's opened line (D13)
   - whether À venir's Ligne par ligne may scroll sideways at 200 % zoom (it does now; charts are exempt under WCAG 1.4.10), or should stack names above strips (D12)
3. **MoveMoneySheet's web owner** is now `ui/home/cover-sheet.tsx` (D10). Confirm it matches what you intended for the cover sheet.
4. **Deferred, each with its reason:**
   - **WT6b:** the emoji button on _Sans nom_. Amend `add.md` or remove the button: your call.
   - **WP-19:** split the 1 334-line `plan-screen.tsx`. This is a code-only refactor, to do after the merge (D11).
   - **AM13 / RA-07:** per-line icons need a schema field (D3).
   - **AS-10b:** 107 off-grid lock values in Android's `objects/`. Each needs a named token, decided with you (D13).
   - **AS-18:** Expo UI's measurement log line. It is library noise, with no visible effect (D11).
5. **Small follow-ups:**
   - Four whole-sentence plurals in web `sync-mode` and `nav-sync` (D13).
   - The web words guard doesn't catch a template-literal _1er_ (review nit).
   - Plan board's carry hint is still spoken as the shown string (review nit, D9).
   - `/kit` has 3 unused-preload console warnings. It is a dev-only page.

## Next steps

1. Review this branch, then say whether to merge `polish-audit` into `main` and deploy. An Android build and APK would follow the merge.
2. Decide the open questions in _Limitations_ 1–4.
3. After the merge: the WP-19 cleanup lane, then the D2 phases.

## Motion report

- **IDs.** Every receipt in `docs/design/motion/coverage/surfaces.json` for the round's files is cumulative against `polish-round`, with the IDs related to each file (`pnpm motion:record`).
- **Decisions.** Most files are _unchanged_ or _reuse_. There are no _extend_ decisions and no new interactions. One unapproved scroll a lane built was reverted after review (D13).
- **Checks.** `pnpm motion:impact --base <wave base>` was run by every lane. `pnpm motion:check` passes (85 samples, 4 flows, 363 interactions, 18 areas, 72 components), and so does `pnpm motion:test` (offline Chromium, full and reduced motion, light and dark, axe).
- **Visual evidence.** Web shots are in `/private/tmp/pocket-shots/{audit-tour,v-web-plan,v-web-polish,v-e2e,w-web-system}`.
- **Device evidence.** Android emulator shots are in `/private/tmp/pocket-shots/{android-audit,v-android,verify-android,w-android-copy,w-android-layout}`, at fonts 1.0 and 2.0, in light and dark.
- **Gaps.**
  - No motion captures, only resting frames.
  - The motions of the locked screens remain unapproved.
  - Nothing was checked on a physical device.
