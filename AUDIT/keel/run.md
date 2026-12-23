# Keel run, 22 December 2026

Started 14:22 CET. Base e60939a5d8394debce0c90e794aec99d4462820e on main. README.md was modified and docs/audits/pocket-completion-prompt.md untracked. During setup main advanced separately to dedef97b with README only. Neither path was edited here. The round stays pinned to its original base. The prompt exists only on the main checkout.

Local Darwin arm64 27.4, Node 26.15.1, pnpm 12.25.1, Git 2.98.0, shell locale C.UTF-8, browser locale fr-FR and Europe/Paris for web specs. Docker Unix socket. 212 GiB available on workspace and 86 GiB on scratch at start. Memory-only pocket-test-pg at loopback 54339 verified. Keel has its own new Compose project pocket-keel. The swarm script publishes the local development database on 54329. No existing development DB used. Only synthetic fixtures. No connected emulator at start.

Root is .claude/worktrees/keel-round on keel-round. Local scratch is /private/tmp/pocket-keel (A). Use COMPOSE_PROJECT_NAME=pocket-keel for all lane commands. Run scripts/swarm/lane.sh new keel keel-NAME and from a separate keel-NAME-agent worktree on keel/NAME run bash "$repo/scripts/swarm/enter.sh" keel keel-NAME keel/keel-NAME. Worker and lane worktrees were provisioned by lead. Each owns only pocket_keel_NAME on 54329.

| NAME    | Port | Owner                                            |
| ------- | ---- | ------------------------------------------------ |
| runtime | 3003 | Runtime explorer, loopback development only      |
| source  | 3004 | Source inventory, read only                      |
| intent  | 3005 | Requirements, queued behind the two worker slots |
| money   | 3006 | Lead, monetary parsing and regressions           |

Scripts and results in A. The run helper logs UTC date, cwd, revision, argv, output and exit. Install, db, basecheck, baseimpact, basemotion, admintest, adminbuild, admine2e and baseshots each have a separate log. The Playwright build invokes a separate synthetic template for seeded and empty states, 10 and 13 December 2026 plus specific first-month days. The screenshot run uses E2E_SHOTS=$A/before FINISH_TAG=keel-before and disables traces. Recovery, pairing and unlock scenarios are omitted from this capture run to avoid retaining sensitive material. Check behavior separately without captures.

The lead saw the base commit title about a native date picker, README shipping claims, graph headings and mandatory motion verification statuses. No prior result counts toward coverage. Fresh source and runtime reviewers received no result or audit pointers. Use neutral counterchecks for these exposures.

## Later checkpoints

Main moved independently again to ca1ab572 with documentation only. No local branch follows it. Keel-close on port 3007 is a separate disposable lane, paired with keel/close using keel-close-agent. The author of the close model repair initially investigated the discrepancy and cannot provide its independent re-review. Lead retains generated motion receipts. Other reviewer worktrees include keel-review (detached, provisioned offline), keel-repro (detached with test-only patch), and keel-device (detached with ignored Android prebuild and temporary local configuration). Check each worktree before removal. Preserve unmerged work.

Device lock was acquired by mkdir /private/tmp/pocket-emulator.lock and marked round=keel. Dedicated API 37 arm64 AVD Keel, 1080×2400 density 420. First attempt to assemble a new debug APK with offline Gradle lacked React and Hermes AARs. Existing local debuggable ARM64 shell SHA256 7192ea0e31ce3ac60ff35229f117350fad57e4136fabd6372b40a4332164e1ca, with Metro code b75b113c then a3764c66, is an explicit limitation. Only use emulator-5554 after verifying its AVD name. Reverse 8081, point developer menu at localhost:8081 and grant Android local network permission. App reaches loopback API via 10.0.2.2:3006. The synthetic authentication service requires local IP salt. Never copy real secrets. The device's bootstrap returned 200 before the dev seed. Metro logged POCKET_SEED ok 94. Emulator settings were restored between native passes.

The baseline 583-case browser run ended 13:55:55 UTC with 581 passes, one timeout in activity-pages at the edit save and the dev sign-in conditional skip in auth.spec.ts:279. Only the screenshot selection ran. Do not equate this with the full web gate. Baseline admin browser used its isolated test transport. No live identity checks.

## Integration environment

New lanes keel-settle, keel-live and keel-route used ports 3008, 3009 and 3010 with independent databases. Their author worktrees end in -agent. The separate keel-verify checkout runs opt-in captures, administration and scripts/swarm/check.sh without sharing the gate’s Next output. The gate uses TURBO_ENV_MODE=loose, TURBO_CONCURRENCY=2, VITEST_MAX_WORKERS=2, E2E_WORKERS=4, EXPO_OFFLINE=1 and npm_config_offline=true. Docker only targets the local desktop-linux engine. The file previous-tags pins the initial web and migration verification image IDs. Locally tagged keel-before and keel-ed894460 preserve the baseline and green image versions. No remote publish action.

A normal local debug assembly with public build dependencies resolved the two missing AARs. At ed894460 in keel-device/apps/mobile/android, use the Android Studio JBR and ./gradlew --no-scan --max-workers=2 :app:assembleDebug -PreactNativeArchitectures=arm64-v8a -x lint -x test. See live-native-debug.log and new-shell.sha256. APK beba2cc86e2d0f4926d71567c1868bcab733a22c0dd554f02afd9ca6d2f126bd verified arm64-v8a, debuggable, API 37 and the same debug signer before updating only the Keel emulator with install -r. The normal dependency build took 4m34s. C++ warnings included deprecated OpenSSL symbols. The app retained only our synthetic identity and local profile.

The initial Metro server returned stale code after switching to d49dd4c3. Discard route-device frames 00–15 for that revision. Rebuilt on a new private TMPDIR with CI=1, EXPO_OFFLINE=1 and pnpm exec expo start --localhost --port 8081 --clear --max-workers 2. device-metro13.log recorded 3,483 modules and a cold start. After the restart the actual route changed from a docked Activity tab to isolated history. Frames 29–42 show the scoped December list, cleared query, Back, all-history comparison and empty October. The emulator app was only force-stopped during a coordinated lock handoff. No physical device or release APK was used.

## Gate chronology

The local wrapper /private/tmp/pocket-keel/run writes command, UTC, cwd, revision and exit to each named log. A revision in a pre-commit reproduction identifies the parent. See findings for responsible changes. These are independent attempts and failures remain relevant.

1. Initial verify.log on 31ccbcae hit a 30s legacy load integration timeout. legacy-isolated.log and legacy-integrated.log passed six tests. gate.log and exact-gate.log reproduced the incomplete November fixture, one failure, four serial tests not run, 533 browser passes and 56 skips. close-actual.log exercised complete and stripped ledgers after 5ee76098.
2. Further interrupted or superseded attempts include final-gate, actual-gate, candidate-gate, book-gate, signed-gate, signed-gate2 and plans-gate. Fixture duplicates, formatting, book agreement and a server health timeout were investigated rather than counted as passes. live-gate.log on ed894460 passed 542 E2Es, 56 conditional skips, full Docker and local verification in 752s. live-swarm.log counted 9,874 with two skipped. Route-gate failed a native symbol scan after a report discriminator name collided with a symbol. a5abe6ad changed the discriminator.
3. candidate-shots.log on afabdbd9 passed 595 browser cases with one development-only skip. The invocation excluded pairing, recovery kit, printing and public unlock via grep-invert. Baseline baseshots.log had 581 passes, one skip and a pagination timeout. The later visual suite waits for a real populated year. Folder-level counts do not verify contents.
4. compact-gate.log formatting and compact-gate2.log one aborted unlock page with 543 passes and 56 skips preceded week-gate.log on facd5d97. All gate stages passed there, 544 browser passes, 56 skips, 808s. The weekly checks were subsequently extended.
5. release-gate.log on c39ef1a0 had 2910 web unit passes and a missing signed CSS property proof. release-shots.log exposed a 394.067 kB reports page and the longer reopened Home ledger. fc9b387b corrected all three. receipt-shots.log passed 169 browser cases with screenshots. receipt-swarm.log passed 9,893 with two skips. receipt-gate.log and keyboard-gate.log were stopped after an obsolete close fixture assumed a direct slip. See close-home-red.md. The new full and incomplete paths passed seven cases in keyboard-close.log.
6. Clean local product 781e1b1b on keel/settle, audit tree 231bd0eb plus records. resolved-gate.log ended abruptly at about 108 E2Es without a Playwright failure report. Unit work stopped. Docker, motion and Android passed. Raw sublogs retained in resolved-interrupted. A repeat with identical input started in resolved-gate2.log. Separate keel/weekly admin tests 6, build, E2Es 2, mobile types, motion, archived admin UI and jobs builds and disposable integration smoke all passed. The smoke checked repeated provisioning, denial, consumer isolation and offline maintenance. See resolved-admin-*.log. Local images tagged keel-781e1b1b before any restoration.

## Later integration attempts

The local wrapper records full hashes, command line, UTC and exit status under `/private/tmp/pocket-keel/`. The checkpoints below are chronological. A later code change requires another gate.

| Product | Evidence | Outcome |
| --- | --- | --- |
| d0f422f6 | destination-gate.log | One web assertion still looked for an old direct error prop. 23b0e163 verifies the single displayed error. |
| 23b0e163 | settlement-gate.log and settlement-swarm.log | Docker gate 749s, 548 E2Es, 56 skipped. 9,916 unit and integration passes, two skipped. |
| 42b92b1d | sync-gate.log | 547 E2Es and one Reports budget failure at 394.208 kB. A later combined build hit 394.640 kB. No budget increase. |
| c6e669ed | fresh-gate.log | A derived pot field had leaked into a stored transfer type. 220536a4 separates the types. |
| 3dbc98c2 | debt-gate.log, debt-swarm.log | Docker gate 748s, 548 E2Es, 56 skipped, 9,955 other passes and two skips. |
| 0e5e17f5 | clocked-gate.log, clocked-swarm.log | Recovery hint contrast 3.25:1 during a second arrival. 547 E2Es and one failure. 9,994 other passes, two skips. |
| df4862ff | cleared-gate.log, cleared-swarm.log | Sign-in at 195px clipped two texts. 547 E2Es and one failure. 9,997 other passes, two skips. |
| bf86a1e6 | restore-gate.log, restore-swarm.log, restore-swarm2.log | Docker gate 883s, 548 E2Es, 56 skipped. A parallel PostgreSQL template copy timed out at 30s. Separate rerun gave 9,999 passes and two skips. |
| 842fc101 | stable-gate.log, stable-admin-smoke.log | Docker build and both disposable smoke checks passed. The unit gate rejected two literal sign-in breakpoints and stopped E2E early. 9f99fade uses the narrow token. |
| 9f99fade | dock/unit3.log, dock/green2.log | Targeted unit suite and three browser checks green. Earlier local checks caught an order-sensitive dock selector and an undeclared CSS variable. |

A selected 206-check opt-in run on bf86a1e6 was incomplete as a screen census. The independent reviewer found 29 opt-in spec files, including the object gallery. The extended selection on 842fc101 also includes three neighboring files and records the output separately in stable-shots. The prior 56 skipped browser tests were opt-in and development gated. The two ordinary mobile skips include a conditional own-month exercise and the separate Y3 peer scenario. The dedicated synthetic device does not establish a second physical peer.

## Later local gates

The logs below use `/private/tmp/pocket-keel`. Each revision is a frozen product checkpoint. Later code changes invalidate affected results.

| Revision | Local evidence | Result |
| --- | --- | --- |
| 196febb5 | order-gate.log, order-shots.log, order-swarm.log | Docker gate 940s, 561 passed and 56 skipped. Extended web 548 passed and 1 skipped. Swarm 10,045 passed and 2 skipped. |
| 7f9c32dc | hold-gate.log, hold-shots.log | Unit gate failed on an unused legacy sync module and a 60ms Home test. A superseded extended web run was stopped when I noticed the next build had begun in its worktree. That run and the overlapping build are excluded from final proof. |
| 113ecd37 | wipe-unit.log | 10,116 passed and 2 skipped. Independent recovery faults invalidated broader readiness. |
| b84a30d9 | lens-gate.log, lens-swarm.log, lens-admin-smoke.log | Clean exact Docker gate 826s, 561 passed and 56 skipped. Separate swarm 10,135 passed and 2 skipped. Admin smoke verified repeat provisioning, denials, consumer isolation and offline maintenance using disposable data. The expanded web run is diagnostic only because of the overlap above. |
| 092a1495 | pending-home, pending2-jz.log, pending-host.log, pending-t.log, pending-replay.log, pending-w.log | 11 interrupted turn-off host cases matched their expected counters and modes. Mobile targeted 356 passed, 1 skipped. Web timeout 33 passed. The initial rerun scripts needed the web path alias for the closure imports and a pinned working directory for the Z replay. The combined host command uses joint-tsconfig.json. |
