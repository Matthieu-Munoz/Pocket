# syntax=docker/dockerfile:1
# Production images for Pocket.
#   docker build --target web     -t pocket-web .
#   docker build --target migrate -t pocket-migrate .

ARG NODE_VERSION=26
FROM node:${NODE_VERSION}-alpine AS base
# Node 25+ no longer ships corepack, so pin pnpm explicitly.
RUN npm install -g pnpm@12.25.1 turbo@2.11.14 && apk add --no-cache libc6-compat
ENV PNPM_HOME=/pnpm CI=1 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# --- Prune the monorepo down to what each image needs ----------------------
FROM base AS pruner
COPY . .
RUN turbo prune @pocket/web --docker --out-dir /out/web \
 && turbo prune @pocket/db --docker --out-dir /out/db

# --- Web: install + build ---------------------------------------------------
FROM base AS web-build
COPY --from=pruner /out/web/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY --from=pruner /out/web/full/ .
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
RUN turbo run build --filter=@pocket/web

FROM node:${NODE_VERSION}-alpine AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
RUN addgroup -S -g 1001 pocket && adduser -S -u 1001 -G pocket pocket
COPY --from=web-build --chown=pocket:pocket /app/apps/web/.next/standalone ./
COPY --from=web-build --chown=pocket:pocket /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build --chown=pocket:pocket /app/apps/web/public ./apps/web/public
USER pocket
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]

# --- Migrate: one-shot container that applies DB migrations -----------------
FROM base AS migrate-build
COPY --from=pruner /out/db/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --prod
COPY --from=pruner /out/db/full/ .

# Maintenance runs on the migration network, independently of dashboard access.
FROM migrate-build AS admin-jobs
WORKDIR /app/packages/db
COPY apps/web/scripts/purge-accounts.ts apps/web/scripts/account-state.ts scripts/
COPY apps/web/src/server/services/purge-users.ts apps/web/src/server/services/account-state.ts src/server/services/
COPY apps/web/src/server/legacy/tables.ts apps/web/src/server/legacy/owner-email.ts src/server/legacy/
CMD ["node", "scripts/purge-accounts.ts"]

FROM node:${NODE_VERSION}-alpine AS migrate
WORKDIR /app
ENV NODE_ENV=production
COPY --from=migrate-build /app ./
USER node
CMD ["node", "packages/db/src/migrate.ts"]
