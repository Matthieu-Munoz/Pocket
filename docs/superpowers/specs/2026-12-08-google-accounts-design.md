# Pocket Google sign-in and one Pocket per person: design

> **Absorbed by local-first (decided 11 December 2026).** Google sign-in is now built inside the [local-first project](2026-12-11-local-first-e2ee-design.md). What changes here: the domain tables leave the server, so the tenancy work (`pocket_id` on every domain table, composite foreign keys, the isolation suite over 64 routes) is dropped and the isolation suite covers the relay's routes; the **wipe is replaced by a migration** of the owner's data; sign-up is limited to the owner (`POCKET_SIGNUP_ALLOWLIST`) until ANSSI answers; signing out, an expired session and account deletion follow the design's § 8.5 (a device may hold the only copy); the Play Store data safety answers follow its § 9.4. Everything else (Google ID tokens, sessions, dev sign-in, limits, the deletion flow and pages) stands.

Date: 8 December 2026. Status: draft, waiting for the owner's approval (builder check done 8 December 2026). Builds after the v1 swarm (roadmap Phases 2–7) is finished. Implementation plan: [2026-12-08-google-accounts.md](../plans/2026-12-08-google-accounts.md).

## Intent

Pocket started as one person's app behind one password. The owner dropped the password on 8 December 2026 (branch `p2/no-auth`): while there is no real data, the app runs open, in dev and in production. The owner wants the real thing later: **sign in with Google, and every Google account gets its own Pocket**, with nobody able to see anyone else's money. Anyone with a Google account may sign up. The Android app ships first as an APK download and later on the Play Store.

This document is the target. Nothing here is built during the v1 swarm. The swarm keeps building single-tenant code; this project then turns the finished app multi-tenant in one go.

### Words

Pocket already uses **account** (`accounts` table, _compte_) for bank accounts. To avoid a clash, this document and the code say:

| Here         | Means                                                             | Table            |
| ------------ | ----------------------------------------------------------------- | ---------------- |
| **user**     | a person who signs in                                             | `users`          |
| **identity** | a sign-in method attached to a user (today only a Google account) | `identities`     |
| **Pocket**   | one budget: everything the v1 tables hold today                   | `pockets`        |
| **member**   | a user's access to a Pocket (today exactly one owner per Pocket)  | `pocket_members` |
| **session**  | a signed-in device or browser                                     | `sessions`       |
| account      | still and only a bank account                                     | `accounts`       |

French UI copy says _compte Google_ for the identity and never _compte_ alone for it.

## Goals

1. **Sign in with Google on the web and on Android.** No password anywhere, ever.
2. **One Pocket per user, created on first sign-in**, then Premiers pas (setup) opens as it does today.
3. **Isolation you can prove.** No request authenticated as user A can read, change or even detect the existence of anything in user B's Pocket. A test fails when a new route or table isn't covered.
4. **Open sign-up, safely.** Anyone with a verified Google email can sign up while the server is under a configurable account cap; past it, a polite _Pocket est complet_ message. Per-IP and per-user rate limits.
5. **Leave cleanly.** In-app account deletion (web and Android): sessions revoked at once, data erased 30 days later; signing back in during those 30 days cancels the deletion automatically, with a notice. Data export (the Phase 6 _Mes données_ export) available to every user. A public privacy page.
6. **Offline Android keeps working** for a signed-in user, exactly as v1 does, and never mixes two users' data on one phone.
7. **Ready for later:** a second sign-in provider (Apple, email link) is an added `identities` row type, and sharing a Pocket between users is an added member with a role, with no table migration in either case.
8. **Swarm-friendly dev and tests:** lanes, E2E and local dev sign in without Google.

## Non-goals

- Sharing a Pocket between users (designed for, not built: no invites, roles or members screen).
- Any provider other than Google (designed for, not built).
- Several Pockets per user (one at launch; `pocket_members` would allow it later).
- Play Store submission itself (store listing, Data safety form, signing). Prepared for in the last phase, submitted later.
- Admin web UI. The owner uses scripts over SSH.
- Paid plans, billing, quotas on data volume.
- Fingerprint lock and 2FA (still **Later** in [03-features.md](../../spec/03-features.md)).
- Migrating existing data: the owner chose to **wipe** the server when this ships.

## Anti-goals (failure even if it works)

- **One user seeing another user's data, even a count or an id.** A wrong id from another Pocket answers exactly like an id that doesn't exist (404 `not_found`), never 403.
- A phone showing the previous user's figures after someone else signs in on it.
- Losing unsent offline entries silently when a session expires: they wait for the same user to sign back in.
- Sign-in that slows the five-second expense entry: once signed in, a person stays signed in (web 30 days sliding, Android 365 days sliding) and never meets a login screen in normal use.
- Building a password, email-code or "remember me" flow under another name.
- A dev shortcut that can be switched on in production.

## Constraints

- Stack stays: Next.js 16 (web + API), Expo SDK 58 (Android), Drizzle + Postgres 18, zod contracts in `packages/shared`, money in integer cents, French UI. Read `apps/web/AGENTS.md` and `apps/mobile/AGENTS.md` first.
- Hosting stays: the shared OVH VPS behind the Cloudflare Tunnel, `pocket.matthieu-mnz.fr`, one web process (in-memory rate limiting is acceptable).
- CI is local only (`pnpm verify`); no GitHub Actions.
- The session design removed on 8 December 2026 (opaque random token, only its sha-256 stored, cookie `pocket_session` on web, `Authorization: Bearer` on Android, sliding expiry renewed at most once a day, Origin check on cookie writes) was reviewed and worked. It comes back, now tied to a user. It's in git history at `8b5fddf` (`apps/web/src/server/auth/`, `apps/mobile/src/data/auth.ts`); restore and adapt it rather than rewrite.
- The Google OAuth clients and consent screen live in the owner's Google Cloud project; only the owner can create them (a checklist task, not code).
- GDPR applies (users in France/EU, hosting in France). The owner is the data controller.

## Approaches

**Chosen: our own small auth on top of Google's ID token** (builder's call, stated to the owner). Web runs the OAuth 2.0 authorization code flow with PKCE against Google, server side. Android gets a Google ID token natively from Credential Manager. Both end on the server verifying a Google ID token and issuing our own session. About 600 lines, most of it restored from git history. One provider, one verification path, sessions we already understand.

Considered:

- **Better Auth** (library with Google, Expo and Drizzle support, plus an organization plugin that maps to Pockets). Less code to write, but it brings its own tables, cookie rules and upgrade cadence into a codebase whose contracts are all hand-written zod. Its Expo and Next 16 support would need checking at build time. The auth surface here is small enough that owning it costs less than adapting to a framework. Revisit if a third provider or sharing with roles arrives.
- **Cloudflare Access with Google in front of the site.** No app code, but it gives the app no user identity (every Pocket would be the same), and the Android app would need a shared service secret. It can't do one Pocket per person.
- **Tenancy by Postgres row-level security instead of app scoping.** Strong, but needs every request inside a transaction with `set local app.pocket_id`, which fights Drizzle's pooled queries and the sync endpoint's batch processing. Chosen instead: app-level scoping, composite foreign keys as the database backstop, and an isolation test suite. RLS stays a possible later hardening.
- **A database or schema per Pocket.** Isolation for free, but migrations multiply with users, and the VPS is shared. Rejected.

## Design

### Data model

New tables (server-only, `Date` timestamps like `sync_ops`):

| Table            | Columns                                                                                                                                                       | Notes                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `users`          | `id`, `email`, `name`, `picture_url` (nullable), `created_at`, `last_sign_in_at`, `deletion_requested_at` (nullable)                                          | `email`, `name` and `picture_url` refreshed from Google at each sign-in. No unique on `email`: identity is the Google `sub`. |
| `identities`     | `id`, `user_id` → users (cascade), `provider` (enum, today `google`), `subject` (Google `sub`), `email_at_link`, `created_at`; unique (`provider`, `subject`) | One Google account = one user.                                                                                               |
| `pockets`        | `id`, `created_at`                                                                                                                                            | A name comes with sharing, not now.                                                                                          |
| `pocket_members` | `pocket_id` → pockets (cascade), `user_id` → users (cascade), `role` (enum, today only `owner`), `created_at`; primary key (`pocket_id`, `user_id`)           | At launch the code enforces one membership per user and one member per Pocket.                                               |
| `sessions`       | as before (`token_hash`, `client`, `expires_at`, `last_seen_at`) plus `user_id` → users (cascade)                                                             | The Pocket is resolved from the user's membership at request time, not stored on the session.                                |
| `auth_attempts`  | `at`, `ip_hash`, `ok`                                                                                                                                         | Feeds the per-IP limit on sign-in (replaces `login_attempts`). IP stored as a salted hash, kept 24 h.                        |

Every domain table (today: `accounts`, `settings`, `month_start_rules`, `pots`, `groups`, `lines`, `line_overrides`, `transactions`, `tags`, `transaction_tags`, `pending_transfers`, `carried_entries`, `month_closes`, `sync_ops`, plus whatever Phases 2–7 add) gets **`pocket_id uuid not null references pockets on delete cascade`**, and:

- **Its primary key becomes (`pocket_id`, `id`).** Ids are chosen by the clients (UUID v7), so ids are scoped per Pocket: a create in Pocket A that reuses an id existing in Pocket B simply creates A's own row, and nothing tells A that B's row exists. `createOnce` (`server/services/create-once.ts`) keys on the new primary key's constraint name. `transaction_tags` becomes (`pocket_id`, `transaction_id`, `tag_id`).
- **Every foreign key between domain tables is composite**, `(pocket_id, x_id) references x (pocket_id, id)`, in place of today's single-column ones, so the database itself refuses a row in Pocket A pointing at a row in Pocket B. The existing `on delete` behaviours stay. Because `pocket_id` is `not null`, Postgres's default `MATCH SIMPLE` still skips the check when `x_id` is null, so nullable references keep working. A composite `set null` must null only `x_id`, not `pocket_id`: use `on delete set null (x_id)` (Postgres 15+).
- Today's global uniques become per-Pocket: `settings_singleton` → unique (`pocket_id`); `month_start_rules.from_month` → (`pocket_id`, `from_month`); `tags_name_lower_key` → (`pocket_id`, `lower(name)`); `month_closes.month` → (`pocket_id`, `month`); `transactions_automatic_occurrence_key` gains `pocket_id`; `sync_ops.op_id` → (`pocket_id`, `op_id`), so a replayed op id can never return another Pocket's stored result.
- The primary key already leads with `pocket_id`; other list indexes lead with it too.

The example world seed (`packages/db/src/seed.ts`) takes a `pocketId`, stops truncating, and keeps its fixed `exampleIds`: with per-Pocket keys, two Pockets can hold the same example world.

The migration that adds all this **deletes all existing rows first** (owner's decision: wipe, confirmed on 8 December 2026 knowing the server will hold their real v1 budget by then), so no backfill is needed. Before deploying it, the owner exports their data with the Phase 6 export if they want a copy, and the deploy takes a backup as for every destructive migration.

A schema test lists every `pgTable` in `schema.ts` and fails if a table outside an explicit allowlist (`users`, `identities`, `pockets`, `pocket_members`, `sessions`, `auth_attempts`) lacks `pocket_id`.

### Scoping on the server

- `serviceRoute` gets back its second argument, now `viewer: { userId, pocketId }`, resolved from the session and the user's single membership. A route never takes a Pocket id from the client.
- **Every service function takes `pocketId` explicitly**, and every query filters on it or joins through a row that did. Inserts set it. Services never read a global "the settings row": they read the Pocket's.
- Cross-Pocket ids are not-found: a lookup by id is always `where pocket_id = $1 and id = $2`, a composite FK violation on write answers 404 like a missing row (the existing `isForeignKeyViolation` path), and a create or upsert with an id that only exists in another Pocket creates the caller's own row.
- `bootstrap` and `sync` work on the caller's Pocket only; sync's idempotency is per Pocket.
- `health` stays public. Everything else needs a session, as before 8 December 2026.

### Isolation test suite

One integration test file seeds two Pockets (A and B, each with the example world from `packages/db/src/seed.ts`, run once per Pocket) and, for **every key in `apiRoutes`**, calls it as A with B's ids in the path and body (and B's ids in sync ops). Reads, updates and deletes by B's id answer 404; references to B's rows in a body answer 404 (sync: `rejected`, `not_found`); creates and upserts with B's id create A's own row; lists return only A's rows. Every call leaves B's rows unchanged (row counts and `updated_at` compared before and after). The test fails if an `apiRoutes` key has no case, so a new route can't skip it. It runs in `pnpm test`.

### Signing in

**Web** (`/connexion`, replaces the deleted `/login`):

1. The page shows the Pocket brand surface and one **Continuer avec Google** button (Google's branding rules for the button), plus a link to the privacy page.
2. `GET /api/auth/google/start?next=<path>` creates `state` and a PKCE verifier, keeps them in a short-lived (10 min) HttpOnly signed cookie, and redirects to Google with scopes `openid email profile`.
3. `GET /api/auth/google/callback` checks `state`, exchanges the code (with the verifier and the web client secret), verifies the ID token, then signs in (below), sets `pocket_session` and redirects to `next` (same-origin paths only, as `next-path.ts` did).
4. Errors (user cancelled, state mismatch, Google down) come back to `/connexion` with a French message, never a stack trace.

**Android:**

1. A sign-in screen with the same button. It calls Android **Credential Manager** with _Sign in with Google_ (`GetSignInWithGoogleOption`, `serverClientId` = the **web** client id, a fresh nonce), through a small local Expo module in `apps/mobile/modules/` (Kotlin, `androidx.credentials` + `com.google.android.libraries.identity.googleid`). Builder may use a maintained library instead if one supports Credential Manager on SDK 58; the contract below doesn't change.
2. The app posts `{ idToken, nonce, client: "mobile" }` to `POST /api/auth/google/token`, gets `{ token, expiresAt, user }`, keeps the token in `expo-secure-store`.

**Both end in the same server function**, `signInWithGoogle(idToken, expectedNonce?)`:

- Verify the ID token against Google's JWKS (`jose`, keys cached): signature, `iss` ∈ {`accounts.google.com`, `https://accounts.google.com`}, `aud` = the web client id, `exp`, `nonce` when given. Refuse if `email_verified` isn't true.
- Find the identity by (`google`, `sub`). Found: refresh the user's email, name and picture; if `deletion_requested_at` is set, clear it (signing back in cancels the deletion) and the client shows _Ta demande de suppression est annulée._
- Not found: if the number of users is at or over `POCKET_MAX_USERS`, refuse with _Pocket est complet pour le moment. Réessaie plus tard._ (no data stored). Otherwise create user, identity, Pocket and owner membership in one transaction.
- Create the session (web 30 days, mobile 365 days, sliding, renewed at most once a day) and record the attempt.

`GET /api/auth/session` returns `{ client, expiresAt, user: { name, email, pictureUrl } }`. `POST /api/auth/logout` deletes the session (and clears the cookie). `POST /api/auth/logout-all` deletes every session of the user.

### Dev and test sign-in

`POCKET_DEV_SIGN_IN=1` enables `POST /api/auth/dev` `{ email, client }`: it signs in as a fake Google identity `dev:<email>` (creating user and Pocket like a first Google sign-in). `/connexion` then also shows an email field for it. The server **refuses to start** when `POCKET_DEV_SIGN_IN` is set and `NODE_ENV=production` (checked in `instrumentation.ts`; the builder confirms a throw in `register()` aborts `next start`), and the route itself also answers 404 whenever `NODE_ENV=production`, so the guard doesn't rest on startup alone. E2E fixtures, lane worktrees (`lane.sh` writes it into `.env`) and the Android emulator (against a local server) use it. `pnpm db:seed` seeds the example world into the Pocket of `dev@pocket.test`.

### Limits

- `POCKET_MAX_USERS` (default 50): users counted, including those pending deletion. Existing users always sign in.
- Sign-in endpoints: per IP, 20 attempts per 15 minutes (`auth_attempts`), then 429 with `Retry-After` (the existing `rateLimitedMessage`).
- API: per user, a token bucket of 300 requests per minute, in memory; 429 past it. `sync` counts as one request whatever its batch size, but batches stay capped (the existing sync request limit).
- Request bodies over 1 MB refused (413).

### Leaving: deletion and export

- **Settings → _Supprimer mon compte_** (web and Android): a confirmation dialog that says what happens and asks to type `SUPPRIMER`. Then `POST /api/me/delete` sets `deletion_requested_at`, deletes all the user's sessions and signs the device out. Signing back in within 30 days cancels it (above). The dialog says so.
- **Purge:** `pnpm --filter @pocket/web accounts:purge` deletes users whose `deletion_requested_at` is over 30 days old. In one transaction it deletes the users (cascading to identities, sessions and memberships), then deletes every Pocket left with no member (cascading to all its domain rows). Cascades run parent to child only, so the Pocket delete must be explicit. Run daily by a cron entry on the VPS (`docker compose run --rm` of the web image as `pocket-deploy`), documented in `deploy/README.md`. It logs counts only, never emails.
- **Web deletion link** without the app: `/compte/supprimer` explains how to delete (sign in, then the button). The Play Store needs this URL.
- **Export:** the Phase 6 _Mes données_ export (JSON and CSV zip) is scoped to the caller's Pocket. Nothing new beyond that, except the JSON also carries the user's profile (email, name, created date).
- **Privacy page** `/confidentialite`, public, French: who runs Pocket, what's stored (Google email, name, picture URL, the budget data, hashed session tokens, hashed IPs for 24 h), why, where (OVH, France), for how long (until deletion + 30 days; backups kept 14 days, as `deploy/backup.sh` does today), the user's rights and the contact address. Linked from the sign-in screens and Settings. The owner reviews the final text.

### Android: offline and switching users

- The local SQLite cache and the operation queue belong to the signed-in user: the app stores the user id next to them.
- **Session expired (401) while ops are queued:** keep the queue, show the sign-in screen with _Reconnecte-toi pour envoyer tes N opérations en attente._ If the same user signs back in, the queue sends. If **another** user signs in, a dialog warns that the N unsent operations of the previous account will be lost; confirming wipes cache and queue, cancelling returns to sign-in.
- **Sign out** with unsent ops: the Phase 6 dialog (unsent ops) stays; signing out wipes the cache, the queue and the token.
- **Account deleted elsewhere** (session revoked): same as an expired session. Signing back in as the same user cancels the deletion and the queue sends.

### Web: the signed-out state

- A page request without a live session goes to `/connexion?next=<path>` (the restored proxy and page session check), and a 401 from the API in a client component goes there too with `expired=1` (_Ta session a expiré. Reconnecte-toi._), as before 8 December 2026.
- `/connexion`, `/confidentialite`, `/compte/supprimer` and `/api/health` are public.

### Owner setup (not code)

A checklist in the plan, for the owner to do in the Google Cloud console:

1. One project, OAuth consent screen: external, app name _Pocket_, support email, logo, home page `https://pocket.matthieu-mnz.fr`, privacy page `/confidentialite`, authorized domain `matthieu-mnz.fr`, scopes `openid email profile` only (non-sensitive: no Google verification review needed, but brand verification may be requested before the consent screen shows the logo). Publish to **In production** so sign-in isn't limited to test users.
2. OAuth client **Web application**: redirect URIs `https://pocket.matthieu-mnz.fr/api/auth/google/callback` and `http://localhost:3000/api/auth/google/callback`. Gives `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
3. OAuth client **Android**: package name from `apps/mobile/app.json`, SHA-1 of the debug keystore and of the release (APK) keystore; a third SHA-1 (Play App Signing) when the app goes to the Play Store.
4. Production `.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `POCKET_MAX_USERS`, `AUTH_COOKIE_SECRET` (signs the short-lived OAuth state cookie), `IP_HASH_SALT`. Mobile build: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.

### Play Store, later

When the owner moves from APK to the Play Store: Data safety form (email, name, financial info entered by the user, not shared, deletable), the deletion URL `/compte/supprimer`, privacy URL, the Play App Signing SHA-1 added to the Android OAuth client, target SDK as required that year. The plan's last phase lists these so nothing in the code blocks them.

## Decided by the owner (8 December 2026)

- No password now, anywhere, deployed as-is (done on `p2/no-auth`).
- Google sign-in, after the v1 swarm.
- **Anyone with Google** can sign up.
- One Pocket per account at launch; **designed so sharing can be added** without migrating every table again.
- **Wipe** the server's data when this ships.
- Android: **APK download first, Play Store later**.
- **Google only**, with identities in their own table so another provider is an addition.
- Deletion: **locked at once, erased after 30 days**, cancellable by signing back in.
- **Cap new accounts** (configurable) plus rate limits.

## Builder's calls (made here, open to the owner's correction)

- Own auth on Google ID tokens, not a library (see Approaches).
- App-level scoping + composite FKs + isolation suite, not RLS.
- Session lifetimes kept from v1 (web 30 days, Android 365 days, sliding).
- Credential Manager through a local Expo module on Android; browser OAuth on web.
- Cap default 50 users; API 300 requests per minute per user; sign-in 20 attempts per 15 minutes per IP; bodies 1 MB.
- Routes `/connexion`, `/confidentialite`, `/compte/supprimer` (French paths, like the UI).
- Typed `SUPPRIMER` to confirm deletion.
- Signing back in cancels a pending deletion automatically (no locked screen), which is how the owner's choice read.
- Primary keys (`pocket_id`, `id`): client-chosen ids are per Pocket.
- Daily purge by VPS cron, not inside the web process.
- No waitlist storage past the cap: the message only.

## Left to the builder

- Library versions (`jose`, any OAuth helper such as `arctic`) checked current at build time.
- The exact composite-FK migration SQL generated by Drizzle (review it by hand; Drizzle may need `foreignKey()` with explicit columns).
- Index choices beyond "lead with `pocket_id`".
- Screen layouts follow the design system of the day (`docs/design/`); new screens get a short `docs/design/screens/` page (sign-in replacing `login.md`, account deletion, privacy).
