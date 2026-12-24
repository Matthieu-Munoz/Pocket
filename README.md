# Pocket

**Required for UI changes** — [Motion workflow](docs/design/motion/README.md) · [Offline previews](docs/design/motion-library.html) · [Coverage and implementation owners](docs/design/motion/coverage.md)

A personal budget app: simple, good-looking, no bloat. Web (Next.js) and Android (Expo / React Native), backed by Postgres on a self-hosted VPS.

Live at **https://pocket-app.fr**. Pocket uses Google sign-in for sync. To use an existing encrypted budget on the new domain, pair the browser with a synced device or use your recovery phrase.

## Docs

Read these before building a feature. Code follows them; when code and docs disagree, fix one of them in the same change.

- [Product spec](docs/spec/README.md): what Pocket does and doesn't do, the vocabulary and how every number is computed, and the v1 [build order](docs/spec/04-v1-scope.md#build-order). All of v1 is shipped: M1 to M6 and local-first, released as 1.0.0 on 15 December 2026.
- [Design system](docs/design/README.md): direction, color, type, layout, shape, motion and haptics, icons, content and the French glossary, accessibility, components, patterns and every v1 screen. [`tokens.json`](docs/design/tokens.json) holds the canonical token values.
- [Design system page](https://claude.ai/artifact/XR18s1gsEdNVsJTwsG9UpY) on claude.ai: the visual reference, with rendered tokens and live component previews. It is private to the owner's account; `docs/design/` is the source of truth.
- [`docs/superpowers/`](docs/superpowers/): how v1 is built. `plans/` holds the [roadmap](docs/superpowers/plans/2026-12-08-v1-roadmap.md) (phases, frozen contracts, swarm protocol) and one plan per phase or wave, each ending with what shipped; `specs/` holds the design notes behind them (rebrand, motion, Google accounts); [`phase-sessions.md`](docs/superpowers/phase-sessions.md) says how a phase is run.

## Repo layout

```
apps/
  web/        Next.js 16 app: web UI + the HTTP API (/api/*) used by both clients
  mobile/     Expo SDK 58 Android app (expo-router)
packages/
  shared/     Types, zod schemas and money helpers shared by web, mobile and API
  db/         Drizzle ORM schema, SQL migrations (drizzle/) and migrator
deploy/       VPS setup, deploy and backup scripts
scripts/      verify.sh: local CI; brand/: app icon, splash, favicons and wordmark (pnpm brand)
Dockerfile    Production images (targets: web, migrate)
compose.prod.yml   Production stack (db + migrate + web)
docker-compose.yml Local dev Postgres
```

Tooling: pnpm workspaces + Turborepo, Biome (lint + format), TypeScript, Vitest.

## Prerequisites

- Node 26 (`.nvmrc`), pnpm 12
- Docker (for Postgres and the production images)
- Android: Android SDK + an emulator or a device with USB debugging, and a JDK between 17 and 25. Gradle 9.4 can't run on JDK 26+, so on macOS point to Android Studio's bundled one:
  `export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"`

## Develop

```bash
pnpm install
cp .env.example .env && cp .env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
pnpm db:up          # Postgres on 127.0.0.1:54329, this machine only
pnpm db:migrate
pnpm db:seed        # optional: replaces the dev data with the design's example world
pnpm dev            # web on http://localhost:3000
```

Android (with the web app running so the API is up):

```bash
pnpm --filter @pocket/mobile android   # native dev build (expo run:android): use this one
pnpm dev:mobile     # Metro only, for a dev build already installed (or Expo Go, see below)
```

Use a dev build. Expo Go runs the JavaScript but none of the app's native parts: the quick-add launcher shortcut and the French locale (config plugins in `apps/mobile/plugins/`) and the high-contrast module (`apps/mobile/modules/pocket-contrast`). It is fine for a quick look at a screen, not for checking a feature.

Every development server listens on `127.0.0.1`. The emulator reaches it at `10.0.2.2`, which `apps/mobile/.env` already uses.

A physical phone needs the servers on your network: run `pnpm dev:lan` and `pnpm dev:mobile:lan` instead, on a network you trust and only while you test, and set `EXPO_PUBLIC_API_URL` to your Mac's LAN IP. Or set it to the production URL and leave the web server alone. `pnpm --filter @pocket/mobile android` starts its own Metro on the network too; with `pnpm dev:mobile` already running it uses that one.

### Tests

Integration tests run against a throwaway Postgres in Docker (`pocket-test-pg`, port 54339, data in memory). Each test file creates and drops its own database with `createTestDb()` from `@pocket/db/testing`, so tests from several worktrees can run at once.

```bash
scripts/swarm/test-db.sh up   # once per boot; pnpm verify does it too
pnpm test
```

### Parallel work (swarm lanes)

v1 is built in phases of parallel lanes ([roadmap](docs/superpowers/plans/2026-12-08-v1-roadmap.md)). Each lane gets its own worktree, branch, dev database and web port:

```bash
scripts/swarm/lane.sh new 1 engine-schedule   # .claude/worktrees/engine-schedule on p1/engine-schedule
scripts/swarm/lane.sh ls
scripts/swarm/lane.sh rm engine-schedule      # drops its database; the branch is kept
```

In a lane, start the web app on its own port: `pnpm --filter @pocket/web exec next dev --hostname 127.0.0.1 --port $WEB_PORT` (the port is in the lane's `.env`).

### Database changes

1. Edit `packages/db/src/schema.ts`
2. `pnpm db:generate` writes a new SQL migration in `packages/db/drizzle/`; commit it
3. `pnpm db:migrate` applies it locally. In production the `migrate` container applies it on every deploy before the web container starts.

`pnpm db:psql` opens `psql` on the dev database. For a graphical view, point a desktop client (TablePlus, Postico, DBeaver) at `localhost:54329`. Drizzle Studio is not part of the project.

`pnpm db:seed` only takes a database on this machine.

## CI (local only)

GitHub Actions is intentionally not used. Run before every merge/deploy:

```bash
pnpm verify            # see below
pnpm verify --docker   # + both production images, migrated and started against a throwaway Postgres
```

`pnpm verify` ([`scripts/verify.sh`](scripts/verify.sh)) runs, in order: a frozen install; the design tokens regenerated and compared with the committed ones; motion coverage and generated references (offline preview tests run alongside E2E); schema drift (`drizzle-kit generate` into a copy of `packages/db/drizzle/`, failing if `schema.ts` has no committed migration); no source file gitignored and no two modules that differ only in case; Biome; typecheck; the test database and every package's tests (never cached); the web build; the Playwright E2E (on a production build, every spec file on its own database and server; `E2E_SHOTS=1` for the screenshots); and the Android bundle (Metro).

## Production

```
Cloudflare (HTTPS) → Tunnel vps-main → cloudflared on the VPS
  → 127.0.0.1:3500 → docker compose: web (Next.js) → db (Postgres 18)
```

- One-time server setup: a dedicated `pocket-deploy` user, then [`deploy/setup-vps.sh`](deploy/setup-vps.sh) (clone to `/opt/pocket`, generated `.env.production`, daily DB backup) and a Cloudflare Tunnel route, see [`deploy/README.md`](deploy/README.md).
- Deploy: push `main`, then `./deploy/deploy.sh`. The VPS pulls the commit, tags the running images `:previous`, builds the new ones, backs up the database (`deploy/backup.sh`; a failed backup stops the deploy), runs migrations and restarts the web container. Backups, restore and rollback: [`deploy/README.md`](deploy/README.md).

### Android release builds

```bash
pnpm --filter @pocket/mobile build:apk   # local Gradle build, release APK; reads apps/mobile/.env,
                                         # so set EXPO_PUBLIC_API_URL there to production first
# or with EAS (cloud): npx eas-cli@latest build -p android --profile preview
```

Publish one for download at **https://pocket-app.fr/pocket.apk**:

```bash
./deploy/publish-apk.sh             # build against production and upload; no web redeploy
POCKET_APK_COMMIT=<commit> ./deploy/publish-apk.sh my-app.apk   # upload an APK you already built
./deploy/publish-apk.sh --dry-run   # build and check only: production not contacted, nothing uploaded (may download packages)
```

`publish-apk.sh` sets the production URL itself and refuses a dirty tree or a HEAD that isn't the commit `/api/health` reports, so the app matches the API. It builds in a worktree of its own on the lockfile's dependencies, so your `node_modules`, `.env` and shell variables stay out of the APK. Built here or given, an APK must be Pocket's package, not debuggable, talk to production, hold no development page and carry its commit's version code. The APK is signed with Pocket's own release key (Phase 6): `~/.config/pocket/pocket-release.jks`, its password in the macOS Keychain item `pocket-release-keystore` (or `POCKET_KEYSTORE` and `POCKET_KEYSTORE_PASSWORD`); the script refuses an APK carrying any other certificate. Keep the key and its password backed up: Android installs an update only when it is signed with the same key, so a lost key means uninstalling Pocket on every phone once.
