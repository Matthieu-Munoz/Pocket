# Pocket local-first + E2EE: crypto and storage building blocks (research, 2026-12-11)

Scope: Next.js 16 web app, Expo SDK 58 Android app (RN 0.88, New Architecture, Hermes, expo-sqlite), self-hosted Postgres that should hold only ciphertext. Web research only; no code was written.

Legend: **unverified** = I could not confirm the claim for late 2026 from a primary source. Package versions come from the npm registry (queried 2026-12-11, `https://registry.npmjs.org/<pkg>`).

---

## 0. Package versions (npm registry, 2026-12-11)

| Package                        | Latest                         | Published                                                     |
| ------------------------------ | ------------------------------ | ------------------------------------------------------------- |
| react-native-quick-crypto      | 1.1.10 (`next`: 2.0.0-alpha.1) | 2026-11-17                                                    |
| react-native-libsodium         | 1.7.0                          | 2026-02-09                                                    |
| libsodium-wrappers / -sumo     | 0.8.4                          | 2026-04-19                                                    |
| @noble/ciphers                 | 2.5.0                          | 2026-12-08                                                    |
| @noble/hashes                  | 2.5.0                          | 2026-12-06                                                    |
| @scure/bip39                   | 2.5.0                          | 2026-12-09                                                    |
| expo-crypto                    | 58.0.9                         | 2026-11-26                                                    |
| expo-sqlite                    | 58.0.18                        | 2026-11-17                                                    |
| expo-secure-store              | 58.0.4                         | 2026-12-08                                                    |
| expo-local-authentication      | 58.0.3                         | 2026-11-11                                                    |
| @op-engineering/op-sqlite      | 19.0.7                         | 2026-12-03                                                    |
| @sqlite.org/sqlite-wasm        | 3.55.0-build1                  | 2026-12-09                                                    |
| wa-sqlite (npm)                | 1.0.0                          | 2024-01-05 (use GitHub / `expo/wa-sqlite` fork; npm is stale) |
| @electric-sql/pglite           | 0.6.3                          | 2026-12-08                                                    |
| hash-wasm                      | 4.13.0                         | 2026-11-07                                                    |
| argon2-browser                 | 1.18.0                         | 2021-06-05 (unmaintained)                                     |
| react-native-passkey           | 3.7.1                          | 2026-12-04                                                    |
| react-native-passkeys          | 0.4.2                          | 2026-08-05                                                    |
| react-native-get-random-values | 2.1.0                          | 2026-10-28                                                    |

Expo SDK 58 shipped 2026-10-15 with React Native 0.88 (https://expo.dev/changelog/sdk-58). SDK 55+ runs only on the New Architecture (https://docs.expo.dev/guides/new-architecture/).

---

## 1. Crypto libraries on Expo SDK 58 / React Native

### 1.1 react-native-quick-crypto (Margelo), "RNQC"

- Latest 1.1.10 (2026-11-17); 2.0.0-alpha exists. The 1.x line is a rewrite on OpenSSL 3.6+, New Architecture, Bridgeless and Nitro Modules (https://www.npmjs.com/package/react-native-quick-crypto).
- `subtle` supports (https://margelo.github.io/react-native-quick-crypto/docs/api/subtle):
  - encrypt/decrypt: AES-CTR, AES-CBC, **AES-GCM**, AES-OCB, **ChaCha20-Poly1305**, RSA-OAEP
  - deriveBits/deriveKey: **PBKDF2, HKDF, Argon2d/i/id**, ECDH, **X25519**, X448
  - sign/verify: ECDSA, **Ed25519**, Ed448, HMAC, ML-DSA, SLH-DSA, RSA-PSS
  - import/export: raw, raw-secret, raw-public, raw-seed, pkcs8, spki, jwk
  - ChaCha20-Poly1305 and Argon2 follow the WICG "Modern Algorithms in WebCrypto" draft (https://wicg.github.io/webcrypto-modern-algos/), so the same `crypto.subtle` call shape works on web _where the browser implements them_ (see section 2).
- Argon2 also has a Node-style API: `argon2('argon2id', {pass, salt, memoryCost (KiB), timeCost, parallelism, hashLength}, cb)` and `argon2Sync` (blocks JS thread) (https://crypto.margelo.com/docs/api/argon2).
- Expo: add `"react-native-quick-crypto"` to `plugins` (optional `sodiumEnabled: true` bundles libsodium), then `npx expo prebuild`. **Not available in Expo Go**: needs a dev client. Peer deps `react-native-nitro-modules` (>= 0.36 for RN 0.88+) and `react-native-quick-base64`. `QuickCrypto.install()` polyfills `global.crypto` and `global.Buffer` (https://crypto.margelo.com/docs/introduction/quick-start).
- Speed (vendor benchmark, iPhone 15 Pro, ops/s): scrypt about 600x faster than @noble/hashes, PBKDF2 36-52x, AES-256-GCM 1 MB: 177 ops/s vs 1.32 for @noble (134x) (https://crypto.margelo.com/docs/introduction/comparison). Parameters of the scrypt run aren't given. No Argon2 benchmark published.
- An old issue saying `generateKey("AES-GCM")` was unsupported (https://github.com/margelo/react-native-quick-crypto/issues/569) is outdated for 1.x.

### 1.2 react-native-libsodium (Serenity)

- 1.7.0 (2026-02). Mirrors the `libsodium-wrappers` API, **a subset**: `crypto_aead_xchacha20poly1305_ietf_*`, `crypto_secretbox_*`, `crypto_box_*` (incl. seal), `crypto_sign_*`, `crypto_kdf_*`, `crypto_generichash`, `crypto_pwhash` (on web only with the sumo build via `loadSumoVersion()`), an unstable HKDF-SHA256, base64/hex helpers (https://github.com/serenity-kit/react-native-libsodium).
- Expo: config plugin `["react-native-libsodium", {}]`; works with dev client, not Expo Go. On web it re-exports `libsodium-wrappers` (await `ready`). Example app: RN 0.83, minSdk 24, New Architecture (same README).
- Good fit if you want **XChaCha20-Poly1305 + Argon2id (crypto_pwhash) with one API on both web and Android**.

### 1.3 libsodium-wrappers(-sumo) on web

- 0.8.4 (2026-04). WASM/asm.js build of libsodium; `crypto_pwhash` (Argon2id) only in `-sumo`. Ente uses libsodium `crypto_pwhash` for its key-encryption key (https://ente.com/architecture/).

### 1.4 @noble/ciphers + @noble/hashes (pure JS)

- @noble/ciphers: **Cure53 audit, Sept 2024, v1.0.0, scope "everything"**; AI-assisted self-audits since Apr 2026. Has `xchacha20poly1305` (24-byte nonce), `gcm` (AES-GCM), `gcmsiv`; `managedNonce()` prepends a random nonce. Benchmark (Apple M5, V8): xchacha20poly1305 531 MiB/s, aes-gcm-256 221 MiB/s at 1 MB. Needs a `crypto.getRandomValues` polyfill on RN (https://github.com/paulmillr/noble-ciphers).
- @noble/hashes: Cure53 audit Jan 2022 (v1.0.0). **Argon2 is explicitly NOT audited**; scrypt, pbkdf2, hkdf are. README: Argon2 "can't be fast in JS" (no fast 64-bit ints), native about 5x faster, so prefer scrypt in JS. Benchmarks (desktop V8): argon2id t=1 m=128MB 146 ms; scrypt N=2^19 r=8 621 ms; pbkdf2-sha256 c=2^18 113 ms (https://github.com/paulmillr/noble-hashes).
- **Hermes**: no JIT, so pure-JS crypto is far slower than the V8 numbers above. RNQC's own table shows @noble AES-GCM at about 1.3 MB/s on an iPhone 15 Pro (Hermes) (https://crypto.margelo.com/docs/introduction/comparison). Fine for small records (budget rows are tiny), too slow for memory-hard KDFs. **No published Hermes Argon2id/scrypt benchmark on mid-range Android: unverified.**

### 1.5 expo-crypto (SDK 58: 58.0.9)

- `digest`, `digestStringAsync` (SHA-1/256/384/512 everywhere; MD5 native only), `getRandomBytes` (0..1024 bytes; **sync version falls back to `Math.random` in development** for RN Debugger), `getRandomBytesAsync`, `getRandomValues`, `randomUUID` (https://docs.expo.dev/versions/v58.0.0/sdk/crypto/).
- **AES-GCM since SDK 55** (changelog: https://expo.dev/changelog/sdk-55; PR: https://github.com/expo/expo/pull/41249): `aesEncryptAsync(plaintext, key, {additionalData, nonce: {length}|{bytes}, tagLength})`, `aesDecryptAsync`, `AESEncryptionKey.generate(256)/import(bytes|hex|base64)/bytes()/encoded()`, `AESSealedData.combined()` = **IV || ciphertext || tag** (12-byte IV, 16-byte tag defaults), `fromCombined`, `fromParts(iv, ciphertextWithTag)`. Android, iOS, Web; included in Expo Go. AES-192 not on web.
- **No PBKDF2, HKDF, Argon2, X25519 or Ed25519** in expo-crypto (none documented). So expo-crypto alone can't do password-based key derivation.
- Answer to "is there an expo-native AES-GCM in SDK 55-58?": **yes, expo-crypto since SDK 55**, raw keys only, no KDF. SDK 58 changelog lists no expo-crypto changes.
- Interop with WebCrypto: WebCrypto `encrypt` returns ciphertext||tag; prepend the 12-byte IV and you have expo-crypto's `combined` layout (derived from both docs; test vectors recommended).

### 1.6 Argon2id performance, mid-range Android

- No benchmark found for pure-JS vs native Argon2id at 64 MiB on a mid-range Android phone (**unverified**).
- Indications: noble says native is about 5x faster than JS on V8 (and Hermes is slower than V8); an altcha RN README reports Argon2id m=32 MiB t=2 at **5.0 s single-worker on Android** (implementation details unclear) (https://raw.githubusercontent.com/altcha-org/altcha-react-native/main/README.md). Desktop native m=64 MiB t=3 p=4 about 135 ms (https://guptadeepak.com/the-complete-guide-to-password-hashing-argon2-vs-bcrypt-vs-scrypt-vs-pbkdf2-2026/).
- Conclusion: do Argon2id **natively** on Android (RNQC `subtle`/`argon2`, or react-native-libsodium `crypto_pwhash`), never in pure JS on Hermes. Benchmark on a real low/mid device before fixing parameters.

---

## 2. WebCrypto on the web (2026)

- **AES-GCM, HKDF, PBKDF2**: in all browsers for years (MDN SubtleCrypto). Secure context required.
- **X25519**: Chrome 133, Firefox 130, Safari 17 (https://caniuse.com/mdn-api_subtlecrypto_derivebits_x25519; Chrome intent: https://groups.google.com/a/chromium.org/g/blink-dev/c/A7lbRONS1lY).
- **Ed25519**: Chrome 137 (May 2025), Firefox 129, Safari 17 (https://ipfsfoundation.org/ed25519-support-in-chrome-making-the-web-faster-and-safer-2/; https://blogs.igalia.com/jfernandez/2025/02/28/can-i-use-secure-curves-in-the-web-platform/). Firefox accepts some X25519-OID keys as Ed25519 (quirk: https://github.com/LostBeard/webcrypto-ed25519-test).
- **ChaCha20-Poly1305 / ML-KEM / ML-DSA / X-Wing in WebCrypto**: Chrome "Algorithm updates in WebCrypto" Intent to Ship (Sept 2026) (http://www.mail-archive.com/blink-dev@chromium.org/msg17351.html); reported as shipped in Chrome 155 (stable 2026-10-06) by a third-party roundup only (https://www.shoppercove.com/blog/chrome-155-stable-jpeg-xl-css-changes-october-2026), **unverified on chromestatus**. Safari/Firefox: no shipping evidence (WebKit position: https://github.com/WebKit/standards-positions/issues/641). This is the 12-byte-nonce ChaCha20-Poly1305, **not XChaCha**.
- **Argon2 in WebCrypto**: not implemented in Chrome; WebKit raised memory-consumption concerns (https://github.com/GoogleChrome/modern-web-guidance-src/issues/1370; https://github.com/WebKit/standards-positions/issues/641). Use WASM.
- **Non-extractable CryptoKey in IndexedDB**: CryptoKey is structured-cloneable, so a key generated/imported with `extractable: false` can be put in IndexedDB and reused across sessions without JS ever seeing its bytes (MDN: https://developer.mozilla.org/docs/Web/API/CryptoKey/extractable; spec discussion: https://lists.w3.org/Archives/Public/public-webcrypto/2013Jul/0034.html). Caveats: it stops export, not use (XSS can still call decrypt while the page is open) (https://dev.to/tradepit/keeping-exchange-api-keys-in-the-browser-non-extractable-webcrypto-keys-in-a-trading-terminal-3egc); `CryptoKeyPair` itself isn't cloneable, store the two keys separately (https://bugs.webkit.org/show_bug.cgi?id=183167). Old Firefox/Safari bugs around this are fixed per their trackers but **re-test in current Safari** (unverified for 2026).
- **Argon2id in the browser (WASM)**: `hash-wasm` 4.13.0 (maintained, Nov 2026) (https://www.npmjs.com/package/hash-wasm); `libsodium-wrappers-sumo` `crypto_pwhash`; `argon2-browser` is unmaintained since 2021 (README timings 119-225 ms, params unstated: https://github.com/antelle/argon2-browser). WASM is single-threaded unless you use workers + SharedArrayBuffer, so **use p=1** (the parallelism value changes the output and must match across platforms).

---

## 3. AES-256-GCM vs XChaCha20-Poly1305, and KDF parameters

### Nonces and limits

- **AES-GCM**: 96-bit nonce. With random nonces, NIST SP 800-38D requires collision probability below 2^-32, so **at most 2^32 encryptions per key** (Go documents the same bound) (https://csrc.nist.gov/pubs/sp/800/38/d/r1/iprd; https://golang.google.cn/src/crypto/cipher/gcm.go). noble gives about 2^23 messages for 2^-50 collision risk (https://github.com/paulmillr/noble-ciphers). NIST is revising 800-38D (Jan 2025 pre-draft call) (https://groups.google.com/a/list.nist.gov/g/ciphermodes-forum/c/tNlV34n3Vqw).
- **XChaCha20-Poly1305**: 192-bit nonce, "allows random nonces to be safely used", collision probability negligible, about 2^64 bytes per message (https://doc.libsodium.org/secret-key_cryptography/aead/chacha20-poly1305/xchacha20-poly1305_construction). noble: 2^72 messages per key.
- A nonce reuse in GCM leaks the XOR of plaintexts **and** the GHASH authentication key (forgeries). XChaCha removes this risk in practice.

### Which one when web has WebCrypto (no XChaCha) and Android has RNQC

- **Option A, AES-256-GCM everywhere (recommended)**: native on both sides (WebCrypto in browsers; RNQC `subtle` or expo-crypto on Android), keys can stay **non-extractable** in the browser, hardware AES on phones, smallest dependency surface. The 2^32 random-nonce bound is irrelevant at budget-app volume (tens of thousands of row writes per year) if you also use **per-purpose subkeys via HKDF** and rotate the data key per "epoch" (e.g. new key when a counter of encryptions under one key passes 2^24). Use the record id + table + schema version as AAD.
- **Option B, XChaCha20-Poly1305 everywhere**: no nonce bookkeeping; on web it must run in JS/WASM (@noble/ciphers or libsodium-wrappers), so the key lives as bytes in JS memory (no non-extractable protection); on Android, native via react-native-libsodium or RNQC `sodiumEnabled`. Pick this if you'd rather not think about nonce bounds at all.
- Do **not** pick plain ChaCha20-Poly1305 via WebCrypto: Chrome-only and same 96-bit nonce issue.

### KDF recommendation

- Password → key-encryption key (KEK): **Argon2id**. OWASP Password Storage Cheat Sheet minimum options (equal strength): m=47104 (46 MiB) t=1 p=1; **m=19456 (19 MiB) t=2 p=1**; m=12288 t=3; m=9216 t=4; m=7168 t=5 (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). These are minimums for server-side login hashing; here the attacker who steals the server gets an offline target protecting all of the user's financial data, so go above the floor:
  - **Proposed: Argon2id m=65536 KiB (64 MiB), t=3, p=1, 16-byte random salt, 32-byte output**. Fall back to the OWASP floor (m=19456, t=2, p=1) only if a target device can't allocate 64 MiB. Store `{alg, m, t, p, salt, version}` next to the wrapped key so parameters can be raised later. Benchmark on the slowest supported Android device and in Safari (WASM); target 0.5-1 s.
  - If Argon2 isn't viable somewhere: **PBKDF2-HMAC-SHA256, 600,000 iterations** (OWASP; SHA-512: 220,000) (same OWASP page). PBKDF2 is native in WebCrypto and RNQC.
- High-entropy inputs (recovery phrase, passkey PRF output, random data keys) need **HKDF-SHA256 only**, no slow KDF.

---

## 4. Key derivation from passkeys: WebAuthn PRF

### Support (snapshot August 2026, Corbado, https://www.corbado.com/blog/passkeys-prf-webauthn, last modified 2026-09-29)

- Providers, PRF on create / get: Apple Passwords (iCloud Keychain) yes/yes; **Google Password Manager yes/yes**; Windows Hello yes/yes (Chrome/Edge 147+, Firefox 148+, Feb 2026 Windows update); 1Password yes/yes; Proton Pass yes/yes; Bitwarden partial; Samsung Pass no/yes; Dashlane, NordPass no.
- Browsers: Chrome/Edge (desktop + Android), Samsung Internet; Safari 18+ on macOS 15 / iOS 18 (platform passkeys; security-key PRF from 26.4 with open bugs; iOS cross-device data-loss bugs fixed in 18.4); Firefox 135+ desktop (Bugzilla 1935277/1935278), **Firefox for Android 149+** (https://bugzilla.mozilla.org/show_bug.cgi?id=1958716). Firefox macOS PRF has an open bug report (https://bugzilla.mozilla.org/show_bug.cgi?id=1985777).
- Safari doesn't pass PRF to external security keys (pre-26.4) (https://developers.yubico.com/WebAuthn/Concepts/PRF_Extension/Developers_Guide_to_PRF.html).
- Don't trust `prf.enabled` alone; check that `results.first` actually comes back (https://github.com/phuongnse/lyre/issues/30).
- The WebAuthn L3 co-editor advises against PRF as the **only** key: lost or deleted passkey = lost data (https://lilting.ch/en/articles/passkeys-prf-extension-encryption-risk). Use PRF to wrap the data key, alongside password and recovery-phrase wrappers.

### React Native / Expo access

- **react-native-passkey** 3.7.1: PRF works on Android and iOS 18+ since 3.3; Android goes through Credential Manager with WebAuthn JSON; salts as Uint8Array/ArrayBuffer/number[]/base64url (https://unpkg.com/react-native-passkey@3.7.1/README.md). Requires Digital Asset Links (`assetlinks.json`) for the RP domain.
- **react-native-passkeys** (Expo module) 0.4.x: PRF incl. `evalByCredential` on iOS 18+, **Android API 34+**, and web; Expo SDK >= 53 (https://unpkg.com/react-native-passkeys@0.4.2/CHANGELOG.md).
- `expo-passkey` (Better Auth oriented): no PRF documented.
- Android PRF output appears at `clientExtensionResults.prf.results.first`; strip it before sending the response to the server, and have the server reject responses carrying it (https://github.com/Duongondro/duongondro-api/pull/26). No official Google doc on PRF in Credential Manager found (**unverified**); support depends on Play Services' FIDO stack.
- **Unverified**: that the same passkey + same salt yields the same PRF output in Chrome and in a native Android app via Credential Manager (the WebAuthn spec hashes the salt with a "WebAuthn PRF" context before hmac-secret, and Credential Manager takes WebAuthn JSON, so it should match). Test it early.

### Who ships PRF-based E2EE

- **Bitwarden**: log in and unlock with a PRF passkey; PRF key decrypts a PRF-encrypted private key, which decrypts the account key. Web vault and Chromium extensions; Chrome profiles aren't PRF-capable; macOS needs a Chromium browser (https://bitwarden.com/help/login-with-passkeys/).
- **Dashlane**: per Corbado, uses PRF for its own vault key (https://www.corbado.com/blog/passkeys-prf-webauthn).
- 1Password: passkey unlock exists, PRF-based design **unverified**. Proton: Proton Pass stores PRF-capable passkeys; Proton's own account E2EE via PRF **unverified**.
- Confer (E2EE AI chat) derives keys from passkeys (https://confer.to/blog/2025/12/passkey-encryption/).

---

## 5. SQLite (or Postgres) in the browser

Note: Pocket's web app is **Next.js**, not Expo web, so expo-sqlite's web build is only relevant if you ship the Expo app to web. For Next.js, use a WASM SQLite directly.

### expo-sqlite on web (SDK 58)

- Uses a prebuilt **wa-sqlite** WASM build (fork `expo/wa-sqlite`), no FTS unless you build your own and call `SQLite.configureWeb({ wasmURL })` (new in SDK 58). **Requires COOP/COEP** headers (`Cross-Origin-Embedder-Policy: credentialless`, `Cross-Origin-Opener-Policy: same-origin`) for SharedArrayBuffer, and Metro `assetExts.push('wasm')` (https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/).
- Storage: OPFS with wa-sqlite's **AccessHandlePoolVFS**: single connection, **a second tab fails with `NoModificationAllowedError`**. PR adding `enableMultiTabSupport` (OPFSCoopSyncVFS) is **open, not merged** (https://github.com/expo/expo/pull/50611). Apps work around it with a Web Lock so only one tab opens the DB (https://github.com/DeividasK/healthy/pull/68).
- Config plugin options (incl. SQLCipher) apply only to Android/iOS: **no encryption at rest on web**.

### Official SQLite WASM (`@sqlite.org/sqlite-wasm` 3.55.0) (https://sqlite.org/wasm/doc/trunk/persistence.md)

- `opfs`: needs COOP/COEP (SharedArrayBuffer); multiple connections with locking; Safari < 17 incompatible.
- `opfs-wl` (since 3.53.0): like `opfs` with Web Locks FIFO fairness; needs `Atomics.waitAsync()`.
- **`opfs-sahpool`** (since 3.43): **no COOP/COEP needed**, fastest, works on all major browsers since March 2023 (Safari 16.4+); **one connection only** (pause/unpause since 3.50 for hand-off).
- `kvvfs`: localStorage, main thread, tiny.

### wa-sqlite (rhashimoto) per PowerSync's May 2026 survey (https://powersync.com/blog/sqlite-persistence-on-the-web)

- **OPFSCoopSyncVFS**: recommended general choice; multiple connections (not concurrent transactions), fast past 1 GB, no COOP/COEP listed.
- OPFSWriteAheadVFS (Apr 2026): concurrent reads but relies on Chrome-only `readwrite-unsafe`.
- IDBBatchAtomicVFS: fallback for Safari private mode (no OPFS there) and old browsers; slows past 100 MB.
- AccessHandlePoolVFS: single connection.
- Browser floors: OPFS VFSes need Safari 16.4+, Firefox 111+; Chrome incognito caps at about 100 MB.

### PGlite (0.6.3)

- Postgres in WASM, about 3 MB gzipped (https://github.com/electric-sql/pglite). OPFS AHP filesystem **not supported in Safari** (Safari allows about 252 sync handles, Postgres needs 300+ files), so Safari falls back to the IndexedDB FS, which holds the DB in memory and flushes files (https://pglite.dev/docs/filesystems). Multi-tab via leader-elected worker (https://pglite.dev/docs/multi-tab-worker).
- Attraction: same dialect as the server's Drizzle/Postgres schema. Drawback: Android stays SQLite, so you'd maintain two client dialects anyway; heavier and weaker on Safari. **Not recommended** for Pocket.

### Persistence and eviction

- `navigator.storage.persist()`: Chrome grants silently by engagement/install/bookmark/notification permission; Firefox prompts the user; when granted, data isn't evicted under storage pressure (https://web.dev/articles/persistent-storage).
- Safari 17+: Storage API fully supported; persistence granted by heuristics (e.g. Home Screen web app); origin quota up to 60% of disk; ITP can evict script-written storage of sites not interacted with "for some time" (https://webkit.org/blog/14403/updates-to-storage-policy/). The 7-day figure comes from WebKit's 2020 ITP policy; whether a granted persist() exempts from it is **unverified**. Treat the browser copy as a cache that can vanish: sync or export is the durable copy.

---

## 6. Encryption at rest on device

### expo-sqlite + SQLCipher (confirmed)

- Plugin option `useSQLCipher: true` (default false), per-platform overrides under `android`/`ios`; then `npx expo prebuild`. Android, iOS, macOS. **Not in Expo Go** (https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/).
- Set the key right after opening: `await db.execAsync("PRAGMA key = 'password'")`.
- **Silent failure**: without a SQLCipher binary (Expo Go, plugin changed without rebuild, platform disabled), `PRAGMA key` is a no-op and the DB is written **in plaintext**. Check `PRAGMA cipher_version` returns a row and fail closed (same doc).
- Use a raw 256-bit key, `PRAGMA key = "x'<64 hex>'"`, to skip SQLCipher's internal PBKDF2 (one project measured about 9 ms vs 246 ms open time) (community report, via search: https://github.com/1337f0x-S64/bank-star/pull/8; **unverified figure**).
- Overhead: Zetetic says 5-15% is typical, but it varies with page size, HMAC and memory-security settings (https://www.zetetic.net/sqlcipher/performance).
- Since libSQL was removed in SDK 58, expo-sqlite is plain SQLite or SQLCipher only (https://expo.dev/changelog/sdk-58).

### op-sqlite (19.0.7) alternative

- `"op-sqlite": { "sqlcipher": true }` in package.json, key passed as `encryptionKey` when opening (https://op-engineering.github.io/op-sqlite/docs/installation/; https://powersync-ja.github.io/powersync-js/react-native-sdk). Generally faster than expo-sqlite (one benchmark: 300k rows 507 ms vs 2293 ms, iPhone 15 Pro) (https://github.com/Nodonisko/op-sqlcipher/blob/main/README.md). Choose it only if expo-sqlite turns out too slow; expo-sqlite is first-party and already in Pocket.

### expo-secure-store (Android Keystore)

- Android: values in SharedPreferences, encrypted with a Keystore key (https://docs.expo.dev/versions/latest/sdk/securestore/).
- `keychainAccessible` is **iOS-only**.
- `requireAuthentication: true` → `setUserAuthenticationRequired(true)` (API 23+); auth needed for reads and writes; **adding a fingerprint invalidates the key and the value becomes unreadable**. SDK 58 adds Android `requireConfirmation` (https://expo.dev/changelog/sdk-58).
- **Uninstall deletes the data on Android** (Keystore entries go away). On iOS it may persist but isn't guaranteed.
- **Backup**: Keystore keys aren't backed up, so the plugin (`configureAndroidBackup`, default true) excludes `sharedpref/SecureStore` from Auto Backup when you have no custom backup config. With custom rules, exclude it yourself and set `configureAndroidBackup: false` (same doc).
- Implication: a SQLCipher DB key kept only in SecureStore **doesn't survive reinstall, restore or new phone**. The DB key must also be recoverable from the E2EE key hierarchy (password/passkey/recovery phrase), or the local DB must be rebuildable from sync.

### expo-local-authentication (app lock)

- `authenticateAsync({ biometricsSecurityLevel: 'strong'|'weak', requireConfirmation, disableDeviceFallback (iOS) })`, `getEnrolledLevelAsync` → NONE/SECRET/BIOMETRIC_WEAK/BIOMETRIC_STRONG (https://docs.expo.dev/versions/latest/sdk/local-authentication/).
- It returns success/failure only and is **not bound to a Keystore CryptoObject** (no such API in the docs), so it's a UI gate. For a cryptographic lock, use SecureStore `requireAuthentication` (keeping the invalidation risk in mind) or re-derive the key from a PIN/password.

---

## 7. Android backup

- Auto Backup (API 23+): uploads to the user's Google Drive, **25 MB per app**, latest backup only, roughly nightly (idle, Wi-Fi, 24 h). **"End-to-end encrypted on devices running Android 9 or higher using the device's PIN, pattern, or password."** Includes shared prefs, `getFilesDir()`, **`getDatabasePath()` (where SQLite DBs live)**, external files dir. Excludes cache and `no_backup` (https://developer.android.com/identity/data/autobackup).
- `android:allowBackup` defaults to **true**. On Android 12+ targets, `false` may not stop **device-to-device** transfers on some OEMs (same page).
- Rules: Android 12+ `android:dataExtractionRules` with `<cloud-backup disableIfNoEncryptionCapabilities="true">`, `<device-transfer>`, and from **Android 16 QPR2 (API 36.1) `<cross-platform-transfer platform="ios">`**. A missing section means "everything" for that mode. Android 11 and lower use `fullBackupContent` with `requireFlags="clientSideEncryption"` (same page).
- Android 16: Auto Backup may run outside "restricted mode" (`PROPERTY_USE_RESTRICTED_BACKUP_MODE`) (same page). No change to the `allowBackup` default found.
- **Keystore keys are not backed up**. Google's Restore Credentials guide says to exclude "hardware-bound Android Keystore ciphertext" from backups (https://developer.android.com/identity/sign-in/restore-credentials); the classic failure mode is a restored ciphertext with no key (https://github.com/tink-crypto/tink-java/issues/23). So **a restored SQLCipher DB without its key is useless**, and must be detected (open fails / `PRAGMA cipher_version` OK but `SELECT` fails with "file is not a database") and handled by wiping and resyncing.
- Expo: **`android.allowBackup`** exists in app.json ("Defaults to the Android default, which is `true`") (https://docs.expo.dev/versions/v58.0.0/config/app/). There is **no app.json key for `dataExtractionRules`**; that needs a small custom config plugin (or the expo-secure-store plugin's automatic rules when you have none).

---

## 8. Recovery phrases and recovery kits

- **@scure/bip39** 2.5.0: Cure53 audit Jan 2022 (v1.0.0), self-audit Apr 2026 (v2.2.0). `generateMnemonic(wordlist, 128|...|256)`, `mnemonicToEntropy`/`entropyToMnemonic` (reversible), `validateMnemonic`, `mnemonicToSeed*` (one-way). 10 wordlists including French, but BIP39 discourages non-English lists (https://github.com/paulmillr/scure-bip39).
- For Pocket, use **`entropyToMnemonic` / `mnemonicToEntropy` on a random key**: the phrase _is_ the key, no BIP39 seed PBKDF2 needed, then HKDF it into a recovery KEK.
- **12 vs 24 words**: 12 words = 128-bit entropy, 24 words = 256-bit. 128 bits is already beyond brute force; 256 bits matches AES-256 and leaves margin against quantum search (Grover). Recommend **24 words** for a long-lived financial archive; the extra 12 words cost little on a printed kit. (Reasoning, not a sourced standard.)
- **1Password Emergency Kit**: a PDF with sign-in address, email, the 128-bit **Secret Key** (34 characters) and a blank for the account password; users are told to print it. 1Password's two-secret key derivation mixes the password and Secret Key, so server data alone can't be cracked (https://support.1password.com/emergency-kit/; https://agilebits.github.io/security-design/apsk.html).
- **Ente**: random 256-bit masterKey; KEK from password via libsodium `crypto_pwhash` (Argon2id, starting at SENSITIVE limits and halving memory/doubling ops until it fits); random 256-bit **recoveryKey**; server stores masterKey encrypted under KEK and masterKey/recoveryKey encrypted with each other; recovery decrypts the masterKey and re-wraps it under a new password; recovery key can't be rotated (https://ente.com/architecture/; https://ente.com/faq/general/long-term). Ente shows the recovery key as words, but whether it is BIP39 24 words is **unverified** (architecture doc only mentions BIP39 for verification IDs).
- Pattern for Pocket's recovery kit (synthesis): one printable page (PDF generated client-side, never uploaded) with app URL, account email, the 24-word phrase in numbered cells, a QR of the phrase optional, creation date, "what this is / where to keep it" text; force the user to re-type 2-3 words before finishing setup.

---

## 9. Recommendations (summary)

1. **Cipher**: AES-256-GCM, random 96-bit nonce, AAD = table/row id/schema version; per-purpose subkeys via HKDF-SHA256; rotate data keys by epoch (well below 2^32 messages/key). XChaCha20-Poly1305 (libsodium / noble) is the alternative if you prefer no nonce bookkeeping at the cost of non-extractable web keys.
2. **Libraries**: web: WebCrypto (`crypto.subtle`) + `hash-wasm` (or libsodium-wrappers-sumo) for Argon2id + `@scure/bip39`. Android: `react-native-quick-crypto` 1.1.x (`subtle` AES-GCM/HKDF/PBKDF2/X25519/Ed25519 + native Argon2id; dev client required) + `@scure/bip39`. expo-crypto's AES-GCM is a fallback (no KDF). Share one TS crypto module that targets `crypto.subtle` on both platforms; keep pure-JS noble for small helpers only.
3. **KDF**: Argon2id m=64 MiB, t=3, p=1, 16-byte salt, 32-byte output, params stored with the envelope; OWASP floor m=19 MiB t=2 p=1 for weak devices; PBKDF2-SHA256 600k only as a last resort. HKDF for high-entropy inputs (PRF, recovery phrase).
4. **Key hierarchy**: random 256-bit account key, wrapped by (a) password KEK, (b) passkey PRF KEK (optional, never the only one), (c) 24-word recovery phrase. Server stores only wrapped keys + ciphertext.
5. **Web storage**: SQLite WASM in a dedicated worker: `@sqlite.org/sqlite-wasm` with `opfs-sahpool` (no COOP/COEP) or wa-sqlite `OPFSCoopSyncVFS`; one leader tab via Web Locks; IDB fallback for Safari private mode; call `navigator.storage.persist()`; treat the browser copy as a cache. Avoid PGlite. Web DB isn't encrypted at rest: keep synced fields as ciphertext blobs if that matters.
6. **Device at rest**: expo-sqlite `useSQLCipher: true`, raw 256-bit key via `PRAGMA key = "x'..'"`, assert `PRAGMA cipher_version` (fail closed); DB key in expo-secure-store **without** `requireAuthentication` (or with it, plus a recovery path); app lock via expo-local-authentication as a UI gate.
7. **Backup**: set `android.allowBackup: false` in app.json (simplest), since the SQLCipher DB is useless without its Keystore-held key; restore comes from sync + recovery phrase. If you later want backups, write a config plugin with `dataExtractionRules` that excludes `database/` and `sharedpref/SecureStore` and sets `disableIfNoEncryptionCapabilities="true"`. Either way, handle the "DB present, key missing" case on start (some OEMs do D2D transfer regardless).
