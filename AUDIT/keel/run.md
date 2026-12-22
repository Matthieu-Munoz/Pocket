# Keel run, 22 December 2026

Started 14:22 CET. Base e60939a5d8394debce0c90e794aec99d4462820e on main. README.md was modified and docs/audits/pocket-completion-prompt.md untracked. During setup main advanced separately to dedef97b with README only. Neither path was edited here. The round stays pinned to its original base. The prompt exists only on the main checkout.

Local Darwin arm64 27.4, Node 26.15.1, pnpm 12.25.1, Git 2.98.0, shell locale C.UTF-8, browser locale fr-FR and Europe/Paris for web specs. Docker Unix socket. 212 GiB available on workspace and 86 GiB on scratch at start. Memory-only pocket-test-pg at loopback 54339 verified. Keel has its own new Compose project pocket-keel. The swarm script publishes the local development database on 54329. No existing development DB used. Only synthetic fixtures. No connected emulator at start.

Root is .claude/worktrees/keel-round on keel-round. Local scratch is /private/tmp/pocket-keel (A). Use COMPOSE_PROJECT_NAME=pocket-keel for all lane commands. Run scripts/swarm/lane.sh new keel keel-NAME and from a separate keel-NAME-agent worktree on keel/NAME run bash "$repo/scripts/swarm/enter.sh" keel keel-NAME keel/keel-NAME. Worker and lane worktrees were provisioned by lead. Each owns only pocket_keel_NAME on 54329.

| NAME | Port | Owner |
|---|---|---|
|runtime|3003|Runtime explorer, loopback development only|
|source|3004|Source inventory, read only|
|intent|3005|Requirements, queued behind the two worker slots|
|money|3006|Lead, monetary parsing and regressions|

Scripts and results in A. The run helper logs UTC date, cwd, revision, argv, output and exit. Install, db, basecheck, baseimpact, basemotion, admintest, adminbuild, admine2e and baseshots each have a separate log. The Playwright build invokes a separate synthetic template for seeded and empty states, 10 and 13 December 2026 plus specific first-month days. The screenshot run uses E2E_SHOTS=$A/before FINISH_TAG=keel-before and disables traces. Recovery, pairing and unlock scenarios are omitted from this capture run to avoid retaining sensitive material. Check behavior separately without captures.

The lead saw the base commit title about a native date picker, README shipping claims, graph headings and mandatory motion verification statuses. No prior result counts toward coverage. Fresh source and runtime reviewers received no result or audit pointers. Use neutral counterchecks for these exposures.
