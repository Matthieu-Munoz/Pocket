# Local-first, end-to-end encrypted, optional Cloud Sync: Implementation Plan

> **DRAFT (11 December 2026), written in a side worktree while Phase 6 runs.** The owner approved the mockups, the copy, the spike decisions and the four open questions' recommendations on 11 December; the plan as a whole gets its review at kick-off. Its Decisions take in Phase 6's and the audit round's outcomes at kick-off ([To check at kick-off](#to-check-at-kick-off)); until then, file names in lanes that the audit round may rename are marked _(check)_. The two spikes and the design pass of wave K are done and recorded below.

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify), and put that rule in every subagent prompt that explores code.

**Goal:** each device holds the whole budget, encrypted at rest, and works offline for every write; the server only relays ciphertext between the owner's devices (Cloud Sync, on by default) or knows nothing but the account (Cloud Sync off, the phone is the data home). Google sign-in, a 12-word recovery phrase, QR pairing, device revocation with key rotation, an encrypted backup file and an optional app lock come with it. Production's real data moves over by a checked migration, with a rollback until the first real close on the new store.

**Architecture:** the write rules leave `apps/web/src/server/services/*` for pure commands in `packages/shared/src/commands/` that both apps run against a local record store (`packages/shared/src/local/`): domain rows wrapped as records with a hybrid logical clock, merged last-write-wins per record, deterministic ids for natural keys. Records are sealed with AES-256-GCM under a random data key (`packages/shared/src/crypto/`) and stored encrypted (expo-sqlite on Android, IndexedDB on the web). The server becomes auth, devices, key envelopes, pairing and a dumb relay (`sync_records`: slot, epoch, clock, blob). The engine is untouched; the screens keep their layouts and read local bundles (`packages/shared/src/views/`).

**Tech stack:** as Phase 6, plus (Task K3, orchestrator only) on Android `react-native-quick-crypto` 1.1 with `react-native-nitro-modules` and `react-native-quick-base64` (spike 1: builds on SDK 58, vectors pass), `expo-secure-store`, `expo-camera`, `expo-local-authentication`, `expo-document-picker` (`npx expo install`), a local Credential Manager module (`apps/mobile/modules/google-sign-in`, from the accounts plan); in `packages/shared` `@scure/bip39` (French word list) and `uqr` (QR matrix), `fast-check` (dev); on the web `fake-indexeddb` (dev). A native change: a new dev build and a new APK, signed with Phase 6's release key.

**Spec:** [local-first design](../specs/2026-12-11-local-first-e2ee-design.md) (the "design" below; § numbers are its sections), its [audit](../../audits/2026-12-11-local-first-e2ee.md), the [Google accounts design](../specs/2026-12-08-google-accounts-design.md) and [plan](2026-12-08-google-accounts.md) (absorbed: tenancy dropped, wipe replaced by the migration), [docs/spec/](../../spec/README.md), [docs/design/](../../design/README.md), and this phase's design pass: [screens/local-first/](../../design/screens/local-first/README.md) with its [copy deck](../../design/screens/local-first/copy.md).

---

## What this phase takes from earlier ones

- **Order** (design §16.3): Phase 6 ships, then the audit's second half (its own round), then this phase, then Phase 7. This plan, the spikes and the design pass were done early in a side worktree (`local-first-prep`, from `main` at `dcc810c`); nothing else starts before kick-off.
- **Phases 0–5:** every figure comes from the pure engine (`packages/shared/src/engine`), the golden test is 785,65 € on the example world, and the phone already computes offline from `monthInputFor` over its cache. The services' integration tests (`apps/web/src/server/services/*.test.ts`, 40 files) are the spec of the write rules: each becomes a command's test. The phone's queue rules carry over as the outbox's: never wiped, `ops_unreadable` → quarantine, backoff 5 s / 30 s / 2 min, `SYNC_BATCH_MAX` 100 (the relay's push limit is 500 records / 1 MB), new fields `.nullable().default(null)` so an old cache parses (Phase 4's lesson), timings from release builds only.
- **Phase 5:** close and reopen are online-only on the phone today; `carryLateChanges` stores late changes, which this phase replaces by derived late changes (design §5.3) and a frozen `lateChangesIn` in each close. The carried item "an operation moved out of a closed month stays in _Ajoutée après clôture_" is fixed for good by the closed-month log as records.
- **Phase 6** (read on `phase-6` at `c7db190`, not yet in `main`; to confirm at kick-off): the export's builders are pure in `packages/shared/src/export` (`exportJsonText(data: ExportJson)`, `exportZip(data): Uint8Array`, `csvFiles(data)`, commit `8ca4eb0`); the closed-month log's rule is `closedMonthEditsFor(before, after, closedMonths, rules)` in `packages/shared/src/engine/closed-month-edits.ts` (`18541ae`); `weekReview`, `checkInWeek` and `checkInBanner` are in shared (`cb6e7ad`); the web keeps thin services `checkin.ts`, `closed-month-edits.ts`, `export.ts`, `release.ts` around them; the update dialog's _Tes données sont conservées._, `app.config.ts` with `plugins/release-signing.js` and the release key `~/.config/pocket/pocket-release.jks`, `versionCode` from `POCKET_VERSION_CODE`. The Phase 6 APK is the last one installed by hand: this phase's APK installs **over** it with the same key, so the phone keeps its queue for the migration.
- **The audit round** (to confirm at kick-off): rebuilt Plan, Comptes, the close, Reports and Home's banner area. The rewire lanes (LC) own those screens' data paths, not their layouts.
- **Google accounts plan:** Task O4 is done (project `pocket-mnz`, OAuth publishing status _Testing_ with the owner as only test user; web client `320705654181-dfvu4v7t5t5hr2rkr2picutq3glvep6b.apps.googleusercontent.com`, Android release and debug clients recorded in that plan). Its O1 (tables), O2 (contracts), O3 (sessions, viewer), auth-server, web-auth and mobile-auth lanes are reused here; its tenancy lane, the wipe and G3's wipe deploy are dropped.
- **Known bug carried:** `apps/web/src/app/(app)/plan/load-plan.ts` passes no `carried` (found by this session's code reading). The rewire replaces that loader with a shared view, which must pass it; Review Focus 3's figures catch it.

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
5. **Late changes and the close across devices.** Phone and web both write into a closed novembre offline; then décembre closes on the phone. Expected: both devices show the same _Modifié après clôture_ net, carried once into the first open month; décembre's close freezes it in `lateChangesIn` and a later edit to novembre carries only the difference; closing with sync on while not caught up shows _Disponible en ligne_. Tests: Task L3, Task P2, Task RM1.

## Waves

| Wave | Lanes (parallel)                                                                                                           | Starts after                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| K    | orchestrator: K0 (spikes and design pass, **done**), K1 (contracts), K2 (copy and docs), K3 (dependencies, stubs, tooling) | kick-off: `local-first` cut from `main`, Decisions updated, the owner's review of this plan and the mockups |
| LA   | crypto, store-core, commands-ledger, commands-plan, relay-server, auth-server                                              | K1–K3 committed on `local-first`                                                                            |
| LB   | mobile-store, web-store, mobile-auth, web-auth, legacy-bridge                                                              | LA merged and the between-waves step                                                                        |
| LC   | web-rewire-today, web-rewire-plan, web-rewire-months, mobile-rewire, keys-ux                                               | LB merged and the between-waves step                                                                        |
| LD   | local-only, device-safety, cleanup-docs                                                                                    | LC merged; local-only and device-safety are the cut line (below)                                            |

Lane branches `lf/<lane>` from `local-first` (`scripts/swarm/lane.sh new lf <lane>`; Task K3 teaches `lane.sh` the `lf` phase), run with the `pocket-wave` workflow (`phase: lf`), merged into `local-first` by the orchestrator after review. Emulator lanes take the lock in turn: in LB mobile-store then mobile-auth; in LC mobile-rewire then keys-ux.

**Between waves** (orchestrator): merge, `pnpm verify` in a clean worktree, regenerate the graph, update this plan's Outcome, and check the cut line against the calendar (below).

**The cut line.** If LC ends late, the owner can ship LA–LC with Cloud Sync always on and move local-only and device-safety after v1; nothing is reworked. cleanup-docs always runs. Without local-only, the first-run choice shows only _Sur tes appareils, synchronisé_ and _Synchronisation_ has no off switch; without device-safety, no backup file and no app lock (`allowBackup: false` and "store present, key missing" stay, in mobile-store).

**Gate:** `pnpm verify --docker` green in a clean worktree. Web E2E with axe on the local store: every existing spec, plus pairing (two contexts, dev link), the popup in `local`, offline writes on the web, a conflict note, two tabs. Emulator scenarios of design §12 with the release build. Screenshots shown to the owner. Then, **on the owner's word**, the production migration of design §11, step by step, with a backup first and the figures checked to the cent on the phone and the web. Then a recovery rehearsal on a wiped emulator with a phrase written on paper (a test Pocket, not production). The legacy tables and routes go only on the owner's later word (design §11 step 6), after the first real close on the new store and at least 14 days.

**Seed figures the lanes check against** (example world, today dimanche 2026-12-13 unless said): the golden figure _Reste à dépenser en décembre_ **78565** (785,65 €) from a store built by commands; Phase 6's check-in week (spent **18900**, Compte courant **139516**); a synthetic year = the example world plus 2 000 transactions spread over juillet 2026 → juin 2027 with closes through novembre (fixture `syntheticYear(seed)`, Task K1).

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

- **Nineteen lanes in four waves**, as the card, with one change: the card's single "commands" lane was already two (ledger, plan); views go to commands-plan. No lane is split further: each LC lane already owns one area of screens, and Phase 3's lesson (screens coded against stubs cost a rerun) is why LC waits for LB's real stores.
- **The crypto provider is narrow** (Task K1): `CryptoProvider` exposes the six operations the design needs (`aesGcmSeal`, `aesGcmOpen`, `hmacSha256`, `hkdfSha256`, `x25519`, `randomBytes`) over opaque key handles, with one implementation, `webCryptoProvider(crypto)`, used in browsers, Node and Android (over QuickCrypto's global `crypto`, spike 1). Every function in `crypto/` takes the provider as its first argument; nothing imports `crypto.subtle` directly.
- **One store, two adapters:** `LocalStore` (shared) owns merge, outbox, quarantine, cursor and the serial command queue; `PersistenceAdapter` (per platform) only loads and writes encrypted rows in one transaction. The store keeps decrypted records in memory after open and loads them from a sealed snapshot plus the journal rows written since (spike 2); the adapters never see plaintext.
- **Views replace loaders:** each web `load-*.ts` and the phone's `data/*` readers become one shared view (`views/<screen>.ts`) over `LocalState`; the web's server components that read services become client components reading the store (a server component can't see browser storage). `router.refresh()` calls (15 files at the last count) become store subscriptions.
- **The web goes client-side for data:** the app shell and the routes stay server-rendered; every data read and write happens in the browser after unlock. Pages show the existing skeletons until the store is open.
- **Auth reuses the accounts plan** (O1–O3, its auth-server, web-auth, mobile-auth lanes) minus tenancy. `Viewer` becomes `{ userId, pocketId, deviceId }`: every relay, key and pairing route needs a device, registered at first sign-in on that device (`POST devices`, public key and label). `POCKET_SIGNUP_ALLOWLIST` gates user creation (design §16.18).
- **The legacy routes stay read-only** from the deploy that ships this phase until cleanup-docs removes them on the owner's word: writes answer 410 `migrated`, except `POST sync` for the owner's old queue, accepted once per device (design §11.3).
- **Late changes derived** (design §5.3): `monthCloseSchema` gains `lateChangesIn: Record<MonthKey, Cents>` with `.default({})`; `carried_entries` of kind `lateChange` are no longer written; the import computes `lateChangesIn` for imported closes from the legacy rows so the figures don't move (Task P4).

### To check at kick-off

The orchestrator reads these before K1 and rewrites this section as Decisions:

1. **Phase 6's Outcome and Gate** in its plan: the pure export builders' names and module (the import and the `legacy:import` bridge build on them); the closed-month rule's function; `check_ins`, `closed_month_edits`, `checkIn.done`, `settings.reminders` as built (each becomes a record kind or a command); `app.config.ts`, `release-signing.js` and how `publish-apk.sh` signs; the update dialog's wording; whether the owner's phone runs the release-key APK yet (if not, the migration can't install over it: the uninstall must happen first, with the queue empty, while the server still holds everything).
2. **The audit round's Outcome:** which screens were rebuilt, their new files (the LC lanes' Owns lists marked _(check)_), any new route or service (each needs a command and a view), any new string, the money-formatting helpers.
3. **The record kinds** against the final schema (`packages/db/src/schema.ts` after both rounds): every domain table has a kind, every unique key a deterministic id rule.
4. **The service tests to port:** the list of `apps/web/src/server/services/*.test.ts` at kick-off, split between commands-ledger and commands-plan (Tasks L1–L4, P1–P5 name today's 40 files).
5. **Dependencies:** Expo SDK patch level (re-run spike 1's vectors if `react-native-quick-crypto` or Nitro moved), Dependabot alerts, `pnpm audit --prod`.
6. **Owner gates:** the mockups approved (or changed: K2 follows them); ANSSI unanswered → the allowlist stays the owner's address; a test Google account for the emulator (mobile-auth); the OAuth consent screen still _Testing_; production row counts at the migration (by SSH, on the owner's word).
7. **`load-plan.ts`'s missing `carried`:** fixed by the audit round or not (web-rewire-plan's view must pass it either way).

### Open questions for the owner

**Settled (11 December):** the owner answered "Approve all": the mockups and the copy deck as drawn (the boards' design calls and the copy deck's _Still open_ proposals included), both spike decisions, the emulator check with a 2× margin plus one measurement on the owner's phone at the gate, and the cut line as the card has it. Task K2 moves the copy into 09-content at kick-off. The plan itself is still the owner's to review at kick-off, once its Decisions take in Phase 6 and the audit round.

1. **The mockups and the copy** ([canvas](#the-design-pass), [copy deck](../../design/screens/local-first/copy.md)): approve, or say what to change. K2 moves the copy into 09-content after approval.
2. **The spikes' choices** (above): accept.
3. **Measuring "mid-range":** the shared emulator runs on an Apple M2 Max with one vCPU, faster per core than a mid-range phone, and slowing it would affect every session sharing it. Recommended: the lanes check cold start ≤ 150 ms on the emulator (the snapshot does 74–78 ms), and the gate measures once on the owner's phone with the release APK.
4. **The cut line** stays where the card puts it (local-only and device-safety)?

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

- [ ] **Step 1:** schema: the accounts plan's `users`, `identities`, `sessions` (`user_id`, `device_id` nullable), `auth_attempts`, `pocket_members`; `pockets` (`sync_mode` enum `cloud` | `local` default `cloud`, `home_device_id`, `key_epoch` default 1, `last_seq` bigint default 0); `devices`, `sync_records` (primary key `pocket_id`, `slot`; index (`pocket_id`, `seq`)), `key_envelopes` (primary key `pocket_id`, `kind`, `epoch`), `pairings`, `deletion_journal` (`user_id`, `purged_at`). The domain tables untouched (read-only by routes, dropped by cleanup-docs). `pnpm db:generate`, review the SQL. Tests in `schema.test.ts`: the new tables' keys and FKs; no domain table gains `pocket_id`.
- [ ] **Step 2:** shared contracts above, each schema with valid and invalid examples; `lateChangesIn` defaulted (an old cached close and an old export still parse); `recordSchemas` built from the domain schemas (`transaction` gains `tags: Id[]` with `.default([])`; `transaction_tags` and `sync_ops` have no kind); `syntheticYear(seed)` fixture with a test that its row counts are stable.
- [ ] **Step 3:** `crypto/vectors.ts`: the spike's generator (`apps/mobile/src/spike/gen-vectors.mjs` on branch `local-first-spikes`, commit `f7abb84`) moved to `packages/shared/scripts/gen-crypto-vectors.ts`, outputs checked in; stubs that throw `not implemented` for every crypto, local, commands and views export, with `it.todo`s naming Tasks C1–C3, S1–S3, L1–L4, P1–P5.
- [ ] **Step 4:** sessions, `withViewer` (O3 of the accounts plan) with `Viewer = { userId, pocketId, deviceId | null }`; `env.ts` adds `GOOGLE_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_IDS`, `AUTH_COOKIE_SECRET`, `IP_HASH_SALT`, `POCKET_SIGNUP_ALLOWLIST`, `POCKET_DEV_SIGN_IN`, `POCKET_DEV_KEY`; `assertSafeEnv` throws on either dev flag in production. `.env.example` updated (no secret values).
- [ ] **Step 5:** roadmap §2.2 and §2.4 notes updated to name the new tables and routes. `pnpm typecheck`, `@pocket/shared`, `@pocket/db`, `@pocket/web` tests. Commit `feat(contracts): local-first records, relay, keys, pairing, accounts`.

### Task K2: copy and docs

- [ ] **Step 1:** 09-content gains the copy deck's strings as approved (glossary first), and every string the boards show; the copy deck then points to 09-content.
- [ ] **Step 2:** screen docs from the design pass's README, one per new screen family, in the house format (purpose, layout, states, routes, accessibility): `screens/sign-in.md` (replaces `login.md`), `screens/recovery-phrase.md`, `screens/pairing.md`, `screens/devices.md`, `screens/sync.md` (section and flows, data home), `screens/app-lock.md`, `screens/backup.md`; settings.md gains _Compte_, _Appareils_, _Synchronisation_, _Sécurité_; home.md's banner order gains the phrase banner first; patterns.md § Offline and sync: both apps offline, the outbox, the conflict note, _Disponible en ligne_ only for the close with sync on.
- [ ] **Step 3:** commit `docs(content): local-first strings` and `docs(design): local-first screens`.

### Task K3: dependencies, stubs, tooling

- [ ] **Step 1 (on the owner's word):** from `apps/mobile`, `npx expo install expo-secure-store expo-camera expo-local-authentication expo-document-picker` and the spike 1 packages; `app.config.ts`: `android.allowBackup: false`, `CAMERA` permission with its rationale string, the camera and local-authentication plugins, `USE_BIOMETRIC`. `pnpm --filter @pocket/shared add @scure/bip39 uqr`, `-D fast-check`; `pnpm --filter @pocket/web add -D fake-indexeddb`. Recheck Dependabot and `pnpm audit --prod`.
- [ ] **Step 2:** stubs other lanes render: `apps/mobile/src/keys/index.ts` (`PhraseBanner`, `PairingScanner`, `DevicesSection`, `SyncSection` render nothing), `apps/web/src/keys/index.ts` (the same names), `apps/mobile/src/safety/index.ts` (`LockGate` renders children, `BackupRow` nothing), `apps/web/src/local/index.ts` (`useStore` throwing until web-store).
- [ ] **Step 3:** `scripts/swarm/lane.sh` accepts `lf` as a phase (branch `lf/<lane>`, its own database and port); `pocket-wave` accepts `phase: lf`; tests of `lane.sh` updated.
- [ ] **Step 4:** a new dev build on `emulator-5554` (lock); the release build signed with Phase 6's key installs over the Phase 6 APK with data kept (checked on the emulator with a seeded queue). Commit `chore(deps): local-first native modules and tooling`.

---

## Lane crypto (wave LA)

**Owns:** `packages/shared/src/crypto/**` except `types.ts` and `vectors.ts`; `apps/mobile/src/crypto/provider.ts` (QuickCrypto's `install()` and `webCryptoProvider` over it) and its self-test screen `apps/mobile/src/app/dev/crypto-selftest.tsx` (dev builds only).

**Reads:** design §6, §10; Global Constraints' crypto values; spike 1's decision.

**Interfaces:** produces `webCryptoProvider(crypto: Crypto): CryptoProvider`; `deriveKeys(p, dataKey: Uint8Array, epoch: number): Promise<PocketKeys>` (`{ epoch, record: KeyHandle, slot: KeyHandle }`); `slotOf(p, keys, kind, id): Promise<Uint8Array>`; `sealRecord(p, keys, ctx: { pocketId; slot; hlc }, record: LocalRecord): Promise<Uint8Array>`; `openRecord(p, keys, ctx, blob): Promise<LocalRecord>` (throws `CryptoError` with `reason: "tampered" | "format"`); `newPhrase(p): string[]` (12 words); `phraseEntropy(words: string[]): Uint8Array` (throws `PhraseError` with the bad word's index); `matchWord(input: string): string[]` (accent- and case-insensitive, completes from four letters); `wrapDataKey`/`unwrapDataKey(p, recoveryKey, dataKey, epoch)`; `startPairing(p): Promise<{ qr: string; secret: Uint8Array; privateKey: KeyHandle; publicKey: Uint8Array }>`; `approvePairing(p, qr: string, handover: Handover): Promise<{ ephemeralPublicKey: Uint8Array; sealed: Uint8Array }>`; `finishPairing(p, started, answer): Promise<Handover>` (`Handover = { dataKey; epoch; roster: RosterEntry[] }`); `sealFile`/`openFile` for the `.pocket` backup.

### Task C1: envelope, keys, slots

- [ ] **Step 1:** tests on `vectors.ts`: `deriveKeys` gives the vectors' record and slot keys; `slotOf("transaction", vectorId)` = `5ee2157798927bb43923179a31ce241b`; `sealRecord` with the vector nonce = the vector blob; `openRecord` round trip; a changed byte in the ciphertext, the tag, the nonce, or any AAD part (pocketId, slot, epoch, hlc) throws `tampered`; padding: plaintexts of 0, 1, 63, 64, 65 bytes give 64, 64, 64, 128, 128 (length prefix included: 4-byte big-endian length before the JSON), a pad byte changed throws `format`.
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

- [ ] **Step 1:** tests: `hlcNow` never goes backwards when the wall clock does; counter overflow rolls the millis; `hlcReceive` absorbs a later remote; `hlcZero` sorts below every real clock; ties go to the higher device id; `idFor("lineOverride", [lineId, "2027-01"])` is stable across calls and platforms (vector in `vectors.ts`); `idFor("tag", ["Courses"])` = `idFor("tag", ["courses"])`, ≠ `idFor("tag", ["Côurses"])`; a tombstone beats a zero-clock materialization; a newer edit beats an older tombstone (undelete).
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

**Interfaces:** consumes `LocalState`, `Command`, `idFor`, Phase 6's `closedMonthEditsFor(before, after, closedMonths, rules)` (unchanged; the command turns its answer into `closedMonthEdit` records with `idFor("closedMonthEdit", [month, transactionId])`). Produces each command's `run` for `transaction.*`, `due.*`, `transfer.*`, `account.correct`, `beforePocket.*`; `materializeAutomatic(state, today): RecordWrite[]` (zero clock); `lateChangeCarries(state, firstOpenMonth): CarriedEntry[]` (derived).

### Task L1: transactions and due

- [ ] **Step 1:** port `transactions.test.ts`, `transactions-list.test.ts`, `due.test.ts`, `tags.test.ts`, `create-once.test.ts`, `pot-payments.test.ts` to an in-memory state built from the example world (a `stateFromWorld(world)` helper in test fixtures): same cases, same expected figures and French errors. Tags fold into `transaction.tags`. `lineGone` becomes a note when a merge brings a line's tombstone under a live transaction.
- [ ] **Step 2:** implement. Commit `feat(shared): transaction and due commands`.

### Task L2: automatic, transfers, corrections, before Pocket

- [ ] **Step 1:** port `automatic.test.ts`, `transfers.test.ts`, `correct.test.ts`, `before-pocket.test.ts`, `balances.test.ts`; add: two devices' materializations of Netflix for décembre have the same id and merge; a deleted automatic entry stays deleted after another materialization pass.
- [ ] **Step 2:** implement. Commit `feat(shared): automatic entries, transfers and corrections as commands`.

### Task L3: closed-month edits and derived late changes

- [ ] **Step 1:** port `late-changes.test.ts` with expectations moved from stored carries to `lateChangeCarries`; add Review Focus 5: two devices' offline writes into novembre merged → one net, carried into the first open month; after décembre's close freezes `lateChangesIn.novembre`, a further edit carries only the difference; reopen of décembre releases it.
- [ ] **Step 2:** implement. Commit `feat(shared): late changes derived from closes`.

## Lane commands-plan (wave LA)

**Owns:** `packages/shared/src/commands/{settings,setup,start-day,accounts,pots,groups,lines,overrides,instalment,set-aside,move,close,checkin,subscriptions,export,import}.ts`, `packages/shared/src/views/**`.

**Reads:** the matching services and tests; Phase 6's export builders; design §5.3, §7.5.

**Interfaces:** produces the remaining commands; `close.run` and `reopen.run` (one write set each, `lateChangesIn` frozen); `exportDataFrom(state): ExportJson` (the loader; Phase 6's `exportJsonText`, `exportZip` and `csvFiles` are reused as they are); `importLegacy(json: ExportJson, ctx): RecordWrite[]` (ids kept, `lateChangesIn` reconstructed); views `monthInputFor(state, month)`, `searchTransactions(state, query)` (the server's accent folding), and one bundle per screen (`homeView`, `planView`, `activityView`, `accountsView`, `closeView`, `aheadView`, `reportsView`, `checkInView`, `settingsView`) with the shapes today's `load-*.ts` return.

### Task P1: plan, accounts, pots, groups, setup, settings

- [ ] **Step 1:** port `lines.test.ts`, `groups.test.ts`, `pots.test.ts`, `pots-and-accounts.test.ts`, `accounts.test.ts`, `instalments-set-asides.test.ts`, `move.test.ts`, `setup.test.ts`, `settings.test.ts`, `subscriptions.test.ts`; FK RESTRICT cases refuse with the same message; SET NULL and CASCADE cases read tolerantly (design §7.3).
- [ ] **Step 2:** implement. Commit `feat(shared): plan, accounts and setup commands`.

### Task P2: close and reopen

- [ ] **Step 1:** port `close.test.ts` (with `close.fixture.ts`); add: the close writes every record at once with deterministic ids (`idFor("carriedEntry", [month, lineId | "leftover"])`); `lateChangesIn` equals the late changes absorbed; two devices' identical closes merge to one.
- [ ] **Step 2:** implement. Commit `feat(shared): close and reopen as one command`.

### Task P3: views

- [ ] **Step 1:** tests: each view on `stateFromWorld(exampleWorld)` equals today's loader output on the seeded database for the same `today` (snapshot of the server's JSON taken in the test from the existing services, run once by the lane and committed as fixtures); the golden 78565; `planView` passes `carried` (the known `load-plan.ts` bug); search folds accents as `searchTransactions` on the server does (port the server's cases).
- [ ] **Step 2:** implement. Commit `feat(shared): screen views over the local state`.

### Task P4: export and import

- [ ] **Step 1:** tests: `exportDataFrom(importLegacy(x))` = `x` for the seed and for `syntheticYear` (ids, cents, soft-deleted rows, closes with effects); the engine's figures for every month of the synthetic year from the imported state equal the legacy services' (Review Focus 3); a legacy close's stored `lateChange` carries become `lateChangesIn` with no figure moving.
- [ ] **Step 2:** implement. Commit `feat(shared): export from and import into the local store`.

### Task P5: check-in, reports, ahead, months

- [ ] **Step 1:** port `months.test.ts`, `reports.test.ts`, `checkin.test.ts` and `closed-month-edits.test.ts` (Phase 6's services); `checkIn.done` writes the deterministic check-in record.
- [ ] **Step 2:** implement. Commit `feat(shared): the remaining reads and writes`.

## Lane relay-server (wave LA)

**Owns:** `apps/web/src/server/{relay,devices,keys,pairing,pocket}/**`, `apps/web/src/app/api/{sync/changes,devices,keys,pairings,pocket,me}/**` (except what auth-server owns), `apps/web/src/app/api/isolation.test.ts`.

**Reads:** design §5.4, §6.4, §6.6, §8, §9; K1's contracts.

### Task R1: devices, me, data home

- [ ] **Step 1:** integration tests (`createTestDb()`): `POST devices` registers with label and public key; `GET me` lists devices, `syncMode`, home device (platform, label, last seen); `PATCH devices/[id]` label; `DELETE devices/[id]` revokes and deletes its sessions at once; `POST pocket/sync-mode {local}` sets the home device, deletes `sync_records` and `key_envelopes`; `{cloud}` from the home device only; `POST pocket/home` makes this device home.
- [ ] **Step 2:** implement. Commit `feat(api): devices and the data home`.

### Task R2: the relay

- [ ] **Step 1:** tests: push keeps a record only if its HLC beats the stored one, bumps `seq`, answers `superseded`; pull pages by `seq` with `more`; a blob over 64 KB, a push over 500 records or 1 MB → `too_large`; an HLC more than 5 minutes ahead → `clock_skew` with the server's time; a stale epoch → `epoch_stale`; any push in `local` → `sync_off`; a log line never holds a blob (spy on the logger); `auth_attempts`-style rate limit per device.
- [ ] **Step 2:** implement. Commit `feat(api): the encrypted relay`.

### Task R3: keys, pairing, isolation

- [ ] **Step 1:** tests: envelope get and put (recovery, per epoch); rotate begin keeps both epochs, commit deletes the old; pairing created, approved once, read once then deleted, expired after 5 minutes (clock injected); isolation suite: two Pockets, every route of this lane and auth-server's refuses the other's slots, devices, envelopes and pairings.
- [ ] **Step 2:** implement. Commit `feat(api): key envelopes, rotation and pairing`.

## Lane auth-server (wave LA)

**Owns:** as the accounts plan's lane (`apps/web/src/server/auth/**` except K1's files, `apps/web/src/app/api/auth/**`, `apps/web/src/app/api/me/delete/**`, `apps/web/src/server/services/purge-users.ts`, `apps/web/scripts/purge-accounts.ts`, `apps/web/src/server/rate/**`).

### Task A1: as the accounts plan's Tasks A1–A4, minus tenancy

- [ ] **Step 1:** its tests, plus: a first sign-in creates a user only if the email is in `POCKET_SIGNUP_ALLOWLIST` (else `not_allowed`, nothing stored but the attempt); the purge writes `deletion_journal`, and re-applying the journal after a restore deletes the user again; the Android ID token is accepted from the release and debug client ids only.
- [ ] **Step 2:** implement. Commit `feat(api): Google sign-in, sessions and deletion`.

## Lane mobile-store (wave LB)

**Owns:** `apps/mobile/src/data/**` (the store adapter, key storage, sync runner, first-run migration from the old cache), `apps/mobile/src/data/legacy/**` (the old cache readers, kept for the migration).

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
- [ ] **Step 2:** `useStore()` and `useView(viewFn)` hooks; a `seedEncrypted(pocket, key)` E2E helper in `apps/web/e2e/world.ts`. Commit `feat(web): the browser's local store`.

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

- [ ] **Step 1:** tests: `GET legacy/export.json` owner only (others 403), equals Phase 6's export; every domain write route answers 410 `migrated`; `POST sync` accepted once per device, then 410; `legacy:import` loads an export into empty legacy tables, and export → import → export is identity.
- [ ] **Step 2:** implement. Commit `feat(api): the legacy bridge`.

### Task B2: the first-run migration

- [ ] **Step 1:** `migrateFromLegacy(deps)` as a state machine (`flushQueue → fetchExport → import → check → makeKey → upload`), each step resumable after a kill; the check compares every month's figures and every balance to the legacy `summary` and balances to the cent and stops on the first difference (_check failed_ board); rehearsal on the seed plus `syntheticYear` in a scratch database.
- [ ] **Step 2:** commit `feat(shared): the checked first-run migration`.

## Lane web-rewire-today (wave LC)

**Owns:** `apps/web/src/app/(app)/page.tsx`, `activity/**`, `add/**`, `subscriptions/**`, `@modal/**`, their `load-*` (deleted) _(check)_.

### Task WT1

- [ ] Home, Activity (search included), Add, transaction detail and subscriptions read `useView(homeView)` etc. and write through `store.run`; every `router.refresh()` in these files goes; skeletons until the store opens. Existing specs (`home`, `activity`, `activity-pages`, `add`, `subscriptions`, `press`, `bars`, `open`) green on `seedEncrypted`; a new offline save on the web (context offline, save, back online, synced). Commit `feat(web): today's screens on the local store`.

## Lane web-rewire-plan (wave LC)

**Owns:** `apps/web/src/app/(app)/plan/**`, `apps/web/src/app/setup/**`, `accounts/**` _(check)_.

### Task WP1

- [ ] Plan, setup, Comptes and pending transfers on the store; `plan`, `plan-rollover`, `plan-instalments`, `accounts`, `pot-flows`, `compact-width` specs green; the plan's carried figures right (the `load-plan.ts` bug). Commit `feat(web): plan and accounts on the local store`.

## Lane web-rewire-months (wave LC)

**Owns:** `apps/web/src/app/(app)/{close,ahead,reports,check-in,settings}/**` except the sections keys-ux and local-only own _(check)_.

### Task WM1

- [ ] Close (refused when not caught up with sync on: _Disponible en ligne_), Ahead, year grid, Reports, check-in, _Réglages_ and export from the store; `close`, `ahead`, `reports`, `gate`, `shots` specs green; a close spec with the page offline. Commit `feat(web): months, reports and settings on the local store`.

## Lane mobile-rewire (wave LC)

**Owns:** `apps/mobile/src/ui/**` write paths, `apps/mobile/src/app/(tabs)/**`, `apps/mobile/src/app/{plan,setup,accounts,pots,close,line,loans,transaction}/**` data hooks _(check)_.

### Task RM1

- [ ] Every online-only write becomes a command; _Disponible en ligne_ stays only on close and reopen with sync on and not caught up; older months and search from the store. Emulator (lock): plan edit, setup and move money offline; figures equal the web's on the same seed. Commit `feat(mobile): every write works offline`.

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

(Filled at each wave's merge.)
