# Front-end polish round: summary

**Read this first.** Branch `polish-audit`, cut from `main` at `03e204f2`, 17–18 December 2026. Web (`apps/web`) and Android (`apps/mobile`).

**Shipped 18 December 2026, on your word.** `main` is at `b937b7cc`, a merge of `polish-audit` pushed to GitHub. Production (https://pocket-app.fr) runs `b937b7cc` and reports itself healthy. A backup was taken before the swap: `/opt/pocket-backups/pocket-20261218-061855.sql.gz`. The APK is published: version code 2504, SHA-256 `ea7585a2…`.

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

- **Local CI:** `pnpm verify --docker` in a clean worktree on `c8225ba1` (the same tree as `b937b7cc`) passed every step: install, tokens, motion, lint, typecheck, unit and integration tests, the Android Metro bundle, Docker images and smoke test, and E2E (523 passed, 2 skipped; 602 s). Log: `/private/tmp/claude-501/s/218419046361/scratchpad/verifyFinal.log`.
- **Strict web tour** (`AUDIT_STRICT=1 … audit-tour.spec.ts`, after wave V): 30/30 passed. Every route, at 4 widths, in both themes, had 0 console errors, 0 page errors, 0 failed requests, no sideways scroll, no clipped text and 0 axe violations. The only warnings are 3 unused-preload notices on the dev-only `/kit`.
- **Click pass:** `audit-clicks.spec.ts` passes inside the full E2E run.
- **Android:** the fresh verifier's emulator pass and each wave W lane's device shots (see the Motion report). There was no device pass on the very last commit: after wave W, only web files changed.
- **Production after the deploy:**
  - `/api/health` says ok, with the database ok, on `b937b7cc`.
  - The build hash matches 290 of 292 static files. The 2 that differ are `/robots.txt`, which Cloudflare replaces with its managed version, and `/devices`, which redirects to sign-in when signed out.
  - The web container's log shows no errors.
  - `/pocket.apk` and `/api/app/release` serve the new build.

## D14: the open questions, answered and built (18 Dec)

The owner answered every question this section used to list (D14), and the round built the answers. See `docs/superpowers/plans/2026-12-18-d14-locks.md` § Outcome and D15 for the calls made on the way.

- **Rapports, Clôture and Point de la semaine** are built to their locks on web and Android. The data model now stores a closed month's two amounts (`leftoverSplit`) and remembers _Laisser hors plan_ (`unplannedKept`). These are local records carried by E2EE sync, so there is no Drizzle migration.
- **Rapports is on Android,** as a view of the Plan tab. The surprises line (_Prévoir_ on _Achats ponctuels_) works as locked.
- **Lines have their own icon,** with a picker in both line editors and `lineIcon` on every tile.
- **Home's opened line scrolls above the dock.** _Ligne par ligne_ stacks under 300 px. _Sans nom_ keeps its emoji, with a design that explains it.
- **Android's off-grid lock values are named tokens.** The `objects/` literals ratchet is at 0.
- **The locked screens' motions are approved** and built, each with its reduced-motion fallback.
- **Also fixed:** WP-19 (the Plan screen split), the plurals and the words guard. `motion:record` now merges IDs, and `motion:impact --base` reports dropped ones.

## Limitations

- **AS-18 is still deferred.** It is log noise only; the XV2 device step that would try `matchContents` was cut off when the session ended.
- **Device evidence still owed on Android:** the Rapports habit opening needs a pocket with countable purchases outside the plan in a closed month, plus Clôture's bill slips at font 2.0. The emulator also holds one change queued under a pinned test date (2027-01-06) in its local dev pocket. It talks only to the local dev server, never production; drop it before the next device pass.
- **Release order:** a stale APK strips the new fields when it rewrites a record. The web and the APK ship together.
- **Small follow-ups from the reviews:**
  - A test for the web's archived-account payer.
  - A test for an undo that fails on a skipped bill.
  - `LEVEL_MS` as a token (`motion.duration.potLevel`).
  - The `/kit` preload warnings.

## Next steps

1. Android installs offer the update from the app.
2. A device pass for the items above, then AS-18 upstream.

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
