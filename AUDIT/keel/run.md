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
