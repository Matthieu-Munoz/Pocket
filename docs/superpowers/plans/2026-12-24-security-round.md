# Security round: hardening after the full review

A review of the whole project at `3be4579a` ended on 24 December 2026. The owner asked for everything it raised to be fixed. Its report stays outside this repository, which is public: commits, comments, tests and docs here say what the code now does, never how the earlier code could be misused.

Base: `security-round`, cut from `main` at `3be4579a`. Lanes: `security/<lane>`. Local commits only. Pushing, merging into `main`, deploying and publishing the APK wait for the owner's word, and web and APK ship together.

## Decisions

- **SD1. Key proofs.** Every device that holds the data key derives a relay proof from it (HKDF `pocket/relay-proof/v1`, `PocketKeys.proof`). The server keeps only the proof's SHA-256 (`pockets.key_verifier`). A push, an envelope, a rotation step and a change of data home carry the proof. The server still can't read anything.
- **SD2. Who sets the first one.** A new Pocket's first envelope sets it. A home that turns sync on sets it, as the server then holds nothing. A Pocket from before this round has none: syncing goes on, but replacing words, rotating and turning sync off answer `key_unconfirmed` until the operator runs `scripts/confirm-key.ts`, which lists what each device claimed (`POST devices/key`) and sets the one chosen. It is never taken from the first device to ask.
- **SD3. Rotation.** `begin` names the next key by its verifier, so two rotations at one epoch are told apart. Another holder of the current key can begin again and replaces one that didn't finish. `commit` needs the next key's proof and its stored recovery envelope. Rows of the pending epoch need the pending key's proof. Removing the device that began a rotation ends it.
- **SD4. The data home.** A home chosen when sync goes off has shown it holds the current key (`devices.key_verifier`). A former home may take its budget back with the key it had then (`devices.home_key_verifier`); when it does, the other devices' `home_key_verifier` are cleared. Whenever another key becomes the Pocket's outside a rotation, `key_epoch` goes up by one, and the client uses the epoch the server answers.
- **SD5. Restarting a stopped device** is `POST devices/key {restart: true}`, sent once its old copy is deleted. A pull changes no such mark.
- **SD6. Calls name their Pocket and device** (`X-Pocket-Id`, `X-Pocket-Device`, `ApiClientOptions.getIdentity`). A mismatch with the session is 409 `wrong_pocket`: the client stops, keeps its outbox and closes the store. Absent headers are accepted (older clients).
- **SD7. A saved rotation belongs to one Pocket** (`RotationState.pocketId`) and is never resumed for another.
- **SD8. The new store of a rotation is never opened empty.** It is filled from the old store's records, sealed again, in the step that removes the old one.
- **SD9. Account state outlives a restore.** Suspensions, deletion requests, removed devices, key epochs and the sync mode are journaled outside the dump and applied before web starts.

## Contracts (done first, on the round's branch)

`packages/shared/src/api/{keys,pocket,relay,errors,client,routes}.ts`, `PocketKeys.proof`, `keyProofOf`, `keyVerifier`, `RotationState.pocketId`, migration `0016`.

## Lanes

| Wave | Lane         | Scope                                                                            |
| ---- | ------------ | -------------------------------------------------------------------------------- |
| 1    | `sec-server` | Relay, keys, data home, devices, session checks, limits, `confirm-key.ts`        |
| 1    | `sec-ops`    | Restore and purge, journals, APK route, proxy and `next`, headers                |
| 1    | `sec-admin`  | Admin console and its database functions, build and publish scripts, dev servers |
| 1    | `sec-shared` | Rotation, local store, clock, automatic entries, record ranges                   |
| 1    | `sec-pages`  | Web page addresses and emoji                                                     |
| 2    | `sec-web`    | Tabs, sign-out, sync, rotation and data home in the browser                      |
| 2    | `sec-phone`  | Key work, sign-out, rotation, backup, app lock and pairing on Android            |

Each lane is reviewed by an agent that didn't write it, and fixed until the review has nothing important left.

## Outcome

All seven lanes are merged into `security-round`. Each was reviewed by an agent that didn't write it, and again after each fix, until nothing important was left. The review's findings were then tried again on the merged code. Not pushed, merged into `main` or deployed: that waits for the owner's word.

- Migrations `0016` to `0018`, applied on a database at `0015` in a test. The released phone code still works against the new server.
- New words, from a key change or _Changer mes mots_, replace the old ones at _C'est noté_ only.
- Copy marked "proposed (security round)" in `docs/design/09-content.md` waits for the owner.

### Gate (25 December 2026, this Mac, clean worktree)

No single `verify.sh --docker` run passed from end to end: the Mac was busy with other work, and each time a slow unit test ran out of time beside the other checks. Run one after the other, every step passed. The app's code is the same from `c487cb0d` on; `cb3a6903` changes one browser test.

| Step                                                | Commit     | Result                                      |
| --------------------------------------------------- | ---------- | ------------------------------------------- |
| Install, tokens, motion, schema, lint, types, build | `c487cb0d` | passed                                      |
| Docker images and smoke test                        | `c487cb0d` | passed                                      |
| Unit tests, one suite after the other               | `c487cb0d` | 12,870 passed, 2 mobile skipped             |
| E2E, all of it                                      | `c487cb0d` | 807 passed, 56 skipped (54 are screenshots) |
| The sign-out specs that raced, 40 times each        | `cb3a6903` | 120 passed                                  |
| Android bundle, with its check for dev-only code    | `cb3a6903` | passed                                      |

### Not tried

A real phone (fingerprint, an app drawn over Pocket, the production installer, TalkBack, large text, reduced motion), Safari and Firefox, real Google sign-in, a screen reader.

### Left as they are

- A key change tried again can send the budget once more.
- A phone that keeps the budget and was removed needs the operator (`confirm-key.ts way-back`).
- A tab of the previous web version syncs again once reloaded after the deploy.
- At 50 devices, signing in on the web can't remove one.
- A record kept aside with a clock more than five minutes ahead holds a key change back until that time.
- If every record on the server were replaced, repairs wouldn't start by themselves; a key change from a device that has the budget puts it back.
