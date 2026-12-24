# Pocket local-first, end-to-end encrypted, with an optional Cloud Sync: design

Date: 11 December 2026. Status: **decided on 11 December 2026** (the 19 questions are answered in [§16](#16-decisions-on-the-open-questions); the phase card and roadmap changes [§13](#13-draft-the-phase-card) and [§14](#14-draft-the-roadmap-changes) 1–7 are applied to the roadmap and the Google accounts docs; § 14 point 8 is cleanup-docs' work after the gate). It is the audit, research and planning step only: no code was written, and the roadmap, the spec files and the `phase-6` files are untouched. The draft phase card and roadmap changes are at the end of this file, in [§13](#13-draft-the-phase-card) and [§14](#14-draft-the-roadmap-changes), for the owner to approve first. The audit it builds on is [docs/audits/2026-12-11-local-first-e2ee.md](../../audits/2026-12-11-local-first-e2ee.md).

## Contents

1. [Intent](#1-intent)
2. [What changes, in one page](#2-what-changes-in-one-page)
3. [Research summary](#3-research-summary)
4. [Options considered](#4-options-considered)
5. [Recommended architecture](#5-recommended-architecture)
6. [Keys](#6-keys)
7. [Sync and conflicts](#7-sync-and-conflicts)
8. [Cloud Sync on and off, and the data home](#8-cloud-sync-on-and-off-and-the-data-home)
9. [What the server keeps: account, metrics and what still leaks](#9-what-the-server-keeps-account-metrics-and-what-still-leaks)
10. [Threat model](#10-threat-model)
11. [Migration of production, backups and rollback](#11-migration-of-production-backups-and-rollback)
12. [Testing](#12-testing)
13. [Draft: the phase card](#13-draft-the-phase-card)
14. [Draft: the roadmap changes](#14-draft-the-roadmap-changes)
15. [Decisions log](#15-decisions-log)
16. [Decisions on the open questions](#16-decisions-on-the-open-questions)

---

## 1. Intent

The owner's request of 11 December 2026, in their order:

1. **Local-first.** The data lives primarily on the device and depends less on the cloud, but stays linked to the user's account.
2. **End-to-end encryption.** Only encrypted user data is backed up to the VPS.
3. **Cloud Sync is optional**, a switch in _Réglages_. The owner keeps backups on their own VPS; future Play Store users can stay fully local, with secured storage.
4. **A data split.** Only the user's core app data is local. Account information and general metrics stay in the backend database.
5. **Cross-platform.** With Cloud Sync off, the phone and the web can't sync. Signing in on another device or platform shows a popup explaining that the account's data lives on another device, with instructions for turning on Cloud Sync.

This reverses a recorded decision: [03-features](../../spec/03-features.md) lists end-to-end encryption as **Never** ("It's your own server"), and the roadmap's Phase 7 security-pass keeps it out "unless the owner reverses it". The owner reverses it here. The reason that line gave still holds for the owner alone. It stops holding the day a second person, a Play Store user, puts their budget on a server the owner runs, and it never covered the copies the owner doesn't control: the nightly dumps, Cloudflare, a stolen VPS disk.

**Goals**

- Every action works with no network on both apps, after the first sign-in. The phone's online-only list (plan, accounts, setup, settings, close, move money) goes away.
- The server stores user data only as ciphertext it can't read, and can't forge or swap without being caught.
- One person, several devices (the phone and the web today), converging to the same figures to the cent, which the engine already guarantees when the inputs are equal.
- Cloud Sync can be off. Then the data exists only on one device, protected at rest, with a way to back it up and restore it.
- The owner's production data moves over without loss, with a rollback until the owner confirms.

**Non-goals**

- Sharing a Pocket between two people. The design leaves room for it (wrapping the key to another person's device), but it is still **Never** in 03-features.
- iOS.
- Making the web as trustworthy as the Android app (see [§10](#10-threat-model): it can't be, and the doc says so).
- Hiding from the server that the owner uses Pocket, when, and from how many devices.

**Anti-goals** (failure even if it works)

- Data lost because a key was lost and nobody told the person that this could happen, in plain words, before it did.
- A second dataset growing silently on another device while the first one sits elsewhere.
- Slower logging. The five-second Add and the 1,5 s cold start of the quick-add shortcut stay as they are.
- A password under another name. The Google accounts design forbids it ("No password anywhere, ever"). A 12-word recovery phrase you write down once is not a password you type at each sign-in, and the design keeps it that way.

## 2. What changes, in one page

| Today                                                                                                | After                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The server holds the only full copy, in plaintext Postgres, and computes every figure the web shows  | Each device holds the full data, every month, in its own encrypted local store, and computes every figure with the engine it already shares                    |
| The phone holds a 13-month cache (one JSON blob) and queues six kinds of op; the rest is online-only | The phone is the source of truth; every write is a local command, offline included                                                                             |
| The web reads Postgres in Server Components, writes through routes, and is online-only               | The web runs the same local store in the browser (decrypted in memory, encrypted in IndexedDB) and works offline too                                           |
| `POST sync` applies ops through the services, last write wins per row, no clock                      | The server is a relay of encrypted records: last write wins per record by a hybrid logical clock (HLC), decided the same way by every device and by the server |
| Rules enforced by Postgres (unique keys, FKs, locks) and by the services                             | Rules enforced by shared commands on each device; uniqueness by deterministic ids; dangling references read as absent                                          |
| No sign-in; the API is open (accepted on 11 December)                                                | Google sign-in (the accounts design, pulled forward); the API is closed                                                                                        |
| Plaintext dumps of the owner's budget in `/opt/pocket-backups`                                       | Dumps hold ciphertext and account rows; the plaintext dumps are deleted on a schedule the owner approves                                                       |
| Cloud copy always                                                                                    | Cloud Sync on (encrypted copy on the VPS, other devices paired) or off (one device holds the data; the others show the data-home popup)                        |

What doesn't change: the engine and its golden figures, every screen's layout and copy (beyond the new screens), money in integer cents, Paris dates, the design system, the APK update path.

## 3. Research summary

Research ran on 11 December 2026 with current sources. The findings, with a source for each claim, are in [2026-12-11-local-first-e2ee-research/](2026-12-11-local-first-e2ee-research/) (sync engines, crypto and storage, the web's limits, compliance, and the code inventory behind the audit); the sources that matter are cited below. Anything the research couldn't confirm for late 2026 says so.

### 3.1 Sync engines

| Option                                                | Status, late 2026                                                                                                                                                                   | Server sees plaintext?                                                                                                                                | Fit for Pocket                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hand-rolled encrypted log** (Actual Budget's model) | the pattern behind Actual Budget ([sync docs](https://actualbudget.org/docs/getting-started/sync/), [James Long, CRDTs in the wild](https://jlongster.com/using-crdts-in-the-wild)) | no                                                                                                                                                    | **best**: keeps the zod contracts, the engine and the queue; tiny data                                                                                                                                                                                                                                                                                                     |
| Evolu 8                                               | released 1 September 2026 ([blog](https://www.evolu.dev/blog/evolu-8-is-released)); E2EE by default, SQLite, per-column LWW                                                         | no                                                                                                                                                    | second choice. It replaces Drizzle and the contracts; its relay has no access control (anyone with an owner id can fetch the ciphertext, [relay docs](https://www.evolu.dev/docs/relay)) and the write key can't be rotated; `@evolu/react-native` 16.2 ships its own SQLite over JSI, unverified on Expo SDK 58; its authors don't yet recommend it to a general audience |
| PowerSync                                             | the service went Apache 2.0 on 3 November 2026 ([post](https://powersync.com/blog/moving-the-powersync-service-to-apache))                                                          | yes: it filters Postgres rows; E2EE is do-it-yourself in ciphertext columns ([docs](https://docs.powersync.com/client-sdks/advanced/data-encryption)) | no                                                                                                                                                                                                                                                                                                                                                                         |
| ElectricSQL                                           | read path only ([writes guide](https://electric.ax/docs/sync/guides/writes.md))                                                                                                     | yes                                                                                                                                                   | no                                                                                                                                                                                                                                                                                                                                                                         |
| Zero 1.0, Replicache                                  | server-authoritative rebase ([Zero 1.0 notes](https://zero.rocicorp.dev/docs/release-notes/1.0)); Replicache in maintenance                                                         | yes                                                                                                                                                   | no                                                                                                                                                                                                                                                                                                                                                                         |
| Triplit                                               | joined Supabase in October 2025; looks stalled (unverified)                                                                                                                         | yes                                                                                                                                                   | no                                                                                                                                                                                                                                                                                                                                                                         |
| Jazz 2                                                | relational rewrite in beta (beta.0, 22 November 2026); encryption model undocumented (unverified)                                                                                   | unclear                                                                                                                                               | not yet                                                                                                                                                                                                                                                                                                                                                                    |
| Automerge, Yjs, Loro                                  | document CRDTs                                                                                                                                                                      | no (with care)                                                                                                                                        | wrong shape for relational rows; no official Automerge React Native package                                                                                                                                                                                                                                                                                                |

**Actual Budget** is the closest app: a local-first budget with an optional E2EE sync server. Each change is a message (table, row, column, value) stamped with an HLC and merged last-write-wins per field, encrypted with AES-256-GCM under a key derived from a password with PBKDF2-SHA512. The count was 10 000 iterations; [PR #9792](https://github.com/actualbudget/actual/pull/9792), merged 3 December 2026, raises new keys to 220 000 from 27.1.0. Its known limits are the ones to design around. A lost password means lost data. Changing the key forces a sync reset, which reverts other devices' unsent changes and logs them out. Encryption can't be turned off, and local data isn't encrypted.

**Key models in comparable apps.** Bitwarden's SSO "trusted devices" is the pattern for a sign-in that gives no secret ([docs](https://bitwarden.com/help/sso-decryption-options/)): the first device makes the key, and a new device is approved by an existing one or by a recovery secret. Ente shows a recovery key once ([architecture](https://ente.com/architecture/)); Standard Notes uses a password-derived key ([protocol](https://standardnotes.com/help/security/encryption)). Passkey PRF works with Google Password Manager on Android and in current browsers ([support matrix](https://www.corbado.com/blog/passkeys-prf-webauthn)). A WebAuthn spec co-editor warns against PRF as the only copy of a key ([article](https://lilting.ch/en/articles/passkeys-prf-extension-encryption-risk)). The research found no maintained React Native library that does PRF through Credential Manager in a way confirmed to match the browser's output.

**E2EE sync with a dumb server** is well described: Kleppmann's [local-first essay](https://martin.kleppmann.com/papers/local-first.pdf) and [Snapdoc](https://martin.kleppmann.com/papers/snapdoc-pets19.pdf), [secsync's architecture](https://deploy-preview-115--secsync.netlify.app/docs/architecture-design), Ink & Switch's [Keyhive notebook](https://www.inkandswitch.com/keyhive/notebook/).

### 3.2 Crypto on Expo SDK 58 and the web

- **react-native-quick-crypto 1.1.x** (OpenSSL 3.6, Nitro modules, November 2026) exposes `crypto.subtle` with AES-GCM, HKDF, PBKDF2, X25519, Ed25519 and native Argon2id. It has an Expo config plugin and needs a dev build, which Pocket already uses. Its own benchmark puts it far ahead of pure-JS libraries on Hermes (vendor figures).
- **expo-crypto** has had AES-GCM since SDK 55 (`aesEncryptAsync`, 12-byte IV, 16-byte tag), but no HKDF, PBKDF2 or Argon2. Its synchronous `getRandomBytes` falls back to `Math.random` in development builds, so key material must use the async API.
- **@noble/ciphers** passed a Cure53 audit in 2024; `@noble/hashes`' audit excludes Argon2, which its README says "can't be fast in JS".
- **The web:** WebCrypto has AES-GCM, HKDF, PBKDF2, and now X25519 and Ed25519 in Chrome, Firefox and Safari. Argon2 needs WASM. ChaCha20-Poly1305 in WebCrypto is Chrome-only and not XChaCha (unverified ship date).
- **Cipher choice:** AES-256-GCM with random 96-bit nonces is safe far beyond Pocket's volume. The limit is about 2³² messages per key; a heavy user writes a few thousand records a year. It is the one cipher both WebCrypto and react-native-quick-crypto run natively, and it lets the web keep keys as non-extractable `CryptoKey`s.
- **Recovery phrases:** `@scure/bip39` encodes 128 bits as 12 words or 256 bits as 24 (`entropyToMnemonic`, not the BIP39 seed function). An official French word list exists; its words carry accents.

### 3.3 Storage on the device

- **SQLCipher** works through expo-sqlite's `useSQLCipher: true`, then prebuild, then `PRAGMA key`. Without a SQLCipher build the key is **silently ignored** and the file stays plaintext, so the app must check `PRAGMA cipher_version` and refuse to open a database that doesn't answer it.
- **expo-secure-store** keeps values under an Android Keystore key. They are wiped on uninstall and excluded from Auto Backup by the plugin's default. Keys made with `requireAuthentication` are invalidated when a new fingerprint is enrolled, so a data key must not depend on one.
- **Android Auto Backup** keeps up to 25 MB per app, end-to-end encrypted with the screen lock on Android 9+, and includes the databases folder. Keystore keys are never backed up, so a restored encrypted database comes back without its key. `android.allowBackup` exists in app.json (default true); data-extraction rules need a small config plugin. Some manufacturers' device-to-device transfer ignores `allowBackup: false`.
- **SQLite in the browser:** expo-sqlite's web build needs COOP/COEP headers and is single-tab, which doesn't fit Next.js. `@sqlite.org/sqlite-wasm` with the `opfs-sahpool` VFS works without those headers, but Safari's eviction and private mode still need an IndexedDB fallback. For Pocket's size (below), plain IndexedDB plus an in-memory index is enough.

### 3.4 The web's honest limits

The research is unanimous: **web E2EE protects stored data, not against the server that ships the code.** Proton's threat model says so about its own web client, and Bitwarden's whitepaper ties the web vault's integrity to the TLS connection. The MEGA paper ([ePrint 2022/959](https://eprint.iacr.org/2022/959)) shows a malicious server recovering keys by tampering with what it returns. The defence there is protocol hygiene: authenticate every ciphertext and bind it to its context, and never trust a key blob from the server unchecked. The proposed real fixes aren't usable yet. WAICT is a Firefox Nightly prototype behind a pref as of May 2026. WEBCAT is an alpha Firefox extension. Isolated Web Apps are ChromeOS and enterprise only, and Meta's Code Verify covers Meta's own sites. See [§10](#10-threat-model).

### 3.5 Store, law and privacy

See [§9.4](#94-compliance) (Play Store, ANSSI, GDPR).

### 3.6 Size check

A heavy year is about 2 000 transactions, plus about 100 plan rows, a dozen closes and their carries. Five years is about 10 000 records at roughly 400 bytes of JSON each: about 4 MB. That fits in memory on both apps, and decrypting it is a small cost if measured (wave K's spike, [§13](#13-draft-the-phase-card)).

## 4. Options considered

### 4.1 Sync engine

- **A. Hand-rolled encrypted record store over the existing Next.js API and Postgres (recommended).** Each record is one encrypted blob at an opaque slot. The server keeps the newest version per slot by HLC and hands out changes after a cursor. Clients run the commands. About 1 500 lines of new shared code, most of it pure and tested in Node. It keeps every zod contract and the engine, and the queue's hard-won reducer rules carry over.
- **B. Evolu.** Less sync code to write, but it brings its own data model and relay, and the relay lacks access control and key rotation. Revisit if A's sync layer grows past its budget.
- **C. Keep the server as the brain, encrypt only at rest on the server** (Postgres TDE or disk encryption). It doesn't meet point 2: the server still reads everything.
- **D. Local-first without E2EE first, E2EE later.** It reworks the server twice and leaves the plaintext dumps meanwhile. Rejected.

### 4.2 Merge granularity

- **Per record, last write wins by HLC (recommended).** It matches today's contract ("last write wins per record", patterns.md § Conflicts). The server can apply the same rule to its copy, so it never stores two versions of a record and never needs compaction. A rare concurrent edit of two fields of one transaction keeps one device's version; the HLC lets the losing device show _Modifiée ailleurs, puis remplacée par cette version._, the note the backlog has waited for.
- Per field (Actual). It merges concurrent edits of different fields, but the server must keep every field change until clients compact, and there are more blobs and more metadata. Not worth it for one person.

### 4.3 Where the key comes from

- **A. Random data key, a 12-word recovery phrase, and pairing by QR code (recommended).** No password. A new device gets the key from a device you already have, or from the phrase. The phrase is shown once, checked by retyping a few words, and offered as a printable recovery kit.
- **B. A passphrase stretched with Argon2id.** Familiar, but it is a password, which the accounts design rules out, and people pick weak ones.
- **C. Passkey PRF.** Smooth where it works, but the research couldn't confirm that the browser and Android's Credential Manager return the same PRF output, and no maintained React Native library covers it. Later, as an extra copy of the key, never the only one.
- **D. Key escrow on the server.** Not end-to-end. Rejected.

### 4.4 The web with Cloud Sync off

- **A. The web needs Cloud Sync (recommended).** A browser is a poor only copy: storage can be evicted, cleared with the history, or tied to one browser profile. With sync off, the web shows the data-home popup.
- B. The web can be the data home. It works, but the person's whole budget then rests on browser storage, and the doc would need warnings everywhere.

### 4.5 Encryption at rest on the phone

- **A. One encrypted record format everywhere (recommended if the spike passes).** The phone stores the same AES-GCM blobs as the server, in expo-sqlite, and decrypts them into memory at launch. The data key sits in `expo-secure-store`. A backup file is then simply a copy of the records. One format, one code path, no SQLCipher build.
- B. SQLCipher with plaintext bodies inside. It is faster to open with a large history, at the cost of a native build flag that fails silently. It is the fallback if A's cold start misses its budget.

## 5. Recommended architecture

```
┌────────── Android ──────────┐   ┌──────────── Web (browser) ───────────┐
│ screens (unchanged layouts) │   │ screens (client components)          │
│ commands ─► record store    │   │ commands ─► record store              │
│   engine (figures)          │   │   engine (figures)                    │
│ store: expo-sqlite,         │   │ store: IndexedDB, encrypted records;  │
│   encrypted records         │   │   decrypted only in memory            │
│ key: expo-secure-store      │   │ key: memory, or wrapped by a          │
│   (Android Keystore)        │   │   non-extractable key in IndexedDB    │
└──────────┬──────────────────┘   └──────────────┬───────────────────────┘
           │  TLS (Cloudflare Tunnel): ciphertext + metadata only        │
┌──────────▼────────────────────────────────────────────▼──────────────┐
│ Next.js API (no user data in plaintext)                               │
│  auth (Google), account, devices, data home, sync relay,              │
│  key envelopes, pairing, health, APK release                          │
│ Postgres: users, identities, pockets, members, sessions, devices,     │
│  sync_records (slot, hlc, epoch, blob), key_envelopes, pairings        │
└──────────────────────────────────────────────────────────────────────┘
```

### 5.1 Packages

| Path                                  | Holds                                                                                                                                                                                                                                                                          | Runs on               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| `packages/shared/src/engine/`         | unchanged: every figure                                                                                                                                                                                                                                                        | both apps             |
| `packages/shared/src/crypto/` (new)   | AES-GCM envelope with AAD and padding, HKDF subkeys, slot ids, the recovery phrase, key envelopes, pairing (X25519 with a QR secret), test vectors. One code path over `crypto.subtle`: WebCrypto in browsers and Node, react-native-quick-crypto's `subtle` on Android        | both apps, Node tests |
| `packages/shared/src/local/` (new)    | the record store: record kinds (the domain zod schemas), HLC, last-write-wins merge, tombstones, quarantine, outbox, cursor, a persistence adapter interface, deterministic ids                                                                                                | both apps             |
| `packages/shared/src/commands/` (new) | every write rule ported from `apps/web/src/server/services/*`: transactions, due, transfers, close and reopen, automatic materialization, plan, accounts, pots, groups, setup, settings, start day, move, set-aside, instalment, check-in, closed-month log, export and import | both apps             |
| `packages/shared/src/views/` (new)    | the read side: `monthInputFor` (moved from the phone), search with the server's accent folding, the bundles each screen loads (the `load-*` shapes, now computed locally)                                                                                                      | both apps             |
| `apps/mobile/src/data/`               | the expo-sqlite adapter, key storage, the sync runner (triggers and backoff kept), migration from the old cache                                                                                                                                                                | Android               |
| `apps/web/src/local/` (new)           | the IndexedDB adapter, the leader tab (Web Locks), key unlock, the sync runner                                                                                                                                                                                                 | browser               |
| `apps/web/src/server/`                | auth, account, devices, relay, envelopes, pairing; the old services are deleted after the migration                                                                                                                                                                            | server                |

### 5.2 Records

A record is a domain row as the zod schemas define it today, wrapped:

```
Record = {
  kind: "settings" | "monthStartRule" | "account" | "pot" | "group" | "line"
      | "lineOverride" | "transaction" | "tag" | "pendingTransfer"
      | "carriedEntry" | "monthClose" | "closedMonthEdit" | "checkIn"
      | "device" | "meta",
  id: Id,                 // UUID v7, or deterministic (below)
  v: number,              // the record schema version
  hlc: Hlc,               // when this version was written, and by which device
  deletedAt: IsoDateTime | null,   // a tombstone keeps id, hlc and deletedAt
  data: <the domain row> | null    // null once a tombstone is older than 30 days
}
```

`transaction_tags` folds into the transaction (`tags: Id[]`), and `sync_ops` disappears. Every record is parsed with its zod schema **when written and when read**. A record that fails, or has a newer `v` than this app knows, goes to quarantine and is never dropped (`ops_unreadable`'s rule). The app applies it after an update and counts it in the sync status meanwhile.

**Deterministic ids** replace the unique keys. The id is a UUID v8 from SHA-256 over a kind-specific key, made by one helper in `local/ids.ts`:

| Record                                  | Key                                            | Replaces                                                   |
| --------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------- |
| settings                                | `"settings"`                                   | `settings_singleton`                                       |
| month start rule                        | `from_month`                                   | unique `from_month`                                        |
| line override                           | (`line_id`, `month`)                           | `line_overrides_line_month_key`                            |
| automatic transaction                   | (`line_id`, `occurrence_month`)                | the partial unique `transactions_automatic_occurrence_key` |
| tag                                     | the folded name (NFC, lowercase, accents kept) | `tags_name_lower_key`                                      |
| month close                             | `month`                                        | unique `month_closes.month`                                |
| a close's carries and leftover transfer | (`month`, `line_id` or `"leftover"`)           | written once per close                                     |
| check-in                                | `week`                                         | unique `check_ins.week`                                    |
| closed-month edit                       | (`month`, `transaction_id`)                    | one row per closed month a write touches                   |

Two devices that make "the same" row offline now make the same record, so the two copies merge instead of colliding.

### 5.3 Commands

A command is a pure function:

```
run(state: LocalState, command: Command, ctx: { today, now, deviceId }) →
  { writes: RecordWrite[], result, notes }
```

The store applies the writes in one local transaction, stamps each with the device's HLC, persists, and adds them to the outbox. The rules are the services' rules, moved. Each service's integration tests become the command's tests, run against an in-memory state instead of `createTestDb()`. What changes, rule by rule:

| Rule today (Postgres or service)                                    | As a command                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unique keys and the partial unique indexes                          | deterministic ids ([§5.2](#52-records))                                                                                                                                                                                                                                                                                    |
| CHECK constraints                                                   | the zod schemas, already holding them, on write and on read                                                                                                                                                                                                                                                                |
| FK RESTRICT (an account, pot or group still used can't be deleted)  | the command refuses, as the service did (409 → the same French message)                                                                                                                                                                                                                                                    |
| FK SET NULL (a deleted line makes its rows _hors plan_) and CASCADE | **tolerant reads**: a reference to an unknown or deleted record reads as `null`; the delete command also tombstones the children that cascaded                                                                                                                                                                             |
| `lineGone` on an upsert whose line was deleted meanwhile            | the same note, when a merge brings in a line's tombstone under a live transaction                                                                                                                                                                                                                                          |
| Locks and repeatable-read                                           | one serial command queue per device; nothing runs concurrently on one device                                                                                                                                                                                                                                               |
| Pot coverage (`availableIn`)                                        | the same function over the local full history. Two offline expenses from one pot can still overdraw it together; the next recomputation after the merge applies the existing rule ("the pot covers what it has, the rest counts as normal spending")                                                                       |
| `ensureAutomaticLogged`                                             | `materializeAutomatic(state, today)` at launch, on foreground and after each pull. Its records get the deterministic id and a **zero clock** (`Hlc.zero(deviceId)`), so any real edit or delete beats a materialization, and two devices' materializations tie and merge. A deleted entry stays deleted for good, as today |
| The 30-day purge                                                    | a tombstone keeps its id, clock and `deletedAt` forever; only its `data` is wiped after 30 days, by whichever device sees it first. A device offline for months can't bring a purged row back                                                                                                                              |
| `carryLateChanges`, stored                                          | **derived** (below)                                                                                                                                                                                                                                                                                                        |
| The closed-month edit log                                           | written by the transaction commands, as Phase 6 planned for the service                                                                                                                                                                                                                                                    |
| Close and reopen                                                    | one command writing every record of the close at once ([§7.5](#75-closing-a-month))                                                                                                                                                                                                                                        |

**Derived late changes.** A stored late-change carry would diverge: two devices writing into one closed month offline would each store a different net. The engine already computes `lateChange(snapshot, recomputed)`, so the late change becomes derived. For a closed month `M`, the amount carried into the **first open month** is `lateChange(M, now)` minus what later closes already took in from `M`. To make that last part readable, a close freezes the late changes it took in, per source month, in its record (`lateChangesIn: { [from]: Cents }`, a contract addition to `month_closes`). Every device with the same records computes the same carries. Nothing about late changes is stored except inside the close that absorbed them. The carried entries for rollovers and the leftover stay records, written by the close.

### 5.4 The server after the move

**Tables** (Postgres, plaintext unless said):

| Table                                              | Columns                                                                                                                                                                             | Notes                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `users`, `identities`, `sessions`, `auth_attempts` | as the [Google accounts design](2026-12-08-google-accounts-design.md)                                                                                                               | account information                                                    |
| `pockets`                                          | `id`, `created_at`, `sync_mode` (`cloud` \| `local`), `home_device_id` null, `key_epoch`, `last_seq`, `deletion_requested_at` (on `users`)                                          | the data-home facts ([§8](#8-cloud-sync-on-and-off-and-the-data-home)) |
| `pocket_members`                                   | as the accounts design                                                                                                                                                              |                                                                        |
| `devices`                                          | `id`, `pocket_id`, `user_id`, `platform` (`android` \| `web`), `label` (e.g. _Pixel 8_, editable), `public_key` (X25519), `app_version`, `created_at`, `last_seen_at`, `revoked_at` | metadata                                                               |
| `sync_records`                                     | `pocket_id`, `slot` (16 bytes), `epoch`, `hlc`, `device_id`, `seq`, `blob` (bytea), `size`, `updated_at`; primary key (`pocket_id`, `slot`)                                         | the encrypted copy: one row per record, the newest by HLC              |
| `key_envelopes`                                    | `pocket_id`, `kind` (`recovery`), `epoch`, `blob`, `created_at`                                                                                                                     | the data key wrapped by the recovery phrase                            |
| `pairings`                                         | `id`, `pocket_id`, `created_by_device`, `payload` null, `expires_at` (5 minutes)                                                                                                    | one-time handover of the wrapped key                                   |

The 14 domain tables and `sync_ops` are dropped once the migration is confirmed ([§11](#11-migration-of-production-backups-and-rollback)). The accounts design's "tenancy" work on every domain table (`pocket_id`, composite foreign keys, the isolation suite over 64 routes) disappears with them. The isolation suite now covers about 20 routes.

**Routes** (about 20, all typed in `apiRoutes`):

| Area                  | Routes                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public                | `GET health`, `GET app/release`, `GET /pocket.apk`, the privacy and deletion pages                                                                                                                                                                                                                                                                                                       |
| Auth                  | the accounts design's: `GET auth/google/start`, `/callback`, `POST auth/google/token`, `GET auth/session`, `POST auth/logout`, `/logout-all`, `POST auth/dev` (never in production). A first sign-in creates a user only if its email is in `POCKET_SIGNUP_ALLOWLIST` (the owner's, in this project; [§9.4](#94-compliance)); the accounts design's cap of 50 applies once sign-up opens |
| Account               | `GET me` (user, Pocket: `syncMode`, home device, devices), `POST me/delete`, `PATCH devices/[id]` (label), `DELETE devices/[id]` (revoke)                                                                                                                                                                                                                                                |
| Data home             | `POST pocket/sync-mode` `{ mode }`, `POST pocket/home` (start fresh here, [§8.4](#84-a-new-device-while-cloud-sync-is-off))                                                                                                                                                                                                                                                              |
| Sync                  | `GET sync/changes?after=<seq>` → `{ records: [{ slot, epoch, hlc, blob }], seq, more }`; `POST sync/changes` `{ records }` → `{ seq, superseded: [{ slot, hlc }] }`                                                                                                                                                                                                                      |
| Keys                  | `GET keys/envelope`, `PUT keys/envelope` (recovery), `POST keys/rotate` (begin and commit a new epoch, [§6.6](#66-revoking-a-device-and-rotating-the-key))                                                                                                                                                                                                                               |
| Pairing               | `POST pairings` (the new device), `PUT pairings/[id]` (the approving device posts the wrapped key), `GET pairings/[id]` (the new device polls; read once, then deleted)                                                                                                                                                                                                                  |
| Migration (temporary) | `GET legacy/export.json`: Phase 6's export, owner only, removed with the legacy tables                                                                                                                                                                                                                                                                                                   |

**What the relay checks:** the session, the Pocket, `sync_mode = cloud` (pushes are refused with sync off), sizes (a blob ≤ 64 KB, a push ≤ 500 records and 1 MB), an HLC not more than 5 minutes ahead of the server's clock (`clock_skew`, and the client corrects its offset from the `Date` header), and the epoch. It never parses a blob.

**Key proofs** (security round, 24 December 2026). Every device that holds the data key derives a relay proof from it (HKDF `pocket/relay-proof/v1`); the server keeps only the proof's SHA-256 (`pockets.key_verifier`, `pending_key_verifier` during a rotation, and per device `key_verifier` and `home_key_verifier`), which opens nothing. A push, an envelope, a rotation step and a change of data home carry the proof of the key they are about.

- A missing or wrong proof is 403 `key_refused`: the device gets the key by pairing or with the words.
- A new Pocket's first envelope sets the key on record, and comes before its first row (a push before it answers `key_unconfirmed`). A first phone that keeps its budget to itself (`sync-mode` `local`, naming itself) sets it too. A Pocket from before proofs has none: it goes on syncing, and replacing the words, rotating and turning sync off answer 409 `key_unconfirmed` until the operator runs `apps/web/scripts/confirm-key.ts` (`list`, then `set`; `replace` corrects a wrong `set`, with sync on). Meanwhile the devices that don't share the key claimed by the envelope's writer keep at most 32 MB there together; an edit that doesn't grow their total always goes through, and with no writer on record only the Pocket's own limit counts. Removing a device never deletes a row. `POST devices/key` is how a device says which key it holds.
- `POST devices/key` answers `{ confirmed, allUpdated }`: the Pocket's key is on record, and every device not removed has shown a key. Clients repair unreadable rows only when both are true; a device that never comes back keeps `allUpdated` false until its owner removes it, and meanwhile an unreadable row only waits.
- `POST devices/key { restart: true }` puts a stopped device back to work once its old copy is deleted. A pull changes no such mark: a stopped device's pulls answer `sync_off`.

**Every write checks its caller again** in its own transaction, with the Pocket's row locked (`server/pocket/guard.ts`): a device removed or a session ended meanwhile writes nothing. Locks are taken in the order users, pockets, devices, sessions.

**Calls name their Pocket and device** (`X-Pocket-Id`, `X-Pocket-Device`); a session of another one answers 409 `wrong_pocket`. A cookie request that another site started is refused (403) whatever its method.

**Limits:** 500 records and 1 MB a push, 64 KB a blob sent whole, 240 relay calls a minute per device, 2 at once per Pocket (a few more wait, then 429), 256 MB stored per Pocket (unfinished uploads included and dropped after a day), 50 live devices per Pocket (a session with no device yet may remove one of a full Pocket, then register). A row larger than a page is sent in slices, read from the database as the client takes them; if it changes meanwhile the answer is cut short and the client pulls again.

## 6. Keys

### 6.1 The key hierarchy

```
recovery phrase (12 words, 128 bits, BIP39 French list, typed with or without accents)
   │ HKDF("pocket/recovery/v1")
   ▼
recovery key ──wraps──► data key DK[epoch]  (256-bit random, made by the first device)
                         │ HKDF
                         ├─► record key   (AES-256-GCM, records and backup files)
                         └─► slot key     (HMAC-SHA-256, slot ids)
device keys (one X25519 pair per device) ──receive──► DK at pairing and at each rotation
```

- **The data key** is random, made once per Pocket by the first device. It never leaves a device unwrapped.
- **The recovery phrase** wraps the data key into the `recovery` envelope. 128 random bits is the standard security level and can't be guessed, so no Argon2 is needed, and 12 words are half the typing of 24 on a new browser. The phrase is typed with or without accents and completed from its first four letters; the crypto lane's tests check that the French list stays unambiguous once accents are stripped, and fall back to the English list if it doesn't. A new phrase rewraps the data key; the data isn't re-encrypted.
- **Records:** `blob = nonce (12) ‖ AES-256-GCM(recordKey, pad(JSON(record)), aad)`, with `aad = "pocket/v1" ‖ pocketId ‖ slot ‖ epoch ‖ hlc`. Binding the slot, the epoch and the clock means the server can't swap two records, replay a record into another slot, or relabel an old version as new. The plaintext is padded to a multiple of 64 bytes, which hides the length of names and descriptions.
- **Slot ids:** `slot = HMAC-SHA-256(slotKey, kind ‖ ":" ‖ id)`, truncated to 16 bytes. The server never sees a record's kind or its UUID v7 (which carries a creation time).

### 6.2 Where each device keeps the key

| Device                                              | Where                                                                                                                                                               | Unlock                                                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Android                                             | `expo-secure-store` (Android Keystore), without `requireAuthentication`, so the quick-add shortcut, the notifications scheduler and a new fingerprint never lose it | none at launch; the optional app lock ([§8.6](#86-at-rest-backups-and-the-app-lock)) gates the screens, not the key |
| Web, remembered (the default on one's own computer) | the data key wrapped by a non-extractable AES-GCM `CryptoKey` kept in IndexedDB                                                                                     | none after the first time                                                                                           |
| Web, not remembered                                 | memory only                                                                                                                                                         | pair or type the phrase again after each reload                                                                     |
| Both                                                | revoked from _Réglages › Appareils_ on any device ([§6.6](#66-revoking-a-device-and-rotating-the-key))                                                              |                                                                                                                     |

A non-extractable key stops a script from **copying** the key out of the browser. It doesn't stop a script running in the page from **using** it, and it does nothing against a server that ships hostile code ([§10](#10-threat-model)).

### 6.3 The first device

The first device is the phone, for the owner, and Android or the web for a new user. The web needs Cloud Sync, [§4.4](#44-the-web-with-cloud-sync-off). After Google sign-in and before setup's first step, the device makes the data key.

- **Cloud Sync on:** it makes the recovery phrase and uploads the envelope at once, then setup runs as today. Saving the phrase doesn't block setup: Home shows a banner, _Note tes 12 mots de récupération_, above every other banner, until the person has written them down and typed three of them back (or printed the recovery kit). A second paired device lowers the risk meanwhile; the banner stays until the phrase is checked.
- **Cloud Sync off:** no phrase yet. It is made the first time the person turns sync on or saves a backup file, since nothing outside the device can be restored without one.

### 6.4 Adding a device: pairing by QR code

The new device shows a QR code, and a device that already has the key scans it. This is the WhatsApp Web shape: the web shows, the phone scans (`expo-camera`). A new phone is paired from the old phone the same way.

1. The new device makes an X25519 pair and a 128-bit secret `S`, and calls `POST pairings`. The QR holds `{ pairingId, publicKey, S }`.
2. The approving device scans the QR and shows _Ajouter « Navigateur Firefox » à ton Pocket ?_. On _Ajouter_ it derives a key from X25519 with its own ephemeral key, plus `S`, through HKDF, encrypts the data key, the epoch and the device roster, and `PUT`s that to the pairing.
3. The new device polls, decrypts and checks the result: it decrypts one known record (the `meta` record), then registers its own public key in the roster.

`S` never passes through the server, because it travels optically, so the server can't substitute a key of its own. Without `S`, a hostile server could answer step 3 with a key it chose and then read whatever the new device writes. The pairing lives 5 minutes and is read once.

**Fallback:** type the 12 words (_Je n’ai pas mon téléphone_).

For tests, a development-only deep link `pocket://dev/pair?payload=…` stands in for the camera (never in a release build).

### 6.5 A lost key means lost data

The key exists only on devices and in the recovery envelope. If every device is gone and the phrase is lost, nobody can decrypt the data, the owner included. The app says so in plain words before any data is at stake, at the phrase screen: _Sans ces mots, personne ne pourra récupérer tes données, même pas nous._ With sync on, the remaining ciphertext is useless. (A _Repartir de zéro_ row was planned here to delete it and make a new key; never built, dropped by the owner on 23 December 2026.)

### 6.6 Revoking a device and rotating the key

- **Revoke** (_Retirer cet appareil_): the server deletes the device's sessions at once, and the account's sessions that have no device yet, so it can no longer fetch anything and comes back only with a new sign-in. A rotation it had begun ends, with what it stored under the next key.
- **Rotate** the key when a device is revoked because it was lost or stolen. The device that revokes:
  1. makes `DK[e+1]`;
  2. re-encrypts every record under the new epoch and new slots (a few MB);
  3. pushes them with `POST keys/rotate` (begin), and the server keeps both epochs meanwhile;
  4. wraps `DK[e+1]` to each remaining device's public key, taken from the **encrypted roster record**, not from the server's `devices` table, which the server could forge;
  5. rewraps the recovery envelope;
  6. commits. The server deletes epoch `e`.

     `begin` proves the current key and names the next one by its verifier: the same next key again goes on, another one starts over in place of a rotation that didn't finish. `commit` proves the next key and needs its recovery envelope stored; sent again, it answers "done" only to the key that became current. While the next envelope is stored, the current words don't change.

     A device that was offline gets the new key from its roster entry. A revoked device keeps what it already decrypted, which no rotation can take back.
- **A new recovery phrase** (_Changer mes mots de récupération_) only rewraps. The old phrase stops opening the server copy, but still opens any backup file made before the change. The screen says so.

## 7. Sync and conflicts

### 7.1 The clock

Each device keeps a hybrid logical clock, written `<millis:13>-<counter:4>-<deviceId>`, which compares as a string. It never goes backwards, absorbs every clock it receives, and the server refuses one more than 5 minutes ahead of its own. A phone whose clock is set to 2030 therefore can't win every conflict until 2030. The `Hlc.zero(deviceId)` value is below every real clock ([§5.3](#53-commands)).

### 7.2 Push and pull

- **Push:** the outbox holds record versions not yet acknowledged, coalesced per record (a newer version replaces an unsent one: the queue's "edit replaces queued create" rule, generalized). `POST sync/changes` sends them in one request. The server keeps each one only if its HLC beats the stored one, in one transaction, bumping `seq`. It answers the new `seq` and the slots where a newer version already won (`superseded`). The device then pulls; if the winner is a version of a record the person edited, the record shows _Modifiée ailleurs, puis remplacée par cette version._ (patterns.md § Conflicts, today in the backlog).
- **Pull:** `GET sync/changes?after=<cursor>` returns every slot whose `seq` is above the cursor, in pages. The device decrypts each one, merges it (the higher HLC wins; ties go to the higher device id), re-runs `materializeAutomatic` and the derived values, and saves the cursor last. A cut-off pull resumes where it stopped.
- **Triggers:** the phone's triggers are kept (after a save, network back, foreground, launch, pull to refresh) and the web gets the same. The backoff (5 s, 30 s, 2 min) is kept too, and the sync status table in patterns.md is unchanged.

### 7.3 Merging

- Per record, last write wins. Every device and the server pick the same winner, so all copies converge.
- After a merge the device recomputes what is derived (balances, late changes, automatic entries, the check-in banner) from the merged state. Nothing derived is synced except what a close freezes.
- A merged record that breaks a rule another record relies on is read tolerantly, never rejected. For example, a transaction whose account was deleted meanwhile keeps its account id, and the account reads as archived (_Compte supprimé_). The command layer prevents these cases on one device; the merge only has to survive them.

### 7.4 A new device

After pairing, the device pulls from cursor 0, every record of the Pocket. At 10 000 records that is about 4 MB. The first sync shows _Récupération de tes données…_ with a progress bar, then Home.

### 7.5 Closing a month

The close writes many records at once: the close with its snapshot and effects, the skip overrides, the rollover and leftover carries, the leftover's pending transfer, and the archives. Two offline devices closing the same month with different data would leave a mix. So:

- **With Cloud Sync on, closing and reopening need the device to be caught up.** It is online, has pushed its outbox, and has pulled within the last few seconds. Offline, _Clôturer_ shows _Disponible en ligne_, exactly as the phone does today. The close itself runs locally and pushes in one request.
- **With Cloud Sync off** there is only one device, so the close works offline.

Every other write works offline in both modes.

### 7.6 Schema changes

The project's rule stays: fields are added with defaults (`.default(...)`, Phase 4's lesson), never renamed. A breaking change ships a **data migration command**: the first device on the new version rewrites the affected records at a new `v`, and older apps quarantine them until updated. The server is unaffected.

## 8. Cloud Sync on and off, and the data home

### 8.1 The modes

|                       | Cloud Sync on (`cloud`)                           | Cloud Sync off (`local`)                       |
| --------------------- | ------------------------------------------------- | ---------------------------------------------- |
| Where the data is     | every paired device, and the VPS as ciphertext    | one device, the **data home** (Android only)   |
| Other devices         | paired with QR or the phrase                      | show the data-home popup                       |
| Recovery              | another device, or the phrase and the server copy | a backup file and the phrase                   |
| The web               | works                                             | popup                                          |
| What the server knows | account, devices, sizes, timing                   | account, devices, `sync_mode`, the home device |

Each Pocket has one mode, kept in `pockets.sync_mode`, plus `home_device_id` when it is `local`.

### 8.2 Turning Cloud Sync on

Only possible from the data home, online, from _Réglages › Synchronisation_.

1. Make the recovery phrase if there is none ([§6.3](#63-the-first-device)).
2. `POST pocket/sync-mode { mode: "cloud" }` first (in `local` the server accepts no envelope and no push from any device, the data home's included), then upload the envelope, then every record (an upload with progress: _Envoi chiffré de tes données… 42 %_). While the home uploads, another device may pull a partial copy; it gets the rest on its next pulls. (Corrected by cleanup-docs on 14 December 2026, as wave LA built the relay: this step first listed the mode switch last.)
3. The other devices can now pair. The popup they showed now offers _Ajouter cet appareil_.

The home's proof goes with the mode: its key becomes the Pocket's. Whenever another key becomes the Pocket's outside a rotation (here, in §8.3 or §8.4), `key_epoch` goes up by one and the device uses the epoch the server answers, so two keys never share a number.

### 8.3 Turning Cloud Sync off

From any device that holds the Pocket's key, online. The chosen home has shown the same key (`POST devices/key`, or a push) and pulled the newest row, else `home_not_caught_up`.

1. _Quel appareil garde tes données ?_ The default is this device if it is Android. The chosen device must be online and caught up.
1. _Sauvegarde chiffrée_: the flow saves a backup file first, preselected, because after this step the home device is the only copy. Skipping it takes a deliberate tap.
1. _Les autres appareils ne verront plus tes données. La copie chiffrée sur le serveur sera supprimée._ On confirm, the server sets `local` with the home device, then deletes `sync_records` and `key_envelopes`.
1. The other devices learn it at their next contact. They push nothing more: the server refuses pushes in `local`. They show the popup, and an Android device among them offers to delete its copy (_Supprimer les données de cet appareil_), with the plain export first.

A device that still had unsent changes when sync was turned off elsewhere shows _3 modifications n’ont pas pu être envoyées : la synchronisation a été désactivée sur Pixel 8._ It offers the plain export of those changes, and only a deliberate tap deletes them.

**Recommended:** turning sync off deletes the server copy. Keeping a frozen copy would mean a stale backup that looks current, plus a second meaning of "off".

### 8.4 A new device while Cloud Sync is off

This is the owner's point 5. After Google sign-in, the server says `local`, with the home device's platform, label and last-seen date. That is the only plaintext needed to show the popup. The device shows it as a full screen in place of Home, never over Home with someone's figures:

> **Tes données sont sur un autre appareil**
> Ton Pocket est sur ton téléphone _Pixel 8_ (vu il y a 2 jours). La synchronisation est désactivée, donc cet appareil ne peut pas les voir.
> Pour les retrouver ici : sur ton téléphone, ouvre _Réglages › Synchronisation_ et active-la. Puis reviens ici.
> [_J’ai activé la synchronisation_] [_Installer l’app Android_ (web only)] [_Je n’ai plus ce téléphone_ (Android only)]

(Draft copy; it goes through 09-content.)

- **_J’ai activé la synchronisation_** re-checks and moves on to pairing.
- **_Je n’ai plus ce téléphone_** (Android only) offers two ways:
  - _Restaurer une sauvegarde_: a backup file plus the phrase, [§8.6](#86-at-rest-backups-and-the-app-lock).
  - _Recommencer à zéro sur cet appareil_. It explains that the other phone's data won't come here, asks to type `RECOMMENCER`, then `POST pocket/home` makes this device the home and setup starts.

If the old phone ever comes back online, it learns it is no longer the home: _Cet appareil n’est plus celui de ton Pocket. Tes données y restent tant que tu ne les supprimes pas._ It offers the plain export and the backup file, and blocks writes. It never merges into the new dataset. The person can make the old data the account's again only by deciding to: turn sync on from the old phone, choose _Garder les données de cet appareil_, and the new phone's dataset is deleted after confirmation.

The server lets a former home do this with the key it had as the home (`home_key_verifier`), and with that key only, whatever the later homes did or stored. `home_key_epoch` is the epoch at which that key first became the Pocket's, on whichever phone: the homes with a higher one then lose their own way back, the earlier ones keep theirs. A home replaced while its app was too old to show a key keeps its epoch, and the first key it then shows becomes its home key. A home key also goes when its budget's key is rotated, and when the device shows it holds another current budget.

Two cases the server can't settle by itself: a home that came between the first and the newest, once an earlier one has taken its budget back, and a former home that was removed. The operator helps those with `confirm-key.ts way-back`, after asking the owner: the Pocket stays as it is, and _Garder les données de cet appareil_ then works on that phone, with sync on or off. A removed phone first signs in again, and its app shows its key (`POST devices/key`, refused but noted).

The operator's steps for less common cases:

- A phone replaced before it had shown a key, that then shows another key before its old one: `way-back`.
- The first home, when it never showed its key and another phone brought the same budget back meanwhile: `way-back`.
- A second phone, updated, refused with 413 while the envelope writer's app is still the older one: update the writer's app, or run `set`.

With sync off and no live home, `GET me` answers `homeDevice: null` and any Android device may become the home with `POST pocket/home`.

**Why no automatic merge** of two local datasets: they would both hold a plan, accounts and starting balances, so the union would double every line and balance. Picking one, with an export of the other, is honest and simple.

### 8.5 Signing out, switching users, deleting the account

The accounts design's rules, adapted to data that may exist only on this device:

- **Signing out with Cloud Sync on:** unchanged. The local copy is deleted (it is on the server), and unsent changes are pushed first or listed.
- **Signing out on the data home with Cloud Sync off** would delete the only copy. The dialog says so, offers the backup file first, and asks to type `SUPPRIMER`.
- **The session expires:** the app keeps working on local data. A session is needed only to sync and for account actions, so the phone's "365 days sliding" stops mattering for daily use.
- **Another Google account on the same phone:** one account per installed app in this phase. The current data must be removed first: synced, or backed up then deleted.
- **Account deletion** (`POST me/delete`, 30 days, cancellable): deletes the server rows, the ciphertext included. The device asks _Supprimer aussi les données de ce téléphone ?_ and defaults to keeping them until the person chooses.

### 8.6 At rest, backups and the app lock

- **At rest:** the encrypted record store ([§4.5](#45-encryption-at-rest-on-the-phone)), with the key in the Keystore. The phone's data is unreadable from a backup, an `adb` pull or a rooted copy of the app folder without the Keystore. An unlocked phone in someone's hands is the one case it doesn't cover; the app lock is for that.
- **`android.allowBackup: false`.** A Google backup of the store would restore without its key (Keystore keys aren't backed up). In the worst case it would restore a stale plaintext file from an old version. The app also checks at launch for "store present, key missing", the state a device transfer that ignores the flag can produce. It then deletes the store and goes to the restore screen, never crashes.
- **The backup file** (_Sauvegarde chiffrée_, `pocket-[date].pocket`). It is the encrypted records plus the recovery envelope, saved through the system folder picker as the export is (Storage Access Framework). It can be restored on a new phone with the phrase. With sync off, Settings shows when the last one was made, and the close's last step offers one: _Sauvegarder maintenant_. The plain export (JSON, CSV, Phase 6) stays as it is: readable by anyone who gets the file, and the screen says so.
- **The app lock** (_Verrouiller Pocket_, off by default, in _Réglages › Sécurité_). It uses `expo-local-authentication` with the fingerprint or the screen lock, at launch and after 5 minutes in the background. It hides the screen in the recents list (`FLAG_SECURE` while locked). The quick-add shortcut asks for the lock too when it is on. It gates the screens, not the key, so a new fingerprint never loses data. It moves _Fingerprint lock_ from **Later** into this project. The owner's "secured storage" for local-only users is this plus encryption at rest.

## 9. What the server keeps: account, metrics and what still leaks

### 9.1 Account information (plaintext, by design)

The Google identity (`sub`, email, name, picture URL), the user and Pocket ids, memberships, hashed session tokens, the sign-in attempts' hashed IPs (24 h), and the deletion request date. For each device: platform, label, public key, app version, created and last-seen dates, revoked date. For the Pocket: `sync_mode`, the home device and the key epoch.

### 9.2 General metrics (plaintext, operational only)

Kept in the backend database, readable by the owner's scripts:

- **Per Pocket:** created date, sync mode, number of devices, number of records and bytes on the server, last push and pull times, app versions in use.
- **Across Pockets:** counts of users, of Pockets per sync mode, and of active devices in the last 7 and 30 days.
- **Never:** amounts, names, descriptions, line, group, account or tag names, emojis, dates of transactions, counts per kind of record. The server doesn't know the kinds.

**Product analytics** (PostHog) and **error tracking** (Sentry) stay out, as the roadmap says. If they come later, they need an allowlist of events with no user content (screen names, error codes, sync mode changes), the EU region, and breadcrumbs scrubbed of request bodies. Anything that reaches them is plaintext outside the E2EE boundary.

### 9.3 What still leaks

| Leak                                                                                    | To whom                          | Mitigation                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who uses Pocket (email, name)                                                           | the server, its backups          | inherent to Google sign-in                                                                                                                                                                                            |
| When the person uses it (push times, HLC timestamps): a push at 12:31 is probably lunch | the server                       | inherent to sync; no mitigation proposed                                                                                                                                                                              |
| How much (record count ≈ transactions + plan rows; push sizes)                          | the server                       | slots hide kinds; 64-byte padding hides text lengths; counts stay visible                                                                                                                                             |
| Devices (model names, platform, app version)                                            | the server                       | labels are editable; a generic label is offered                                                                                                                                                                       |
| IP addresses                                                                            | Cloudflare, the server's logs    | logs keep no bodies and no IPs beyond the 24 h hashed sign-in limit                                                                                                                                                   |
| Which page is opened, and the month shown                                               | the server, its logs             | an address asked of the server names the page, the month and how its list is read (all, archived, period, out of plan, after the close); the panel, account, line, operation or search on screen stays in the browser |
| Whether sync is on, and which device is home                                            | the server                       | needed for the popup (point 5)                                                                                                                                                                                        |
| Lengths and timing of requests                                                          | Cloudflare, which terminates TLS | bodies are ciphertext                                                                                                                                                                                                 |
| Logs                                                                                    | Docker                           | the data routes are gone; the relay logs ids, sizes and codes only, never a blob; a test asserts that no log line contains a blob or a `data` field                                                                   |

The key verifiers ([§5.4](#54-the-server-after-the-move)) say which devices hold the same key, not what it is.

### 9.4 Compliance

From the research of 11 December 2026. This is not legal advice. ANSSI's and Légifrance's pages refused automated reading, so the French points rest on search extracts and law-firm summaries; the items marked **ask** need ANSSI's or a lawyer's own answer.

**Google Play** (when the APK moves there; the accounts design already defers the submission):

| Item                                             | What Pocket does                                                                                                                                                                                                                                                                                                 | Source                                                                                        |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Data safety form                                 | Declare the Google email, name and user id (account). Data that never leaves the device needs no declaration, and neither does synced data that is **end-to-end encrypted** so the developer can't read it. That holds only while nothing else leaks budget data off the device (analytics, crash reports, logs) | [Play help 10787469](https://support.google.com/googleplay/android-developer/answer/10787469) |
| Account deletion                                 | An in-app path ([§8.5](#85-signing-out-switching-users-deleting-the-account)) and a public web page (`/compte/supprimer`, the accounts design). Delete the account rows, the ciphertext and the device rows; disclose what is kept and for how long (backups)                                                    | [Play help 13327111](https://support.google.com/googleplay/android-developer/answer/13327111) |
| Privacy policy                                   | A public page (`/confidentialite`), linked in the app and the console, matching the form                                                                                                                                                                                                                         | same                                                                                          |
| Financial features declaration                   | Mandatory for every app: answer "My app doesn't provide any financial features" (budgeting isn't a listed category)                                                                                                                                                                                              | [Play help 13849271](https://support.google.com/googleplay/android-developer/answer/13849271) |
| Encryption export flag                           | Play has none (unlike Apple's)                                                                                                                                                                                                                                                                                   | [Play help 113770](https://support.google.com/googleplay/android-developer/answer/113770)     |
| Target API                                       | API 36 for new apps and updates since 31 August 2026                                                                                                                                                                                                                                                             | Play policy                                                                                   |
| New personal developer account                   | A closed test with at least 12 testers opted in for 14 days in a row before production; reviewers need a test account (dev sign-in can't be used in production, so a real test Google account)                                                                                                                   | Play policy                                                                                   |
| EU trader status                                 | Declare by 1 February 2027; "non-trader" is plausible while Pocket is free                                                                                                                                                                                                                                       | Play policy                                                                                   |
| Android developer verification (sideloaded APKs) | Enforced since 30 September 2026 in a few countries, worldwide in 2027 (month not given). A free limited-distribution account (up to 50 devices) covers the owner's APK; Play App Signing registers the app automatically. ADB installs stay exempt                                                              | secondary sources                                                                             |

**France, supplying encryption (ANSSI).** French law (LCEN art. 30, décret 2007-663) frees means of cryptology that only authenticate. Means that provide **confidentiality**, which Pocket's E2EE does, need a prior declaration to ANSSI unless an exemption in the décret's annex applies, and the research found none that clearly fits. The declaration is free and online, filed a month before supply, and can ask for the "grand public" classification, which also covers export. **Ask** ANSSI before anyone other than the owner gets the app (the Play listing, or the sign-up opening beyond the owner): does a free app from an individual count as "supply", and does a sync relay holding no keys count as a cryptology service (the research's reading: no). **Decided:** sign-up stays limited to an allowlist (the owner's Google address, `POCKET_SIGNUP_ALLOWLIST`) in this project, so nothing is supplied to anyone else. Opening sign-up, and the Play listing, wait for ANSSI's answer and the declaration if it is needed.

**EU and US export.** No licence is needed within the EU. The EU mass-market note speaks of items "sold", which a free app may not meet (**ask**, low stakes inside the EU). A free, public mass-market app isn't subject to US export rules once published ([BIS](https://www.bis.gov/learn-support/encryption-controls/encryption-items-not-subject-to-ear)); a one-page internal classification note is enough.

**GDPR.**

- The ciphertext is still personal data: it is linked to an identified account. E2EE lowers the risk; it doesn't remove the controller's duties.
- **Access and portability** are answered by the client-side export (JSON and CSV, [§5.1](#51-packages)), since the server can't read the data. The privacy page says so.
- **Breach notification:** Art. 34(3)(a) exempts telling the people affected when the leaked data was unintelligible (encrypted with keys not compromised). That holds for the records, given a random data key and a 256-bit phrase, but not for the plaintext account rows (emails).
- **With Cloud Sync off,** budget data that stays on the device isn't processed by the controller at all (the household exemption), provided no SDK sends any of it out.
- **Backups and erasure:** no fixed legal period exists, and the CNIL's and EDPB's guidance on backups is still pending. Keep the documented 14-day rotation (encrypted dumps), disclose it, and keep a **deletion journal** (the ids of accounts purged) that is re-applied after any restore.
- **Analytics consent:** a default PostHog setup needs opt-in consent, and no configuration is confirmed to qualify for the CNIL's audience-measurement exemption (**ask** if analytics ever come). Another reason to keep them out ([§9.2](#92-general-metrics-plaintext-operational-only)).

## 10. Threat model

This updates the threat model the Phase 7 security-pass was to write. The assets are the budget data, the data key, the recovery phrase, sessions, and the APK signing key.

| Adversary                                                                                 | Today (plaintext server)                                                | After                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anonymous internet visitor                                                                | **reads and writes everything** (the open API, accepted on 11 December) | needs a Google session; gets only their own ciphertext                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Someone with a database dump or a backup file (VPS breach, provider staff, a seized disk) | reads the whole budget                                                  | sees ciphertext, account rows and metadata ([§9.3](#93-what-still-leaks))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| The operator, reading the database (the owner, for future users)                          | reads everything                                                        | can't read data; sees metadata                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Cloudflare                                                                                | sees every body                                                         | sees ciphertext and metadata                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| An attacker who **controls the VPS** and can change the code it serves                    | reads everything                                                        | **the web:** can serve JS that captures the key at the next unlock. E2EE on the web doesn't stop this ([§3.4](#34-the-webs-honest-limits)). **Android:** can't change the installed app. It could serve a malicious APK to the in-app update, but Android refuses an APK signed with another key for the same package, the in-app update goes on only for Pocket's own package name signed with the running app's key (audit S22), and the release key stays off the VPS (Phase 6). It can withhold or delete ciphertext (denial of service) and replay old versions, which the HLC and the AAD make detectable per record but not for a whole deletion |
| A thief with a **locked** phone                                                           | needs to unlock it                                                      | same; with sync on, revoke and rotate from another device                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Someone with the phone **unlocked**                                                       | sees everything                                                         | sees everything unless the app lock is on                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| A malicious app or a rooted phone                                                         | reads `pocket.db` on a rooted phone                                     | reads nothing without the Keystore key; a rooted, unlocked phone with the app open is out of scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Google's cloud backup                                                                     | holds a copy of `pocket.db` (`allowBackup` true)                        | `allowBackup: false`; nothing to restore                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| XSS on the web                                                                            | can call the API (open anyway)                                          | can use the key while the page runs; can't copy a non-extractable key; strict CSP keeps this unlikely                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| A malicious browser extension                                                             | reads the page                                                          | reads the page (out of scope; the Android app is the trustworthy client)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| A compromised dependency                                                                  | full server or client access                                            | full client access; the review below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**What the owner can say honestly:** _Tes données sont chiffrées sur ton appareil avant d’être envoyées. Le serveur ne garde qu’une copie illisible, ce qui te protège si le serveur ou ses sauvegardes sont volés. Sur le web, tu fais confiance au serveur qui te sert la page ; l’app Android ne dépend pas de lui._ (Draft wording for the privacy page.)

**Web mitigations worth their cost** for a one-person app:

- **Static, client-only app routes.** The data screens never needed server rendering, and with E2EE the server has nothing to render. A fixed set of JS files with known hashes is also what WEBCAT or WAICT would need later.
- **A strict CSP:** `script-src 'self'` with Next 16's `experimental.sri` (still experimental; it supports Turbopack since 16.2.0, per the research), no inline scripts, no third-party script or font at runtime, `frame-ancestors 'none'`, Trusted Types where the build allows.
- The key's lifetime as in [§6.2](#62-where-each-device-keeps-the-key), with revocation of a browser from the phone.
- **A build hash per deploy.** `deploy.sh` publishes the SHA-256 list of the static files beside `/api/health`'s version. It costs nothing and makes a swapped file detectable by anyone who checks.
- **Harden the box:** SSH keys only, the deploy user's rights, no secrets beyond `.env.production`. On this setup, a compromised server is a compromised web client.
- A self-written service worker that pins the version is skipped: it raises the bar only after the first visit, and browsers limit it.

**Crypto review items** for the security-pass: the nonce is random from the platform's CSPRNG, never `expo-crypto`'s synchronous dev fallback; the AAD binds pocket, slot, epoch and clock; no key from the server is trusted without a check (pairing with `S`, the roster for rotation); padding; the slot HMAC; the recovery-phrase checksum; constant-time compares where the libraries offer them; the test vectors shared by every platform.

## 11. Migration of production, backups and rollback

Production has the owner's real budget: 14 transactions, 10 lines, 3 accounts and 1 pot on 11 December, growing every day until the move. The accounts design's **wipe is replaced by a migration**, because the owner's data is real now.

**The bridge is Phase 6's export.** `export.json` holds every table, in cents, with ids. Run the other way, the same format is the rollback.

1. **Before the deploy:** a production backup (`deploy/backup.sh`), as for every destructive change. Check that the phone's queue is empty, and keep the last plaintext dump aside.
2. **The deploy** adds the new tables and routes and keeps the legacy tables **read-only** (writes to the old routes answer 410 `migrated`). The old routes stay until step 6 so the old APK's queue can't be lost: it fails loudly instead.
3. **On the phone** (the new APK, installed over the Phase 6 one with the same release key, so its data survives):
   - sign in with Google;
   - send the old queue through the old `POST sync`, still accepted for this one step;
   - fetch `GET legacy/export.json` (owner only), import it into the local store, ids kept;
   - **check it**: the local engine's figures for the current month and every account and pot balance must equal the legacy server's `summary` and balances, to the cent. That is the offline-equals-online check, run one last time;
   - make the key and the recovery phrase (the owner writes it down);
   - upload every record encrypted, with Cloud Sync on.
4. **On the web:** sign in, pair with the phone (QR), check the same figures.
5. **The owner uses both apps until the first real month close on the new store, and at least 14 days** (décembre closes on 4 janvier 2027; if the project ships later, the next close). Rollback stays possible throughout: an export from the phone in the Phase 6 JSON format, imported back into the legacy tables by a script (`legacy:import`, tested in the rehearsal), then the previous images (`deploy/README.md`, Rollback).
6. **On the owner's word:**
   - a final backup;
   - a migration that drops the 14 legacy tables and `sync_ops`;
   - a deploy that removes the legacy routes and the old services.
7. **The plaintext dumps** in `/opt/pocket-backups` age out after 14 days on their own. Recommended:
   - delete the ones from before step 6 on that day;
   - keep **one** plaintext dump encrypted with `age` to a key on the owner's Mac for 30 days, then delete it;
   - check that no other copy exists (no offsite copy exists today; the owner's Mac may hold downloaded ones).
     From then on, the nightly dumps hold ciphertext and account rows only. No offsite copy is added: with Cloud Sync on, every paired device holds the whole data, so the VPS is no longer the only place it lives. Losing the VPS costs the account rows, which a new sign-in rebuilds.

**Rehearsal before production** (wave D): the whole path runs against the seed with a synthetic year of data (about 2 000 transactions), on the emulator and the web, in a scratch database. A copy of a production dump on the Mac is used only if the owner allows it, and deleted after.

## 12. Testing

| Layer           | Tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Where                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Crypto          | test vectors (envelope, HKDF, slot, phrase, pairing) shared by every platform; WebCrypto in Node runs them in `pnpm test`; a dev-only self-test screen runs the same vectors through react-native-quick-crypto on the emulator (`pocket://dev/crypto-selftest`) and must match byte for byte; tampering with any AAD part, the nonce, the tag or the padding must fail                                                                                                                                               | `packages/shared/src/crypto`    |
| Store and merge | unit tests for HLC and LWW; **property tests** (fast-check): 2–3 simulated devices, random commands, random delivery order, duplicates and drops, then sync → identical stores and identical engine figures; a tombstone always beats a materialization; a 60-day offline device can't resurrect a purged row                                                                                                                                                                                                        | `packages/shared/src/local`     |
| Commands        | each server service's integration test ported to an in-memory state: the services' test files are the spec (Review Focus 1–5 included); the golden test (785,65 €) from a store built by commands                                                                                                                                                                                                                                                                                                                    | `packages/shared/src/commands`  |
| Relay           | integration tests on `createTestDb()`: auth, isolation between two Pockets for every route (the accounts design's suite, much smaller), server-side LWW, `seq` paging, `clock_skew`, size limits, pushes refused in `local`, pairing expiry and single read, a log line never holds a blob                                                                                                                                                                                                                           | `apps/web`                      |
| Web E2E         | each spec still gets its own database and server; browser storage is per Playwright context. A `seedEncrypted(pocket, key)` helper builds the example world's records, encrypts them with a fixed test key and inserts them, and the page unlocks with that key through a dev-only fixture (`POCKET_DEV_KEY`, refused in production like `POCKET_DEV_SIGN_IN`). New specs: pairing (two browser contexts, the payload handed over by the dev link), the popup in `local`, offline writes on the web, a conflict note | `apps/web/e2e`                  |
| Emulator        | airplane mode with every kind of write (plan, close in `local`), a kill during a push, a cut-off pull, sync off and on, restore from the phrase after clearing app data, a backup file round trip, the app lock, `allowBackup` off (`adb shell dumpsys package`), "store present, key missing", cold start timings with 10 000 records                                                                                                                                                                               | serialized by the emulator lock |
| Migration       | the rehearsal ([§11](#11-migration-of-production-backups-and-rollback)), and `legacy:import` back again                                                                                                                                                                                                                                                                                                                                                                                                              | wave D                          |

## 13. Draft: the phase card

To go into the roadmap as an unnumbered phase-sized section between Phase 6 and Phase 7, the way the owner rounds sit between phases. It runs in its own phase session ([phase-sessions.md](../phase-sessions.md)), on branch `local-first`, with its own plan `docs/superpowers/plans/<date>-local-first.md`. It takes in the [Google accounts plan](../plans/2026-12-08-google-accounts.md). The links inside the card point into this design; the coordinator adjusts their paths when it pastes the card into the roadmap.

> ### Before Phase 7. Local-first, end-to-end encrypted, optional Cloud Sync
>
> Design: [2026-12-11-local-first-e2ee-design.md](../specs/2026-12-11-local-first-e2ee-design.md). Audit: [2026-12-11-local-first-e2ee.md](../../audits/2026-12-11-local-first-e2ee.md). Absorbs the [Google accounts plan](2026-12-08-google-accounts.md) (its tenancy lane is dropped: the domain tables leave the server; its wipe becomes a migration).
>
> Waves: **K** contracts, copy, the design pass (mockups the owner approves) and two spikes (orchestrator) · **LA** crypto ‖ store-core ‖ commands-ledger ‖ commands-plan ‖ relay-server ‖ auth-server · **LB** mobile-store ‖ web-store ‖ mobile-auth ‖ web-auth ‖ legacy-bridge · **LC** web-rewire-today ‖ web-rewire-plan ‖ web-rewire-months ‖ mobile-rewire ‖ keys-ux · **LD** local-only ‖ device-safety ‖ cleanup-docs. local-only and device-safety are the cut line: if the phase runs long, the owner can ship LA–LC (E2EE sync always on) and move those two lanes after v1 without reworking anything. cleanup-docs always runs.
>
> | Lane                   | Owns                                                                                                                                                                                    | Deliverable                                                                                                                                                                                                                                                    | Proven by                                                                                            |
> | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
> | **crypto**             | `packages/shared/src/crypto/**`                                                                                                                                                         | Envelope (AES-256-GCM, AAD, 64-byte padding), HKDF subkeys, slot ids, the 12-word BIP39 phrase (French list, accent-insensitive input), envelopes, pairing (X25519 + QR secret), one `crypto.subtle` provider for Node, browsers and react-native-quick-crypto | Shared test vectors pass in Node; tampering tests; the emulator self-test matches byte for byte      |
> | **store-core**         | `packages/shared/src/local/**`                                                                                                                                                          | Records, HLC, LWW merge, tombstones with wiped data after 30 days, quarantine, outbox coalescing, cursor, persistence adapter interface, deterministic ids                                                                                                     | Property tests: random multi-device histories converge to identical stores and figures               |
> | **commands-ledger**    | `packages/shared/src/commands/{transactions,due,transfers,correct,before-pocket,automatic,closed-edits}.ts`                                                                             | The write rules of the matching services, as commands; `materializeAutomatic` at the zero clock; derived late changes                                                                                                                                          | The services' integration tests, ported; Review Focus 2–5                                            |
> | **commands-plan**      | `packages/shared/src/commands/{settings,setup,start-day,accounts,pots,groups,lines,overrides,instalment,set-aside,move,close,checkin,export,import}.ts`, `packages/shared/src/views/**` | The rest of the services as commands; close and reopen; the export and import (Phase 6 JSON, CSV zip); `monthInputFor` and search moved to shared                                                                                                              | Ported tests; the golden test from a store built by commands; export → import round trip is identity |
> | **relay-server**       | `apps/web/src/server/{relay,devices,keys,pairing,pocket}/**`, their routes                                                                                                              | Tables and routes of [§5.4](#54-the-server-after-the-move)                                                                                                                                                                                                     | Relay integration tests ([§12](#12-testing)); the isolation suite                                    |
> | **auth-server**        | as the accounts plan's lane                                                                                                                                                             | Google ID tokens, sessions, dev sign-in, deletion, limits                                                                                                                                                                                                      | As the accounts plan, minus tenancy                                                                  |
> | **mobile-store**       | `apps/mobile/src/data/**`                                                                                                                                                               | expo-sqlite adapter (or SQLCipher per spike), key in SecureStore, sync runner on the relay, `allowBackup: false`, "store present, key missing"                                                                                                                 | Unit tests with node:sqlite; emulator: airplane, kill mid-push, cold start figures                   |
> | **web-store**          | `apps/web/src/local/**`                                                                                                                                                                 | IndexedDB adapter, the leader tab (Web Locks, BroadcastChannel to the others), key in memory or remembered, idle lock, sync runner                                                                                                                             | Unit tests (fake-indexeddb); E2E: two tabs, offline writes                                           |
> | **mobile-auth**        | as the accounts plan's lane, adapted ([§8.5](#85-signing-out-switching-users-deleting-the-account))                                                                                     | Credential Manager sign-in; data that belongs to one account; sign-out rules by mode                                                                                                                                                                           | Emulator with a test Google account against a local server                                           |
> | **web-auth**           | as the accounts plan's lane                                                                                                                                                             | `/connexion`, the signed-out state, `/confidentialite`, `/compte/supprimer`                                                                                                                                                                                    | E2E with dev sign-in                                                                                 |
> | **legacy-bridge**      | `apps/web/src/server/legacy/**`, `scripts/legacy-import.ts`                                                                                                                             | `GET legacy/export.json` (owner only, temporary); the phone's and web's first-run import with the figure check; `legacy:import` back                                                                                                                           | Rehearsal on the seed with a synthetic year: import, figures equal, export, re-import                |
> | **web-rewire-today**   | `(app)/page.tsx`, `activity/**`, `add/**`, `subscriptions/**`, their `load-*`                                                                                                           | Home, Activity, search, Add, transaction detail and subscriptions from the local store; `router.refresh()` replaced                                                                                                                                            | Existing E2E specs green on the local store; offline save on the web                                 |
> | **web-rewire-plan**    | `plan/**`, `setup/**`, `accounts/**`                                                                                                                                                    | Plan, setup, Comptes, pending transfers                                                                                                                                                                                                                        | Existing E2E specs green                                                                             |
> | **web-rewire-months**  | `close/**`, `ahead/**`, `reports/**`, `check-in/**`, `settings/**`                                                                                                                      | Close (caught-up rule), Ahead, year grid, Reports, check-in, Réglages and export, local                                                                                                                                                                        | Existing E2E specs green; the close refuses when not caught up                                       |
> | **mobile-rewire**      | `apps/mobile/src/ui/**` writes, `(tabs)/**`                                                                                                                                             | Every online-only write becomes a command; _Disponible en ligne_ remains only on the close with sync on; older months and search from the local store                                                                                                          | Emulator: plan edit, setup and move money offline; figures equal the web's                           |
> | **keys-ux**            | new screens on both apps                                                                                                                                                                | Phrase (show, verify, kit), pairing (web shows QR, phone scans; phone ↔ phone), unlock on the web, _Appareils_ with revoke and rotation, _Synchronisation_ section                                                                                             | E2E pairing with the dev link; emulator scan of a QR on screen; revoke then rotate                   |
> | **local-only** (LD)    | both apps' sync-mode flows, the popup                                                                                                                                                   | On/off flows ([§8.2](#82-turning-cloud-sync-on), [§8.3](#83-turning-cloud-sync-off)), the data-home popup, _Recommencer ici_, the old phone's state                                                                                                            | E2E: web in `local` shows the popup; emulator: off then on, unsent changes on another device         |
> | **device-safety** (LD) | backup file, app lock                                                                                                                                                                   | `.pocket` backup and restore, the reminder at close, the app lock, `FLAG_SECURE`                                                                                                                                                                               | Emulator: backup, clear data, restore with the phrase; lock at launch and after 5 min                |
> | **cleanup-docs** (LD)  | legacy routes and services, docs                                                                                                                                                        | Removal after the owner's confirmation; 03-features, 04-v1-scope, 02-concepts (late changes derived), patterns (Offline and sync, Web online only, Authentication, Export), 11-platforms, the privacy page text                                                | `pnpm verify`; no import of the old services remains                                                 |
>
> Gate: `pnpm verify --docker` green in a clean worktree. Web E2E as above. Emulator scenarios of [§12](#12-testing). Then the production migration of [§11](#11-migration-of-production-backups-and-rollback) on the owner's word: figures equal to the cent on the phone and the web, the web paired, and a recovery rehearsal on a wiped emulator with the owner's phrase written on paper (a test Pocket, not production).

**Sizes** (as lane counts; Phase 6 is 10 lanes in two waves):

| Option                                                                    | Lanes         | Waves | What the owner gets before Phase 7   | Main risks                                                                                      |
| ------------------------------------------------------------------------- | ------------- | ----- | ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| **A. Everything, LD as the cut line (recommended)**                       | 19 + K        | 4     | all five points                      | the largest phase so far (about twice Phase 6); the web rewiring touches every web screen       |
| **B. E2EE sync always on; the toggle after v1**                           | 16 + K        | 3     | points 1, 2, 4; points 3 and 5 later | local-only users can't exist until then; nothing to rework, the model is in place               |
| **C. Ship v1 first (Phase 7 on today's architecture), all of this after** | 19 + K, later | 4     | nothing before Phase 7               | Phase 7's sync, resilience, security and perf passes audit an architecture about to be replaced |

**Spikes in wave K** (each a decision the orchestrator records):

1. **react-native-quick-crypto** builds on SDK 58 with the dev client and runs the vectors. Fallback: expo-crypto's AES-GCM plus `@noble/hashes` (HKDF) and `@noble/curves` (X25519).
2. **Cold start:** decrypting 10 000 records on a mid-range emulator profile in under 300 ms. If it misses, SQLCipher with plaintext bodies on the phone ([§4.5](#45-encryption-at-rest-on-the-phone)).

**Order with the audit's second half** (the round planned after Phase 6 ships and before Phase 7): one after the other, as phase-sessions.md runs one phase session at a time in the main checkout. Phase 6, then the audit round, then this project, then Phase 7. Only two things start early, in a side worktree, because they write no file the round touches: wave K's two spikes (throwaway code) and its design pass (new mockup files for the owner to approve).

## 14. Draft: the roadmap changes

For the coordinator to apply once the owner approves (not applied here: Phase 6 owns those files now).

1. **§1 Phases at a glance.** Add a row between 6 and 7: _Local-first and E2EE — Lanes 6 in parallel — Each device holds its data, encrypted; Cloud Sync optional; Google sign-in_. Update the goal line ("one API, one Postgres") and the architecture paragraph: figures computed on each device; the server relays ciphertext.
2. **§2.2 Data model.** Add a note that the domain tables become encrypted record kinds and leave the server after the migration (link to this design), and that "no auth for now" ends with this project.
3. **§2.4 Route table.** Mark the domain routes as removed after the migration, and add the routes of [§5.4](#54-the-server-after-the-move).
4. **The new section** (the card of [§13](#13-draft-the-phase-card)) after Phase 6.
5. **Phase 7 card:**
   - **sync-pass:** retargeted to the relay. Never block (unchanged). Conflicts now show _Modifiée ailleurs_. Measure multi-device convergence on the emulator and the web at once, the first sync of a new device with a year of data, and the pull after a 60-day absence.
   - **resilience-pass:** new machines in `states.md`: unlock and key, pairing, sync mode (cloud, local, switching), data home (home, not home, start fresh), the migration's first run, the outbox and cursor, the app lock. Hostile cases add: a key missing with the store present, a pairing expired mid-scan, sync turned off on another device with unsent changes, the clock set to 2030.
   - **security-pass:** the threat model of [§10](#10-threat-model) replaces "End-to-end encryption stays out". The crypto review list; the web's CSP, SRI and static shell; the published build hash; the server metadata and logs; the backups now ciphertext and the plaintext dumps' deletion checked; ANSSI and Play items of [§9.4](#94-compliance); "the open API, accepted" becomes "closed: check every route needs a session". `allowBackup` is already off; the fingerprint lock is no longer _Later_.
   - **perf-pass:** add cold start with 10 000 records (decrypt), the web's first unlock and first sync, memory with five years of data. The `summary`, `bootstrap` and `loadMonthInput` timings go: those routes no longer exist.
   - **a11y-pass:** add the phrase grid, the QR screens (an alternative to scanning: the 12 words), the popup, the lock.
   - **ship:** no migration left by then (done in this project), unless the owner chose option C.
6. **Backlog:** remove _Modifiée ailleurs, puis remplacée par cette version_ (built here). Add passkey PRF as a second way to unlock, sharing a Pocket (still **Never** in 03-features unless the owner changes it), and per-field merging (only if per-record conflicts ever bite).
7. **The Google accounts design and plan:** a note at the top that they are absorbed here: the tenancy lane dropped, the wipe replaced by the migration, the sign-out and session rules changed by [§8.5](#85-signing-out-switching-users-deleting-the-account), the Play Store data safety answers by [§9.4](#94-compliance).
8. **Spec and design** (in cleanup-docs, after the gate): 03-features (E2EE → **In**, Cloud Sync, fingerprint lock → **In** as an option, Log without signal → both apps), 04-v1-scope (offline on both apps; what runs where), patterns.md (Offline and sync: two devices with an outbox each; _Web: online only_ removed; Authentication; Export and the backup file), 11-platforms (the web's local store), 09-content (every new string first).

### What Phase 6 can do now, at no cost to its plan

Phase 6 has written no server code yet (audit [§8](../../audits/2026-12-11-local-first-e2ee.md#8-what-phase-6-adds)). For the coordinator to relay to the Phase 6 session, if the owner agrees:

1. Write the export's JSON and CSV builders as **pure functions in `packages/shared`** taking the dataset (`ExportInput`), with the route only loading and calling them. The builders then move as they are; only the loader changes.
2. Write "which closed months a write touches, and with what kind" (the closed-month log) as a **pure function** beside `lateChange`, called by the service. It becomes the command's rule unchanged.
3. Keep `weekReview` taking `MonthInput` and the next month's (it does), and keep the "which week, and the banner" helper in `packages/shared` (it is).
4. The update dialog's _Tes données restent sur le serveur._ becomes wrong after this project. Either word it neutrally now (_Tes données sont conservées._), or plan the string change here.
5. Keep the plan of making the Phase 6 APK the last one installed by hand (uninstall, then install). That uninstall wipes the phone's data, which is safe only while the server holds everything, so it must happen before this project ships, as Phase 6 has it.

Everything else in Phase 6 (the check-in route, `checkIn.done`, `settings.reminders`, the closed-month table) is cheap and is either reused (the records, the pure functions) or dropped with the old sync. Rewriting Phase 6 around local-first now would cost more than the rework.

## 15. Decisions log

Every decision below was taken on 11 December 2026. The owner asked the builder to answer the open questions critically; [§16](#16-decisions-on-the-open-questions) gives each answer and what changed from the first draft.

| #   | Decision                                                                                                                              | Why                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | Reverse "E2EE: Never" (03-features)                                                                                                   | the owner's request                                                                                |
| 2   | Hand-rolled encrypted record store over the existing stack, not Evolu or PowerSync                                                    | keeps contracts and engine; dumb relay; tiny data; Evolu's relay lacks access control and rotation |
| 3   | Last write wins per record by HLC, the same rule on every device and the server                                                       | matches today's contract; no compaction; enables the conflict note                                 |
| 4   | Deterministic ids for every natural key; materializations at the zero clock                                                           | replaces the unique indexes; deletes beat materializations                                         |
| 5   | Late changes derived; a close freezes `lateChangesIn` (contract addition)                                                             | a stored carry diverges across devices                                                             |
| 6   | Tombstones forever, contents wiped after 30 days                                                                                      | a long-offline device can't resurrect a purged row                                                 |
| 7   | Close and reopen need the device caught up when Cloud Sync is on                                                                      | multi-record writes; today the close is online-only on the phone anyway                            |
| 8   | AES-256-GCM, HKDF, X25519, one `crypto.subtle` path (react-native-quick-crypto on Android)                                            | native on both platforms; non-extractable keys on the web                                          |
| 9   | Random data key, **12-word** recovery phrase (French list, accent-insensitive), QR pairing with an optical secret; no passphrase (Q5) | Google sign-in gives no secret; "no password, ever"; 128 bits is enough for a random secret        |
| 10  | Saving the phrase doesn't block setup; a top-priority Home banner until it is checked (Q7)                                            | onboarding stays fast; the risk window is short and visible                                        |
| 11  | Cloud Sync preselected at setup; _Garder sur ce téléphone_ is the other choice (Q7)                                                   | the biggest risk for a budget is losing the phone, not the server reading ciphertext               |
| 12  | The web needs Cloud Sync (Q6)                                                                                                         | browser storage is a poor only copy                                                                |
| 13  | Turning sync off saves a backup file first, then deletes the server copy; no automatic merge of two datasets (Q8, Q9)                 | one meaning of "off"; a union doubles plans and balances                                           |
| 14  | `allowBackup: false`, encrypted store, an optional app lock, a `.pocket` backup file (Q11, Q12)                                       | point 3's "secured storage"                                                                        |
| 15  | Google sign-in comes into this project; its wipe becomes a migration (Q4)                                                             | sync needs an identity; the data is real now                                                       |
| 16  | Sign-up limited to an allowlist (the owner) until ANSSI answers (Q18)                                                                 | nothing is supplied to anyone else before the declaration question is settled                      |
| 17  | Sequential: Phase 6, the audit round, this project, Phase 7; only wave K's spikes and design pass start early (Q3)                    | one phase session at a time in the main checkout                                                   |
| 18  | No analytics or error tracking added; operational metrics only (Q16)                                                                  | point 4, with nothing leaking past the boundary                                                    |
| 19  | No offsite copy of the server's dumps (Q13)                                                                                           | with Cloud Sync on, every device is a full replica                                                 |

## 16. Decisions on the open questions

Answered on 11 December 2026. The owner asked the builder to decide, critically. Where a first-draft recommendation didn't hold up, the answer says what changed and why, and the body of this design is updated to match.

1. **Staging: A, everything before Phase 7.** v1 has no outside deadline (one user), and Phase 7's sync, resilience, security and perf passes would otherwise audit an architecture about to be replaced. **Changed:** the cut line is two lanes, local-only and device-safety, not the whole of wave LD. cleanup-docs always runs, since leaving the old services and the stale docs in place isn't an option.
2. **Where it sits: an unnumbered phase-sized section between Phase 6 and Phase 7**, with its own phase session, branch `local-first` and plan file. Renumbering would rewrite the Phase 6 docs that hand things to "Phase 7" while Phase 6 is running.
3. **Order: one after the other.** **Changed.** The draft ran waves K–LB beside the audit round. phase-sessions.md runs one phase session at a time in the main checkout, and the memory of past sessions says why: other sessions merge there mid-run. Two phase sessions writing to `packages/shared` at once saves little wall-clock time and adds merge risk. So the order is Phase 6, then the audit round, then this project, then Phase 7. Two things start early in a side worktree, because they touch nothing the round touches: wave K's spikes (throwaway code that only records a decision) and its design pass (new mockup files the owner approves before wave LC).
4. **Google sign-in comes in, and the wipe becomes a migration.** Sync needs an identity, and the owner's data is real now. The accounts plan's tenancy lane is dropped with the domain tables.
5. **Key: a 12-word recovery phrase plus QR pairing, no passphrase.** **Changed** from 24 words. The phrase wraps a random key, so its only job is to be unguessable, and 128 random bits is the standard security level. Twelve words halve what a person types on a new browser, which is the moment the phrase is most used. Two more points the draft missed. The French list has accents, so input is accent-insensitive with completion from the first four letters, and a test checks the list stays unambiguous without accents (else the English list). Passkey PRF stays in the backlog as an extra way to unlock, never the only one.
6. **The web needs Cloud Sync.** Kept. A browser can lose its storage to eviction, a cleared history or a new profile. It mustn't hold anyone's only copy.
7. **Cloud Sync at setup: preselected, and saving the phrase doesn't block.** **Changed** from "ask, no preselection". The realistic way a person loses a budget is a lost or broken phone, not a server reading ciphertext. The safe choice should be the default, with _Garder sur ce téléphone_ one tap away. Forcing the person to write down 12 words before entering a single line would make the first minute the worst one. So the phrase is made at once, and Home's top banner (_Note tes 12 mots de récupération_) stays until it is checked. The owner's own migration checks it on the spot.
8. **Turning Cloud Sync off: a backup file first, then the server copy is deleted.** **Changed:** the draft deleted at once. After this step the home device is the only copy, so the flow saves an encrypted backup file first, preselected, and skipping it takes a deliberate tap. No server-side grace period: "off" means gone, which is also what the privacy page and the Play form will say.
9. **Two datasets: pick one, export the other.** Kept. A union would double every plan line and starting balance, and no automatic rule can tell which is right.
10. **The web remembers the key by default** on one's own computer, with _Ne pas se souvenir_ for a shared one, and revocation from the phone. No idle lock on a remembered browser: the key unwraps without any input, so a lock would only add a click. The browser's own session is the boundary, as it is today.
11. **The fingerprint lock: in, off by default, in the cut-able device-safety lane.** It is cheap, and it is the half of "secured storage" that covers an unlocked phone. It is cut-able because at-rest encryption, the other half, doesn't depend on it.
12. **`allowBackup: false`.** Kept. A Google backup can't restore the Keystore key, so it would restore nothing usable and only add a copy. The `.pocket` file is the backup that works.
13. **The plaintext dumps:** delete them once the migration is confirmed, and keep one `age`-encrypted dump on the owner's Mac for 30 days. **Changed:** no offsite copy of the server's dumps, which the draft left for later. With Cloud Sync on, the phone and the web each hold the whole dataset, so the VPS stops being the only copy. What it alone holds (account rows) a new sign-in rebuilds.
14. **The rollback window: until the first real close on the new store, and at least 14 days.** **Changed** from a fixed date. Décembre closes on 4 janvier 2027 if the project ships before then; otherwise the next close. A close is the most complex write, so it should run once on the new store before the legacy tables go.
15. **No rehearsal on a copy of production.** Kept. The data is a few dozen rows. The live check during the migration (figures equal to the cent) and the rollback cover what a rehearsal on real rows would catch. Production data stays off the dev machine.
16. **Metrics: operational counts only; no PostHog or Sentry.** Kept for this project. **Revisit before the Play listing:** with other people's devices, silent client errors (a failed decrypt, a quarantined record) would go unseen. Error tracking would then need the EU region, scrubbing and a consent check (§9.4).
17. **Relay the Phase 6 tweaks now.** Kept, and narrowed to the five in [§14](#14-draft-the-roadmap-changes): pure export builders, the closed-month rule as a pure function, the update dialog's wording, the helpers in shared, the last manual APK before this ships. Phase 6 shouldn't drop its server routes. The web needs them until this project lands, and `export.json` is the migration's bridge.
18. **ANSSI: sign-up limited to the owner until it is settled.** **Changed.** The draft said "nothing is supplied to anyone else until the Play listing", but the accounts design opens sign-up to any Google account (cap 50), and the APK is public. Opening sign-up would be "supply" before any declaration. So this project ships with `POCKET_SIGNUP_ALLOWLIST` (the owner's address). Opening it waits for ANSSI's answer, and the declaration with the "grand public" classification if needed. That belongs to the Play Store preparation.
19. **A deletion journal: yes.** Kept. The ids of purged accounts, kept by the purge script and re-applied after any restore, so a restored dump can't bring back a deleted account. It is a few lines in the auth-server lane.
