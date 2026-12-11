# Sync engines and E2EE key designs for Pocket (research, 2026-12-11)

Scope: pick a sync approach for Pocket (Next.js 16 web + API, Expo SDK 58 Android with expo-sqlite cache and an op queue, LWW without base version, Postgres/Drizzle on a VPS, integer cents, ~15 tables, a few thousand rows a year). Goals: local-first, optional Cloud Sync, E2EE so the VPS only holds ciphertext, Google sign-in.

Method: web search and page fetches on 2026-12-11. Every claim has a source. "Unverified" means I could not confirm it from a primary source dated 2026.

---

## 1. Comparison table

| Option | Status (Dec 2026) | License | RN/Expo | Web | Self-host server needs | Server sees plaintext? | E2EE | Conflict model | Fit for Pocket |
|---|---|---|---|---|---|---|---|---|---|
| **Evolu** | Evolu 8 released 2026-09-01; local-first part "not yet for a general audience" | MIT | Own SQLite via JSI since @evolu/react-native 16.2 (27 Oct); expo-sqlite dropped | SQLite WASM in a worker (OPFS: unverified for v8) | Node relay (`@evolu/relay`, Docker `evoluhq/relay`), SQLite storage | No: OwnerId, timestamps, NodeId, padded sizes, IPs | Native, by default (owner secret, 24 words) | LWW per column with HLC-style timestamps (from older docs) | Closest off-the-shelf match, but replaces your Drizzle data layer and is pre-GA |
| **PowerSync** | Active; service moved FSL to Apache 2.0 on 2026-11-03 | Apache 2.0 (service and SDKs) | Yes (RN SDK; OP-SQLite for encryption at rest) | Yes (wa-sqlite, SQLite3MultipleCiphers) | PowerSync service (Docker) + bucket storage DB (MongoDB or Postgres) + your Postgres | Yes, by design (replicates Postgres) | DIY only: sync ciphertext columns, decrypt into local tables (demo repo) | Server-authoritative: client uploads via your API, server state wins | Poor with E2EE: you pay for its server logic and then hide data from it |
| **ElectricSQL** | 1.0 since March 2025; focus on TanStack DB (0.6, March 2026) | Apache 2.0 (unverified for 2026) | Read path only; writes are yours | Yes | Electric service + Postgres | Yes | None | Read-path sync of Postgres "shapes"; no write path | Poor |
| **Replicache** | Maintenance mode, open-sourced, no new features | Open (see repo) | Community expo-sqlite adapter | Yes | Your own push/pull endpoints | Your choice (you write the server) | DIY | Server-authoritative rebase (mutators replayed on server) | Pattern worth reading; product is frozen |
| **Zero (Rocicorp)** | 1.0 (2026; InfoQ dates June 2026) | Unverified | Yes (expo-sqlite / op-sqlite kv store) | Yes (IndexedDB) | zero-cache + Postgres (logical replication) | Yes (queries run on server) | Not compatible (server evaluates queries/permissions) | Server-authoritative rebase | Poor with E2EE |
| **Triplit** | Joined Supabase (Oct 2025); activity slowed, triplit.dev parked (third-party report) | AGPL-3.0 | "Any JS env" incl. RN, no first-class RN binding | Yes | Node server | Yes | None | Server-authoritative, attribute-level | No (stalled) |
| **Jazz 2** | 2.0.0-beta.0 (22 Nov 2026); relational rewrite; Jazz Cloud deprecated for new apps | MIT (OSS tier) | Yes (`jazz-rn`) | SQLite on IndexedDB | Your backend imports Jazz, SQLite storage | Backend "sees every todo" with backend authority; E2EE mentioned but undocumented | Unclear in 2.0 (Classic had E2EE groups) | Not documented (mergeable text, branches) | No: beta, big rewrite, E2EE story unclear |
| **Automerge 3** | 3.0 July 2025; automerge-repo 2.x | MIT | No official RN package | Yes (WASM) | automerge-repo sync server (Node) | Yes in stock repo; E2EE via Beelay/Subduction (pre-alpha) or secsync | Not native | JSON CRDT | Overkill for relational rows; RN weak |
| **Yjs / y-sweet** | Yjs active; y-sweet last release 0.8.2 (Feb 2025); Jamsocket joined Modal | MIT | Works (pure JS) | Yes | y-sweet (Rust) or y-websocket | Yes unless wrapped (secsync) | Via secsync | Sequence/map CRDT | Doc-oriented, not tables |
| **Loro** | 1.x active (loro-crdt 1.14.x) | MIT | WASM; RN unverified | Yes | None built-in (you add a relay) | Your choice | DIY (relay pattern) | Rich CRDTs incl. movable tree | Overkill |
| **Hand-rolled encrypted op log** | n/a | yours | Uses current expo-sqlite + op queue | Uses current web storage (needs local DB on web) | One Postgres table in the existing Next.js API | No (ids, device id, HLC/seq, sizes only) | Native by design | LWW per field with HLC (Actual design) | Best fit (see section 5) |

---

## 2. Option details

### 2.1 Evolu

- Evolu 8 was published 2026-09-01, with updates on 2026-11-14 (passkey-backed local auth) and 2026-11-18 (Evolu 7 data migration). It has two parts: Evolu Library and "Evolu local-first". The authors say local-first will get a separate announcement once the developer experience is complete, and is not yet recommended for a general audience; the core has run in production in a custom Trezor Suite integration. Source: https://www.evolu.dev/blog/evolu-8-is-released
- Relays are "blind and replaceable": they store and forward encrypted changes without knowing the schema; apps can use several relays. Whole-Owner deletion is planned, not done. Same source.
- Schema: versionless, append-only. Changes for unknown tables or columns go to an encrypted quarantine table, keep syncing, and apply once a compatible schema is installed. Same source. (Worth copying in a hand-rolled design.)
- React Native: @evolu/react-native 16.2.0 (27 Oct, year not printed on the page; context says 2026) replaced expo-sqlite with Evolu's own SQLite, compiled natively through a JSI module, and supports apps without Expo. Needs a native rebuild; do not ship as an OTA update to older builds. https://github.com/evoluhq/evolu/releases/tag/%40evolu/react-native%4016.2.0
- A downstream app's PR (opened 2026-11-02) says Evolu 8.26 / RN 16.2 ship their own native SQLite with BearSSL encryption that can open SQLCipher databases; it adds about 0.7 to 1.2 MB per architecture. https://github.com/finitoapp/finito/pull/193 (third party; device testing not done at the time).
- Relay: `@evolu/relay` npm package or `evoluhq/relay` Docker image, Node.js, WebSockets, SQLite. No built-in access control: anyone who knows an OwnerId can download that owner's ciphertext; writes need the owner's write key, which cannot be rotated or revoked yet; first writer registers the write key (squatting risk). Per-owner quota via `EVOLU_RELAY_MAX_OWNER_BYTES`. https://www.evolu.dev/docs/relay
- What the relay sees: OwnerId, timestamps, NodeId (links owners written in one session), padded sizes (PADMÉ), IP addresses. Changes are encrypted with a 256-bit symmetric key; local databases with AES-256. Owner secret is 32 random bytes shown as a 24-word mnemonic (12-word, BIP-39 or SLIP-39 also possible). Passkeys protect only the device-database key (`DeviceSecret`), not the owner secret. https://www.evolu.dev/docs/privacy
- Protocol: range-based set reconciliation (Negentropy-like) over binary messages; timestamps = millis + counter + NodeId; an error name points to XChaCha20-Poly1305. https://www.evolu.dev/docs/api-reference/common/local-first/Protocol
- Conflict model: earlier docs say the only CRDT mutation is last-write-wins, messages carry table/row/column/value/timestamp, based on James Long's "CRDTs for Mortals". https://evolu.vercel.app/docs/how-evolu-works (older docs mirror; current docs do not restate it: treat per-column LWW in v8 as likely but unverified).
- License MIT, ~1.9k stars. https://github.com/evoluhq/evolu
- Fit: very close to what Pocket wants (SQLite, E2EE by default, blind relay, LWW per column). Costs: replaces the Drizzle/Postgres data model on clients with Evolu's schema and query layer; the Next.js server can no longer read data; pre-GA APIs; relay auth is your job (put it behind your Google-authenticated API or a reverse proxy); Expo SDK 58 compatibility of the JSI module: unverified (needs a dev build, not Expo Go).

### 2.2 PowerSync

- Docs: TLS in transit; client DB can be encrypted at rest (RN/Expo via OP-SQLite + SQLCipher; Web via SQLite3MultipleCiphers, ChaCha20 default). For E2EE "the encrypted data can be synced using PowerSync", decrypted either in memory or into local-only tables via raw SQLite tables. https://docs.powersync.com/client-sdks/advanced/data-encryption
- E2EE reference: community demo with PBKDF2 password provider and WebAuthn PRF passkey provider wrapping DEKs; ciphertext opaque to the backend; local decrypted mirrors; CC0. https://github.com/powersync-community/react-supabase-chat-e2ee
- License: PowerSync Service moved from FSL to Apache 2.0 on 2026-11-03; client SDKs always Apache 2.0; an Enterprise self-hosted edition keeps some closed features. https://powersync.com/blog/moving-the-powersync-service-to-apache , https://powersync.com/legal/licensing-terms
- Self-hosting: service container plus a separate bucket-storage DB (MongoDB replica set or Postgres); dev sizing 1 vCPU/512 MiB for the service + MongoDB 1 vCPU/2 GiB; compose demos include Postgres bucket storage. https://docs.powersync.com/maintenance-ops/self-hosting/deployment-architecture , https://github.com/powersync-ja/self-host-demo
- Conflict model: server-authoritative. Clients upload a CRUD queue through your backend; the server's Postgres state is what syncs back (general PowerSync architecture; no single page fetched for this claim, treat as background).
- Fit with E2EE: weak. Its value is filtering plaintext Postgres rows into per-user buckets; with E2EE every synced column is a ciphertext blob, so you keep the heavy service (and Mongo/Postgres bucket storage) for what is a per-user blob relay.

### 2.3 ElectricSQL

- Electric "does not do write-path sync"; it syncs Postgres to clients and the writes are yours (online writes, optimistic state, or through-the-database with a local change log). https://electric.ax/docs/sync/guides/writes.md
- 1.0 in March 2025; recent work is TanStack DB (0.6 on 2026-03-25, persistence and includes). https://electric.ax/blog/2025/03/17/electricsql-1.0-released , https://electric-sql.com/blog/2026/03/25/tanstack-db-0.6-app-ready-with-persistence-and-includes
- Server reads plaintext Postgres; no E2EE. Not a fit.

### 2.4 Replicache / Zero

- Replicache: open-sourced, free, in maintenance mode; Rocicorp's focus is Zero. https://replicache.dev/ , https://github.com/rocicorp/replicache/releases
- Zero 1.0: "very minor update to 0.26.2", symbolic bump, API now supported. https://zero.rocicorp.dev/docs/release-notes/1.0 ; InfoQ dates it June 2026: https://www.infoq.com/news/2026/06/zero-version-1/ (another source says March 2026: conflicting, unverified).
- React Native/Expo: built-in support with a kvStore (expo-sqlite on native, IndexedDB on web); needs a crypto polyfill. https://zero.rocicorp.dev/docs/react-native
- Zero runs queries and permissions on zero-cache over Postgres plaintext, so E2EE removes its purpose. Not a fit. The Replicache "server-authoritative rebase" pattern (client mutators replayed on the server) does not work with E2EE either because the server cannot run mutators on ciphertext.

### 2.5 Triplit

- Joined Supabase on 2025-10-08. https://supabase.com/blog/triplit-joins-supabase
- AGPL-3.0, no releases listed on GitHub; server enforces authorization (sees plaintext). https://github.com/aspen-cloud/triplit
- Third-party 2026 guide: Supabase not integrating Triplit, triplit.dev parked. https://www.buildmvpfast.com/blog/local-first-software-saas-rxdb-pouchdb-sync-2026 (unverified). Not a fit.

### 2.6 Jazz

- Jazz 2.0 is a relational rewrite (tables, blobs, streams), beta. Classic Jazz (CoValues, Groups) is "a different API". RN supported via `jazz-rn`; web local-first client uses SQLite on IndexedDB; self-hostable (your backend imports Jazz). Licenses: MIT OSS tier, source-available Pro. https://jazz.tools
- 2.0.0-beta.0 released 22 Nov (2026 by context); Jazz Cloud deprecated for new apps; Rust/Swift/Kotlin/Go clients still experimental. https://github.com/garden-co/jazz/releases/tag/v2.0.0-beta.0
- Docs: backend calls run "with backend authority" and see all rows; permissions declared in `schema.ts` and enforced by the backend. E2EE is mentioned once but not documented. https://jazz.tools/docs
- Classic Jazz used BLAKE3, XSalsa20, Ed25519 with group read-key rotation. https://classic.jazz.tools/docs/react/reference/faq
- Fit: no. Jazz 2's E2EE model is unverified, and Classic is a superseded API.

### 2.7 Automerge, Yjs, Loro

- Automerge 3.0 (2025-07-14) cut memory sharply; automerge-repo 2.0 (May 2025). No official RN package; only a tiny third-party UniFFI binding. https://automerge.org/blog/automerge-3/ , https://automerge.org/blog/automerge-repo-2/ , https://socket.dev/npm/package/react-native-automerge-generated
- y-sweet: MIT, last listed release 0.8.2 (2025-02-05); Jamsocket joined Modal Labs. https://lib.rs/crates/y-sweet , https://jamsocket.xyz/blog/y-sweet-offline-support
- Loro: 1.x stable format; loro-crdt 1.14.1 latest changelog seen. https://loro.dev/blog/v1.0 , https://unpkg.com/loro-crdt@1.14.1/CHANGELOG.md . Loro's post "CRDTs are not enough" describes the server as a relay over an append-only log and says E2EE needs an append-CAS primitive (page returned 403 to me; summary from search only). https://loro.dev/blog/crdt-is-not-enough
- Fit: these are document CRDTs. Pocket's data is relational rows where per-field LWW is enough; a doc CRDT adds size and complexity (and RN friction) for no benefit.

---

## 3. Actual Budget's sync design (closest comparable app)

Design (from James Long, Actual's creator):
- Two CRDTs: a grow-only set of all messages and a LWW map holding values; updates at field level, not row level. Each message = (dataset/table, row, column, value, timestamp). https://jlongster.com/using-crdts-in-the-wild
- Hybrid logical clock timestamps, string-comparable, ordered by time, then counter, then node id. Same source; slides: https://archive.jlongster.com/s/dotjs-crdt-slides.pdf
- Merkle trie (ternary, keys = base-3 minute timestamps) to find where two replicas diverge; the server is minimal: one sync endpoint that stores unseen messages and returns new ones. https://jlongster.com/using-crdts-in-the-wild , https://dev.to/dimfeld/reading-the-crdts-for-mortals-example-code-2pb
- Current server: `/sync` takes protobuf (fileId, groupId, keyId, since, messages) and returns new messages plus the merkle trie as JSON. https://raw.githubusercontent.com/actualbudget/actual/master/packages/sync-server/src/app-sync.ts

E2EE key handling:
- Optional; "Before your data leaves your device, it is encrypted using keys only you have." Encryption password should differ from the server login password. Each device enters it once when downloading the file. https://actualbudget.org/docs/getting-started/sync/
- Crypto: PBKDF2-SHA512 to a 256-bit AES-GCM key; 12-byte random IV per message; 16-byte tag stored in message meta; key id in meta. https://raw.githubusercontent.com/actualbudget/actual/master/packages/loot-core/src/server/encryption/encryption-internals.ts , https://raw.githubusercontent.com/actualbudget/actual/master/packages/loot-core/src/server/encryption/index.ts
- Server stores per file: `encryptKeyId`, `encryptSalt`, `encryptTest` (a test ciphertext so a device can check the password). `/user-get-key` returns them; `/user-create-key` sets them (owner or admin only). Same app-sync.ts source.
- Iterations: historically 10,000. PR #9792 (merged 2026-12-03, ships in 27.1.0, i.e. not released yet on 2026-12-11) raises new keys to 220,000 and stores the KDF settings with the key on the server; old keys keep 10,000 and get a "Generate new key" warning from 27.2.0. Regenerating logs out all devices. https://github.com/actualbudget/actual/pull/9792

Known limitations (all from https://actualbudget.org/docs/getting-started/sync/ unless noted):
- Lost password + no local copy = data lost; no recovery path.
- Changing/resetting the key = a sync reset: server sync data cleared, one device becomes authoritative, other devices' unsynced changes revert, they must re-download.
- E2EE cannot be turned off (one-way).
- Local data on device is not encrypted (recommend disk encryption).
- Bank sync tokens are outside E2EE (readable by the server admin); clarified in 26.5.0. https://actualbudget.org/blog/release-26.5.0
- Concurrent editing "should work unless the edits conflict"; the docs advise against simultaneous use. "Your data is out of sync" is a known failure mode fixed by sync reset.
- A password-derived key with no wrapping means a password change is a full re-key (no DEK/KEK split). The 10k-iteration default was weak until the 27.1 change.
- Opinion: Pocket should copy the message model (field-level LWW + HLC + dumb server) but not the key model (use a random DEK wrapped by several KEKs instead, see section 4).

---

## 4. Key management in other E2EE apps

| App | Root secret | Recovery | New device | OAuth/SSO with no secret | Passkey PRF |
|---|---|---|---|---|---|
| Standard Notes | Password: Argon2id (64 MiB, 5 iter, 512-bit out); first half = masterKey (local), second half = serverPassword (sent to server). Random items keys wrapped by masterKey; XChaCha20-Poly1305 per item with per-item key. Password change re-wraps only items keys. https://standardnotes.com/help/security/encryption | No official recovery (none found) | Log in with password | n/a | not found |
| Bitwarden | Master password KDF wraps a user symmetric key | Admin/account recovery for orgs | "Trusted devices": per-device key; new device approved from an existing device or by an admin. https://bitwarden.com/help/about-trusted-devices.md | SSO + trusted devices or Key Connector (self-hosted key server). https://bitwarden.com/help/sso-decryption-options/ | Ships: PRF key (passkey secret + Bitwarden salt) decrypts a PRF private key, which decrypts the user symmetric key; needs PRF-capable browser+authenticator. https://bitwarden.com/help/login-with-passkeys/ ; Windows Hello / Touch ID unlock Nov 2026: https://www.helpnetsecurity.com/2026/11/19/bitwarden-windows-macos-passkeys-integration/ |
| Proton Pass | User key (asymmetric) unlocked by bcrypt(password, salt); random 32-byte vault keys encrypted with user key; random item keys encrypted with vault key. https://proton.me/blog/proton-pass-security-model | Recovery phrase covers both password reset and data decryption; single-use. https://proton.me/support/set-account-recovery-methods | Signed-in session reset, QR sign-in transfer | Google sign-in: not found (unverified) | Passkeys stored, not used as root key (not found) |
| Ente | Random masterKey; password → Argon2 KEK wraps it; recoveryKey also wraps it (stored on server); libsodium secretbox; password change needs no re-encryption. Cure53 audited. https://ente.com/architecture/ , https://cure53.de/audit-report_ente-crypto.pdf | 24-word recovery key. https://community.ente.io/help/locker/faq/security | Password | n/a | Passkeys used as 2FA (not as key; unverified) |
| Anytype | Keys generated on device; recovery phrase; two encryption layers so backup nodes can't read changes. https://doc.anytype.io/anytype-docs/advanced/data-and-security/how-we-keep-your-data-safe | Phrase only; lost phrase = lost data | Enter phrase | none | none |
| Obsidian Sync | scrypt(password, per-vault salt) → base key → HKDF → AES-256-GCM key; separate from account password. https://obsidian.md/blog/verify-obsidian-sync-encryption/ | None. Metadata (device, time, path mapping) not E2EE. https://obsidian.md/help/sync/security | Re-enter vault password | Account login is separate from vault password | none |
| Signal Secure Backups | 64-char recovery key generated on device, never sent to Signal. https://signal.org/blog/introducing-secure-backups/ | Key only; lost key = lost backup. https://support.signal.org/hc/en-us/articles/9708267671322-Signal-Secure-Backup | Restore with key | n/a | none |
| WhatsApp backups | 256-bit key on device; registered in HSM Backup Key Vault via OPAQUE; attempt limits. https://engineering.fb.com/2021/09/10/security/whatsapp-e2ee-backups/ ; HSM fleet update May 2026: https://engineering.fb.com/2026/05/01/security/meta-strengthening-end-to-end-encrypted-backups/ | Password or 64-digit key | Restore | n/a | Ships passkey-encrypted backups (Oct 2025). https://about.fb.com/news/2025/10/making-it-easier-to-encrypt-whatsapp-chat-backups/ (binding of passkey to key: unverified) |

Passkey PRF notes:
- Support (Aug 2026 snapshot): Android Google Password Manager: all passkeys support PRF in Chrome/Edge/Samsung Internet; iCloud Keychain on macOS 15+/iOS; Windows Hello only after the Feb 2026 Windows 11 update. https://www.corbado.com/blog/passkeys-prf-webauthn
- Android native: Credential Manager with WebAuthn JSON `extensions.prf` works with Google Password Manager, but the RP ID must publish `assetlinks.json`. https://github.com/host39/rsauth/issues/10 . No React Native PRF library verified; expect a small native module (unverified).
- Warning from WebAuthn L3 co-editor Tim Cappalli (2026-02-28, updated 2026-08-05): passkeys are replaceable but PRF-derived keys are not; credential managers don't show that a passkey holds an encryption key; use envelope encryption (random DEK, one HKDF-derived KEK per authenticator, several wrapped DEK copies), never raw PRF output, never one authenticator only. https://lilting.ch/en/articles/passkeys-prf-extension-encryption-risk
- Developer guide: https://developers.yubico.com/WebAuthn/Concepts/PRF_Extension/Developers_Guide_to_PRF.html

Takeaway for Google sign-in: Google OAuth proves identity but yields no secret, so (like Bitwarden SSO) the data key must come from elsewhere. Pattern to copy:
1. Random 256-bit DEK ("account data key") generated on the first device.
2. Wrapped copies stored on the server (ciphertext only): (a) recovery key, shown once as words or a QR/printable sheet (Ente/Signal/Proton); (b) optional passkey PRF KEK per passkey (Bitwarden, with Cappalli's rules); (c) optional passphrase KEK with Argon2id (Standard Notes parameters as a floor).
3. Per-device: the DEK cached in Android Keystore-protected storage (native) and a non-extractable WebCrypto key in IndexedDB (web).
4. New device: approve from an existing device (Bitwarden trusted devices): new device shows an ephemeral public key as QR; the old device wraps the DEK to it via the server. Fallback: recovery key or passkey.
5. Couple sharing: wrap the same DEK to the partner's device key (Proton vault-key pattern); removing a partner means rotating the DEK and re-encrypting a snapshot.

---

## 5. Hand-rolled encrypted op log ("dumb server")

Pattern: each op is an encrypted blob plus plaintext metadata (op id, device id, HLC, server sequence); the server is an append-only relay with per-device cursors; clients merge; periodic encrypted snapshots compact the log.

Sources describing it:
- Kleppmann et al., "Local-first software" (2019): servers can hold only ciphertext. https://martin.kleppmann.com/papers/local-first.pdf ; research update: "servers ... only ever handle encrypted data that they cannot decrypt". https://martin.kleppmann.com/2019/10/30/research-update.html
- Kleppmann et al., "From Secure Messaging to Secure Collaboration" (2018): malicious server threats, integrity. https://martin.kleppmann.com/papers/secure-collaboration-spw18.pdf
- Snapdoc (PETS 2019): authenticated snapshots with history privacy. https://martin.kleppmann.com/papers/snapdoc-pets19.pdf
- secsync (Nik Graf, NLnet funded, Apache-2.0, beta): document = active snapshot + ordered updates referencing it; AEAD per snapshot/update; Ed25519 signatures; goals include stopping the server from omitting/replaying; inspired by Snapdoc. https://deploy-preview-115--secsync.netlify.app/docs/architecture-design , https://nlnet.nl/project/Naisho/ , https://speakerdeck.com/nikgraf/secsync-utility-to-persit-and-relay-end-to-end-encrypted-crdts
- Ink & Switch Keyhive/Beelay: Beelay syncs E2EE payloads a server can't decrypt; sedimentree lets a ciphertext-only server compact history via hash-chosen chunk boundaries; BeeKEM group key agreement; pre-alpha (Mar 2025), unaudited; notebook entries through Nov 2026. https://www.inkandswitch.com/keyhive/notebook/ , https://github.com/inkandswitch/keyhive (README names Subduction as Beelay's successor)
- James Long / Actual: dumb server + HLC + field LWW + merkle trie. https://jlongster.com/using-crdts-in-the-wild
- Loro, "CRDTs are not enough": relay over append-only log; E2EE needs append-CAS. https://loro.dev/blog/crdt-is-not-enough (search summary only)
- Metadata caveat (timing reveals routine even with ciphertext): https://github.com/Wombat164/vitai/issues/106

Sketch for Pocket (opinion, not sourced):
- Server (existing Next.js API + Postgres): `sync_ops(account_id, seq bigserial, op_id uuid unique, device_id, hlc text, key_id, nonce, ciphertext bytea, created_at)`; `sync_snapshots(account_id, upto_seq, key_id, ciphertext)`; `sync_devices(account_id, device_id, cursor_seq, public_key)`; `wrapped_keys(account_id, kind, key_id, ciphertext, kdf_params)`. Endpoints: push ops (idempotent on op_id), pull ops since seq, put/get snapshot, key-wrap CRUD. Google sign-in gates all of it. Rate limits and quotas per account.
- Op payload (encrypted, XChaCha20-Poly1305 or AES-256-GCM, AAD = account_id + op_id + device_id + hlc + key_id): `{table, rowId, field, value(cents as integer), schemaVersion}` or a small batch. Merge: per-field LWW by HLC, tie-break device id (Actual's rule). Deletes as tombstone fields.
- Pocket's current op queue already pushes ops with LWW and no base version, so the change is: add HLC + device id, encrypt the payload, make the server store instead of apply, and make every client (web included) apply ops into its local DB.
- Compaction: a device uploads an encrypted snapshot of the full state (a few thousand rows: well under a few MB) with `upto_seq`; server drops ops at or below the lowest device cursor once a snapshot covers them; new devices load snapshot then tail.
- Migrations: ops carry schemaVersion; unknown fields kept in a local quarantine table and applied after upgrade (Evolu's approach); never rename fields, add new ones.
- Server loses: server-side queries, reminders computed from data, SSR of user data, admin debugging. Anything the server must do (e.g., push reminders) has to be driven by the device or by deliberately unencrypted minimal metadata.
- Invariants (closed months, budget totals) become client-side rules; with LWW, two devices can each make a valid edit that is jointly odd. Low risk for one or two people; surface "changed on other device" in the UI.

---

## 6. Things I could not verify

- Evolu v8 per-column LWW wording on current docs; Evolu web OPFS details; Evolu RN 16.2 with Expo SDK 58 (dev build) and Expo Go.
- Zero 1.0 exact date (June vs March 2026) and license.
- Jazz 2 E2EE design.
- Triplit 2026 maintenance (only third-party reports).
- ElectricSQL license and any 2026 write-path changes.
- Proton support for Google sign-in.
- How WhatsApp binds passkeys to the backup key.
- A maintained React Native library for WebAuthn PRF on Android.
- Loro post content (403 on fetch).
