# Google sign-in and one Pocket per person: Implementation Plan

> **Absorbed by local-first (decided 11 December 2026).** This plan's lanes become the local-first project's auth-server, mobile-auth and web-auth lanes ([design](../specs/2026-12-11-local-first-e2ee-design.md) § 13); lane tenancy and Task R2's wipe are dropped (the domain tables leave the server; the owner's data is migrated). Read it as the detail those lanes build from, with the design's § 8.5 and § 9.4 overriding where they differ.

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax.

**Starts after the v1 swarm (roadmap Phases 2–7) is merged to `main`.** Not before: the tenancy lane must scope every table and route that exists by then, and Phases 2–7 keep adding them.

**Goal:** anyone signs in with Google on the web or Android and gets their own Pocket; no request can reach another Pocket's data; people can leave (deletion after 30 days) and the server caps sign-ups.

**Architecture:** every domain table gets `pocket_id` with composite foreign keys, so the database refuses cross-Pocket references; every service takes `pocketId`; `serviceRoute` hands handlers a `viewer` resolved from the restored session system (now tied to a user). Sign-in always ends in one server function that verifies a Google ID token (from the web's OAuth code flow, or from Android's Credential Manager) and issues our own session. An isolation suite calls every API route across two Pockets.

**Tech Stack:** as v1, plus `jose` (ID token verification, JWKS) on the web; on Android a local Expo module over `androidx.credentials` and `com.google.android.libraries.identity.googleid`; `expo-secure-store` back on mobile.

**Spec:** [2026-12-08-google-accounts-design.md](../specs/2026-12-08-google-accounts-design.md). The removed password system it restores parts of is at commit `8b5fddf` (`apps/web/src/server/auth/`, `apps/web/src/app/login/`, `apps/mobile/src/data/auth.ts`, `apps/mobile/src/app/login.tsx`): read it with `git show 8b5fddf:<path>`.

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) applies. In particular:

- Words: **user** (`users`), **identity** (`identities`), **Pocket** (`pockets`), **member** (`pocket_members`). `accounts` stays bank accounts; never name a user-related thing `account*` in code. French copy says _compte Google_.
- A cross-Pocket id answers exactly like a missing id: 404 `not_found`. Never 403 for it, never a different message or timing path. A create or upsert with an id that exists only in another Pocket creates the caller's own row (primary keys are (`pocket_id`, `id`)).
- Routes never accept a Pocket id or user id from the client. The viewer comes from the session only.
- Session lifetimes: web 30 days, mobile 365 days, sliding, renewed at most once a day. Cookie `pocket_session`, `HttpOnly; Secure; SameSite=Lax; Path=/`, Max-Age 400 days. Only the token's sha-256 is stored.
- ID tokens: `iss` ∈ {`accounts.google.com`, `https://accounts.google.com`}, `aud` = `GOOGLE_CLIENT_ID` (the **web** client id, for Android too), `exp` checked, `email_verified === true`, `nonce` checked when the client sent one.
- Limits: `POCKET_MAX_USERS` default 50; sign-in 20 attempts per 15 minutes per IP hash; API 300 requests per minute per user; bodies over 1 MB → 413.
- Deletion: sessions deleted at once; data purged when `deletion_requested_at` is more than 30 days old; signing back in before then clears it (no locked state).
- `POCKET_DEV_SIGN_IN=1` with `NODE_ENV=production` → the server refuses to start.
- UI copy only from [09-content.md](../../design/09-content.md); this plan's new strings are added there by the orchestrator in Wave G0 (list in Task O2).
- Lane ends green: `pnpm lint`, `pnpm typecheck`, your package's tests (`scripts/swarm/test-db.sh up` first). Mobile lanes use the emulator lock from the Phase 2 plan's constraints.

## Review Focus

1. **Another Pocket's ids inside a body, not only in the path:** a transaction upsert with B's `accountId`, `lineId` or `tagIds`; a sync op naming B's line; a line whose pot is B's. Expected: 404 (or the sync op `rejected` with `not_found`), nothing linked, B unchanged. Test: Task T3 (isolation suite cases for body ids).
2. **First sign-in from two devices at once** (web and phone within the same second, new Google account): one user, one identity, one Pocket. Test: Task A1 (`signIn` called twice in parallel → both sessions share one `userId`, `pockets` count 1).
3. **A phone changing hands with unsent operations:** same user signs back in → the queue sends; a different user → wipe dialog, and cancelling keeps the old queue untouched. Test: Task M3 (`switchUserDecision`) and the emulator check in Task M4.
4. **Deletion requested from another device:** a phone offline since before the request comes back online → 401, sign-in screen with its unsent count; signing back in as the same user cancels the deletion (_Ta demande de suppression est annulée._) and the queue sends once. Test: Task A1 (`signIn` on a user with `deletion_requested_at` clears it and returns `deletionCancelled: true`) and Task M3.
5. **The `next` parameter through Google and back:** `next=//evil.example`, `next=https://evil.example`, `next=/\evil.example` all land on `/`. Test: Task A2 (`safeNext` cases), restored from `8b5fddf:apps/web/src/app/login/next-path.test.ts` and extended.

## Waves

| Wave | Lanes (parallel)                            | Starts after                                                    |
| ---- | ------------------------------------------- | --------------------------------------------------------------- |
| G0   | orchestrator: contracts (Tasks O1–O4)       | v1 merged to `main`; branch `google` from `main`; spec approved |
| G1   | tenancy, auth-server                        | G0 committed and tagged `contracts-google`                      |
| G2   | web-auth, mobile-auth                       | G1 merged                                                       |
| G3   | orchestrator: ops and release (Tasks R1–R3) | G2 merged; owner's Google Cloud checklist done (O4)             |

Gate: `pnpm verify` green in a clean worktree (isolation suite included; E2E signs in with dev sign-in); on the emulator, Google sign-in with a real test Google account against a local server; the owner signs in on production with their Google account after the wipe, creates a fresh Pocket, and a second Google account sees nothing of it.

---

## Orchestrator, Wave G0: contracts

### Task O1: data model

**Files:**

- Modify: `packages/db/src/schema.ts`, `packages/db/src/schema.test.ts`, `packages/db/src/seed.ts`
- Modify: `apps/web/src/server/services/create-once.ts` (the primary key constraint names change)
- Create: the migration from `pnpm db:generate` (review the SQL by hand), plus a hand-written first statement that deletes all domain rows (`truncate … cascade` of every domain table): the owner chose to wipe, knowing their real v1 data goes with it.

**Interfaces:**

- Produces: tables `users`, `identities`, `pockets`, `pocket_members`, `sessions` (with `user_id`), `auth_attempts`, exactly as the spec's Data model table. Enums `identity_provider` = (`google`, `dev`), `member_role` = (`owner`). Every domain table: `pocketId: ref("pocket_id").notNull()` referencing `pockets.id` on delete cascade, primary key (`pocket_id`, `id`) (`transaction_tags`: (`pocket_id`, `transaction_id`, `tag_id`)), composite FKs onto those keys, per-Pocket uniques as listed in the spec (§ Data model). `seedExampleWorld(db, pocketId: Id): Promise<void>` (the existing seed, parameterised, no longer truncating, same fixed `exampleIds`), `resetDomainData(db): Promise<void>` (the truncate the seed used to do, for tests and `pnpm db:seed`), and `seedDevPocket(db): Promise<{ userId: Id; pocketId: Id }>` for `dev@pocket.test`.

- [ ] **Step 1: failing tests** in `schema.test.ts`:
  - `every domain table has pocket_id`: iterate the exported `pgTable`s (`getTableConfig`), allowlist `users`, `identities`, `pockets`, `pocket_members`, `sessions`, `auth_attempts`; each other table has a non-null `pocket_id` column with an FK to `pockets` (on delete cascade).
  - `every reference to a domain table is composite`: for each FK from a domain table to another domain table, its columns are (`pocket_id`, `x_id`); every domain table's primary key starts with `pocket_id`.
  - `seedExampleWorld` into Pocket A then Pocket B: both hold the full example world (same ids), row counts equal.
  - Against `createTestDb()`: inserting a transaction in Pocket A with Pocket B's `account_id` fails with code `23503`; deleting a line referenced by a transaction (on delete set null) leaves the transaction's `pocket_id` intact and `line_id` null; two Pockets can each have a tag `Courses` and a `month_closes` row for `2027-01`; a second `settings` row in the same Pocket fails, in another Pocket succeeds.
- [ ] **Step 2:** run `pnpm --filter @pocket/db test`: FAIL.
- [ ] **Step 3:** implement the schema, `pnpm db:generate`, add the truncate statement at the top of the generated SQL, check the `on delete set null (x_id)` column lists are in the SQL (Drizzle may not emit them: write them by hand in the migration if not, and say so in the commit message).
- [ ] **Step 4:** tests PASS; `pnpm db:migrate && pnpm db:seed` on a lane database works.
- [ ] **Step 5:** commit `feat(db)!: users, identities, pockets; pocket_id on every table (wipes data)`. `createOnce` tests green with the new constraint names.

### Task O2: shared contracts and copy

**Files:** Create `packages/shared/src/api/auth.ts` (replaces the one removed on `p2/no-auth`), modify `packages/shared/src/api/routes.ts`, `errors.ts`, `index.ts`, `client.ts` (restore `getToken`), `docs/design/09-content.md`; tests next to each.

**Interfaces (Produces):**

```ts
export const SESSION_COOKIE = "pocket_session";
export const SESSION_CLIENTS = ["web", "mobile"] as const;
export const userSchema: z.ZodObject<{ name; email; pictureUrl: nullable url }>;
export const googleTokenRequestSchema: { idToken: string(min 1); nonce: string(min 16); client: literal("mobile") };
export const devSignInRequestSchema: { email: string email; client: sessionClientSchema };
export const signInResponseSchema: { client; token?: string; expiresAt: timestamp; user: userSchema; deletionCancelled: boolean };
export const sessionResponseSchema: { client; expiresAt; user: userSchema };
```

`apiRoutes` gains `authGoogleToken` (POST `/api/auth/google/token`), `authDev` (POST `/api/auth/dev`), `authSession` (GET `/api/auth/session`), `authLogout` (POST `/api/auth/logout`), `authLogoutAll` (POST `/api/auth/logout-all`), `meDelete` (POST `/api/me/delete`). `GET /api/auth/google/start` and `/callback` are redirects, not in `apiRoutes`. `createApiClient({ baseUrl, getToken? })` sends `Authorization: Bearer` when `getToken` returns a token. Error codes added: `unauthorized` (401), `rate_limited` (429, `rateLimitedMessage(seconds)`), `full` (403), `too_large` (413).

New strings (09-content.md and `ERROR_MESSAGES` / copy modules): _Continuer avec Google_; _Pocket est complet pour le moment. Réessaie plus tard._; _Ta session a expiré. Reconnecte-toi._ (exists in history); _Reconnecte-toi pour envoyer tes {n} opérations en attente._; _Les {n} opérations non envoyées de l’autre compte Google seront perdues._ with _Continuer_ / _Annuler_; _Ta demande de suppression est annulée._; _Supprimer mon compte_, its dialog text (what is deleted, the 30 days, signing back in cancels it) and _Écris SUPPRIMER pour confirmer_; _Se déconnecter partout_; _Confidentialité_; the Google errors _Connexion annulée._ and _Google ne répond pas. Réessaie dans un instant._

- [ ] Steps: failing schema tests (valid and invalid examples of each schema, `apiRoutes` keys present), implement, pass, commit `feat(shared): sign-in and account contracts`.

### Task O3: sessions, the viewer seam and dev plumbing

**Files:** `apps/web/src/server/auth/sessions.ts`, `request.ts`, `viewer.ts` (restore the first two from `8b5fddf`, create the third), their tests, `apps/web/src/server/api.ts`, `apps/web/src/server/env.ts`, `apps/web/src/instrumentation.ts`, `scripts/swarm/lane.sh`, `.env.example`.

**Interfaces (Produces):**

```ts
// server/auth/sessions.ts
export async function createSession(db: Db, userId: Id, client: SessionClient, now?: Date): Promise<{ token: string; expiresAt: Date }>;
export async function readSession(db: Db, token: string, now?: Date): Promise<Session | null>; // Session carries userId
export async function deleteSession(db: Db, token: string): Promise<void>;
export async function deleteUserSessions(db: Db, userId: Id): Promise<void>;
// server/auth/viewer.ts
export type Viewer = { userId: Id; pocketId: Id };
// server/auth/request.ts
export function withViewer<Req, Ctx>(handler: (request: Req, viewer: Viewer, context: Ctx) => Response | Promise<Response>): …;
// server/api.ts: serviceRoute wraps withViewer and passes the viewer as the handler's second argument
// server/env.ts adds: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, AUTH_COOKIE_SECRET, IP_HASH_SALT; POCKET_MAX_USERS (number, default 50); POCKET_DEV_SIGN_IN (boolean)
export function assertSafeEnv(env: NodeJS.ProcessEnv): void; // throws when POCKET_DEV_SIGN_IN and NODE_ENV=production
```

`withViewer`: Origin check on cookie writes (restored with its tests); reads the session (401 without); resolves `pocketId` from `pocket_members` (exactly one row; none → 401 and the session deleted); bodies over 1 MB → 413 `too_large`. The per-user rate bucket is added by auth-server (Task A4).

- [ ] **Step 1: failing tests:** restored session tests with a seeded user (web 30 / mobile 365 days, renewal at most once a day, expired → null); `withViewer`: no session 401, member found → handler gets `{ userId, pocketId }`, user without membership → 401 and session gone, 2 MB body → 413; `assertSafeEnv` throws for production + dev flag only.
- [ ] **Step 2–4:** implement; change every existing route handler to `(request, viewer, ctx)` with `viewer` unused, so tenancy (G1) only touches service calls; `lane.sh` writes `POCKET_DEV_SIGN_IN=1`; typecheck and tests green.
- [ ] **Step 5:** commit `feat(web): sessions per user and the viewer seam`.

### Task O4: owner's Google Cloud checklist

Send the owner the spec's _Owner setup_ checklist (consent screen, web client, Android client with debug and release SHA-1, production env values). Record in this plan when done and the client ids (not the secret) under _Decisions_. G3 can't start without it; G1 and G2 don't need it (dev sign-in and mocked JWKS).

---

## Lane tenancy (wave G1)

**Owns:** `apps/web/src/server/services/**`, every route handler under `apps/web/src/app/api/` except `auth/**` and `me/**`, `apps/web/src/app/api/isolation.test.ts`.

### Task T1: services take `pocketId`

- [ ] For each service module (re-list them from `apps/web/src/server/services/` at kick-off; v1 adds some after this plan was written): every exported function's parameters become `(db, pocketId: Id, …rest)`; every select, update and delete filters on `pocket_id`; every insert sets it; lookups by id are `id = $1 and pocket_id = $2`. Extend each module's existing tests with one case: the same call with another Pocket's id → `ServiceError` 404. Commit per few modules, `feat(web): scope <modules> to the viewer's Pocket`.

### Task T2: routes pass `viewer.pocketId`; sync and bootstrap per Pocket

- [ ] Route handlers call services with `viewer.pocketId`. `sync` stores and replays `sync_ops` per (`pocket_id`, `op_id`); `bootstrap` returns only the Pocket's rows; the soft-delete purge run by `bootstrap` purges only that Pocket. The Phase 6 export (`export.*` routes) covers only the caller's Pocket, and its JSON gains `user: { email, name, createdAt }`. Tests: a sync op id already used by Pocket B, sent by A, is processed fresh for A and B's stored result is untouched. Commit `feat(web): routes and sync per Pocket`.

### Task T3: isolation suite

**Files:** Create `apps/web/src/app/api/isolation.test.ts`, `apps/web/src/app/api/isolation.cases.ts`.

- [ ] **Step 1:** `isolation.cases.ts` exports `cases: Record<ApiRouteKey, IsolationCase | "public" | "self">` where `IsolationCase = (b: SeededPocket) => { params?; query?; body? }` builds a request carrying B's ids. `"public"` = `health`; `"self"` = `auth*`, `meDelete` (they act on the caller only). The test `every route has a case` fails when an `apiRoutes` key is missing.
- [ ] **Step 2:** the suite seeds Pocket A and B with `seedExampleWorld`, snapshots B (row count and max `updated_at` per table), calls each case as A (A's Bearer token from `createSession`, through the real `serviceRoute`), and asserts: 404 for reads, updates and deletes by B's id and for bodies referencing B's rows; creates and upserts reusing B's id create A's own row; list routes contain none of B's rows; sync ops referencing B's rows `rejected` with `not_found`; B's snapshot unchanged. Body-id cases from Review Focus 1 included.
- [ ] **Step 3:** green; commit `test(web): cross-Pocket isolation suite over every API route`.

## Lane auth-server (wave G1)

**Owns:** `apps/web/src/server/auth/**`, `apps/web/src/app/api/auth/**`, `apps/web/src/app/api/me/**`, `apps/web/src/server/services/purge-users.ts`, `apps/web/scripts/purge-accounts.ts`, `apps/web/src/server/rate/**`.

### Task A1: Google verification and `signIn`

**Interfaces (Produces):**

```ts
// server/auth/google.ts
export type GoogleClaims = {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
};
export async function verifyGoogleIdToken(
  idToken: string,
  opts: {
    audience: string;
    nonce?: string;
    now?: Date;
    jwks?: JWTVerifyGetKey;
  },
): Promise<GoogleClaims>; // throws InvalidGoogleToken
// server/auth/sign-in.ts
export type IdentityInput = {
  provider: "google" | "dev";
  subject: string;
  email: string;
  name: string;
  pictureUrl: string | null;
};
export async function signIn(
  db: Db,
  identity: IdentityInput,
  client: SessionClient,
  now?: Date,
): Promise<
  | {
      ok: true;
      token: string;
      expiresAt: Date;
      user: User;
      deletionCancelled: boolean;
    }
  | { ok: false; reason: "full" }
>;
```

- [ ] **Step 1: failing tests** with a local key pair and an in-memory JWKS (`createLocalJWKSet`): valid token → claims; wrong `aud`, wrong `iss`, expired, `email_verified: false`, nonce mismatch, bad signature → `InvalidGoogleToken`. `signIn`: new identity creates user + identity + Pocket + owner member in one transaction; known identity refreshes email/name/picture and creates no Pocket; a known user with `deletion_requested_at` set gets it cleared and `deletionCancelled: true`; with `POCKET_MAX_USERS=2` and 2 users a new identity → `{ ok: false, reason: "full" }` and nothing stored, a known one still signs in; two parallel first sign-ins of the same `sub` → one user, one Pocket (Review Focus 2: insert identity with `on conflict do nothing`, then read).
- [ ] **Step 2–4:** implement (JWKS from `https://www.googleapis.com/oauth2/v3/certs` via `createRemoteJWKSet`, cached by `jose`), pass, commit `feat(web): verify Google ID tokens and sign in`.

### Task A2: routes

- [ ] `GET /api/auth/google/start?next=` (state, PKCE S256 verifier and `next` sealed in a 10-minute HttpOnly cookie `pocket_oauth`, HMAC with `AUTH_COOKIE_SECRET`; redirect to `https://accounts.google.com/o/oauth2/v2/auth` with `openid email profile`, `prompt=select_account`), `GET /api/auth/google/callback` (state check, code exchange at `https://oauth2.googleapis.com/token`, `verifyGoogleIdToken`, `signIn`, set `pocket_session`, redirect to `safeNext(next)`; any failure → `/connexion?error=cancelled|google|full`), `POST /api/auth/google/token`, `POST /api/auth/dev` (404 unless `POCKET_DEV_SIGN_IN`, and 404 whenever `NODE_ENV=production`), `GET /api/auth/session`, `POST /api/auth/logout`, `POST /api/auth/logout-all`. Each sign-in route goes through the per-IP limit (Task A4). Tests: callback with tampered state → `/connexion?error=google`; `safeNext` cases of Review Focus 5; token route returns `token` for mobile and never sets a cookie; dev route 404 without the flag and 404 with the flag under `NODE_ENV=production`. Google's endpoints are mocked with an injected `fetch`. Commit `feat(web): Google sign-in routes`.

### Task A3: deletion and purge

- [ ] `POST /api/me/delete` sets `deletion_requested_at = now`, deletes the user's sessions, clears the cookie. `purgeDeletedUsers(db, now) → { users: number; pockets: number }`, in one transaction, deletes users requested more than 30 days ago, then every Pocket with no member left (explicitly: cascades don't run from `pocket_members` up to `pockets`). `scripts/purge-accounts.ts` runs it and logs the counts; package script `accounts:purge`. Tests: requested 31 days ago → user, Pocket and every domain row of that Pocket gone, the other Pocket untouched; 29 days → kept; after `meDelete` the old token gets 401. Commit `feat(web): account deletion with a 30-day purge`.

### Task A4: limits

- [ ] `hashIp(ip, salt) → string` (sha-256 hex), `checkAuthRate(db, ipHash, now)` / `recordAuthAttempt(db, ipHash, ok, now)` over `auth_attempts` (20 per 15 minutes, rows older than 24 h deleted), restored in shape from `8b5fddf:apps/web/src/server/auth/rate-limit.ts`; IP from `CF-Connecting-IP`, else the first `X-Forwarded-For`. `server/rate/user-bucket.ts`: `takeToken(userId, now) → boolean`, 300 per minute, refill continuous, called from `withViewer` (429 `rate_limited` when false). Tests: 21st attempt in 15 minutes → `{ ok: false, retryAfterSeconds }`; 301st request in a minute → false, then true a second later. Commit `feat(web): sign-in and per-user rate limits`.

## Lane web-auth (wave G2)

**Owns:** `apps/web/src/proxy.ts`, `apps/web/src/app/connexion/**`, `apps/web/src/app/confidentialite/**`, `apps/web/src/app/compte/**`, `apps/web/src/server/auth/page.ts`, `apps/web/src/lib/api.ts`, the account section of `apps/web/src/app/(app)/settings/**`, `apps/web/e2e/**`, `docs/design/screens/sign-in.md` (replaces `login.md`), `docs/design/screens/settings.md` (account section).

### Task W1: signed-out state and `/connexion`

- [ ] Restore `proxy.ts` (public: `/connexion`, `/confidentialite`, `/compte/supprimer`), `page.ts` (`getPageViewer`, `requirePageViewer(next)`), `RedirectToLogin` → `RedirectToSignIn`, and the 401 handling in `lib/api.ts`, from `8b5fddf`, with `/connexion` in place of `/login`. `/connexion`: brand surface, the _Continuer avec Google_ button (Google's button guidelines: logo, label, contrast), privacy link, the `error` and `expired` messages; with `POCKET_DEV_SIGN_IN` an email field posting to `/api/auth/dev`. Restore and adapt the page and proxy tests. Commit `feat(web): sign-in page`.

### Task W2: account settings, deletion, privacy

- [ ] Settings _Compte Google_ section: picture, name, email, _Se déconnecter_, _Se déconnecter partout_, _Supprimer mon compte_ (dialog, typed `SUPPRIMER`). A snackbar _Ta demande de suppression est annulée._ after a sign-in that answered `deletionCancelled`. `/compte/supprimer` (public explanation) and `/confidentialite` (the spec's content list; the owner reviews the text before G3). Commit `feat(web): account settings, deletion and privacy pages`.

### Task W3: E2E

- [ ] Fixtures sign in through `/api/auth/dev` with a fresh email per test (fresh Pocket each). `e2e/sign-in.spec.ts`: signed out `/plan` → `/connexion?next=%2Fplan`; dev sign-in → Premiers pas; sign out → `/connexion`. `e2e/isolation.spec.ts`: user A creates a line; user B (another context) sees an empty Plan, and `GET /api/lines/<A's id>` → 404. `e2e/delete.spec.ts`: delete account → signed out; sign in again → _Ta demande de suppression est annulée._ and Plan back with its data. Commit `test(web): sign-in, isolation and deletion E2E`.

## Lane mobile-auth (wave G2)

**Owns:** `apps/mobile/modules/google-sign-in/**`, `apps/mobile/src/data/auth.ts`, `apps/mobile/src/data/local-owner.ts`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/app/sign-in.tsx`, the account section of the Android settings screen, `apps/mobile/app.json` (only what the module needs).

### Task M1: Credential Manager module

**Interfaces (Produces):**

```ts
// modules/google-sign-in/index.ts
export async function signInWithGoogle(opts: {
  webClientId: string;
  nonce: string;
}): Promise<{ idToken: string } | { cancelled: true }>;
```

- [ ] Local Expo module (Expo Modules API, Kotlin): `CredentialManager.getCredential` with `GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce)`, returns `GoogleIdTokenCredential.idToken`; `GetCredentialCancellationException` → `{ cancelled: true }`; other errors reject with the message. Add the Gradle dependencies (`androidx.credentials:credentials`, `credentials-play-services-auth`, `com.google.android.libraries.identity.googleid:googleid`) at their current versions. Before writing it, check whether a maintained library already does this on SDK 58 with Credential Manager and say which you chose in the report. Prebuild and build on the emulator (inside the lock). Commit `feat(mobile): Google sign-in through Credential Manager`.

### Task M2: session and sign-in screen

- [ ] Restore `data/auth.ts` from `8b5fddf` (secure-store token, `useSession`, 401 → expired) with `user` in the session state. `sign-in.tsx`: brand surface, _Continuer avec Google_ → nonce (`expo-crypto` random, 32 bytes base64url) → `signInWithGoogle` → `authGoogleToken`; errors as on web. Dev builds pointing at a local server with dev sign-in show an email field instead. `_layout.tsx` gates `(tabs)` / `sign-in` with `Stack.Protected` as before; a sign-in answering `deletionCancelled` shows the snackbar. Commit `feat(mobile): sign-in screen and session`.

### Task M3: local data belongs to one user

**Interfaces (Produces):**

```ts
// data/local-owner.ts
export function switchUserDecision(
  previous: Id | null,
  next: Id,
  pendingOps: number,
): "keep" | "wipe" | "confirmWipe";
```

- [ ] **Step 1: failing tests:** `(null, u1, 0)` → `"keep"` (first sign-in, empty cache); `(u1, u1, 5)` → `"keep"`; `(u1, u2, 0)` → `"wipe"`; `(u1, u2, 3)` → `"confirmWipe"`. The sync runner sends nothing while the session is expired, and resumes when the same user is back (store tests with a fake clock).
- [ ] **Step 2–4:** implement; the owner user id is stored in the local SQLite next to the cache; sign-out and `wipe` clear cache, queue, owner and token; `confirmWipe` shows the dialog (_Les {n} opérations…_), _Annuler_ returns to sign-in with the old queue intact. The expired sign-in screen shows _Reconnecte-toi pour envoyer tes {n} opérations en attente._ when n > 0. Commit `feat(mobile): local data tied to the signed-in user`.

### Task M4: settings, deletion, emulator checks

- [ ] Android settings _Compte Google_ section as on web (Task W2). Emulator (inside the lock), with a test Google account on the emulator and a local server whose `GOOGLE_CLIENT_ID` is the web client id from O4: sign in; log 2 expenses in airplane mode; expire the session server-side (`delete from sessions`); airplane mode off → sign-in screen with _2 opérations en attente_; sign in as the same account → they sync once; sign in as a second test account → the wipe dialog. Screenshots light and dark of sign-in, the wipe dialog and settings. Commit `feat(mobile): account settings and deletion`.

---

## Orchestrator, Wave G3: ops and release

### Task R1: production configuration

- [ ] `.env.production.example`, `compose.prod.yml`, `deploy/README.md`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_COOKIE_SECRET` and `IP_HASH_SALT` (32 random bytes each, generated on the VPS), `POCKET_MAX_USERS`. Mobile release build: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, release keystore SHA-1 registered in the Android client. The purge cron for `pocket-deploy`: daily at 04:00, `docker compose -f compose.prod.yml run --rm web node … accounts:purge`, documented with how to check its last run. `pnpm --filter @pocket/web accounts:list` script (count of users, pending deletions, Pockets) for the owner over SSH.

### Task R2: deploy with the wipe

- [ ] On the owner's word, after reminding them to export their v1 data (Settings, _Mes données_) if they want a copy: `pnpm verify --docker` on the merge commit; on the VPS (one SSH call) `deploy/backup.sh`, then deploy (the migration truncates the domain tables), then smoke: `/api/health` 200, `/connexion` 200, `/api/accounts` 401 without a session. The owner signs in with Google on the web and on the phone (fresh Pocket, Premiers pas); a second Google account sees an empty Pocket.

### Task R3: Play Store readiness list

- [ ] Write in `deploy/README.md` (Play Store section): Data safety answers (email, name, user-entered financial info; collected, not shared; encrypted in transit; deletable via `/compte/supprimer`), privacy URL `/confidentialite`, deletion URL, Play App Signing SHA-1 to add to the Android OAuth client, target SDK requirement to check that year. Nothing to submit now.

## Decisions

_Filled in by the orchestrator: client ids from O4, library choices from M1 and A3, anything the owner changes._

### Task O4: done on 11 December 2026 (Google Cloud set up by the coordinator in the owner's console, with the owner's go-ahead)

- **Project:** _Pocket_, id `pocket-mnz`, number `320705654181`, no organization. An empty duplicate _Pocket_ project (`pocket-517414`) was created by mistake in the same minute and can be deleted.
- **Google Auth Platform:** app name _Pocket_, user type **External**, support email and developer contact the owner's Gmail. The owner agreed to the Google API Services User Data Policy. Scopes: none added (sign-in uses the default `openid email profile`).
- **Publishing status: Testing**, not In production. Publishing needs a home page and a privacy policy URL, and `/confidentialite` doesn't exist yet. Test users: the owner's Gmail only (add the emulator's test Google account when it exists). This matches the decided sign-up allowlist; publish once `/confidentialite` is live (web-auth lane), adding the home page `https://pocket.matthieu-mnz.fr`, the privacy URL and the authorized domain `matthieu-mnz.fr` on the Branding page. Without a logo, no brand verification is needed.
- **Web client** _Pocket web_: `320705654181-dfvu4v7t5t5hr2rkr2picutq3glvep6b.apps.googleusercontent.com` = `GOOGLE_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Redirect URIs `https://pocket.matthieu-mnz.fr/api/auth/google/callback` and `http://localhost:3000/api/auth/google/callback`. **The secret is the owner's:** not in this repo, not read by any agent. It goes straight into the production `.env` (`GOOGLE_CLIENT_SECRET`) at the release step. If it was not saved at creation, add a new secret on the client's page then.
- **Android client** _Pocket Android (release)_: `320705654181-d6gpggc5f372i1f790o06pcsh0nh6fv7.apps.googleusercontent.com`, package `fr.matthieumnz.pocket`, SHA-1 `43:D9:5B:54:0D:65:2B:5C:6B:15:28:B3:1A:8D:B3:4D:0E:06:0F:4B` (the `CN=Pocket` release key, SHA-256 `759dd0bb…95c2` as pinned in `deploy/publish-apk.sh`).
- **Android client** _Pocket Android (debug)_: `320705654181-r26fgcada9dfnihed9vartogfujrchnp.apps.googleusercontent.com`, same package, SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` (`apps/mobile/android/app/debug.keystore`).
- **Later:** a third Android client (or SHA-1) for the Play App Signing key when the app goes to the Play Store.
