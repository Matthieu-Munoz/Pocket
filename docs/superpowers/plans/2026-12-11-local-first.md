# Local-first, end-to-end encrypted, optional Cloud Sync: Implementation Plan

> **Kick-off (11 December 2026), approved by the owner** ("let's proceed With the plan !", questions 5–7 answered). Drafted in a side worktree while Phase 6 ran (`local-first-prep`), where the owner approved its mockups, copy, spike decisions and four open questions. At kick-off `local-first` was cut from `main` at `adf2f9f` (Phase 6 and the audit round shipped), and the plan took in both rounds' outcomes ([Checked at kick-off](#checked-at-kick-off-11-december)). Wave K's other tasks, then wave LA, run now.

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify), and put that rule in every subagent prompt that explores code.

**Goal:** each device holds the whole budget, encrypted at rest, and works offline for every write; the server only relays ciphertext between the owner's devices (Cloud Sync, on by default) or knows nothing but the account (Cloud Sync off, the phone is the data home). Google sign-in, a 12-word recovery phrase, QR pairing, device revocation with key rotation, an encrypted backup file and an optional app lock come with it. Production's real data moves over by a checked migration, with a rollback until the first real close on the new store.

**Architecture:** the write rules leave `apps/web/src/server/services/*` for pure commands in `packages/shared/src/commands/` that both apps run against a local record store (`packages/shared/src/local/`): domain rows wrapped as records with a hybrid logical clock, merged last-write-wins per record, deterministic ids for natural keys. Records are sealed with AES-256-GCM under a random data key (`packages/shared/src/crypto/`) and stored encrypted (expo-sqlite on Android, IndexedDB on the web). The server becomes auth, devices, key envelopes, pairing and a dumb relay (`sync_records`: slot, epoch, clock, blob). The engine is untouched; the screens keep their layouts and read local bundles (`packages/shared/src/views/`).

**Tech stack:** as Phase 6, plus (Task K3, orchestrator only) on Android `react-native-quick-crypto` 1.1 with `react-native-nitro-modules` and `react-native-quick-base64` (spike 1: builds on SDK 58, vectors pass), `expo-secure-store`, `expo-camera`, `expo-local-authentication`, `expo-document-picker` (`npx expo install`), a local Credential Manager module (`apps/mobile/modules/google-sign-in`, from the accounts plan); in `packages/shared` `@scure/bip39` (French word list) and `uqr` (QR matrix), `fast-check` (dev); on the web `fake-indexeddb` (dev). A native change: a new dev build and a new APK, signed with Phase 6's release key.

**Spec:** [local-first design](../specs/2026-12-11-local-first-e2ee-design.md) (the "design" below; § numbers are its sections), its [audit](../../audits/2026-12-11-local-first-e2ee.md), the [Google accounts design](../specs/2026-12-08-google-accounts-design.md) and [plan](2026-12-08-google-accounts.md) (absorbed: tenancy dropped, wipe replaced by the migration), [docs/spec/](../../spec/README.md), [docs/design/](../../design/README.md), and this phase's design pass: [screens/local-first/](../../design/screens/local-first/README.md) with its [copy deck](../../design/screens/local-first/copy.md).

---

## What this phase takes from earlier ones

- **Order** (design §16.3): Phase 6 shipped (`b1b8828`, APK 1038), then the audit round (`bbed03e`, APK 1119), both on 11 December; then this phase, then Phase 7. `main` is at `adf2f9f`, production runs `bbed03e`. This plan, the spikes and the design pass were done early in a side worktree (`local-first-prep`, from `main` at `dcc810c`) and brought onto `local-first` at kick-off.
- **Phases 0–5:** every figure comes from the pure engine (`packages/shared/src/engine`), the golden test is 785,65 € on the example world, and the phone already computes offline from `monthInputFor` over its cache. The services' integration tests (`apps/web/src/server/services/*.test.ts`, 40 files) are the spec of the write rules: each becomes a command's test. The phone's queue rules carry over as the outbox's: never wiped, `ops_unreadable` → quarantine, backoff 5 s / 30 s / 2 min, `SYNC_BATCH_MAX` 100 (the relay's push limit is 500 records / 1 MB), new fields `.nullable().default(null)` so an old cache parses (Phase 4's lesson), timings from release builds only.
- **Phase 5:** close and reopen are online-only on the phone today; `carryLateChanges` stores late changes, which this phase replaces by derived late changes (design §5.3) and a frozen `lateChangesIn` in each close. The carried item "an operation moved out of a closed month stays in _Ajoutée après clôture_" is fixed for good by the closed-month log as records.
- **Phase 6** (confirmed on `main` at kick-off): the export's builders are pure in `packages/shared/src/export` (`exportJsonText(data: ExportJson)`, `exportZip(data): Uint8Array`, `csvFiles(data)`, commit `8ca4eb0`); the closed-month log's rule is `closedMonthEditsFor(before, after, closedMonths, rules)` in `packages/shared/src/engine/closed-month-edits.ts` (`18541ae`); `weekReview`, `checkInWeek` and `checkInBanner` are in shared (`cb6e7ad`); the web keeps thin services `checkin.ts`, `closed-month-edits.ts`, `export.ts`, `release.ts` around them; the update dialog's _Tes données sont conservées._, `app.config.ts` with `plugins/release-signing.js` and the release key `~/.config/pocket/pocket-release.jks`, `versionCode` from `POCKET_VERSION_CODE`. The Phase 6 APK (1038) was the last one installed by hand; the audit round's 1119 came through the in-app update, and this phase's APK installs **over** it the same way, with the same key, so the phone keeps its queue for the migration. Phase 6's follow-ups (the sync status's count and _Synchronisé à_, the check-in's stale balance, the export's formula cells) are on the Phase 7 card; the sync status's count is rebuilt here anyway (outbox and quarantine, Task MS2).
- **The audit round** ([plan](2026-12-11-audit-round.md), _Outcome of wave B_ and _Gate_): Plan, setup steps 3, 5 and 6, Comptes, the close, Reports, Home's hero and Ahead were rebuilt on both apps with no schema, route or sync change. Every new piece of wording or arithmetic is a pure function in `packages/shared/src/ui/` over domain values (`plan-bands.ts`, `schedule.ts`'s `notDueLines`, `editorSummary`, `overrideResult`, `overrideMonths`; `close.ts`'s `closeEquation`, `skippedRows`; `home.ts`'s contributor; `accounts.ts`'s `nestedPotSpoken`), so they run unchanged on a local store. What changed shape is the loaders and the per-app view builders LC rewires (listed in [Checked at kick-off](#checked-at-kick-off-11-december), point 2). The rewire lanes own those screens' data paths, not their layouts; the gate's 13 design questions for the owner stay on Phase 7's card.
- **Google accounts plan:** Task O4 is done (project `pocket-mnz`, OAuth publishing status _Testing_ with the owner as only test user; web client `320705654181-dfvu4v7t5t5hr2rkr2picutq3glvep6b.apps.googleusercontent.com`, Android release and debug clients recorded in that plan). Its O1 (tables), O2 (contracts), O3 (sessions, viewer), auth-server, web-auth and mobile-auth lanes are reused here; its tenancy lane, the wipe and G3's wipe deploy are dropped.
- **`load-plan.ts`'s missing `carried`:** fixed before the audit round (`92a3010`, _Plan counts the entries carried into an open month_). The shared `planBundle` that replaces the loader must keep passing it (Task P3's test, and the audit's Cadeaux figure: 150 € in décembre, 30 € carried from novembre).

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) applies, and the [Phase 6 plan's](2026-12-11-phase-6-habits-data.md#global-constraints). In particular, for this phase:

- Integer cents in records, commands and the export bridge; no float ever reaches a record.
- **Crypto values are fixed:** AES-256-GCM, 12-byte random nonce, 16-byte tag; `blob = nonce ‖ ciphertext‖tag`; plaintext = `JSON(record)` padded with zero bytes to a multiple of 64 (length prefix: see Task C1); `aad = "pocket/v1" ‖ pocketId ‖ slot ‖ epoch ‖ hlc`; record key and slot key by HKDF-SHA-256 from the data key with info `pocket/record/v1` and `pocket/slot/v1`; recovery key by HKDF-SHA-256 from the BIP39 entropy with info `pocket/recovery/v1`; `slot = HMAC-SHA-256(slotKey, kind ‖ ":" ‖ id)[0..16]`; pairing X25519 + 128-bit optical secret `S`, HKDF info `pocket/pairing/v1`, 5 minutes, read once. The values in `packages/shared/src/crypto/vectors.ts` are the contract; any platform that differs by one byte is wrong.
- **A key never leaves a device unwrapped**, never appears in a log, a URL, an error message, an analytics event or a test snapshot. A test that needs a key uses the fixed test key of the vectors.
- **The server never parses a blob** and never logs one. It keeps only what design §9 lists.
- **Nothing is ever dropped silently:** a record that fails its schema, has an unknown `v` or fails to decrypt goes to quarantine and is counted in the sync status; the outbox is never wiped except by an explicit, typed confirmation (`SUPPRIMER`, `RECOMMENCER`).
- **Deterministic ids** only through `idFor(kind, key)` in `local/ids.ts`; no command builds a natural-key id by hand.
- **Commands are pure:** `run(state, command, ctx)` reads `ctx.today`, `ctx.now`, `ctx.deviceId`, never the clock or the network.
- Tokens only; UI copy only from 09-content (this phase's strings are in the copy deck until Task K2 moves them); French typography.
- Don't edit `package.json`, `pnpm-lock.yaml`, `apps/mobile/app.json`, `apps/mobile/app.config.ts`, `packages/db/**`, `packages/shared/src/{domain,api}/**`, `packages/shared/src/local/records.ts`, `packages/shared/src/fixtures/**`, `packages/tokens/**` (orchestrator). The Command union (`packages/shared/src/commands/types.ts`) is orchestrator-owned: a lane that needs a new command asks.
- Development-only doors (`POCKET_DEV_SIGN_IN`, `POCKET_DEV_KEY`, `pocket://dev/pair`, `pocket://dev/crypto-selftest`) are refused in production and absent from release builds, each with a test that says so.
- Lane ends green: `scripts/swarm/check.sh` (lint, typecheck, its package's tests; `scripts/swarm/test-db.sh up` first for integration tests); web lanes also the E2E specs they touch, with axe. Mobile: the emulator lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes), screenshots to `/private/tmp/pocket-shots/lf-<lane>/`, `rmdir` when done.

## Review Focus

1. **Two devices make "the same" row offline.** Both add the tag _Courses_, both materialize Netflix for décembre, both set Courses' override for janvier, one deletes the automatic entry the other just materialized, a device comes back after 60 days with an edit of a transaction purged meanwhile. Expected: one record each, the delete wins over the materialization, the purged row stays purged, and both devices then show the same figures to the cent. Tests: Task S3 (property tests), Task L2, Task P1.
2. **A server that lies.** It swaps two slots' blobs, replays an old version into a slot, relabels an epoch, drops a page, answers a pairing with its own key. Expected: decrypt fails and the record goes to quarantine (never a crash, never a wrong figure), the cursor doesn't advance past a missing page, and pairing without the optical secret fails. Tests: Task C1, Task C3, Task S2, Task MS2.
3. **The migration, to the cent.** `export.json` of the seed plus a synthetic year (about 2 000 transactions) imported into the store: the engine's figures for every month and every account and pot balance equal the legacy server's, closed months included; export → `legacy:import` → export is identity. Tests: Task P4, Task B1, Task B2.
4. **Never lose a write.** Kill during a push, a pull cut mid-page, the session expired with unsent changes, sync turned off elsewhere with unsent changes, sign-out on the data home, "store present, key missing", the clock set to 2030. Expected: the outbox survives and is sent once, or is listed with the plain export offered; nothing is deleted without a typed confirmation. Tests: Task S2, Task MS2, Task MA2, Task LO2, Task DS1.
5. **Late changes and the close across devices.** Phone and web both write into a closed novembre offline; then décembre closes on the phone. Expected: both devices show the same _Modifié après clôture_ net, carried once into the first open month; décembre's close freezes it in `lateChangesIn` and a later edit to novembre carries only the difference; closing with sync on while not caught up shows _Disponible en ligne_. Tests: Task L3, Task P2, Task RMT1.

## Waves

| Wave | Lanes (parallel)                                                                                                           | Starts after                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| K    | orchestrator: K0 (spikes and design pass, **done**), K1 (contracts), K2 (copy and docs), K3 (dependencies, stubs, tooling) | kick-off: `local-first` cut from `main`, Decisions updated, the owner's review of this plan and the mockups |
| LA   | crypto, store-core, commands-ledger, commands-plan, relay-server, auth-server                                              | K1–K3 committed on `local-first`                                                                            |
| LB   | mobile-store, web-store, mobile-auth, web-auth, legacy-bridge                                                              | LA merged and the between-waves step                                                                        |
| LC   | web-rewire-today, web-rewire-plan, web-rewire-months, mobile-rewire-plan, mobile-rewire-today, keys-ux                     | LB merged and the between-waves step                                                                        |
| LD   | local-only, device-safety, cleanup-docs                                                                                    | LC merged; local-only and device-safety are the cut line (below)                                            |

Lane branches `lf/<lane>` from `local-first` (`scripts/swarm/lane.sh new lf <lane>`; Task K3 maps the round `lf` to the base `local-first`), run with the `pocket-wave` workflow by `scriptPath` (`.claude/workflows/pocket-wave.js`, `phase: "lf"`; the audit round's wave A ran a stale copy by name), merged into `local-first` by the orchestrator after review. Emulator lanes take the lock in turn: in LB mobile-store then mobile-auth; in LC mobile-rewire-plan, then mobile-rewire-today, then keys-ux. The LC lanes own disjoint files (their Owns lists); the kits (`apps/web/src/ui/{pocket,system}/**`, `apps/mobile/src/ui/{pocket,system}/**`) and `packages/shared/src/ui/**` belong to no LC lane, so a lane that needs a change there asks for it in its report.

**Between waves** (orchestrator): merge, `pnpm verify` in a clean worktree, regenerate the graph, update this plan's Outcome, and check the cut line against the calendar (below).

**The cut line.** If LC ends late, the owner can ship LA–LC with Cloud Sync always on and move local-only and device-safety after v1; nothing is reworked. cleanup-docs always runs. Without local-only, the first-run choice shows only _Sur tes appareils, synchronisé_ and _Synchronisation_ has no off switch; without device-safety, no backup file and no app lock (`allowBackup: false` and "store present, key missing" stay, in mobile-store).

**Gate:** `pnpm verify --docker` green in a clean worktree. Web E2E with axe on the local store: every existing spec, plus pairing (two contexts, dev link), the popup in `local`, offline writes on the web, a conflict note, two tabs. Emulator scenarios of design §12 with the release build. Screenshots shown to the owner. Then, **on the owner's word**, the production migration of design §11, step by step, with a backup first and the figures checked to the cent on the phone and the web. Then a recovery rehearsal on a wiped emulator with a phrase written on paper (a test Pocket, not production). The legacy tables and routes go only on the owner's later word (design §11 step 6), after the first real close on the new store and at least 14 days.

**Seed figures the lanes check against** (example world, today dimanche 2026-12-13 unless said): the golden figure _Reste à dépenser en décembre_ **78565** (785,65 €) from a store built by commands; Phase 6's check-in week (spent **18900**, Compte courant **139516**); a synthetic year = the example world plus 2 000 transactions spread over juillet 2026 → juin 2027 with closes through novembre (fixture `syntheticYear(seed)`, Task K1). The audit round's figures, which the views and the LC lanes must reproduce from the store (today 2026-12-10 unless said): Plan's receipt for décembre _Revenus prévus_ 258000, _Dépenses prévues_ 202765, _Marge prévue_ 55235, bands 258000 / 118848 / 32917 / 51000; Cadeaux 150 € with 30 € carried from novembre; novembre's close equation 12640, décembre's on 2027-01-06 77782 with Électricité and Provision assurance auto skipped; Comptes' Livret A 620000 = Voyage 180000 + Épargne générale 408000 + Provision assurance auto 11668 + _Non attribué_ 20332; Home negative with a 900 € hors plan expense: _114,35 € de plus que le plan ce mois-ci, dont 942,50 € hors plan_.

## Decisions taken for this phase (orchestrator)

### Spike 1: react-native-quick-crypto on SDK 58

**Decision: adopt `react-native-quick-crypto`; one WebCrypto code path on every platform.** No fallback needed.

- **Build:** `npx expo install react-native-quick-crypto` (1.1.10, with `react-native-nitro-modules` 0.37.2 and `react-native-quick-base64` 3.0.3; its config plugin added itself), `expo prebuild --clean`, `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`: BUILD SUCCESSFUL in 3 min 34 s (741 tasks); the log says _QuickCrypto is boosted by nitro_. The native libraries add about 10,4 MB uncompressed to the arm64 APK (`libQuickCrypto.so` 9,4 MB, `libNitroModules.so` 1,0 MB); the spike APK is 59,6 MB.
- **Vectors** (generated with Node's WebCrypto, run on `emulator-5554` from the release build): all 17 checks pass byte for byte: SHA-256, HKDF record key and slot key, HMAC slot id, AES-256-GCM seal and open with the design's AAD, tampering with the ciphertext, the tag, the AAD and the nonce all rejected, X25519 from PKCS8 and JWK and generated pairs, the pairing wrap, `getRandomValues`, non-extractable keys, and `expo-crypto`'s AES-GCM interoperating. No warning or fatal line in logcat.
- **Speed** (10 000 records of 732 bytes, decrypt only): QuickCrypto's `subtle` 294–359 ms, its `createCipheriv` 285–357 ms (within 10 % of each other), `expo-crypto` AES-GCM about 1 230 ms (4×), `@noble/ciphers` about 2 100 ms (7×). So `subtle` is fast enough and the Android provider is `webCryptoProvider` over QuickCrypto's `install()`ed global `crypto`: crypto has one implementation, tested in Node, run everywhere. `createCipheriv` stays a measured fallback if the perf-pass ever needs 10 %.
- **Throwaway code:** branch `local-first-spikes` (not to be merged).

### Spike 2: cold start with 10 000 records

**Decision: per-record decryption misses the budget; keep the hand-rolled encrypted store and add an encrypted snapshot.** SQLCipher is not needed.

Measured on `emulator-5554` (`sdk_gphone64_arm64`, one vCPU on an Apple M2 Max host), release build, 10 000 transaction-shaped records (7,3 MB sealed, 732 bytes each) in expo-sqlite, cold process, three runs each, milliseconds (open / read / decrypt / JSON parse / total):

| Variant                                         | Median total | Typical split          |
| ----------------------------------------------- | ------------ | ---------------------- |
| Per record, QuickCrypto `createCipheriv`        | 449          | 2 / 58 / 302 / 87      |
| Per record, QuickCrypto `subtle`, sequential    | 493          | 2 / 60 / 339 / 92      |
| Per record, QuickCrypto `subtle`, `Promise.all` | 506          | 2 / 59 / 357 / 88      |
| Per record, `expo-crypto` AES-GCM               | 1 403        | 4 / 71 / 1 234 / 81    |
| Per record, `@noble/ciphers` (pure JS)          | 2 260        | 4 / 73 / 2 101 / 82    |
| **One snapshot blob**, `createCipheriv`         | **74**       | 2 / 8 / 10 / 56        |
| **One snapshot blob**, `subtle`                 | **78**       | 2 / 10 / 11 / 54       |
| zod over the 10 000 records (one run each)      | +153         | the same on both paths |

Per-record decryption costs about 0,03 ms a record plus a fixed JSON and SQLite cost: the best variant is 449 ms on a host core faster than a mid-range phone's, so it misses 300 ms. One blob of the whole decrypted state opens in 74–78 ms: one AES-GCM call over 7 MB is cheap; 10 000 calls are not.

So the store keeps both (Tasks S2, MS1, WS1):

- **The journal**, unchanged from the design: one sealed row per record (the sync unit, merged per record).
- **The snapshot:** the whole live state sealed as one blob by the record key (AAD `pocket/snapshot/v1 ‖ pocketId ‖ epoch ‖ journalSeq ‖ recordVersions`), rewritten after the store has been idle for 2 s, when the app goes to the background, and after a pull. Cold start opens the snapshot, then decrypts only the journal rows written after its `journalSeq` (usually none or a few). A missing, older-epoch, other-`recordVersions` or failing snapshot falls back to the full journal (about 450 ms plus zod, once) and writes a new one.
- **zod:** on write and on every pulled or journal-replayed record, as the design says; **not** on the snapshot, which this device wrote after validating every record in it and which is authenticated by its tag. That keeps cold start at about 75 ms; with zod it would be about 260 ms, still under 300.
- **Budget for the lanes:** cold start (adapter open to state ready) ≤ 150 ms on the shared emulator with 10 000 records, a 2× margin for a mid-range phone; measured on the owner's phone at the gate. The web uses the same snapshot in IndexedDB.

### The design pass

**Mockups for the owner's approval:** [Pocket local-first: new screens](https://claude.ai/artifact/QmPU78mwzdQuyjTWQmRMhG), eight boards of 1840 px (sign-in and first run, the 12 words, adding a device, _Appareils_, _Synchronisation_, turning sync off, the data home, app lock and backups), light and dark, Android and web. Files: [screens/local-first/](../../design/screens/local-first/README.md) (boards under `canvas/`), the [copy deck](../../design/screens/local-first/copy.md) (every new string, French, ready for 09-content after approval).

### Lanes and contracts

- **Twenty lanes in four waves**, as the card, with two changes: the card's single "commands" lane was already two (ledger, plan), with views in commands-plan; and, at kick-off, mobile-rewire splits into **mobile-rewire-plan** (Plan, setup, Comptes, pots, loans, the line editor) and **mobile-rewire-today** (Home, Activity, Add, the transaction, the close, Ahead, the check-in, _Réglages_, subscriptions), as the web's lanes are split. The audit round made Android's Plan files the heaviest of the phone (`plan-data.ts`, `editor-month.ts`, `override-sheet.ts`, `plan-actions.ts`, `PlanDialogs.tsx`), and one lane for every phone screen would have run alone long after the others. Phase 3's lesson (screens coded against stubs cost a rerun) is why LC waits for LB's real stores.
- **`packages/shared/src/ui/` stays where it is.** The audit's pure view functions take only domain values and are already shared by both apps, so commands-plan doesn't move them into `views/`: that would only rewrite imports in files every LC lane owns. `views/` holds what replaces the loaders: `LocalState` → the inputs each app's own view builder takes today (web `buildPlanView`, `comptesView`, `closeTable`, `heroView`; Android `planView`, `comptes-model.ts`, `close-model.ts`, `home-model.ts`). Those builders stay in the apps, unchanged in shape.
- **The crypto provider is narrow** (Task K1): `CryptoProvider` exposes the six operations the design needs (`aesGcmSeal`, `aesGcmOpen`, `hmacSha256`, `hkdfSha256`, `x25519`, `randomBytes`) over opaque key handles, with one implementation, `webCryptoProvider(crypto)`, used in browsers, Node and Android (over QuickCrypto's global `crypto`, spike 1). Every function in `crypto/` takes the provider as its first argument; nothing imports `crypto.subtle` directly.
- **One store, two adapters:** `LocalStore` (shared) owns merge, outbox, quarantine, cursor and the serial command queue; `PersistenceAdapter` (per platform) only loads and writes encrypted rows in one transaction. The store keeps decrypted records in memory after open and loads them from a sealed snapshot plus the journal rows written since (spike 2); the adapters never see plaintext.
- **Views replace loaders:** each web `load-*.ts` and the phone's `data/*` readers become one shared bundle (`views/<screen>.ts`) over `LocalState`; the web's server components that read services become client components reading the store (a server component can't see browser storage). `router.refresh()` calls (18 files at kick-off) become store subscriptions.
- **The web goes client-side for data:** the app shell and the routes stay server-rendered; every data read and write happens in the browser after unlock. Pages show the existing skeletons until the store is open.
- **Auth reuses the accounts plan** (O1–O3, its auth-server, web-auth, mobile-auth lanes) minus tenancy. `Viewer` becomes `{ userId, pocketId, deviceId }`: every relay, key and pairing route needs a device, registered at first sign-in on that device (`POST devices`, public key and label). `POCKET_SIGNUP_ALLOWLIST` gates user creation (design §16.18).
- **The legacy routes stay read-only** from the deploy that ships this phase until cleanup-docs removes them on the owner's word: writes answer 410 `migrated`, except `POST sync` for the owner's old queue, accepted, batch after batch, until the owner's Pocket is past the migration's check: a key envelope, any uploaded record, or `local` mode (design §11.3, "still accepted for this one step"; changed in wave LB). The refusal sits behind `POCKET_LEGACY_READ_ONLY=1`, off by default so the current apps and E2E keep writing until wave LC; the deploy that ships this phase turns it on.
- **Late changes derived** (design §5.3): `monthCloseSchema` gains `lateChangesIn: Record<MonthKey, Cents>` with `.default({})`; `carried_entries` of kind `lateChange` are no longer written; the import computes `lateChangesIn` for imported closes from the legacy rows so the figures don't move (Task P4).

### Checked at kick-off (11 December)

Read before K1: the roadmap; Phase 6's plan (its Outcomes, _Gate_ and _Shipped_); the audit round's plan (Decisions, _What this round hands on_, every _Outcome_, _Gate_, _Shipped_); `git log b1b8828..adf2f9f` (82 commits, all the audit round's); and the code where a point needed it.

1. **Phase 6, as built.** The names this plan uses are on `main` unchanged: `exportJsonText`, `exportZip`, `csvFiles` in `packages/shared/src/export/index.ts`; `closedMonthEditsFor` in `engine/closed-month-edits.ts`; `weekReview`, `checkInWeek`, `checkInBanner` in `engine/checkin.ts`. `check_ins` (unique `week`) becomes `checkIn` with `idFor("checkIn", [week])`; `settings.reminders` is a field of the `settings` record. **One correction:** `closed_month_edits` is an append-only log. It has no unique key, `logClosedMonthEdits` inserts a fresh row for each write, and `closedMonthEditsOf` reads them in `createdAt` order, so a transaction edited twice has two rows. A `closedMonthEdit` record therefore gets a random id, not `idFor([month, transactionId])`, which would fold two real edits into one. The legacy import keeps each row's id. A reopen tombstones the month's rows, and the reader ignores a row created before the month's live close, such as an offline device's row for a month reopened elsewhere (Task L3). Signing: `app.config.ts` with `plugins/release-signing.js`; `deploy/publish-apk.sh` builds from a clean worktree; the certificate `759dd0bb…` is pinned. **The owner's phone:** Phase 6's _Shipped_ asked the owner to uninstall once and install 1038 by hand, and 1119 was offered to 1038 through the in-app update. The docs don't say which build the phone runs now (question 6).
2. **The audit round, as built.** No new route, write service, schema or sync kind. Two new reads the views must provide: the month's overrides, which `load-close.ts` now returns through `listMonthOverrides` (`server/services/months.ts`) so the open close lists skipped lines with their usual amount; and `LineHeaderData.planned` (`plannedIn` for the month). The shapes the views feed, from _Outcome of wave B_:
   - **Web:** `buildPlanView` (`bands`, rows with `notDue`) and `closedPlanView` (band totals from the snapshot); `comptesView` (pots nested in their account); `closeTable(snapshot, lines, month, skipped?)` with `openSkipped(preview, overrides)`; the home loader's `HeroInput` (`lines`, `unplanned`, `lineNames`).
   - **Android:** `planView` (bands, rows with the not-due lines); `editorMonth(view, lineId, ctx)`, which reads older months from the server summary today and reads them from the store after the rewire; `comptes-model.ts`'s `inAccount`; `close-model.ts`'s `stepLinesView`, `openSkipped` and `equationView`; `heroView`.

   The strings are all in 09-content (the audit's K2). The money helpers are the web's `MoneyInText` and Android's `MoneyText` and `widenSeparators`; LC changes no rendering. The LC Owns lists below now name the real files. The web's screens live in `apps/web/src/ui/<area>/` as well as `app/(app)/<area>/`, and four loaders live in `ui/`: `load-home.ts`, `load-close.ts`, `load-checkin.ts` and `load-line-header.ts`. All 22 E2E specs are assigned to the three web lanes; `close-january.spec.ts` is new.
3. **Record kinds.** `main` has 16 tables; the audit round added none. Each has its kind in Task K1's list, except `transaction_tags` (folded into `transaction.tags`) and `sync_ops` (server only). Unique keys become id rules:
   - `settings` is a singleton: `idFor("settings", [])`.
   - `month_start_rules.from_month`.
   - `line_overrides (line_id, month)`.
   - `transactions`' automatic occurrence.
   - `tags` `lower(name)`.
   - `month_closes.month`.
   - `check_ins.week`.
   - `carried_entries`' late-change key is no longer written: late changes are derived.

   `pending_transfers` and `closed_month_edits` have no unique key, so they get random ids.
4. **Service tests.** There are 36 files at kick-off, not 40. The plan's tasks named 27 of them; the other 9 are placed:
   - `pots-unarchive` and `start-day-guards` go to P1, `export` to P4, `checkin.figures` to P5.
   - `sync`, `offline-online` and `bootstrap` test the legacy sync path, which stays read-only until cleanup-docs. They aren't ported: B1 keeps `sync`'s accept-once case, and the outbox's rules have their own tests in S2 and MS2.
   - `release` stays with its server route; `seed` stays for the legacy seed, and K1's `stateFromWorld` gets its own test.
5. **Dependencies.**
   - Expo SDK 58.1.2 and React Native 0.88.2 are as they were at the spike. Phase 6 added `expo-application`, `expo-file-system`, `expo-intent-launcher` and `expo-notifications`.
   - `react-native-quick-crypto` is now 1.1.11 (the spike ran 1.1.10); Nitro is still 0.37.2. K3 re-runs spike 1's 17 vectors with whatever `npx expo install` picks.
   - `pnpm audit --prod` finds no known vulnerabilities, and Dependabot has 0 open alerts.
6. **Owner gates.**
   - The mockups and copy are approved (settled below).
   - ANSSI, the test Google account, the phone's build and the plan's review are kick-off questions below.
   - The consent screen is _Testing_, as the accounts plan's O4 left it; mobile-auth checks it again.
   - Production row counts are taken at the migration, on the owner's word. The audit's backup held 16 transactions, 10 lines, 3 accounts, 1 pot, 0 closes, 24 `sync_ops` and 0 check-ins.
7. **`load-plan.ts`'s `carried`:** fixed in `92a3010`, before the audit round. P3 keeps the test.

### Open questions for the owner

**Settled (11 December):** the owner answered "Approve all": the mockups and the copy deck as drawn (the boards' design calls and the copy deck's _Still open_ proposals included), both spike decisions, the emulator check with a 2× margin plus one measurement on the owner's phone at the gate, and the cut line as the card has it. Task K2 moves the copy into 09-content at kick-off. The plan itself is still the owner's to review at kick-off, once its Decisions take in Phase 6 and the audit round.

1. **The mockups and the copy** ([canvas](#the-design-pass), [copy deck](../../design/screens/local-first/copy.md)): approve, or say what to change. K2 moves the copy into 09-content after approval.
2. **The spikes' choices** (above): accept.
3. **Measuring "mid-range":** the shared emulator runs on an Apple M2 Max with one vCPU, faster per core than a mid-range phone, and slowing it would affect every session sharing it. Recommended: the lanes check cold start ≤ 150 ms on the emulator (the snapshot does 74–78 ms), and the gate measures once on the owner's phone with the release APK.
4. **The cut line** stays where the card puts it (local-only and device-safety)?

**At kick-off (11 December), answered:** the owner said "We're on 1119, let's proceed With the plan !" (relayed by the coordinator). Question 5: approved as updated, K1–K3 run with K3's package installs, then wave LA. Question 6: the phone runs 1119, so this phase's APK installs over it through the in-app update and no uninstall is needed. Question 7: no answer from ANSSI, so the allowlist stays the owner's address only. Question 8: answered on 14 December: the owner added a second Gmail of theirs as a test user on Google Auth Platform's Audience page (project `pocket-mnz`) and signed it in on `emulator-5554` (Medium_Phone_API_37.0, Play services). The address is in the main checkout's `.env` and `apps/web/.env.local` (`POCKET_SIGNUP_ALLOWLIST`, never committed); `lane.sh` writes a lane's env from `.env.example`, so the orchestrator copies that line into mobile-auth's `.env` and `apps/web/.env.local` when it creates the lane.

**The questions as put at kick-off:**

5. **The plan as updated.** Changes since the approval:
   - mobile-rewire is split in two (20 lanes);
   - `packages/shared/src/ui/` stays put, and `views/` replaces only the loaders;
   - closed-month edits get random ids;
   - the 36 service tests are placed;
   - the LC Owns lists name the real files;
   - the audit's seed figures are added to the lanes' checks;
   - K3 maps `lf` to `local-first` and re-runs the vectors on quick-crypto 1.1.11.

   Recommended: proceed. That runs K1, then K2, then K3 (its Step 1 installs the native and npm packages listed there, which this answer approves), then wave LA.
6. **Your phone's build.** _Réglages_ › _Version_ should read _(1119)_. If the phone still runs a build older than 1038 (the old key), this phase's APK can't install over it: you'd uninstall first, after the phone's queue is sent, while the server still holds everything. Needed before the migration, not before LA.
7. **ANSSI:** if no answer has come, the allowlist stays your address only (the plan as written).
8. **A test Google account** for the emulator (mobile-auth, wave LB), added as a test user on the consent screen. Needed before LB, not before LA.

### What this phase hands on

- **Phase 7:** sync-pass on the relay (conflict note, multi-device convergence, first sync with a year, 60-day absence); resilience-pass's new state machines (unlock and key, pairing, sync mode, data home, migration's first run, outbox and cursor, app lock); security-pass on design §10 (crypto review list, the web's CSP and SRI, published build hash, server metadata and logs, plaintext dumps deleted, ANSSI and Play items); perf-pass (cold start with 10 000 records on the owner's phone, first unlock and first sync on the web, memory with five years); a11y-pass (phrase grid, QR screens with the 12-word alternative, popup, lock).
- **Backlog:** passkey PRF as a second unlock, sharing a Pocket, per-field merging, error tracking before the Play listing (design §16.16).

---

## Orchestrator, Wave K

### Task K0: spikes and design pass (done in stage 1)

- [x] Spike 1 and spike 2 (decisions above). Throwaway code on branch `local-first-spikes` (`f7abb84`, never merged): `apps/mobile/src/spike/` (the vectors, a runner triggered by `pocketspike://spike?mode=…`), installed side by side as `fr.matthieumnz.pocket.spike`.
- [x] Design pass: [screens/local-first/](../../design/screens/local-first/README.md) (boards and canvas) and the [copy deck](../../design/screens/local-first/copy.md).

### Task K1: contract changes

**Files:** `packages/db/src/schema.ts` and its migration; `packages/shared/src/api/{auth,me,devices,relay,keys,pairing,pocket,legacy}.ts`, `routes.ts`, `errors.ts`; `packages/shared/src/domain/months.ts` (`lateChangesIn`); `packages/shared/src/local/{records,types}.ts`; `packages/shared/src/crypto/{types,vectors}.ts`; `packages/shared/src/commands/types.ts`; `packages/shared/src/fixtures/synthetic-year.ts`; `apps/web/src/server/auth/{sessions,request,viewer}.ts`, `apps/web/src/server/env.ts`.

**Interfaces (Produces):**

```ts
// local/types.ts
type Hlc = string;                                  // `${millis13}-${counter4}-${deviceId}`, compares as a string
type RecordKind = "settings" | "monthStartRule" | "account" | "pot" | "group" | "line" | "lineOverride"
  | "transaction" | "tag" | "pendingTransfer" | "carriedEntry" | "monthClose" | "closedMonthEdit"
  | "checkIn" | "device" | "meta";                  // + any kind the kick-off check adds
type LocalRecord<K extends RecordKind = RecordKind> = {
  kind: K; id: Id; v: number; hlc: Hlc; deletedAt: IsoDateTime | null; data: DataOf<K> | null };
type SealedRow = { slot: Uint8Array; epoch: number; hlc: Hlc; blob: Uint8Array };
interface PersistenceAdapter {
  open(): Promise<{ snapshot: SealedSnapshot | null; rows: SealedRow[] /* journal rows after snapshot.journalSeq */;
                    outbox: SealedRow[]; quarantine: SealedRow[]; cursor: number; meta: StoreMeta }>;
  readJournal(afterSeq: number): Promise<SealedRow[]>;  // the full-journal fallback
  writeSnapshot(s: SealedSnapshot): Promise<void>;      // SealedSnapshot = { journalSeq; epoch; recordVersions; blob }
  commit(tx: { put?: SealedRow[]; outboxPut?: SealedRow[]; outboxDelete?: Uint8Array[];
               quarantinePut?: SealedRow[]; cursor?: number; meta?: Partial<StoreMeta> }): Promise<void>; // atomic
  wipe(): Promise<void>;
}
// records.ts: recordSchemas: { [K in RecordKind]: ZodType<DataOf<K>> }, RECORD_VERSION: { [K in RecordKind]: number }
// commands/types.ts
type Command = /* one variant per write the services expose today, named `${area}.${verb}` */;
type CommandContext = { today: IsoDate; now: IsoDateTime; deviceId: Id };
type RecordWrite = { kind: RecordKind; id: Id; data: unknown | null /* null = tombstone */; zeroClock?: true };
type CommandOutcome<R> = { writes: RecordWrite[]; result: R; notes: Note[] } | { error: ApiErrorCode; message: string };
interface LocalState { get<K>(kind: K, id: Id): DataOf<K> | null; all<K>(kind: K): DataOf<K>[]; /* live only */ }
// crypto/types.ts
interface CryptoProvider {
  randomBytes(n: number): Uint8Array;
  importKey(raw: Uint8Array, use: "aes-gcm" | "hmac" | "hkdf", extractable?: false): Promise<KeyHandle>;
  aesGcmSeal(key: KeyHandle, nonce: Uint8Array, aad: Uint8Array, plain: Uint8Array): Promise<Uint8Array>;
  aesGcmOpen(key: KeyHandle, nonce: Uint8Array, aad: Uint8Array, sealed: Uint8Array): Promise<Uint8Array>; // throws CryptoError
  hmacSha256(key: KeyHandle, data: Uint8Array): Promise<Uint8Array>;
  hkdfSha256(ikm: Uint8Array, info: string, length: 32): Promise<Uint8Array>;
  x25519: { generate(): Promise<{ publicKey: Uint8Array; privateKey: KeyHandle }>;
            shared(privateKey: KeyHandle, peer: Uint8Array): Promise<Uint8Array> };
}
```

Routes in `apiRoutes` (zod request and response for each, design §5.4): `authGoogleToken`, `authDev`, `authSession`, `authLogout`, `authLogoutAll` (from the accounts plan's O2), `me`, `meDelete`, `devicesRegister` (`POST devices`), `devicesUpdate` (`PATCH devices/[id]`), `devicesRevoke` (`DELETE devices/[id]`), `pocketSyncMode`, `pocketHome`, `syncPull` (`GET sync/changes?after=`), `syncPush` (`POST sync/changes`), `keysEnvelopeGet`, `keysEnvelopePut`, `keysRotate` (`{ phase: "begin" | "commit", epoch }`), `pairingsCreate`, `pairingsApprove` (`PUT pairings/[id]`), `pairingsPoll` (`GET pairings/[id]`), `legacyExport`. Errors added: `unauthorized` 401, `migrated` 410, `clock_skew` 409 (with the server's time), `sync_off` 409, `epoch_stale` 409, `too_large` 413, `rate_limited` 429, `full` 403, `not_allowed` 403 (allowlist).

- [x] **Step 1:** schema: the accounts plan's `users`, `identities`, `sessions` (`user_id`, `device_id` nullable), `auth_attempts`, `pocket_members`; `pockets` (`sync_mode` enum `cloud` | `local` default `cloud`, `home_device_id`, `key_epoch` default 1, `last_seq` bigint default 0); `devices`, `sync_records` (primary key `pocket_id`, `slot`; index (`pocket_id`, `seq`)), `key_envelopes` (primary key `pocket_id`, `kind`, `epoch`), `pairings`, `deletion_journal` (`user_id`, `purged_at`). The domain tables untouched (read-only by routes, dropped by cleanup-docs). `pnpm db:generate`, review the SQL. Tests in `schema.test.ts`: the new tables' keys and FKs; no domain table gains `pocket_id`.
- [x] **Step 2:** shared contracts above, each schema with valid and invalid examples; `lateChangesIn` defaulted (an old cached close and an old export still parse); `recordSchemas` built from the domain schemas (`transaction` gains `tags: Id[]` with `.default([])`; `transaction_tags` and `sync_ops` have no kind); `syntheticYear(seed)` fixture with a test that its row counts are stable.
- [x] **Step 3:** `crypto/vectors.ts`: the spike's generator (`apps/mobile/src/spike/gen-vectors.mjs` on branch `local-first-spikes`, commit `f7abb84`) moved to `packages/shared/scripts/gen-crypto-vectors.ts`, outputs checked in; stubs that throw `not implemented` for every crypto, local, commands and views export, with `it.todo`s naming Tasks C1–C3, S1–S3, L1–L4, P1–P5.
- [x] **Step 4:** sessions, `withViewer` (O3 of the accounts plan) with `Viewer = { userId, pocketId, deviceId | null }`; `env.ts` adds `GOOGLE_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_IDS`, `AUTH_COOKIE_SECRET`, `IP_HASH_SALT`, `POCKET_SIGNUP_ALLOWLIST`, `POCKET_DEV_SIGN_IN`, `POCKET_DEV_KEY`; `assertSafeEnv` throws on either dev flag in production. `.env.example` updated (no secret values).
- [x] **Step 5:** roadmap §2.2 and §2.4 notes updated to name the new tables and routes. `pnpm typecheck`, `@pocket/shared`, `@pocket/db`, `@pocket/web` tests. Commit `feat(contracts): local-first records, relay, keys, pairing, accounts`.

### Task K2: copy and docs

- [x] **Step 1:** 09-content gains the copy deck's strings as approved (glossary first), and every string the boards show; the copy deck then points to 09-content.
- [x] **Step 2:** screen docs from the design pass's README, one per new screen family, in the house format (purpose, layout, states, routes, accessibility): `screens/sign-in.md` (replaces `login.md`), `screens/recovery-phrase.md`, `screens/pairing.md`, `screens/devices.md`, `screens/sync.md` (section and flows, data home), `screens/app-lock.md`, `screens/backup.md`; settings.md gains _Compte_, _Appareils_, _Synchronisation_, _Sécurité_; home.md's banner order gains the phrase banner first; patterns.md § Offline and sync: both apps offline, the outbox, the conflict note, _Disponible en ligne_ only for the close with sync on.
- [x] **Step 3:** the roadmap's local-first card: this plan's link, the lane table's mobile-rewire split in two (Checked at kick-off), and _Shipped_ left for the ship.
- [x] **Step 4:** commit `docs(content): local-first strings`, `docs(design): local-first screens` and `docs(plan): local-first on the roadmap`.

### Task K3: dependencies, stubs, tooling

- [x] **Step 1 (on the owner's word):** from `apps/mobile`, `npx expo install expo-secure-store expo-camera expo-local-authentication expo-document-picker` and the spike 1 packages; `app.config.ts`: `android.allowBackup: false`, `CAMERA` permission with its rationale string, the camera and local-authentication plugins, `USE_BIOMETRIC`. `pnpm --filter @pocket/shared add @scure/bip39 uqr`, `-D fast-check`; `pnpm --filter @pocket/web add -D fake-indexeddb`. Recheck Dependabot and `pnpm audit --prod`.
- [x] **Step 2:** stubs other lanes render: `apps/mobile/src/keys/index.ts` (`PhraseBanner`, `PairingScanner`, `DevicesSection`, `SyncSection` render nothing), `apps/web/src/keys/index.ts` (the same names), `apps/mobile/src/safety/index.ts` (`LockGate` renders children, `BackupRow` nothing), `apps/web/src/local/index.ts` (`useStore` throwing until web-store).
- [x] **Step 3:** `scripts/swarm/lane.sh`, `enter.sh` and `.claude/workflows/pocket-wave.js` already take a named round (the audit round's K1: `audit` → base `audit-round`, branches `audit/<lane>`). Add one mapping: the round `lf` has the base `local-first` (branches `lf/<lane>`; a round named `local-first` would want branches `local-first/<lane>`, which git can't keep beside a branch `local-first`). Check it as the audit did: `lane.sh new lf probe`, `enter.sh lf probe lf/probe`, then remove both and the probe branch.
- [x] **Step 4:** a new dev build on `emulator-5554` (lock); spike 1's 17 vectors run again on the installed `react-native-quick-crypto` (1.1.11 at kick-off, the spike ran 1.1.10) and still pass byte for byte; the release build signed with Phase 6's key installs over APK 1119 through the in-app update with data kept (checked on the emulator with a seeded queue, the audit's IF2 path: a local `pocket.apk.json`). Commit `chore(deps): local-first native modules and tooling`.

---

## Lane crypto (wave LA)

**Owns:** `packages/shared/src/crypto/**` except `types.ts` and `vectors.ts`; `apps/mobile/src/crypto/provider.ts` (QuickCrypto's `install()` and `webCryptoProvider` over it) and its self-test screen `apps/mobile/src/app/dev/crypto-selftest.tsx` (dev builds only).

**Reads:** design §6, §10; Global Constraints' crypto values; spike 1's decision.

**Interfaces:** produces `webCryptoProvider(crypto: Crypto): CryptoProvider`; `deriveKeys(p, dataKey: Uint8Array, epoch: number): Promise<PocketKeys>` (`{ epoch, record: KeyHandle, slot: KeyHandle }`); `slotOf(p, keys, kind, id): Promise<Uint8Array>`; `sealRecord(p, keys, ctx: { pocketId; slot; hlc }, record: LocalRecord): Promise<Uint8Array>`; `openRecord(p, keys, ctx, blob): Promise<LocalRecord>` (throws `CryptoError` with `reason: "tampered" | "format"`); `newPhrase(p): string[]` (12 words); `phraseEntropy(words: string[]): Uint8Array` (throws `PhraseError` with the bad word's index); `matchWord(input: string): string[]` (accent- and case-insensitive, completes from four letters); `wrapDataKey`/`unwrapDataKey(p, recoveryKey, dataKey, epoch)`; `startPairing(p): Promise<{ qr: string; secret: Uint8Array; privateKey: KeyHandle; publicKey: Uint8Array }>`; `approvePairing(p, qr: string, handover: Handover): Promise<{ ephemeralPublicKey: Uint8Array; sealed: Uint8Array }>`; `finishPairing(p, started, answer): Promise<Handover>` (`Handover = { dataKey; epoch; roster: RosterEntry[] }`); `sealFile`/`openFile` for the `.pocket` backup.

### Task C1: envelope, keys, slots

- [ ] **Step 1:** tests on `vectors.ts`: `deriveKeys` gives the vectors' record and slot keys; `slotOf("transaction", vectorId)` = `5ee2157798927bb43923179a31ce241b`; `sealRecord` with the vector nonce = the vector blob; `openRecord` round trip; a changed byte in the ciphertext, the tag, the nonce, or any AAD part (pocketId, slot, epoch, hlc) throws `tampered`; padding: with the 4-byte big-endian length prefix before the JSON, plaintexts of 0, 1, 60, 61, 124, 125 bytes give 64, 64, 64, 128, 128, 192 (the vectors' padding cases; the spike's 0x80 rule is not used), a pad byte changed throws `format`.
- [ ] **Step 2:** implement over `CryptoProvider`. Commit `feat(shared): sealed records, keys and slots`.

### Task C2: the recovery phrase and envelopes

- [ ] **Step 1:** tests: `newPhrase` → 12 words of the French list, checksum valid; `phraseEntropy` round trip; `matchWord("ecole")` and `matchWord("ÉCOLE")` → `["école"]`; every word of the French list is unique once accents are stripped and unique on its first four letters (if not: the test fails and the lane switches to the English list, recording it in this plan); a wrong checksum → `PhraseError` naming no index (the words are valid, the set isn't); a word not in the list → its index; `wrapDataKey` then `unwrapDataKey` round trip; another phrase → `tampered`.
- [ ] **Step 2:** implement with `@scure/bip39` (wordlist `french`). Commit `feat(shared): recovery phrase and key envelopes`.

### Task C3: pairing and the Android provider

- [ ] **Step 1:** tests: `startPairing` → QR text `pocket:pair:v1:<pairingId>:<base64url publicKey>:<base64url S>` under 120 characters (fits a version 5 QR); approve then finish → the same handover; an answer made without `S` (a server that substitutes its key) → `tampered`; an expired pairing is the relay's job (Task R3).
- [ ] **Step 2:** the Android provider (`webCryptoProvider` over QuickCrypto's global, installed before anything imports crypto, replacing `data/crypto.ts`'s `getRandomValues` shim); `crypto-selftest.tsx` runs the vectors and shows _OK_ or the first mismatch; a test that the route is absent when `__DEV__` is false.
- [ ] **Step 3:** emulator (lock): `pocket://dev/crypto-selftest` → _OK_, logged as `POCKET_SELFTEST ok`. Commit `feat(shared,mobile): pairing and the Android crypto provider`.

## Lane store-core (wave LA)

**Owns:** `packages/shared/src/local/**` except `records.ts` and `types.ts`.

**Reads:** design §5.2, §7; Phase 2's queue rules (`apps/mobile/src/data/queue.ts`, read only).

**Interfaces:** consumes `CryptoProvider`, `sealRecord`/`openRecord`/`slotOf` (Task C1's signatures; the lane uses a fake provider until crypto merges). Produces `Hlc` helpers (`hlcNow(last: Hlc, wallMs: number, deviceId): Hlc`, `hlcReceive(last, remote, wallMs)`, `hlcZero(deviceId)`, `compareHlc`); `idFor(kind, key: string[]): Id` (UUID v8 from SHA-256, synchronous: a small SHA-256 in shared, no provider); `mergeRecord(a, b): LocalRecord`; `class LocalStore` with `static open(adapter, provider, keys, ctx): Promise<LocalStore>`, `state: LocalState`, `run<R>(command): Promise<CommandOutcome<R>>` (serial), `pending(limit): SealedRow[]`, `acknowledge(slots, superseded)`, `applyPulled(rows, cursor)`, `subscribe(listener): () => void`, `quarantineCount`, `wipeTombstoneData(today)`.

### Task S1: clocks, ids, merge

- [ ] **Step 1:** tests: `hlcNow` never goes backwards when the wall clock does; counter overflow rolls the millis; `hlcReceive` absorbs a later remote; `hlcZero` sorts below every real clock; ties go to the higher device id; (`idFor` itself landed in wave K, so the commands lanes have it from the start; this task keeps its tests); a tombstone beats a zero-clock materialization; a newer edit beats an older tombstone (undelete).
- [ ] **Step 2:** implement. Commit `feat(shared): hybrid clock, deterministic ids, merge`.

### Task S2: the store

- [ ] **Step 1:** tests with an in-memory adapter: a command's writes are applied atomically, stamped, sealed and put in the outbox; a second write to the same record replaces its unsent outbox row (coalescing); `acknowledge` with a `superseded` slot pulls that winner and adds the conflict note; `applyPulled` with a blob that fails to decrypt, fails its schema or has an unknown `v` → quarantine, counted, cursor advanced only after the page is committed; a pull cut mid-page (adapter throws) resumes from the saved cursor; tombstone data wiped after 30 days, id/hlc/deletedAt kept; the store re-opened from the adapter equals the store before; `wipe` only through an explicit call; the snapshot: written after 2 s idle, on background and after a pull, opened with only newer journal rows replayed, and every fallback (missing, other epoch, other `recordVersions`, tag fails) rebuilds from the full journal and writes a new one, with the same state as before.
- [ ] **Step 2:** implement. Commit `feat(shared): the local record store`.

### Task S3: convergence (property tests)

- [ ] **Step 1:** fast-check: 2–3 simulated devices, random commands from a small generator (add, edit, delete transactions; override a line; add a tag; materialize), random delivery order with duplicates and drops, then full sync → identical record sets and identical `monthInputFor` figures; a 60-day-offline device's edit of a purged transaction doesn't resurrect it; a device's own pending write survives a pull of an older version.
- [ ] **Step 2:** commit `test(shared): stores converge`.

## Lane commands-ledger (wave LA)

**Owns:** `packages/shared/src/commands/{transactions,due,transfers,correct,before-pocket,automatic,closed-edits,late-changes}.ts` and tests.

**Reads:** the matching services and their tests in `apps/web/src/server/services/` (the spec), design §5.3, 02-concepts § Late changes.

**Interfaces:** consumes `LocalState`, `Command`, `idFor`, Phase 6's `closedMonthEditsFor(before, after, closedMonths, rules)` (unchanged; the command turns its answer into `closedMonthEdit` records with random ids: the log is append-only, one row per write, Checked at kick-off point 1). Produces each command's `run` for `transaction.*`, `due.*`, `transfer.*`, `account.correct`, `beforePocket.*`; `materializeAutomatic(state, today): RecordWrite[]` (zero clock); `lateChangeCarries(state, firstOpenMonth): CarriedEntry[]` (derived).

### Task L1: transactions and due

- [ ] **Step 1:** port `transactions.test.ts`, `transactions-list.test.ts`, `due.test.ts`, `tags.test.ts`, `create-once.test.ts`, `pot-payments.test.ts` to an in-memory state built from the example world (a `stateFromWorld(world)` helper in test fixtures): same cases, same expected figures and French errors. Tags fold into `transaction.tags`. `lineGone` becomes a note when a merge brings a line's tombstone under a live transaction.
- [ ] **Step 2:** implement. Commit `feat(shared): transaction and due commands`.

### Task L2: automatic, transfers, corrections, before Pocket

- [ ] **Step 1:** port `automatic.test.ts`, `transfers.test.ts`, `correct.test.ts`, `before-pocket.test.ts`, `balances.test.ts`; add: two devices' materializations of Netflix for décembre have the same id and merge; a deleted automatic entry stays deleted after another materialization pass.
- [ ] **Step 2:** implement. Commit `feat(shared): automatic entries, transfers and corrections as commands`.

### Task L3: closed-month edits and derived late changes

- [ ] **Step 1:** port `late-changes.test.ts` with expectations moved from stored carries to `lateChangeCarries`, and `closed-month-edits.test.ts` (Phase 6's log; `closed-edits.ts` is this lane's): a transaction edited twice in a closed month logs two records; two devices' edits of the same transaction both stay; a reopen tombstones the month's records, and a record created before the month's live close is not listed; add Review Focus 5: two devices' offline writes into novembre merged → one net, carried into the first open month; after décembre's close freezes `lateChangesIn.novembre`, a further edit carries only the difference; reopen of décembre releases it.
- [ ] **Step 2:** implement. Commit `feat(shared): late changes derived from closes`.

## Lane commands-plan (wave LA)

**Owns:** `packages/shared/src/commands/{settings,setup,start-day,accounts,pots,groups,lines,overrides,instalment,set-aside,move,close,checkin,subscriptions,export,import}.ts`, `packages/shared/src/views/**`.

**Reads:** the matching services and tests; Phase 6's export builders; design §5.3, §7.5.

**Interfaces:** produces the remaining commands; `month.close` and `month.reopen` (K1's command names; one write set each, `lateChangesIn` frozen); `exportDataFrom(state): ExportJson` (the loader; Phase 6's `exportJsonText`, `exportZip` and `csvFiles` are reused as they are); `importLegacy(json: ExportJson, ctx): RecordWrite[]` (ids kept, `lateChangesIn` reconstructed); views `monthInputFor(state, month)`, `searchTransactions(state, query)` (the server's accent folding), and one bundle per screen with the shape today's loader returns: `homeBundle` (`load-home.ts`: `HeroInput` with `lines`, `unplanned`, `lineNames`), `planBundle` (`load-plan.ts`, `carried` included), `setupBundle`, `activityBundle`, `lineHeaderBundle` (`load-line-header.ts`, with `planned`), `addBundle`, `accountsBundle`, `closeBundle` (`load-close.ts`, with the month's `overrides`), `aheadBundle`, `reportsBundle`, `checkInBundle`, `settingsBundle`, `subscriptionsBundle`. They are named `*Bundle`, not `*View`, because each app keeps its own view builder on top (web `buildPlanView`, `comptesView`, `closeTable`, `heroView`; Android `planView`, `editorMonth`, `comptes-model.ts`, `close-model.ts`, `home-model.ts`) and the audit's pure functions in `packages/shared/src/ui/` stay where they are (Decisions, Lanes and contracts). The phone's bundles are the same functions: Android's readers in `apps/mobile/src/data/` (`view.ts`, `month-input.ts`, `accounts-data.ts`, `close.ts`, `checkin.ts`) are what they replace there.

### Task P1: plan, accounts, pots, groups, setup, settings

- [ ] **Step 1:** port `lines.test.ts`, `groups.test.ts`, `pots.test.ts`, `pots-unarchive.test.ts`, `pots-and-accounts.test.ts`, `accounts.test.ts`, `instalments-set-asides.test.ts`, `move.test.ts`, `setup.test.ts`, `settings.test.ts`, `start-day-guards.test.ts`, `subscriptions.test.ts`; the audit round's group moves stay inside a band (`groupMovePatches` swaps two groups' `sortOrder`), and a move writes both groups in one command; FK RESTRICT cases refuse with the same message; SET NULL and CASCADE cases read tolerantly (design §7.3).
- [ ] **Step 2:** implement. Commit `feat(shared): plan, accounts and setup commands`.

### Task P2: close and reopen

- [ ] **Step 1:** port `close.test.ts` (with `close.fixture.ts`); add: the close writes every record at once with deterministic ids (`idFor("carriedEntry", [month, lineId | "leftover"])`); `lateChangesIn` equals the late changes absorbed; two devices' identical closes merge to one.
- [ ] **Step 2:** implement. Commit `feat(shared): close and reopen as one command`.

### Task P3: views

- [ ] **Step 1:** tests: each bundle on `stateFromWorld(exampleWorld)` equals today's loader output on the seeded database for the same `today` (snapshot of the server's JSON taken in the test from the existing services, run once by the lane and committed as fixtures); the golden 78565; `planBundle` passes `carried`; fed to the apps' builders, the bundles give the audit's seed figures (receipt, bands, the two close equations, Comptes, the hero's contributor: Seed figures above); search folds accents as `searchTransactions` on the server does (port the server's cases).
- [ ] **Step 2:** implement. Commit `feat(shared): screen bundles over the local state`.

### Task P4: export and import

- [ ] **Step 1:** port `export.test.ts` (Phase 6's service: the same JSON, CSV and zip from `exportDataFrom(state)` as from the database); tests: `exportDataFrom(importLegacy(x))` = `x` for the seed and for `syntheticYear` (ids, cents, soft-deleted rows, closes with effects); the engine's figures for every month of the synthetic year from the imported state equal the legacy services' (Review Focus 3); a legacy close's stored `lateChange` carries become `lateChangesIn` with no figure moving.
- [ ] **Step 2:** implement. Commit `feat(shared): export from and import into the local store`.

### Task P5: check-in, reports, ahead, months

- [ ] **Step 1:** port `months.test.ts` (with the audit round's `listMonthOverrides`), `reports.test.ts`, `checkin.test.ts` and `checkin.figures.test.ts` (Phase 6's services); `checkIn.done` writes the deterministic check-in record.
- [ ] **Step 2:** implement. Commit `feat(shared): the remaining reads and writes`.

## Lane relay-server (wave LA)

**Owns:** `apps/web/src/server/{relay,devices,keys,pairing,pocket}/**`, `apps/web/src/app/api/{sync/changes,devices,keys,pairings,pocket,me}/**` (except what auth-server owns), `apps/web/src/app/api/isolation.test.ts`.

**Reads:** design §5.4, §6.4, §6.6, §8, §9; K1's contracts.

### Task R1: devices, me, data home

- [ ] **Step 1:** integration tests (`createTestDb()`): `POST devices` registers with label and public key; `GET me` lists devices, `syncMode`, home device (platform, label, last seen); `PATCH devices/[id]` label; `DELETE devices/[id]` revokes and deletes its sessions at once; `POST pocket/sync-mode {local}` sets the home device, deletes `sync_records` and `key_envelopes`; `{cloud}` from the home device only; `POST pocket/home` makes this device home.
- [ ] **Step 2:** implement. Commit `feat(api): devices and the data home`.

### Task R2: the relay

- [ ] **Step 1:** tests: push keeps a record only if its HLC beats the stored one, bumps `seq`, answers `superseded`; pull pages by `seq` with `more`; a blob over 64 KB, a push over 500 records or 1 MB → `too_large`; an HLC more than 5 minutes ahead → `clock_skew` with the server's time; a stale epoch → `epoch_stale`; any push in `local` → `sync_off`, the data home's included (§8.2's upload, envelope then records, runs after `POST pocket/sync-mode {cloud}`, so local-only's LO1 makes its calls in that order); a log line never holds a blob (spy on the logger); `auth_attempts`-style rate limit per device.
- [ ] **Step 2:** implement. Commit `feat(api): the encrypted relay`.

### Task R3: keys, pairing, isolation

- [ ] **Step 1:** tests: envelope get and put (recovery, per epoch); rotate begin keeps both epochs, commit deletes the old; pairing created, approved once, read once then deleted, expired after 5 minutes (clock injected); isolation suite: two Pockets, every route of this lane and auth-server's refuses the other's slots, devices, envelopes and pairings.
- [ ] **Step 2:** implement. Commit `feat(api): key envelopes, rotation and pairing`.

## Lane auth-server (wave LA)

**Owns:** as the accounts plan's lane (`apps/web/src/server/auth/**` except K1's files, `apps/web/src/app/api/auth/**`, `apps/web/src/app/api/me/delete/**`, `apps/web/src/server/services/purge-users.ts`, `apps/web/scripts/purge-accounts.ts`, `apps/web/src/server/rate/**`).

### Task A1: as the accounts plan's Tasks A1–A4, minus tenancy

K1 made `apps/web/src/server/auth/{sessions,viewer,request,testing}.ts`; this lane may edit `request.ts` to call its per-user rate-limit bucket inside `withViewer` (A4). Sign-in on both apps posts Google's ID token (`authGoogleToken`): there is no code exchange and no client secret, anywhere.

- [ ] **Step 1:** its tests, plus: a first sign-in creates a user only if the email is in `POCKET_SIGNUP_ALLOWLIST` (else `not_allowed`, nothing stored but the attempt); the purge writes `deletion_journal`, and re-applying the journal after a restore deletes the user again; the Android ID token is accepted from the release and debug client ids only.
- [ ] **Step 2:** implement. Commit `feat(api): Google sign-in, sessions and deletion`.

## Lane mobile-store (wave LB)

**Owns:** `apps/mobile/src/data/**` (the store adapter, key storage, sync runner, first-run migration from the old cache), `apps/mobile/src/data/legacy/**` (the old cache readers, kept for the migration), `apps/mobile/src/ui/sync/**` (the sync status and its sheet: the outbox and quarantine counts, which also closes Phase 6's follow-up on the queue count and _Synchronisé à_). Android's readers `data/view.ts`, `month-input.ts`, `accounts-data.ts`, `close.ts` and `checkin.ts` give way to commands-plan's bundles here.

**Reads:** spike 2's decision; design §6.2, §7.2, §8.6, §11.3; Phase 2–6's data layer.

### Task MS1: adapter and key

- [ ] **Step 1:** tests (node:sqlite as today): the expo-sqlite adapter commits atomically (a throw mid-commit leaves the previous state), round trips `SealedRow`s; the data key in SecureStore (`requireAuthentication: false`), read once at launch; "store present, key missing" → the store is moved aside (never deleted silently) and the app goes to the restore screen.
- [ ] **Step 2:** implement, snapshot in its own table (one row). Commit `feat(mobile): encrypted local store`.

### Task MS2: sync runner

- [ ] **Step 1:** tests: the existing triggers and backoff drive push then pull; `clock_skew` corrects the offset from the `Date` header and retries once; `sync_off` stops pushing and shows the state local-only draws; a kill between push and acknowledge resends the same rows (idempotent on the relay); a cut pull resumes.
- [ ] **Step 2:** emulator (lock), release build: airplane mode with every kind of write, kill mid-push, cold start with 10 000 records ≤ 150 ms with a snapshot and ≤ 700 ms without (spike 2's budget), logged as `POCKET_COLD {ms}`. Commit `feat(mobile): sync through the relay`.

## Lane web-store (wave LB)

**Owns:** `apps/web/src/local/**`.

### Task WS1: adapter, leader tab, key

- [ ] **Step 1:** tests (fake-indexeddb): the IndexedDB adapter commits atomically and keeps the snapshot as Task S2 says; one leader tab per origin (Web Locks) runs sync and writes, the others send commands over BroadcastChannel and receive state changes; the leader closing hands over; the key remembered as a data key wrapped by a non-extractable AES-GCM key in IndexedDB, or kept in memory only (_Se souvenir de ce navigateur_ off); `POCKET_DEV_KEY` unlocks in E2E and is refused in production.
- [ ] **Step 2:** `useStore()` and `useBundle(bundleFn)` hooks; a `seedEncrypted(pocket, key)` E2E helper in `apps/web/e2e/world.ts`. Commit `feat(web): the browser's local store`.

## Lane mobile-auth (wave LB)

**Owns:** as the accounts plan's lane (`apps/mobile/modules/google-sign-in/**`, `apps/mobile/src/data/auth.ts`, `apps/mobile/src/app/sign-in.tsx`, the account section of Android _Réglages_).

### Task MA1–MA2: as the accounts plan's M1–M4, adapted

- [ ] **MA1:** Credential Manager module and sign-in screen per the boards (_Continuer avec Google_, allowlist refusal, offline); the session expiring never blocks local work (the banner _Reconnecte-toi pour synchroniser_).
- [ ] **MA2:** sign-out by mode (design §8.5): with sync on, push first or list; on the data home with sync off, the backup first and `SUPPRIMER`; another Google account needs the current data removed first. Emulator with a test Google account against a local server. Commits `feat(mobile): Google sign-in` and `feat(mobile): signing out keeps or hands over the data`.

## Lane web-auth (wave LB)

**Owns:** `apps/web/src/proxy.ts`, `apps/web/src/app/connexion/**`, `apps/web/src/app/confidentialite/**`, `apps/web/src/app/compte/**`, the account section of web _Réglages_, `apps/web/e2e/auth.spec.ts`.

### Task WA1: as the accounts plan's W1–W3

- [ ] `/connexion` per the boards, the signed-out state, the privacy page with design §9's facts, account deletion; E2E with dev sign-in. Commit `feat(web): sign-in and account`.

## Lane legacy-bridge (wave LB)

**Owns:** `apps/web/src/server/legacy/**`, `apps/web/src/app/api/legacy/**`, the 410 guard on the domain routes, `scripts/legacy-import.ts`, the first-run migration flow's logic in `packages/shared/src/migrate/**` (screens in keys-ux).

### Task B1: the server side

- [ ] **Step 1:** tests: `GET legacy/export.json` owner only (others 403), equals Phase 6's export; every domain write route answers 410 `migrated`; `POST sync` accepted until the owner's Pocket is past the migration's check, then 410; `legacy:import` loads an export into empty legacy tables, and export → import → export is identity.
- [ ] **Step 2:** implement. Commit `feat(api): the legacy bridge`.

### Task B2: the first-run migration

- [ ] **Step 1:** `migrateFromLegacy(deps)` as a state machine (`flushQueue → fetchExport → import → check → makeKey → upload`), each step resumable after a kill; the check compares every month's figures and every balance to the legacy `summary` and balances to the cent and stops on the first difference (_check failed_ board); rehearsal on the seed plus `syntheticYear` in a scratch database.
- [ ] **Step 2:** commit `feat(shared): the checked first-run migration`.

## Lane web-rewire-today (wave LC)

**Owns:** `apps/web/src/app/(app)/{page.tsx,activity,add,subscriptions,@modal}/**`, `apps/web/src/ui/{home,activity,add,subscriptions,bars}/**` (with `load-home.ts`, `load-line-header.ts`, `home/move-dialog.tsx`), their `load-*.ts` (deleted).

**Reads:** the audit round's _Outcome of wave B_ (Home: `heroView` with `lines`, `unplanned`, `lineNames`, the contributor's link; Activity: `LineHeaderData.planned`).

### Task WT1

- [ ] Home, Activity (search included), Add, transaction detail and subscriptions read `useBundle(homeBundle)` etc. and write through `store.run`; every `router.refresh()` in these files goes (`activity-screen.tsx`, `line-header.tsx`, `add-screen.tsx`, `home-screen.tsx`, `move-dialog.tsx`); skeletons until the store opens. Existing specs (`home`, `activity`, `activity-pages`, `add`, `subscriptions`, `press`, `bars`, `open`) green on `seedEncrypted`, Home negative's _dont 942,50 € hors plan_ included; a new offline save on the web (context offline, save, back online, synced). Commit `feat(web): today's screens on the local store`.

## Lane web-rewire-plan (wave LC)

**Owns:** `apps/web/src/app/(app)/{plan,accounts}/**`, `apps/web/src/app/setup/**`, `apps/web/src/ui/{plan,accounts}/**` (with `plan-view.ts`, `group-moves.ts`, `overrides-section.tsx`, `accounts-view.ts`, `pending.tsx`, `dialogs.tsx`).

**Reads:** the audit round's _Outcome of wave B_ (web Plan and Comptes).

### Task WP1

- [ ] Plan (the receipt, bands, one-line rows, the override sheet's months), setup, Comptes (pots nested in their account) and pending transfers on the store; `buildPlanView` and `comptesView` keep their shapes and take `planBundle` and `accountsBundle`; every `router.refresh()` here goes (`plan-screen.tsx`, `overrides-section.tsx`, the four setup steps, `accounts-screen.tsx`, `dialogs.tsx`, `pending.tsx`). Specs `plan`, `plan-rollover`, `plan-instalments`, `accounts`, `pot-flows`, `compact-width` green; the receipt 2 580 / 2 027,65 / 552,35 € and Cadeaux's 30 € carried. Commit `feat(web): plan and accounts on the local store`.

## Lane web-rewire-months (wave LC)

**Owns:** `apps/web/src/app/(app)/{close,ahead,reports,check-in,settings}/**`, `apps/web/src/ui/{close,ahead,reports,checkin,settings}/**` (with `load-close.ts`, `load-checkin.ts`, `close-view.ts`), `apps/web/e2e/close-kit.ts`, except the _Réglages_ sections keys-ux, local-only and device-safety own.

**Reads:** the audit round's _Outcome of wave B_ (the close: `closeTable`, `openSkipped`, the month's overrides; Reports; Ahead's `margin-first.ts`).

### Task WM1

- [ ] Close (refused when not caught up with sync on: _Disponible en ligne_; the equation and skipped rows from `closeBundle`), Ahead, year grid, Reports, check-in, _Réglages_ and export from the store; every `router.refresh()` here goes (`close-screen.tsx`, `checkin-screen.tsx`, `settings-screen.tsx`, `start-day-dialog.tsx`). Specs `close`, `close-january`, `ahead`, `reports`, `check-in`, `settings`, `gate`, `shots` green (novembre 126,40 €, décembre on 6 January 777,82 €); a close spec with the page offline. Commit `feat(web): months, reports and settings on the local store`.

## Lane mobile-rewire-plan (wave LC)

**Owns:** `apps/mobile/src/ui/{plan,setup,accounts}/**` (with `plan-data.ts`, `editor-month.ts`, `override-sheet.ts`, `plan-actions.ts`, `PlanDialogs.tsx`, `comptes-model.ts`, `detail-model.ts`, `sheets-model.ts`, `archived-model.ts`), `apps/mobile/src/app/{plan,setup,accounts,pots,loans,line}/**`.

**Reads:** the audit round's _Outcome of wave B_ (Android Plan and Comptes).

### Task RMP1

- [ ] Every online-only write in these screens becomes a command (plan edits, overrides, group moves, setup, accounts, pots, loans, instalments, set-aside, move money); `planView` and `editorMonth` read `planBundle` (older months from the store, not the server summary). Emulator (lock, first in LC): plan edit, setup and move money in airplane mode; figures equal the web's on the same seed (receipt, bands, Cadeaux, Comptes). Commit `feat(mobile): plan and accounts work offline`.

## Lane mobile-rewire-today (wave LC)

**Owns:** `apps/mobile/src/ui/{home,activity,add,close,ahead,checkin,settings,subscriptions}/**` (with `home-model.ts`, `line-header-model.ts`, `close-model.ts`, `ahead-model.ts`, `checkin-model.ts`, `settings-model.ts`), `apps/mobile/src/app/{(tabs),transaction,close,after-close}/**`, `apps/mobile/src/app/{add,check-in,settings,subscriptions}.tsx`, except the _Réglages_ sections keys-ux, local-only and device-safety own.

**Reads:** the audit round's _Outcome of wave B_ (Android close and Home).

### Task RMT1

- [ ] Every online-only write here becomes a command; _Disponible en ligne_ stays only on close and reopen with sync on and not caught up; older months and search from the store; `stepLinesView` and `equationView` read `closeBundle`. Emulator (lock, after mobile-rewire-plan): add, edit and delete offline, the close of décembre on 6 January (777,82 €), Home negative; figures equal the web's. Commit `feat(mobile): every write works offline`.

## Lane keys-ux (wave LC)

**Owns:** `apps/mobile/src/keys/**`, `apps/web/src/keys/**`, their routes (`apps/mobile/src/app/{phrase,pair,devices}/**`, `apps/web/src/app/(app)/{phrase,pair,devices}/**`, `apps/web/src/app/unlock/**`), the first-run flow's screens (owner migration included), the _Appareils_ and the sync-status part of _Synchronisation_ (the on/off switch is local-only's).

### Task KX1: phrase and first run

- [ ] Boards' first run (_Où garder ton budget ?_, the owner's migration steps), phrase show, verify three words, kit print (web) and save (Android), Home's phrase banner first. E2E and emulator. Commit `feat: the recovery phrase`.

### Task KX2: pairing and unlock

- [ ] Web shows the QR (`uqr` to SVG), the phone scans (`expo-camera`), phone ↔ phone, the 12-word fallback, _Se souvenir de ce navigateur_, the web unlock and revoked states; E2E with two contexts and `pocket://dev/pair`; emulator scan of a QR on screen. Commit `feat: pairing by QR code`.

### Task KX3: devices, revoke, rotate

- [ ] _Appareils_ (rename, _Retirer cet appareil_, _Il a été perdu ou volé_ → rotation with progress, resumable), the roster record, the quarantine row; E2E revoke then rotate with a third context that must re-pair. Commit `feat: devices, revocation and key rotation`.

## Lane local-only (wave LD, cut line)

**Owns:** `apps/{mobile,web}/src/sync-mode/**`, the switch in _Synchronisation_, the data-home screen, the old-phone state.

### Task LO1–LO2

- [ ] **LO1:** turning sync on (phrase if none, encrypted upload with progress) and off (choose the home, backup first preselected, confirm, server copy deleted); the popup as a full screen on other devices, _Je n’ai plus ce téléphone_ → restore or _RECOMMENCER_. Commit `feat: Cloud Sync on and off`.
- [ ] **LO2:** another device with unsent changes when sync went off elsewhere (list, plain export, deliberate delete); the old phone that is no longer home (blocks writes, export, keep-its-data path). E2E: web in `local` shows the popup; emulator: off then on. Commit `feat: the data home`.

## Lane device-safety (wave LD, cut line)

**Owns:** `apps/mobile/src/safety/**`, `apps/mobile/src/app/{lock,restore}.tsx`, _Sécurité_ and the backup row in _Réglages_, the close's last step's backup offer.

### Task DS1–DS2

- [ ] **DS1:** `.pocket` backup (`sealFile`, SAF save, the date in _Réglages_), restore with the phrase (document picker), the close's _Sauvegarder maintenant_ with sync off; emulator: backup, clear data, restore. Commit `feat(mobile): encrypted backup file`.
- [ ] **DS2:** app lock (`expo-local-authentication`, launch and after 5 minutes, quick-add too, `FLAG_SECURE` while locked); emulator. Commit `feat(mobile): app lock`.

## Lane cleanup-docs (wave LD)

**Owns:** removal of the old services and routes (on the owner's word, after the migration), `docs/spec/**`, `docs/design/**` changes of design §14.8, the roadmap's Phase 7 card per design §14.5, the privacy page's text.

### Task CD1

- [ ] Docs per design §14 (03-features, 04-v1-scope, 02-concepts' derived late changes, patterns.md, 11-platforms, the Phase 7 card, the backlog). Commit `docs: local-first in the spec and design`.
- [ ] On the owner's word after the migration window: a migration dropping the 14 legacy tables and `sync_ops`, the legacy routes and the old services deleted; `pnpm verify`; no import of `server/services` remains. Commit `refactor!: remove the server-side ledger`.

---

## Outcome

### Outcome of wave K (12 December)

K1 ran as two helpers in parallel (server half `lf/k1-server`, local half `lf/k1-local`), K2 as one, K3 by the orchestrator with a helper for the emulator; a last helper fixed what the two K1 halves left across each other's files. All merged into `lf/wave-k`, then `local-first`.

**What the LA lanes code against (as built):**

- **Server contracts** (`packages/db`, `packages/shared/src/api/`, `apps/web/src/server/auth/`): migration `0008_local_first_server.sql` with `users`, `identities`, `sessions`, `auth_attempts`, `pockets` (with `pending_key_epoch`, so the relay knows a rotation has begun), `pocket_members`, `devices`, `sync_records` (primary key `pocket_id`, `slot`; `size` checked against the blob), `key_envelopes`, `pairings`, `deletion_journal`. Route keys exactly as Task K1 lists them. `withViewer(handler(request, viewer, ctx))` runs the Origin check, the 1 MB body limit (413 `too_large`), then the session (401); `createTestAccount(db, …)` in `server/auth/testing.ts` gives integration tests a viewer before auth-server lands. Existing routes are untouched (still `serviceRoute`, no session) until legacy-bridge. `keysEnvelopeGet` answers `{ envelope: null }` before a phrase exists; `POST pairings` has no body (the public key and S travel only in the QR); a pairing's `payload` is opaque to the server. `assertSafeEnv()` runs at server start (`instrumentation.ts`). `forbidden` (403) added for the Origin check and the owner-only legacy export.
- **Local contracts** (`packages/shared/src/{local,crypto,commands,views}/`): `RecordKind` = `settings, monthStartRule, account, pot, group, line, lineOverride, transaction, tag, pendingTransfer, carriedEntry, monthClose, closedMonthEdit, checkIn, device, meta`; `recordSchemas`, `RECORD_VERSION` (all 1), `parseRecord` (bad record → quarantine `schema` or `version`). `LocalState` has `get`/`all` (live, sorted by id) and `record`/`records` (tombstones included). `CommandContext` adds `newId()` so commands that need a random id stay repeatable. `Command` variants (field `type`): `settings.patch`, `settings.startDay`, `setup.patch`, `beforePocket.set`, `account.{create,patch,archive,unarchive,correct}`, `pot.{create,patch,archive,unarchive}`, `group.{create,patch,archive,unarchive,delete}`, `line.{create,patch,delete,archive,unarchive}`, `lineOverride.{put,delete}`, `instalment.create`, `setAside.create`, `transaction.{upsert,delete,restore}`, `due.{validate,skip}`, `plan.move`, `transfer.{done,update,delete,restore}`, `month.{close,reopen}`, `checkIn.done`, `automatic.materialize`, `legacy.import`; `runCommand` and `COMMAND_HANDLERS` are real, each lane fills its own area's map. No device, meta or pocket-creation command yet: LB asks. `idFor` is real (landed here, not in S1). `lateChangesIn` on the month close, defaulted; the legacy services return `{}`.
- **Crypto layout** (pinned by `crypto/vectors.ts`, generated by `packages/shared/scripts/gen-crypto-vectors.ts`): AAD parts UTF-8 joined by `|`; the recovery envelope's AAD is `pocket/recovery/v1|epoch`; pairing's `pocket/pairing/v1|pairingId`; the snapshot isn't padded; padding is a 4-byte length prefix then zeros to a multiple of 64 (Task C1's figures fixed accordingly); `idFor` = SHA-256 of `JSON.stringify(["pocket/id/v1", kind, ...key])` as UUID v8, a tag's name folded (NFC, lower case) first. `x25519.importPrivateKey(pkcs8)` added to `CryptoProvider`. The recovery vector carries its French words (_botte dégrafer réserve …_), taken from `@scure/bip39`'s list, whose accents are decomposed (NFKD): the phrase screens normalize before showing or comparing words (Task C2, keys-ux). `packages/shared/src/globals.d.ts` types `TextEncoder`, `TextDecoder` and the `crypto` subset shared uses, without the DOM lib. `DEVICE_PLATFORMS` and `publicKeySchema` live in `api/`; `local/records.ts` re-exports them.
- **Fixtures:** `syntheticYear(seed)` (exactly 2 000 transactions, today 2027-07-04, closes juillet → novembre) and `stateFromWorld(world)` (the golden 78565 from it), exported as `@pocket/shared/fixtures/synthetic-year` and `…/state-from-world`.
- **Docs (K2):** 09-content has every approved string (glossary first, _Restaurer_), plus the ones the helper had to write: the web's offline snackbar, the quarantine line's singular, the close's _Aucune sauvegarde pour l’instant._, the delete-account dialog, the sign-in rate limit and the full Pocket. Screen docs `sign-in.md` (`login.md` now points to it), `recovery-phrase.md`, `pairing.md`, `devices.md`, `sync.md`, `app-lock.md`, `backup.md`; settings, home and patterns updated; the conflict note's icon is `info` (`history` already marks _Avant Pocket_). Routes the plan doesn't name are marked _proposed_ in the screen docs. Left for cleanup-docs: the older offline wording in patterns.md and 09-content, 07-iconography's new icons, a revoked Android phone's screen (no board drew one).
- **Dependencies and tooling (K3):** the packages of Step 1 (`react-native-quick-crypto` resolved to 1.1.10, the spike's version), `@noble/hashes` for `idFor`; `allowBackup: false`, CAMERA, USE_BIOMETRIC; app stubs in `apps/{mobile,web}/src/keys`, `apps/mobile/src/safety`, `apps/web/src/local`; `lane.sh new lf <lane>` cuts `lf/<lane>` from `local-first` (probe checked). `pnpm audit --prod`: no known vulnerabilities.
- **Emulator (K3 Step 4, all pass):** a dev build with the new modules renders Home (785,65 €) with no fatal; spike 1's 17 vectors pass on this branch's release build; a release APK of this branch (1127), signed with Pocket's key, installs over a release 1119 through the in-app update with an unsent offline expense kept and then sent. Shots in `/private/tmp/pocket-shots/lf-k3/`. Seen in passing: the Home banner's _Réessayer_ didn't resend a failed transaction (only its row's did), which `queue.ts` may intend; mobile-store rebuilds that path anyway.

**Decided in wave K (orchestrator):** no `GOOGLE_CLIENT_SECRET` anywhere: both apps post Google's ID token, so there is no code exchange (the accounts design's web redirect flow is dropped). auth-server may edit `request.ts` to add its rate limit inside `withViewer`. `idFor` moved from S1 to wave K so the commands lanes don't wait on store-core.

### Outcome of wave LA (12 December)

Six lanes, one review and one fix round each: crypto, commands-plan and auth-server ready; store-core, commands-ledger and relay-server each with one important finding left, fixed after the merge by the orchestrator's helpers (`lf/la-fix-store`, `lf/la-fix-commands`, `lf/la-fix-relay`). Merged into `lf/wave-la` in the order crypto, store-core, auth-server, relay-server, commands-ledger, commands-plan, with no conflict. Cost: `wave-cost.py wf_c6e336da-1a9`, weighted 24,07 M tokens (cache read 137,79 M, cache write 3,35 M, output 1,22 M), 24 agents, 48 minutes. Lanes removed.

**What wave LB codes against (as built):**

- **crypto** (`packages/shared/src/crypto/`): sealed records, keys and slots over `CryptoProvider` (`webCryptoProvider`), the French phrase and its envelopes, pairing (X25519 + S), and the Android provider with its self-test (`crypto/selftest.ts`, run by the app's dev door: 28 of 28 on `emulator-5554` in the implement round; the fix round's backup change wasn't re-run there, so the gate runs the self-test again). The `.pocket` backup's layout changed so a file opens on a new phone with only the 12 words: magic `POCKET 00 01`, a clear header (pocketId, epoch u32 big-endian, the 60-byte recovery envelope), then nonce, body and tag; AAD `pocket/file/v1|pocketId|epoch|envelope hex`. API: `sealFile(p, keys, { pocketId, envelope }, plain)`, `readFileHeader(file)`, `openFile(p, keys, file)`, `openFileWithRecoveryKey(p, recoveryKey, file)` → `{ pocketId, epoch, dataKey, keys, plain }`; pinned by a `file` vector in `vectors.ts`. A backup opens with the words that were current when it was made (backup.md); `sealFile` can't check that the envelope matches `keys.epoch`, so DS1 restores a fresh backup once (or checks the stored envelope's epoch) after saving.
- **store-core** (`packages/shared/src/local/`): HLC, merge (a tombstone beats a zero-clock materialization; a newer edit undeletes), the store with outbox coalescing, quarantine, cursor, journal plus sealed snapshot (spike 2), and property tests that random multi-device histories converge. `wipeTombstoneData(today, { localOnly? })` wipes only when caught up: a complete pull within `CAUGHT_UP_MS` (30 s) and never one stamped ahead of the corrected clock; `setClockOffset` forgets `lastPulledAt` when the offset changes. MS2 calls it right after a complete pull, with `localOnly` when the Pocket is in `local`. An edit to a row whose tombstone was wiped is refused with `not_found` (_Cet élément n’existe plus_), never dropped silently.
- **commands-ledger** and **commands-plan** (`packages/shared/src/commands/`, `views/`): every service write as a command, ported tests green; `month.close`/`month.reopen` freeze `lateChangesIn`; the `*Bundle` views equal the legacy loaders on the seed (golden 78565, the audit's figures); `exportDataFrom`, `importLegacy`. Decided at the merge: a **legacy close keeps a baseline** in `lateChangesIn` under its own month (what the month recomputes to, minus its snapshot, minus the legacy late-change carries), because legacy snapshots can't be recomputed from their rows (juillet–octobre have no rows in the seed); derived late changes count it as already taken in, the export and the screens leave it out, a local close has none (`legacyBaselines`, `withBaseline`, `withoutBaseline` in `commands/late-changes.ts`). **`RecordWrite.purge?: true`** with `data: null` stores a tombstone with no data: `beforePocket.set` purges the rows it replaces, as legacy hard-deleted them, while a before-Pocket row deleted by hand stays soft-deleted and keeps its line handled, as in legacy.
- **relay-server** (`apps/web/src/server/{relay,devices,keys,pairing,pocket}/`): devices, `me`, data home, the relay (push and pull, the isolation suite), envelopes, rotation, pairing. No blob ever reaches a log, even on a database error (`withoutBlobs`, `RelayWriteError`). **In `local` the server accepts no push and no envelope from any device, the data home's included** (`sync_off`), and a repeated `local` request deletes the server copy again. §8.2's upload runs after `POST pocket/sync-mode {cloud}` (Task R2 reworded); while the home uploads, other devices may pull a partial copy and get the rest on their next pulls.
- **auth-server** (`apps/web/src/server/auth/`, `app/api/auth/**`, `me/delete`, the purge): Google ID token sign-in with `aud` always the web client id (the phone's token included), the allowlist, dev sign-in refused in production, sessions, deletion with its 30-day purge and `deletion_journal` (only the users actually deleted are journalled), the per-user rate limit in `withViewer`.

**Follow-ups (owned):**

- **legacy-bridge (B1), must:** the local store's export doesn't write derived late changes as legacy `lateChange` carries. For the rollback path (`legacy:import` of an export from the new store) the figures would move by any late change a later close hasn't taken in. B1's rollback test (export → `legacy:import` → legacy figures equal) covers it, and the export writes those carries.
- **local-only (LO1):** call `pocket/sync-mode {cloud}`, then upload the envelope, then every record. Design §8.2 step 2 still lists the mode switch last: cleanup-docs corrects it.
- **device-safety (DS1):** see crypto above (a backup's envelope and its epoch).
- Nits the lanes left (20 across the six lanes, none a figure): for example `encodeHandover` doesn't validate the roster it seals (the new device then fails with `format`), `sealFile`'s epoch bound has no test, two Biome warnings in `views/search.ts`. Kept in the lanes' reports; the perf and resilience passes of Phase 7 pick up what matters.

### Outcome of wave LB (14 December)

Five lanes, one review and one fix round each: mobile-auth and web-auth ready; web-store and legacy-bridge held back only by `move.test.ts` (an existing test dated its override from the real clock against a pinned today; web-auth's branch fixed it); mobile-store with one important finding left, the cold start. Merged into `lf/wave-lb` in the order legacy-bridge, web-auth, web-store, mobile-store, mobile-auth, with no conflict; the merge then failed two mobile tests where the lanes meet (the gate's route list lacked `dev/store-bench`, the symbol table lacked `upload`) and nothing bound the store to the sign-out. Three helpers fixed the rest from the merge: `lf/lb-fix-mobile` (the wiring and the mobile nits), `lf/lb-fix-web` (the web sign-in and web-store nits), `lf/lb-fix-perf` (the cold start). Cost: `wave-cost.py wf_607b389e-1e1`, weighted 23,23 M tokens (cache read 147,51 M, cache write 2,97 M, output 0,95 M), 20 agents, 67 minutes; the three helpers about 0,56 M tokens more. `pnpm verify` in a clean worktree at `752ae1a`: all passed (lint, typecheck, unit and integration tests, 144 E2E with 1 skipped, the Android bundle); a first run timed out one test (`importLegacy`'s synthetic year, 0,4 s alone) at host load 18. Lanes removed.

**What wave LC codes against (as built):**

- **mobile-store** (`apps/mobile/src/data/local-store/`): the expo-sqlite adapter (schema v2, upgraded in one transaction), the controller and its hooks in `@/data/local-store` (`useLocalPhase`, `useLocalStore`, `useBundle`, `useRelaySync`, `syncLocalNow`, `refreshLocal`), `startWithKey`, `wipe()`. A store whose key is lost is moved aside and stays `keyMissing` across launches until a key opens it; a key of the same Pocket on an empty store restores the newest aside (rows, outbox, cursor, meta). The sync runner reads today at the corrected clock (`deviceToday`) and checks the relay's last `Date` (aged on a monotonic clock) before every wipe, in cloud and in local; the cursor never goes back; the 30 s timeout covers the body. The sync mode is kept per Pocket (`syncMode:<pocketId>`). `local-store/startup.ts`, imported by the root layout, binds the store to the auth (`bindLocalData`: unsent counts the asides too, wipe removes the store, the asides, the prefs and the key) and gives the relay the session's token; it opens nothing.
- **web-store** (`apps/web/src/local/`): the IndexedDB adapter, one leader tab per browser (Web Lock, BroadcastChannel; keys cross tabs only as non-extractable `CryptoKey`s), `useStore`, `useBundle`, a failed open shown in every tab with `retry()`, the sync with a follow-up run when 50 pushes leave rows. `seedEncrypted` in `e2e/world.ts` changes no existing spec.
- **mobile-auth** (`apps/mobile/src/data/auth.ts`, `ui/account/`, `modules/google-sign-in`): Credential Manager's ID token, one Google account per install, the sign-in gate. **Every new root route is placed in `ui/account/routes.ts`** (`routes.test.ts` fails otherwise): keys-ux, device-safety and local-only choose for theirs whether it opens before sign-in. Sign-out with unsent changes asks for _SUPPRIMER_ typed; an unbound store fails closed. Emulator: the sign-in with the owner's test account, then `pocket://point`, `pocket://cloture` and `pocket://transaction/abc` signed out and signed in, on `emulator-5554` (debug build of `fr.matthieumnz.pocket`).
- **web-auth** (`apps/web/src/app/{connexion,confidentialite,compte}/`): Google Identity Services' token, `googleTokenRequestSchema.client` widened to `sessionClientSchema` (taken); a sign-in that sets the web cookie must be same-origin and `application/json` (403 `forbidden` otherwise; the phone is unaffected); the privacy page reads `POCKET_CONTACT_EMAIL` through `env.ts` and production warns at start when it is unset. E2E signs in through the real dev route under `--dev` only (production refuses the route by design).
- **legacy-bridge** (`apps/web/src/server/legacy/`, `packages/shared/src/migrate/`): `GET legacy/export.json` (owner only), `legacy:import`, the export writing derived late changes as legacy carries without the baselines (rollback test: export → `legacy:import` → the legacy figures equal), `migrateFromLegacy`. The 410 refusal sits behind `POCKET_LEGACY_READ_ONLY=1`, off by default; `POST sync` takes the owner's old queue until the Pocket is past the migration's check (Decisions reworded).

**Decided at the merge:**

- **Cold start**: the budget counts the whole launch, from the database open to state ready. After the fix (snapshot opened without copies, a rebuilt snapshot written after the open, the journal read once, the key read and derived alongside the database, synchronous launch reads), on `emulator-5554` with 10 000 records and host load 4–6: with the snapshot a median of 208 ms at launch and 124 ms once the app's own launch work is done; without it 1 063 ms (860 once done). The emulator has one vCPU shared with the splash and the first render. **The gate measures both on the owner's phone**; wave LC starts `localController().open()` as early as the root layout allows. If the phone misses, the costs left are AES-GCM and zod per record (`crypto/envelope.ts`, `local/records.ts`) and an ASCII-only snapshot (`sealSnapshot`, which changes the pinned vector): not taken now.
- `dev/crypto-selftest` and `dev/store-bench` open before sign-in; both redirect home in a release build but are still in its bundle (no build step leaves a route out yet): Phase 7 or cleanup-docs.
- The sign-out dialog with unsent changes adds _Écris SUPPRIMER pour confirmer_ and _Exporter mes données_ (existing strings); cleanup-docs updates 09-content's _Se déconnecter ?_ row and settings.md § Compte Google.

**Follow-ups (owned):**

- **Deploy, must (gate):** `compose.prod.yml` passes none of `GOOGLE_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_IDS`, `AUTH_COOKIE_SECRET`, `IP_HASH_SALT`, `POCKET_SIGNUP_ALLOWLIST`, `POCKET_LEGACY_READ_ONLY` to the web container (the accounts plan's deploy step lists them). Sign-in answers 500 without `IP_HASH_SALT`. `POCKET_CONTACT_EMAIL` is passed; its value is the owner's to give.
- **web-rewire-today (WT1):** a 401 in `lib/api.ts` sends to `signInHref(path, { expired: true })`; sign-out wipes the browser's store; the web's _Supprimer aussi les données de ce téléphone ?_ after a deletion; _Réessayer_ on the store's `failed` state calls `retry()`.
- **mobile-rewire-today (RMT1):** the controller's `wipe()` leaves the old `pocket.db` cache; remove it once the screens have moved.
- **keys-ux / device-safety (DS1):** a restored aside whose rows have an older epoch than the 12 words give goes to quarantine (`LocalStore.openRow`); re-seal those rows or list them with the plain export (`readAsideOutbox`).
- **local-only (LO1, LO2):** `dataHome` in the store's port is always false until LO1 records it; LO2's plain export provides `exportPlain`, until then the sign-out dialog shows the typed field without _Exporter mes données_.
- Nits the lanes left (about 25, none a figure): for example `ERR_NO_CREDENTIAL` shows _Google ne répond pas_ (no Google account on the phone: the deck needs a line), the sign-out text in `local` with the home elsewhere still says the server keeps a copy, a closed Google popup shows no note on the web, the sign-in note is filled rather than outlined, `/compte/supprimer` opens with the dialog's sentence. Kept in the lanes' reports; cleanup-docs and Phase 7 pick them up.

### Outcome of wave LC (14 December)

Six lanes, one review and one fix round each (`wf_d0147c4a-8bc`): mobile-rewire-plan, mobile-rewire-today and web-rewire-months ready; web-rewire-today held back by merge order (its Home read the store while five seeded specs still wrote through the legacy API), web-rewire-plan with one important finding (a half-pulled store could overwrite the settings record), keys-ux with four (a rotation's launch redirect on Android, words kept after a re-pair, Android without the legacy-owner rule, the Android kit and emulator steps). Merged into `lf/wave-lc` from `48d697b` in the order mobile-rewire-plan, mobile-rewire-today (one dev seed door kept, `ui/plan/DevSeed`), keys-ux, web-rewire-today, web-rewire-plan, web-rewire-months; the web lanes had each mounted the browser's store their own way (four mounts), merged provisionally. Then three fix rounds from the merge, each helper on its own branch: `lf/lc-fix-web`, `lf/lc-fix-keys-b`, `lf/lc-fix-mobile-wt`; `lf/lc2-web`, `lf/lc2-keys`; and, on the owner's word to fix everything found along the way, `lf/lc3-web`, `lf/lc3-mobile`, `lf/lc4-last`. Cost: `wave-cost.py wf_d0147c4a-8bc`, weighted 58,03 M tokens (cache read 422,18 M, cache write 5,40 M, output 1,81 M), 22 agents, 125 minutes; the eight helpers about 2,4 M tokens more. `pnpm verify` in a clean worktree at `30617c0`: all passed (lint, typecheck, schema, unit and integration tests, 153 E2E with 1 skipped, the Android bundle with its no-dev-code check); earlier runs on the way caught two cross-package tests `check.sh` does not run (the schema's foreign keys, the French typography over the phone's files), fixed on `lf/wave-lc`, and one E2E (`activity-pages.spec`) that failed once at host load 18 and passes alone 5 of 5. Lanes removed.

**What wave LD codes against (as built):**

- **web, one store per tab:** the root layout hosts the tab's only `TabStore` (`LocalStoreHost`); the keys gate (`keys/root.tsx`, `gate.tsx`) hands it the Pocket and device once the browser is a registered device, and every page, the Add modal, `/setup` and the segments read it (`useStore`, `useBundle`). `SyncStatus` carries `unsent` (kept by the leader), `pulled` and `progress`; `firstPullDone(sync)` reads the persisted `StoreMeta.pulledOnce` (kept across a clock correction), and until then `TabStore.run` refuses the settings writers (`NotPulledError`) and Premiers pas waits. `TabStore.switchKey(key, {remember})` switches the store in place (rotation, re-pair), no reload. One browser registers once (server lock on the session, one key pair per browser).
- **mobile:** every screen reads `@/data/local-store`; the old Phase 6 cache is gone (`old-cache-readers.test.ts` guards it), `pocket.db` is removed at launch once the migration no longer needs it (`retireOldCache`), and only `keys/**` reads Phase 6 data, for the owner's migration. The controller runs `open`, `startWithKey` and `wipe` one at a time. `useBundle` rebuilds on the state counter (`getStateVersion()`), not on sync status. One `LocalData` builder (`ui/home/local-data`). Dev pages load through `src/dev/pages.ts` behind build-time guards; `scripts/verify.sh` fails if their markers reach the release bundle. Réglages has Synchronisation (_Appareils_, _Mots de récupération_; the switch row waits for local-only); Home shows the 12-words banner.
- **keys:** `keyRoute(me, hasEnvelope, legacyOwner)` on both platforms (an envelope, another live device or the legacy owner → pair; `local` with the home elsewhere → the data-home screen, which Android sends to `/pair` until LO1 builds it). The owner's Android migration registers the phone first; an empty legacy budget passes the check. `PUT keys/envelope` takes `replaces` (`envelopeTag(blob)`); a device may replace its own envelope, anyone else needs the tag, 409 `conflict` otherwise (migration `0009_key_envelope_writer.sql`). Words that don't open the current envelope are forgotten on re-pair and unlock (`forgetWordsThatDontOpen`). A rotation runs in one tab (Web Lock) and re-reads the epoch after the lock. The Android kit prints on A4 through `modules/pocket-print`.
- **E2E:** one fixture, `pocket: "test" | "world"` (one Pocket per test, or per spec file where tests chain), `unlockStore` (the app's own `rememberKeyIn`), `waitForPush` at teardown, `holdStoreWrites`; `@pocket/shared/views/testing` is a package export.
- **first envelope:** a new Pocket's device pulls but never pushes until its first envelope is accepted (phone: a per-Pocket first-envelope state in the store's prefs; web: `holdPush` on a localStorage marker); a 409 leaves it `refused`, the device goes to pairing and its records move under the key it gets. The phone has _Changer mes mots_ in Réglages › Synchronisation (`keys/words-change.ts`, the tag kept with the pending upload) and a first-sync progress on the pairing screen. The crypto self-test and vectors come through `@pocket/shared/crypto/selftest` and `@pocket/shared/crypto/vectors`, out of the release bundle (`scripts/verify.sh` checks).

**Decided at the merge:**

- Provisional, for the owner to confirm: a phone holding Phase 6 data whose account isn't the legacy owner (export 403) marks the migration done and goes to the first run; an owner's phone without Phase 6 data pairs (it could instead migrate from the server export: the owner's call).
- An id or month the Pocket doesn't hold renders the not-found page with HTTP 200 on the web (only the browser knows them); a month before the first is a real 404.
- A local native module (`modules/pocket-print`) for the kit's paper: Expo has no API that sets it.
- New copy, approved by the owner: the offline banner _Pas de connexion. Les modifications sont gardées dans ce navigateur et seront envoyées plus tard._; _Ce navigateur n'a pas pu l'enregistrer. Réessaie._; the quarantine lines _3 éléments ne peuvent pas être lus sur cet appareil. Ils sont gardés de côté._; _Tes mots de récupération viennent de changer sur un autre appareil._

**Follow-ups (owned):**

- **Deploy, must (gate):** migration 0009 ships with this branch; LB's list of env vars in `compose.prod.yml` still stands.
- **Gate, on the owner's phone and the emulator:** the owner's real migration, a QR scan, phone-to-phone pairing, and the cold start.
- **local-only (LO1, LO2):** the Synchronisation switch; `exportPlain` for the sign-out dialog's _Exporter mes données_ (web and Android).
- **Later design step:** the roster record and per-device wraps (design §6.6 step 4).
- **Gate:** the two-device first-envelope race (409) and its "nothing quarantined" check were unit-tested only; the gate runs them on two devices.
- Joining with _J'ai mes 12 mots_ on the phone goes straight to Home, without the first-sync progress; patterns.md's export paragraph ("export needs the server") waits for LO2; a device whose words were changed elsewhere shows its old words as _Vérifiés_ until it next gets a key (web and phone).
- Wave LB's nits stay with cleanup-docs and Phase 7.

### Outcome of wave LD (14 December)

Three lanes, one review and one fix round each (`wf_7a1f0501-e1d`): cleanup-docs and device-safety ready; local-only with two important findings left (turning sync off kept the home's possibly-missing changes by write time, not push time, so a change written offline and pushed late was lost; a stopped phone could be picked as the data home). Merged into `lf/wave-ld` from `49e24b0` in the order cleanup-docs, device-safety, local-only (`_layout` and `routes.ts`: both sides kept). At the merge the backup rows moved into local-only's _Synchronisation_ section (`BackupRows`; device-safety had shipped a section of its own, so sync off showed two). The contract the fixes coded against landed first: GET me's devices carry `stoppedAt` and `caughtUp`. Then, on the owner's word to fix everything found along the way, six helpers on their own branches: `lf/ld-fix-sync`, `lf/ld-fix-docs`, `lf/ld-fix-safety`, `lf/ld-fix-mobile`, then `lf/ld-last`, `lf/ld-emu` (the emulator run on the merged branch) and `lf/ld-final`. Cost: `wave-cost.py wf_7a1f0501-e1d`, weighted 24,63 M tokens (cache read 178,66 M, cache write 2,45 M, output 0,74 M), 10 agents, 116 minutes; the helpers about 1,6 M tokens more. Gate check: `pnpm verify --docker` at `0a4d2d07` passed every check (lint, typecheck, unit and integration tests, the Docker images and their smoke test, 159 E2E with 1 skipped, the Android bundle) in 146 s; an earlier run at `4dd03714` caught one race in the accessibility helper (an empty `<title>` under load after a client navigation), fixed in `04f910b2`. Lanes removed.

**What the gate and the ship rely on (as built):**

- **server:** migration `0010_device_pull_position` (`devices.pulled_seq`, `devices.stopped_at`) and `0011_revoked_sessions`. `GET sync/changes` records each device's pull position; `caughtUp` is `pulled_seq >=` the relay's newest seq. `POST pocket/sync-mode {local}` refuses a home that is behind (409 `home_not_caught_up`) or stopped (409 `home_stopped`), except a device choosing itself whose position is below the oldest relay seq (_Garder_); on success every other live device is stopped. A stopped device's pushes get `sync_off`; a pull from 0 or `POST pocket/home` clears the stop. Revoking a device keeps its sessions' hashes until they would have expired: their requests answer 401 `device_revoked` (web: `/unlock?etat=retire`; Android: `/revoked`). The key epoch is not bumped when the budget is replaced: both clients would lose or mix data on it; `stoppedAt` covers the device that missed the `local` window.
- **store:** `acknowledge(slots, superseded, seq)` records each push's seq (`StoreMeta.pushed`, pruned after 30 days); `keepOwnUnsent({ pulledSeq })` puts back in the outbox this device's records pushed after the home's position; `unsentRecords()` feeds _Exporter ces modifications_ (only those changes, both apps); `quarantined()` lets the backup carry the quarantine.
- **stopped copies:** Android keeps a `syncStopped` mark per store (cleared when a new store opens), never shows it to the home, and once sync is back on offers _Ajouter cet appareil_ (delete, then pair). A stopped copy is never moved under a new key: the phone sets it aside (reason `stopped`, never restored, still counted at sign-out), the web shows the stopped screen (_Ajouter ce navigateur_).
- **device safety:** the backup file (`.pocket`) with the quarantine, restore with old words (rows sealed again under the phone's key), a restore with sync off makes the phone the home; the app lock in a window of its own above sheets, its prompt opening by itself on return and at a cold start; FLAG_SECURE.
- **web:** sign-out sends first, then counts; the Add button works offline; the sidebar and rail show sending and failed; Mes données says the export is readable by anyone.
- **Android:** a phone without a Google account says so; the session's and every API client's calls fail as a network error after 30 s (the APK download excepted); debug builds on Android 17 need `ACCESS_LOCAL_NETWORK` granted on the emulator (`apps/mobile/AGENTS.md`).
- **docs (CD1 step 1):** 03-features, 04-v1-scope, 02-concepts, patterns.md, 11-platforms, 07-iconography, 09-content, the screens, the privacy page, the roadmap's Phase 7 card (_Left by local-first_) and the backlog. CD1 step 2 (dropping the 14 legacy tables, `sync_ops` and the legacy routes) waits for the owner's word after the migration window.

**Emulator (emulator-5554, Android 17), on the merged branch:** sign-in; sync off with this phone as the home, then back on (upload of 72 records); stopped by another device, then sync back on, _Ajouter cet appareil_, pairing; step 1 with a phone behind; revoked from another device; Réglages with sync off. A full backup, `pm clear` and restore. Not run: the app lock over an open sheet and its prompt on return (the emulator has no screen lock): owed on the owner's phone.

**Decisions:** the epoch stays on a replaced budget (above). A text button may take the `error` tone on the data home's deletes (pocket-controls.md). New copy is marked _proposed, wave LD fixes_ in 09-content until the owner approves it.

**Follow-ups (Phase 7 card):** export of a stopped aside's changes on Android (only counted today); the web's compact range line shows only _hors ligne_; the Expo UI field and buttons in the Android sign-out dialog.

## Shipped

Shipped on 14 December, on the owner's word ("I approve, deploy"), which also approved the wave LD copy (`0da9b433` marks it in 09-content, sync.md and devices.md).

**Merged:** `local-first` pushed to origin; `main` fast-forwarded from `adf2f9f0` to `0da9b433` and pushed.

**Deployed** (14 December, 21:54 Paris):

- **Before:** production ran `bbed03e` (audit round), 8 migrations. A standalone backup first (`pocket-20261214-205328.sql.gz`). `.env.production` gained the sign-in variables on 14 December (Google client ids, `AUTH_COOKIE_SECRET`, `IP_HASH_SALT`, the allowlist, legacy owner and contact, `POCKET_LEGACY_READ_ONLY=1`; the old file kept as `.env.production.bak-20261214`); the site's origin added to the _Pocket web_ client's JavaScript origins in Google Cloud.
- **Deploy of `0da9b433`:** `deploy/deploy.sh` (its own backup `pocket-20261214-205451.sql.gz`); migrations 0008 to 0011 applied (12 in all); web container healthy; `/api/health` reports `0da9b433`. The legacy rows are untouched (16 transactions, 24 `sync_ops`); `users` and `devices` are empty until the owner signs in.
- **Checked:** `/connexion` serves the web client id; `/confidentialite` and `/compte/supprimer` carry the approved lines; `/api/app/release` answers.
- **APK:** `deploy/publish-apk.sh` from `0da9b433`: `versionCode` 1461 (was 1119), signed with Pocket's release key, sha256 `40ecbe01…a8fa16`; the release record reports it.

**Left for the owner:** the phone takes the update from inside the app, then the migration of design § 11 (figures equal to the cent on the phone and the web, the web paired, the recovery rehearsal on a wiped emulator); the app lock over an open sheet on the owner's phone. CD1 step 2 waits for the owner's word after that.
