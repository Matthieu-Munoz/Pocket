# Pocket

A personal budget app: simple, good-looking, no bloat. Web (Next.js) and Android (Expo / React Native), backed by Postgres on a self-hosted VPS.

Live at **https://pocket.matthieu-mnz.fr**.

## Repo layout

```
apps/
  web/        Next.js 16 app: web UI + the HTTP API (/api/*) used by both clients
  mobile/     Expo SDK 58 Android app (expo-router)
packages/
  shared/     Types, zod schemas and money helpers shared by web, mobile and API
  db/         Drizzle ORM schema, SQL migrations (drizzle/) and migrator
deploy/       VPS setup, deploy and backup scripts
scripts/      verify.sh: local CI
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
pnpm db:up          # Postgres on localhost:54329
pnpm db:migrate
pnpm dev            # web on http://localhost:3000
```

Android (with the web app running so the API is up):

```bash
pnpm dev:mobile     # Metro; press "a" to open in the emulator (Expo Go)
pnpm --filter @pocket/mobile android   # full native dev build (expo run:android)
```

The emulator reaches your Mac at `10.0.2.2`, which `apps/mobile/.env` already uses. On a physical phone, set `EXPO_PUBLIC_API_URL` to your Mac's LAN IP or to the production URL.

### Database changes

1. Edit `packages/db/src/schema.ts`
2. `pnpm db:generate` writes a new SQL migration in `packages/db/drizzle/`; commit it
3. `pnpm db:migrate` applies it locally. In production the `migrate` container applies it on every deploy before the web container starts.

`pnpm db:studio` opens Drizzle Studio.

## CI (local only)

GitHub Actions is intentionally not used. Run before every merge/deploy:

```bash
pnpm verify            # lint, typecheck, tests, web build, Android bundle
pnpm verify --docker   # + production Docker images
```

## Production

```
Cloudflare (DNS + proxy, SSL Full strict)
  → VPS 51.77.145.211, CloudPanel nginx (pocket.matthieu-mnz.fr, Let's Encrypt)
    → 127.0.0.1:3100 → docker compose: web (Next.js) → db (Postgres 18)
```

- One-time server setup: a dedicated `pocket-deploy` user, then [`deploy/setup-vps.sh`](deploy/setup-vps.sh) (clone to `/opt/pocket`, generated `.env.production`, daily DB backup) and the CloudPanel reverse proxy, see [`deploy/README.md`](deploy/README.md).
- Deploy: push `main`, then `./deploy/deploy.sh`. The VPS pulls the commit, builds the images, runs migrations and restarts the web container.

### Android release builds

```bash
pnpm --filter @pocket/mobile build:apk   # local Gradle build, release APK
# or with EAS (cloud): npx eas-cli@latest build -p android --profile preview
```
